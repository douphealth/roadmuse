// Monuments the map tiles only know as a plain block, and the cities with a look of their own.
// The models are simplified: true place, size and direction, no sculpture or reliefs. Runs in the worker and in tests.
import earcut from './earcut.mjs';
/* lon, lat and height as mapped in OpenStreetMap; bearing = the way one drives through or towards it, degrees from north; clear = metres round it where no generic house may stand */
export const LANDMARKS=[
  {id:'arc-de-triomphe',name:'Arc de Triomphe',lon:2.2950354,lat:48.8737782,kind:'arch',bearing:295.8,clear:34},
  {id:'luxor-obelisk',name:'Luxor Obelisk',lon:2.3211306,lat:48.8654765,kind:'obelisk',bearing:295.8,clear:7}
];
const CITIES=[{id:'paris',box:[2.224,48.815,2.47,48.903]}];
export const cityAt=(lon,lat)=>CITIES.find(c=>lon>c.box[0]&&lon<c.box[2]&&lat>c.box[1]&&lat<c.box[3])?.id||'';
/* the size of the Arc de Triomphe in metres: 45 wide, 22 deep, 50 high; great vault 29.19 high and 14.62 wide, the two small ones 18.68 high and 8.44 wide */
export const ARCH={wide:44.82,deep:22.21,high:49.54,vault:[14.62,29.19],small:[8.44,18.68]};
export const OBELISK={high:33.37,foot:9,shaft:[1.2,.82],cap:3.4};
const STONE=[.80,.765,.68],GRANITE=[.70,.53,.45],PLINTH=[.63,.61,.58],GOLD=[.86,.66,.21];
/* -> {P,N,K: three numbers for each corner (metres east, up, south from the middle of its foot; normal; colour 0..1), wide, high} */
export function model(l){
  const P=[],N=[],K=[],b=l.bearing*Math.PI/180,ux=Math.cos(b),uz=Math.sin(b),wx=Math.sin(b),wz=-Math.cos(b);
  /* u = across, y = up, w = along the bearing */
  const tri=(A,B,C,n,col)=>{for(const p of [A,B,C]){P.push(p[0]*ux+p[2]*wx,p[1],p[0]*uz+p[2]*wz);N.push(n[0]*ux+n[2]*wx,n[1],n[0]*uz+n[2]*wz);K.push(col[0],col[1],col[2])}};
  const quad=(A,B,C,D,n,col)=>{tri(A,B,C,n,col);tri(A,C,D,n,col)};
  /* an outline (counter-clockwise, [across, up]) pushed through from t0 to t1. along 'w': the outline lies across the bearing; along 'u': it lies in the bearing */
  const prism=(pts,along,t0,t1,col,floor=false)=>{
    const at=(p,q,t)=>along==='w'?[p,q,t]:[t,q,p],n=pts.length;
    for(let i=0;i<n;i++){const a=pts[i],c=pts[(i+1)%n],dp=c[0]-a[0],dq=c[1]-a[1],len=Math.hypot(dp,dq);if(len<1e-6||(!floor&&a[1]<=0&&c[1]<=0))continue;
      quad(at(a[0],a[1],t0),at(c[0],c[1],t0),at(c[0],c[1],t1),at(a[0],a[1],t1),at(dq/len,-dp/len,0),col)}
    const T=earcut(pts.flat());for(const [t,s] of [[t0,-1],[t1,1]])for(let i=0;i<T.length;i+=3)tri(at(...pts[T[i]],t),at(...pts[T[i+1]],t),at(...pts[T[i+2]],t),at(0,0,s),col)
  };
  const box=(a,c,y0,y1,col)=>prism([[-a,y0],[a,y0],[a,y1],[-a,y1]],'w',-c,c,col,true);
  /* the upper half of a circle from the left foot to the right one */
  const over=(r,top,k=12)=>Array.from({length:k+1},(_,i)=>{const t=Math.PI*(1-i/k);return [r*Math.cos(t),top-r+r*Math.sin(t)]});
  let wide=0,high=0;
  if(l.kind==='arch'){
    const W=ARCH.wide/2,D=ARCH.deep/2,H=ARCH.high,r=ARCH.vault[0]/2,s=ARCH.small[0]/2,front=[[-W,0],[-r,0],...over(r,ARCH.vault[1]),[r,0],[W,0],[W,H],[-W,H]];
    prism(front,'w',s,D,STONE);prism(front,'w',-D,-s,STONE);                                   // the two faces, each with the great vault
    prism([...over(r,ARCH.vault[1]),[r,H],[-r,H]],'w',-s,s,STONE);                             // what lies over the great vault between them
    const side=[...over(s,ARCH.small[1]),[s,H],[-s,H]];prism(side,'u',r,W,STONE);prism(side,'u',-W,-r,STONE); // the piers are pierced by the small vaults
    box(W+1,D+1,34.6,36.4,STONE);box(W+.8,D+.8,H-1.5,H,STONE);wide=W+1;high=H
  }else if(l.kind==='obelisk'){
    const O=OBELISK,taper=(y0,y1,r0,r1,col)=>{const dy=y1-y0,dr=r0-r1,len=Math.hypot(dy,dr),n=[dy/len,dr/len];
      for(const [a,c] of [[1,0],[0,1],[-1,0],[0,-1]]){const e=-c,f=a,p=(r,y,k)=>[a*r+e*r*k,y,c*r+f*r*k];quad(p(r0,y0,-1),p(r0,y0,1),p(r1,y1,1),p(r1,y1,-1),[a*n[0],n[1],c*n[0]],col)}};
    box(2.9,2.9,0,1.1,PLINTH);box(1.9,1.9,1.1,O.foot,PLINTH);taper(O.foot,O.high-O.cap,O.shaft[0],O.shaft[1],GRANITE);taper(O.high-O.cap,O.high,O.shaft[1],0.02,GOLD);wide=2.9;high=O.high
  }
  return {P:new Float32Array(P),N:new Float32Array(N),K:new Float32Array(K),wide,high}
}
