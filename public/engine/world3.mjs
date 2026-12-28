// The real world along a route, drawn with WebGL: true relief, real aerial pictures, map data. See HOOKS.md.
import {WebGLRenderer,SpotLight,Scene,PerspectiveCamera,Group,Vector3,Matrix4,Quaternion,Euler,Color,CustomToneMapping,SRGBColorSpace,PCFShadowMap,Vector4,BoxGeometry,Mesh,InstancedMesh} from './lib/three.mjs';
import {Frame,STEP,CHUNK,LEFT,clamp,mix,smooth,makeCurve} from './world/util.mjs';
import {byId,BASE_CREDITS,candidates} from './world/sources.mjs';
import {groundTextures,asphaltTexture,leafAtlas} from './world/paint.mjs';
import {Sky,sunAt,season} from './world/sky.mjs';
import {lead} from './world/lead.mjs';
import {Ground,groundMaterial} from './world/ground.mjs';
import {Road} from './world/road.mjs';
import {Flora} from './world/flora.mjs';
import {Houses} from './world/houses.mjs';
import {makeVehicle} from './world/vehicle.mjs';

const LEVELS={
  low:{G:20,far:1.05,maxZ:19,budget:190,ratio:1.25,shadow:1024,shadowR:55,aniso:4,towns:420,slots:7},
  mid:{G:32,far:1.35,maxZ:19,budget:320,ratio:1.5,shadow:2048,shadowR:75,aniso:8,towns:700,slots:9},
  high:{G:32,far:1.7,maxZ:20,budget:520,ratio:1.75,shadow:2048,shadowR:95,aniso:16,towns:1000,slots:12}
};
function guess(gl){
  const phone=matchMedia('(pointer:coarse)').matches&&Math.min(screen.width,screen.height)<600,e=gl.getExtension('WEBGL_debug_renderer_info'),name=e?String(gl.getParameter(e.UNMASKED_RENDERER_WEBGL)):'';
  if(/swiftshader|llvmpipe|basic render/i.test(name))return 'low';
  if(phone)return (navigator.hardwareConcurrency||4)>=8?'mid':'low';
  return 'high'
}
export async function createWorld(canvas,trip,opts={}){
  const born=performance.now();
  const {track:given,mode='auto'}=trip,signal=opts.signal,gl=canvas.getContext('webgl2',{antialias:true,alpha:false,powerPreference:'high-performance',stencil:false});
  if(!gl)throw Object.assign(Error('This browser cannot show the 3D world (WebGL 2 is missing).'),{code:'webgl2'});
  const renderer=new WebGLRenderer({canvas,context:gl,antialias:true});let level=opts.quality&&opts.quality!=='auto'?opts.quality:guess(gl),L=LEVELS[level];
  const auto=!opts.quality||opts.quality==='auto';
  renderer.outputColorSpace=SRGBColorSpace;renderer.toneMapping=CustomToneMapping;renderer.toneMappingExposure=1.12;renderer.shadowMap.enabled=true;renderer.shadowMap.type=PCFShadowMap;renderer.info.autoReset=false;
  const scene=new Scene(),root=new Group(),camera=new PerspectiveCamera(52,1,.3,90000);scene.add(root);
  const start=given.coords[0],frame=new Frame(start[0],start[1]);
  const cam={p:new Vector3(),q:new Quaternion(),t:new Vector3(),reset:true,lock:false};                  // before the first message can come
  // the worker starts first and fetches while the textures are drawn here
  // a computer gets a second worker for plants and houses, a phone keeps its memory
  const make=()=>new Worker(new URL('./world/worker.mjs',import.meta.url),{type:'module'}),worker=make(),helper=level==='high'?make():null,early=[];worker.onmessage=e=>early.push(e);if(helper)helper.onmessage=e=>early.push(e);
  const quit=()=>{worker.terminate();helper?.terminate()};
  {const m={t:'early',lon:frame.lon,lat:frame.lat,allow:opts.allow||[],quality:level};worker.postMessage(m);helper?.postMessage(m)}
  const longer=lead(frame,given,opts.facts||null);longer.catch(()=>0);await null;
  const tex=groundTextures(level==='low'?256:512),asphalt=asphaltTexture(level==='low'?256:512),leaves=leafAtlas(level==='low'?512:1024);
  // the route goes on behind the start and beyond the finish; inside this file metres count from the beginning of that longer road
  const {track,facts,pre}=await longer.catch(e=>{console.warn('lead',e);return {track:given,facts:opts.facts||null,pre:0}}),curve=makeCurve(track.coords,track.m,track.length,frame,facts,mode),at0=(opts.at||0)+pre,SUN=season(frame.lat);
  const left=facts?.edges?.length?facts.edges.filter(e=>e.left).length>facts.edges.length/2:false;
  {const m={t:'start',lon:frame.lon,lat:frame.lat,coords:track.coords,ms:Array.from(track.m),length:track.length,facts:facts?{edges:facts.edges}:null,mode,G:L.G,allow:opts.allow||[],quality:level};worker.postMessage(m);helper?.postMessage({...m,helper:true})}
  const chunk0=clamp(Math.floor(at0/STEP/CHUNK),0,Math.ceil((curve.N-1)/CHUNK)-1);worker.postMessage({t:'warm',at:at0});worker.postMessage({t:'road',c:chunk0});
  // the lamps of the vehicle: there from the start at nought, or the first dusk would compile every material anew
  const spots=Array.from({length:level==='low'?1:2},()=>{const l=new SpotLight(0xffffff,0,60,.5,.75,2);scene.add(l,l.target);return l});
  const sky=new Sky(scene,tex.det,level),shared={...sky.u,uSunC:sky.uSun,uAmb:sky.uLit,uNight:{value:0},tDetRef:{value:tex.det}};
  {const la=Math.abs(frame.lat);sky.cloud.value=la<44.5&&la>28&&frame.lon>-130&&frame.lon<45?.20:.29}          // a fair day of the place
  // one worker does the heavy part
  const stats={kinds:{},bytes:0,fails:0,frames:0,ms:0},heard=new Map();let seenSources=new Set(),dead=false,note;
  const ask=m=>{if(!dead)(helper&&(m.t==='plant'||m.t==='tufts'||m.t==='town')?helper:worker).postMessage(m)},urls=new Set(),heights=new Map();let hn=0;
  const portA=[0,1,2,3].map(()=>new Vector4()),portB=[0,1,2,3].map(()=>new Vector4());
  const mats={aerial:groundMaterial({...shared,uPortA:{value:portA},uPortB:{value:portB}},tex,false),sat:groundMaterial({...shared,uPortA:{value:portA},uPortB:{value:portB}},tex,true)};
  const ground=new Ground({frame,root,ask,mats,G:L.G,far:L.far,maxZ:L.maxZ,anisotropy:Math.min(L.aniso,renderer.capabilities.getMaxAnisotropy()),budget:L.budget,shadows:level!=='low'});ground.slots=L.slots;ground.gains={};ground.prepare=t=>{if(!loading)renderer.initTexture(t)};
  const road=new Road({root,shared,asphalt,tex,curve,frame,facts,quality:level,left});road.groundY=(x,z)=>ground.height(x,z);
  const flora=new Flora({root,shared,leaves,renderer,quality:level,ask,frame}),houses=new Houses({root,shared,tex,ask,frame,reach:L.towns});
  const vehicle=makeVehicle(mode,shared);root.add(vehicle.group);
  const mapY=x=>x;
  const credits=()=>{const now=ground.sourceAt(cur.x,cur.z)?.src||'sat',l=[...seenSources,'sat'].map(id=>{const s=byId(id);return {text:s.credit[0],url:s.credit[1],now:id===now,kind:id==='sat'?'satellite colours, details added':'aerial photo'}});l.sort((a,b)=>b.now-a.now);return [...l,...BASE_CREDITS.map(c=>({now:true,...c}))]};
  const cur={x:0,z:0,m:0};let begun=null;const started=new Promise((ok,no)=>{begun=ok;note=no});
  worker.onerror=e=>{note?.(Error('The map worker could not start: '+(e.message||'')));console.error('world worker',e.message,e.filename,e.lineno)};
  let heardAt=performance.now();const fell=e=>{try{world?.dispose()}catch{}if(!dead){dead=true;quit();renderer.dispose()}throw e};let world=null;const asked=new Set([chunk0]);
  if(helper)helper.onerror=e=>console.error('world helper',e.message,e.filename,e.lineno);
  const hear=({data:m,target})=>{
    if(dead)return;heardAt=performance.now();
    switch(m.t){
      case 'started':if(target!==helper){stats.relief=m.level;begun()}break;
      case 'needroad':if(road.data.has(m.c))helper.postMessage({...road.data.get(m.c),t:'known'});else if(!asked.has(m.c)){asked.add(m.c);ask({t:'road',c:m.c})}break;
      case 'took':Object.assign(stats.took||={},m.took);break;
      case 'got':if(!urls.has(m.u)){urls.add(m.u);stats.bytes+=m.s;stats.kinds[m.k]=(stats.kinds[m.k]||0)+m.s;const zz=(m.u.match(/\/(\d{1,2})\/\d+\/\d+/)||[])[1],q=m.k.split('.').slice(-2)[0].slice(0,9)+(m.k.endsWith('picture')?'-pic':'')+zz,s=(stats.zooms||={})[q]||=[0,0];s[0]++;s[1]+=m.s}break;
      case 'tile':ground.receive(m);break;
      case 'pic':ground.picture(m);break;
      case 'road':asked.delete(m.c);helper?.postMessage({...m,t:'known'});road.receive(m);cam.reset=cam.reset||!cam.lock;break;
      case 'plant':case 'tufts':flora.receive(m);break;
      case 'town':houses.receive(m);break;
      case 'source':if(!seenSources.has(m.id)){seenSources.add(m.id);ground.gains[m.id]=byId(m.id).gain||1;opts.onCredits?.(credits())}break;

      case 'height':heights.get(m.n)?.(m.y);heights.delete(m.n);break;
      case 'fail':stats.fails++;stats.last=m.text;if(m.job==='tile')ground.fail(m.id,performance.now());else if(m.job==='town')houses.fail(m.id);else if(m.job==='plant'||m.job==='tufts')flora.fail(m.job,m.id);break;
      case 'log':console.warn(m.text)
    }
  };
  worker.onmessage=hear;if(helper)helper.onmessage=hear;for(const e of early.splice(0))hear(e);
  await Promise.race([started,new Promise((_,no)=>setTimeout(()=>no(Error('The map worker does not answer.')),20000))]).catch(fell);note=null;
  /* ---- moving along ---- */
  const N=curve.N,chunks=Math.ceil((N-1)/CHUNK);let loading=true;        // until the first picture only what it needs is fetched, the rest follows while one drives
  function pieces(m){                                              // road pieces near the vehicle, ahead first, also where the route comes back below or above
    const c=clamp(Math.floor(m/STEP/CHUNK),0,chunks-1),keep=new Set(),x=curve.X[c*CHUNK],z=curve.Z[c*CHUNK],order=loading?[c,...((c+1)*CHUNK*STEP-m<240?[c+1]:[]),...(m-c*CHUNK*STEP<90?[c-1]:[])]:[c,c+1,c+2,c-1,c+3];
    if(!loading)for(let k=c-6;k<=c+12;k++){if(k<0||k>=chunks||order.includes(k))continue;const i=Math.min(N-1,k*CHUNK+128);if(Math.hypot(curve.X[i]-x,curve.Z[i]-z)<(level==='low'?600:1100))order.push(k)}
    for(const k of order){if(k<0||k>=chunks)continue;keep.add(k);if(road.parts.has(k)||asked.has(k)||asked.size>=3)continue;asked.add(k);ask({t:'road',c:k})}
    if(road.parts.size>keep.size+8){road.forget(keep)}
  }
  const off=new Vector3();
  function shift(x,z){                                             // keep numbers small: the world is moved, not the camera
    if(Math.hypot(x-off.x,z-off.z)<3000&&stats.frames)return;off.set(Math.round(x/512)*512,0,Math.round(z/512)*512);root.position.set(-off.x,0,-off.z);root.updateMatrixWorld(true);ground.off={x:off.x,z:off.z};cam.reset=true
  }
  const vec=new Vector3(),v2=new Vector3(),M=new Matrix4(),q1=new Quaternion(),q2=new Quaternion(),E=new Euler(),up=new Vector3(0,1,0);
  const ground2=(x,z)=>ground.height(x,z);
  const smoothY={y:0,p:0};
  function pose(m,dt,o){
    const at=road.at(m,mode),view=o.view||'seat',lift=clamp(o.lift||0,0,1);cur.x=at.x;cur.z=at.z;cur.m=m;cur.at=at;
    const s=Math.sin(at.heading),c=-Math.cos(at.heading);
    // the vehicle
    vehicle.group.position.set(at.x,at.y,at.z);E.set(at.pitch,-at.heading,-at.bank,'YXZ');vehicle.group.quaternion.setFromEuler(E);vehicle.group.visible=view!=='seat'||lift>.02;vehicle.update?.(m,at,o,dt,sky);
    const e=o.eye||{},look=o.look||{};let want=new Vector3(),aim=new Vector3(),fov;const tall=camera.aspect<.8;
    if(view==='seat'){
      // exactly the pose of the vehicle times the pose of the eye, or the cabin would float
      vec.set(e.x||0,e.y??1.25,e.z||0).applyQuaternion(vehicle.group.quaternion);want.set(at.x,at.y,at.z).add(vec);
      q1.copy(vehicle.group.quaternion).multiply(q2.setFromEuler(E.set((e.pitch||0)+(look.pitch||0),-(e.yaw||0)-(look.yaw||0),-(e.roll||0),'YXZ')));fov=e.fov||(tall?70:56)
    }else if(view==='chase'){
      const back=mode==='auto'?(tall?8.6:7.0):(tall?5.4:4.7),high=mode==='auto'?2.35:2.2,a=road.at(Math.max(0,m-back*.8),mode),f=road.at(Math.min(track.length,m+11),mode),yaw=look.yaw||0;
      const h=Math.atan2(at.x-a.x+s*1.5,-(at.z-a.z+c*1.5))+yaw;want.set(at.x-Math.sin(h)*back,at.y+high+Math.max(0,a.y-at.y)*.6+(look.pitch||0)*-4,at.z+Math.cos(h)*back);
      aim.set(mix(at.x,f.x,yaw?0:.55),mix(at.y,f.y,.55)+1.15,mix(at.z,f.z,yaw?0:.55));fov=tall?60:48;
      const g=ground2(want.x,want.z);if(g!=null)want.y=Math.max(want.y,g+1.0)
    }else if(view==='top'){want.set(at.x,at.y+(o.height||70),at.z);aim.set(at.x+s*.02,at.y,at.z+c*.02);fov=50
    }else{
      const f=road.at(Math.min(track.length,m+90),mode),b=road.at(Math.max(0,m-70),mode),yaw=look.yaw||0,h=Math.atan2(f.x-b.x,-(f.z-b.z))+yaw+.32,r=78,hh=44;
      want.set(at.x-Math.sin(h)*r,Math.max(at.y,b.y)+hh,at.z+Math.cos(h)*r);const g=ground2(want.x,want.z);if(g!=null)want.y=Math.max(want.y,g+14);
      aim.set(mix(at.x,f.x,.45),mix(at.y,f.y,.45)+2,mix(at.z,f.z,.45));fov=tall?60:48
    }
    if(view!=='seat'){
      const rate=view==='chase'?5.5:1.6,k=cam.reset||cam.view!==view?1:1-Math.exp(-dt*rate);cam.t.lerp(aim,k);cam.p.lerp(want,k);
      if(view==='chase'){const g=ground2(cam.p.x,cam.p.z);if(g!=null&&cam.p.y<g+.8)cam.p.y=g+.8}
      M.lookAt(cam.p,cam.t,up);q1.setFromRotationMatrix(M);want.copy(cam.p)
    }
    cam.view=view;cam.reset=false;
    if(lift>0){                                                    // the opening: from high above the start down to the road
      const f=road.at(Math.min(track.length,m+1900),mode),dx=f.x-at.x,dz=f.z-at.z,dl=Math.hypot(dx,dz)||1,ux=dx/dl,uz=dz/dl,t=lift*lift*(3-2*lift),H=mix(0,1000,Math.pow(lift,1.6)),B=mix(0,1250,Math.pow(lift,1.35));
      v2.set(want.x-ux*B,want.y+H,want.z-uz*B);const g=ground2(v2.x,v2.z);if(g!=null)v2.y=Math.max(v2.y,g+mix(.6,260,smooth(0,.5,lift)));for(const k of [.25,.5,.75]){const gx=mix(want.x,v2.x,k),gz=mix(want.z,v2.z,k),h=ground2(gx,gz);if(h!=null){const line=mix(want.y,v2.y,k);if(line<h+25*lift)v2.y+=(h+25*lift-line)/k}}
      aim.set(at.x+ux*mix(30,900,t),mix(at.y,(at.y+f.y)/2,t),at.z+uz*mix(30,900,t));M.lookAt(v2,aim,up);q2.setFromRotationMatrix(M);q1.slerp(q2,smooth(0,.55,lift));want.copy(v2)
    }
    camera.position.copy(want).sub(off);camera.quaternion.copy(q1);if(o.fov)fov=o.fov;if(Math.abs(camera.fov-fov)>.01){camera.fov=fov;camera.updateProjectionMatrix()}camera.updateMatrixWorld();cam.at=want.clone();return at
  }
  /* the hour at which this place looks best: a low, warm sun that reaches the slopes one sees */
  let bestT=17.2;
  function bestTime(m=cur.m,date){
    const a=road.at(m,mode),D=date?new Date(date):SUN,pts=[],H=(x,z)=>ground.height(x,z);
    for(let k=0;k<20;k++)for(const r of [120,320,800,1700,3400]){const g=a.heading+k/20*6.283,x=a.x+Math.sin(g)*r,z=a.z-Math.cos(g)*r,e=r*.12+8,y=H(x,z);if(y==null||y<1)continue;const x1=H(x+e,z),x0=H(x-e,z),z1=H(x,z+e),z0=H(x,z-e);if(x1==null||x0==null||z1==null||z0==null)continue;const n=new Vector3(x0-x1,2*e,z0-z1).normalize();pts.push([x,y,z,n,(1+.9*Math.cos(k/20*6.283))*(r<400?1.4:1)])}
    if(pts.length<20)return bestT;let best=-1,out=bestT;const free=(x,y,z,d)=>{for(const k of [40,110,260,600,1300,2800,6000]){const h=H(x+d.x*k,z+d.z*k);if(h!=null&&h>y+4+d.y*k)return 0}return 1};
    for(const t of [6.6,7.2,8,9,10.2,13.8,15,16,16.8,17.4]){const s=sunAt(frame.lat,D,t);if(s.el<13)continue;let v=0,w=0;for(const [x,y,z,n,k] of pts){const l=Math.max(0,n.dot(s.dir));v+=k*(l>.05?Math.pow(l,.7)*free(x,y,z,s.dir):0);w+=k}
      v/=w;v+=.22*free(a.x,a.y+1,a.z,s.dir);v*=1.22-.45*Math.sin(s.el*Math.PI/180);if(v>best){best=v;out=t}}
    return out
  }
  let lastTime=null,busyUntil=0,slow=0,fast=0,scale=1;
  function setTime(t,date){const k=t+'|'+(date?+date:0);if(k===lastTime)return;lastTime=k;sky.set(frame.lat,date?new Date(date):SUN,t);shared.uNight.value=sky.night;scene.environment=sky.environment(renderer);scene.environmentIntensity=mix(1,.35,sky.night)}
  const fitShadow=()=>{const s=sky.sun;s.castShadow=true;s.shadow.mapSize.set(L.shadow,L.shadow);const c=s.shadow.camera,r=L.shadowR;c.left=-r;c.right=r;c.top=r;c.bottom=-r;c.near=1;c.far=520;c.updateProjectionMatrix();s.shadow.bias=-.0006;s.shadow.normalBias=.09;s.shadow.radius=2.2;s.shadow.intensity=.82};fitShadow();
  function shadowAt(p,dir){ // the shadow map moves in whole texels, or edges would crawl
    const r=L.shadowR,t=2*r/L.shadow,s=sky.sun;v2.copy(p).addScaledVector(dir,r*.62).sub(off);s.position.copy(v2).addScaledVector(sky.dir,260);s.target.position.copy(v2);s.updateMatrixWorld();s.target.updateMatrixWorld();
    M.lookAt(s.position,s.target.position,up).invert();const a=v2.clone().applyMatrix4(M);const dx=Math.round(a.x/t)*t-a.x,dy=Math.round(a.y/t)*t-a.y;const R=new Vector3().setFromMatrixColumn(M.invert(),0),U=new Vector3().setFromMatrixColumn(M,1);s.position.addScaledVector(R,dx).addScaledVector(U,dy);s.target.position.addScaledVector(R,dx).addScaledVector(U,dy);s.target.updateMatrixWorld()
  }
  let tick=0,clock=0,passed=null,passing=0;const dirV=new Vector3();
  /* while photographs cover everything nothing is drawn here, but the land goes on arriving, so that it stands ready when they end */
  function follow(m,o){if(dead)return;m=clamp(+m||0,0,given.length)+pre;passed=null;if(++tick%45===0||cam.jump){const at=road.at(m,mode);cur.x=at.x;cur.z=at.z;cur.m=m;cur.at=at;cam.at.set(at.x,at.y+1.3,at.z);feed(m,{...o,view:'seat'});cam.jump=false}ground.settle(1,performance.now())}
  function feed(m,o){                                              // choose and fetch: a few times a second is enough
    const now=performance.now(),sp=Math.max(6,o?.speed||10),a=road.at(Math.min(track.length,m+sp*4),mode),b=road.at(Math.min(track.length,m+sp*9+60),mode),e=[{x:cam.at.x,y:cam.at.y,z:cam.at.z,w:1},{x:a.x,y:a.y+2,z:a.z,w:1.15},{x:b.x,y:b.y+2,z:b.z,w:1.6}];
    ground.boost=loading?.72:o?.view==='drone'?1.55:1;camera.getWorldDirection(dirV);const seat=o?.rear||(!o?.view||o.view==='seat')&&!(o?.lift>.3);ground.update(e,camera,now,seat?{x:cur.x,z:cur.z,dx:-Math.sin(cur.at.heading),dz:Math.cos(cur.at.heading)}:null);pieces(m);
    const high=(o?.lift||0)>.3;if(!high||ground.open<4){flora.update(cur.x,cur.z,cur.at.y,dirV,ground.open>8);houses.update(cur.x,cur.z)}
    // the four nearest tunnel mouths open the hillside
    const P=road.portals.map(p=>[Math.hypot(p.x-cur.x,p.z-cur.z),p]).filter(p=>p[0]<900).sort((p,q)=>p[0]-q[0]).slice(0,4);portList=P.map(p=>p[1])
  }
  let portList=[];const lit={shade:1,canopy:0,to:1,can:0};
  function sunSees(at){                                            // does the sun reach the vehicle, and how many leaves are over the road?
    let s=1;const d=sky.dir;if(at.tunnel)s=0;else if(d.y<.9)for(const k of [12,25,45,80,140,240,400,700,1200,2200,4000,7000]){const h=ground2(at.x+d.x*k,at.z+d.z*k);if(h!=null&&h>at.y+1.2+d.y*k+(k>400?k*k/12.7e6:0)){s=0;break}}if(s&&houses.hides(at.x,at.y+1.1,at.z,d))s=0;
    let c=0;flora.trees.forEach((t,q)=>{if(q===6)return;const a=t.instanceMatrix.array;for(let i=0;i<t.count;i++){const x=a[i*16+12]-at.x,z=a[i*16+14]-at.z,h=a[i*16+5];if(h>3.5&&Math.hypot(x,z)<h*.42+1.5)c+=.4}});lit.to=s;lit.can=clamp(c,0,1)
  }
  /* the lamps: those of the cabin while it runs, else the same ones of our own at dusk and in tunnels */
  const HOME={auto:[-1,1].map(s=>({at:new Vector3(s*.62,.62,-1.86),dir:new Vector3(s*.02,-.045,-1),color:new Color(1,.9,.72),intensity:260,angle:.52,penumbra:.75,distance:70})),motor_scooter:[{at:new Vector3(0,1.03,-.56),dir:new Vector3(0,-.05,-1),color:new Color(1,.9,.72),intensity:210,angle:.5,penumbra:.8,distance:50}],bicycle:[{at:new Vector3(0,1.045,-.58),dir:new Vector3(0,-.085,-1),color:new Color(1,.95,.85),intensity:70,angle:.42,penumbra:.9,distance:28}]};
  function lamps(given,at,seat){                                   // seen from outside the cabin rests: then our own lamps throw the light on the road
    const own=at.tunnel?1:smooth(5,0,sky.el),inside=seat&&given,on=inside?given.on||0:Math.max(own,given?.on||0),list=inside&&given.list||HOME[mode]||HOME.auto,more=seat?1:1.7;if(on>0)vehicle.group.updateMatrixWorld(true);
    spots.forEach((s,i)=>{const l=list[i];if(!l||on<=0){s.intensity=0;return}s.position.copy(l.at).applyMatrix4(vehicle.group.matrixWorld);s.target.position.copy(l.at).addScaledVector(l.dir,10).applyMatrix4(vehicle.group.matrixWorld);s.color.copy(l.color);s.intensity=l.intensity*on*more*(spots.length<list.length?1.6:1);s.angle=l.angle;s.penumbra=l.penumbra;s.distance=l.distance})
  }
  function render(m,dt=0,o={}){
    if(dead)return;const t0=performance.now();clock+=dt;m=clamp(+m||0,0,given.length)+pre;setTime(o.time??bestT,o.date);
    const r0=road.at(m,mode);shift(r0.x,r0.z);const at=pose(m,dt,o);{const d=passed==null?0:Math.abs(m-passed);passed=m;if(d<30)passing+=(d-passing)*.1;road.pass(passing)}lamps(o.lights,at,(o.view||'seat')==='seat');
    sky.u.uHaze.value[2]=cam.at.y;sky.u.uHaze.value[3]=clock;
    if(tick++%6===0||cam.jump){feed(m,o);cam.jump=false}
    if(tick%10===3)sunSees(at);{const k=1-Math.exp(-dt*5);lit.shade+=(lit.to-lit.shade)*k;lit.canopy+=(lit.can-lit.canopy)*k;lit.tunnel=at.tunnel?1:0}
    ground.settle(ground.live<60?8:2,t0);ground.animate(t0);
    for(let i=0;i<4;i++){const p=portList[i];if(!p){portB[i].w=0;continue}portA[i].set(p.x-cam.at.x,p.y-cam.at.y,p.z-cam.at.z,p.half);portB[i].set(Math.sin(p.h),Math.cos(p.h),p.len,1)}
    camera.getWorldDirection(dirV);dirV.y=0;dirV.normalize();shadowAt(o.lift>.4?cam.at:v2.set(at.x,at.y,at.z).clone(),dirV);
    renderer.info.reset();renderer.render(scene,camera);
    o.overlay?.(renderer);
    stats.frames++;stats.ms=stats.ms*.95+(performance.now()-t0)*.05;stats.calls=renderer.info.render.calls;stats.tris=renderer.info.render.triangles;
    if(auto&&dt>0&&dt<.5&&!document.hidden){                       // keep it fluid: less sharp first, then simpler
      if(dt>1/27)slow++;else slow=Math.max(0,slow-.5);if(dt<1/50)fast++;else fast=0;
      if(slow>45&&scale>.62){scale=Math.max(.6,scale*.86);slow=0;resize()}
      else if(fast>600&&scale<1){scale=Math.min(1,scale*1.08);fast=0;resize()}
    }
    return at
  }
  function resize(){const w=canvas.clientWidth||innerWidth,h=canvas.clientHeight||innerHeight;renderer.setPixelRatio(Math.min(devicePixelRatio||1,L.ratio)*scale);renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix()}
  function ready(m){m=clamp(+m||0,0,given.length)+pre;              // far relief first, then the road, then the close ground
    const c=clamp(Math.floor(clamp(m,0,track.length)/STEP/CHUNK),0,chunks-1),T=ground.tiles;let far=0,n=0;const p=road.at(m,mode);
    for(const z of [9,10,11,12,13,14,15,16,17]){const [a,b]=frame.tileAt(z,p.x,p.z);n++;if(T.get(z+'/'+a+'/'+b)?.state===2)far++}
    const q=road.at(m-70,mode);for(const z of [14,15,16]){const [a,b]=frame.tileAt(z,q.x,q.z);n++;if(T.get(z+'/'+a+'/'+b)?.state===2)far++}      // the mirrors look back
    return clamp(far/n*.5+(road.known[c]?.3:0)+houses.there(p.x,p.z,160)*.2,0,1)
  }
  resize();
  function setQuality(q){                                          // a new level while driving: sharpness, reach, shadows; the fineness of tiles stays
    if(!q||q==='auto'||!LEVELS[q]||q===level)return level;level=q;L=LEVELS[q];ground.far=L.far;ground.maxZ=L.maxZ;ground.budget=L.budget;ground.slots=L.slots;houses.reach=L.towns;flora.setLevel(q);
    sky.sun.shadow.map?.dispose();sky.sun.shadow.map=null;fitShadow();scale=1;resize();return level
  }
  world={
    scene,camera,renderer,root,vehicle:vehicle.group,frame,ground,flora,houses,sky,stats,
    road:{at:(m,md)=>{const a=road.at((+m||0)+pre,md||mode);return {...a,x:a.x-off.x,z:a.z-off.z,cx:a.cx-off.x,cz:a.cz-off.z}},left},
    get sun(){return {dir:sky.dir,elevation:sky.el,color:sky.sun.color,intensity:sky.sun.intensity,sky:sky.uLit.value,horizon:sky.u.uHor.value,light:sky.sun,fill:sky.fill,environment:sky.env,night:sky.night,shade:lit.shade,canopy:lit.canopy,tunnel:lit.tunnel||0}},
    render,ready,resize,follow,
    /* what the first pictures need on the graphics card, for warm.mjs. Houses, walls, rails and tunnels often come only later: they are tried out now */
    share(on){if(loading)return;ground.slots=on?Math.min(3,L.slots):L.slots;houses.slots=on?1:3},
    parts(target=null){const g=new BoxGeometry(.01,.01,.01),bare=new BoxGeometry(.01,.01,.01),later=new Group();bare.deleteAttribute('normal');/* houses carry no normals of their own, which makes another program */if(houses.mat)later.add(new Mesh(bare,houses.mat));for(const m of [road.steel,road.steel2,road.stone,road.tube])if(m)later.add(new Mesh(g,m));if(road.steel)later.add(new InstancedMesh(g,road.steel,1));for(const o of later.children){o.castShadow=true;o.frustumCulled=false}later.position.y=-500; /* they stay until the first real picture is drawn: that one makes the programs for their shadows */scene.add(later);return {scene,camera,target,done(){scene.remove(later);g.dispose();bare.dispose()}}},
    seek(m){m=clamp(+m||0,0,given.length)+pre;cam.jump=true;cam.reset=true;cur.m=m;const a=road.at(m,mode);shift(a.x,a.z)},
    quality:setQuality,bestTime:(m=0,date)=>bestTime(clamp(m,0,given.length)+pre,date),get time(){return lastTime?+lastTime.split('|')[0]:bestT},
    credits,source(m){const a=road.at(m==null?cur.m:m+pre,mode),t=ground.sourceAt(a.x,a.z),s=t?byId(t.src):null;return {name:s?s.credit[0]:'',sharpness:t?.res||10,country:s?.country||'',photo:!!s&&s.id!=='sat'}},
    heightAt(lon,lat){return ground.height(frame.x(lon),frame.z(lat))},
    askHeight(lon,lat){return new Promise(f=>{const n=++hn;heights.set(n,f);ask({t:'height',n,x:frame.x(lon),z:frame.z(lat)})})},
    place(m,{side=0,distance=0,up:u=0}={}){const a=road.at(m+pre,mode);v2.set(a.cx+Math.cos(a.heading)*side*distance-off.x,a.cy+u,a.cz+Math.sin(a.heading)*side*distance-off.z);const z=v2.clone().applyMatrix4(camera.matrixWorldInverse).z;v2.project(camera);return {x:(v2.x*.5+.5)*canvas.clientWidth,y:(-.5*v2.y+.5)*canvas.clientHeight,visible:z<0&&Math.abs(v2.x)<1.05&&Math.abs(v2.y)<1.05,distance:-z}},
    placeLL(lon,lat,u=0){const x=frame.x(lon),z=frame.z(lat),y=ground.height(x,z);v2.set(x-off.x,(y??cur.at?.y??0)+u,z-off.z);const d=v2.clone().applyMatrix4(camera.matrixWorldInverse).z;v2.project(camera);return {x:(v2.x*.5+.5)*canvas.clientWidth,y:(-.5*v2.y+.5)*canvas.clientHeight,visible:d<0&&Math.abs(v2.x)<1.05&&Math.abs(v2.y)<1.05,distance:-d}},
    /* cheap look back for mirrors: draws the same scene small, without new shadows */
    mirror(target,view){const sh=renderer.shadowMap.autoUpdate,old=renderer.getRenderTarget(),seen=vehicle.group.visible,g=flora.grass.visible;renderer.shadowMap.autoUpdate=false;vehicle.group.visible=false;flora.grass.visible=false;renderer.setRenderTarget(target);renderer.render(scene,view);renderer.setRenderTarget(old);renderer.shadowMap.autoUpdate=sh;vehicle.group.visible=seen;flora.grass.visible=g},
    dispose(){if(dead)return;dead=true;quit();scene.environment=null;ground.dispose();road.dispose();flora.dispose();houses.dispose();vehicle.dispose?.();sky.dispose();mats.aerial.dispose();mats.sat.dispose();for(const t of [tex.det,tex.nor,asphalt,leaves])t.dispose();renderer.dispose();renderer.forceContextLoss()}
  };
  signal?.addEventListener('abort',()=>world.dispose(),{once:true});
  // first load: until there is something worth seeing
  const m0=at0;ground.slots=22;houses.slots=5;flora.reach=170;ground.lean=true;houses.reach=Math.min(L.towns,330);stats.boot=performance.now()-born;setTime(opts.time??17.2,opts.date);const t0=performance.now();heardAt=t0;
  await new Promise((done,no)=>{
    const step=()=>{if(dead)return done();if(performance.now()-heardAt>20000&&!ground.live)return no(Error('The map data does not arrive.'));const a=road.at(m0,mode);shift(a.x,a.z);pose(m0,0,{view:'chase',lift:opts.lift});cam.reset=true;feed(m0,{lift:opts.lift,rear:true});ground.settle(20,performance.now());const r=ready(m0-pre);opts.onProgress?.(r);if(r>=.99||performance.now()-t0>(opts.patience||14000)){pose(m0,0,{view:'chase'});cam.reset=true;done()}else setTimeout(step,90)};step()}).catch(fell);
  if(dead)throw Object.assign(Error('stopped'),{name:'AbortError'});
  bestT=bestTime(m0,opts.date);loading=ground.lean=false;flora.setLevel(level);houses.reach=L.towns;ground.slots=L.slots;houses.slots=3;stats.load=performance.now()-t0;stats.firstBytes=stats.bytes;stats.firstZooms=JSON.stringify(stats.zooms||{});opts.onCredits?.(credits());return world
}
