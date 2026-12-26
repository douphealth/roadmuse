// Sun, sky, haze and the light they give. One set of colours feeds the sky, the distance haze, the sea and the ground light,
// so that far mountains melt into exactly the sky that stands behind them.
import {CircleGeometry,MeshBasicMaterial,Vector3,Color,ShaderMaterial,Mesh,SphereGeometry,BackSide,DirectionalLight,HemisphereLight,PMREMGenerator,Scene,ShaderChunk} from '../lib/three.mjs';
import {D2R,clamp,mix,smooth} from './util.mjs';
const lerp3=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t);
/* sun height in degrees -> colours (linear light) */
const KEYS=[
 // elev  zenith              horizon             towards sun          sun light           sky light
 [-14,[.004,.007,.017],[.010,.015,.030],[.012,.016,.032],[.10,.13,.22],[.020,.030,.060]],
 [-6, [.018,.035,.095],[.10,.12,.20],  [.42,.20,.13],  [.0,.0,.0],    [.055,.075,.14]],
 [-1, [.050,.105,.26], [.34,.31,.36],  [1.25,.52,.20], [.55,.17,.05], [.13,.16,.25]],
 [4,  [.085,.19,.44],  [.55,.50,.48],  [1.55,.86,.40], [2.3,1.12,.46],[.26,.30,.40]],
 [12, [.105,.25,.59],  [.62,.66,.70],  [1.35,1.05,.72],[3.0,2.05,1.25],[.40,.47,.60]],
 [28, [.105,.27,.66],  [.60,.72,.86],  [1.12,1.05,.95],[3.15,2.62,2.0],[.50,.60,.76]],
 [60, [.095,.255,.66], [.57,.72,.91],  [.95,1.0,1.02], [3.2,2.9,2.48], [.56,.68,.86]],
 [90, [.090,.25,.65],  [.56,.72,.92],  [.92,.99,1.02], [3.2,2.95,2.55],[.57,.70,.88]]];
/* The day the sun is taken from: the travel season, never "today" (nobody plans a trip for December light). Change it only here. */
export const SEASON={north:[5,10],south:[11,10]};                          // month from 0, day: 10 June and 10 December
export const season=lat=>new Date(2026,...(lat<0?SEASON.south:SEASON.north));
export function sunAt(lat,date,hour){                                    // hour = sun time: 12 is noon there
  const start=new Date(date.getFullYear(),0,0),day=(date-start)/864e5,dec=-23.44*Math.cos(2*Math.PI*(day+10)/365)*D2R,ha=(hour-12)*15*D2R,la=lat*D2R;
  const sinE=Math.sin(la)*Math.sin(dec)+Math.cos(la)*Math.cos(dec)*Math.cos(ha),el=Math.asin(clamp(sinE,-1,1));
  const az=Math.atan2(-Math.sin(ha)*Math.cos(dec),Math.cos(la)*Math.sin(dec)-Math.sin(la)*Math.cos(dec)*Math.cos(ha));
  return {el:el/D2R,az,dir:new Vector3(Math.sin(az)*Math.cos(el),Math.sin(el),-Math.cos(az)*Math.cos(el))}
}
export const HAZE_PARS=/* glsl */`
uniform vec3 uSunDir;uniform vec3 uHor;uniform vec3 uGlow;uniform vec3 uZen;uniform vec4 uHaze; // density, 1/height, camera y, time
vec3 skyBase(vec3 d){
  float up=max(d.y,0.);float t=1.-exp(-up*4.6);float s=max(dot(normalize(vec3(d.x,max(d.y,0.)*.6,d.z)),normalize(vec3(uSunDir.x,max(uSunDir.y,.02)*.6,uSunDir.z))),0.);
  float g=pow(s,6.)*.55+pow(s,48.)*.45;vec3 h=mix(uHor,uGlow,g*exp(-up*2.2));return mix(h,uZen,pow(t,.82));
}
vec3 haze(vec3 c,vec3 v){
  float d=length(v);vec3 r=v/max(d,1e-3);float b=r.y*uHaze.y*d;
  float f=uHaze.x*exp(-max(uHaze.z,0.)*uHaze.y)*(abs(b)>1e-3?(1.-exp(-b))/b:1.)*d;
  vec3 e=exp(-f*vec3(.70,1.,1.50));vec3 s=skyBase(normalize(vec3(r.x,.015,r.z)));
  return c*e+s*vec3(.93,.98,1.04)*(1.-e);
}`;
export const HAZE_VERT=`varying vec3 vRel;`;
/* gentle film curve: middle tones stay as they are in the photograph, only bright light is rolled off */
ShaderChunk.tonemapping_pars_fragment=ShaderChunk.tonemapping_pars_fragment.replace('vec3 CustomToneMapping( vec3 color ) { return color; }',/* glsl */`
vec3 CustomToneMapping( vec3 color ) {
  color*=toneMappingExposure;
  float l=dot(color,vec3(.2126,.7152,.0722));
  color=max(vec3(0.),mix(vec3(l),color,1.06));
  vec3 x=max(vec3(0.),color-.0016);x*=mix(.86,1.10,smoothstep(.0,.42,dot(x,vec3(.2126,.7152,.0722))));
  vec3 lo=x*(1.+.12*(x-.18));                       // a touch more depth in the shadows
  vec3 k=vec3(.62);vec3 hi=k+(1.-k)*(1.-exp(-(x-k)/(1.-k)));
  return clamp(mix(lo,hi,step(k,x)),0.,1.);
}`);
export class Sky{
  constructor(three,noise,quality){
    this.scene=three;this.u={uSunDir:{value:new Vector3(0,1,0)},uHor:{value:new Vector3()},uGlow:{value:new Vector3()},uZen:{value:new Vector3()},uHaze:{value:{x:2.6e-5,y:1/2600,z:0,w:0,isVector4:true}}};
    this.u.uHaze.value=new Float32Array([2.6e-5,1/2600,0,0]);
    this.sun=new DirectionalLight(0xffffff,1);this.fill=new HemisphereLight(0xffffff,0x888888,1);three.add(this.sun,this.sun.target,this.fill);
    this.cloud={value:.37};this.uSun={value:new Vector3(1,1,1)};this.uLit={value:new Vector3()};
    this.mat=new ShaderMaterial({side:BackSide,depthWrite:false,depthTest:true,uniforms:{...this.u,tNoise:{value:noise},uCloud:this.cloud,uSun:this.uSun,uLit:this.uLit,uDisc:{value:1}},
      vertexShader:`varying vec3 vD;void main(){vD=position;vec4 p=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);gl_Position=p.xyww;gl_Position.z*=.9999995;}`,
      fragmentShader:/* glsl */`#include <common>
      ${HAZE_PARS}
      varying vec3 vD;uniform sampler2D tNoise;uniform float uCloud;uniform vec3 uSun;uniform vec3 uLit;uniform float uDisc;
      float cov(vec2 p){float n=texture2D(tNoise,p*.11).a*.5+texture2D(tNoise,p*.37+.3).a*.27+texture2D(tNoise,p*1.13+.7).a*.14+texture2D(tNoise,p*3.7).a*.09;return n;}
      void main(){
        vec3 d=normalize(vD);vec3 c=skyBase(d);float s=max(dot(d,uSunDir),0.);
        if(d.y>.012){
          // fair weather clouds on a high flat layer, lit from the sun's side
          vec2 p=d.xz/(d.y+.06)*1.15+uHaze.w*vec2(.0016,.0007);float a=cov(p);
          float th=1.-uCloud*.92;float m=smoothstep(th-.36,th-.12,a);
          vec2 to=normalize(uSunDir.xz+1e-4)*.16;float lit=clamp((a-cov(p+to))*3.2+.62,0.,1.15);
          float thick=smoothstep(th-.30,th+.12,a);
          vec3 cl=mix(uHor*.72+uLit*.10,uHor*.30+uSun*.27+uLit*.32,lit)*(1.-thick*.22)+uSun*pow(s,14.)*.16*(1.-thick);
          // thin high veil
          float ci=texture2D(tNoise,p*vec2(.05,.21)+.17).a*texture2D(tNoise,p*vec2(.16,.5)).a;ci=smoothstep(.22,.55,ci)*.20;
          float f=smoothstep(.03,.24,d.y);c=mix(c,uHor*.5+uSun*.22+uLit*.2,ci*f);c=mix(c,cl,m*f*.93);
          float dark=1.-m*f*.9;c+=uDisc*uSun*(smoothstep(.99990,.99996,s)*14.*dark+pow(s,900.)*.55*dark);
        }else c+=uDisc*uSun*smoothstep(.99990,.99996,s)*8.*step(0.,d.y);
        c+=uDisc*uGlow*(pow(s,60.)*.22);
        gl_FragColor=vec4(c,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`});
    this.mesh=new Mesh(new SphereGeometry(1,32,20),this.mat);this.mesh.frustumCulled=false;this.mesh.renderOrder=50;this.mesh.matrixAutoUpdate=false;three.add(this.mesh);
  }
  set(lat,date,hour){
    const s=sunAt(lat,date,hour),e=s.el;let i=0;while(i<KEYS.length-2&&KEYS[i+1][0]<e)i++;const t=clamp((e-KEYS[i][0])/(KEYS[i+1][0]-KEYS[i][0]),0,1),k=[1,2,3,4,5].map(q=>lerp3(KEYS[i][q],KEYS[i+1][q],t*t*(3-2*t)));
    this.u.uZen.value.fromArray(k[0]);this.u.uHor.value.fromArray(k[1]);this.u.uGlow.value.fromArray(k[2]);this.uSun.value.fromArray(k[3]);this.uLit.value.fromArray(k[4]);
    const moon=e<-5;this.u.uSunDir.value.copy(s.dir);const d=moon?new Vector3(.4,.75,.5).normalize():s.dir.clone();if(!moon&&d.y<.05){d.y=.05;d.normalize()}this.dir=d;this.el=e;this.az=s.az;
    this.sun.color.setRGB(...k[3].map(v=>v/3.2));this.sun.intensity=3.15*(moon?.35:1);
    this.fill.color.setRGB(...k[4]);this.fill.groundColor.setRGB(k[4][0]*.62+k[3][0]*.035,k[4][1]*.58+k[3][1]*.03,k[4][2]*.46+k[3][2]*.018);this.fill.intensity=1.18;
    this.night=smooth(2,-7,e);this.stale=true
  }
  environment(renderer){                                                  // for shiny things: road, glass, the cabin
    if(!this.stale)return this.env;this.stale=false;
    this.pm||=new PMREMGenerator(renderer);const q=new Scene(),m=this.mesh.clone();m.material=this.mat;this.mat.uniforms.uDisc.value=.0;q.add(m);
    // the ground under the horizon: shiny things need its dark half
    const s=this.uSun.value,l=this.uLit.value,k=Math.max(0,this.dir.y)/3.1416,gm=new MeshBasicMaterial({color:new Color().setRGB(.20*(s.x*k+l.x*.9),.19*(s.y*k+l.y*.9),.145*(s.z*k+l.z*.9))}),disc=new Mesh(new CircleGeometry(.98,40),gm);disc.rotation.x=-Math.PI/2;disc.position.y=-.012;disc.renderOrder=60;q.add(disc);const old=this.rt,tm=renderer.toneMapping;
    this.rt=this.pm.fromScene(q,0,.005,10,{size:256});disc.geometry.dispose();gm.dispose();renderer.toneMapping=tm;this.mat.uniforms.uDisc.value=1;old?.dispose();this.env=this.rt.texture;return this.env
  }
  dispose(){this.rt?.dispose();this.pm?.dispose();this.mat.dispose();this.mesh.geometry.dispose()}
}
