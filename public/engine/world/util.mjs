// Shared by the page and the worker: map mathematics, the route as a smooth curve, small helpers.
// Local frame: metres, x = east, z = south, y = up, origin = start of the route.
export const D2R=Math.PI/180,EQ=40075016.68557849;
export const clamp=(v,a,b)=>v<a?a:v>b?b:v,mix=(a,b,t)=>a+(b-a)*t;
export const smooth=(a,b,v)=>{const t=clamp((v-a)/(b-a),0,1);return t*t*(3-2*t)};
export const mercX=lon=>(lon+180)/360,mercY=lat=>(1-Math.asinh(Math.tan(clamp(lat,-85,85)*D2R))/Math.PI)/2;
/* the blue shade of an aerial picture is no colour of the ground: back to earth (sRGB 0..1, changes o) */
export const warm=o=>{const L=o.r*.3+o.g*.55+o.b*.15,k=smooth(.97,1.12,o.b/(o.g+.01))*(1-smooth(.40,.62,L))*.88;if(k>0){o.r=mix(o.r,L*1.08,k);o.g=mix(o.g,L*1.03,k);o.b=mix(o.b,L*.84,k)}return o};
export class Frame{
  constructor(lon,lat){this.lon=lon;this.lat=lat;this.x0=mercX(lon);this.y0=mercY(lat);this.S=EQ*Math.cos(lat*D2R)}
  x(lon){return (((lon-this.lon+540)%360)-180)/360*this.S}
  z(lat){return (mercY(lat)-this.y0)*this.S}
  lonOf(x){return (x/this.S+this.x0)*360-180}
  latOf(z){return Math.atan(Math.sinh(Math.PI*(1-2*(z/this.S+this.y0))))/D2R}
  // tile z/x/y -> its north-west corner and side length here
  tile(z,x,y){const n=2**z;return [(x/n-this.x0)*this.S,(y/n-this.y0)*this.S,this.S/n]}
  tileAt(z,x,y){const n=2**z;return [Math.floor((x/this.S+this.x0)*n),Math.floor((y/this.S+this.y0)*n)]}
}
// steady random numbers from two integers
export function hash(a,b=0,c=0){let h=Math.imul(a|0,374761393)^Math.imul(b|0,668265263)^Math.imul(c|0,1911520717);h=Math.imul(h^h>>>13,1274126177);h^=h>>>16;return (h>>>0)/4294967296}
/* smooth random hills between 0 and 1, one per `cell` metres */
export function hills(x,z,cell,k=0){const u=x/cell,v=z/cell,i=Math.floor(u),j=Math.floor(v),f=u-i,g=v-j,a=f*f*(3-2*f),b=g*g*(3-2*g);return (hash(i,j,k)*(1-a)+hash(i+1,j,k)*a)*(1-b)+(hash(i,j+1,k)*(1-a)+hash(i+1,j+1,k)*a)*b}
export function rng(seed){let s=seed>>>0||1;return ()=>{s=s+0x6D2B79F5|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return ((t^t>>>14)>>>0)/4294967296}}

export const STEP=2;                 // metres between two samples of the route
/* how high a supporting wall stands at sample i, when the bank beside the road rises by D: one rule for the wall and for the ground behind it */
export const wallHigh=(D,i,s)=>{const k=i>>4,f=(i&15)/16,h=mix(hash(k,s,2),hash(k+1,s,2),f*f*(3-2*f));return clamp(D*.42*(.75+.5*h),.5,3.4)};
export const CHUNK=256;              // samples in one piece of road (512 m)
const WIDTH={motorway:10.8,trunk:8.6,primary:6.9,secondary:6.4,tertiary:5.8,unclassified:5.1,residential:5.4,service_other:4};
export const LEFT=['GB','IE','AU','NZ','JP','IN','ZA','MT','CY','TH','ID','MY','KE'];
/* Lines painted on the road by country: centre colour (1 = yellow), edge lines, dash and gap in metres. */
export function lineStyle(lon,lat){
  const box=(a,b,c,d)=>lon>=a&&lon<=c&&lat>=b&&lat<=d;
  if(box(-170,24,-52,72))return {centre:1,edge:1,dash:3,gap:9,solid:1};
  if(box(122,24,146,46))return {centre:0,edge:1,dash:5,gap:5,solid:0};
  if(box(5.9,45.8,10.5,47.8))return {centre:0,edge:1,dash:3,gap:6,solid:0};
  if(box(-5.2,42.3,8.3,51.2))return {centre:0,edge:1,dash:3,gap:10,solid:0};
  return {centre:0,edge:1,dash:3,gap:4.5,solid:0}
}
/* The route as evenly spaced samples: position (smoothed so that no bend has a corner), width, tunnel/bridge.
   Returns plain typed arrays; the worker adds the height later. */
export function makeCurve(coords,ms,length,frame,facts,mode){
  const N=Math.max(2,Math.ceil(length/STEP)+1),X=new Float64Array(N),Z=new Float64Array(N);
  const px=new Float64Array(coords.length),pz=new Float64Array(coords.length);
  coords.forEach((p,i)=>{px[i]=frame.x(p[0]);pz[i]=frame.z(p[1])});
  let k=0;
  const rx=new Float64Array(N),rz=new Float64Array(N);
  for(let i=0;i<N;i++){
    const m=Math.min(i*STEP,length);while(k<ms.length-2&&ms[k+1]<m)k++;
    const f=clamp((m-ms[k])/(ms[k+1]-ms[k]||1),0,1);rx[i]=mix(px[k],px[k+1],f);rz[i]=mix(pz[k],pz[k+1],f)
  }
  const W=[];for(let j=-6;j<=6;j++)W.push(Math.exp(-j*j*STEP*STEP/(2*4.2*4.2)));
  for(let i=0;i<N;i++){
    const r=Math.min(6,i,N-1-i);let a=0,b=0,w=0;
    for(let j=-r;j<=r;j++){const g=W[j+6];a+=rx[i+j]*g;b+=rz[i+j]*g;w+=g}
    X[i]=a/w;Z[i]=b/w
  }
  const nat=mode==='bicycle'?4.6:5.8,A=new Float32Array(N).fill(nat),F=new Uint8Array(N);     // width; flags 1 tunnel 2 bridge 4 unpaved 8 motorway 16 lanes painted 32 one way
  for(const e of facts?.edges||[]){
    const total=e.both&&e.lanes>1?e.lanes*2:e.lanes;let w=WIDTH[e.cls]||nat,many=0;if(e.cls==='motorway'||e.cls==='trunk'&&e.lanes>1)w=Math.max(w,e.lanes*3.6+2.6);else if(total>2){w=Math.max(w,Math.min(total,8)*3.2+1.2);many=16} /* a city avenue is as wide as all its lanes: the route service counts one direction only, a two-way avenue has twice as many */
    if(e.use==='cycleway'||e.use==='footway'||e.use==='path')w=2.6;else if(e.use==='track')w=3.2;else if(e.use==='driveway'||e.use==='alley')w=3.6;
    const fl=(e.tunnel?1:0)|(e.bridge?2:0)|(e.unpaved?4:0)|(e.cls==='motorway'?8:0)|many|(e.oneway?32:0);
    for(let i=Math.max(0,Math.round(e.from/STEP));i<=Math.min(N-1,Math.round(e.to/STEP));i++){A[i]=w;F[i]=fl}
  }
  // widths change over 30 m, not at once
  const B=Float32Array.from(A);for(let i=0;i<N;i++){let s=0,c=0;for(let j=-8;j<=8;j++){const q=i+j;if(q>=0&&q<N){s+=B[q];c++}}A[i]=s/c}
  return {N,X,Z,width:A,flags:F}
}
/* Heading (radians, 0 = north, clockwise) and bend (1/metres, + = to the right) at every sample. */
export function headings(X,Z,N,H,C,i0=0,i1=N){
  for(let i=i0;i<i1;i++){
    const a=Math.max(0,i-1),b=Math.min(N-1,i+1);H[i]=Math.atan2(X[b]-X[a],-(Z[b]-Z[a]));
    const c=Math.max(0,i-3),d=Math.min(N-1,i+3),h1=Math.atan2(X[i]-X[c],-(Z[i]-Z[c])),h2=Math.atan2(X[d]-X[i],-(Z[d]-Z[i]));
    let q=h2-h1;while(q>Math.PI)q-=2*Math.PI;while(q<-Math.PI)q+=2*Math.PI;C[i]=(c===i||d===i)?0:q/(3*STEP)
  }
}
