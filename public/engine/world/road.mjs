// The road itself: a crisp ribbon with grain, cracks and painted lines; guard rails, low walls, supporting walls, tunnels, bridges.
import {BufferGeometry,BufferAttribute,Mesh,Group,MeshStandardMaterial,ShaderMaterial,ShaderLib,UniformsUtils,InstancedMesh,BoxGeometry,CylinderGeometry,Matrix4,Quaternion,Vector3,Euler,Sphere,DoubleSide,Color} from '../lib/three.mjs';
import {HAZE_PARS} from './sky.mjs';
import {STEP,CHUNK,clamp,mix,smooth,headings,hash,lineStyle,wallHigh} from './util.mjs';
/* give a ready-made material the haze and a pull towards the eye that grows with distance (far ground is coarse and would cover it) */
export function hazed(mat,shared,{vert='',begin='',pars='',map='',rough='',pull=0,end='',norm=''}={}){
  const key='h'+[vert,begin,pars,map,rough,pull,end,norm].join('|');mat.customProgramCacheKey=()=>key;
  mat.onBeforeCompile=s=>{
    Object.assign(s.uniforms,shared,mat.userData.u||{});
    s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 vRel;'+vert)
      .replace('#include <begin_vertex>','#include <begin_vertex>\n'+begin)
      .replace('#include <project_vertex>',`#include <project_vertex>
      #ifdef USE_INSTANCING
        vRel=(modelMatrix*instanceMatrix*vec4(transformed,1.)).xyz-cameraPosition;
      #else
        vRel=(modelMatrix*vec4(transformed,1.)).xyz-cameraPosition;
      #endif
      ${pull?`{float d=length(mvPosition.xyz);float e=min(.02,${pull.toFixed(4)}*max(0.,d-18.)/max(d,1.)*.01*clamp(d/140.,.3,2.));vec4 q=projectionMatrix*vec4(mvPosition.xyz*(1.-e),1.);gl_Position=vec4(gl_Position.xy,q.z/q.w*gl_Position.w,gl_Position.w);}`:''}`);
    s.fragmentShader=s.fragmentShader.replace('#include <common>','#include <common>\nvarying vec3 vRel;\n'+HAZE_PARS+pars)
      .replace('#include <map_fragment>','#include <map_fragment>\n'+map)
      .replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\n'+rough)
      .replace('#include <normal_fragment_maps>','#include <normal_fragment_maps>\n'+norm)
      .replace('#include <opaque_fragment>',end+'\noutgoingLight=haze(outgoingLight,vRel);\n#include <opaque_fragment>')
  };
  return mat
}
const COLS=[-1.42,-1.2,-1,-.5,0,.5,1,1.2,1.42];                      // across, in half widths; beyond 1 = soft shoulder
export class Road{
  constructor({root,shared,asphalt,tex,curve,frame,facts,quality,left}){
    Object.assign(this,{root,shared,curve,frame,quality,left});const N=curve.N;
    this.X=curve.X;this.Z=curve.Z;this.Y=new Float32Array(N);this.W=curve.width;this.F=curve.flags;this.H=new Float32Array(N);this.B=new Float32Array(N);this.known=new Uint8Array(Math.ceil(N/CHUNK));this.parts=new Map();
    headings(this.X,this.Z,N,this.H,this.B);
    if(facts?.heights){const s=facts.step;for(let i=0;i<N;i++){const u=i*STEP/s,j=Math.min(facts.heights.length-2,u|0);this.Y[i]=mix(facts.heights[j],facts.heights[j+1],clamp(u-j,0,1))||0}}
    this.style=lineStyle(frame.lon,frame.lat);this.speedLimits=facts?.edges||[];
    const st=this.style;
    this.mat=hazed(new MeshStandardMaterial({color:0xffffff,roughness:.93,metalness:0,envMapIntensity:.22,transparent:true}),shared,{pull:1,
      vert:'attribute vec4 aR;varying vec4 vR;varying vec2 vUvR;attribute vec3 aV;varying vec3 vV;varying float vTun;attribute float aT;',begin:'vR=aR;vUvR=uv;vV=aV;vTun=aT;',
      pars:`varying vec4 vR;varying vec2 vUvR;varying vec3 vV;varying float vTun;uniform sampler2D tAsp;uniform sampler2D tDet;uniform vec4 uLine;uniform float uSolid;uniform vec4 uPass;
        float line(float x,float c,float w){float d=abs(x-c),a=fwidth(x)*.8;return (1.-smoothstep(w*.5-a,w*.5+a,d))*min(1.,w/(a*2.));}
        float gRough,gLamp;`,
      map:`
        float u=vUvR.x,v=vUvR.y,hw=vR.x,au=abs(u);vec2 p=vec2(u,v);float dist=length(vRel);
        vec4 a1=mix(texture2D(tAsp,p*.62),texture2D(tAsp,p*.62,6.),uPass.x),a2=texture2D(tAsp,p*.071+.3),a3=texture2D(tAsp,p*.0113+.6);
        float nearF=1.-smoothstep(12.,46.,dist);
        float tone=vR.y;vec3 col=vec3(tone)*vec3(1.03,1.,.95);
        // repairs: rectangles of newer, darker asphalt with a tar joint round them
        {vec2 g=vec2(floor((u+hw)/hw),floor(v/19.));float h=fract(sin(dot(g,vec2(41.3,17.7)))*4371.5),h2=fract(h*57.3),h3=fract(h*91.7);if(h>.80&&au<hw){vec2 c=vec2(mod(u+hw,hw),mod(v,19.)),a=vec2(.12+h2*.5,1.+h3*5.),b=vec2(hw-.1-h3*.4,a.y+3.+h2*8.);vec2 e=min(c-a,b-c);float i=min(e.x,e.y),aw=max(fwidth(v),.02);col*=1.-.24*smoothstep(-aw,aw,i);col*=1.-.45*(1.-smoothstep(.02,.03+aw,abs(i)))*nearF;}}
        col*=mix(1.,.60+.80*a1.r,nearF)*(.80+.40*a2.b)*(.84+.32*a3.b);
        float lane=hw*.5,wt=exp(-pow((abs(au-lane)-.74)/.27,2.));                 // tyre tracks: darker, smoother
        col*=1.-wt*.27*(.5+a3.b);
        float oil=exp(-pow((au-lane)/.34,2.));col*=1.-oil*.10*(.5+a2.b);
        col*=1.-.24*smoothstep(hw-.5,hw+.25,au);
        float cr=max(a2.g*.8,texture2D(tAsp,p*.029+.11).g)*smoothstep(.42,.62,a3.b+.05);col*=1.-cr*.42;
        float seam=line(u,.03,.035)*.13;col*=1.-seam;
        float dirt=smoothstep(hw-.55,hw+.05,au+(a2.b-.5)*.5);vec3 verge=max(vV,vec3(.02))*(.38+.72*texture2D(tDet,p*.43).b);
        col=mix(col,mix(col,verge,.55),dirt*.75);
        // paint
        float worn=.42+.58*smoothstep(.28,.60,a2.b*.5+a1.r*.3+a3.b*.2),dashL=uLine.z+uLine.w,ds=mod(v,dashL),fw=fwidth(v)*.7;
        float dash=smoothstep(-fw,fw,ds)*(1.-smoothstep(uLine.z-fw,uLine.z+fw,ds));dash=mix(dash,uLine.z/dashL,max(uPass.y,smoothstep(.35,1.2,fw/uLine.z)));
        float solid=max(uSolid,vR.w);vec3 white=vec3(.78,.78,.75),yellow=vec3(.76,.50,.07);float paint=0.;vec3 pc=white;
        bool mid=(vR.z>.5&&vR.z<1.5)||vR.z>2.5;if(mid){float c;if(uSolid>.5)c=max(line(u,.12,.11),line(u,-.12,.11));else c=line(u,0.,.13)*mix(dash,1.,solid);paint=c;pc=mix(white,yellow,uLine.x);}
        if(vR.z>1.5){ // an avenue: a dashed line between every two lanes of 3.2 m
          float nl=floor((2.*hw-1.2)/3.2+.5),sh=mod(nl,2.)*1.6,lu=abs(fract((u+sh)/3.2+.5)-.5)*3.2,la=fwidth(u)*.8;
          float ll=(1.-smoothstep(.055-la,.055+la,lu))*min(1.,.11/(la*2.))*dash*step(mid?1.:-1.,au)*step(au,hw-1.7);if(ll>paint){paint=ll;pc=white;}}
        float e=line(au,hw-.24,.12)*uLine.y*step(2.45,hw);if(e>paint){paint=e;pc=white;}
        col=mix(col,pc,paint*worn*(1.-cr*.6));
        gRough=mix(.95,.80,wt*.8)-paint*.2;
        float out_=smoothstep(hw-.02,hw+.12+.16*a2.b,au+ (a1.r-.5)*.16);
        col=mix(col,verge,out_);
        float al=1.-smoothstep(hw+.30,hw+.95,au+(a1.b-.5)*.7+(a1.r-.5)*.5);
        diffuseColor=vec4(col,al);gLamp=vTun;`,
      rough:'roughnessFactor=gRough;',
      norm:`{vec2 g=vec2(dFdx(a1.r),dFdy(a1.r))*nearF;normal=normalize(normal+vec3(-g*.55,0.));}`,
      end:`{float lampz=.5+.5*cos(v*.6283);outgoingLight=mix(outgoingLight,diffuseColor.rgb*(vec3(1.,.80,.52)*(.42+.75*pow(lampz,3.))+.05),gLamp);}`});
    this.mat.userData.u={tAsp:{value:asphalt},tDet:{value:tex.det},uLine:{value:new Float32Array([st.centre,st.edge,st.dash,st.gap])},uSolid:{value:st.solid},uPass:{value:new Float32Array(4)}};this.dashes=st.dash+st.gap;
    this.steel=hazed(new MeshStandardMaterial({color:0xa9adae,roughness:.42,metalness:.75,envMapIntensity:.9}),shared,{pull:.8});
    this.steel2=this.steel.clone();this.steel2.side=DoubleSide;hazed(this.steel2,shared,{pull:.8}); /* rails, seen from both sides. Made here, so that it is ready before one drives off */
    this.stone=hazed(new MeshStandardMaterial({color:0xffffff,roughness:.95,side:DoubleSide}),shared,{pull:.8,
      vert:'attribute vec3 aC;varying vec3 vC;varying vec2 vS;',begin:'vC=aC;vS=uv;',
      pars:'varying vec3 vC;varying vec2 vS;uniform sampler2D tDet;uniform sampler2D tNor;',
      map:`{ // rubble: stones of many sizes, pale mortar in the shade between them
        float fd=1.-smoothstep(25.,110.,length(vRel));vec2 s=vS*vec2(2.9,4.3)+(texture2D(tDet,vS*.035,1.5).ab-.5)*1.3;vec2 b=floor(s),f=s-b;float a1=9.,a2=9.,r=0.;
        if(fd>0.)for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){vec2 g=vec2(float(i),float(j)),q=b+g;float h=fract(sin(dot(q,vec2(12.98,78.2)))*43758.5),k=fract(h*91.3);vec2 o=g+.5+(vec2(h,k)-.5)*.66-f;o.x+=mod(q.y,2.)*.0;float d=max(abs(o.x)*.86,abs(o.y))*.92+length(o)*.10;if(d<a1){a2=a1;a1=d;r=fract(h*37.7);}else if(d<a2)a2=d;}
        float jo=smoothstep(.0,.075,a2-a1),g1=texture2D(tDet,vS*.83).g,g2=texture2D(tDet,vS*.07).a;
        vec3 col=vC*(.70+.55*r)*mix(vec3(1.08,1.0,.88),vec3(.95,.99,1.04),fract(r*7.3))*(.45+1.1*g1)*(.55+.9*g2);
        vec3 far_=vC*(.5+g2)*(.7+.6*texture2D(tDet,vS*.3).g);diffuseColor.rgb=mix(far_*.92,mix(vC*vec3(.66,.64,.60)*(.55+.8*g1),col*(.78+.26*jo),jo),fd);}`});
    this.stone.userData.u={tDet:{value:tex.det},tNor:{value:tex.nor}};
    this.tube=hazed(new MeshStandardMaterial({color:0xffffff,roughness:.9,side:DoubleSide}),shared,{
      vert:'varying vec2 vS;attribute vec3 aC;varying vec3 vC;',begin:'vS=uv;vC=aC;',pars:'varying vec2 vS;varying vec3 vC;uniform sampler2D tDet;',
      map:'diffuseColor.rgb=vC*(.72+.56*texture2D(tDet,vS*.17).a)*(.7+.6*texture2D(tDet,vS*vec2(.06,.5)).b);',
      end:`{float z=mod(vS.y+5.,10.)-5.;float l=exp(-z*z*.09);float lamp=smoothstep(.24,.2,abs(vS.x-uTop.x))*step(abs(z),.8);outgoingLight=mix(outgoingLight,diffuseColor.rgb*vec3(1.,.80,.52)*(.16+.55*l)+lamp*vec3(3.4,2.7,1.7),uTop.y);}`});
    this.tube.userData.u={tDet:{value:tex.det},uTop:{value:new Float32Array([0,1])}};
    const old=this.tube.onBeforeCompile,ok=this.tube.customProgramCacheKey();this.tube.customProgramCacheKey=()=>ok+'tube';this.tube.onBeforeCompile=s=>{old(s);s.fragmentShader=s.fragmentShader.replace('varying vec2 vS;','varying vec2 vS;uniform vec2 uTop;')};
    this.postG=new BoxGeometry(.11,.95,.07);this.data=new Map()
  }
  get portals(){const o=[];for(const p of this.parts.values())o.push(...p.mouths);return o}
  receive(m){
    const {c,i0,X,Z,Y,W}=m,n=X.length;this.data.set(c,m);
    for(let k=0;k<n;k++){const i=i0+k;this.X[i]=X[k];this.Z[i]=Z[k];this.Y[i]=Y[k];this.W[i]=W[k]}
    headings(this.X,this.Z,this.curve.N,this.H,this.B,Math.max(0,i0-3),Math.min(this.curve.N,i0+n+3));this.known[c]=1;this.make(m);
    // the neighbours lean and turn at their ends as this piece does: draw them anew
    for(const k of [c-1,c+1])if(this.parts.has(k)&&this.data.has(k))this.make(this.data.get(k))
  }
  make(m){this.parts.get(m.c)?.dispose();this.mouths=[];this.build(m)}
  /* sideways vector and tilt at a sample */
  side(i){return [Math.cos(this.H[i]),Math.sin(this.H[i])]}
  tilt(i){let s=0,n=0;for(let d=-6;d<=6;d++){const j=i+d;if(j>=0&&j<this.curve.N){s+=this.B[j];n++}}return clamp(s/n*2.1,-.055,.055)}
  build(m){
    const {c,i0,X,Z,Y,W,L,R,A,VL,VR}=m,n=X.length,g=new Group(),ox=X[0],oz=Z[0],K=COLS.length;let most=0;for(let k=0;k<n;k++)most=Math.max(most,Math.abs(this.B[i0+k]));
    const SUB=most>.035?3:most>.010?2:1,rn=(n-1)*SUB+1,P=new Float32Array(rn*K*3),N=new Float32Array(rn*K*3),U=new Float32Array(rn*K*2),Q=new Float32Array(rn*K*4),S=new Float32Array(rn*K*3),T=new Float32Array(rn*K),I=[];
    let tone=0,cnt=0;for(let k=0;k<n;k++)if(A[k]>40){tone+=A[k];cnt++}
    tone=cnt?Math.pow(clamp(tone/cnt/255,.26,.60),2.2)*.80:.09;tone=mix(tone*.66,.078,.5);
    const lin=v=>Math.pow(v/255,2.2);
    const cr=(a,i,f)=>{const p=a[Math.max(0,i-1)],q=a[i],r=a[Math.min(a.length-1,i+1)],s=a[Math.min(a.length-1,i+2)];return q+.5*f*(r-p+f*(2*p-5*q+4*r-s+f*(3*(q-r)+s-p)))};
    for(let e=0;e<rn;e++){
      const k=Math.min(n-1,e/SUB|0),f=e/SUB-k,k1=Math.min(n-1,k+1),i=i0+k,px=cr(this.X,i,f),pz=cr(this.Z,i,f),py=cr(this.Y,i,f);let dh=this.H[Math.min(this.curve.N-1,i+1)]-this.H[i];if(dh>Math.PI)dh-=2*Math.PI;if(dh<-Math.PI)dh+=2*Math.PI;
      const hd=this.H[i]+dh*f,nx=Math.cos(hd),nz=Math.sin(hd),hw=mix(W[k],W[k1],f)/2,ti=mix(this.tilt(i),this.tilt(Math.min(this.curve.N-1,i+1)),f),dy=(Y[Math.min(n-1,k+1)]-Y[Math.max(0,k-1)])/(STEP*(k&&k<n-1?2:1)),tun=this.F[i]&1?1:(i&&this.F[i-1]&1)||this.F[Math.min(this.curve.N-1,i+1)]&1?.55:0;
      for(let q=0;q<K;q++){const o=e*K+q,a=COLS[q],s=Math.abs(a)>1?Math.sign(a)*(hw+(Math.abs(a)-1)*2.4):a*hw,drop=Math.abs(a)>1.3?.16:Math.abs(a)>1?.03:0;
        P[o*3]=px+nx*s-ox;P[o*3+1]=py-s*ti-drop-Math.abs(s)*.012;P[o*3+2]=pz+nz*s-oz;
        const fx=Math.sin(hd),fz=-Math.cos(hd);N[o*3]=nx*ti-fx*dy;N[o*3+1]=1;N[o*3+2]=nz*ti-fz*dy;
        U[o*2]=s;U[o*2+1]=(i+f)*STEP;Q[o*4]=hw;Q[o*4+1]=tone;Q[o*4+2]=(W[k]>=5.4&&!(this.F[i]&32)?1:0)+(this.F[i]&16?2:0);Q[o*4+3]=smooth(.012,.022,Math.abs(this.B[i]));
        const V=s<0?VL:VR,vg=V[k*3+1]>0;S[o*3]=vg?lin(V[k*3]):.17;S[o*3+1]=vg?lin(V[k*3+1]):.16;S[o*3+2]=vg?lin(V[k*3+2]):.12;T[o]=tun}
      if(e<rn-1)for(let q=0;q<K-1;q++){const a=e*K+q,b=a+1,d=a+K,h=d+1;I.push(a,b,d,b,h,d)}
    }
    const geo=new BufferGeometry();for(const [k,a,s] of [['position',P,3],['normal',N,3],['uv',U,2],['aR',Q,4],['aV',S,3],['aT',T,1]])geo.setAttribute(k,new BufferAttribute(a,s));geo.setIndex(I);geo.computeBoundingSphere();
    const mesh=new Mesh(geo,this.mat);mesh.receiveShadow=true;mesh.renderOrder=2;g.add(mesh);
    const lat=this.frame.lat,lon=this.frame.lon,med=lat<44.4&&lon>-10&&lon<45,wallC=med?[.26,.225,.17]:[.17,.165,.155];
    // which side needs a guard, which a supporting wall
    const runs=(f,min,join)=>{const o=[];let a=-1,gap=0;for(let k=0;k<=n;k++){const on=k<n&&f(k);if(on){if(a<0)a=k;gap=0}else if(a>=0&&(++gap>join||k===n)){const e=k-gap;if(e-a>=min)o.push([a,e]);a=-1;gap=0}}return o};
    const posts=[];
    for(const s of [-1,1]){
      const D=s<0?L:R,free=k=>!(this.F[i0+k]&3);
      for(const [a,b] of runs(k=>free(k)&&D[k]<-(med?1.5:2.3)&&W[k]>3.4,5,7)){const wall=med?hash(i0+a,s)<.8:hash(i0+a,s)<.22;wall?this.wall(g,m,a,b,s,.55,k=>(med?.80:.62)*smooth(-.6,1.6,Math.min(k-a,b-k)),.42,wallC,ox,oz):this.rail(g,m,a,b,s,posts,ox,oz)}
      for(const [a,b] of runs(k=>free(k)&&D[k]>2.6,6,5))this.wall(g,m,a,b,s,.95,k=>wallHigh(D[k],i0+k,s)*smooth(-1,4,Math.min(k-a,b-k)),.5,wallC.map(v=>v*.92),ox,oz)
    }
    if(posts.length){const im=new InstancedMesh(this.postG,this.steel,posts.length);posts.forEach((p,i)=>im.setMatrixAt(i,p));im.castShadow=true;im.visible=!this.fast;g.add(im)}
    this.spans(g,m,ox,oz,wallC);
    g.position.set(ox,0,oz);this.root.add(g);
    this.parts.set(c,{g,mouths:this.mouths,dispose:()=>{this.root.remove(g);g.traverse(o=>{if(o.geometry&&o.geometry!==this.postG)o.geometry.dispose();o.dispose?.()})}})
  }
  strip(g,mat,rows,uv,colour){                                               // rows: list of cross sections [[x,y,z],...]
    const w=rows[0].length,n=rows.length,P=[],U=[],C=[],I=[];rows.forEach((r,k)=>r.forEach((p,q)=>{P.push(...p);U.push(...uv(k,q));C.push(...(colour||[1,1,1]))}));
    for(let k=0;k<n-1;k++)for(let q=0;q<w-1;q++){const a=k*w+q,b=a+1,c=a+w,d=c+1;I.push(a,c,b,b,c,d)}
    const e=new BufferGeometry();e.setAttribute('position',new BufferAttribute(new Float32Array(P),3));e.setAttribute('uv',new BufferAttribute(new Float32Array(U),2));e.setAttribute('aC',new BufferAttribute(new Float32Array(C),3));e.setIndex(I);const t=e.toNonIndexed();t.computeVertexNormals();e.dispose();
    const m=new Mesh(t,mat);m.castShadow=m.receiveShadow=true;g.add(m);return m
  }
  wall(g,m,a,b,s,off,high,thick,colour,ox,oz){
    const rows=[],hs=[];for(let k=a;k<=b;k++){const i=m.i0+k,[nx,nz]=this.side(i),d=(m.W[k]/2+off)*s,e=d+thick*s,h=high(k),y=m.Y[k]-.35,x0=m.X[k]+nx*d-ox,z0=m.Z[k]+nz*d-oz,x1=m.X[k]+nx*e-ox,z1=m.Z[k]+nz*e-oz;hs.push(h);
      rows.push([[x0,y,z0],[x0,y+.35+h,z0],[x1,y+.35+h,z1],[x1,y-1.6,z1]])}
    if(rows.length<2)return;this.strip(g,this.stone,rows,(k,q)=>[(m.i0+a+k)*STEP,[0,.35+hs[k],.35+hs[k]+thick,.35+hs[k]*2+thick+1.6][q]],colour)
  }
  rail(g,m,a,b,s,posts,ox,oz){
    const prof=[[0,.43],[.05,.47],[.05,.53],[.0,.57],[.0,.61],[.05,.65],[.05,.71],[0,.75]],rows=[];const M=new Matrix4(),q=new Quaternion(),e=new Euler();
    for(let k=a;k<=b;k++){const i=m.i0+k,[nx,nz]=this.side(i),d=m.W[k]/2+.62,sink=smooth(0,3,Math.min(k-a,b-k))*.5-.5;
      rows.push(prof.map(([o,h])=>{const t=(d-o)*s;return [m.X[k]+nx*t-ox,m.Y[k]+h+sink-.02,m.Z[k]+nz*t-oz]}));
      if((i&1)===0){const t=(d+.09)*s;q.setFromEuler(e.set(0,-this.H[i],0));posts.push(M.compose(new Vector3(m.X[k]+nx*t-ox,m.Y[k]+.27+sink,m.Z[k]+nz*t-oz),q,new Vector3(1,1,1)).clone())}}
    if(rows.length>1){const r=this.strip(g,this.steel,rows,(k,q)=>[k,q]);r.material=this.steel2}
  }
  spans(g,m,ox,oz,wallC){                                                    // tunnels and bridges inside this piece
    const n=m.X.length;
    for(let k=0;k<n-1;k++){
      const f=this.F[m.i0+k]&3;if(!f)continue;let e=k;while(e<n-1&&(this.F[m.i0+e+1]&3)===f)e++;
      const rows=[],hw=j=>m.W[j]/2+(f&1?1.1:.55);
      if(f&1){
        const arc=[[-1,-.2],[-1,1.6],[-1,2.9],[-.93,3.9],[-.74,4.75],[-.42,5.3],[0,5.5],[.42,5.3],[.74,4.75],[.93,3.9],[1,2.9],[1,1.6],[1,-.2]];
        for(let j=k;j<=e;j++){const i=m.i0+j,[nx,nz]=this.side(i);rows.push(arc.map(([a,h])=>[m.X[j]+nx*a*hw(j)-ox,m.Y[j]+h,m.Z[j]+nz*a*hw(j)-oz]))}
        if(rows.length>1){const t=this.strip(g,this.tube,rows,(j,q)=>[arc[q][0]*4,(m.i0+k+j)*STEP],[.44,.42,.39]);t.castShadow=true}
        const start=m.i0+k===0||!(this.F[m.i0+k-1]&1),stop=m.i0+e>=this.curve.N-1||!(this.F[m.i0+e+1]&1);
        for(const [on,j,d] of [[start,k,-1],[stop,e,1]])if(on){                // the mouth: a stone face round the arch
          const i=m.i0+j,[nx,nz]=this.side(i),fx=Math.sin(this.H[i])*d,fz=-Math.cos(this.H[i])*d,H=hw(j),ring=(k2,o,up)=>arc.map(([a,h])=>[m.X[j]+nx*a*H*k2+fx*o-ox,m.Y[j]+(h>3?h*up:h),m.Z[j]+nz*a*H*k2+fz*o-oz]);
          this.strip(g,this.stone,[ring(1,-.4,1),ring(1,.7,1),ring(1.34,.7,1.2),ring(1.34,-1.4,1.2)],(r,q)=>[q*.9,r*.9],wallC);
          // a wide face of stone round the mouth holds the ground above it
          const out=arc.map(([a,h])=>{const q=Math.abs(a),g=Math.sign(a);return h<.5?[g*(H+4.6),-1]:h<2?[g*(H+4.3),3.0]:h<3?[g*(H+3.3),5.2]:q>.9?[g*(H+2.2),6.4]:q>.7?[g*(H+.9),7.1]:q>.1?[g*H*.5,7.5]:[0,7.6]}),face=(o,l)=>l.map(([a,h])=>[m.X[j]+nx*a+fx*o-ox,m.Y[j]+h,m.Z[j]+nz*a+fz*o-oz]),inner=arc.map(([a,h])=>[a*H*1.3,h>3?h*1.18:h]);
          this.strip(g,this.stone,[face(.45,inner),face(.45,out),face(-3.6,out)],(r,q)=>[(r?out:inner)[q][0]+(r===2?4:0),(r?out:inner)[q][1]],wallC);
          this.mouths.push({x:m.X[j],y:m.Y[j],z:m.Z[j],h:this.H[i]+(d>0?Math.PI:0),half:H+.15,len:Math.min(26,(e-k)*STEP+1)})
        }
      }else{
        for(let j=k;j<=e;j++){const i=m.i0+j,[nx,nz]=this.side(i),p=(a,h)=>[m.X[j]+nx*a-ox,m.Y[j]+h,m.Z[j]+nz*a-oz],w=hw(j);rows.push([p(-w-.35,-1.1),p(-w-.35,.92),p(-w,.92),p(-w,-.12)]);}
        const r2=[],r3=[];for(let j=k;j<=e;j++){const i=m.i0+j,[nx,nz]=this.side(i),p=(a,h)=>[m.X[j]+nx*a-ox,m.Y[j]+h,m.Z[j]+nz*a-oz],w=hw(j);r2.push([p(w,-.12),p(w,.92),p(w+.35,.92),p(w+.35,-1.1)]);r3.push([p(-w-.35,-1.1),p(w+.35,-1.1)])}
        if(rows.length>1){for(const r of [rows,r2])this.strip(g,this.stone,r,(j,q)=>[(m.i0+k+j)*STEP,q*.9],wallC);this.strip(g,this.stone,r3,(j,q)=>[(m.i0+k+j)*STEP,q*6],wallC.map(v=>v*.7))}
        for(let j=k+4;j<e-3;j+=9){const y=this.groundY?.(m.X[j],m.Z[j]);if(y==null||m.Y[j]-y<4)continue;const h=m.Y[j]-1-y+2,b=new Mesh(new BoxGeometry(1.1,h,hw(j)*1.5),this.stone);b.geometry.setAttribute('aC',new BufferAttribute(new Float32Array(72).fill(.42),3));b.position.set(m.X[j]-ox,m.Y[j]-1-h/2,m.Z[j]-oz);b.rotation.y=-this.H[m.i0+j]-Math.PI/2;b.castShadow=true;g.add(b)}
      }
      k=e
    }
  }
  forget(keep){for(const [c,p] of this.parts)if(!keep.has(c)){p.dispose();this.parts.delete(c);this.data.delete(c)}}
  /* on an avenue the vehicle keeps the middle of a painted lane; where the number of lanes changes it moves over within 30 m */
  keep(i){let s=0,c=0;for(let d=-8;d<=8;d++){const j=clamp(i+d,0,this.curve.N-1),w=this.W[j],n=Math.round((w-1.2)/3.2);s+=n%2?3.2*Math.max(1,Math.round(w*.25/3.2)):3.2*(Math.floor(w*.25/3.2)+.5);c++}return Math.min(s/c,this.W[i]/2-1.05)}
  /* where the vehicle is at m metres: its lane, smooth in every value */
  at(m,mode='auto',lead=0){
    const N=this.curve.N,u=clamp(m/STEP,0,N-1.001),i=u|0,f=u-i,h=a=>{const p=a[Math.max(0,i-1)],q=a[i],r=a[Math.min(N-1,i+1)],s=a[Math.min(N-1,i+2)];return q+.5*f*(r-p+f*(2*p-5*q+4*r-s+f*(3*(q-r)+s-p)))};
    const x=h(this.X),z=h(this.Z),y=h(this.Y),a=this.H[i];let d=this.H[Math.min(N-1,i+1)]-a;while(d>Math.PI)d-=2*Math.PI;while(d<-Math.PI)d+=2*Math.PI;
    let bend=0,w=0,slope=0;for(let k=-5;k<=5;k++){const j=clamp(i+k,0,N-1),g=Math.exp(-((k-f)**2)/9);bend+=this.B[j]*g;w+=g}bend/=w;
    const s0=this.Y[clamp(i-1,0,N-1)],s1=this.Y[clamp(i+1,0,N-1)],s2=this.Y[clamp(i+2,0,N-1)],g0=(s1-s0)/(2*STEP),g1=(s2-this.Y[i])/(2*STEP);slope=mix(g0,g1,f);
    const heading=a+d*f,width=mix(this.W[i],this.W[Math.min(N-1,i+1)],f),wide=width>=4.4,off=mode==='bicycle'?Math.max(.4,width/2-.75):mode==='motor_scooter'?width*.27:this.F[i]&16?mix(this.keep(i),this.keep(Math.min(N-1,i+1)),f):wide?Math.min(width*.25,width/2-1.05):Math.max(0,width/2-1.6)*.4,lane=(this.left?-1:1)*off,ti=clamp(bend*2.1,-.055,.055);
    return {x:x+Math.cos(heading)*lane,y:y-lane*ti-Math.abs(lane)*.012,z:z+Math.sin(heading)*lane,cx:x,cy:y,cz:z,heading,pitch:Math.atan(slope),grade:slope,bank:ti,width,lane,curve:bend,tunnel:!!(this.F[i]&1),bridge:!!(this.F[i]&2)}
  }
  /* metres driven from one frame to the next: grain, dashes and posts that would seem to stand still or run backwards at this pace give way to their mean */
  pass(d){const u=this.mat.userData.u.uPass.value,s=(x,a,b)=>{x=Math.min(1,Math.max(0,(x-a)/(b-a)));return x*x*(3-2*x)};u[0]=s(d,.34,.8);u[1]=s(d/this.dashes,.3,.45);const fast=this.fast?d>1.1:d>1.4;if(fast!==!!this.fast){this.fast=fast;for(const p of this.parts.values())p.g.traverse(o=>{if(o.geometry===this.postG)o.visible=!fast})}}
  dispose(){for(const p of this.parts.values())p.dispose();for(const m of [this.mat,this.steel,this.steel2,this.stone,this.tube])m?.dispose();this.postG.dispose()}
}
