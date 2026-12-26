/* Surfaces and light of the vehicles. One material draws the whole interior in one go: colour, roughness, metal,
   leather grain and woven cloth come with each vertex, and so does the light that really reaches it (baked:
   how much sky, how much ground, how close the next part is). The sun comes from the world, with shadows. */
import {MeshStandardMaterial,DataTexture,RGBAFormat,UnsignedByteType,RepeatWrapping,LinearMipmapLinearFilter,LinearFilter,BufferGeometry,BufferAttribute,
  Vector3,Color,Scene,Mesh,SphereGeometry,ShaderMaterial,BackSide,DoubleSide,PMREMGenerator} from '../lib/three.mjs';

/* grain of leather (slopes in r,g; hollows in b) and houndstooth cloth (a); one tile = 11 cm */
export function detailTexture(size=512){
  const N=size,C=44,px=new Uint8Array(N*N*4),h=new Float32Array(N*N),cx=new Float32Array(C*C),cy=new Float32Array(C*C),ch=new Float32Array(C*C);
  let s=20261;const rnd=()=>(s=(s*16807)%2147483647)/2147483647;
  for(let k=0;k<C*C;k++){cx[k]=.12+rnd()*.76;cy[k]=.12+rnd()*.76;ch[k]=.75+rnd()*.25}
  for(let y=0;y<N;y++)for(let x=0;x<N;x++){
    const u=x/N*C,v=y/N*C,iu=u|0,iv=v|0;let a=9,b=9,H=1;
    for(let j=-1;j<2;j++)for(let i=-1;i<2;i++){const k=(iv+j+C)%C*C+(iu+i+C)%C,dx=iu+i+cx[k]-u,dy=iv+j+cy[k]-v,d=dx*dx+dy*dy;if(d<a){b=a;a=d;H=ch[k]}else if(d<b)b=d}
    const e=Math.sqrt(b)-Math.sqrt(a),t=Math.min(1,e/.42);h[y*N+x]=H*t*(2-t)
  }
  const thread=N/64;
  for(let y=0;y<N;y++)for(let x=0;x<N;x++){
    const o=(y*N+x)*4,g=(i,j)=>h[(j+N)%N*N+(i+N)%N],q=512/N;
    px[o]=128+Math.max(-127,Math.min(127,(g(x+1,y)-g(x-1,y))/q*150));px[o+1]=128+Math.max(-127,Math.min(127,(g(x,y+1)-g(x,y-1))/q*150));px[o+2]=h[y*N+x]*255;
    const i=Math.floor(x/thread),j=Math.floor(y/thread),warp=i%8<4,weft=j%8<4,over=((i+j)%4)<2;px[o+3]=(over?warp:weft)?255:0
  }
  const t=new DataTexture(px,N,N,RGBAFormat,UnsignedByteType);t.wrapS=t.wrapT=RepeatWrapping;t.minFilter=LinearMipmapLinearFilter;t.magFilter=LinearFilter;t.generateMipmaps=true;t.anisotropy=8;t.needsUpdate=true;return t
}

/* what the world tells about the light, shared by all surfaces of the cabin */
export const lightUniforms=detail=>({
  uDetail:{value:detail},uSky:{value:new Color(1,1,1)},uGround:{value:new Color(.3,.28,.25)},uBounce:{value:new Color(.1,.1,.1)},uKey:{value:new Vector3(0,.5,-.86)},
  uGlow:{value:0},uCanopy:{value:0},uRoll:{value:0},uSun:{value:new Vector3(0,1,0)},uShade:{value:1},uDash:{value:new Vector3(0,-9,0)},uLamp:{value:new Color(0,0,0)}
});
export const CANOPY=`
float h21(vec2 p){p=fract(p*vec2(123.34,345.45));p+=dot(p,p+34.345);return fract(p.x*p.y);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y);}
/* sunlight between leaves 6 m above the road, running over the car as it drives */
float leaves(vec3 p){vec2 q=p.xz+uSun.xz/max(uSun.y,.25)*(6.-p.y);q.y-=uRoll;float a=vn(q*.35),b=vn(q*1.3+7.),c=vn(q*4.1);
  return mix(1.,smoothstep(.42,.62,a*.45+b*.35+c*.2+.06),uCanopy);}`;
export function surfaceMaterial(U,{outside=false,emissiveMap=null,map=null,own=false}={}){
  const m=new MeshStandardMaterial({color:0xffffff,roughness:1,metalness:1,envMapIntensity:1,map,emissiveMap,emissive:map?0xffffff:0x000000,emissiveIntensity:0});
  m.shadowSide=DoubleSide;
  m.onBeforeCompile=s=>{
    Object.assign(s.uniforms,U);
    s.vertexShader=s.vertexShader.replace('#include <common>',`#include <common>
      attribute vec3 aTint;attribute vec4 aMat;attribute vec4 aBake;varying vec3 vT;varying vec4 vM;varying vec4 vB;varying vec2 vQ;varying vec3 vCar;`)
      .replace('#include <begin_vertex>',`#include <begin_vertex>
      vT=aTint*aTint;vM=aMat;vB=aBake;vQ=uv/.11;vCar=(modelMatrix*vec4(position,1.)).xyz;`);
    s.fragmentShader=s.fragmentShader.replace('#include <common>',`#include <common>
      uniform sampler2D uDetail;uniform vec3 uSky,uGround,uBounce,uKey,uSun,uLamp,uDash;uniform float uGlow,uCanopy,uRoll,uShade;
      varying vec3 vT;varying vec4 vM;varying vec4 vB;varying vec2 vQ;varying vec3 vCar;${CANOPY}`)
      .replace('#include <color_fragment>',`vec4 dt=texture2D(uDetail,vQ);diffuseColor.rgb*=vT;
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.035,.022,.014),vM.w*(1.-dt.a));
      diffuseColor.rgb*=1.-vM.z*.42*(1.-dt.b);
      float blot=vn(vQ*.8)*.6+vn(vQ*3.3)*.4+.1;diffuseColor.rgb*=1.+vM.z*(blot-.62)*.17;`)
      .replace('#include <roughnessmap_fragment>',`float roughnessFactor=clamp(vM.x+vM.z*((.6-dt.b)*.22+(blot-.6)*.3),.05,1.);`)
      .replace('#include <metalnessmap_fragment>',`float metalnessFactor=vM.y;`)
      .replace('#include <normal_fragment_maps>',`if(vM.z>.01){
        vec3 pv=-vViewPosition,d1=dFdx(pv),d2=dFdy(pv);vec2 q1=dFdx(vQ),q2=dFdy(vQ);vec3 a1=cross(d2,normal),a2=cross(normal,d1);
        vec3 tt=a1*q1.x+a2*q2.x,bb=a1*q1.y+a2*q2.y;float iv=inversesqrt(max(dot(tt,tt),dot(bb,bb))+1e-20);
        vec2 sl=(dt.rg-.5)*1.5*vM.z*smoothstep(.04,.42,abs(dot(normal,normalize(vViewPosition))));normal=normalize(normal-(tt*sl.x+bb*sl.y)*iv);}`)
      .replace('#include <lights_fragment_begin>',`#include <lights_fragment_begin>
        {float lv=uCanopy>.001?leaves(vCar):1.;reflectedLight.directDiffuse*=lv;reflectedLight.directSpecular=min(reflectedLight.directSpecular*lv,vec3(mix(.55,40.,max(vM.y,step(vM.x,.3)))));}`)
      .replace('#include <lights_fragment_maps>',`#include <lights_fragment_maps>
        {float dn=dot(normal-nonPerturbedNormal,(viewMatrix*vec4(uKey,0.)).xyz);
        float inn=max(0.,1.-vB.x-vB.y);
        irradiance=(uSky*vB.x+uGround*vB.y+uBounce*inn+uLamp*(.25+.75*inn))*vB.z*(1.+1.3*dn);
        /* the lit instruments shine on what is near them */
        vec3 gd=uDash-vCar;float gl=dot(gd*vec3(.55,1.,1.),gd*vec3(.55,1.,1.));vec3 gw=vec3(1.,.60,.28)*max(0.,uGlow-.05)*(.35+.65*max(0.,dot(normal,(viewMatrix*vec4(normalize(gd),0.)).xyz)))/(1.+gl*34.);irradiance+=gw*1.7*vB.z;
        radiance*=clamp((vB.x+vB.y)*${outside?'1.05+.05':'1.5+.38'},0.,1.)*mix(1.,vB.z,.75);${outside?'radiance*=mix(.40,1.,vM.y);':''}radiance+=(uLamp*.10+gw*.05)*vB.z;}`)
      .replace('#include <emissivemap_fragment>',`#include <emissivemap_fragment>
        totalEmissiveRadiance+=vT*vB.w*uGlow;`);
  };
  m.customProgramCacheKey=()=>'cabin'+(outside?'o':'i')+(map?'m':'');
  return m
}
/* geometry for the graphics chip, small types where they are enough */
export function geometry(model,bake=null){
  const g=new BufferGeometry(),V=model.vertices,u8=(n,f)=>{const a=new Uint8Array(V*n);for(let k=0;k<a.length;k++)a[k]=Math.round(Math.min(1,Math.max(0,f(k)))*255);return a};
  g.setAttribute('position',new BufferAttribute(new Float32Array(model.p),3));
  const n=new Int16Array(V*4);for(let k=0;k<V;k++)for(let c=0;c<3;c++)n[k*4+c]=Math.round(model.n[k*3+c]*32767);
  g.setAttribute('normal',new BufferAttribute(n,4,true));
  g.setAttribute('uv',new BufferAttribute(new Float32Array(model.uv),2));
  g.setAttribute('aTint',new BufferAttribute(u8(3,k=>Math.sqrt(model.c[k])),3,true));
  g.setAttribute('aMat',new BufferAttribute(u8(4,k=>model.m[k]),4,true));
  const b=new Uint8Array(V*4),ok=bake&&bake.length===V*3;
  for(let k=0;k<V;k++){b[k*4]=ok?bake[k*3]:90;b[k*4+1]=ok?bake[k*3+1]:14;b[k*4+2]=ok?bake[k*3+2]:240;b[k*4+3]=Math.round(Math.min(1,model.e[k])*255)}
  g.setAttribute('aBake',new BufferAttribute(b,4,true));
  g.setIndex(new BufferAttribute(V>65535?new Uint32Array(model.i):new Uint16Array(model.i),1));
  return g
}

/* what shiny parts mirror: outside = sky, haze, ground, glow round the sun; inside = the bright windows of a dark car */
export function makeReflections(renderer,open=false){
  const gen=new PMREMGenerator(renderer),geo=new SphereGeometry(5,48,24),U={uSky:{value:new Color()},uLow:{value:new Color()},uGround:{value:new Color()},uSunC:{value:new Color()},uSun:{value:new Vector3(0,1,0)},uIn:{value:0}};
  const mat=new ShaderMaterial({side:BackSide,depthWrite:false,uniforms:U,vertexShader:'varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:`varying vec3 d;uniform vec3 uSky,uLow,uGround,uSunC,uSun;uniform float uIn;
    float win(vec2 c,vec2 h,vec2 p,float s){vec2 q=smoothstep(h+s,h-s,abs(p-c));return q.x*q.y;}
    void main(){vec3 n=normalize(d);float y=n.y;
      vec3 c=mix(mix(uLow,uSky,smoothstep(0.,.55,y)),uGround*(.55+.45*smoothstep(-.7,-.02,y)),smoothstep(.015,-.02,y));
      float s=max(0.,dot(n,uSun));c+=uSunC*(pow(s,24.)*.35+pow(s,220.)*2.2);
      if(uIn>.5){float az=atan(n.x,-n.z)*57.3,el=asin(y)*57.3;
        float w=win(vec2(0.,8.),vec2(50.,17.),vec2(az,el),3.);
        w=max(w,win(vec2(90.,9.),vec2(34.,12.),vec2(abs(az),el),3.));w=max(w,win(vec2(180.,2.),vec2(22.,8.),vec2(abs(az),el),3.));
        vec3 room=mix(vec3(.13,.098,.074),vec3(.40,.36,.30),smoothstep(.05,.6,y))*(uSky+uLow)*.5;c=mix(room,c,w);}
      gl_FragColor=vec4(c,1.);}`});
  const scene=new Scene();scene.add(new Mesh(geo,mat));let A=null,B=null,last=null,at=-1e9,old=false;
  const shot=(inner,size)=>{const to=renderer.getRenderTarget(),tm=renderer.toneMapping;U.uIn.value=inner?1:0;const r=gen.fromScene(scene,inner||open?.012:0,.1,20,{size});renderer.setRenderTarget(to);renderer.toneMapping=tm;return r};
  return {
    /* New pictures only when the light has changed enough to see it, and then not more often than about once a second: each costs the graphics card more than two hundred small drawings,
       and in a bend, or while a photograph takes over from the land, they followed each other in every frame. The one for the inside and the one for the outside come in different frames;
       the outside is left out where the world gives its own sky */
    update(L,size=128,outside=true){
      const now=performance.now();if(A&&old&&outside&&!open){const b=shot(false,size);B?.dispose();B=b;old=false;return true}
      const v=[L.sky,L.low,L.ground,L.sun].flatMap(c=>[c.r,c.g,c.b]).map(v=>Math.log2(v+.004)*4).concat([L.dir.x*9,L.dir.y*9,L.dir.z*9]);
      if(last){let far=0;for(let i=0;i<v.length;i++)far=Math.max(far,Math.abs(v[i]-last[i]));if(far<1||now-at<(far>6?250:900))return false}
      last=v;at=now;
      U.uSky.value.copy(L.sky).multiplyScalar(1/Math.PI);U.uLow.value.copy(L.low).multiplyScalar(1/Math.PI);U.uGround.value.copy(L.ground).multiplyScalar(1/Math.PI);U.uSunC.value.copy(L.sun).multiplyScalar(.5);U.uSun.value.copy(L.dir);
      const a=shot(!open,size);A?.dispose();A=a;if(open)B=a;else if(!B&&outside){B=shot(false,size);old=false}else old=true;return true
    },
    get inside(){return A?.texture||null},get outside(){return B?.texture||null},
    dispose(){A?.dispose();if(B!==A)B?.dispose();gen.dispose();geo.dispose();mat.dispose()}
  }
}
