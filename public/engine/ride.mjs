/* The ride page: opens the real 3D world, the vehicle, the photographs and the guide, and keeps them all at the same metre of the road. */
import {$,km,time,icon,toast,saved,saveList,node} from './ui.mjs';
import {clamp,profiles,delta,rad} from './geo.mjs';
import {showMap} from './views.mjs';
import {roadFacts} from './edges.mjs';
import {timeline} from './timeline.mjs';
const blend=()=>import('./blend.mjs');

const VIEWS={seat:['Driver','Gauge'],chase:['Outside','Car'],drone:['Drone','Plane'],real:['Real photos','Images']};
const PACES=[1,2,4,8];
/* what the person chose stays on this device */
const prefs=(()=>{const base={calm:matchMedia('(prefers-reduced-motion: reduce)').matches,photos:true,quality:'auto',hour:16.5};try{return {...base,...JSON.parse(localStorage.getItem('rm.prefs')||'{}')}}catch{return base}})();
const keep=()=>{try{localStorage.setItem('rm.prefs',JSON.stringify(prefs))}catch{}};
/* the arrow that belongs to a turn (Valhalla's kinds of manoeuvre) */
const ARROW={1:'Navigation2',2:'Navigation2',3:'Navigation2',4:'Flag',5:'Flag',6:'Flag',9:'ArrowUpRight',10:'CornerUpRight',11:'CornerUpRight',12:'Undo2',13:'Undo2',14:'CornerUpLeft',15:'CornerUpLeft',16:'ArrowUpLeft',17:'ArrowUp',18:'ArrowUpRight',19:'ArrowUpLeft',20:'ArrowUpRight',21:'ArrowUpLeft',22:'ArrowUp',23:'ArrowUpRight',24:'ArrowUpLeft',25:'Split',26:'RotateCcw',27:'ArrowUpRight'};
const webgl2=()=>{try{const g=document.createElement('canvas').getContext('webgl2');const ok=!!g;g?.getExtension('WEBGL_lose_context')?.loseContext();return ok}catch{return false}};

/* the route seen from above, drawn once and then only the position */
export function diagram(canvas,track,{big=false,pad}={}){
  const c=canvas.getContext('2d'),d=Math.min(devicePixelRatio||1,2),w=canvas.clientWidth||1,h=canvas.clientHeight||1;
  canvas.width=w*d;canvas.height=h*d;c.scale(d,d);
  const pts=track.coords,k=Math.max(.005,Math.cos(pts[0][1]*rad)),x0=pts[0][0],xy=p=>[delta(p[0]-x0)*k,-p[1]];
  let l=Infinity,t=Infinity,r=-Infinity,b=-Infinity;
  for(const p of pts){const [x,y]=xy(p);l=Math.min(l,x);r=Math.max(r,x);t=Math.min(t,y);b=Math.max(b,y)}
  const m=pad??(big?40:16),f=Math.min((w-2*m)/(r-l||1e-8),(h-2*m)/(b-t||1e-8));
  const at=p=>{const [x,y]=xy(p);return [w/2+(x-(l+r)/2)*f,h/2+(y-(t+b)/2)*f]};
  const line=new Path2D();let a=-99,e=-99;
  for(const p of pts){const [x,y]=at(p);if(Math.hypot(a-x,e-y)>.7){line.lineTo(x,y);a=x;e=y}}
  const dot=(p,q,col)=>{c.beginPath();c.arc(...at(p),q,0,7);c.fillStyle=col;c.fill()};
  return (pos,part=1)=>{
    c.clearRect(0,0,w,h);c.lineJoin=c.lineCap='round';
    c.lineWidth=big?9:6;c.strokeStyle='#0a1513b0';c.stroke(line);c.lineWidth=big?4:3;c.strokeStyle='#d6fc65';
    if(part<1){c.save();c.setLineDash([part*4000,4000]);c.stroke(line);c.restore()}else c.stroke(line);
    dot(pts[0],big?7:4,'#fff');if(part>=1)dot(pts.at(-1),big?7:4,'#ff9a4d');
    if(pos==null)return;
    c.save();c.translate(...at(track.at(pos)));c.rotate(track.bearing(pos)*rad);c.beginPath();c.moveTo(0,-9);c.lineTo(6.5,7);c.lineTo(0,3.6);c.lineTo(-6.5,7);c.closePath();c.fillStyle='#fff';c.strokeStyle='#0a1513';c.lineWidth=2;c.stroke();c.fill();c.restore()
  }
}
/* the plain motion, used when the finer one cannot be loaded */
function plainDrive({track,mode}){
  const s={m:0,v:0};let go=false,k=1;
  return {state:s,play(){go=true},pause(){go=false},rate(x){k=x},step(dt){if(go){s.v=track.speed(s.m,mode);s.m=Math.min(track.length,s.m+s.v*dt*k)}else s.v=0;return s},seek(m){s.m=m;s.v=0}}
}

const STILL={yaw:0,pitch:0};
let stop;
export async function begin(trip){
  stop?.();
  const {track,mode,title}=trip,ride=$('#ride'),used=$('#world'),canvas=used.cloneNode(false),intro=$('.intro'),arrival=$('.arrival'),life=new AbortController(),{signal}=life;
  const on=(el,ev,fn,opt)=>(typeof el==='string'?$(el):el).addEventListener(ev,fn,{signal,...opt}),tap=(id,fn)=>on(id,'click',fn);
  const calmMotion=matchMedia('(prefers-reduced-motion: reduce)').matches;
  let view='real',pace=0,playing=false,dead=false,started=false,lift=calmMotion?0:1,look={yaw:0,pitch:0},hold=null,frame=0,last=0,lastUI=0,quietAt=0,failed=0,unseen=0,hourSet=false,tone=null,toneAt=0,rearOf=null,rear=null,three=null,land=false,leap=0,cut=false,bare=false;
  let world=null,old=null,cabin=null,drive=plainDrive(trip),sound=null,facts=null,guide=null,photos=[],real=null,saveID=trip.id??null,trace,over,strip,ran=null,mph=false,B=null,veil=null,leads=null,seen=0,picked=false,C=null,ofWorld=[],ofPhoto=[];
  const S=()=>drive.state,left=()=>track.length-S().m;
  /* for measuring a ride from outside: nothing on the page uses it */
  window.roadmuse&&(window.roadmuse.ride={get state(){return S()},get wish(){return drive.wish},get view(){return view},get seen(){return seen},get started(){return started},get playing(){return playing},get lift(){return lift},get stats(){return real?.film?.stats?.()||null},get fill(){return real?.film?.buffer||null},enter:()=>enter(true),setView:v=>setView(v),jump:m=>jump(m),get blend(){return real?.film?.blend||null}});
  /* what the person chose, told to whatever moves the vehicle */
  const tell=()=>{drive.rate(PACES[pace]);drive.calm?.(prefs.calm);drive.drive?.(!!prefs.self);ran=null};

  used.replaceWith(canvas);ride.querySelector('.flat')?.remove();
  $('#planner').hidden=true;ride.hidden=false;ride.dataset.view=view;document.body.style.overflow='hidden';scrollTo(0,0);
  arrival.hidden=true;intro.hidden=false;intro.classList.remove('gone');intro.style.backgroundImage='';$('#introCredit').replaceChildren();
  $('#rideName').textContent=title;$('#roadName').textContent=profiles[mode].name;$('#introName').textContent=title;
  $('#introFacts').replaceChildren(...[km(track.length),trip.seconds?(trip.about?'about ':'')+time(trip.seconds):'',profiles[mode].name].filter(Boolean).map(t=>node('span',{},t)));
  $('#full').hidden=!document.fullscreenEnabled;$('#sound').hidden=typeof AudioContext==='undefined';
  const wait=(text,part)=>{$('#introText').textContent=text;if(part!=null)$('#introBar').style.setProperty('--part',part)};wait('Reading the road',.04);

  /* ---- controls ---- */
  /* a phone does not dim or lock its screen while the ride runs; it may again as soon as the ride pauses or ends */
  let awake=null,waking=false;
  const wakeful=()=>{const want=playing&&!dead&&!document.hidden;
    if(want&&!awake&&!waking&&navigator.wakeLock){waking=true;navigator.wakeLock.request('screen').then(l=>{waking=false;awake=l;l.addEventListener('release',()=>{if(awake===l)awake=null});wakeful()}).catch(()=>{waking=false})}
    else if(!want&&awake){const l=awake;awake=null;l.release().catch(()=>{})}};
  on(document,'visibilitychange',wakeful);
  function controls(){wakeful();
    $('#play').innerHTML=icon(playing?'Pause':left()<1?'RotateCcw':'Play');$('#play').setAttribute('aria-label',playing?'Pause':'Play');
    $('#rate').textContent=PACES[pace]+'×';
    for(const b of ride.querySelectorAll('[data-view]'))if(b!==ride)b.setAttribute('aria-pressed',String(b.dataset.view===view));
    $('#sound').innerHTML=icon(sound?'Volume2':'VolumeX');$('#sound').setAttribute('aria-pressed',String(!!sound));
    $('#save').innerHTML=icon(saveID?'BookmarkCheck':'Bookmark');$('#save').classList.toggle('lime',!!saveID);
    const s=saveID?'Saved on this device':'Save route';$('#save').setAttribute('aria-label',s);$('#save').title=s;
    ride.classList.toggle('playing',playing);hear();wake();ask()
  }
  /* silence while nothing moves; a drone hears the land, not the engine from inside */
  const hear=()=>{sound?.volume?.(playing?1:0);sound?.inside?.(view==='seat'||view==='real')};
  /* the controls step back while one simply watches, and return at the first touch */
  function wake(){quietAt=performance.now()+3800;ride.classList.remove('quiet')}
  const ask=()=>{if(!dead&&!frame&&!document.hidden)frame=requestAnimationFrame(tick)};
  function pause(){playing=false;controls()}
  function toggle(){if(!started)return enter();if(left()<1)jump(0);playing=!playing;last=0;arrival.hidden=true;controls()}
  function jump(m){
    if(!started)enter(true);arrival.hidden=true;m=clamp(m,0,track.length);
    /* the next picture belongs to another place: what one sees now stays until it is there, as in a film */
    leap=land&&view==='real'&&leads&&m<track.length&&covered(m)?performance.now():0;if(leap)lift=0;
    drive.seek(m,!!leap);world?.seek?.(m);real?.seek?.(m,!!leap);lastUI=0;
    if(m>=track.length)arrive();else controls()
  }
  const covered=m=>real?.film?.street?.ahead?.(m)>.36&&!!real.cover?.some(c=>m>=c.from-12&&m<c.to-12);
  function arrive(){
    if(!arrival.hidden)return;playing=false;lift=leap=0;
    $('#arrival').textContent=trip.dest||title;
    $('#summary').textContent=[km(track.length),profiles[mode].name,trip.seconds?(trip.about?'about ':'')+time(trip.seconds)+' in real life':''].filter(Boolean).join(' · ');
    guide?.arrival?.($('#arrivalGuide'));arrival.hidden=false;controls()
  }
  function setView(v){
    picked=true;if(v==='real'&&real)real.free=true;
    if(v==='real'&&!real?.cover?.length){toast(real?.reason?.()||(real&&!real.cover?'Still looking for street photos of this road.':'Nobody has published street photos of this road yet. The 3D view shows all of it.'));return}
    view=v;ride.dataset.view=v;look={yaw:0,pitch:0};controls()
  }

  /* ---- what is written on the screen ---- */
  let shownRoad='',shownCue='',shownKind='',shownSkip='';
  function write(){
    const s=S(),m=s.m;trace?.(m);strip?.at(m);
    const kind=view==='real'&&seen>.9?(real?.film?.blend?.pano===false?'Dashcam photographs · captured moments':'Street photography · captured moments'):'Approximate 3D simulation'+(bare?' · no street photos of this road':'');if(kind!==shownKind)$('#sceneKind').textContent=shownKind=kind;
    $('#speed b').textContent=Math.round(s.v*(mph?2.23694:3.6));
    const e=facts?.edges.find(x=>m>=x.from&&m<x.to),far=view==='real'&&!seen?B?.nextPhotos(real?.cover,m):null,name=(e?.name||profiles[mode].name)+(leap&&performance.now()-leap>600?' · fetching the photos here':view==='real'&&!seen?far==null?' · 3D, no more photos':' · 3D, photos in '+km(Math.max(10,Math.round(far/10)*10)):'');if(name!==shownRoad)$('#roadName').textContent=shownRoad=name;
    /* in a stretch without photographs the next photographed one is a tap away */
    {const skip=started&&far!=null&&far>150&&!leap?'Skip to photos · '+km(Math.round(far/50)*50):'';if(skip!==shownSkip){shownSkip=skip;const b=$('#toPhotos');b.hidden=!skip;b.querySelector('span').textContent=skip}}
    const grade=facts?.heights?strip.grade(m):null,g=$('#slope');g.hidden=grade==null||Math.abs(grade)<1.5;if(!g.hidden)g.textContent=(grade>0?'↗ ':'↘ ')+Math.abs(Math.round(grade))+'%';
    const next=track.turns.find(t=>t.at>m+4),near=next&&next.at-m<(mode==='auto'?420:220);
    const text=near?km(Math.max(10,Math.round((next.at-m)/10)*10))+'|'+next.instruction+'|'+(ARROW[next.type]||'Navigation2'):'';
    if(text!==shownCue){shownCue=text;const c=$('#cue');c.hidden=!near;if(near){const [d,t,i]=text.split('|');c.replaceChildren();c.insertAdjacentHTML('afterbegin',icon(i));c.append(node('b',{},d),node('span',{},t))}}
    guide?.at?.(m);if(prefs.photos)real?.ahead?.(m,s.v)
  }

  /* ---- every frame ---- */
  function tick(now){
    frame=0;if(dead)return;
    const dt=last?Math.min((now-last)/1000,.1):0;last=now;
    if(leap){
      const there=view==='real'&&leads?.(S().m);
      if(!there&&view==='real'&&now-leap<3200&&covered(S().m)){world?.follow?.(S().m,{view:'seat',look:STILL,time:prefs.hour,speed:0,lift:0});if(now-lastUI>110){write();lastUI=now}ask();return}
      leap=0;lastUI=0;cut=!!there;if(view==='real')seen=there?1:0
    }
    if(started&&lift>0)lift=Math.max(0,lift-dt/4.6);
    const run=playing&&lift<.3;if(run!==ran){ran=run;run?drive.play():drive.pause()}
    if(prefs.self)drive.input?.({gas:keys.gas?1:0,brake:keys.brake?1:0});
    const s=drive.step(dt),inside=view==='seat'&&cabin;
    /* photographs lead where there are good ones; the land fades out and in within a moment */
    const lead=view==='real'&&leads?.(s.m)&&lift<.06?1:0;if(land)world.share?.(view==='real'&&!!real?.thirsty); /* asked for from the start, shown when the flight ends in the vehicle */drive.hold?.(lead&&seen>.4?real.hold(drive.wish):Infinity);seen=calmMotion||!dt?lead:clamp(seen+(lead?dt:-dt)/.55,0,1);if(ride.classList.contains('photo')!==seen>0){ride.classList.toggle('photo',seen>0);seen>0?real.show?.(s.m):real?.hide?.();named()}
    if(!hold){look.yaw*=Math.exp(-dt*3.2);look.pitch*=Math.exp(-dt*3.2)}
    const shape={view:view==='real'?'seat':view,look:inside?STILL:look,time:prefs.hour,speed:s.v,lift:ease(lift)};
    let photo=0;
    try{
      const eye=inside?cabin.eye:null;
      if(seen>0){let q=0;try{q=real.render(s.m,dt,{fov:eye?.fov,yaw:eye?eye.yaw:look.yaw,pitch:eye?eye.pitch:look.pitch,roll:eye?.roll||0,speed:s.v,step:ease(seen),cut,calm:prefs.calm,...frameOf()})??1;unseen=0;cut=false}catch(e){if(++unseen>5){console.warn('photographs',e);leads=null}}photo=Math.min(ease(seen),q);if(photo>.995)photo=1;if(photo>.5)reflect(now)}
      if(world){if(land){
        if(inside){cabin.update({drive:s,light:photo>.5?tone||C?.PHOTO_LIGHT||B.PHOTO_LIGHT:world.sun,time:prefs.hour,look},dt);if(lift<.05)cabin.mirrorPass(photo>.5?null:world)}
        const up=eye&&photo>0?real.raised:null,see=up?.pitch?{...eye,pitch:eye.pitch+up.pitch,fov:2*Math.atan(Math.tan(eye.fov*rad/2)*up.near)/rad}:eye;if(photo<1)world.render(s.m,dt,{...shape,drive:s,eye:see,fov:see?.fov,lights:cabin?.lights,overlay:lift<.05&&(inside||photo>0)?r=>{if(photo>0)veil.draw(1-photo);if(inside)cabin.draw(r)}:null});
        else{veil.clear();if(inside)cabin.draw(world.renderer);if(started)world.follow?.(s.m,shape)}
      }}else old?.render(s.m,s.v*3.6,{light:prefs.hour>20.5||prefs.hour<5.5?2:prefs.hour>18?1:0,view:{seat:0,chase:1,drone:2}[shape.view],look:look.yaw/rad,lift:shape.lift});
      failed=0
    }catch(e){if(++failed>20){console.error(e);pause();toast('The picture stopped. Go back and start the ride again.');return}}
    sound?.update?.(s,dt);
    if(playing&&left()<1)arrive();
    if(now-lastUI>110){write();lastUI=now}
    if(playing&&!ride.classList.contains('quiet')&&now>quietAt&&$('#sheet').hidden&&!ride.querySelector('#dock :focus-visible'))ride.classList.add('quiet');
    if(playing||lift>0||hold||(seen>0&&photo<1)||real?.busy?.()||Math.abs(look.yaw)+Math.abs(look.pitch)>.004||world?.busy?.()||s.v>.05)ask()
  }
  /* light and mirrors of the vehicle in the colours of the photograph; where the picture is a full circle, its back half stands in the mirrors */
  function reflect(now){
    if(!cabin||!C?.photoLight)return;
    if(now-toneAt>2400){toneAt=now;const c=real.view||$('#real canvas');if(c)tone=C.photoLight(c)}
    const b=real.behind?.()||null,id=b?.id??null;if(id===rearOf||!cabin.behind)return;rearOf=id;
    if(!b){cabin.behind(null);return}if(!three)return;
    if(!rear){rear=new three.Texture(b.image);rear.flipY=false;rear.colorSpace=three.SRGBColorSpace;rear.generateMipmaps=false;rear.minFilter=three.LinearFilter;rear.wrapS=three.RepeatWrapping}
    if(!b.image.width)return;rear.image=b.image;rear.needsUpdate=true;world.renderer.initTexture(rear);cabin.behind({texture:rear,kind:'round',turn:b.turn,horizon:b.horizon})
  }
  const ease=x=>x*x*(3-2*x),frameOf=()=>{const up=canvas.clientHeight>canvas.clientWidth;return {top:mode==='auto'?(up?.92:.95):1,floor:mode==='auto'?(up?-.3:-.35):up?-.42:-.8}};

  /* ---- opening: route, facts and photographs are asked for together, the world is built under the title ---- */
  function size(){world?.resize?.();old?.resize();cabin?.resize(canvas.clientWidth,canvas.clientHeight);real?.resize?.();trace=diagram($('#trace'),track);if(!started)over=diagram($('#overview'),track,{big:true});strip?.resize();lastUI=0;ask()}
  function enter(fast){
    if(started||dead)return;started=true;if(fast)lift=0;intro.classList.add('gone');setTimeout(()=>{if(!dead&&started)intro.hidden=true},calmMotion?0:900);
    playing=true;last=0;
    /* who had the sound on last time hears it again */
    if(prefs.sound&&!sound&&typeof AudioContext!=='undefined')import('./sound.mjs').then(m=>m.createSound({mode,facts})).then(x=>{if(dead||sound){(x.close||x.dispose)?.call(x);return}sound=x;hear();controls()}).catch(()=>{});
    if(trip.offset>80)toast('The road starts '+km(trip.offset)+' from your pin.');controls()
  }
  strip=timeline($('#strip'),track,{seek:jump});size();
  const drawn=performance.now();(function draw(){if(started||dead)return;const p=calmMotion?1:clamp((performance.now()-drawn)/2400,0,1);over?.(null,ease(p));if(p<1)requestAnimationFrame(draw)})();

  const named=()=>{
    const word=c=>c.url?node('a',{href:c.url,target:'_blank',rel:'noopener',textContent:c.text}):c.text,photo=seen>0&&ofPhoto.length,now=photo?ofPhoto.filter(c=>c.now!==false):ofWorld.filter(c=>c.now);
    $('#credits').replaceChildren(...(now.length?now:ofWorld).slice(0,photo?2:4).flatMap((c,i)=>[i?' · ':'',word(c)]).filter(Boolean));
    $('#sources').replaceChildren(...[...ofPhoto,...ofWorld].map(c=>node('li',{},word(c))))
  };
  const jobs={
    facts:(trip.local?Promise.resolve(null):roadFacts(track,trip.road||mode,signal)).then(f=>{if(dead)return;facts=f;strip.facts(f);mph=['US','GB'].includes(f?.country);$('#speed small').textContent=mph?'mph':'km/h';drive.facts?.(f);if(f?.heights){const up=strip.climb();if(up>30)$('#introFacts').append(node('span',{},Math.round(up/10)*10+' m of climbing'))}return f}).catch(()=>null)
  };
  /* a road that has real photographs from the start is shown with them, unless the person has chosen a view */
  const begun=list=>{if(picked||view==='real'||S().m>300||!list?.length)return;const near=list.filter(c=>c.from<400).reduce((s,c)=>s+Math.min(c.to,3000)-c.from,0);const all=list.reduce((s,c)=>s+c.to-c.from,0);if(near>1500||all>track.length*.5){view='real';ride.dataset.view='real';controls()}};
  jobs.photos=(async()=>{
    if(trip.local)return;
    const [r,g]=await Promise.all([import('./real.mjs'),import('./guide.mjs')]);if(dead)return;
    real=await r.openReal?.({track,mode,host:$('#real'),ahead:$('#ahead'),signal,seek:jump,pause,onCover(list){strip.cover(list);begun(list)},onCredit(list){ofPhoto=list;named()},onFound(list){photos=list;strip.photos(list);const best=list.find(p=>p.kind==='place');if(best&&!started&&!intro.style.backgroundImage)intro.style.backgroundImage='url("'+encodeURI(best.src)+'")',$('#introCredit').replaceChildren(node('a',{href:best.page,target:'_blank',rel:'noopener',textContent:[best.title,best.author,best.licence].filter(Boolean).join(' · ')}))}});
    if(dead){real?.dispose?.();return}leads=(await blend()).chooser(real);
    /* where full-circle photographs are few, forward (dashcam) ones count too. The road is then looked at piece by piece: only a road that was checked may be called a road without photographs, and such a ride is shown as what it is, the driver's view of the simulation */
    real.looked?.then(async()=>{if(dead)return;if(real.film.share()<.8)real.free=true;await real.film.street.survey(12).catch(()=>0);if(dead)return;bare=!real.cover?.length&&real.film.street.share().checked>.95;if(bare&&!picked&&view==='real'){view='seat';ride.dataset.view='seat';controls()}lastUI=0;ask()}).catch(()=>{});if(real?.cover)strip.cover(real.cover),begun(real.cover);
    guide=await g.openGuide?.({trip,facts:jobs.facts,photos:()=>photos,strip,signal,seek:jump});controls()
  })().catch(e=>{if(!dead)console.warn('photos',e)});

  stop=()=>{
    dead=true;wakeful();life.abort();cancelAnimationFrame(frame);
    for(const x of [rear,veil,world,old,cabin,sound,real,guide,strip,drive])try{(x?.dispose||x?.close)?.call(x)}catch(e){console.warn(e)}
    if(document.fullscreenElement)document.exitFullscreen().catch(()=>{});
    document.body.style.overflow='';ride.hidden=true;ride.classList.remove('quiet','playing','simple','photo');$('#sheet').hidden=true;$('#toPhotos').hidden=true;$('#planner').hidden=false;$('#toast').hidden=true;$('#start').focus({preventScroll:true});stop=null
  };

  /* ---- buttons, keys, fingers ---- */
  const keys={gas:false,brake:false};
  tap('#play',toggle);tap('#skip',()=>enter(true));tap('#back',stop);tap('#done',stop);
  tap('#toPhotos',()=>{const far=view==='real'?B?.nextPhotos(real?.cover,S().m):null;if(far!=null)jump(S().m+far+20)});
  tap('#again',()=>{jump(0);lift=0;playing=true;controls()});
  tap('#rate',()=>{pace=(pace+1)%PACES.length;tell();controls()});
  for(const b of ride.querySelectorAll('button[data-view]'))tap(b,()=>setView(b.dataset.view));
  tap('#save',()=>{
    if(saveID)return toast('Saved on this device. You find it under Saved routes.');
    const id=Date.now().toString(36);
    if(saveList([{id,title,source:trip.source,demo:trip.demo,imported:trip.imported,dest:trip.dest,mode,road:trip.road,about:trip.about,seconds:trip.seconds,points:track.coords,turns:track.turns,length:track.length},...saved()])){saveID=id;controls();toast('Route saved on this device.')}
  });
  tap('#sound',async()=>{
    if(sound){(sound.close||sound.dispose)?.call(sound);sound=null}
    else try{const m=await import('./sound.mjs');sound=await m.createSound({mode,facts})}catch{toast('Sound is not available in this browser.')}
    prefs.sound=!!sound;keep();controls()
  });
  tap('#full',()=>(document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen()).catch(()=>toast('Full screen is not available here.')));
  on(document,'fullscreenchange',()=>{$('#full').innerHTML=icon(document.fullscreenElement?'Minimize':'Maximize');size()});
  const openMap=()=>{pause();showMap({trip,m:S().m,seek:jump}).catch(()=>toast('The map could not open.'))};tap('#mini',openMap);
  tap('#guide',()=>{pause();if(guide?.open)guide.open();else toast('The guide is still being put together.')});
  /* light, comfort, quality */
  const sheet=$('#sheet'),opener=$('#more');
  tap(opener,()=>{sheet.hidden=!sheet.hidden;opener.setAttribute('aria-expanded',String(!sheet.hidden));wake();if(!sheet.hidden)sheet.querySelector('input')?.focus({preventScroll:true})});
  const clock=h=>String(Math.floor(h)).padStart(2,'0')+':'+(h%1>=.5?'30':'00'),hour=$('#hour');
  const light=()=>{$('#hourText').textContent=clock(prefs.hour);hour.setAttribute('aria-valuetext',clock(prefs.hour))};hour.value=prefs.hour;light();
  on(hour,'input',()=>{hourSet=true;prefs.hour=Number(hour.value);light();keep();ask()});
  for(const [id,key] of [['#calm','calm'],['#showPhotos','photos'],['#self','self']]){const b=$(id);b.checked=!!prefs[key];on(b,'change',()=>{prefs[key]=b.checked;keep();tell();if(key==='photos')$('#ahead').hidden=!b.checked;if(key==='self'){ride.classList.toggle('self',b.checked);if(b.checked)toast(matchMedia('(pointer: coarse)').matches?'Hold the pedals to drive.':'Hold the up arrow to drive, the down arrow to brake.')}wake()})}
  prefs.self=false;$('#self').checked=false;ride.classList.remove('self');
  const q=$('#quality');q.value=prefs.quality;on(q,'change',()=>{prefs.quality=q.value;keep();world?.quality?.(q.value);wake();ask()});
  for(const [id,key] of [['#gas','gas'],['#brake','brake']]){on(id,'pointerdown',e=>{e.currentTarget.setPointerCapture(e.pointerId);keys[key]=true;if(!playing){playing=true;controls()}});for(const ev of ['pointerup','pointercancel','lostpointercapture'])on(id,ev,()=>{keys[key]=false})}
  on(canvas,'pointerdown',e=>{canvas.setPointerCapture(e.pointerId);hold={x:e.clientX,y:e.clientY,yaw:look.yaw,pitch:look.pitch,moved:0,at:performance.now()};ask()});
  on(canvas,'pointermove',e=>{if(!hold)return;const dx=e.clientX-hold.x,dy=e.clientY-hold.y,k=1.9/Math.max(320,canvas.clientWidth);hold.moved=Math.max(hold.moved,Math.hypot(dx,dy));look.yaw=clamp(hold.yaw-dx*k,-2.6,2.6);look.pitch=clamp(hold.pitch+dy*k,-.7,.8);ask()});
  on(canvas,'pointerup',()=>{if(hold&&hold.moved<7&&performance.now()-hold.at<350){if(!sheet.hidden){sheet.hidden=true;opener.setAttribute('aria-expanded','false')}else if(ride.classList.contains('quiet'))wake();else toggle()}});
  on(canvas,'lostpointercapture',()=>{hold=null;ask()});
  on(ride,'pointermove',e=>{if(e.pointerType==='mouse')wake()});on(ride,'pointerdown',e=>{if(e.target!==canvas)wake()});on(ride,'focusin',wake);
  on(window,'resize',size);
  on(document,'visibilitychange',()=>{if(document.hidden){if(playing)pause();cancelAnimationFrame(frame);frame=0}else{last=0;ask()}});
  on(document,'keydown',e=>{
    if($('#modal').open||e.altKey||e.ctrlKey||e.metaKey||/^(INPUT|SELECT)$/.test(e.target.tagName))return;
    const press={ArrowUp:'gas',w:'gas',W:'gas',ArrowDown:'brake',s:'brake',S:'brake'}[e.key];
    if(press&&prefs.self){keys[press]=true;if(!playing){playing=true;controls()}e.preventDefault();return}
    if(e.code==='Space'&&e.target.tagName!=='BUTTON'){e.preventDefault();toggle()}
    if(e.key==='ArrowRight')jump(S().m+100);if(e.key==='ArrowLeft')jump(S().m-100);
    if(['1','2','3','4'].includes(e.key))setView(Object.keys(VIEWS)[e.key-1]);
    if(e.key==='Escape'){if(!sheet.hidden)sheet.hidden=true;else if(!started)enter(true);else pause()}
  });
  on(document,'keyup',e=>{const p={ArrowUp:'gas',w:'gas',W:'gas',ArrowDown:'brake',s:'brake',S:'brake'}[e.key];if(p)keys[p]=false});
  controls();

  /* ---- the world itself ---- */
  const credit=list=>{ofWorld=list;named()};
  try{
    if(trip.local)throw Error('local');if(!webgl2())throw Error('no webgl2');
    const [w,c,d]=await Promise.all([import('./world3.mjs'),import('./cabin.mjs').catch(e=>{console.warn('cabin',e);return null}),import('./drive.mjs').catch(e=>{console.warn('drive',e);return null})]);if(dead)return;
    import('./lib/three.mjs').then(m=>three=m).catch(()=>{});
    B=await blend();C=c;if(dead)return;wait('Fetching the real landscape',.1);
    const known=await Promise.race([jobs.facts,new Promise(r=>setTimeout(r,3500,null))]);if(dead)return;
    /* opened here, so that it can be see-through over photographs; whoever asks for it later gets the same one */
    canvas.getContext('webgl2',{antialias:true,alpha:true,premultipliedAlpha:true,powerPreference:'high-performance',stencil:false});
    const made=await w.createWorld(canvas,trip,{quality:prefs.quality,facts:known,onProgress:p=>wait(p<.55?'Fetching the real landscape':'Laying the road',.1+p*.85),onCredits:credit});
    if(dead){made.dispose();return}veil=B.makeVeil(made.renderer);world=made;
    const lhs=!!(world.road.left??known?.edges[0]?.left);
    if(d){drive=d.createDrive(trip,{facts:known||facts,road:world.road,left:lhs,calm:prefs.calm,start:S().m})}
    if(c)try{await Promise.all(['700 20px DM','400 20px DM'].map(f=>document.fonts.load(f)));cabin=await c.createCabin({mode,quality:prefs.quality,renderer:world.renderer,hand:lhs?'right':'left',units:mph?'mph':'km/h'})}catch(e){console.warn('cabin',e)}
    if(dead){cabin?.dispose();world.dispose();return}tell();
    credit(world.credits());size();
    /* each ride opens in the light that suits this road best; the slider changes it for this ride */const best=world.bestTime?.(trip.track.length*.3);if(!hourSet&&Number.isFinite(best)){prefs.hour=Math.min(22.5,Math.max(4.5,Math.round(best*2)/2));hour.value=prefs.hour;light()}
    /* under the title everything the ride needs on the graphics card is made ready and tried out on a single point: the flight down and the first look from inside then cost no more than any other */
    const shown=performance.now(),gl=world.renderer,W=await import('./warm.mjs'),far=world.parts?.(),near=world.parts?.(cabin?.glass);let late=false;if(cabin)cabin.update({drive:S(),light:world.sun,time:prefs.hour,look},.016);
    const list=[...(far?[far]:[]),...(cabin?cabin.parts():[]),...(near&&cabin?.glass?[near]:[])],soon=new Promise(r=>setTimeout(r,7000));
    await Promise.race([W.warm(gl,list,{stop:()=>dead||late}).then(()=>{if(dead||late||!cabin)return;gl.setScissorTest(true);gl.setScissor(0,0,1,1);veil.draw(1);gl.setScissorTest(false)}).catch(e=>console.warn('warm',e)),soon]);if(dead)return;late=true;
    /* a picture counts as drawn when a point of it can be read back: only then the card has really done its first, slow work */
    const raw=gl.getContext(),dot=new Uint8Array(4),drawn=()=>raw.readPixels(0,0,1,1,raw.RGBA,raw.UNSIGNED_BYTE,dot),tick=()=>new Promise(r=>{const t=performance.now();drawn();requestAnimationFrame(()=>r(performance.now()-t));setTimeout(()=>r(200),200)});
    if(cabin)try{cabin.mirrorPass(world);cabin.mirrorPass(null);world.render(0,0,{view:'seat',look,time:prefs.hour,speed:0,lift:0,overlay:r=>{veil.draw(.5);cabin.draw(r)}});await tick();veil.clear();cabin.draw(gl);await tick()}catch(e){console.warn('warm',e)}
    far?.done();near?.done();
    for(let calm=0;!dead&&!started&&(calm<3||world.ready(0)<.8)&&performance.now()-shown<9000;){world.render(0,0,{view:'seat',look,time:prefs.hour,speed:0,lift:1});wait('Laying the road',.6+.38*world.ready(0));calm=await tick()<50?calm+1:0;if(calm>2)await new Promise(r=>setTimeout(r,60))}
    land=true;
    if(dead)return
  }catch(e){
    if(dead)return;if(!trip.local)console.warn('3D world',e);
    const {makeWorld}=await import('./world.mjs');if(dead)return;
    const flat=node('canvas',{className:'flat'});flat.setAttribute('aria-hidden','true');canvas.before(flat);old=makeWorld(flat,trip,()=>ask());ride.classList.add('simple');lift=0;size();
    credit(trip.local?[{text:'Your track, simple view',now:true}]:[{text:'Simple view, map data © OpenStreetMap',url:'https://www.openstreetmap.org/copyright',now:true}]);
    if(!trip.local)toast(e.message==='no webgl2'?'This browser cannot show the 3D landscape. This is the simple view.':'The 3D landscape could not load. This is the simple view.')
  }
  wait('Ready',1);const rest=Math.max(0,(calmMotion?400:2600)-(performance.now()-drawn));setTimeout(()=>enter(),rest)
}
