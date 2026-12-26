// Trees, bushes, grass and stones. Near: real shapes with leaves and wind. Far: a picture of the same tree, turned to the eye.
import {BufferGeometry,BufferAttribute,InstancedBufferGeometry,InstancedBufferAttribute,InstancedMesh,Mesh,MeshLambertMaterial,MeshBasicMaterial,ShaderMaterial,ShaderLib,UniformsUtils,Matrix4,Quaternion,Vector3,Euler,Color,DoubleSide,IcosahedronGeometry,WebGLRenderTarget,OrthographicCamera,Scene,SRGBColorSpace,NoColorSpace,LinearFilter,LinearMipmapLinearFilter,NoToneMapping,DynamicDrawUsage} from '../lib/three.mjs';
import {HAZE_PARS} from './sky.mjs';
import {hazed} from './road.mjs';
import {rng,clamp,mix,hash} from './util.mjs';
/* a little builder: quads with a corner of the leaf picture, tubes for stems. aB: how far a point swings, own shade */
class Shape{
  constructor(){this.p=[];this.n=[];this.u=[];this.b=[];this.i=[]}
  v(x,y,z,nx,ny,nz,u,v,sw,sh){this.p.push(x,y,z);this.n.push(nx,ny,nz);this.u.push(u,v);this.b.push(sw,sh);return this.p.length/3-1}
  card(c,right,up,n,cell,sw,sh,sh2=sh){const [cu,cv]=cell,e=.004,U=[cu*.5+e,cu*.5+.5-e],V=[cv*.5+e,cv*.5+.5-e],q=(a,b)=>[c[0]+right[0]*a+up[0]*b,c[1]+right[1]*a+up[1]*b,c[2]+right[2]*a+up[2]*b];
    const a=this.v(...q(-1,-1),...n,U[0],V[0],sw,sh),b=this.v(...q(1,-1),...n,U[1],V[0],sw,sh),d=this.v(...q(1,1),...n,U[1],V[1],sw,sh2),f=this.v(...q(-1,1),...n,U[0],V[1],sw,sh2);this.i.push(a,b,d,a,d,f)}
  tube(pts,r,seg=5,sh=1){ // bark: uv points to a solid brown spot, see material
    const rows=[];pts.forEach((p,k)=>{const row=[];for(let s=0;s<=seg;s++){const a=s/seg*6.283,c=Math.cos(a),d=Math.sin(a);row.push(this.v(p[0]+c*r[k],p[1],p[2]+d*r[k],c,.1,d,-1,-1,0,sh))}rows.push(row)});
    for(let k=0;k<rows.length-1;k++)for(let s=0;s<seg;s++){const a=rows[k][s],b=rows[k][s+1],c=rows[k+1][s],d=rows[k+1][s+1];this.i.push(a,c,b,b,c,d)}}
  geo(){const g=new BufferGeometry();g.setAttribute('position',new BufferAttribute(new Float32Array(this.p),3));g.setAttribute('normal',new BufferAttribute(new Float32Array(this.n),3));g.setAttribute('uv',new BufferAttribute(new Float32Array(this.u),2));g.setAttribute('aB',new BufferAttribute(new Float32Array(this.b),2));g.setIndex(this.i);return g}
}
const norm=(x,y,z)=>{const l=Math.hypot(x,y,z)||1;return [x/l,y/l,z/l]};
/* all trees are one unit high */
function conifer(seed,wide,layers,per,cell){
  const s=new Shape(),r=rng(seed);s.tube([[0,-.02,0],[0,.45,0],[0,.97,0]],[.017,.010,.002],5,.5);
  { // a dark heart, so that no sky shows through the middle
    const rows=[];for(let k=0;k<=5;k++){const t=k/5,row=[];for(let q=0;q<=7;q++){const a=q/7*6.283,R=wide*.50*(1-t)*(.8+.2*Math.sin(k*3+q*2))+.002;row.push(s.v(Math.cos(a)*R,.11+t*.82,Math.sin(a)*R,Math.cos(a),.3,Math.sin(a),-2,-2,.3*t,.5+.3*t))}rows.push(row)}for(let k=0;k<5;k++)for(let q=0;q<7;q++){const a=rows[k][q],b=rows[k][q+1],c=rows[k+1][q],d=rows[k+1][q+1];s.i.push(a,c,b,b,c,d)}}
  for(let k=0;k<layers;k++){
    const t=k/(layers-1),y=.07+t*.90,len=wide*(.05+.95*Math.pow(1-t,.86))*(.80+r()*.34),n=Math.max(4,Math.round(per*(1-t*.45))),o=r()*6.28;
    for(let i=0;i<n;i++){const a=o+i/n*6.283+(r()-.5)*.5,l=len*(.8+r()*.35),c=Math.cos(a),d=Math.sin(a),dr=-.34-.20*(1-t)+(t>.8?(t-.8)*3.5:0),w=l*.46;
      const mx=c*l*.52,mz=d*l*.52,right=[c*l*.5,dr*l*.5,d*l*.5],tl=(r()-.5)*.5,up=[-d*w,tl*w,c*w],no=norm(c*.75,.75,d*.75);
      const sh=.50+.40*t+r()*.16;s.card([mx,y+dr*l*.45,mz],right,up,no,cell,.25+.75*t,sh,sh);if(k%2===0)s.card([mx*.92,y+dr*l*.52,mz*.92],right.map(v=>v*.9),[up[0]*.25,-w*.62,up[2]*.25],norm(c,.35,d),cell,.25+.75*t,sh*.8,sh*.9)}
  }
  return s.geo()
}
function leafy(seed,o){ // crown = leaf clusters on a few round masses
  const s=new Shape(),r=rng(seed),{trunk=.28,rx=.34,ry=.34,cy=.64,n=110,size=.105,cell=[0,0],lumps=7,flat=0,thick=.028}=o;
  const top=[(r()-.5)*.08,cy-ry*.2,(r()-.5)*.08];s.tube([[0,-.02,0],[top[0]*.4,trunk*.7,top[2]*.4],top],[thick,thick*.72,thick*.3],6,.6);
  const L=[];for(let k=0;k<lumps;k++){const a=k/lumps*6.283+r()*.7,d=rx*(.35+r()*.32);L.push([Math.cos(a)*d,cy+(r()-.5)*ry*.9,Math.sin(a)*d,.42+r()*.28]);if(k<4)s.tube([[top[0]*.5,trunk*.75+k*.03,top[2]*.5],[Math.cos(a)*d*.6,cy-ry*.35,Math.sin(a)*d*.6]],[thick*.45,thick*.12],4,.55)}
  L.push([0,cy+ry*.3,0,.62]);
  for(let i=0;i<n;i++){
    const [lx,ly,lz,lr]=L[i%L.length],a=r()*6.283,z=r()*1.75-.75,q=Math.sqrt(Math.max(0,1-z*z)),R=.72+r()*.32,x=lx+Math.cos(a)*q*rx*lr*R,y=ly+z*ry*lr*R*(1-flat*.5),w=lz+Math.sin(a)*q*rx*lr*R;
    const no=norm(x/rx*.8+(r()-.5)*.35,(y-cy)/ry*.8+.42,w/rx*.8+(r()-.5)*.35),face=norm(no[0]+(r()-.5)*1.1,no[1]+(r()-.5)*1.1,no[2]+(r()-.5)*1.1),ri=norm(face[2],0,-face[0]),up=[ri[1]*face[2]-ri[2]*face[1],ri[2]*face[0]-ri[0]*face[2],ri[0]*face[1]-ri[1]*face[0]],g=size*(.72+r()*.6);
    const sh=.42+.62*clamp((y-(cy-ry))/(2*ry),0,1)*(.75+.25*R);s.card([x,y,w],ri.map(v=>v*g),up.map(v=>v*g),no,cell,.3+.6*y,sh*.9,sh*1.08)}
  return s.geo()
}
function cypress(seed){const s=new Shape(),r=rng(seed);s.tube([[0,-.02,0],[0,.9,0]],[.016,.004],5,.5);for(let i=0;i<150;i++){const t=.05+.93*Math.pow(r(),.9),a=r()*6.283,w=.085*Math.pow(Math.sin(Math.PI*clamp(t*.86+.1,0,1)),.7)*(.85+r()*.3),c=Math.cos(a),d=Math.sin(a),g=.034+r()*.022;s.card([c*w,t,d*w],[-d*g,0,c*g],[c*g*.25,g*1.7,d*g*.25],norm(c,.35,d),[0,1],.2+t*.5,.62+t*.3,.72+t*.3)}return s.geo()}
function palm(seed){const s=new Shape(),r=rng(seed);s.tube([[0,-.02,0],[.02,.35,0],[.05,.8,.01]],[.03,.02,.017],6,.7);for(let i=0;i<22;i++){const a=i/22*6.283*2.618,e=.65-i/22*1.25,l=.34;for(let k=0;k<3;k++){const t0=k/3,c=Math.cos(a),d=Math.sin(a),y=.8+Math.sin(e)*l*t0-t0*t0*.18,x=.05+c*l*(t0+.17)*Math.cos(e*.6);s.card([x,y+.03-.04*k,.01+d*l*(t0+.17)*Math.cos(e*.6)],[c*l*.2,-.02*k,d*l*.2],[-d*.055,.012,c*.055],norm(c*.4,.9,d*.4),[1,0],.8,.7+e*.3)}}return s.geo()}
function shapes(q){const n=q==='low'?.6:1;return [
  conifer(3,.205,Math.round(25*n+3),9,[1,0]),
  leafy(8,{trunk:.4,rx:.24,ry:.33,cy:.66,n:Math.round(84*n),size:.10,cell:[1,1],lumps:6,thick:.022}),
  leafy(5,{trunk:.26,rx:.40,ry:.38,cy:.62,n:Math.round(150*n),size:.095,cell:[0,0],lumps:8}),
  leafy(11,{trunk:.55,rx:.50,ry:.17,cy:.82,n:Math.round(110*n),size:.10,cell:[1,1],lumps:9,flat:.6,thick:.03}),
  cypress(4),
  leafy(17,{trunk:.22,rx:.50,ry:.36,cy:.62,n:Math.round(120*n),size:.105,cell:[0,1],lumps:7,thick:.05}),
  leafy(21,{trunk:.05,rx:.62,ry:.48,cy:.44,n:Math.round(64*n),size:.17,cell:[0,1],lumps:6,thick:.02}),
  palm(9)]}
const SIZE=[[.27,1],[.34,1],[.48,1],[.58,1],[.13,1],[.60,1],[.72,1],[.44,1.05]];        // half width and height of the picture of each kind
export class Flora{
  constructor({root,shared,leaves,renderer,quality,ask,frame}){
    Object.assign(this,{root,shared,quality,ask,frame});const low=quality==='low';this.cells=new Map();this.near=low?34:quality==='mid'?55:75;this.reach=low?420:quality==='mid'?900:1500;this.grassReach=low?20:quality==='mid'?30:40;this.off={x:0,z:0};this.at={x:1e9,z:1e9};
    this.geos=shapes(quality);this.maxNear=low?60:quality==='mid'?160:300;
    const wind=`{vec4 w0=instanceMatrix*vec4(0.,0.,0.,1.);float ph=dot(w0.xz,vec2(.31,.23));float s=sin(uHaze.w*1.35+ph)+.6*sin(uHaze.w*2.7+ph*1.9+position.x*5.);transformed.x+=s*.0065*aB.x*position.y*2.;transformed.z+=s*.0045*aB.x*position.y*2.;transformed+=normal*.006*sin(uHaze.w*4.+position.y*21.+position.x*17.+ph)*aB.x;}vSh=aB.y;vBark=uv.x<-1.5?2.:uv.x<-.5?1.:0.;`;
    const hv='attribute vec2 aB;varying float vSh;varying float vBark;uniform vec4 uHaze;';
    this.mat=hazed(new MeshLambertMaterial({map:leaves,alphaTest:.42,side:DoubleSide,alphaToCoverage:true}),shared,{vert:hv,begin:wind,pars:'varying float vSh;varying float vBark;uniform vec3 uSunC;',
      map:`if(vBark>1.5){diffuseColor.a=1.;diffuseColor.rgb*=.0;}else if(vBark>.5){diffuseColor=vec4(vec3(.075,.060,.048)*(.6+vSh),1.);}else diffuseColor.rgb*=vSh*2.05;`,
      norm:`normal=normalize(vNormal);`,
      end:`if(vBark<.5){float tr=pow(max(dot(normalize(vRel),uSunDir),0.),3.);outgoingLight+=diffuseColor.rgb*uSunC*vec3(.26,.34,.08)*tr*.36;}`});
    const m0=this.mat.onBeforeCompile,k0=this.mat.customProgramCacheKey();this.mat.customProgramCacheKey=()=>k0+'leaf';this.mat.onBeforeCompile=s=>{m0(s);s.fragmentShader=s.fragmentShader.replace('#include <color_fragment>','if(vBark>1.5)diffuseColor.rgb=vColor.rgb*.16;else if(vBark<.5){\n#include <color_fragment>\n}')};
    this.trees=this.geos.map(g=>{const im=new InstancedMesh(g,this.mat,this.maxNear);im.count=0;im.castShadow=true;im.receiveShadow=true;im.frustumCulled=false;im.setColorAt(0,new Color());im.instanceMatrix.setUsage(DynamicDrawUsage);root.add(im);return im});
    this.atlas=this.portraits(renderer,leaves);this.far=this.farMesh();
    this.grass=this.grassMesh(low?3600:quality==='mid'?13000:34000);this.stones=this.stoneMesh(low?200:700);this.shrubs=null
  }
  setLevel(q){const low=q==='low';this.near=low?34:q==='mid'?55:75;this.reach=low?420:q==='mid'?900:1500;this.grassReach=low?20:q==='mid'?30:40;this.far.material.uniforms.uNear.value=this.near;this.grass.material.uniforms.uFar.value=this.grassReach;this.dirty=true}
  /* photograph every tree once, for the far ones */
  portraits(r,leaves){
    const W=1024,H=512,rt=new WebGLRenderTarget(W,H,{generateMipmaps:true,minFilter:LinearMipmapLinearFilter,magFilter:LinearFilter,colorSpace:NoColorSpace,samples:4}),s=new Scene(),cam=new OrthographicCamera(-1,1,1,0,-5,5);
    const mat=new ShaderMaterial({side:DoubleSide,uniforms:{map:{value:leaves}},vertexShader:'attribute vec2 aB;varying vec2 vU;varying float vS;varying vec3 vN;void main(){vU=uv;vS=aB.y;vN=normal;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader:'uniform sampler2D map;varying vec2 vU;varying float vS;varying vec3 vN;void main(){vec4 t;if(vU.x<-1.5)t=vec4(vec3(.055,.065,.045),1.);else if(vU.x<-.5)t=vec4(.075,.060,.048,1.);else{t=texture2D(map,vU);if(t.a<.4)discard;t.rgb*=vS*(.72+.36*max(vN.y,0.));}gl_FragColor=vec4(sqrt(clamp(t.rgb,0.,1.)),1.);}'});
    const tm=r.toneMapping,old=r.getRenderTarget(),cc=r.getClearColor(new Color()).clone(),ca=r.getClearAlpha();r.toneMapping=NoToneMapping;r.setClearColor(0x5c6650,0);r.setRenderTarget(rt);r.clear();const ac=r.autoClear;r.autoClear=false;
    this.geos.forEach((g,i)=>{const m=new Mesh(g,mat);s.add(m);const [w,h]=SIZE[i];cam.left=-w;cam.right=w;cam.top=h+.02;cam.bottom=-.02;cam.position.set(0,0,3);cam.updateProjectionMatrix();rt.viewport.set((i%4)*W/4,Math.floor(i/4)*H/2,W/4,H/2);rt.scissor.copy(rt.viewport);rt.scissorTest=true;r.setRenderTarget(rt);r.render(s,cam);s.remove(m)});
    r.autoClear=ac;r.toneMapping=tm;r.setClearColor(cc,ca);r.setRenderTarget(old);mat.dispose();return rt.texture.userData.rt=rt,rt.texture
  }
  farMesh(){
    const g=new InstancedBufferGeometry();g.setAttribute('position',new BufferAttribute(new Float32Array([-1,0,0,1,0,0,1,1,0,-1,1,0]),3));g.setIndex([0,1,2,0,2,3]);
    const n=this.maxFar=this.quality==='low'?6000:this.quality==='mid'?22000:52000;this.fa=new InstancedBufferAttribute(new Float32Array(n*4),4);this.fb=new InstancedBufferAttribute(new Float32Array(n*4),4);this.fa.setUsage(DynamicDrawUsage);this.fb.setUsage(DynamicDrawUsage);g.setAttribute('iA',this.fa);g.setAttribute('iB',this.fb);g.instanceCount=0;
    const m=new ShaderMaterial({side:DoubleSide,alphaToCoverage:true,uniforms:{...this.shared,tA:{value:this.atlas},uSizes:{value:SIZE.flat()},uNear:{value:this.near}},
      vertexShader:/* glsl */`attribute vec4 iA;attribute vec4 iB;uniform float uSizes[16];uniform float uNear;uniform vec4 uHaze;varying vec2 vU;varying vec3 vC;varying vec3 vRel;varying vec3 vN;varying float vF;
      void main(){float k=floor(iB.w);float sh=fract(iB.w);int q=int(k)*2;float w=uSizes[q];vec3 base=(modelMatrix*vec4(iA.xyz,1.)).xyz;vec3 to=cameraPosition-base;float d=length(to);
        vec3 f=normalize(vec3(to.x,0.,to.z)+1e-5);vec3 r=vec3(f.z,0.,-f.x);float el=clamp(to.y/max(d,1.),0.,.9);vec3 up=normalize(vec3(0.,1.,0.)-f*el*.85);
        vec2 p=position.xy;float s=sin(uHaze.w*1.3+base.x*.3+base.z*.2)*.012*p.y;vec3 wp=base+(r*(p.x*w+s)*(sh<.5?1.:-1.)+up*(p.y*1.04-.02))*iA.w;
        vF=smoothstep(uNear*.86,uNear*1.0,d);vN=normalize(r*p.x*(sh<.5?1.:-1.)*.8+vec3(0.,.35+.65*(p.y-.3),0.)+f*.55);
        vU=vec2((mod(k,4.)+.5+p.x*.496)/4.,(floor(k/4.)+.004+p.y*.992)/2.);vC=iB.rgb;vRel=wp-cameraPosition;gl_Position=projectionMatrix*viewMatrix*vec4(wp,1.);}`,
      fragmentShader:/* glsl */`#include <common>
      ${HAZE_PARS}
      uniform sampler2D tA;uniform vec3 uSunC;uniform vec3 uAmb;varying vec2 vU;varying vec3 vC;varying vec3 vRel;varying vec3 vN;varying float vF;
      void main(){vec4 t=texture2D(tA,vU);float a=t.a;float fw=max(fwidth(a),.0001);a=clamp((a-.38)/fw+.5,0.,1.)*1.;if(vF<.99&&fract(dot(floor(gl_FragCoord.xy),vec2(.754877,.569840)))>vF)discard;if(a<.05)discard;
        vec3 c=t.rgb*t.rgb/max(t.a,.3)*2.05*vC;vec3 n=normalize(vN);float l=max(dot(n,uSunDir),0.);c*=uAmb*(.80+.42*n.y)+uSunC*.3183*(l*1.12+.26);
        c+=vC*t.g*uSunC*vec3(.20,.27,.06)*pow(max(dot(normalize(vRel),uSunDir),0.),3.)*.22;c=haze(c,vRel);gl_FragColor=vec4(c,a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`});
    const mesh=new Mesh(g,m);mesh.frustumCulled=false;mesh.renderOrder=3;this.root.add(mesh);return mesh
  }
  grassMesh(n){
    const s=new Shape(),r=rng(31),B=this.quality==='low'?6:9;for(let k=0;k<B;k++){const a=k*2.4+r()*.8,c=Math.cos(a),d=Math.sin(a),o=Math.sqrt(r())*1.15,l=.45+r()*.6,b=.15+r()*.6,w=.036+r()*.026,x=c*o,z=d*o,px=-d*w,pz=c*w,no=norm(c*.35,.9,d*.35);
      const v=[[0,1],[.5,.8],[.85,.42],[1,0]].map(([t,q])=>{const bx=x+c*b*t*t*.75,bz=z+d*b*t*t*.75,y=l*t*(1-.18*t);return q?[s.v(bx+px*q,y,bz+pz*q,...no,0,t,t*t,.60+.50*t),s.v(bx-px*q,y,bz-pz*q,...no,1,t,t*t,.60+.50*t)]:[s.v(bx,y,bz,...no,.5,1,1,1.14)]});
      s.i.push(v[0][0],v[0][1],v[1][0],v[0][1],v[1][1],v[1][0],v[1][0],v[1][1],v[2][0],v[1][1],v[2][1],v[2][0],v[2][0],v[2][1],v[3][0])}
    const src=s.geo(),g=new InstancedBufferGeometry();for(const k of ['position','normal','aB'])g.setAttribute(k,src.getAttribute(k));g.setIndex(src.index);this.maxGrass=n;this.ga=new InstancedBufferAttribute(new Float32Array(n*4),4);this.gb=new InstancedBufferAttribute(new Float32Array(n*4),4);this.ga.setUsage(DynamicDrawUsage);this.gb.setUsage(DynamicDrawUsage);g.setAttribute('iA',this.ga);g.setAttribute('iB',this.gb);g.instanceCount=0;
    const L=ShaderLib.lambert,m=new ShaderMaterial({lights:true,side:DoubleSide,uniforms:{...UniformsUtils.clone(L.uniforms),...this.shared,uFar:{value:this.grassReach}},
      vertexShader:L.vertexShader.replace('#include <common>','#include <common>\nattribute vec4 iA;attribute vec4 iB;attribute vec2 aB;uniform vec4 uHaze;uniform float uFar;varying vec3 vC;varying vec3 vRel;varying float vSh;')
        .replace('#include <beginnormal_vertex>','vec3 objectNormal=normal;')
        .replace('#include <begin_vertex>',`float ca=cos(iB.w),sa=sin(iB.w);vec3 root0=(modelMatrix*vec4(iA.xyz,1.)).xyz;float dd=distance(root0,cameraPosition);float fade=1.-smoothstep(uFar*.55,uFar,dd);
          vec3 q=position*vec3(1.25,1.,1.25);q=vec3(q.x*ca-q.z*sa,q.y,q.x*sa+q.z*ca)*iA.w*(.25+.75*fade)*step(.001,fade);float ph=root0.x*.7+root0.z*.5;float g=sin(uHaze.w*2.1+ph)+.5*sin(uHaze.w*4.7+ph*2.3);q.xz+=vec2(.055,.035)*g*aB.x*iA.w*2.;vec3 transformed=iA.xyz+q;vC=iB.rgb;vSh=aB.y;vRel=(modelMatrix*vec4(transformed,1.)).xyz-cameraPosition;`),
      fragmentShader:L.fragmentShader.replace('#include <common>','#include <common>\nvarying vec3 vC;varying vec3 vRel;varying float vSh;uniform vec3 uSunC;\n'+HAZE_PARS).replace('#include <map_fragment>','diffuseColor.rgb=vC*vSh*vec3(1.03,1.06,.92);')
        .replace('#include <normal_fragment_begin>','vec3 normal=normalize(vNormal);vec3 nonPerturbedNormal=normal;').replace('#include <opaque_fragment>','outgoingLight+=diffuseColor.rgb*uSunC*vec3(.22,.25,.06)*pow(max(dot(normalize(vRel),uSunDir),0.),3.);outgoingLight=haze(outgoingLight,vRel);\n#include <opaque_fragment>')});
    const mesh=new Mesh(g,m);mesh.frustumCulled=false;mesh.receiveShadow=true;this.root.add(mesh);return mesh
  }
  stoneMesh(n){
    const g=new IcosahedronGeometry(1,2),p=g.getAttribute('position');for(let i=0;i<p.count;i++){const x=p.getX(i),y=p.getY(i),z=p.getZ(i),k=.86+.14*Math.sin(x*3.1+z*2.3)*Math.sin(y*2.7+x)+.07*Math.sin(x*7+y*5)*Math.sin(z*6),q=Math.max(Math.abs(x),Math.abs(y),Math.abs(z)),b=mix(1,1/q*.72,.45);p.setXYZ(i,x*k*b,y*k*b*.68,z*k*b)}g.computeVertexNormals();
    {const nn=g.getAttribute('normal');for(let i=0;i<p.count;i++){const v=new Vector3(p.getX(i),p.getY(i)*1.5,p.getZ(i)).normalize(),f=new Vector3().fromBufferAttribute(nn,i);v.lerp(f,.38).normalize();nn.setXYZ(i,v.x,v.y,v.z)}}
    const m=hazed(new MeshLambertMaterial({color:0xffffff}),this.shared,{vert:'varying vec3 vO;',begin:'vO=position;',pars:'varying vec3 vO;uniform sampler2D tDet;',map:'diffuseColor.rgb*=(.40+1.2*texture2D(tDet,vO.xz*.23+vO.y*.31).g)*(.55+.9*texture2D(tDet,vO.xy*.71+vO.z*.4).b)*(.62+.38*smoothstep(-.4,.5,vO.y));'});m.userData.u={tDet:this.shared.tDetRef||{value:null}};
    const im=new InstancedMesh(g,m,n);im.count=0;im.castShadow=im.receiveShadow=true;im.frustumCulled=false;im.setColorAt(0,new Color());im.instanceMatrix.setUsage(DynamicDrawUsage);this.root.add(im);this.maxStone=n;return im
  }
  /* which squares of land are needed, seen from here */
  update(x,z,y,dir,busy){
    this.want=[];
    const scan=(zz,reach,kind)=>{const n=2**zz,size=this.frame.S/n,[a,b]=this.frame.tileAt(zz,x,z),k=Math.ceil(reach/size);for(let j=-k;j<=k;j++)for(let i=-k;i<=k;i++){const [gx,gz]=this.frame.tile(zz,a+i,b+j),dx=Math.max(gx-x,0,x-gx-size),dz=Math.max(gz-z,0,z-gz-size),d=Math.hypot(dx,dz);if(d>reach)continue;const id=kind+zz+'/'+(a+i)+'/'+(b+j);let c=this.cells.get(id);const f=((gx+size/2-x)*dir.x+(gz+size/2-z)*dir.z)/Math.max(1,Math.hypot(gx+size/2-x,gz+size/2-z));if(!c)this.want.push([id,d*(f<-.2?2.5:1)+(kind==='p'?6:0)]);else{c.seen=performance.now();if(c.k&&c.far&&d<150){this.want.push([id,d]);}}}};
    scan(17,this.reach,'p');scan(20,this.grassReach,'t');
    this.want.sort((p,q)=>p[1]-q[1]);let n=0;for(const c of this.cells.values())if(!c.k)n++;
    for(const [id,d] of this.want){if(n>=(busy?2:4))break;n++;const old=this.cells.get(id),far=id[0]==='p'&&!old&&d>190;if(old){if(old.again)continue;old.again=true}else this.cells.set(id,{seen:performance.now()});this.ask({t:id[0]==='p'?'plant':'tufts',id:id.slice(1),far})}
    if(Math.hypot(x-this.at.x,z-this.at.z)>7||this.dirty){this.fill(x,z,y);this.at={x,z};this.dirty=false}
    if(this.cells.size>420){const old=[...this.cells].filter(([,c])=>c.k).sort((p,q)=>p[1].seen-q[1].seen);for(const [id] of old.slice(0,80))this.cells.delete(id)}
  }
  receive(m){const c=this.cells.get((m.t==='plant'?'p':'t')+m.id);if(c){c.k=m.kinds;c.x=m.x;c.z=m.z;c.size=m.size;c.far=m.far;c.again=false;this.dirty=true}}
  fail(job,id){const c=this.cells.get((job==='plant'?'p':'t')+id);if(c){c.k={}}}
  fill(x,z,y){
    const N=this.near,R2=this.reach**2,list=[...this.cells].filter(([,c])=>c.k&&c.size).map(([id,c])=>[id,c,Math.hypot(Math.max(c.x-x,0,x-c.x-c.size),Math.max(c.z-z,0,z-c.z-c.size))]).sort((a,b)=>a[2]-b[2]);
    const M=new Matrix4(),Q=new Quaternion(),E=new Euler(),P=new Vector3(),S=new Vector3(),C=new Color(),nearN=new Array(8).fill(0),A=this.fa.array,B=this.fb.array;let f=0,g=0,st=0;const cap=(N*1.05)**2;
    for(const [id,c,d0] of list){
      if(id[0]==='p'){
        if(d0>this.reach)continue;const thin=d0>900?3:d0>480?2:1,grow=thin===1?1:thin===2?1.18:1.36;
        for(const k in c.k){const a=c.k[k],q=+k;for(let i=0,n=0;i<a.length;i+=8,n++){
          const dx=a[i]-x,dz=a[i+2]-z,dd=dx*dx+dz*dz;
          if(dd<cap&&nearN[q]<this.maxNear){const im=this.trees[q],h=a[i+3];E.set(0,a[i+4],0);Q.setFromEuler(E);const w=h*(.88+hash(n,q)*.26);M.compose(P.set(a[i],a[i+1],a[i+2]),Q,S.set(w,h,w));im.setMatrixAt(nearN[q],M);C.setRGB(a[i+5]**2.2*1.25,a[i+6]**2.2*1.25,a[i+7]**2.2*1.15);im.setColorAt(nearN[q]++,C)}
          if(dd<(N*.84)**2||n%thin||f>=this.maxFar)continue;if(q===6&&dd>360000)continue;
          A[f*4]=a[i];A[f*4+1]=a[i+1];A[f*4+2]=a[i+2];A[f*4+3]=a[i+3]*grow;B[f*4]=a[i+5]**2.2*1.25;B[f*4+1]=a[i+6]**2.2*1.25;B[f*4+2]=a[i+7]**2.2*1.15;B[f*4+3]=q+(n&1?.75:.25);f++}}
      }else{
        if(d0>this.grassReach)continue;const GA=this.ga.array,GB=this.gb.array;
        const a=c.k[0];if(a)for(let i=0;i<a.length&&g<this.maxGrass;i+=8){GA[g*4]=a[i];GA[g*4+1]=a[i+1];GA[g*4+2]=a[i+2];GA[g*4+3]=a[i+3];GB[g*4]=a[i+5]**2.2;GB[g*4+1]=a[i+6]**2.2;GB[g*4+2]=a[i+7]**2.2;GB[g*4+3]=a[i+4];g++}
        const b=c.k[1];if(b)for(let i=0;i<b.length&&st<this.maxStone;i+=8){E.set(b[i+4]*.13,b[i+4],b[i+4]*.07);Q.setFromEuler(E);const s=b[i+3];M.compose(P.set(b[i],b[i+1],b[i+2]),Q,S.set(s,s*(.7+(b[i+4]%1)*.5),s*.85));this.stones.setMatrixAt(st,M);C.setRGB(b[i+5]**2.2*1.15,b[i+6]**2.2*1.15,b[i+7]**2.2*1.15);this.stones.setColorAt(st++,C)}
        const s=c.k[2];if(s)for(let i=0;i<s.length&&nearN[6]<this.maxNear;i+=8){E.set(0,s[i+4],0);Q.setFromEuler(E);const h=s[i+3]*1.5+.15;M.compose(P.set(s[i],s[i+1],s[i+2]),Q,S.set(h*1.2,h,h*1.2));this.trees[6].setMatrixAt(nearN[6],M);C.setRGB(s[i+5]**2.2*.9,s[i+6]**2.2*.95,s[i+7]**2.2*.8);this.trees[6].setColorAt(nearN[6]++,C)}
      }
    }
    this.trees.forEach((im,k)=>{im.count=nearN[k];im.visible=nearN[k]>0;im.instanceMatrix.clearUpdateRanges();im.instanceMatrix.addUpdateRange(0,nearN[k]*16);im.instanceMatrix.needsUpdate=true;im.instanceColor.needsUpdate=true});
    this.far.geometry.instanceCount=f;this.fa.clearUpdateRanges();this.fb.clearUpdateRanges();this.fa.addUpdateRange(0,f*4);this.fb.addUpdateRange(0,f*4);this.fa.needsUpdate=this.fb.needsUpdate=true;
    this.grass.geometry.instanceCount=g;this.ga.clearUpdateRanges();this.gb.clearUpdateRanges();this.ga.addUpdateRange(0,g*4);this.gb.addUpdateRange(0,g*4);this.ga.needsUpdate=this.gb.needsUpdate=true;this.grass.visible=g>0;
    this.stones.count=st;this.stones.visible=st>0;this.stones.instanceMatrix.needsUpdate=true;this.stones.instanceColor.needsUpdate=true;this.count={near:nearN.reduce((a,b)=>a+b,0),far:f,grass:g,stones:st}
  }
  dispose(){for(const t of this.trees){this.root.remove(t);t.dispose()}for(const g of this.geos)g.dispose();for(const m of [this.far,this.grass,this.stones]){this.root.remove(m);m.geometry.dispose();m.material.dispose()}this.mat.dispose();this.atlas.userData.rt?.dispose()}
}
