// The ground: a tree of map tiles, finer near the camera and along the road ahead, each with its own piece of relief and picture.
import {BufferGeometry,BufferAttribute,Mesh,ShaderMaterial,ShaderLib,UniformsUtils,Texture,DataTexture,RedFormat,UnsignedByteType,LinearFilter,LinearMipmapLinearFilter,SRGBColorSpace,NoColorSpace,ClampToEdgeWrapping,Sphere,Vector3,Vector4,Vector2,Frustum,Matrix4,Box3,FrontSide} from '../lib/three.mjs';
import {HAZE_PARS} from './sky.mjs';
import {clamp} from './util.mjs';
const MOD=1024;                                                    // detail patterns are measured from here, so they run on across tiles
const VERT=s=>s.replace('#include <common>',`#include <common>
attribute float aHp;attribute vec4 aV;varying vec4 vVg;uniform float uMorph;uniform vec4 uUv;uniform vec4 uUvP;uniform float uSize;uniform vec2 uOff;varying vec2 vPu;varying vec2 vPp;varying vec2 vTu;varying vec3 vG;varying vec3 vWN;varying vec3 vRel;`)
.replace('#include <begin_vertex>',`vec3 transformed=vec3(position.x,mix(aHp,position.y,uMorph),position.z);
vTu=position.xz/uSize;vPu=uUv.xy+vTu*uUv.z;vPp=uUvP.xy+vTu*uUvP.z;vG=vec3(position.x+uOff.x,transformed.y,position.z+uOff.y);vWN=normal;vVg=aV;
vRel=(modelMatrix*vec4(transformed,1.)).xyz-cameraPosition;`);
const FRAG=s=>s.replace('#include <common>',`#include <common>
uniform sampler2D tPic,tPicP,tDet,tNor,tMask;uniform float uMorph,uRes,uTexel,uGain,uWater,uDry,uSat;uniform vec4 uPortA[4];uniform vec4 uPortB[4];uniform vec3 uSunC;
varying vec2 vPu;varying vec2 vPp;varying vec2 vTu;varying vec3 vG;varying vec3 vWN;varying vec3 vRel;varying vec4 vVg;
${HAZE_PARS}
vec3 cubic(sampler2D t,vec2 uv,float n){               // smooth enlargement of coarse pictures
  vec2 st=uv*n-.5,i=floor(st),f=st-i;vec2 f2=f*f,f3=f2*f;vec2 w0=(1.-f)*(1.-f)*(1.-f)/6.,w1=(4.-6.*f2+3.*f3)/6.,w2=(1.+3.*f+3.*f2-3.*f3)/6.,w3=f3/6.;
  vec2 g0=w0+w1,g1=w2+w3,h0=(i-.5+w1/g0+.0)/n,h1=(i+1.5+w3/g1)/n;
  return (texture2D(t,vec2(h0.x,h0.y)).rgb*g0.x+texture2D(t,vec2(h1.x,h0.y)).rgb*g1.x)*g0.y+(texture2D(t,vec2(h0.x,h1.y)).rgb*g0.x+texture2D(t,vec2(h1.x,h1.y)).rgb*g1.x)*g1.y;}
float gWater;vec3 picW0;vec3 gN;`)
.replace('#include <map_fragment>',`
  for(int i=0;i<4;i++){vec4 a=uPortA[i],b=uPortB[i];if(b.w<.5)continue;vec3 q=vRel-a.xyz;float al=q.x*b.x-q.z*b.y,la=q.x*b.y+q.z*b.x;if(al>-3.&&al<b.z&&abs(la)<a.w&&q.y>-1.2&&q.y<4.9)discard;}
  float dist=length(vRel);vec3 N=normalize(vWN);float steep=1.-N.y;
  vec3 pic=uRes>3.?cubic(tPic,vPu,uTexel):texture2D(tPic,vPu).rgb;
  if(uMorph<.995)pic=mix(texture2D(tPicP,vPp).rgb,pic,uMorph);
  // on steep ground the picture is stretched: keep only its colour there, the pattern comes from the sides
  float st=smoothstep(.12,.30,steep);
  if(st>0.&&uRes<3.){float bias=max(0.,log2(3.2/max(uRes,dist*.0014)));pic=mix(pic,texture2D(tPic,vPu,bias).rgb,st*.88);}
  pic*=uGain;
  float strip=0.;
  if(vVg.a>.004){ // the edge of the road: gravel, then short grass, over the road of the picture
    float nv=texture2D(tDet,vG.xz*.17).a*.55+texture2D(tDet,vG.xz*.71).b*.45,dm=(1.-vVg.a)*6.-.5+(nv-.5)*3.4;
    vec3 vc=pow(vVg.rgb,vec3(2.2))*uGain;float vl=dot(vc,vec3(.3,.55,.15));strip=1.-smoothstep(.1,1.2,dm);
    vc=mix(vc,mix(vec3(vl),vc,.45)*vec3(1.10,1.02,.90),strip);pic=mix(pic,vc,1.-smoothstep(1.3,3.1,dm));}
  vec3 picW=pic;float wm=0.;if(uWater>.5)wm=smoothstep(.40,.62,texture2D(tMask,vTu).r)*(1.-smoothstep(mix(.02,.003,smoothstep(500.,2500.,dist)),mix(.07,.014,smoothstep(500.,2500.,dist)),steep));   // far shores are coarse: only what is really flat is water
  #ifndef SATELLITE
  {float L=dot(pic,vec3(.3,.55,.15)),bl=smoothstep(.96,1.22,pic.b/(pic.g+.004))*(1.-smoothstep(.10,.30,L))*(1.-wm);pic=mix(pic,(L*1.25+.012)*vec3(1.10,1.02,.76),bl*.85);}   // sea of the picture on a cliff, blue shade: colours of the land
  #endif
  #ifndef SATELLITE
  {float L=dot(pic,vec3(.3,.55,.15)),da=(1.-smoothstep(.012,.075,L))*(1.-smoothstep(60.,420.,dist))*(1.-wm)*.9;pic=mix(pic,vec3(.050,.058,.026)+pic*.55,da);}   // what lies in the shade of the picture's own trees gets its light back near the road: our trees throw their own shade
  #endif
  #ifdef SATELLITE
  {float L=dot(pic,vec3(.3,.55,.15));
   float bl=smoothstep(.62,.98,pic.b/(pic.g+.004))*(1.-smoothstep(.28,.5,L));pic=mix(pic,L*vec3(1.13,1.03,.66),bl*.80);          // haze and shade make it blue: back to earth
   float da=(1.-smoothstep(.010,.060,L))*.86;pic=mix(pic,vec3(.054,.060,.030)+pic*.5,da);}   // the shaded side of the mountains gets its light back
  #endif
  // a face steeper than about 45 degrees is rock: no grass, no stretched picture, at every distance
  {float cl=smoothstep(.27,.44,steep)*(1.-wm);if(cl>0.){float bias=max(0.,log2(24./max(uRes,.2)));vec3 av=mix(pic,texture2D(tPic,vPu,min(bias,6.)).rgb*uGain,.8);av=mix(av,vec3(.26,.235,.185),smoothstep(1.25,1.8,av.b/(av.g+.004)));/* blue of the sea on a rock */float L=clamp(dot(av,vec3(.3,.55,.15)),ROCKLOW,.42);pic=mix(pic,mix(vec3(L)*vec3(1.09,1.,.86),av,.28),cl*.92);}}
  float sum=pic.r+pic.g+pic.b+.02,grn=(pic.g*2.-pic.r-pic.b)/sum,lum=dot(pic,vec3(.3,.55,.15));
  float coarse=smoothstep(.25,2.5,uRes);
  float wr=smoothstep(.22,.46,steep+(texture2D(tDet,vG.xz*.031).a-.5)*.26-max(grn,0.)*1.5);
  #ifdef SATELLITE
  wr=max(wr,smoothstep(.33,.52,steep+(texture2D(tDet,vG.xz*.023+.4).a-.5)*.34));
  #endif
  float wg=smoothstep(-.01,.16,grn)*(1.-wr)*(1.-strip);
  vec3 nn=vec3(0.);float k=1.;
  float f1=1.-smoothstep(18.,60.,dist),f2=1.-smoothstep(120.,420.,dist),f3=1.-smoothstep(900.,3200.,dist);
  vec4 q2=texture2D(tDet,vG.xz*.113),q3=texture2D(tDet,vG.xz*.0171+.37);
  float flat_=1.;vec3 w3=pow(abs(N),vec3(4.));w3/=w3.x+w3.y+w3.z;
  #define TR4(s) (texture2D(tDet,vG.zy*s)*w3.x+texture2D(tDet,vG.xz*s)*w3.y+texture2D(tDet,vG.xy*s)*w3.z)
  if(st>.02){q2=mix(q2,TR4(.113),st);q3=mix(q3,TR4(.0171),st);}
  if(f1>0.){vec4 q1=texture2D(tDet,vG.xz*.57);if(st>.02)q1=mix(q1,TR4(.57),st);float v=mix(q1.b,q1.r,wg);flat_*=mix(1.,.38+1.24*v,f1*(.55+.35*coarse));vec4 t=texture2D(tNor,vG.xz*.57);nn.xz+=(t.zw-.5)*mix(1.1,.5,wg)*f1;}
  flat_*=mix(1.,.45+1.1*q3.a,st*f3*.7);
  {float v=mix(q2.b,q2.r,wg);flat_*=mix(1.,.5+v,f2*(.30+.45*max(coarse,st)));vec4 t=texture2D(tNor,vG.xz*.113);nn.xz+=(t.zw-.5)*.45*f2*(.4+coarse);}
  
  #ifdef SATELLITE
  flat_*=mix(1.,.55+.9*q3.a,f3*.55);
  #endif
  
  float rock=1.;
  if(wr>.01){vec3 w=pow(abs(N),vec3(4.));w/=w.x+w.y+w.z;
    #define TRI(s) (texture2D(tDet,vG.zy*s)*w.x+texture2D(tDet,vG.xz*s)*w.y+texture2D(tDet,vG.xy*s)*w.z)
    float a=TRI(vec2(.036,.05)).g,b=TRI(vec2(.17,.21)).g;rock=mix(1.,.22+1.56*a,.85*max(f3,.3))*mix(1.,.30+1.4*b,f2*.85);
    if(f2>0.)rock*=mix(1.,.30+1.4*TRI(.47).g,f2*f2*.7);if(f1>0.)rock*=mix(1.,.45+1.1*TRI(1.31).g,f1*.7);
    vec2 r1=(texture2D(tNor,vG.zy*vec2(.17,.21)).xy-.5)*w.x+(texture2D(tNor,vG.xy*vec2(.17,.21)).xy-.5)*w.z;nn+=(vec3(r1.x*w.z,r1.y,r1.x*w.x)*1.5)*f2*wr;}
  k=mix(flat_,rock,wr);
  #ifdef SATELLITE
    // only 10 m colours here: lay scrub, bare rock and dry grass over them by slope, height and colour
    float n1=texture2D(tDet,vG.xz*.0083).a,n2=texture2D(tDet,vG.xz*.041+.2).a,n3=texture2D(tDet,vG.xz*.21+.6).a;
    float veg=smoothstep(-.01,.12,grn),blob=smoothstep(.47,.60,n2*.5+n3*.35+n1*.3-.08);
    vec3 bush=pic*vec3(.50,.60,.42),open=mix(pic*1.28+vec3(.030,.022,.006),pic*1.1,veg*.4);
    float near2=1.-smoothstep(500.,2600.,dist);
    pic=mix(pic,mix(open,bush,blob*(.35+.65*veg)*(1.-wr*.6)),.85*near2*(1.-smoothstep(.45,.75,lum)));
    vec3 stone=mix(vec3(lum),vec3(.46,.42,.355),.55)*mix(vec3(1.),pic/(lum+.02),.30);
    pic=mix(pic,stone,smoothstep(.30,.58,steep+(n2-.5)*.4)*.8*near2);
  #endif
  pic=mix(vec3(lum),pic,1.08);diffuseColor.rgb=pic*k;
  gN=normalize(N+nn);
  picW0=min(picW,vec3(.10,.17,.20));gWater=wm;
`)
.replace('#include <normal_fragment_begin>',`vec3 normal=normalize((viewMatrix*vec4(gN,0.)).xyz);vec3 nonPerturbedNormal=normal;`)
.replace('#include <normal_fragment_maps>','')
.replace('#include <opaque_fragment>',`
  // the picture already holds the light of its day: ours only shapes it
  if(gWater>0.){
    vec3 v=normalize(vRel);float t=uHaze.w;vec2 p=vG.xz;float far=smoothstep(250.,3500.,dist);
    vec2 a=texture2D(tNor,p*.071+vec2(t*.011,t*.017)).zw+texture2D(tNor,p*.193-vec2(t*.031,-t*.019)).zw-1.;
    vec2 b=texture2D(tNor,p*.013+vec2(-t*.004,t*.006)).xy+texture2D(tNor,p*.0043+vec2(t*.0021,t*.0013)).xy-1.;
    vec3 n=normalize(vec3((a*.20*(1.-far)+b*.30)*(.55-.25*far),1.).xzy);
    vec3 r=reflect(v,n);r.y=abs(r.y);float fr=.02+.98*pow(1.-max(dot(-v,n),0.),5.);fr*=1.-.38*far;
    float m=texture2D(tMask,vTu).r;float deep=smoothstep(.62,1.,m);
    vec3 body=mix(picW0*vec3(.62,1.0,1.05)+vec3(.0,.018,.022),picW0*vec3(.55,.80,.95)+vec3(.0,.006,.014),deep)*(.35+.65*clamp(uSunC.g*.4,0.,1.));
    float sp=max(dot(r,uSunDir),0.);vec3 w=mix(body,skyBase(normalize(r)),clamp(fr,0.,1.));
    w+=uSunC*(pow(sp,420.)*5.5+pow(sp,60.)*.16)*(1.-far*.35);
    float fo=texture2D(tDet,p*.09+a*.1+t*.004).b*texture2D(tDet,p*.31-t*.01).a;float edge=(1.-smoothstep(.55,.90+.06*sin(t*.55+p.x*.05),m));
    w=mix(w,vec3(.86,.90,.92)*(.25+.75*clamp(uSunC.g*.45,0.,1.)),smoothstep(.20,.40,fo*(.55+edge*1.1))*edge*.6*(1.-smoothstep(90.,700.,dist)));
    outgoingLight=mix(outgoingLight,w,gWater);
  }
  outgoingLight=haze(outgoingLight,vRel);
  #include <opaque_fragment>`);
export function groundMaterial(shared,tex,sat){
  const u={...UniformsUtils.clone(ShaderLib.lambert.uniforms),...shared,tPic:{value:null},tPicP:{value:null},tDet:{value:tex.det},tNor:{value:tex.nor},tMask:{value:null},uMorph:{value:1},uUv:{value:new Vector4(0,0,1,0)},uUvP:{value:new Vector4(0,0,1,0)},uSize:{value:1},uOff:{value:new Vector2()},
    uRes:{value:1},uTexel:{value:256},uGain:{value:1},uWater:{value:0},uDry:{value:0},uSat:{value:0}};
  return new ShaderMaterial({uniforms:u,vertexShader:VERT(ShaderLib.lambert.vertexShader),fragmentShader:FRAG(ShaderLib.lambert.fragmentShader),lights:true,side:FrontSide,defines:sat?{SATELLITE:1,ROCKLOW:'.17'}:{ROCKLOW:'.085'}})
}
/* index lists for the four quarters of a tile, all 16 combinations */
function indices(G){
  const n=G+1,h=G/2,V=n*n,quarter=(qx,qz)=>{
    const o=[],x0=qx*h,z0=qz*h;for(let j=z0;j<z0+h;j++)for(let i=x0;i<x0+h;i++){const a=j*n+i,b=a+1,c=a+n,d=c+1;(i+j)&1?o.push(a,c,b,b,c,d):o.push(a,c,d,a,d,b)}
    const wall=(e,get,flip)=>{for(let i=0;i<h;i++){const p=i+(e<2?x0:z0),a=get(p),b=get(p+1),c=V+e*n+p,d=c+1;flip?o.push(a,b,c,b,d,c):o.push(a,c,b,b,c,d)}};
    if(!qz)wall(0,p=>p,true);else wall(1,p=>G*n+p,false);if(!qx)wall(2,p=>p*n,false);else wall(3,p=>p*n+G,true);return o};
  const q=[quarter(0,0),quarter(1,0),quarter(0,1),quarter(1,1)],out=[];
  for(let m=0;m<16;m++){const l=[];for(let i=0;i<4;i++)if(m>>i&1)l.push(...q[i]);out.push(new BufferAttribute(new Uint16Array(l),1))}
  return out
}
class Tile{constructor(z,x,y,up){this.z=z;this.x=x;this.y=y;this.up=up;this.id=z+'/'+x+'/'+y;this.state=0;this.kids=null;this.used=0;this.lo=up?up.lo:-10;this.hi=up?up.hi:3000;this.morph=0;this.tried=0}}
export class Ground{
  constructor({frame,root,ask,mats,G,far,maxZ,anisotropy,budget,shadows}){
    Object.assign(this,{frame,root,ask,mats,G,far,maxZ,budget});this.aniso=anisotropy;this.tiles=new Map();this.tex=new Map();this.idx=indices(G);this.tops=new Map();this.live=0;this.fru=new Frustum();this.m=new Matrix4();this.box=new Box3();this.queue=[];this.pend=0;this.tick=0;this.shown=[];this.arrive=[];this.shadows=shadows;this.off={x:0,z:0};this.lastRes=0
  }
  tile(z,x,y,up){const id=z+'/'+x+'/'+y;let t=this.tiles.get(id);if(!t){t=new Tile(z,x,y,up);[t.gx,t.gz,t.size]=this.frame.tile(z,x,y);this.tiles.set(id,t)}else t.up=up;return t}      // the parent may have been dropped and made anew
  /* choose what is drawn from here and what is fetched next. eyes = [{x,y,z,w}] in route metres; the first is the camera */
  update(eyes,cam,now,rear){
    // what the mirrors see: land in a wide wedge behind the vehicle, drawn simpler
    const behind=t=>{if(!rear)return false;const cx=t.gx+t.size/2-rear.x,cz=t.gz+t.size/2-rear.z,l=Math.hypot(cx,cz),r=t.size*.71;if(l<r+45)return true;return Math.acos(clamp((cx*rear.dx+cz*rear.dz)/l,-1,1))-Math.asin(r/l)<.72};
    this.tick++;const T=9,[cx,cy]=this.frame.tileAt(T,eyes[0].x,eyes[0].z);this.want=[];
    this.m.multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse);this.fru.setFromProjectionMatrix(this.m,cam.coordinateSystem,cam.reversedDepth);
    for(const t of this.shown)t.mask=0;const shown=[];
    const seen=t=>{const b=this.box;b.min.set(t.gx-this.off.x,t.lo-2,t.gz-this.off.z);b.max.set(b.min.x+t.size,t.hi+2,b.min.z+t.size);return this.fru.intersectsBox(b)};
    const near=t=>{let best=1e9;for(const e of eyes){const dx=Math.max(t.gx-e.x,0,e.x-t.gx-t.size),dz=Math.max(t.gz-e.z,0,e.z-t.gz-t.size),dy=Math.max(t.lo-e.y,0,e.y-t.hi),d=Math.sqrt(dx*dx+dz*dz+dy*dy)*e.w;if(d<best)best=d}return best};
    const visit=t=>{
      t.used=this.tick;const vis=seen(t),d=near(t),back=!vis&&behind(t),e=back&&d>70?d*2.3:d;
      if(t.state!==2){if(!t.state&&!(this.lean&&!vis&&!back&&d>900))this.want.push([t,(vis?1:back?.5:.12)*t.size/(d+t.size*.4)*(t.z<13?2.2:1)]);return false}
      let mask=15;
      if(t.z<this.maxZ&&e<this.far*this.boost*t.size*(t.z<13?.72:t.z<17?.80:1)&&(vis||back||d<70)){
        t.kids||=[0,1,2,3].map(i=>this.tile(t.z+1,t.x*2+(i&1),t.y*2+(i>>1),t));
        for(let i=0;i<4;i++)if(visit(t.kids[i]))mask&=~(1<<i)
      }
      if(mask&&(vis||back)){t.mask=mask;shown.push(t)}else t.mask=0;
      return true
    };
    for(let j=-1;j<=1;j++)for(let i=-1;i<=1;i++)visit(this.tile(T,cx+i,cy+j,null));
    for(const t of this.shown)if(!t.mask&&t.mesh)t.mesh.visible=false;
    for(const t of shown){t.mesh.visible=true;if(t.im!==t.mask){t.im=t.mask;t.mesh.geometry.setIndex(this.idx[t.mask])}}
    this.shown=shown;
    this.want.sort((a,b)=>b[1]-a[1]);
    for(const [t] of this.want){if(this.pend>=this.slots)break;if(t.tried>3||t.wait>now)continue;t.state=1;this.pend++;this.ask({t:'tile',id:t.id})}
    this.open=this.want.length;
    if(this.live>this.budget)this.clean()
  }
  slots=10;boost=1;
  receive(m){this.arrive.push(m)}
  /* put a few new tiles on the graphics card per frame, never all at once */
  settle(n,now){while(n-->0&&this.arrive.length){const m=this.arrive.shift();this.build(m,now)}}
  texture(key,bmp,res){
    let e=this.tex.get(key);if(e||!bmp)return e;
    const t=new Texture(bmp);t.flipY=false;t.colorSpace=SRGBColorSpace;t.generateMipmaps=true;t.minFilter=LinearMipmapLinearFilter;t.magFilter=LinearFilter;t.wrapS=t.wrapT=ClampToEdgeWrapping;t.anisotropy=this.aniso;t.needsUpdate=true;t.onUpdate=()=>{bmp.close?.();t.onUpdate=null};
    e={t,n:0,size:bmp.width};this.tex.set(key,e);this.prepare?.(t); /* on the card now, one after the other: four finer tiles that replace a coarse one would otherwise all go there in the same frame */return e
  }
  build(m,now){
    const t=this.tiles.get(m.id);this.pend--;if(!t){if(m.bmp){this.ask({t:'drop',key:m.key});m.bmp.close()}return}
    const G=this.G,g=new BufferGeometry();g.setAttribute('position',new BufferAttribute(m.P,3));g.setAttribute('normal',new BufferAttribute(m.N,4,true));g.setAttribute('aHp',new BufferAttribute(m.E,1));g.setAttribute('aV',new BufferAttribute(m.R,4,true));
    t.P=m.P;t.lo=m.lo;t.hi=m.hi;g.boundingSphere=new Sphere(new Vector3(t.size/2,(m.lo+m.hi)/2,t.size/2),Math.hypot(t.size*.71,(m.hi-m.lo)/2));
    t.key=m.key;if(m.key){const e=this.texture(m.key,m.bmp);if(e){e.n++;t.tex=e;t.uv=m.uv}else{this.ask({t:'pic',key:m.key});t.uv=m.uv;t.lost=true}}
    t.src=m.src;t.res=m.res||10;t.rz=m.rz;t.gain=this.gains?.[m.src]||1;
    if(m.mask){const k=new DataTexture(m.mask,64,64,RedFormat,UnsignedByteType);k.magFilter=k.minFilter=LinearFilter;k.colorSpace=NoColorSpace;k.unpackAlignment=1;k.needsUpdate=true;t.maskT=k}
    const mesh=new Mesh(g,m.src==='sat'&&!m.syn?this.mats.sat:this.mats.aerial);mesh.position.set(t.gx,0,t.gz);mesh.matrixAutoUpdate=false;mesh.updateMatrix();mesh.receiveShadow=true;mesh.castShadow=this.shadows&&t.z>=17;mesh.visible=false;mesh.frustumCulled=true;
    const ox=((t.gx%MOD)+MOD)%MOD,oz=((t.gz%MOD)+MOD)%MOD;
    mesh.onBeforeRender=(r,s,c,geo,mat)=>{
      const u=mat.uniforms;if(!u?.uMorph)return;
      if(t.tex){u.tPic.value=t.tex.t;u.uUv.value.set(t.uv[0],t.uv[1],t.uv[2],0);u.uTexel.value=t.tex.size}
      const p=t.up?.tex&&t.up.uv?t.up:t;u.tPicP.value=p.tex?.t||null;if(p===t)u.uUvP.value.copy(u.uUv.value);else{const s=p.uv[2]/2;u.uUvP.value.set(p.uv[0]+(t.x&1)*s,p.uv[1]+(t.y&1)*s,s,0)}
      u.uMorph.value=t.morph;u.uSize.value=t.size;u.uOff.value.set(ox,oz);u.uRes.value=t.res;u.uGain.value=t.gain;u.tMask.value=t.maskT||null;u.uWater.value=t.maskT?1:0;mat.uniformsNeedUpdate=true
    };
    t.mesh=mesh;t.im=-1;this.root.add(mesh);t.state=2;t.born=now;t.morph=t.up?.state===2?0:1;this.live++;if(t.morph<1)(this.morphing||=new Set()).add(t)
  }
  animate(now){if(!this.morphing)return;for(const t of this.morphing){t.morph=clamp((now-t.born)/650,0,1);if(t.morph>=1||t.state!==2)this.morphing.delete(t)}}
  picture(m){const e=this.texture(m.key,m.bmp);for(const t of this.tiles.values())if(t.lost&&t.key===m.key){t.tex=e;e.n++;t.lost=false}}
  fail(id,now){const t=this.tiles.get(id);this.pend--;if(t){t.state=0;t.tried++;t.wait=now+1500*t.tried}}
  drop(t){
    if(t.mesh){this.root.remove(t.mesh);t.mesh.geometry.index=null;t.mesh.geometry.dispose();t.maskT?.dispose();this.live--;
      if(t.tex&&--t.tex.n<=0){t.tex.t.dispose();this.tex.delete(t.key);this.ask({t:'drop',key:t.key})}}
    t.tex=t.uv=t.maskT=null;t.state=0;this.tiles.delete(t.id);if(t.up?.kids)t.up.kids=null
  }
  clean(){
    const old=[...this.tiles.values()].filter(t=>t.state===2&&t.used<this.tick-40&&!(t.kids&&t.kids.some(k=>k.state===2||k.state===1))).sort((a,b)=>a.used-b.used);
    for(const t of old.slice(0,Math.max(0,this.live-this.budget*.88)))this.drop(t);
    for(const t of this.tiles.values())if(!t.state&&t.used<this.tick-200)this.drop(t)
  }
  /* height of what is drawn at a place (route metres), null where nothing is loaded */
  height(x,z){
    for(let k=this.maxZ;k>=9;k--){const [a,b]=this.frame.tileAt(k,x,z),t=this.tiles.get(k+'/'+a+'/'+b);if(!t||t.state!==2)continue;
      const G=this.G,q=t.size/G,u=clamp((x-t.gx)/q,0,G-.001),v=clamp((z-t.gz)/q,0,G-.001),i=u|0,j=v|0,f=u-i,g=v-j,P=t.P,o=(j*(G+1)+i)*3+1,p=o+(G+1)*3;
      return (P[o]*(1-f)+P[o+3]*f)*(1-g)+(P[p]*(1-f)+P[p+3]*f)*g}
    return null
  }
  sourceAt(x,z){for(let k=this.maxZ;k>=9;k--){const [a,b]=this.frame.tileAt(k,x,z),t=this.tiles.get(k+'/'+a+'/'+b);if(t?.state===2&&t.src)return t}return null}
  dispose(){for(const t of [...this.tiles.values()])this.drop(t);for(const e of this.tex.values())e.t.dispose()}
}
