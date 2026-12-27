// Where the world has only a 10 m satellite picture: a finer picture is drawn from it, in the worker.
// Colour comes from the satellite, shapes from the map (houses, roads, paths, orchards, woods, rock, beach), form from the slope
// (rock faces, scrub, terraces along the contour lines). Every crown and bush in it has a place; the 3D trees stand on the same places.
import {clamp,mix,smooth,hash} from './util.mjs';
import {vectorTile} from './town.mjs';
import {SAT} from './sources.mjs';

/* what the ground of a region is made of (sRGB): bare earth, dry grass, green grass, bush, crown, rock; sat = how much the satellite's own colour counts */
const LAND={
  west:{earth:[.56,.51,.38],dry:[.57,.545,.365],grass:[.42,.465,.27],bush:[.335,.385,.225],crown:[.28,.34,.195],rock:[.69,.655,.58],sat:.34,tree:.13,scrub:.86,terrace:1},
  east:{earth:[.67,.58,.45],dry:[.71,.63,.46],grass:[.56,.55,.36],bush:[.435,.435,.29],crown:[.325,.365,.225],rock:[.68,.62,.54],sat:.42,tree:.022,scrub:.66,terrace:.35},
  cali:{earth:[.58,.50,.38],dry:[.69,.61,.40],grass:[.50,.50,.31],bush:[.37,.395,.27],crown:[.25,.31,.20],rock:[.52,.48,.43],sat:.50,tree:.05,scrub:.48,terrace:0},
  alp:{earth:[.50,.46,.38],dry:[.52,.52,.34],grass:[.41,.48,.27],bush:[.29,.36,.20],crown:[.19,.26,.17],rock:[.56,.55,.52],sat:.72,tree:.04,scrub:.16,terrace:0},
  mild:{earth:[.52,.46,.36],dry:[.56,.54,.35],grass:[.40,.48,.26],bush:[.29,.37,.20],crown:[.25,.33,.18],rock:[.53,.51,.48],sat:.72,tree:.06,scrub:.14,terrace:0},
  tropic:{earth:[.55,.43,.31],dry:[.56,.52,.32],grass:[.36,.45,.23],bush:[.27,.37,.19],crown:[.22,.33,.16],rock:[.45,.42,.39],sat:.66,tree:.22,scrub:.35,terrace:0}
};
export function landOf(zone,lon){if(zone.name.startsWith('med'))return lon<-100?LAND.cali:lon>18?LAND.east:LAND.west;return LAND[zone.name]||LAND.mild}
/* the shaded side of a mountain is nearly black and blue in the satellite picture: give it back its light */
export const relit=o=>{const w=smooth(.70,.98,o.b/(o.g+.01))*(1-smooth(.62,.8,o.l))*.75;o.r=mix(o.r,o.l*1.06,w);o.g=mix(o.g,o.l*1.02,w);o.b=mix(o.b,o.l*.80,w);if(o.l<.27){const k=smooth(.27,.11,o.l)*.85;o.r=mix(o.r,.255,k);o.g=mix(o.g,.270,k);o.b=mix(o.b,.185,k)}return o};

/* ---- patterns that repeat every 512 m, half a metre fine ---- */
const PN=1024,PQ=.5,PM=PN*PQ,BU=16;
let pat=null;
function tnoise(n,f,oct,seed){                          // smooth noise that closes on itself, 0..1
  const o=new Float32Array(n*n);let a=1,s=0;
  for(let k=0;k<oct;k++,f*=2,a*=.5){s+=a;const L=new Float32Array(f*f);for(let i=0;i<L.length;i++)L[i]=hash(i%f,i/f|0,seed+k);
    const X=new Uint16Array(n),X1=new Uint16Array(n),W=new Float32Array(n),R=new Float32Array(f+1);for(let i=0;i<n;i++){const u=i/n*f,x=u|0,h=u-x;X[i]=x;X1[i]=(x+1)%f;W[i]=h*h*(3-2*h)}
    for(let j=0;j<n;j++){const v=j/n*f,y=v|0,g=v-y,b=g*g*(3-2*g),r0=y%f*f,r1=(y+1)%f*f,q=j*n;for(let x=0;x<f;x++)R[x]=a*(L[r0+x]*(1-b)+L[r1+x]*b);for(let i=0;i<n;i++){const l=R[X[i]];o[q+i]+=l+(R[X1[i]]-l)*W[i]}}}
  for(let i=0;i<o.length;i++)o[i]/=s;return o
}
const GR=Float32Array.from({length:4096},(_,i)=>.90+.2*hash(i,77,3));               // grain
function discs(count,r0,r1,seed){
  const T=new Uint8Array(PN*PN).fill(255),S=new Uint8Array(PN*PN),H=new Uint8Array(PN*PN).fill(255),list=[],W=Math.round(PM/BU),grid=Array.from({length:W*W},()=>[]);
  for(let i=0;i<count;i++){const e=hash(i,seed,3);list.push({x:hash(i,seed,1)*PM,z:hash(i,seed,2)*PM,r:r0+(r1-r0)*e*e*(.4+.6*e),t:hash(i,seed,4),k:hash(i,seed,5)})}
  list.sort((a,b)=>b.t-a.t);
  for(const d of list){
    grid[Math.min(W-1,d.z/BU|0)*W+Math.min(W-1,d.x/BU|0)].push(d);
    // the outline has three and five soft lobes; their sines come from the angle's own sine and cosine by multiplication
    const t=clamp(d.t*254|0,0,254),R=d.r/PQ,iR=1/R,cx=d.x/PQ,cz=d.z/PQ,q=Math.ceil(R*1.42)+1,s1=Math.sin(d.k*6.283),c1=Math.cos(d.k*6.283),s2=Math.sin(d.k*23),c2=Math.cos(d.k*23),fx=Math.floor(cx),fz=Math.floor(cz),A=(.80+.30*d.k)*128;
    for(let j=-q;j<=q;j++){const pz=fz+j,dz=(pz+.5-cz)*iR,row=(pz&PN-1)*PN;for(let i=-q;i<=q;i++){
      const px=fx+i,dx=(px+.5-cx)*iR,rr=dx*dx+dz*dz;if(rr>2.6)continue;const k=row+(px&PN-1);
      if(rr<1.52){const r=Math.sqrt(rr)||1e-6,c=dx/r,s=dz/r,s3=s*(3-4*s*s),c3=c*(4*c*c-3),cc=2*c*c-1,ss=2*s*c,s5=s3*cc+c3*ss,c5=c3*cc-s3*ss,l=r/(1+.14*(s3*c1+c3*s1)+.09*(s5*c2+c5*s2));
        if(l<1){T[k]=t;const v=A*(1.10-.34*l*l)*(1+.16*(dz*.8-dx*.4)*l)*GR[(px*7+pz*131)&4095];S[k]=v<20?20:v>255?255:v}}
      const sx=dx-.34,sz=dz+.42;if(sx*sx+sz*sz<1.12&&t<H[k])H[k]=t
    }}
  }
  return {T,S,H,grid,W}
}
export function patterns(){return pat||=(()=>{const t8=a=>{const o=new Uint8Array(a.length);for(let i=0;i<o.length;i++)o[i]=clamp(a[i],0,1)*255;return o};return {bush:discs(105000,.38,1.75,5),crown:discs(15500,1.7,4.4,9),n1:t8(tnoise(PN,32,5,11)),n2:t8(tnoise(PN,128,3,23)),n3:t8(tnoise(PN,6,4,37))}})()}
/* all discs of a pattern inside a box: f(X,Z,disc) */
export function each(p,x0,z0,x1,z1,f){
  for(let b=Math.floor(z0/BU);b*BU<z1;b++)for(let a=Math.floor(x0/BU);a*BU<x1;a++){const ia=((a%p.W)+p.W)%p.W,ib=((b%p.W)+p.W)%p.W;for(const d of p.grid[ib*p.W+ia]){const X=(a-ia)*BU+d.x,Z=(b-ib)*BU+d.z;if(X>=x0&&X<x1&&Z>=z0&&Z<z1)f(X,Z,d)}}
}
/* ---- one picture ---- */
const PX=512,CN=128,ST=14;                             // control values: r g b, crown, bush, terrace, height, rock, orchard, water colour r g b, town, green
let c1,c2,c3,g1,g2,g3;
const ROADS={motorway:11,trunk:8,primary:6.6,secondary:6,tertiary:5.6,minor:4.0,service:2.9,busway:5,raceway:8},PATHS={track:2.5,path:1.5,pier:3,pedestrian:4};
export async function synth(env,z,x,y,zoneAt){
  const {F}=env,[gx,gz,size]=F.tile(z,x,y),d=z-13,dv=z-14;
  const [sat,V,Hs]=await Promise.all([env.photo(SAT,13,x>>d,y>>d),vectorTile(env,14,x>>dv,y>>dv),env.sampler(gx-size/32,gz-size/32,gx+size*33/32,gz+size*33/32,z>=15?14:11)]);
  let s13=sat,sz=13;if(!s13){sz=11;s13=await env.photo(SAT,11,x>>z-11,y>>z-11)}if(!s13)return null;
  const P=patterns(),q=size/PX,lon=F.lonOf(gx+size/2),lat=F.latOf(gz+size/2),land=landOf(zoneAt(lon,lat,Hs.at(gx+size/2,gz+size/2)),lon);
  if(!c1){c1=new OffscreenCanvas(CN,CN);c2=new OffscreenCanvas(CN,CN);c3=new OffscreenCanvas(PX,PX);[g1,g2,g3]=[c1,c2,c3].map(c=>c.getContext('2d',{willReadFrequently:true}))}
  const clear=(g,n)=>{g.globalCompositeOperation='source-over';g.fillStyle='#000';g.fillRect(0,0,n,n);g.globalCompositeOperation='lighter'},shape=(g,k,f)=>{g.beginPath();for(const r of f.rings){for(let i=0;i<r.length;i+=2){const a=(r[i]-gx)*k,b=(r[i+1]-gz)*k;i?g.lineTo(a,b):g.moveTo(a,b)}if(f.type===3)g.closePath()}},hits=f=>f.x1>gx-12&&f.x0<gx+size+12&&f.z1>gz-12&&f.z0<gz+size+12;
  clear(g1,CN);clear(g2,CN);clear(g3,PX);
  // painting in one go keeps the worker's shared canvases safe: nothing below waits until the pixels are read
  if(V){
    const kc=CN/size,kp=PX/size;
    for(const f of V.landcover){if(f.type!==3||!hits(f))continue;const c=f.p.class,s=f.p.subclass||'';
      const [g,col]=c==='wood'?[g1,'#f00']:s==='orchard'||s==='vineyard'||s==='plantation'?[g1,'#0f0']:s==='scrub'||s==='heath'||s==='fell'?[g1,'#00f']:c==='sand'?[g2,'#f00']:c==='rock'?[g2,'#0f0']:c==='farmland'?[g1,'#080']:c==='grass'?[g2,'#00f']:[null];
      if(g){g.fillStyle=col;shape(g,kc,f);g.fill('evenodd')}}
    for(const f of V.water)if(f.type===3&&hits(f)&&f.p.brunnel!=='tunnel'){g3.fillStyle='#00f';shape(g3,kp,f);g3.fill('evenodd')}
    g3.lineCap=g3.lineJoin='round';
    for(const f of V.transportation){if(!hits(f)||f.p.brunnel==='tunnel')continue;const c=f.p.class;if(f.type===3){if(c==='path'||c==='pier'||c==='pedestrian'){g3.fillStyle='#080';shape(g3,kp,f);g3.fill('evenodd')}continue}
      const w=ROADS[c]||0,p=PATHS[f.p.subclass]||PATHS[c]||0;if(!w&&!p)continue;g3.strokeStyle=w?'#0f0':'#060';g3.lineWidth=Math.max(1,(w||p)*kp);shape(g3,kp,f);g3.stroke()}
    for(const f of V.building)if(hits(f)){g3.fillStyle='#f00';shape(g3,kp,f);g3.fill('evenodd')}
  }
  const A=g1.getImageData(0,0,CN,CN).data,B=g2.getImageData(0,0,CN,CN).data,D=g3.getImageData(0,0,PX,PX).data;
  const town=(V?.landuse||[]).filter(f=>hits(f)&&/residential|commercial|retail|suburb|neighbourhood|industrial|school|hospital/.test(f.p.class));
  let U=null;if(town.length){clear(g1,CN);for(const f of town){g1.fillStyle='#f00';shape(g1,CN/size,f);g1.fill('evenodd')}U=g1.getImageData(0,0,CN,CN).data}
  // heights, slope
  const HN=33,HW=HN+2,hs=new Float32Array(HW*HW),hq=size/(HN-1);for(let j=0;j<HW;j++)for(let i=0;i<HW;i++)hs[j*HW+i]=Hs.at(gx+(i-1)*hq,gz+(j-1)*hq);
  const hat=(u,v)=>{const a=clamp(u+1,0,HN+.999),b=clamp(v+1,0,HN+.999),i=a|0,j=b|0,f=a-i,g=b-j,o=j*HW+i;return (hs[o]*(1-f)+hs[o+1]*f)*(1-g)+(hs[o+HW]*(1-f)+hs[o+HW+1]*f)*g};
  // satellite colours, smooth
  const sd=s13.data(),sw=s13.w,sk=2**(z-sz),su=(x-s13.x*sk)/sk,sv=(y-s13.y*sk)/sk,col=[0,0,0],satAt=(u,v)=>{const a=clamp((su+u/sk)*sw-.5,0,sw-1.001),b=clamp((sv+v/sk)*sw-.5,0,sw-1.001),i=a|0,j=b|0;let f=a-i,g=b-j;f=f*f*(3-2*f)*.5+f*.5;g=g*g*(3-2*g)*.5+g*.5;const o=(j*sw+i)*4;for(let k=0;k<3;k++)col[k]=((sd[o+k]*(1-f)+sd[o+4+k]*f)*(1-g)+(sd[o+sw*4+k]*(1-f)+sd[o+sw*4+4+k]*f)*g)/255;return col};
  const C=new Float32Array((CN+1)*(CN+1)*ST),o={},nm=(a,X,Z,s)=>a[(Math.floor(Z*s/PQ)&PN-1)*PN+(Math.floor(X*s/PQ)&PN-1)]/255,mild=land.sat>.6;
  for(let j=0,k=0;j<=CN;j++)for(let i=0;i<=CN;i++,k+=ST){
    const u=i/CN,v=j/CN,X=gx+u*size,Z=gz+v*size,a=(Math.min(CN-1,j)*CN+Math.min(CN-1,i))*4,[r,g,b]=satAt(u,v);
    const hx=u*(HN-1),hz=v*(HN-1),h=hat(hx,hz),slope=Math.hypot(hat(hx+.5,hz)-hat(hx-.5,hz),hat(hx,hz+.5)-hat(hx,hz-.5))/hq;
    o.r=r;o.g=g;o.b=b;o.l=r*.3+g*.55+b*.15;const l0=o.l,gr=(g*2-r-b)/(r+g+b+.02),blue=smooth(.88,1.02,b/(g+.01));relit(o);
    const dark=smooth(.44,.17,l0),green=smooth(-.03,.07,gr),veg=clamp(Math.max(green,blue*.8)*(.35+.65*dark)+(l0<.18?.35:0),0,1);
    const big=nm(P.n3,X,Z,1),mid=nm(P.n1,X,Z,.6);
    const wood=A[a]/255,orch=A[a+1]/255,scr=A[a+2]/255,sand=B[a]/255,rockC=B[a+1]/255,grs=B[a+2]/255,tw=U?U[a]/255:0;
    // how steep, how rocky
    let rock=Math.max(rockC*(.45+.55*smooth(.25,.7,slope)),smooth(.80,1.25,slope+(big-.5)*.7+(mid-.5)*.4))*(1-wood*.65)*(1-orch*.8)*(1-veg*.35);
    const clump=smooth(.33,.70,big*.55+mid*.45);
    let tree=land.tree*(.3+2.2*veg)*(.25+1.5*clump),bush=land.scrub*(.35+.85*veg)*(.18+1.25*clump);
    if(mild){tree=mix(land.tree*.4,.9,smooth(.35,.85,veg*(.6+.4*dark)))*(.4+.9*clump);bush*=.6+veg}
    tree=mix(tree,.80+.2*clump,wood);bush=mix(bush,.75,wood*.8);
    bush=mix(bush,Math.max(bush,.66*(.35+.9*clump)),scr);tree=mix(tree,tree*.7+.02,scr);
    const cult=Math.max(orch,land.terrace*(1-wood)*(1-scr*.8)*(1-rockC)*smooth(.10,.22,slope)*(1-smooth(.72,1.0,slope))*smooth(.44,.56,nm(P.n3,X+171,Z+90,.7)+veg*.12)*.9*(1-tw*.5));
    tree=mix(tree,land.terrace>.5?.46:.30,cult*(orch>.45||land.terrace>.5?1:.4));bush=mix(bush,.10,cult);
    const terr=cult*land.terrace*smooth(.08,.18,slope)*(1-smooth(.85,1.15,slope));rock*=1-terr;
    tree=mix(tree,.13+.10*clump,tw);bush=mix(bush,.22,tw);const lawn=grs*(1-scr)*(1-wood);tree*=1-lawn*.5;bush*=1-lawn*.6;
    const wall=smooth(.85,1.35,slope);tree*=1-.8*wall;bush*=1-.6*wall;tree*=1-.88*rock;bush=mix(bush,.30*(.3+veg)*(.3+1.3*clump),rock);tree*=1-sand;bush*=1-sand*.95;if(slope>1.5)tree*=.2;
    // colour of the ground itself
    const wet=clamp(veg*.8+lawn*.5+orch*.35,0,1),t1=smooth(.35,.7,nm(P.n1,X+77,Z-31,.45)),zone=[0,1,2].map(e=>mix(mix(land.dry[e],land.earth[e],t1*.8),land.grass[e],wet)),sk2=land.sat*(1-tw*.4),L=(zone[0]*.3+zone[1]*.55+zone[2]*.15),sl=clamp(o.l,.22,.66);
    for(let e=0;e<3;e++){
      const n=e===0?o.r:e===1?o.g:o.b,s=n*clamp(L/sl,.75,1.5);let w=mix(zone[e],mix(s,n,.35),sk2);
      w=mix(w,[.735,.70,.63][e]*(.86+.2*mid),tw*.55*(1-lawn));w=mix(w,[.80,.745,.62][e],sand*.8);C[k+e]=w}
    C[k+3]=clamp(tree,0,.98);C[k+4]=clamp(bush,0,.98);C[k+5]=terr;C[k+6]=h;C[k+7]=clamp(rock,0,1);C[k+8]=clamp(cult,0,1);C[k+9]=r;C[k+10]=g;C[k+11]=b;C[k+12]=tw;C[k+13]=1-smooth(.42,.72,slope)
  }
  const img=new ImageData(PX,PX),O=img.data,M=new Uint8Array(PX*PX),cs=CN/PX,w=CN+1,c=new Float32Array(ST),{bush:pb,crown:pc,n1,n2}=P,fine=smooth(3,.7,q);
  const lemon=[.345,.405,.215],wallS=[.60,.555,.47],roofs=land===LAND.alp?[[.36,.31,.28],[.44,.38,.34]]:[[.66,.44,.33],[.74,.68,.60],[.62,.52,.44],[.79,.75,.69]];
  for(let py=0,k=0;py<PX;py++){
    const v=(py+.5)*cs,j=v|0,gv=v-j,Z=gz+(py+.5)*q,iz=(Math.floor(Z/PQ)&PN-1)*PN;
    for(let px=0;px<PX;px++,k++){
      const u=(px+.5)*cs,i=u|0,f=u-i,X=gx+(px+.5)*q,a=(j*w+i)*ST,b=a+ST,e=a+w*ST,g=e+ST,w0=(1-f)*(1-gv),w1=f*(1-gv),w2=(1-f)*gv,w3=f*gv,t=k*4;
      const house=D[t]/255;
      for(let n=0;n<ST;n++)c[n]=C[a+n]*w0+C[b+n]*w1+C[e+n]*w2+C[g+n]*w3;const road=D[t+1]/255*c[13],water=D[t+2]/255*c[13];                 // no side road and no water down a cliff, though the lines of the map run across it
      let R,G,Bl;
      if(water>.98){R=c[9];G=c[10];Bl=c[11];M[k]=255}
      else{
        const I=iz+(Math.floor(X/PQ)&PN-1),na=n1[I]/255,nb=n2[I]/255,m=.80+.24*na+.18*nb;
        R=c[0]*m;G=c[1]*m;Bl=c[2]*m;
        const tr=c[5];if(tr>.04){const h=c[6]/2.3+(na-.5)*.22,ph=h-Math.floor(h),wl=ph<.24?smooth(0,.05,ph)*smooth(.24,.16,ph):0,ft=smooth(.84,.97,ph);const s=wl*tr*fine;R=mix(R,wallS[0]*(.7+.6*nb),s);G=mix(G,wallS[1]*(.7+.6*nb),s);Bl=mix(Bl,wallS[2]*(.7+.6*nb),s);const y=1-ft*tr*.42*fine;R*=y;G*=y;Bl*=y}
        const rk=c[7];if(rk>.02){const s=smooth(.30,.62,rk+(na-.5)*.5),y=.62+.40*na+.36*Math.abs(nb-.5)*2;R=mix(R,land.rock[0]*y,s);G=mix(G,land.rock[1]*y,s);Bl=mix(Bl,land.rock[2]*y,s)}
        const hard=Math.max(road,house);
        if(hard<.5){
          const db=c[4]*254,dc=c[3]*254;
          if(pc.H[I]<dc){R*=.70;G*=.72;Bl*=.77}else if(pb.H[I]<db){R*=.83;G*=.84;Bl*=.87}
          if(pb.T[I]<db){const y=pb.S[I]/128*(.72+.5*nb),s=.90;R=mix(R,mix(land.bush[0],c[0],.30)*y,s);G=mix(G,mix(land.bush[1],c[1],.30)*y,s);Bl=mix(Bl,mix(land.bush[2],c[2],.30)*y,s)}
          if(pc.T[I]<dc){const y=pc.S[I]/128*(.70+.55*nb),l=c[8];R=mix(land.crown[0],lemon[0],l)*y;G=mix(land.crown[1],lemon[1],l)*y;Bl=mix(land.crown[2],lemon[2],l)*y}
        }
        if(road>.02){const as=road>.72,y=.86+.2*nb,s=as?1:smooth(.05,.3,road)*.85;R=mix(R,(as?.44:.70)*y,s);G=mix(G,(as?.43:.645)*y,s);Bl=mix(Bl,(as?.42:.55)*y,s)}
        if(house>.02){const c4=roofs[(hash(X/13|0,Z/13|0,4)*roofs.length)|0],y=.85+.25*nb;R=mix(R,c4[0]*y,house);G=mix(G,c4[1]*y,house);Bl=mix(Bl,c4[2]*y,house)}
        if(water>.02){R=mix(R,c[9],water);G=mix(G,c[10],water);Bl=mix(Bl,c[11],water)}
        M[k]=Math.max(hard,water)*255
      }
      O[t]=clamp(R,0,1)*255;O[t+1]=clamp(G,0,1)*255;O[t+2]=clamp(Bl,0,1)*255;O[t+3]=255
    }
  }
  const bmp=await createImageBitmap(img);
  const field=new Float32Array(w*w*4);for(let i=0,k=0;k<C.length;i+=4,k+=ST){field[i]=C[k+3];field[i+1]=C[k+4];field[i+2]=C[k+8];field[i+3]=C[k+12]}
  const at=(X,Z,n)=>{const u=clamp((X-gx)/size,0,.9999)*CN,v=clamp((Z-gz)/size,0,.9999)*CN,i=u|0,j=v|0,f=u-i,g=v-j,a=(j*w+i)*4+n;return (field[a]*(1-f)+field[a+4]*f)*(1-g)+(field[a+w*4]*(1-f)+field[a+w*4+4]*f)*g};
  return {bmp,w:PX,z,x,y,data:()=>O,crown:(X,Z)=>at(X,Z,0),bush:(X,Z)=>at(X,Z,1),cult:(X,Z)=>at(X,Z,2),town:(X,Z)=>at(X,Z,3),hard:(X,Z)=>M[clamp((Z-gz)/size*PX|0,0,PX-1)*PX+clamp((X-gx)/size*PX|0,0,PX-1)]>90}
}
