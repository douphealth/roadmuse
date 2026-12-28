// Map data (OpenFreeMap vector tiles, OpenStreetMap): houses, water, kind of ground. Runs in the worker.
import {clamp,mix,hash} from './util.mjs';
import earcut from './earcut.mjs';
import {LANDMARKS,cityAt,model} from './landmarks.mjs';
const td=new TextDecoder(),zig=n=>(n>>>1)^-(n&1);
class Reader{
  constructor(a){this.a=a;this.i=0;this.end=a.length}
  read(){let n=0,f=1;for(let i=0;i<10&&this.i<this.end;i++){const b=this.a[this.i++];n+=(b&127)*f;if(b<128)return n;f*=128}throw Error('Truncated tile')}
  block(){const n=this.read(),p=this.i;this.i+=n;if(this.i>this.end)throw Error('Bad block');return this.a.subarray(p,p+n)}
  fields(fn){while(this.i<this.end){const k=this.read(),id=k>>3,w=k&7;
    if(w===2)fn(id,this.block());else if(w===0)fn(id,this.read());
    else if(w===1||w===5){const v=new DataView(this.a.buffer,this.a.byteOffset+this.i,w===1?8:4);fn(id,w===1?v.getFloat64(0,true):v.getFloat32(0,true));this.i+=v.byteLength}
    else throw Error('Unsupported tile')}}
}
const unpack=b=>{let o;new Reader(b).fields((id,v)=>{o=id===1?td.decode(v):id===6?zig(v):v});return o};
const WANT=new Set(['building','water','landcover','landuse','transportation','waterway']);
/* rings and lines in local metres */
export function decode(bytes,F,z,tx,ty){
  const out={building:[],water:[],landcover:[],landuse:[],transportation:[],waterway:[]},[gx,gz,size]=F.tile(z,tx,ty);
  new Reader(bytes).fields((tag,layer)=>{
    if(tag!==3)return;const keys=[],vals=[],recs=[];let name,ext=4096;
    new Reader(layer).fields((k,v)=>{if(k===1)name=td.decode(v);else if(k===2)recs.push(v);else if(k===3)keys.push(td.decode(v));else if(k===4)vals.push(v);else if(k===5)ext=v});
    if(!WANT.has(name)||!ext)return;const vs=vals.map(unpack),list=out[name],k=size/ext;
    for(const rec of recs){
      const p=Object.create(null);let geom,type;
      new Reader(rec).fields((id,b)=>{if(id===2){const r=new Reader(b);while(r.i<r.end)p[keys[r.read()]]=vs[r.read()]}else if(id===3)type=b;else if(id===4)geom=b});
      if(!geom||type<2)continue;
      const r=new Reader(geom),rings=[];let x=0,y=0,cur=null;
      while(r.i<r.end){const t=r.read(),cmd=t&7,n=t>>>3;if(cmd===7)continue;if(cmd!==1&&cmd!==2||n>200000)throw Error('Bad vector tile');
        for(let i=0;i<n;i++){if(cmd===1)rings.push(cur=[]);x+=zig(r.read());y+=zig(r.read());cur.push(gx+x*k,gz+y*k)}}
      const add=rings=>{let x0=1e12,z0=1e12,x1=-1e12,z1=-1e12;for(const q of rings)for(let i=0;i<q.length;i+=2){if(q[i]<x0)x0=q[i];if(q[i]>x1)x1=q[i];if(q[i+1]<z0)z0=q[i+1];if(q[i+1]>z1)z1=q[i+1]}list.push({p,rings,type,x0,z0,x1,z1})};
      // the tiles put all houses of one height into a single shape: take it apart, outer rings turn one way and courtyards the other
      if(name==='building'&&rings.length>1){let sign=0,one=null;for(const q of rings){let a=0;for(let i=0,j=q.length-2;i<q.length;j=i,i+=2)a+=q[j]*q[i+1]-q[i]*q[j+1];if(!sign)sign=Math.sign(a)||1;if(a*sign>=0){if(one)add(one);one=[q]}else one.push(q)}if(one)add(one)}
      else add(rings)
    }
  });
  return out
}
const tiles=new Map();
export function vectorTile(env,z,x,y){
  const id=z+'/'+x+'/'+y;let t=tiles.get(id);
  if(t){tiles.delete(id);tiles.set(id,t);return t}
  t=(async()=>{const b=await env.grab(`https://tiles.openfreemap.org/planet/latest/${z}/${x}/${y}.pbf`,12000).catch(()=>null);if(!b)return null;try{return decode(new Uint8Array(await b.arrayBuffer()),env.F,z,x,y)}catch{return null}})();
  tiles.set(id,t);t.then(v=>{if(!v)setTimeout(()=>tiles.delete(id),30000)});if(tiles.size>14)tiles.delete(tiles.keys().next().value);return t
}
const inRing=(q,x,z)=>{let c=false;for(let i=0,j=q.length-2;i<q.length;j=i,i+=2)if((q[i+1]>z)!==(q[j+1]>z)&&x<(q[j]-q[i])*(z-q[i+1])/(q[j+1]-q[i+1])+q[i])c=!c;return c};
const inside=(f,x,z)=>{if(x<f.x0||x>f.x1||z<f.z0||z>f.z1)return false;let c=false;for(const q of f.rings)if(inRing(q,x,z))c=!c;return c};
/* kind of ground at a place: water, wood, grass, farm, rock, sand, ice, town, or '' */
export async function landAt(env,x,z){
  const [tx,ty]=env.F.tileAt(14,x,z),t=await vectorTile(env,14,tx,ty);if(!t)return ()=>'';
  // a coarse index, or every tree would ask every polygon
  const cell=40,R=320,W=Math.ceil(2*R/cell),pickOf=list=>{const g=Array.from({length:W*W},()=>[]);for(const f of list){const a=clamp(Math.floor((f.x0-x+R)/cell),0,W-1),b=clamp(Math.floor((f.x1-x+R)/cell),0,W-1),c=clamp(Math.floor((f.z0-z+R)/cell),0,W-1),d=clamp(Math.floor((f.z1-z+R)/cell),0,W-1);if(f.x1<x-R||f.x0>x+R||f.z1<z-R||f.z0>z+R)continue;for(let j=c;j<=d;j++)for(let i=a;i<=b;i++)g[j*W+i].push(f)}return g};
  const wa=pickOf(t.water),bu=pickOf(t.building),lc=pickOf(t.landcover),lu=pickOf(t.landuse);
  const K={wood:'wood',grass:'grass',farmland:'farm',rock:'rock',sand:'sand',ice:'ice',wetland:'grass'};
  return (a,b)=>{const i=clamp(Math.floor((a-x+R)/cell),0,W-1),j=clamp(Math.floor((b-z+R)/cell),0,W-1),k=j*W+i;
    for(const f of wa[k])if(inside(f,a,b))return 'water';for(const f of bu[k])if(inside(f,a,b))return 'built';
    for(const f of lc[k])if(inside(f,a,b))return K[f.p.class]||'';for(const f of lu[k])if(inside(f,a,b))return ['residential','commercial','industrial','retail','suburb','neighbourhood'].includes(f.p.class)?'town':'';return ''}
}
/* How much of each spot of a tile is water: 64 x 64 soft values, null where there is none. */
const MW=64;let wc,wx;
export async function waterMask(F,z,x,y,h,M,G,pic,env){
  const [gx,gz,size]=F.tile(z,x,y),out=new Uint8Array(MW*MW);let any=false;
  if(z>=14&&env){
    const d=z-14,t=await vectorTile(env,14,x>>d,y>>d);
    if(t){
      const list=t.water.filter(f=>f.type===3&&f.x1>gx-20&&f.x0<gx+size+20&&f.z1>gz-20&&f.z0<gz+size+20&&f.p.brunnel!=='tunnel');if(!list.length)return null;
      const P=8,N=MW+2*P;if(!wc){wc=new OffscreenCanvas(N,N);wx=wc.getContext('2d',{willReadFrequently:true})}
      wx.clearRect(0,0,N,N);wx.fillStyle='#fff';const k=MW/size;
      for(const f of list){wx.beginPath();for(const q of f.rings){for(let i=0;i<q.length;i+=2){const a=(q[i]-gx)*k+P,b=(q[i+1]-gz)*k+P;i?wx.lineTo(a,b):wx.moveTo(a,b)}wx.closePath()}wx.fill('evenodd')}
      const s=wx.getImageData(0,0,N,N).data,A=new Float32Array(N*N);for(let i=0;i<A.length;i++){A[i]=s[i*4+3]/255;if(A[i])any=true}
      if(!any)return null;
      const r=clamp(Math.round(3.2*k),1,5),T=new Float32Array(N*N);           // soft shore about 3 m wide
      for(let p=0;p<2;p++){for(let j=0;j<N;j++)for(let i=0;i<N;i++){let v=0,c=0;for(let e=-r;e<=r;e++){const q=i+e;if(q>=0&&q<N){v+=A[j*N+q];c++}}T[j*N+i]=v/c}
        for(let j=0;j<N;j++)for(let i=0;i<N;i++){let v=0,c=0;for(let e=-r;e<=r;e++){const q=j+e;if(q>=0&&q<N){v+=T[q*N+i];c++}}A[j*N+i]=v/c}}
      for(let j=0;j<MW;j++)for(let i=0;i<MW;i++)out[j*MW+i]=A[(j+P)*N+i+P]*255;out.sea=list.some(f=>f.p.class==='ocean');return out
    }
  }
  // far away: the sea is what lies at height nought and is dark blue
  let low=false;for(let i=0;i<h.length;i++)if(Math.abs(h[i])<.8){low=true;break}
  if(!low)return null;
  const d=pic?.p.data(),w=pic?.p.w,D=pic?2**(z-pic.z):1,u0=pic?(x-pic.x*D)/D:0,v0=pic?(y-pic.y*D)/D:0;
  for(let j=0;j<MW;j++)for(let i=0;i<MW;i++){
    const a=(i+.5)/MW*G+1,b=(j+.5)/MW*G+1,H=h[Math.round(b)*M+Math.round(a)];if(Math.abs(H)>.8)continue;let v=1;
    if(d){const p=(clamp((v0+(j+.5)/MW/D)*w|0,0,w-1)*w+clamp((u0+(i+.5)/MW/D)*w|0,0,w-1))*4,l=d[p]+d[p+1]+d[p+2];v=l<300&&d[p+2]>=d[p]*1.02?1:l<200?1:0}
    out[j*MW+i]=v*255;if(v)any=true
  }
  return any?out:null
}
/* ---- houses ---- */
const LOOK={                                             // wall colours, share of pitched roofs, roof colours, storey height
  med:{walls:[[.93,.88,.78],[.95,.92,.86],[.91,.78,.62],[.88,.66,.52],[.94,.84,.66],[.86,.72,.66],[.96,.94,.9]],pitch:.45,roof:[[.62,.36,.25],[.68,.43,.3],[.55,.33,.25]],flat:[[.74,.7,.64],[.66,.6,.54],[.8,.77,.72]],slope:.34,shutter:1},
  alp:{walls:[[.94,.92,.87],[.9,.87,.8],[.5,.34,.22],[.42,.29,.2],[.93,.9,.82]],pitch:.92,roof:[[.36,.3,.27],[.42,.36,.33],[.3,.27,.26],[.46,.3,.24]],flat:[[.55,.54,.52]],slope:.5,shutter:1},
  mild:{walls:[[.9,.87,.8],[.84,.78,.7],[.76,.6,.5],[.93,.92,.88],[.7,.66,.6]],pitch:.8,roof:[[.42,.27,.22],[.34,.32,.33],[.5,.32,.25]],flat:[[.5,.49,.47],[.58,.56,.53]],slope:.62,shutter:.3},
  /* Paris: pale cut limestone, a top storey and roofs of grey zinc, iron balconies, no shutters */
  paris:{walls:[[.87,.83,.74],[.84,.80,.71],[.89,.86,.78],[.82,.78,.70],[.86,.81,.72]],pitch:0,roof:[[.42,.45,.49]],flat:[[.42,.45,.49],[.38,.41,.45],[.47,.49,.52]],slope:.3,shutter:0,zinc:[.40,.43,.47]},
  us:{walls:[[.86,.83,.77],[.7,.74,.76],[.9,.89,.86],[.62,.56,.48],[.78,.7,.58]],pitch:.7,roof:[[.34,.33,.33],[.42,.37,.33],[.3,.3,.32]],flat:[[.6,.59,.57]],slope:.4,shutter:.15}
};
export async function townCell(env,id){
  const {F,C,H}=env,[z,x,y]=id.split('/').map(Number),[gx,gz,size]=F.tile(z,x,y),d=z-14,t=await vectorTile(env,14,x>>d,y>>d);
  const none={out:{n:0},move:[]};if(!t)return none;
  const marks=LANDMARKS.map(l=>({...l,x:F.x(l.lon),z:F.z(l.lat)})),mine=marks.filter(l=>l.x>=gx&&l.x<gx+size&&l.z>=gz&&l.z<gz+size);
  const list=t.building.filter(f=>{if(f.p.hide_3d)return false;const a=(f.x0+f.x1)/2,b=(f.z0+f.z1)/2;return a>=gx&&a<gx+size&&b>=gz&&b<gz+size});if(!list.length&&!mine.length)return none;
  const own=new Set(env.near(gx,gz,gx+size,gz+size,20).map(i=>Math.min(env.chunkOf(i),env.chunkOf(C.N-1))));await Promise.all([...own].map(env.roadChunk));
  const S=await env.sampler(gx-20,gz-20,gx+size+20,gz+size+20,16),fit=env.fitter(gx-20,gz-20,gx+size+20,gz+size+20,1),road=env.near(gx-20,gz-20,gx+size+20,gz+size+20,10);
  const lon=F.lonOf(gx),lat=F.latOf(gz),alt=S.at(gx+size/2,gz+size/2),look=cityAt(lon,lat)==='paris'?LOOK.paris:lon<-50&&lat>20?LOOK.us:lat<44.6&&lat>25&&lon>-12&&lon<45?LOOK.med:alt>650&&lat>44?LOOK.alp:LOOK.mild;
  const pics=new Map(),P=[],N=[],U=[],K=[],I=[];let nv=0;
  const colour=async(a,b)=>{const zz=Math.max(z,17),[i,j]=F.tileAt(zz,a,b),k=i+'/'+j;if(!pics.has(k))pics.set(k,await env.pictureOf(zz,i,j).catch(()=>null));const p=pics.get(k);if(!p||p.src.id==='sat')return null;
    const n=2**p.z,w=p.p.w,dd=p.p.data(),u=((a/F.S+F.x0)*n-p.x)*w|0,v=((b/F.S+F.y0)*n-p.y)*w|0;let r=0,g=0,q=0,c=0;for(let e=-1;e<=1;e++)for(let f=-1;f<=1;f++){const s=(clamp(v+e,0,w-1)*w+clamp(u+f,0,w-1))*4;r+=dd[s];g+=dd[s+1];q+=dd[s+2];c++}return [r/c/255,g/c/255,q/c/255]};
  // a vertex: place, normal, uv in metres (v from the foot; -1 on roofs), colour, seed
  const put=(a,b,c,nx,ny,nz,u,v,col,seed)=>{P.push(a-gx,b,c-gz);N.push(nx*127,ny*127,nz*127,seed*127);U.push(u,v);K.push(col[0]*255,col[1]*255,col[2]*255,0);return nv++};
  let count=0;const box=[];                                                       // box: who stands in the sun
  for(const f of list){
    if(count++>1600)break;
    const ring=f.rings[0].slice(),n0=ring.length/2;if(n0>1&&Math.abs(ring[0]-ring[ring.length-2])+Math.abs(ring[1]-ring[ring.length-1])<.05)ring.length-=2;
    const n=ring.length/2;if(n<3)continue;let area=0;for(let i=0,j=n-1;i<n;j=i++)area+=ring[j*2]*ring[i*2+1]-ring[i*2]*ring[j*2+1];area/=2;if(Math.abs(area)<7)continue;
    if(area<0){for(let i=0,j=n-1;i<j;i++,j--){let q=ring[i*2];ring[i*2]=ring[j*2];ring[j*2]=q;q=ring[i*2+1];ring[i*2+1]=ring[j*2+1];ring[j*2+1]=q}area=-area}
    const cx=(f.x0+f.x1)/2,cz=(f.z0+f.z1)/2;if(marks.some(l=>Math.hypot(cx-l.x,cz-l.z)<l.clear))continue;   // the monument itself is drawn below, not as a block of flats
    const seed=hash(Math.round(f.x0*3),Math.round(f.z0*3));
    let hit=false;for(const q of road){if(C.flags[q]&1)continue;if(inRing(ring,C.X[q],C.Z[q])){hit=true;break}const r=C.width[q]/2-.4;for(let i=0;i<n&&!hit;i++)if((ring[i*2]-C.X[q])**2+(ring[i*2+1]-C.Z[q])**2<r*r)hit=true}if(hit)continue;
    let lo=1e9,hi=-1e9;for(let i=0;i<n;i++){let v=S.at(ring[i*2],ring[i*2+1]);if(fit)v=fit(ring[i*2],ring[i*2+1],v);lo=Math.min(lo,v);hi=Math.max(hi,v)}
    let ht=+f.p.render_height||0;if(ht<2.6||ht===5)ht=area<30?2.6:area<70?3.4:look===LOOK.med?6.2+Math.floor(seed*2.4)*2.9:5.6+Math.floor(seed*1.9)*2.7;ht=Math.min(ht,180);
    // on a slope the floors go down to the lowest ground on the valley side; the storeys come out whole
    const foot=lo-1.2,fall=hi-lo>1.6,base=fall?lo+.25:mix(lo,hi,.62);if(fall)ht+=mix(lo,hi,.55)-base;if(ht>5)ht=Math.round(ht/3)*3+.25;const top=base+ht;box.push(f.x0,f.z0,f.x1,f.z1,top);
    const wall=look.walls[Math.floor(hash(seed*1e6,1)*look.walls.length)],tone=.94+hash(seed*1e6,2)*.1,wc=wall.map(v=>clamp(v*tone,0,1));
    const seen=await colour(cx,cz),pitched=area<620&&ht<24&&hash(seed*1e6,3)<look.pitch;
    let rc=(pitched?look.roof:look.flat)[Math.floor(hash(seed*1e6,4)*(pitched?look.roof:look.flat).length)];if(seen){const m=Math.max(...seen)<.13?.6:1;rc=seen.map((v,i)=>mix(rc[i],clamp(v*1.08,.05,.95),.8*m))}
    // smallest box round the outline; four-cornered enough -> gable
    let bx=null;for(let i=0;i<n;i++){const j=(i+1)%n,ex=ring[j*2]-ring[i*2],ez=ring[j*2+1]-ring[i*2+1],l=Math.hypot(ex,ez);if(l<1.5)continue;const a=ex/l,b=ez/l;let u0=1e9,u1=-1e9,v0=1e9,v1=-1e9;for(let k=0;k<n;k++){const u=ring[k*2]*a+ring[k*2+1]*b,v=-ring[k*2]*b+ring[k*2+1]*a;u0=Math.min(u0,u);u1=Math.max(u1,u);v0=Math.min(v0,v);v1=Math.max(v1,v)}const A=(u1-u0)*(v1-v0);if(!bx||A<bx.A)bx={A,a,b,u0,u1,v0,v1}}
    const gable=pitched&&bx&&area/bx.A>.84,shape=gable?[[bx.u0,bx.v0],[bx.u1,bx.v0],[bx.u1,bx.v1],[bx.u0,bx.v1]].map(([u,v])=>[u*bx.a-v*bx.b,u*bx.b+v*bx.a]).flat():ring,m=shape.length/2;
    let run=0;const parapet=!gable&&!pitched?.5:0,zinc=look.zinc&&!gable&&ht>=12?look.zinc.map(v=>v*tone):null;   // the top storey of a Paris house is its roof
    // eaves and cornices: the outline moved outwards
    const wider=(R,d)=>{const k=R.length/2,o=[];for(let i=0;i<k;i++){const h=(i+k-1)%k,j=(i+1)%k,nr=(a,b)=>{const x=R[b*2]-R[a*2],y=R[b*2+1]-R[a*2+1],l=Math.hypot(x,y)||1;return [y/l,-x/l]},[ax,az]=nr(h,i),[bx1,bz1]=nr(i,j),c=Math.max(.45,1+ax*bx1+az*bz1);o.push(R[i*2]+(ax+bx1)/c*d,R[i*2+1]+(az+bz1)/c*d)}return o};
    const band=(R,Q,y0,y1,col)=>{const k=R.length/2;for(let i=0;i<k;i++){const j=(i+1)%k,x=Q[j*2]-Q[i*2],y=Q[j*2+1]-Q[i*2+1],l=Math.hypot(x,y);if(l<.1)continue;const nx=y/l,nz=-x/l;
      const a=put(Q[i*2],y0,Q[i*2+1],nx,0,nz,0,-.5,col,seed),b=put(Q[j*2],y0,Q[j*2+1],nx,0,nz,l,-.5,col,seed),c=put(Q[j*2],y1,Q[j*2+1],nx,0,nz,l,-.5,col,seed),e=put(Q[i*2],y1,Q[i*2+1],nx,0,nz,0,-.5,col,seed);I.push(a,c,b,a,e,c);
      const s0=put(R[i*2],y0,R[i*2+1],0,-1,0,0,-.5,col,seed),s1=put(R[j*2],y0,R[j*2+1],0,-1,0,l,-.5,col,seed),s2=put(Q[j*2],y0,Q[j*2+1],0,-1,0,l,-.5,col,seed),s3=put(Q[i*2],y0,Q[i*2+1],0,-1,0,0,-.5,col,seed);I.push(s0,s1,s2,s0,s2,s3);
      const t0=put(R[i*2],y1,R[i*2+1],0,1,0,0,-.5,col,seed),t1=put(R[j*2],y1,R[j*2+1],0,1,0,l,-.5,col,seed),t2=put(Q[j*2],y1,Q[j*2+1],0,1,0,l,-.5,col,seed),t3=put(Q[i*2],y1,Q[i*2+1],0,1,0,0,-.5,col,seed);I.push(t0,t2,t1,t0,t3,t2)}};
    if(parapet&&area>14&&n<40){const Q=wider(ring,.20);band(ring,Q,top+.30,top+.52,wc.map(v=>Math.min(1,v*1.04)))}
    for(let i=0;i<m;i++){const j=(i+1)%m,ax=shape[i*2],az=shape[i*2+1],qx=shape[j*2],qz=shape[j*2+1],l=Math.hypot(qx-ax,qz-az);if(l<.05)continue;const nx=(qz-az)/l,nz=-(qx-ax)/l;
      const e=Math.max(1,Math.round(l/3.1))*3.1/l;                             // windows sit on a whole number of bays
      const cut=zinc?3.25:-parapet;
      const a=put(ax,foot,az,nx,0,nz,0,foot-base,wc,seed),b=put(qx,foot,qz,nx,0,nz,l*e,foot-base,wc,seed),c=put(qx,top-cut,qz,nx,0,nz,l*e,ht-cut,wc,seed),q=put(ax,top-cut,az,nx,0,nz,0,ht-cut,wc,seed);I.push(a,c,b,a,q,c);run+=l;
      if(zinc){const a2=put(ax,top-cut,az,nx,0,nz,0,ht-cut,zinc,seed),b2=put(qx,top-cut,qz,nx,0,nz,l*e,ht-cut,zinc,seed),c2=put(qx,top+parapet,qz,nx,0,nz,l*e,ht+parapet,zinc,seed),q2=put(ax,top+parapet,az,nx,0,nz,0,ht+parapet,zinc,seed);I.push(a2,c2,b2,a2,q2,c2)}}
    if(gable){
      const long=bx.u1-bx.u0>=bx.v1-bx.v0,w=long?bx.v1-bx.v0:bx.u1-bx.u0,over=look===LOOK.alp?.9:.35,rise=Math.min(w/2*look.slope*(.85+seed*.3),5),W=(u,v)=>[u*bx.a-v*bx.b,u*bx.b+v*bx.a];
      const u0=bx.u0-(long?over*.7:over),u1=bx.u1+(long?over*.7:over),v0=bx.v0-(long?over:over*.7),v1=bx.v1+(long?over:over*.7),drop=rise/(w/2)*over;
      const face=(p,q,r,s,hp,hr)=>{ // p,q eaves; r,s ridge
        const ax=q[0]-p[0],az=q[1]-p[1],bx2=s[0]-p[0],bz=s[1]-p[1],dy=hr-hp;let nx=-az*dy,ny=ax*bz-az*bx2,nz=ax*dy;const sg=ny<0?-1:1,l=Math.hypot(nx,ny,nz)||1;
        // normal of the plane through p,q,s
        const Nx=(0*bz-dy*az),Ny=(az*bx2-ax*bz),Nz=(ax*dy-0*bx2);const L=Math.hypot(Nx,Ny,Nz)||1,k=Ny<0?-1/L:1/L;nx=Nx*k;ny=Ny*k;nz=Nz*k;
        const le=Math.hypot(ax,az),ls=Math.hypot(bx2,bz,dy);
        const i0=put(p[0],hp,p[1],nx,ny,nz,0,-1,rc,seed),i1=put(q[0],hp,q[1],nx,ny,nz,le,-1,rc,seed),i2=put(r[0],hr,r[1],nx,ny,nz,le,-1-ls,rc,seed),i3=put(s[0],hr,s[1],nx,ny,nz,0,-1-ls,rc,seed);I.push(i0,i1,i2,i0,i2,i3);
        const th=.16,j0=put(p[0],hp-th,p[1],0,-1,0,0,-1,[.35,.3,.26],seed),j1=put(q[0],hp-th,q[1],0,-1,0,1,-1,[.35,.3,.26],seed),j2=put(r[0],hr-th,r[1],0,-1,0,1,-1,[.35,.3,.26],seed),j3=put(s[0],hr-th,s[1],0,-1,0,0,-1,[.35,.3,.26],seed);I.push(j0,j2,j1,j0,j3,j2,i0,j0,i1,i1,j0,j1)};
      const e=top-drop+.05,rg=top+rise+.05;
      if(long){const vm=(bx.v0+bx.v1)/2;face(W(u0,v0),W(u1,v0),W(u1,vm),W(u0,vm),e,rg);face(W(u1,v1),W(u0,v1),W(u0,vm),W(u1,vm),e,rg)}
      else{const um=(bx.u0+bx.u1)/2;face(W(u0,v1),W(u0,v0),W(um,v0),W(um,v1),e,rg);face(W(u1,v0),W(u1,v1),W(um,v1),W(um,v0),e,rg)}
      for(const s of [0,1]){ // gable triangles
        const p=long?W(s?bx.u1:bx.u0,bx.v0):W(bx.u0,s?bx.v1:bx.v0),q=long?W(s?bx.u1:bx.u0,bx.v1):W(bx.u1,s?bx.v1:bx.v0),r=long?W(s?bx.u1:bx.u0,(bx.v0+bx.v1)/2):W((bx.u0+bx.u1)/2,s?bx.v1:bx.v0),nx=(long?bx.a:-bx.b)*(s?1:-1),nz=(long?bx.b:bx.a)*(s?1:-1);
        const a=put(p[0],top,p[1],nx,0,nz,0,ht,wc,seed),b=put(q[0],top,q[1],nx,0,nz,w,ht,wc,seed),c=put(r[0],top+rise,r[1],nx,0,nz,w/2,ht+.3,wc,seed);I.push(a,b,c,a,c,b)}
    }else{
      const holes=[],flat=ring.slice();const tri=earcut(flat,holes),b0=nv;
      if(pitched&&n<=12){ // low hipped roof: corners to the middle
        const rise=Math.min(Math.sqrt(area)*.5*look.slope,3.2),gx2=bx?((bx.u0+bx.u1)/2*bx.a-(bx.v0+bx.v1)/2*bx.b):cx,gz2=bx?((bx.u0+bx.u1)/2*bx.b+(bx.v0+bx.v1)/2*bx.a):cz;
        const Q=wider(ring,.42),ey=top-.14;
        if(inRing(ring,gx2,gz2))band(ring,Q,ey-.12,ey,[.42,.36,.31]);
        if(inRing(ring,gx2,gz2))for(let i=0;i<n;i++){const j=(i+1)%n,ax=Q[i*2],az=Q[i*2+1],qx=Q[j*2],qz=Q[j*2+1],l=Math.hypot(qx-ax,qz-az)||1,ox=(qz-az)/l,oz=-(qx-ax)/l,dist=Math.abs((gx2-ax)*ox+(gz2-az)*oz)||1,nn=Math.hypot(rise,dist);
          const a=put(ax,ey+.01,az,ox*rise/nn,dist/nn,oz*rise/nn,0,-1,rc,seed),b=put(qx,ey+.01,qz,ox*rise/nn,dist/nn,oz*rise/nn,l,-1,rc,seed),c=put(gx2,top+rise,gz2,ox*rise/nn,dist/nn,oz*rise/nn,l/2,-1-nn,rc,seed);I.push(a,b,c)}
        else{for(let i=0;i<n;i++)put(ring[i*2],top,ring[i*2+1],0,1,0,ring[i*2],-1-ring[i*2+1]%50,rc,seed);for(let i=0;i<tri.length;i+=3)I.push(b0+tri[i],b0+tri[i+1],b0+tri[i+2])}
      }else{for(let i=0;i<n;i++)put(ring[i*2],top+(parapet?0:.02),ring[i*2+1],0,1,0,(ring[i*2]-gx),-2-(ring[i*2+1]-gz),rc,seed);for(let i=0;i<tri.length;i+=3)I.push(b0+tri[i],b0+tri[i+1],b0+tri[i+2])}
    }
  }
  for(const l of mine){const g=model(l),y0=S.at(l.x,l.z);                              // a monument: its own shape, plain stone, no windows
    for(let i=0;i<g.P.length;i+=3)I.push(put(l.x+g.P[i],y0+g.P[i+1],l.z+g.P[i+2],g.N[i],g.N[i+1],g.N[i+2],(g.P[i]+g.P[i+2])*.4,.04,[g.K[i],g.K[i+1],g.K[i+2]],.5));
    box.push(l.x-g.wide,l.z-g.wide,l.x+g.wide,l.z+g.wide,y0+g.high)}
  if(!nv)return none;
  const o={n:nv,box,P:new Float32Array(P),N:new Int8Array(N),U:new Float32Array(U),K:new Uint8Array(K),I:new Uint32Array(I),x:gx,z:gz,size,shutter:look.shutter,med:look===LOOK.med||look===LOOK.paris?1:0};
  return {out:o,move:[o.P.buffer,o.N.buffer,o.U.buffer,o.K.buffer,o.I.buffer]}
}
