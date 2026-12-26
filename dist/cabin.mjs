/* The driver's place: car, scooter or bicycle, drawn over the world in its own small scene.
   createCabin({mode,quality,renderer,hand,units}) -> {eye,update(state,dt),mirrorPass(world,m),draw(renderer),resize(w,h),dispose(),stats}
   Everything is in metres in the frame of the vehicle: x right, y up, z back, origin on the road. See HOOKS.md. */
import {Scene,Group,Mesh,PerspectiveCamera,DirectionalLight,Matrix4,Matrix3,Vector3,Quaternion,Euler,Color,ShaderMaterial,AdditiveBlending,BufferGeometry,BufferAttribute,
  WebGLRenderTarget,HalfFloatType,LinearFilter,MeshStandardMaterial,DoubleSide,Vector4} from './lib/three.mjs';
import {buildCar,needle} from './cabin/car.mjs';
import {surf,rad,clamp,mix,smooth,I} from './cabin/model.mjs';
import {detailTexture,lightUniforms,surfaceMaterial,geometry,makeReflections,CANOPY} from './cabin/materials.mjs';
import {drawFaces,liveWindow,bikeComputer,PLACE,SPAN} from './cabin/faces.mjs';
import {makeRear,makeShade} from './cabin/stage.mjs';
export {photoStage,photoLight,PHOTO_LIGHT,LAMP_GLSL} from './cabin/stage.mjs';

const M4=m=>new Matrix4().set(m[0],m[1],m[2],m[3],m[4],m[5],m[6],m[7],m[8],m[9],m[10],m[11],0,0,0,1);
const V=(a)=>Array.isArray(a)?new Vector3(...a):new Vector3(a.x,a.y,a.z);
const colour=(c,d)=>!c?d.clone():Array.isArray(c)?new Color(...c):c.isColor?c.clone():new Color(c.r??c.x,c.g??c.y,c.b??c.z);
const luma=c=>c.r*.21+c.g*.72+c.b*.07;
const MAX={auto:{'km/h':200,mph:120},motor_scooter:{'km/h':120,mph:80}};

/* how the view is cut for each shape of the picture: half width as a tangent, eye moved, looking up or down */
function framing(mode,aspect){
  const K=mode==='auto'?[[.42,.445,-.13,-1],[.6,.52,-.10,-3],[.8,.60,-.05,-6],[1.1,.71,0,-7.5],[1.6,.965,0,-8],[2.2,1.17,0,-8],[3,1.32,0,-8]]
    :mode==='bicycle'?[[.42,.43,.05,-6],[.8,.60,.03,-10],[1.1,.74,0,-12.5],[1.6,.98,0,-14],[2.2,1.2,0,-14],[3,1.35,0,-14]]
    :[[.42,.435,.11,-3],[.8,.60,.04,-7],[1.1,.72,0,-9],[1.6,.97,0,-10],[2.2,1.18,0,-10],[3,1.32,0,-10]];
  let i=0;while(i<K.length-2&&aspect>K[i+1][0])i++;const a=K[i],b=K[i+1],t=clamp((aspect-a[0])/(b[0]-a[0]));
  return {fov:2*Math.atan(mix(a[1],b[1],t)/aspect)/rad,forward:mix(a[2],b[2],t),pitch:mix(a[3],b[3],t),upright:clamp((1-aspect)/.4)}
}

/* the exact picture a flat mirror shows: a camera behind the glass looking out through its frame */
class MirrorCamera extends PerspectiveCamera{
  constructor(){super(30,1,.3,9000);this.box=[-1,1,1,-1,1]}
  updateProjectionMatrix(){if(!this.box)return super.updateProjectionMatrix();const [l,r,t,b,d]=this.box,n=this.near/d;
    this.projectionMatrix.makePerspective(l*n,r*n,t*n,b*n,this.near,this.far,this.coordinateSystem,this.reversedDepth);this.projectionMatrixInverse.copy(this.projectionMatrix).invert()}
  aim(eye,mirror){ // mirror: Matrix4 of the glass, frame z towards the driver
    const X=new Vector3(),Y=new Vector3(),N=new Vector3(),C=new Vector3().setFromMatrixPosition(mirror.matrix);mirror.matrix.extractBasis(X,Y,N);X.normalize();Y.normalize();N.normalize();
    const d=eye.clone().sub(C).dot(N),P=eye.clone().addScaledVector(N,-2*d),R=X.clone().negate(),rel=C.clone().sub(P),x=rel.dot(R),y=rel.dot(Y);
    this.position.copy(P);this.quaternion.setFromRotationMatrix(new Matrix4().makeBasis(R,Y,N.clone().negate()));
    const k=(mirror.wide||1)/2;this.near=d*1.02;this.box=[x-mirror.w*k,x+mirror.w*k,y+mirror.h*k,y-mirror.h*k,d];this.updateProjectionMatrix();this.updateMatrix()
  }
}

export async function createCabin({mode='auto',quality='auto',renderer,hand='left',units='km/h'}={}){
  const small=typeof matchMedia==='function'&&matchMedia('(pointer: coarse)').matches;
  const level=quality==='auto'?(small?'mid':'high'):quality,Q={low:{shadow:512,mirror:192,every:4,env:64,gap:.12},mid:{shadow:1024,mirror:384,every:3,env:96,gap:.05},high:{shadow:2048,mirror:512,every:2,env:128,gap:0}}[level];
  const scene=new Scene(),camera=new PerspectiveCamera(60,1,.04,14),car=new Group(),bars=new Group();scene.add(car);car.add(bars);bars.matrixAutoUpdate=false;
  const detail=detailTexture(level==='low'?256:512),U=lightUniforms(detail),refl=makeReflections(renderer,mode!=='auto');
  const inside=surfaceMaterial(U),outsideM=surfaceMaterial(U,{outside:true});inside.color.set(1,1,1);
  const own=[detail,inside,outsideM],meshes={},eyeBase=new Vector3(),stats={triangles:0,draws:0,vertices:0,built:0};
  const t0=performance.now();
  const spec=mode==='auto'?buildCar(hand):mode==='bicycle'?(await import('./cabin/bicycle.mjs')).buildBicycle(hand):(await import('./cabin/scooter.mjs')).buildScooter(hand);
  eyeBase.set(...spec.eye);const mount=spec.steered?bars:car;
  let baked=null;try{const r=await fetch(new URL('./cabin/'+spec.bakeName+'.bake',import.meta.url));if(r.ok)baked=new Uint8Array(await r.arrayBuffer())}catch{}
  let cut=0;const bakeFor=m=>{const n=m.vertices*3,b=baked&&cut+n<=baked.length?baked.subarray(cut,cut+n):null;cut+=n;return b};
  function put(name,model,mat,parent=car,matrix=null,{cast=true,receive=true,bake=true}={}){
    const g=geometry(model,bake?bakeFor(model):null),m=new Mesh(g,mat);own.push(g);m.castShadow=cast;m.receiveShadow=receive;m.frustumCulled=false;
    if(matrix){m.matrixAutoUpdate=false;m.matrix.copy(matrix)}parent.add(m);meshes[name]=m;stats.triangles+=model.triangles;stats.vertices+=model.vertices;return m
  }
  /* order matters: the baked light is stored in this order (test/bake.mjs) */
  for(const p of spec.parts)put(p.name,p.model,p.outside?outsideM:inside,p.on==='bars'?bars:car,p.m?M4(p.m):null,p);

  /* instruments */
  const faces=drawFaces({units,max:MAX[mode]?.[units]||MAX[mode]?.['km/h']||60,mode}),live=mode==='bicycle'?bikeComputer():liveWindow();own.push(faces,live.texture);
  const faceMat=surfaceMaterial(U,{map:faces,emissiveMap:faces}),liveMat=surfaceMaterial(U,{map:live.texture,emissiveMap:live.texture});own.push(faceMat,liveMat);
  const flat=(list)=>{ // discs and small windows with places in the picture of the faces
    const p=[],n=[],uv=[],ix=[];
    for(const f of list){const m=M4(f.m),q=new Matrix3().setFromMatrix4(m),N=new Vector3(0,1,0).applyMatrix3(q).normalize(),b=p.length/3,v=new Vector3();
      const push=(x,z,u,w)=>{v.set(x,f.y||0,z).applyMatrix4(m);p.push(v.x,v.y,v.z);if(f.dome&&(x||z)){const l=Math.hypot(x,z),k=f.dome;const t=new Vector3(x/l*k,1,z/l*k).applyMatrix3(q).normalize();n.push(t.x,t.y,t.z)}else n.push(N.x,N.y,N.z);uv.push(u,w)};
      if(f.r){const [cx,cy,R]=PLACE[f.face],K=48;push(0,0,cx/1024,cy/1024);for(let k=0;k<K;k++){const a=k/K*2*Math.PI,x=Math.cos(a),z=Math.sin(a);push(x*f.r,z*f.r,(cx+x*R)/1024,(cy+z*R)/1024)}for(let k=0;k<K;k++)ix.push(b,b+1+(k+1)%K,b+1+k)}
      else{const [u0,v0,u1,v1]=f.uv,x=f.x||0,z=f.z||0,w=f.w/2,h=f.h/2;push(x-w,z-h,u0,v0);push(x+w,z-h,u1,v0);push(x-w,z+h,u0,v1);push(x+w,z+h,u1,v1);ix.push(b,b+2,b+1,b+1,b+2,b+3)}}
    const C=p.length/3,g=new BufferGeometry(),fill=(k,a)=>{const o=new Uint8Array(C*k);for(let i=0;i<C;i++)for(let j=0;j<k;j++)o[i*k+j]=a[j];return new BufferAttribute(o,k,true)};
    g.setAttribute('position',new BufferAttribute(new Float32Array(p),3));g.setAttribute('normal',new BufferAttribute(new Float32Array(n),3));g.setAttribute('uv',new BufferAttribute(new Float32Array(uv),2));
    g.setAttribute('aTint',fill(3,[255,255,255]));g.setAttribute('aMat',fill(4,[140,0,0,0]));g.setAttribute('aBake',fill(4,[84,10,250,0]));g.setIndex(ix);own.push(g);return g
  };
  const addFlat=(name,list,mat,parent=mount)=>{if(!list.length)return;const g=flat(list),m=new Mesh(g,mat);m.receiveShadow=true;m.frustumCulled=false;parent.add(m);meshes[name]=m;stats.triangles+=g.index.count/3;return m};
  addFlat('faces',spec.faces,faceMat);addFlat('live',spec.live,liveMat);
  const hands={};
  for(const h of spec.hands){const g=new Group();g.matrixAutoUpdate=false;g.matrix.copy(M4(h.m));mount.add(g);const pivot=new Group();g.add(pivot);
    if(h.model)put('hand-'+h.id,h.model,inside,pivot,null,{bake:false,cast:false});if(h.face)addFlat('card-'+h.id,[{m:I,...h.face}],faceMat,pivot);hands[h.id]=pivot}
  /* thin glass on the instruments: only what it mirrors is seen */
  const shine=new MeshStandardMaterial({color:0,roughness:.06,metalness:0,transparent:true,blending:AdditiveBlending,depthWrite:false,envMapIntensity:.55});own.push(shine);
  if(spec.covers?.length){const g=flat(spec.covers.map(c=>({...c,dome:.42,face:'speed'}))),m=new Mesh(g,shine);m.frustumCulled=false;m.renderOrder=4;mount.add(m);meshes.covers=m;stats.triangles+=g.index.count/3}

  /* the windscreen: dust that lights up against the sun, wiper traces, the dashboard mirrored faintly */
  let screenMat=null;
  if(spec.glass){
    const s=surf(spec.glass.fn,spec.glass.nu,spec.glass.nv,{uv:(u,v)=>[u,v]}),g=new BufferGeometry();
    g.setAttribute('position',new BufferAttribute(new Float32Array(s.p),3));g.setAttribute('normal',new BufferAttribute(new Float32Array(s.n),3));g.setAttribute('uv',new BufferAttribute(new Float32Array(s.uv),2));g.setIndex(s.i);
    screenMat=new ShaderMaterial({transparent:true,depthWrite:false,side:DoubleSide,blending:AdditiveBlending,uniforms:{...U,uSunC:{value:new Color()},uTop:{value:new Color()},uTint:{value:spec.glass.tint||0},uPlain:{value:spec.glass.plain?1:0},uCar:{value:hand==='right'?-1:1}},premultipliedAlpha:true,
      vertexShader:'varying vec3 vP;varying vec3 vN;varying vec2 vU;void main(){vP=(modelMatrix*vec4(position,1.)).xyz;vN=normalize(mat3(modelMatrix)*normal);vU=uv;gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.);}',
      fragmentShader:`varying vec3 vP;varying vec3 vN;varying vec2 vU;uniform sampler2D uDetail;uniform vec3 uSun,uSunC,uSky,uTop;uniform float uRoll,uCanopy,uShade,uTint,uCar,uPlain;${CANOPY}
      void main(){vec3 v=normalize(vP-cameraPosition);float f=pow(1.-abs(dot(v,normalize(vN))),4.);vec2 q=vU*vec2(1.34,.5);
        float speck=0.;for(int k=0;k<2;k++){float S=k==0?230.:95.;vec2 g=q*S,i=floor(g),h=vec2(h21(i),h21(i+31.7)),o=fract(g)-.2-.6*h;float r=h21(i+7.3);speck+=smoothstep(k==0?.24:.15,.02,length(o)*(1.+h.x))*step(k==0?.72:.9,r)*(k==0?.55:1.);}
        float d2=vn(q*5.)*.6+vn(q*19.)*.4,film=.25+.55*d2;
        /* two wiped fans, with fine curved traces */
        vec2 w1=vec2((vU.x-.5)*uCar*1.34+.45,vU.y*.5+.03),w2=w1-vec2(.49,0.);float r1=length(w1),r2=length(w2);
        float fan=max(step(r1,.47)*step(0.,w1.y),step(r2,.47)*step(0.,w2.y)),tr=vn(vec2(r1*260.,atan(w1.y,w1.x)*3.))*step(r1,.47)+vn(vec2(r2*240.,atan(w2.y,w2.x)*3.+9.))*step(r2,.47);
        float dust=mix(speck*.6+film*.7,speck*.2+film*.22+tr*.12,fan);
        float c=max(0.,dot(v,uSun)),phase=.0016+.22*pow(c,10.)+1.5*pow(c,80.);
        float sun=uShade*(uCanopy>.001?leaves(vP):1.);
        vec3 col=uSunC*sun*dust*phase*.10+uSky*dust*.0035;
        /* the pad and its lit edge in the glass */
        float low=smoothstep(.62,.02,vU.y);col+=uTop*(.35+1.3*f)*low*(.72+.28*d2);
        if(uPlain>.5)col=uSunC*sun*(speck*.5+film*.5)*phase*.08+uSky*(.005+.15*f)*.5;
        gl_FragColor=vec4(col,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        gl_FragColor.a=max(gl_FragColor.r,max(gl_FragColor.g,gl_FragColor.b));
      }`});
    own.push(g,screenMat);const m=new Mesh(g,screenMat);m.frustumCulled=false;m.renderOrder=5;mount.add(m);meshes.glass=m;stats.triangles+=s.i.length/3
  }

  /* mirrors */
  const mirrors=spec.mirrors.map(q=>{
    const h=Math.round(Q.mirror*(q.id==='inside'?1:.5)),w=q.w>=q.h?h:Math.round(h*q.w/q.h),tall=Math.round(w*q.h/q.w);
    const target=new WebGLRenderTarget(w,tall,{type:HalfFloatType,minFilter:LinearFilter,magFilter:LinearFilter,samples:level==='low'?0:4});
    const K=q.outline.length,p=[0,0,.0012],uv=[.5,.5],ix=[];for(const [x,y] of q.outline){p.push(x,y,.0004);uv.push(.5-x/q.w,.5+y/q.h)}for(let k=0;k<K;k++)ix.push(0,1+k,1+(k+1)%K);
    const g=new BufferGeometry();g.setAttribute('position',new BufferAttribute(new Float32Array(p),3));g.setAttribute('uv',new BufferAttribute(new Float32Array(uv),2));g.setIndex(ix);
    const mat=new ShaderMaterial({side:DoubleSide,uniforms:{t:{value:target.texture},on:{value:0},sky:U.uSky},vertexShader:'varying vec2 u;void main(){u=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader:`varying vec2 u;uniform sampler2D t;uniform float on;uniform vec3 sky;void main(){vec3 c=mix(sky*.18,texture2D(t,u).rgb*.88,on);vec2 e=abs(u-.5)*2.;c*=1.-.35*smoothstep(.93,1.,max(e.x,e.y));gl_FragColor=vec4(c,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`});
    own.push(g,mat,target);const group=new Group(),m=new Mesh(g,mat);m.frustumCulled=false;group.add(m);mount.add(group);meshes['mirror-'+q.id]=m;stats.triangles+=K;
    put('box-'+q.id,q.box,q.id==='inside'?inside:outsideM,group,null,{bake:false});
    const cam=new MirrorCamera();cam.matrixAutoUpdate=false;
    return {id:q.id,target,camera:new MirrorCamera(),local:cam,group,mat,w:q.w,h:q.h,spec:q,matrix:new Matrix4(),base:new Matrix4(),every:q.id==='inside'?Q.every:Q.every*2,age:99,rear:q.id==='inside'}
  });
  if(spec.dash)U.uDash.value.set(...spec.dash);
  const rear=makeRear(hand==='right'?-1:1),shade=spec.shade?makeShade(spec.shade.bodies,spec.shade.rings,spec.shade.reach):null;own.push(rear);if(shade){own.push(shade);car.add(shade.mesh);stats.triangles+=80}
  outsideM.color.setScalar(mode==='auto'?1.15:1.35);
  const lamps=(spec.lamps||[]).map(l=>({at:new Vector3(...l.at),dir:new Vector3(...l.dir).normalize(),color:new Color(...(l.color||[1,.90,.72])),intensity:l.intensity,angle:l.angle,penumbra:l.penumbra??.7,distance:l.distance,base:l})),lights={on:0,list:lamps},l0=lamps[0],lampU={uLampAt:{value:[new Vector4(),new Vector4()]},uLampTo:{value:[new Vector4(),new Vector4()]},uLampTint:{value:l0?l0.color:new Color()},uLampCone:{value:l0?new Vector3(Math.cos(l0.angle),Math.cos(l0.angle*(1-l0.penumbra)),l0.distance):new Vector3(1,1,1)}};
  const sunLight=new DirectionalLight(0xffffff,3);sunLight.castShadow=true;sunLight.shadow.mapSize.set(Q.shadow,Q.shadow);sunLight.shadow.autoUpdate=false;sunLight.shadow.bias=-.0006;sunLight.shadow.normalBias=.0035;sunLight.shadow.radius=level==='high'?2.6:1.6;
  {const c=sunLight.shadow.camera,s=spec.shadow||{r:1.08,at:[0,.92,-.12]};c.left=-s.r;c.right=s.r;c.top=s.r;c.bottom=-s.r;c.near=.2;c.far=6;sunLight.target.position.set(...s.at)}
  scene.add(sunLight,sunLight.target);
  renderer.shadowMap.enabled=true;
  stats.draws=0;car.traverse(o=>{if(o.isMesh)stats.draws++});stats.built=Math.round(performance.now()-t0);

  /* state between pictures */
  const eye={x:0,y:0,z:0,yaw:0,pitch:0,roll:0,fov:60},body=new Matrix4(),inv=new Matrix4(),q0=new Quaternion(),e0=new Euler(),chassis=new Quaternion();
  let frame=framing(mode,1.6),aspect=1.6,seen=new Vector3(9,9,9),seenWheel=9,sinceShadow=9,L=null,clock=12,glow=0,drive=null,frameNo=0,setMirrors=true,fade=0,shown=null,from=null,goal=null;
  const DAY={dir:new Vector3(.45,.6,-.35).normalize(),sun:new Color(3.4,3.0,2.5),sky:new Color(.95,1.15,1.45),ground:new Color(.55,.5,.42)};
  let tube=0;
  /* world.sun: {dir, color, intensity, fill (hemisphere light), horizon, environment} or plain {dir,color,sky,ground,haze}; tunnel, shade and canopy are optional */
  function readLight(s,d,dt){
    const relative=!!s?.relative,dir=s?.dir||s?.direction?V(s.dir||s.direction).normalize():DAY.dir.clone(),sun=colour(s?.color||s?.sun,DAY.sun).multiplyScalar(s?.intensity??1),f=s?.fill;
    const sky=f?.color?f.color.clone().multiplyScalar(f.intensity):colour(s?.sky||(f?.isColor?f:null),DAY.sky),ground=f?.groundColor?f.groundColor.clone().multiplyScalar(f.intensity):colour(s?.ground,DAY.ground);
    const low=s?.horizon?colour(s.horizon,DAY.sky).multiplyScalar(Math.PI):colour(s?.haze||s?.low,sky.clone().lerp(new Color(1.05,1,.93).multiplyScalar(luma(sky)*1.15),.55));
    tube+=((s?.tunnel??(d.tunnel?1:0))-tube)*(dt?1-Math.exp(-dt*4.5):1);if(tube<.004)tube=0;
    const tunnel=clamp(tube),shade=clamp(s?.shade??1)*(1-tunnel);
    return {dir,relative,rear:s?.rear||null,cast:s?.shadow!==false,sun,sky:sky.multiplyScalar(1-tunnel*.985),ground:ground.multiplyScalar(1-tunnel*.97),low:low.multiplyScalar(1-tunnel*.985),tunnel,shade,canopy:clamp(s?.canopy||0),env:tunnel<.5?s?.environment||s?.env||null:null}
  }
  function placeMirrors(){
    for(const m of mirrors){
      const s=m.spec,p=new Vector3(...s.at);if(s.shift)p.addScaledVector(new Vector3(...s.shift),frame.upright);if(m.rear){p.x=mix(p.x,spec.eye[0]*.90,frame.upright);p.y+=.062*frame.upright;p.z+=.02*frame.upright}const size=m.rear?1-.2*frame.upright:1;m.w=s.w*size;m.h=s.h*size;
      const a=new Vector3(...spec.eye).add(new Vector3(0,0,frame.forward)).sub(p).normalize(),b=new Vector3(...s.see).sub(p).normalize(),N=a.add(b).normalize();
      const X=new Vector3(0,1,0).cross(N).normalize(),Y=N.clone().cross(X);m.group.matrixAutoUpdate=false;m.base.makeBasis(X,Y,N).scale(new Vector3(size,size,size)).setPosition(p);m.matrix.copy(m.base);m.group.matrix.copy(m.base);m.group.matrixWorldNeedsUpdate=true
    }
    for(const p of spec.parts)if(p.shift){const m=meshes[p.name];m.position.set(...p.shift).multiplyScalar(frame.upright)}
    setMirrors=false
  }
  const api={
    mode,eye,scene,camera,stats,mirrors,level,uniforms:U,
    resize(w,h){aspect=w/Math.max(1,h);frame=framing(mode,aspect);setMirrors=true;if(meshes.top)meshes.top.visible=frame.upright<.75},
    /* state = {drive: drive.state, light: world.sun, time: 0..24, look:{yaw,pitch}} */
    update(state,dt=0){
      const d=drive=state.drive||state,b=d.body||{roll:0,pitch:0,heave:0},h=d.head||{x:0,y:0,z:0,yaw:0,pitch:0,roll:0},pose=d.pose||{heading:(d.heading||0)*rad,pitch:0,bank:0};
      if(setMirrors)placeMirrors();clock=state.time??clock;
      /* body on its springs, then the head in the body */
      const py=spec.pivot??.35;body.makeRotationFromEuler(e0.set(b.pitch,0,-b.roll,'YXZ'));
      const v=new Vector3(0,-py,0).applyMatrix4(body);body.setPosition(v.x,v.y+py+b.heave,v.z);
      camera.position.set(spec.eye[0]+h.x,spec.eye[1]+h.y,spec.eye[2]+h.z+frame.forward);
      const look=state.look||{yaw:0,pitch:0},turned=clamp(Math.abs(look.yaw)/1.2);
      camera.rotation.set(frame.pitch*rad*(1-turned*.4)+h.pitch+(look.pitch||0),-(h.yaw+(look.yaw||0)),-h.roll,'YXZ');
      if(camera.aspect!==aspect||camera.fov!==frame.fov){camera.aspect=aspect;camera.fov=frame.fov;camera.updateProjectionMatrix()}
      camera.updateMatrixWorld();
      const W=inv.multiplyMatrices(body,camera.matrixWorld),p=new Vector3().setFromMatrixPosition(W);e0.setFromRotationMatrix(W,'YXZ');
      eye.x=p.x;eye.y=p.y;eye.z=p.z;eye.yaw=-e0.y;eye.pitch=e0.x;eye.roll=-e0.z;eye.fov=frame.fov;
      /* light, turned into the frame of the vehicle */
      L=readLight(state.light,d,dt);
      chassis.setFromEuler(e0.set(pose.pitch,-pose.heading,-pose.bank,'YXZ'));q0.setFromRotationMatrix(body);chassis.multiply(q0).invert();
      const high=L.dir.y;L.high=high;const dir=L.dir.applyQuaternion(L.relative?q0.invert():chassis);
      /* another light (a photograph instead of the 3D land): over in half a second, not at once */
      const aim={dir:dir.clone(),sky:luma(L.sky),sun:luma(L.sun)};
      if(goal&&dt>0){if(dir.distanceTo(goal.dir)>.3||Math.abs(aim.sky-goal.sky)>.35||Math.abs(aim.sun-goal.sun)>1){fade=1;from=shown}if(fade>0){fade=Math.max(0,fade-dt/.55);const k=fade*fade*(3-2*fade);for(const c of ['sun','sky','ground','low'])L[c].lerp(from[c],k);dir.lerp(from.dir,k).normalize()}}
      goal=aim;shown={dir:dir.clone(),sun:L.sun.clone(),sky:L.sky.clone(),ground:L.ground.clone(),low:L.low.clone()};const up=smooth(-.03,.05,high);
      const S=U.uSun.value.copy(dir);if(S.y<.02)S.y=.02;
      sunLight.position.copy(sunLight.target.position).addScaledVector(dir,3);sunLight.color.copy(L.sun);sunLight.intensity=L.shade*up;sunLight.shadow.autoUpdate=sunLight.intensity>.002; /* in the shade it stays in the scene without light: taking it out would make every material of the vehicle anew, a second's halt at each first shadow */
      const lift=spec.lift??1.55,lamp=L.tunnel?Math.pow(.5+.5*Math.cos((d.m||0)/16*2*Math.PI),3)*1.15+.16:0;
      /* never quite black: moonlight, and at night the lit road shines back into the car */
      const n=1-smooth(.02,.30,luma(L.sky)),back=lights.on*n;L.sky.r+=.050*n;L.sky.g+=.062*n;L.sky.b+=.092*n;L.ground.r+=.02*n+.20*back;L.ground.g+=.022*n+.18*back;L.ground.b+=.03*n+.14*back;
      U.uSky.value.copy(L.sky).multiplyScalar(lift);U.uGround.value.copy(L.ground).multiplyScalar(lift);
      const enter=L.shade*up*clamp(dir.y+.25)*.05;
      U.uBounce.value.set((L.sky.r*.13+L.ground.r*.13+L.sun.r*enter)*1.08,(L.sky.g*.13+L.ground.g*.13+L.sun.g*enter)*.90,(L.sky.b*.13+L.ground.b*.13+L.sun.b*enter)*.76).multiplyScalar(lift);
      U.uLamp.value.setRGB(1,.72,.42).multiplyScalar(lamp*L.tunnel);U.uShade.value=L.shade*up;U.uCanopy.value=L.canopy;U.uRoll.value=(d.m||0)%4096;
      const dusk=1-smooth(.10,.75,luma(L.sky)+luma(L.sun)*.12*L.shade*up);glow+=(dusk-glow)*(dt?1-Math.exp(-dt*2.5):1);
      U.uGlow.value=.05+glow*.95;faceMat.emissiveIntensity=.02+glow*.62;liveMat.emissiveIntensity=(mode==='bicycle'?.10:.02)+glow*.5;faceMat.emissive.setRGB(1,.86,.62);
      if(screenMat){screenMat.uniforms.uSunC.value.copy(L.sun);screenMat.uniforms.uTop.value.copy(U.uSky.value).multiplyScalar(.0065);const t=screenMat.uniforms.uTop.value,k=L.shade*up*clamp(dir.y)*.0048;t.r+=L.sun.r*k*1.1;t.g+=L.sun.g*k;t.b+=L.sun.b*k*.86}
      const open=mode!=='auto';L.dir=dir;refl.update(L,Q.env,!L.env);inside.envMap=faceMat.envMap=liveMat.envMap=shine.envMap=refl.inside;
      /* paint and outside chrome mirror the world's own sky if it gives one, turned with the road */
      if(L.env){outsideM.envMap=L.env;outsideM.envMapRotation.setFromQuaternion(chassis,'YXZ')}else{outsideM.envMap=refl.outside;outsideM.envMapRotation.set(0,0,0)}
      if(open)for(const k of [inside,faceMat,liveMat,shine]){k.envMap=outsideM.envMap;k.envMapRotation.copy(outsideM.envMapRotation)}
      /* the road under the vehicle does not lean with the body */
      if(shade){const a=luma(L.sun)*Math.max(0,dir.y)*L.shade*up,b=luma(L.sky)*.9,k=L.cast&&state.shadow!==false?a/(a+b+.02)*.80:0;shade.mesh.visible=k>.02;shade.U.uDark.value=k;shade.U.uSun.value.copy(dir);if(dir.y<.09)shade.U.uSun.value.setY(.09).normalize();shade.mesh.matrix.copy(body).invert();shade.mesh.matrixWorldNeedsUpdate=true}
      /* lamps: on at dusk and in tunnels; in the frame of the vehicle, nodding with the body */
      const want=Math.max(dusk>.45?1:0,L.tunnel>.25?1:0);lights.on+=(want-lights.on)*(dt?1-Math.exp(-dt*7):1);if(lights.on<.003)lights.on=0;
      for(const l of lamps){l.at.set(...l.base.at);l.dir.set(...l.base.dir).normalize();if(spec.steered&&l.base.turns!==false){l.at.applyMatrix4(bars.matrix);l.dir.transformDirection(bars.matrix)}l.at.applyMatrix4(body);l.dir.transformDirection(body)}
      /* moving parts */
      spec.animate?.({d,dt,hands,meshes,live,units,clock,rad,night:glow>.5,M4,bars});if(spec.steered)for(const q of mirrors)q.matrix.multiplyMatrices(bars.matrix,q.base);
      const turn=d.wheel||0;sinceShadow+=dt;
      if((seen.distanceToSquared(dir)>2e-5||Math.abs(turn-seenWheel)>.03)&&sinceShadow>=Q.gap){sunLight.shadow.needsUpdate=true;seen.copy(dir);seenWheel=turn;sinceShadow=0}
      drive=d;return eye
    },
    /* mirrors: call once for each picture, before world.render */
    mirrorPass(world,m=drive?.m||0){
      if(!mirrors.length||!drive||!L)return 0;const real=typeof world?.mirror==='function';
      frameNo++;let done=0;const r=real?world.road.at(m):{x:0,y:0,z:0},pose=new Matrix4().makeRotationFromEuler(e0.set(r.pitch||0,-(r.heading||0),-(r.bank||0),'YXZ')).setPosition(r.x,r.y,r.z).multiply(body);
      for(const q of mirrors){
        q.age++;if(q.age<q.every||done)continue;                                   // never two in one picture
        const c=new Vector3().setFromMatrixPosition(q.matrix).project(camera);if(c.z>1||Math.abs(c.x)>1.25||Math.abs(c.y)>1.3)continue;
        q.age=0;done++;q.local.aim(camera.position,{matrix:q.matrix,w:q.w,h:q.h,wide:q.spec.wide});
        const w=q.camera;w.near=q.local.near;w.box=q.local.box;w.matrixAutoUpdate=false;w.matrix.multiplyMatrices(pose,q.local.matrix);w.matrix.decompose(w.position,w.quaternion,w.scale);w.updateProjectionMatrix();w.matrixWorld.copy(w.matrix);w.matrixWorldInverse.copy(w.matrixWorld).invert();
        if(real)world.mirror(q.target,w);else rear.draw(renderer,q.target,q.local,L,m);
        /* the car itself in the mirror: rear seats and window, or the flank */
        const old=renderer.getRenderTarget(),ac=renderer.autoClear,hide=[],topWas=meshes.top?.visible;car.traverse(o=>{if(o.isMesh&&o.visible){const keep=q.rear?(o===meshes.body||o===meshes.top):mode==='auto'&&o===meshes.outer;if(!keep){o.visible=false;hide.push(o)}}});
        if(q.rear&&meshes.top)meshes.top.visible=true;
        renderer.autoClear=false;renderer.setRenderTarget(q.target);renderer.clearDepth();q.local.matrixWorld.copy(q.local.matrix);renderer.render(scene,q.local);
        for(const o of hide)o.visible=true;if(meshes.top)meshes.top.visible=topWas;renderer.setRenderTarget(old);renderer.autoClear=ac;q.mat.uniforms.on.value=1
      }
      return done
    },
    /* what lies behind, when there is no 3D world: see stage.mjs; nothing = a plain road */
    behind(p){rear.picture(p);for(const q of mirrors)q.age=99},
    lights,lampUniforms:lampU,
    /* the lamps in the world: r = road.at(m) -> uniforms for LAMP_GLSL (always the same objects) */
    lampsAt(r){const M=new Matrix4().makeRotationFromEuler(e0.set(r.pitch||0,-(r.heading||0),-(r.bank||0),'YXZ')).setPosition(r.x,r.y,r.z),v=new Vector3();for(let i=0;i<2;i++){const l=lamps[i],a=lampU.uLampAt.value[i],b=lampU.uLampTo.value[i];if(!l){a.w=0;continue}v.copy(l.at).applyMatrix4(M);a.set(v.x,v.y,v.z,l.intensity*lights.on);v.copy(l.dir).transformDirection(M);b.set(v.x,v.y,v.z,0)}return lampU},
    /* over the finished world, in the same canvas */
    draw(r=renderer){const ac=r.autoClear;r.autoClear=false;r.clearDepth();r.render(scene,camera);r.autoClear=ac},
    /* the vehicle on the screen, in the mirrors, and what the mirrors show: for warm.mjs */
    get glass(){return mirrors[0]?.target||null},
    parts(){const q=mirrors[0];return [{scene,camera},...(q?[{scene,camera:q.local,target:q.target},{scene:rear.scene,camera:q.local,target:q.target}]:[])]},
    dispose(){for(const o of own)o.dispose?.();refl.dispose();sunLight.dispose()}
  };
  const s=renderer.getSize(new (Object.getPrototypeOf(sunLight.shadow.mapSize).constructor)());api.resize(s.x,s.y);api.meshes=meshes;return api
}
