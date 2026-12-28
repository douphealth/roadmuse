/* The cabin without the 3D world: in front of street photographs, on its own see-through canvas.
   photoStage(canvas) -> {renderer, light, photo(image), resize(w,h,cabin), draw(cabin), dispose()} ; photoLight(image) -> a light for cabin.update ;
   makeRear(renderer) = what the mirrors show when there is no world: a plain road under the sky, or a picture handed in. */
import {WebGLRenderer,LinearToneMapping,PCFShadowMap,Vector3,Color,Scene,Mesh,SphereGeometry,ShaderMaterial,BackSide} from '../lib/three.mjs';

/* the lamps of the vehicle for shaders of one's own (three's materials can take a SpotLight with the same numbers): light arriving at a place p with normal n, both in the world.
   Use: colour += albedo * lampLight(p,n) / 3.14159. Uniforms come from cabin.lampsAt(road.at(m)) */
export const LAMP_GLSL=`
uniform vec4 uLampAt[2],uLampTo[2];uniform vec3 uLampTint,uLampCone;
vec3 lampLight(vec3 p,vec3 n){float s=0.;for(int i=0;i<2;i++){if(uLampAt[i].w<=0.)continue;vec3 d=p-uLampAt[i].xyz;float r=length(d);d/=r;float f=clamp(1.-pow(r/uLampCone.z,4.),0.,1.);
  s+=uLampAt[i].w*smoothstep(uLampCone.x,uLampCone.y,dot(d,uLampTo[i].xyz))*max(0.,dot(n,-d))*f*f/max(r*r,.01);}return uLampTint*s;}`;
/* a bright, slightly hazy day; "relative" = the direction belongs to the vehicle, so the sun does not jump from photograph to photograph */
export const PHOTO_LIGHT={dir:new Vector3(-.35,.80,-.48).normalize(),relative:true,color:new Color(1,.95,.86),intensity:2.6,sky:new Color(.95,1.12,1.38),ground:new Color(.52,.48,.42),haze:new Color(1.12,1.12,1.08),shadow:false,
  rear:{ground:new Color(.17,.16,.14),road:new Color(.15,.15,.148),far:new Color(.24,.25,.255),sky:new Color(.50,.56,.63),low:new Color(.58,.60,.61),rise:.10}};
const lin=v=>{v/=255;return v<=.04045?v/12.92:((v+.055)/1.055)**2.4};
let pad=null;
/* A camera makes every place about equally bright, so the picture gives the tint and how hard the light is (great contrast = sun), not the strength. Pictures of other sites need crossOrigin='anonymous'; without it the neutral day stays */
export function photoLight(image,base=PHOTO_LIGHT){
  try{
    pad||=Object.assign(document.createElement('canvas'),{width:12,height:12}).getContext('2d',{willReadFrequently:true});pad.drawImage(image,0,0,12,12);const d=pad.getImageData(0,0,12,12).data;
    const mean=(a,b)=>{const s=[0,0,0];let n=0;for(let y=a;y<b;y++)for(let x=0;x<12;x++){const o=(y*12+x)*4;for(let c=0;c<3;c++)s[c]+=lin(d[o+c]);n++}return s.map(v=>v/n)},luma=c=>c[0]*.21+c[1]*.72+c[2]*.07;
    const up=mean(0,4),low=mean(8,12),all=mean(0,12),M=luma(all),k=Math.max(.60,Math.min(1.12,(M/.19)**.5));let s=0;for(let i=0;i<144;i++)s+=Math.abs(luma([lin(d[i*4]),lin(d[i*4+1]),lin(d[i*4+2])])-M)/144;
    const tint=(c,to,q)=>{const l=luma(c)+1e-3;return new Color(...['r','g','b'].map((n,i)=>to[n]*k*(1-q+q*Math.max(.6,Math.min(1.5,c[i]/l)))))},hard=Math.max(0,Math.min(1,(s/M-.18)/.42));
    /* what the mirrors show: the ground from the left and right edge of the picture, the road from its foot, the hills from its horizon, the sky where there is one. Never greener than dry grass, sky is not counted as ground */
    const at=(x,y)=>[0,1,2].map(c=>lin(d[(y*12+x)*4+c])),avg=l=>[0,1,2].map(c=>l.reduce((s,p)=>s+p[c],0)/l.length),pick=(xs,ys)=>ys.flatMap(y=>xs.map(x=>at(x,y))),span=(a,b)=>Array.from({length:b-a},(_,i)=>a+i);
    const calm=(c,q,f=1)=>{const l=luma(c),v=c.map(n=>l+(n-l)*q);v[1]=Math.min(v[1],Math.max(v[0],v[2])*1.01);return new Color(...v.map(n=>Math.max(.004,n*f)))};
    const top=pick(span(0,12),[0,1,2]),clear=top.filter(c=>c[2]>c[0]*1.25||luma(c)>.55),open=Math.min(1,clear.length/16),haze=[.56,.58,.59],over=(clear.length>2?avg(clear):avg(top)).map((v,c)=>v+(haze[c]-v)*(clear.length>2?.12:.5));
    const land=(l,or,blue)=>{const s=l.filter(c=>c[2]<c[0]*1.18||luma(c)<.10),c=s.length>2?avg(s):or;return [c[0],c[1],Math.min(c[2],c[0]*blue)]};
    const foot=avg(pick([4,5,6,7],[10,11])),fl=luma(foot)+1e-3,side=land(pick([0,1,10,11],[5,6,7,8]),foot,.98),ground=calm(side,1.1,Math.max(.74,Math.min(2.5,.42*M/(luma(side)+1e-3)))),g=Math.max(.03,luma(side)),road=calm(foot,.5,Math.max(.75*g,Math.min(1.35*g,fl))/fl*.92),hills=land(pick(span(0,12),[4,5]),side,1.15);
    const hl=luma(hills),ol=luma(over)+1e-3,sky=calm(over,1,Math.max(1,1.7*hl/ol)),far=calm(hills,1,.92).lerp(sky,.10),rear={ground,road,far,sky,low:sky.clone().lerp(new Color(...haze),.35),rise:.34*(1-open)+.03};
    return {...base,intensity:base.intensity*k*(.40+.60*hard),sky:tint(up,base.haze,.55),ground:tint(low,base.ground,.6),haze:tint(all,base.haze,.4),rear}
  }catch(e){if(e?.name!=='SecurityError')console.warn('photoLight',e);return base}
}
export function photoStage(canvas,{ratio=2}={}){
  const renderer=new WebGLRenderer({canvas,alpha:true,antialias:true,premultipliedAlpha:true,powerPreference:'high-performance'});
  renderer.setClearColor(0x000000,0);renderer.toneMapping=LinearToneMapping;renderer.shadowMap.enabled=true;renderer.shadowMap.type=PCFShadowMap;
  const s={renderer,light:PHOTO_LIGHT,photo(image){return s.light=photoLight(image)},
    resize(w,h,cabin){renderer.setPixelRatio(Math.min(globalThis.devicePixelRatio||1,ratio));renderer.setSize(w,h,false);cabin?.resize(w,h)},
    draw(cabin){renderer.setRenderTarget(null);renderer.clear(true,true,true);cabin.draw(renderer)},dispose(){renderer.dispose()}};
  return s
}
/* direction from the mirror's own eye, in the frame of the vehicle -> sky, far trees, verge and road with its lines, all in the light of the moment */
export function makeRear(side=1){
  const U={uEye:{value:new Vector3()},uSky:{value:new Color()},uLow:{value:new Color()},uLand:{value:new Color()},uRoad:{value:new Color()},uFar:{value:new Color()},uRise:{value:.1},uRoll:{value:0},uSide:{value:side},tex:{value:null},uKind:{value:0},uSpan:{value:[1,1,0]},uTurn:{value:0}};
  const mat=new ShaderMaterial({side:BackSide,depthWrite:false,depthTest:false,uniforms:U,vertexShader:'varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:`varying vec3 d;uniform vec3 uEye,uSky,uLow,uLand,uRoad,uFar,uSpan;uniform float uRise,uRoll,uSide,uKind,uTurn;uniform sampler2D tex;
    float h1(float p){p=fract(p*.1031);p*=p+33.33;p*=p+p;return fract(p);}float n1(float p){float i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(h1(i),h1(i+1.),f);}
    float n2(vec2 p){float r=floor(p.y),f=fract(p.y);f=f*f*(3.-2.*f);return mix(n1(p.x+r*37.3),n1(p.x+r*37.3+37.3),f);}
    float bar(float x,float w){float e=fwidth(x)*1.6+.03;return 1.-smoothstep(w-e,w+e,abs(x));}
    void main(){vec3 n=normalize(d),c;
      if(uKind>1.5){float a=mod(atan(n.x,-n.z)+uTurn+3.14159265,6.2831853)-3.14159265;vec2 q=.5+vec2(a/uSpan.x,(asin(n.y)-uSpan.z)/uSpan.y);c=textureGrad(tex,clamp(q,.001,.999),vec2(.0015,0.),vec2(0.,.0015)).rgb;}
      else if(uKind>.5){vec2 q=vec2(-n.x,n.y)/max(n.z,.05);c=texture2D(tex,clamp(vec2(q.x/uSpan.x,(q.y-uSpan.z)/uSpan.y)*.5+.5,.002,.998)).rgb;}
      else{
        float w=atan(n.x,n.z),a=w*22.+uRoll*.004,hill=.010+.030*n1(a*.35)+.014*n1(a*1.7)+uRise*(.35+.65*smoothstep(.0,.55,abs(w)))*(.55+.9*n1(a*.22+9.));
        c=mix(uLow,uSky,pow(max(n.y,0.),.55));vec3 far=uFar*(.66+.42*n2(vec2(a*1.3,n.y*34.))+.26*n2(vec2(a*4.1+5.,n.y*90.)));c=mix(far,c,smoothstep(hill-.011,hill+.011,n.y));
        if(n.y<0.){float t=uEye.y/-n.y;vec3 p=uEye+n*t;float x=p.x*uSide,z=uRoll-p.z,edge=fwidth(x)*1.6+.12;
          vec3 road=uRoad*(.94+.08*n1(z*.9)+.05*cos(x*3.3)),verge=uLand*(.62+.46*n2(vec2(z*.45,x*.7))+.30*n2(vec2(z*1.7+3.,x*2.3)));
          float on=smoothstep(-5.1-edge,-5.1+edge,x)*(1.-smoothstep(1.9-edge,1.9+edge,x)),line=max(bar(x-1.68,.06),bar(x+4.88,.06));line=max(line,bar(x+1.6,.06)*step(fract(z/9.),.36));
          vec3 g=mix(verge,mix(road,uRoad*2.1+.05,line*.62),on);c=mix(uFar*.98,g,exp(-t/95.));}
      }
      gl_FragColor=vec4(c,1.);}`});
  /* the colours of a new photograph come softly, within about half a second */
  let last=0;const NAMES=[['uLand','ground'],['uRoad','road'],['uFar','far'],['uSky','sky'],['uLow','low']];
  const take=r=>{const t=performance.now(),k=t-last>1500?1:1-Math.exp(-(t-last)/170);last=t;for(const [u,n] of NAMES)U[u].value.lerp(r[n],k);U.uRise.value+=(r.rise-U.uRise.value)*k};
  const geo=new SphereGeometry(20,24,16),mesh=new Mesh(geo,mat),scene=new Scene();mesh.frustumCulled=false;scene.add(mesh);
  return {scene,
    /* {texture, kind:'flat'|'round', fov (across, degrees), aspect, horizon (0..1 from the top), turn (degrees)}; round: span and tall = degrees the picture covers across and in height (360 and 180), so half a circle looking back is {kind:'round',span:180,turn:180} */
    picture(p){if(!p?.texture){U.uKind.value=0;U.tex.value=null;return}U.tex.value=p.texture;U.uTurn.value=(p.turn||0)*Math.PI/180;if(p.kind==='round'){const R=Math.PI/180,tall=(p.tall||180)*R;U.uKind.value=2;U.uSpan.value=[(p.span||360)*R,tall,((p.horizon??.5)-.5)*tall];return}U.uKind.value=1;const a=Math.tan((p.fov||70)*Math.PI/360),b=a/(p.aspect||1.5);U.uSpan.value=[a,b,((p.horizon??.5)-.5)*2*b]},
    draw(renderer,target,camera,L,m){const o=renderer.getRenderTarget(),a=renderer.autoClear;U.uEye.value.copy(camera.position);U.uEye.value.y=Math.max(.3,camera.position.y);if(L.rear)take(L.rear);else{last=0;U.uSky.value.copy(L.sky).multiplyScalar(.36);U.uLow.value.copy(L.low).multiplyScalar(.42);const s=Math.max(0,L.dir.y)*L.shade*.32;U.uLand.value.setRGB(L.sky.r*.32+L.sun.r*s,L.sky.g*.32+L.sun.g*s,L.sky.b*.32+L.sun.b*s).multiplyScalar(.62);const G=U.uLand.value,l=G.r*.21+G.g*.72+G.b*.07;U.uRoad.value.setRGB(l*.50,l*.49,l*.48);U.uFar.value.setRGB(l*.62,l*.66,l*.62).lerp(U.uLow.value,.42);G.setRGB(l*.62,l*.58,l*.48);U.uRise.value=.03}U.uRoll.value=m%3600;mesh.position.copy(camera.position);renderer.setRenderTarget(target);renderer.autoClear=true;renderer.render(scene,camera);renderer.setRenderTarget(o);renderer.autoClear=a},
    dispose(){geo.dispose();mat.dispose()}
  }
}
/* the vehicle and its rider throw one soft shadow on the road beside them: rays from the road towards the sun against a few round bodies */
export function makeShade(list,rings=[],reach=5){
  const N=list.length,K=Math.max(1,rings.length),U={uSun:{value:new Vector3(0,1,0)},uDark:{value:0},A:{value:list.map(q=>new Vector3(...q[0]))},B:{value:list.map(q=>new Vector3(...q[1]))},R:{value:list.map(q=>q[2])},W:{value:rings.length?rings.map(q=>new Vector3(...q)):[new Vector3(0,-9,0)]}};
  const mat=new ShaderMaterial({transparent:true,depthWrite:false,toneMapped:false,uniforms:U,vertexShader:'varying vec3 p;void main(){p=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:`varying vec3 p;uniform vec3 uSun,A[${N}],B[${N}],W[${K}];uniform float R[${N}],uDark;
    void main(){float s=0.;vec3 o=vec3(p.x,0.,p.z);
      for(int i=0;i<${N};i++){vec3 ab=B[i]-A[i],ao=o-A[i];float aa=dot(ab,ab)+1e-6,b=dot(uSun,ab),c=dot(ab,ao),e=dot(uSun,ao),k=clamp((c-e*b)/max(aa-b*b,1e-5),0.,1.),t=max(0.,k*b-e);
        float q=length(o+uSun*t-A[i]-ab*k),w=.012+.016*t;s=max(s,1.-smoothstep(R[i]-w,R[i]+w,q));}
      for(int i=0;i<${K};i++){if(abs(uSun.x)<.02)break;float t=(W[i].x-o.x)/uSun.x;if(t<0.)continue;vec3 h=o+uSun*t;float r=length(h.yz-W[i].yz),w=.012+.012*t;s=max(s,(1.-smoothstep(.014,.014+w,abs(r-.322)))*.9);}
      float far=length(p.xz)/${reach.toFixed(1)};s*=1.-smoothstep(.55,1.,far);gl_FragColor=vec4(0.,0.,0.,s*uDark);}`});
  const g=new SphereGeometry(1,40,1,0,Math.PI*2,0,Math.PI/2),a=g.attributes.position;for(let i=0;i<a.count;i++){const x=a.getX(i),z=a.getZ(i),r=Math.hypot(x,z);a.setXYZ(i,x*reach,.012,z*reach);if(r<1e-6)a.setXYZ(i,0,.012,0)}
  const mesh=new Mesh(g,mat);mesh.frustumCulled=false;mesh.renderOrder=1;mesh.matrixAutoUpdate=false;return {mesh,U,dispose(){g.dispose();mat.dispose()}}
}
