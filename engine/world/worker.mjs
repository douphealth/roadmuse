// The quarry: fetches relief, pictures and map data, fits the road into the ground, and cuts tiles ready to draw.
import {Frame,STEP,CHUNK,clamp,mix,smooth,makeCurve,headings,hash,hills,warm,wallHigh} from './util.mjs';
import {SAT,byId,candidates,RELIEF,RELIEF2} from './sources.mjs';
import {plant,tufts,region as zoneAt} from './plant.mjs';
import {synth,patterns} from './synth.mjs';
import {townCell,waterMask,vectorTile} from './town.mjs';

let F,C,H,B,allow=[],G=32,bytes=0,quality='high';
let helper=false;const took={};                      // the helper is a second worker: plants, tufts and houses; it gets the finished road from the first

/* ---- fetching ---- */
export async function grab(url,ms=16000){
  for(let i=0;i<2;i++){
    const ctrl=new AbortController(),timer=setTimeout(()=>ctrl.abort(),ms);
    try{
      const r=await fetch(url,{credentials:'omit',signal:ctrl.signal});
      if(r.status===404||r.status===400||r.status===403||r.status===204)return null;
      if(!r.ok)throw Error(r.status);
      const b=await r.blob(),k=url.split('/')[2]+(url.includes('/imagery/')?' picture':'');bytes+=b.size;postMessage({t:'got',u:url,k,s:b.size});return b
    }catch(e){if(i)throw e;await new Promise(f=>setTimeout(f,400))}finally{clearTimeout(timer)}
  }
}
class Cache{                                  // newest kept, promises inside
  constructor(max){this.max=max;this.map=new Map()}
  get(k,make){
    let v=this.map.get(k);
    if(v){this.map.delete(k);this.map.set(k,v);return v}
    v=make();this.map.set(k,v);v.catch?.(()=>{if(this.map.get(k)===v)this.map.delete(k)});
    if(this.map.size>this.max)this.map.delete(this.map.keys().next().value);
    return v
  }
}
/* ---- relief ---- */
const relief=new Cache(44),got=new Map(),none=new Set();
let cv,cx;
function pixels(bmp,w,h){
  if(!cv||cv.width<w||cv.height<h){cv=new OffscreenCanvas(Math.max(w,512),Math.max(h,512));cx=cv.getContext('2d',{willReadFrequently:true})}
  cx.globalCompositeOperation='copy';cx.drawImage(bmp,0,0,w,h);cx.globalCompositeOperation='source-over';return cx.getImageData(0,0,w,h).data
}
function reliefTile(z,x,y){
  const id=z+'/'+x+'/'+y;
  return relief.get(id,async()=>{
    if(none.has(id))return null;
    let blob=await grab(RELIEF(z,x,y)).catch(()=>undefined);
    if(blob===undefined&&z<=14)blob=await grab(RELIEF2(z,x,y)).catch(()=>null);
    if(!blob){none.add(id);return null}
    const bmp=await createImageBitmap(blob,{colorSpaceConversion:'none',premultiplyAlpha:'none'}),n=512,d=pixels(bmp,n,n),h=new Float32Array(n*n);bmp.close();
    for(let i=0,k=0;i<h.length;i++,k+=4){const v=d[k]*256+d[k+1]+d[k+2]/256-32768;h[i]=v<-440||v>9000?0:v}
    got.set(id,h);if(got.size>relief.max*1.4)got.delete(got.keys().next().value);
    return h
  })
}
// finest relief there is at this place, not finer than z
async function reliefBest(z,x,y){for(;z>5;z--,x>>=1,y>>=1){const h=await reliefTile(z,x,y);if(h)return z}return 5}
/* A smooth height function over a box, all from one level so that nothing jumps inside a tile. */
const cw=[0,0,0,0];
// between a curve through the points and one that only comes near them: no facets, no ringing
function cub(t){const a=t*t,b=a*t;cw[0]=(-b+3*a-3*t+1)/12+.25*(-t+2*a-b);cw[1]=(3*b-6*a+4)/12+.25*(2-5*a+3*b);cw[2]=(-3*b+3*a+3*t+1)/12+.25*(t+4*a-3*b);cw[3]=b/12+.25*(-a+b);return cw}
let rtop=16;                                         // finest relief used: 16 on a computer, 15 (2 m) on a phone, which halves the data
async function sampler(x0,z0,x1,z1,rz){
  rz=Math.min(rz,rtop);
  const [a,b]=F.tileAt(rz,x0,z0),[c,d]=F.tileAt(rz,x1,z1),want=[];
  for(let i=a;i<=c;i++)for(let j=b;j<=d;j++)want.push(reliefBest(rz,i,j));
  const zz=Math.min(...await Promise.all(want));
  const [ta,tb]=F.tileAt(zz,x0,z0),[tc,td]=F.tileAt(zz,x1,z1),w=tc-ta+3,h=td-tb+3,T=new Array(w*h).fill(null),jobs=[];
  for(let i=ta-1;i<=tc+1;i++)for(let j=tb-1;j<=td+1;j++){
    const k=(j-tb+1)*w+i-ta+1,id=zz+'/'+i+'/'+j;
    if(i>=ta&&i<=tc&&j>=tb&&j<=td)jobs.push(reliefTile(zz,i,j).then(t=>{T[k]=t}));else if(got.has(id))T[k]=got.get(id)
  }
  await Promise.all(jobs);
  const n=2**zz*512,ox=(ta-1)*512,oy=(tb-1)*512,X0=512,X1=(w-1)*512-1,Y0=512,Y1=(h-1)*512-1;
  const px=(i,j)=>{let t=i>=0&&j>=0&&(i>>9)<w&&(j>>9)<h?T[(j>>9)*w+(i>>9)]:null;if(!t){i=clamp(i,X0,X1);j=clamp(j,Y0,Y1);t=T[(j>>9)*w+(i>>9)]}return t?t[(j&511)*512+(i&511)]:0};
  const soft=zz<=13,gy=[0,0,0,0],cell=F.S/n;
  const at=(X,Z)=>{
    const u=(X/F.S+F.x0)*n-.5-ox,v=(Z/F.S+F.y0)*n-.5-oy,i=Math.floor(u),j=Math.floor(v),f=u-i,g=v-j;
    if(!soft)return mix(mix(px(i,j),px(i+1,j),f),mix(px(i,j+1),px(i+1,j+1),f),g);
    cub(g);gy[0]=cw[0];gy[1]=cw[1];gy[2]=cw[2];gy[3]=cw[3];cub(f);let s=0;
    for(let b=0;b<4;b++)s+=gy[b]*(cw[0]*px(i-1,j+b-1)+cw[1]*px(i,j+b-1)+cw[2]*px(i+1,j+b-1)+cw[3]*px(i+2,j+b-1));
    // relief of 10-30 m cells knows no ledges and gullies: steep slopes get some, the same at every fineness
    const p=px(i,j),k=smooth(.28,.95,Math.hypot(px(i+1,j)-p,px(i,j+1)-p)/cell);
    if(k>.01){const a=1-Math.abs(hills(X,Z,58,1)*2-1),b=1-Math.abs(hills(X+Z*.3,Z-X*.3,23,2)*2-1);s+=k*((a*a-.33)*9+(b*b-.33)*3.6+(hills(X,Z,8,3)-.5)*1.7)}
    return s
  };
  return {at,z:zz,cell}
}
export const reliefFor=z=>z>=19?rtop:z>=15?14:z>=12?11:8;

/* ---- pictures ---- */
const pics=new Cache(90),region=new Map(),sent=new Set();
async function photo(src,z,x,y){                    // -> {bmp,w,data()} or null
  return pics.get(src.id+z+'/'+x+'/'+y,async()=>{
    const blob=await grab(src.url(z,x,y)).catch(()=>null);if(!blob||blob.size<700)return null;
    const bmp=await createImageBitmap(blob).catch(()=>null);if(!bmp)return null;
    let d=null;return {bmp,w:bmp.width,z,x,y,data(){return d||=pixels(bmp,bmp.width,bmp.height).slice(0)}}
  })
}
function blank(p){                                 // how much of a picture is empty (white, black)
  const d=p.data();let n=0,c=0;for(let i=0;i<d.length;i+=4*37){c++;const s=d[i]+d[i+1]+d[i+2];if(s>=762||s<=3)n++}return n/c
}
/* Which source serves this district (tile of level 13)? Asked once, with the picture that is drawn anyway. */
export function sourceFor(z,x,y){
  while(z>13){z--;x>>=1;y>>=1}
  const id=x+'/'+y;
  if(!region.has(id))region.set(id,(async()=>{
    const [X,Z,s]=F.tile(13,x,y),lon=F.lonOf(X+s/2),lat=F.latOf(Z+s/2);let best=null,most=.5;
    for(const src of candidates(lon,lat,allow)){
      const p=await photo(src,14,x*2,y*2+1),q=p?blank(p):1;
      if(q<most){best=src;most=q;if(q<.03)break}
      const p2=await photo(src,14,x*2+1,y*2),q2=p2?blank(p2):1;
      if(q2<most){best=src;most=q2;if(q2<.03)break}
    }
    if(best)postMessage({t:'source',id:best.id});
    return best||SAT
  })());
  return region.get(id)
}
const strip=new Set(['noaa']);                       // sources with holes: the next one fills
const drawn=new Cache(34),painted=(z,x,y)=>drawn.get(z+'/'+x+'/'+y,()=>synth(env,z,x,y,zoneAt));
async function pictureOf(z,x,y){
  let src=z<13?SAT:await sourceFor(z,x,y);
  for(let k=0;k<3;k++){
    if(src===SAT&&z>=14){const d=Math.max(0,z-(quality==='low'?16:17)),p=await painted(z-d,x>>d,y>>d).catch(e=>{postMessage({t:'log',text:'synth '+(e?.stack||e)});return null});if(p)return {src,p,key:'syn'+p.z+'/'+p.x+'/'+p.y,z:p.z,x:p.x,y:p.y,syn:true}}
    let a=z,b=x,c=y;if(src===SAT&&a>5){a--;b>>=1;c>>=1}while(a>src.max){a--;b>>=1;c>>=1}
    for(let up=0;up<3&&a>5;up++){
      const p=await photo(src,a,b,c);
      if(p&&!(strip.has(src.id)&&blank(p)>.02))return {src,p,key:src.id+a+'/'+b+'/'+c,z:a,x:b,y:c};
      if(strip.has(src.id))break;a--;b>>=1;c>>=1
    }
    src=src.id==='noaa'?byId('us'):SAT
  }
  return null
}
/* ---- the road in the ground ---- */
const cells=new Map(),CELL=32;let RH,DONE,OFFS,DL,DR,VL,VR,AS,RZ=16;
const roadJobs=new Map();
function indexRoad(){for(let i=0;i<C.N;i++){const k=Math.floor(C.X[i]/CELL)+','+Math.floor(C.Z[i]/CELL);(cells.get(k)||cells.set(k,[]).get(k)).push(i)}}
function near(x0,z0,x1,z1,pad){
  const out=[];for(let a=Math.floor((x0-pad)/CELL);a<=Math.floor((x1+pad)/CELL);a++)for(let b=Math.floor((z0-pad)/CELL);b<=Math.floor((z1+pad)/CELL);b++){const l=cells.get(a+','+b);if(l)out.push(l)}
  return out.flat()
}
/* how the road leans in a bend: the same rule as in road.mjs */
function tiltAt(i){let s=0,n=0;for(let d=-6;d<=6;d++){const j=i+d;if(j>=0&&j<C.N){s+=B[j];n++}}return clamp(s/n*2.1,-.055,.055)}
const spans=[];let IN;                                // IN: how many samples a tunnel sample lies inside its nearer mouth
function findSpans(){for(let i=0;i<C.N;i++){const f=C.flags[i]&3;if(!f)continue;let j=i;while(j<C.N-1&&C.flags[j+1]&3)j++;if(j-i>=1)spans.push([Math.max(0,i-1),Math.min(C.N-1,j+1)]);i=j}
  IN=new Uint16Array(C.N);for(let i=0,a=0;i<C.N;i++)IN[i]=a=C.flags[i]&1?a+1:0;for(let i=C.N-1,a=0;i>=0;i--){a=C.flags[i]&1?a+1:0;IN[i]=Math.min(IN[i],a)}}
async function rawHeights(a,b){                      // heights along the road straight from the relief
  a=Math.max(0,a);b=Math.min(C.N-1,b);
  const P=32,jobs=[];
  for(let s=Math.floor(a/P)*P;s<=b;s+=P){
    const e=Math.min(C.N-1,s+P-1);if(!Number.isNaN(RH[s])&&!Number.isNaN(RH[e]))continue;
    let x0=1e12,z0=1e12,x1=-1e12,z1=-1e12;for(let i=s;i<=e;i++){x0=Math.min(x0,C.X[i]);x1=Math.max(x1,C.X[i]);z0=Math.min(z0,C.Z[i]);z1=Math.max(z1,C.Z[i])}
    jobs.push(sampler(x0-3,z0-3,x1+3,z1+3,16).then(S=>{RZ=Math.min(RZ,S.z);
      for(let i=s;i<=e;i++){
        const nx=Math.cos(H[i]),nz=Math.sin(H[i]),v=[S.at(C.X[i],C.Z[i]),S.at(C.X[i]+nx*1.6,C.Z[i]+nz*1.6),S.at(C.X[i]-nx*1.6,C.Z[i]-nz*1.6)].sort((p,q)=>p-q);RH[i]=v[1]
      }}))
  }
  await Promise.all(jobs)
}
function bridgeOver(R,a){                            // tunnels and bridges: a straight ramp between their ends
  for(const [i,j] of spans){
    if(j<a.a||i>a.b)continue;const h0=R(i),h1=R(j);
    for(let k=Math.max(i,a.a);k<=Math.min(j,a.b);k++)a.v[k-a.a]=mix(h0,h1,(k-i)/(j-i))
  }
}
/* Where exactly is the road in the picture? OpenStreetMap is often 1-3 m beside it. Follows the strip that is grey, even and different from its sides. */
async function align(i0,i1){
  const mid=(i0+i1)>>1,[tx,ty]=F.tileAt(18,C.X[mid],C.Z[mid]),src=await sourceFor(18,tx,ty);
  if(src.max<18)return null;
  const z=18,[X0,Z0,ts]=F.tile(z,tx,ty),want=new Set();
  for(let i=i0;i<=i1;i+=2){const u=(C.X[i]-X0)/ts+tx,v=(C.Z[i]-Z0)/ts+ty,q=11/ts;for(const a of [u-q,u+q])for(const b of [v-q,v+q])want.add(Math.floor(a)+'/'+Math.floor(b))}
  const T=new Map();await Promise.all([...want].map(async k=>{const [a,b]=k.split('/').map(Number),p=await photo(src,z,a,b).catch(()=>null);if(p&&blank(p)<.3)T.set(k,p)}));
  if(!T.size)return null;
  const col=[0,0,0],get=(x,zz)=>{const u=(x-X0)/ts+tx,v=(zz-Z0)/ts+ty,a=Math.floor(u),b=Math.floor(v),p=T.get(a+'/'+b);if(!p)return false;const d=p.data(),k=(Math.min(p.w-1,Math.floor((v-b)*p.w))*p.w+Math.min(p.w-1,Math.floor((u-a)*p.w)))*4;col[0]=d[k];col[1]=d[k+1];col[2]=d[k+2];return true};
  const Q=.4,R=24,n=i1-i0+1,L=new Float32Array(n*(2*R+1)),S=new Float32Array(n*(2*R+1));
  for(let i=0;i<n;i++){const I=i0+i,h=H[I],nx=Math.cos(h),nz=Math.sin(h);
    for(let k=-R;k<=R;k++){let l=0,s=0,c=0;
      for(const a of [-.7,0,.7]){if(!get(C.X[I]+nx*k*Q+Math.sin(h)*a,C.Z[I]+nz*k*Q-Math.cos(h)*a))continue;const M=Math.max(...col),m=Math.min(...col);l+=(col[0]+col[1]+col[2])/765;s+=(M-m)/(M+12);c++}
      const w=i*(2*R+1)+k+R;L[w]=c?l/c:-1;S[w]=c?s/c:1
    }}
  const O=12,K=2*O+1,run=half=>{                     // cost of the middle line lying o steps beside the map's line
    const hw=Math.round(half/Q),cost=new Float32Array(n*K);
    for(let i=0;i<n;i++)for(let o=-O;o<=O;o++){
      let a=0,b=0,c=0,sa=0,sb=0,e=0,ed=0;const w=i*(2*R+1)+R+o;
      for(let k=-hw;k<=hw;k++){const l=L[w+k];if(l<0)continue;a+=l;b+=l*l;sa+=S[w+k];c++}
      for(let k=hw+2;k<=hw+5;k++)for(const s of [-1,1]){const q=w+s*k;if(q<i*(2*R+1)||q>=(i+1)*(2*R+1)||L[q]<0)continue;e+=L[q];sb+=S[q];ed++}
      if(c<3||!ed){cost[i*K+o+O]=.5;continue}
      a/=c;const sd=Math.sqrt(Math.max(0,b/c-a*a));e/=ed;
      cost[i*K+o+O]=sd*2.2+sa/c*1.6-Math.min(.35,Math.abs(a-e))*.9-Math.min(.3,Math.max(0,sb/ed-sa/c))*1.3+(a<.2?.12:0)+o*o*Q*Q*.006
    }
    // cheapest smooth way through
    const D=new Float32Array(n*K).fill(1e9),P=new Int8Array(n*K);
    for(let o=0;o<K;o++){const f=OFFS[i0];D[o]=Number.isNaN(f)?cost[o]:Math.abs((o-O)*Q-f)*4}
    for(let i=1;i<n;i++){const f=OFFS[i0+i];for(let o=0;o<K;o++){let m=1e9,p=0;for(let d=-2;d<=2;d++){const q=o+d;if(q<0||q>=K)continue;const v=D[(i-1)*K+q]+Math.abs(d)*.1+(Math.abs(d)>1?.12:0);if(v<m){m=v;p=q}}D[i*K+o]=m+(Number.isNaN(f)?cost[i*K+o]:Math.abs((o-O)*Q-f)*2);P[i*K+o]=p}}
    let o=0;for(let k=1;k<K;k++)if(D[(n-1)*K+k]<D[(n-1)*K+o])o=k;const total=D[(n-1)*K+o]/n,way=new Float32Array(n);for(let i=n-1;i>=0;i--){way[i]=(o-O)*Q;o=P[i*K+o]}
    return {total,way,half}
  };
  let best=null;const nat=C.width[mid]/2;for(const h of [nat*.8,nat,nat*1.18]){const r=run(h);r.total-=h*.004;if(!best||r.total<best.total)best=r}
  return {...best,get,col}
}
const waiting=new Map();
function roadChunk(c){
  if(roadJobs.has(c))return roadJobs.get(c);
  if(helper){const job=new Promise(ok=>waiting.set(c,ok));roadJobs.set(c,job);postMessage({t:'needroad',c});return job}
  const job=(async()=>{
    const i0=c*CHUNK,i1=Math.min(C.N-1,i0+CHUNK),pad=8,a=Math.max(0,i0-pad),b=Math.min(C.N-1,i1+pad);
    const look=await align(a,b).catch(()=>null);
    if(look){
      // smooth the found line, then move the road there
      const n=b-a+1,s=new Float32Array(n);
      for(let i=0;i<n;i++){let v=0,w=0;for(let d=-7;d<=7;d++){const j=i+d;if(j<0||j>=n)continue;const g=Math.exp(-d*d/18),f=OFFS[a+j];v+=g*(Number.isNaN(f)?look.way[j]:f);w+=g}s[i]=v/w}
      const h=H.slice(a,b+1),held=[!Number.isNaN(OFFS[i0]),!Number.isNaN(OFFS[i1])],w0=C.width[i0],w1=C.width[i1];
      for(let i=i0;i<=i1;i++){if(!Number.isNaN(OFFS[i]))continue;const o=s[i-a];OFFS[i]=o;C.X[i]+=Math.cos(h[i-a])*o;C.Z[i]+=Math.sin(h[i-a])*o;
        let w=mix(C.width[i],look.half*2,.7);if(held[0])w=mix(w0,w,smooth(0,22,i-i0));if(held[1])w=mix(w1,w,smooth(0,22,i1-i));C.width[i]=w}      // the width changes over 40 m, not at the joint
      headings(C.X,C.Z,C.N,H,B,Math.max(0,i0-3),Math.min(C.N,i1+4))
    }
    const wide=RZ<=12?110:RZ===13?60:24;
    await rawHeights(i0-wide,i1+wide);for(const [p,q] of spans)if(q>=i0-wide&&p<=i1+wide){await rawHeights(p-4,p);await rawHeights(q,q+4)}
    const sigma=(RZ>=15?6:RZ===14?10:RZ===13?24:52)/STEP,half=Math.ceil(sigma*2.4),A={a:Math.max(0,i0-half),b:Math.min(C.N-1,i1+half)};A.v=new Float32Array(A.b-A.a+1);
    for(let i=A.a;i<=A.b;i++)A.v[i-A.a]=Number.isNaN(RH[i])?0:RH[i];
    bridgeOver(i=>Number.isNaN(RH[i])?0:RH[i],A);
    for(let i=i0;i<=i1;i++){let v=0,w=0;const r=Math.min(half,i-A.a,A.b-i);for(let d=-r;d<=r;d++){const g=Math.exp(-d*d/(2*sigma*sigma));v+=g*A.v[i+d-A.a];w+=g}C.Y[i]=v/w;if(RZ<=13&&C.Y[i]<3)C.Y[i]=3-(3-C.Y[i])*.2}
    // the ground beside the road: how deep does it fall, how high does it rise, what colour has it?
    let x0=1e12,z0=1e12,x1=-1e12,z1=-1e12;for(let i=i0;i<=i1;i++){x0=Math.min(x0,C.X[i]);x1=Math.max(x1,C.X[i]);z0=Math.min(z0,C.Z[i]);z1=Math.max(z1,C.Z[i])}
    const S=await sampler(x0-28,z0-28,x1+28,z1+28,16);
    const far=look?null:await pictureOf(16,...F.tileAt(16,C.X[(i0+i1)>>1],C.Z[(i0+i1)>>1])).catch(()=>null);
    for(let i=i0;i<=i1;i++){
      const nx=Math.cos(H[i]),nz=Math.sin(H[i]),w=C.width[i]/2;let l=0,r=0;
      for(const d of [3,6]){l+=S.at(C.X[i]-nx*(w+d),C.Z[i]-nz*(w+d));r+=S.at(C.X[i]+nx*(w+d),C.Z[i]+nz*(w+d))}
      DL[i]=l/2-C.Y[i];DR[i]=r/2-C.Y[i];
      if(RZ<=13){const a=(S.at(C.X[i]-nx*(w+17),C.Z[i]-nz*(w+17))-C.Y[i])*.42,b=(S.at(C.X[i]+nx*(w+17),C.Z[i]+nz*(w+17))-C.Y[i])*.42;if(Math.abs(a)>Math.abs(DL[i]))DL[i]=a;if(Math.abs(b)>Math.abs(DR[i]))DR[i]=b}   // coarse relief smooths the drop beside the road away
      if(look){
        let k=0,R=0,rl=0;for(const t of [-w*.6,-w*.3,w*.3,w*.6])if(look.get(C.X[i]+nx*t,C.Z[i]+nz*t)){R+=(look.col[0]+look.col[1]+look.col[2])/3;k++}
        AS[i]=k?R/k:0;rl=AS[i];
        for(const [s,V] of [[-1,VL],[1,VR]]){let q=0,a1=0,a2=0,a3=0,p=0,b1=0,b2=0,b3=0;
          for(const d of [1.8,2.6,3.4,4.2,5.2]){const t=s*(w+d);if(!look.get(C.X[i]+nx*t,C.Z[i]+nz*t))continue;const [c1,c2,c3]=look.col,M=Math.max(c1,c2,c3),m=Math.min(c1,c2,c3),L=(c1+c2+c3)/3;b1+=c1;b2+=c2;b3+=c3;p++;
            if((M-m)/(M+9)<.10&&(Math.abs(L-rl)<26||L>185))continue;a1+=c1;a2+=c2;a3+=c3;q++}     // looks like asphalt or a car roof: leave out
          if(q){V[i*3]=a1/q;V[i*3+1]=a2/q;V[i*3+2]=a3/q}else if(p){const g=.86;V[i*3]=b1/p*g*1.04;V[i*3+1]=b2/p*g;V[i*3+2]=b3/p*g*.90}}
      }else if(far){
        const n=2**far.z,W=far.p.w,d=far.p.data(),k=(clamp(((C.Z[i]/F.S+F.y0)*n-far.y)*W|0,0,W-1)*W+clamp(((C.X[i]/F.S+F.x0)*n-far.x)*W|0,0,W-1))*4;
        const q=mix(.8,.35,smooth(50,110,(d[k]+d[k+1]+d[k+2])/3));for(const V of [VL,VR]){V[i*3]=mix(d[k],124,q);V[i*3+1]=mix(d[k+1],116,q);V[i*3+2]=mix(Math.min(d[k+2],d[k+1]*.86),90,q)}
      }
    }
    // a mason builds an even wall: the banks are smoothed over ten metres along the road
    for(const D of [DL,DR]){const o=D.slice(i0,i1+1),n=i1-i0+1;for(let i=0;i<n;i++){let v=0,w=0;for(let d=-7;d<=7;d++){const j=i+d;if(j<0||j>=n)continue;const g=Math.exp(-d*d/20);v+=g*o[j];w+=g}D[i0+i]=v/w}}
    for(const V of [VL,VR]){const o=V.slice(i0*3,(i1+1)*3),n=i1-i0+1;for(let i=0;i<n;i++)for(let k=0;k<3;k++){let v=0,w=0;for(let d=-6;d<=6;d++){const j=i+d;if(j>=0&&j<n&&o[j*3+1]>0){v+=o[j*3+k];w++}}V[(i0+i)*3+k]=w?v/w:0}}
    const t={};for(const V of [VL,VR])for(let i=i0;i<=i1;i++){t.r=V[i*3]/255;t.g=V[i*3+1]/255;t.b=V[i*3+2]/255;warm(t);V[i*3]=t.r*255;V[i*3+1]=t.g*255;V[i*3+2]=t.b*255}
    DONE.add(c);postRoad(c)
  })();
  roadJobs.set(c,job);job.catch(e=>{roadJobs.delete(c);postMessage({t:'log',text:'road '+c+' '+(e?.stack||e)})});return job
}
function postRoad(c){
  const i0=c*CHUNK,i1=Math.min(C.N-1,i0+CHUNK),cut=v=>v.slice(i0,i1+1),cut3=v=>v.slice(i0*3,(i1+1)*3);
  postMessage({t:'road',c,i0,X:cut(C.X),Z:cut(C.Z),Y:cut(C.Y),W:cut(C.width),L:cut(DL),R:cut(DR),A:cut(AS),VL:cut3(VL),VR:cut3(VR),level:RZ})
}
/* Cut and fill: under the road the ground lies just below it (with its lean and its crown), beside it banks as steep as real ones.
   o receives the distance from the asphalt and the colour of the verge there. */
export function fitter(x0,z0,x1,z1,q,o){
  const list=near(x0,z0,x1,z1,30).filter(i=>DONE.has(Math.floor(i/CHUNK))||(i%CHUNK===0&&DONE.has(i/CHUNK-1)));if(!list.length)return null;
  const T=new Map(),tl=i=>{let v=T.get(i);if(v===undefined)T.set(i,v=tiltAt(i));return v};
  return (x,z,h)=>{
    if(o)o.d=99;
    let best=1e9,I=-1;for(const i of list){const d=(C.X[i]-x)**2+(C.Z[i]-z)**2;if(d<best){best=d;I=i}}
    if(best>1300)return h;
    const f=C.flags[I];
    const nx=Math.cos(H[I]),nz=Math.sin(H[I]),dx=x-C.X[I],dz=z-C.Z[I],t=dx*nx+dz*nz,s=dx*Math.sin(H[I])-dz*Math.cos(H[I]);
    if(Math.abs(s)>STEP*2.5&&(I===0||I===C.N-1))return h;
    const j=clamp(I+(s>0?1:-1),0,C.N-1),g=clamp(Math.abs(s)/STEP,0,1),hw=C.width[I]/2,side=clamp(t,-hw-1.4,hw+1.4),
      y=mix(C.Y[I],C.Y[j],g)-side*mix(tl(I),tl(j),g)-Math.abs(side)*.012,e=Math.abs(t)-hw,d=e-.9-(q>1.2?q*.75:0);
    // a tunnel lies in the hill, also where the coarse relief does not know it: the cover begins narrow behind the mouth and widens
    if(f&1){const a=IN[I]*STEP-4;return a<0?h:Math.max(h,y+6.7-15*smooth(1.4,5+Math.min(24,a*1.1),e))}
    if(o&&!(f&2)){o.d=e;o.i=I;o.V=t<0?VL:VR}
    if(f&2)return Math.min(h,y-2.5-Math.max(0,3-d));
    const low=.09+(q>1.2?q*.05:0);
    if(d<=0)return y-low;
    // where a supporting wall stands (road.mjs) the bank starts behind it, near its top
    const D=(t<0?DL:DR)[I],wall=D>2.6?wallHigh(D,I,t<0?-1:1)*.8:0,b0=1.0+q*.75,
      up=wall?(d<b0?y-low:y+wall+(d-b0)*2.1):y-low+Math.max(0,d-.3)*2.1,dn=y-low-Math.max(0,d-.2)*1.25;
    return h>up?up:h<dn?dn:mix(y-low,h,smooth(0,2.5,d))
  }
}
/* ---- one tile of ground ---- */
async function buildTile(id){
  const [z,x,y]=id.split('/').map(Number),[gx,gz,size]=F.tile(z,x,y),q=size/G;
  const roads=async()=>{if(z<17)return;const need=new Set(near(gx,gz,gx+size,gz+size,26).map(i=>Math.min(Math.floor(i/CHUNK),Math.floor((C.N-1)/CHUNK))));await Promise.all([...need].map(roadChunk))};
  const [S,pic]=await Promise.all([sampler(gx,gz,gx+size,gz+size,reliefFor(z)),pictureOf(z,x,y),roads()]);
  const o={d:99},fit=z>=13?fitter(gx-q,gz-q,gx+size+q,gz+size+q,q,o):null,M=G+3,h=new Float32Array(M*M),V=(G+1)*(G+1),K=4*(G+1),P=new Float32Array((V+K)*3),N=new Int8Array((V+K)*4),E=new Float32Array(V+K),R=new Uint8Array((V+K)*4);
  let lo=1e9,hi=-1e9;
  for(let j=0;j<M;j++)for(let i=0;i<M;i++){const X=gx+(i-1)*q,Z=gz+(j-1)*q;let v=S.at(X,Z);if(fit)v=fit(X,Z,v);h[j*M+i]=v;if(v<lo)lo=v;if(v>hi)hi=v;
    if(o.d<7&&i&&j&&i<M-1&&j<M-1){const k=((j-1)*(G+1)+i-1)*4,I=o.i*3;R[k]=o.V[I];R[k+1]=o.V[I+1];R[k+2]=o.V[I+2];R[k+3]=o.V[I+1]>0?255*(1-clamp((o.d+.5)/6,0,1)):0}}
  // bare steep ground is never smooth: knobs and ledges of half a metre, away from the road
  if(z>=17&&S.z>=14){const c=h.slice();for(let j=1;j<M-1;j++)for(let i=1;i<M-1;i++){const s=Math.hypot(c[j*M+i+1]-c[j*M+i-1],c[(j+1)*M+i]-c[(j-1)*M+i])/(2*q),k=smooth(.75,1.6,s);if(k<.02)continue;const X=gx+(i-1)*q,Z=gz+(j-1)*q,e=fit?(fit(X,Z,c[j*M+i]),o.d):99,g=smooth(1.2,3.5,e);h[j*M+i]+=k*g*((hills(X,Z,5.5,5)-.5)*1.3+(hills(X,Z,2.1,6)-.5)*.6)}}
  // the colour of the verge must not fade to black at its outer edge
  if(z>=17)for(let pass=0;pass<2;pass++){const c=R.slice(0,V*4);for(let j=0;j<=G;j++)for(let i=0;i<=G;i++){const k=(j*(G+1)+i)*4;if(c[k+1])continue;for(const [a,b] of [[1,0],[-1,0],[0,1],[0,-1],[1,1],[-1,-1],[1,-1],[-1,1]]){const u=i+a,w=j+b;if(u<0||w<0||u>G||w>G)continue;const p=(w*(G+1)+u)*4;if(c[p+1]){R[k]=c[p];R[k+1]=c[p+1];R[k+2]=c[p+2];break}}}}
  const mask=await waterMask(F,z,x,y,h,M,G,pic,env).catch(()=>null);
  if(mask?.sea){                                       // the sea is flat and at nought; what stands higher than that is land, whatever the map's coast line says
    const mk=(u,v)=>{const a=clamp(u*64-.5,0,62.999),b=clamp(v*64-.5,0,62.999),i=a|0,j=b|0,f=a-i,g=b-j,o=j*64+i;return ((mask[o]*(1-f)+mask[o+1]*f)*(1-g)+(mask[o+64]*(1-f)+mask[o+65]*f)*g)/255};
    for(let j=0;j<M;j++)for(let i=0;i<M;i++){const m=mk((i-1)/G,(j-1)/G),k=j*M+i;if(m<.3||h[k]>16)continue;if(i&&j&&i<M-1&&j<M-1&&R[((j-1)*(G+1)+i-1)*4+3])continue;h[k]=mix(h[k],-.1,smooth(.3,.65,m))}
    lo=Math.min(lo,-.2);for(let j=0;j<64;j++)for(let i=0;i<64;i++){const a=(i+.5)/64*G+1,b=(j+.5)/64*G+1,p=a|0,q=b|0,f=a-p,g=b-q,H=(h[q*M+p]*(1-f)+h[q*M+p+1]*f)*(1-g)+(h[(q+1)*M+p]*(1-f)+h[(q+1)*M+p+1]*f)*g;if(H>1.2)mask[j*64+i]*=clamp(1-(H-1.2)/1.4,0,1)}
  }
  const at=(i,j)=>h[(j+1)*M+i+1];
  for(let j=0,k=0;j<=G;j++)for(let i=0;i<=G;i++,k++){
    P[k*3]=i*q;P[k*3+1]=at(i,j);P[k*3+2]=j*q;
    const nx=at(i-1,j)-at(i+1,j),nz=at(i,j-1)-at(i,j+1),l=Math.hypot(nx,2*q,nz);N[k*4]=nx/l*127;N[k*4+1]=2*q/l*127;N[k*4+2]=nz/l*127;
    const a=i&1,b=j&1;E[k]=a||b?(at(i-a,j-b)+at(i+a,j+b))/2:at(i,j)
  }
  const skirt=size*.02+Math.min(size*.12,(hi-lo)*.1)+.4;
  for(let e=0,k=V;e<4;e++)for(let i=0;i<=G;i++,k++){const s=e===0?i:e===1?G*(G+1)+i:e===2?i*(G+1):i*(G+1)+G;P[k*3]=P[s*3];P[k*3+1]=P[s*3+1]-skirt;P[k*3+2]=P[s*3+2];N.copyWithin(k*4,s*4,s*4+4);R.copyWithin(k*4,s*4,s*4+4);E[k]=E[s]-skirt}
  const out={t:'tile',id,P,N,E,R,lo:lo-skirt,hi,rz:S.z,mask},move=[P.buffer,N.buffer,E.buffer,R.buffer];if(mask)move.push(mask.buffer);
  if(pic){
    const d=2**(z-pic.z);out.key=pic.key+(z>=17&&pic.z>=17?'r':'');out.uv=[(x-pic.x*d)/d,(y-pic.y*d)/d,1/d];out.src=pic.src.id;out.syn=!!pic.syn;out.pz=pic.z;out.res=F.S/2**pic.z/pic.p.w;
    if(!sent.has(out.key)){sent.add(out.key);const b=await dress(pic,out.key.endsWith('r'));out.bmp=b;move.push(b)}
  }
  postMessage(out,move)
}
/* The picture as it is laid on the ground; near the road the picture's own road is painted over with the colour of the verge,
   so that no second road shows beside ours. */
async function dress(pic,road){
  const w=pic.p.w,[gx,gz,size]=F.tile(pic.z,pic.x,pic.y);
  if(!road)return createImageBitmap(pic.p.bmp);
  const list=near(gx,gz,gx+size,gz+size,8).filter(i=>VR[i*3+1]>0&&VL[i*3+1]>0&&!(C.flags[i]&3)).sort((a,b)=>a-b);
  if(!list.length)return createImageBitmap(pic.p.bmp);
  const c=new OffscreenCanvas(w,w),g=c.getContext('2d'),k=w/size;g.drawImage(pic.p.bmp,0,0);g.lineCap='round';
  for(const [out,wide,alpha] of [[1.3,2.6,.35],[.85,1.9,.55],[.3,1.4,.85]])for(const i of list){
    const j=Math.min(C.N-1,i+1);
    for(const [s,V] of [[-1,VL],[1,VR]]){
      const n=.84+hash(i,7,s)*.24,a=s*(C.width[i]/2+out+(hash(i>>1,3,s)-.5)*.5),b=s*(C.width[j]/2+out+(hash(j>>1,3,s)-.5)*.5);g.globalAlpha=alpha;g.strokeStyle=`rgb(${V[i*3]*n|0},${V[i*3+1]*n|0},${V[i*3+2]*n|0})`;g.lineWidth=wide*k;
      g.beginPath();g.moveTo((C.X[i]+Math.cos(H[i])*a-gx)*k,(C.Z[i]+Math.sin(H[i])*a-gz)*k);g.lineTo((C.X[j]+Math.cos(H[j])*b-gx)*k,(C.Z[j]+Math.sin(H[j])*b-gz)*k);g.stroke()
    }
  }
  return c.transferToImageBitmap()
}
/* ---- plants, houses ---- */
const env={get F(){return F},get C(){return C},get H(){return H},sampler,fitter,sourceFor,photo,pictureOf,near,grab,roadChunk,chunkOf:i=>Math.floor(i/CHUNK),get quality(){return quality}};
const jobs={
  /* the very first message: only the place is known yet */
  async early(m){
    const [x,y]=F.tileAt(14,0,0);vectorTile(env,14,x,y);sourceFor(14,x,y);for(const [z,a,b] of [[14,x,y],[11,x>>3,y>>3],[8,x>>6,y>>6]])reliefTile(z,a,b).catch(()=>0);reliefTile(rtop,...F.tileAt(rtop,0,0)).catch(()=>0);photo(SAT,13,x>>1,y>>1);photo(SAT,11,x>>3,y>>3);
    if(!candidates(m.lon,m.lat,allow).length)patterns()
  },
  /* before anything is drawn: fetch what the first picture needs, all at once */
  async warm(m){
    for(const [d,z] of [[0,16],[0,17],[0,18],[60,18],[200,17],[700,15]]){const i=clamp(Math.round((m.at+d)/STEP),0,C.N-1),[x,y]=F.tileAt(z,C.X[i],C.Z[i]);pictureOf(z,x,y).catch(()=>0);const r=reliefFor(z),k=Math.max(0,z-r);reliefTile(r,x>>k,y>>k).catch(()=>0)}
    const [x,y]=F.tileAt(12,C.X[0],C.Z[0]);for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++){pictureOf(12,x+i,y+j).catch(()=>0)}reliefTile(11,x>>1,y>>1);reliefTile(8,x>>4,y>>4)
  },
  async tile(m){await buildTile(m.id)},
  async road(m){if(DONE.has(m.c))postRoad(m.c);else await roadChunk(m.c)},
  async plant(m){const r=await plant(env,m.id,m.far);postMessage({t:'plant',id:m.id,...r},Object.values(r.kinds).map(a=>a.buffer))},
  async tufts(m){const r=await tufts(env,m.id);postMessage({t:'tufts',id:m.id,...r},Object.values(r.kinds).map(a=>a.buffer))},
  async town(m){const r=await townCell(env,m.id);postMessage({t:'town',id:m.id,...r.out},r.move)}
};
self.onmessage=async({data:m})=>{
  if(m.t==='early'){F=new Frame(m.lon,m.lat);rtop=m.quality==='high'?16:15;allow=m.allow||[];jobs.early(m).catch(()=>0);return}
  if(m.t==='known'){                                   // a finished piece of road from the first worker
    const i0=m.i0,n=m.X.length;for(const [a,b] of [[C.X,m.X],[C.Z,m.Z],[C.Y,m.Y],[C.width,m.W],[DL,m.L],[DR,m.R],[AS,m.A]])a.set(b,i0);VL.set(m.VL,i0*3);VR.set(m.VR,i0*3);RZ=Math.min(RZ,m.level);headings(C.X,C.Z,C.N,H,B,Math.max(0,i0-3),Math.min(C.N,i0+n+3));DONE.add(m.c);const w=waiting.get(m.c);if(w)w();else roadJobs.set(m.c,Promise.resolve());waiting.delete(m.c);return}
  if(m.t==='start'){
    helper=!!m.helper;relief.max=helper?22:m.quality==='low'?26:44;pics.max=helper?36:m.quality==='low'?40:m.quality==='mid'?60:90;F||=new Frame(m.lon,m.lat);G=m.G;allow=m.allow||[];quality=m.quality;
    C=makeCurve(m.coords,m.ms,m.length,F,m.facts,m.mode);C.Y=new Float32Array(C.N);H=new Float32Array(C.N);B=new Float32Array(C.N);headings(C.X,C.Z,C.N,H,B);
    RH=new Float32Array(C.N).fill(NaN);OFFS=new Float32Array(C.N).fill(NaN);DL=new Float32Array(C.N);DR=new Float32Array(C.N);VL=new Float32Array(C.N*3);VR=new Float32Array(C.N*3);AS=new Float32Array(C.N);DONE=new Set();
    indexRoad();findSpans();
    const [tx,ty]=F.tileAt(rtop,C.X[0],C.Z[0]);RZ=await reliefBest(rtop,tx,ty);
    postMessage({t:'started',level:RZ});return
  }
  if(m.t==='drop'){sent.delete(m.key);return}
  if(m.t==='pic'&&m.key.startsWith('syn')){const v=m.key.replace('r','').slice(3).split('/').map(Number),p=await painted(...v).catch(()=>null);if(p){sent.add(m.key);const b=await dress({src:SAT,p,z:v[0],x:v[1],y:v[2]},m.key.endsWith('r'));postMessage({t:'pic',key:m.key,bmp:b},[b])}return}
  if(m.t==='pic'){const k=m.key,p=k.match(/^([a-z]+)(\d+)\/(\d+)\/(\d+)(r?)$/),src=byId(p[1]);const q=await photo(src,+p[2],+p[3],+p[4]).catch(()=>null);if(q){sent.add(k);const b=await dress({src,p:q,z:+p[2],x:+p[3],y:+p[4]},!!p[5]);postMessage({t:'pic',key:k,bmp:b},[b])}return}
  if(m.t==='height'){const S=await sampler(m.x,m.z,m.x,m.z,14).catch(()=>null);postMessage({t:'height',n:m.n,y:S?S.at(m.x,m.z):0});return}
  const f=jobs[m.t];if(!f)return;
  const t0=performance.now();
  try{await f(m);const k=took[m.t]||=[0,0];k[0]++;k[1]+=performance.now()-t0;if(k[0]%10===1)postMessage({t:'took',took})}catch(e){postMessage({t:'fail',job:m.t,id:m.id??m.c,text:String(e?.stack||e).slice(0,300)})}
};
