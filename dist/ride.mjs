import {$,km,time,icon,toast,saved,saveList} from './ui.mjs';
import {clamp,profiles,delta,rad} from './geo.mjs';
import {showMap,showPhotos} from './views.mjs';
import {makeWorld} from './world.mjs';
function engine(mode){
  const audio=new AudioContext(),master=audio.createGain(),filter=audio.createBiquadFilter(),low=audio.createOscillator(),high=audio.createOscillator(),wind=audio.createBufferSource();
  const buffer=audio.createBuffer(1,audio.sampleRate*2,audio.sampleRate);
  const a=buffer.getChannelData(0);for(let i=0;i<a.length;i++)a[i]=Math.random()*.55-.275;
  wind.buffer=buffer;wind.loop=true;wind.connect(filter);wind.start();
  filter.type='lowpass';filter.frequency.value=mode==='bicycle'?1300:270;
  master.gain.value=0;filter.connect(master);master.connect(audio.destination);
  if(mode!=='bicycle'){low.type='triangle';high.type='sine';low.connect(filter);high.connect(filter);low.start();high.start()}
  return {change(play,speed){
    const freq=(mode==='auto'?39:66)+speed*1.35;
    low.frequency.setTargetAtTime(freq,audio.currentTime,.12);high.frequency.setTargetAtTime(freq*1.51,audio.currentTime,.14);
    master.gain.setTargetAtTime(play?(mode==='bicycle'?.52:.043):0,audio.currentTime,.08)
  },close(){audio.close().catch(()=>{})}}
}
function diagram(canvas,track,big=false){
  const c=canvas.getContext('2d'),d=Math.min(devicePixelRatio||1,2),w=canvas.clientWidth,h=canvas.clientHeight;
  canvas.width=w*d;canvas.height=h*d;c.scale(d,d);
  const pts=track.coords,scale=Math.max(.005,Math.cos(pts[0][1]*rad)),origin=pts[0][0];
  const xy=p=>[delta(p[0]-origin)*scale,-p[1]];
  let left=Infinity,top=Infinity,right=-Infinity,bottom=-Infinity;
  for(const p of pts){const [x,y]=xy(p);left=Math.min(left,x);right=Math.max(right,x);top=Math.min(top,y);bottom=Math.max(bottom,y)}
  const padding=big?40:18,f=Math.min((w-2*padding)/(right-left||1e-8),(h-2*padding)/(bottom-top||1e-8));
  function project(p){
    const [x,y]=xy(p);return [w*.5+(x-(left+right)*.5)*f,h*.5+(y-(top+bottom)*.5)*f]
  }
  const route=new Path2D();let x0=-100,y0=-100;
  for(const p of pts){const [x,y]=project(p);if(Math.hypot(x0-x,y0-y)>.6){route.lineTo(x,y);x0=x;y0=y}}
  function dot(p,r,color){c.beginPath();c.arc(...project(p),r,0,Math.PI*2);c.fillStyle=color;c.fill()}
  return m=>{
    c.clearRect(0,0,w,h);c.lineJoin='round';c.lineCap='round';
    c.lineWidth=big?12:6;c.strokeStyle='#101e23';c.stroke(route);
    c.lineWidth=big?5:3;c.strokeStyle='#d6fc65';c.stroke(route);
    dot(pts.at(-1),big?10:4,'#ffb573');dot(pts[0],big?9:4,'white');
    const p=track.at(m);dot(p,big?17:8,'#102529');dot(p,big?11:5,'#fff');
    c.save();c.translate(...project(p));c.rotate(track.bearing(m)*rad);c.fillStyle='#ff8040';c.beginPath();c.moveTo(0,-12);c.lineTo(5,2);c.lineTo(-5,2);c.fill();c.restore()
  }
}
let stop;
export function begin(trip){
  stop?.();
  const {track,mode,title}=trip;
  const ride=$('#ride'),worldCanvas=$('#world'),intro=$('.intro'),arrival=$('.arrival'),play=$('#play'),scrub=$('#scrub');
  const controller=new AbortController();
  const on=(target,event,fn)=>target.addEventListener(event,fn,{signal:controller.signal});
  const bind=(id,fn)=>on($(id),'click',fn);
  $('#planner').hidden=true;ride.hidden=false;document.body.style.overflow='hidden';window.scrollTo(0,0);
  $('.arrival').hidden=true;$('#rideName').textContent=title;
  $('#source').textContent=profiles[mode].name+' · '+trip.source;
  $('#length').textContent=km(track.length);
  $('#introName').textContent=title;
  $('#introDist').textContent=km(track.length)+(trip.seconds?' · '+time(trip.seconds)+' est.':'')+' · '+profiles[mode].name;
  $('#full').hidden=!document.fullscreenEnabled;
  $('#sound').hidden=typeof AudioContext==='undefined';
  const reduce=matchMedia('(prefers-reduced-motion: reduce)').matches;
  const modes=['Cockpit','Road','Aerial'],rates=[1,2,4,8,16,32];
  let at=0,playing=true,dead=false,sound=null,introStart=performance.now(),inIntro=!reduce,anim=0,last=0;
  let speed=0,rate=0,light=0,view=0,look=0,hold=null,dirty=true,lastUI=-1000,trace,overview,ready;
  let saveID=trip.id??null;
  const nav=track.turns;
  function refreshCredits(mapped){
    if(ready===mapped)return;ready=mapped;
    const prefix=trip.imported?'Local track':(mapped?'Mapped buildings & roads':'Route geometry');
    const links=(mapped?'<a href="https://openfreemap.org/" target="_blank" rel="noopener">OpenFreeMap</a> · <a href="https://openmaptiles.org/" target="_blank" rel="noopener">OpenMapTiles</a> · ':'')+(!trip.imported?'<a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">© OpenStreetMap</a>':'');
    $('#credits').innerHTML=prefix+' · Illustrated 3D'+(links?' · '+links:'')
  }
  refreshCredits(false);
  const world=makeWorld(worldCanvas,trip,(r)=>{dirty=true;refreshCredits(r);schedule()});
  intro.hidden=!inIntro;intro.style.opacity='1';$('#overview').style.transform='none';
  function size(){
    world.resize();trace=diagram($('#trace'),track);
    if(inIntro)overview=diagram($('#overview'),track,true);
    dirty=true;lastUI=-1000;schedule()
  }
  function controls(){
    play.innerHTML=icon(playing?'Pause':at>=track.length?'RotateCcw':'Play');play.setAttribute('aria-label',playing?'Pause':'Play');
    $('#rate').textContent=rates[rate]+'×';
    $('#camera span').textContent=modes[view];
    $('#light').innerHTML=icon(['Sun','CloudSun','Moon'][light]);
    $('#light').title='Lighting · '+['Day','Sunset','Night'][light];
    $('#sound').innerHTML=icon(sound?'Volume2':'VolumeX');$('#sound').setAttribute('aria-pressed',String(!!sound));
    $('#save').innerHTML=icon(saveID?'BookmarkCheck':'Bookmark');$('#save').classList.toggle('lime',!!saveID);
    $('#save').setAttribute('aria-label',saveID?'Saved on this device':'Save route');$('#save').title=saveID?'Saved on this device':'Save route';
    sound?.change(playing,speed);schedule()
  }
  function pause(){playing=false;speed=0;controls()}
  function finishIntro(){
    inIntro=false;intro.hidden=true;last=0;dirty=true;lastUI=-1000;
    if(trip.offset>80)toast('Nearest routable point is up to '+km(trip.offset)+' from your pins.');
    schedule()
  }
  function jump(x){
    if(inIntro)finishIntro();arrival.hidden=true;at=clamp(x,0,track.length);dirty=true;lastUI=-1000;speed=0;
    if(at>=track.length)arrive();else controls()
  }
  function arrive(){
    at=track.length;playing=false;speed=0;lastUI=-1000;
    $('#arrival').textContent=trip.dest||title;
    $('#summary').textContent=km(track.length)+' · '+profiles[mode].name+(trip.seconds?' · '+time(trip.seconds)+' estimated travel time':'');
    arrival.hidden=false;controls()
  }
  function toggle(){
    if(inIntro)finishIntro();if(at>=track.length)jump(0);playing=!playing;if(!playing)speed=0;last=0;controls()
  }
  function update(){
    trace(at);const val=Math.round(10000*at/track.length);scrub.value=val;
    scrub.style.setProperty('--pos',(val/100)+'%');
    const prog=km(at);
    scrub.setAttribute('aria-valuetext',prog+' of '+km(track.length));$('#metres').textContent=prog;$('#speed b').textContent=Math.round(speed);
    const i=nav.findIndex(t=>t.at>at+2);
    const current=i===-1?nav.at(-1):nav[i-1],next=nav[i];
    let cue=current?.ferry?'Ferry segment':current?.name||'';
    if(next&&next.at-at<170)cue=km(next.at-at)+' · '+next.instruction;
    if(!cue)cue=km(track.length-at)+' remaining';
    $('#cue').textContent=cue;
    sound?.change(playing,speed)
  }
  function schedule(){if(!dead&&!anim&&!document.hidden)anim=requestAnimationFrame(tick)}
  function tick(now){
    anim=0;if(dead)return;
    const dt=last?Math.min((now-last)/1000,.09):0;last=now;
    let lift=0;
    if(inIntro){
      const f=clamp((now-introStart)/2600,0,1);
      const t=clamp((f-.43)*2.1,0,1);
      lift=Math.pow(1-t,3);intro.style.opacity=String(1-clamp((f-.42)*3.9,0,1));
      $('#overview').style.transform='scale('+(1+t*t*1.8)+') rotateX('+(t*47)+'deg)';
      overview(0);
      if(f>=1)finishIntro()
    }else if(playing){
      const target=track.speed(at,mode);
      speed=target*3.6;
      at+=target*dt*rates[rate];
      if(at>=track.length)arrive()
    }
    if(!hold&&Math.abs(look)>.01)look*=Math.exp(-dt*5.5);
    world.render(at,speed,{light,view,look,lift});
    if(now-lastUI>90||dirty||!playing){update();lastUI=now}
    dirty=false;
    if(playing||inIntro||(!hold&&Math.abs(look)>.01))schedule()
  }
  bind('#skip',finishIntro);bind('#play',toggle);
  bind('#rate',()=>{rate=(rate+1)%rates.length;controls()});
  bind('#next',()=>{const t=nav.find(t=>t.at>at+8);jump(t?t.at:at+Math.min(250,track.length*.1))});
  $('#next').title=nav.length?'Next turn':'Skip ahead';
  $('#next').setAttribute('aria-label',$('#next').title);
  function restart(){jump(0);last=0;playing=true;controls()}
  bind('#restart',restart);bind('#again',restart);
  bind('#light',()=>{light=(light+1)%3;controls()});
  bind('#camera',()=>{view=(view+1)%modes.length;controls();toast(modes[view]+' view')});
  on(scrub,'input',()=>jump(track.length*Number(scrub.value)/10000));
  bind('#sound',async()=>{
    if(sound){sound.close();sound=null}
    else{try{sound=engine(mode)}catch{toast('Audio unavailable in this browser.')}}
    controls()
  });
  bind('#save',()=>{
    if(saveID){toast('Saved on this device. Manage from Saved routes.');return}
    const id=Date.now().toString(36);
    const data={id,title,source:trip.source,demo:trip.demo,imported:trip.imported,dest:trip.dest,mode,seconds:trip.seconds,points:track.coords,turns:track.turns,length:track.length};
    if(saveList([data,...saved()])){saveID=id;controls();toast('Route saved on this device.')}
  });
  bind('#full',async()=>{
    try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen()}
    catch{toast('Full screen is unavailable here.')}
  });
  on(document,'fullscreenchange',()=>{$('#full').innerHTML=icon(document.fullscreenElement?'Minimize':'Maximize');size()});
  function openMap(){pause();showMap({trip,m:at,seek:jump}).catch(()=>toast('The map could not open.'))}
  bind('#mapView',openMap);bind('#mini',openMap);
  bind('#street',()=>{pause();showPhotos(track,at,jump,mode)});
  on(worldCanvas,'pointerdown',e=>{worldCanvas.setPointerCapture(e.pointerId);hold={x:e.clientX,angle:look}});
  on(worldCanvas,'pointermove',e=>{if(hold){look=clamp(hold.angle+(hold.x-e.clientX)/worldCanvas.clientWidth*110,-69,69);schedule()}});
  on(worldCanvas,'lostpointercapture',()=>{hold=null;schedule()});
  on(window,'resize',size);
  on(document,'visibilitychange',()=>{if(document.hidden){pause();cancelAnimationFrame(anim);anim=0}else{last=0;schedule()}});
  on(document,'keydown',e=>{
    if($('#modal').open||e.altKey||e.ctrlKey||e.metaKey||e.target===scrub)return;
    if(e.code==='Space'&&!(e.target.tagName==='BUTTON'&&e.target!==play&&e.target.matches(':focus-visible'))){e.preventDefault();toggle()}
    if(e.key==='ArrowRight')jump(at+50);if(e.key==='ArrowLeft')jump(at-50);
    if(e.key==='Escape'){if(inIntro)finishIntro();else pause()}
  });
  stop=()=>{
    dead=true;controller.abort();world.dispose();cancelAnimationFrame(anim);sound?.close();
    if(document.fullscreenElement)document.exitFullscreen().catch(()=>{});
    document.body.style.overflow='';ride.hidden=true;$('#planner').hidden=false;$('#toast').hidden=true;
    $('#start').focus({preventScroll:true});stop=null
  };
  bind('#back',stop);bind('#done',stop);
  size();controls()
}
