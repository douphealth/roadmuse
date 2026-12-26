/* How far away is what one sees? Two street photographs taken a few metres apart answer that: near things have moved much, far things little.
   Runs as a worker (or directly, where module workers are missing). For each two neighbours it returns the inverse distance (1/m) in GW x GH directions
   as seen from the first picture, and by how much the second camera was really turned against the first. */
export const GW=96,GH=54,HOOD=-.33;
const K=22,WMAX=.42,INV=Float32Array.from({length:K},(_,k)=>Math.max(.0012,WMAX*(k/(K-1))**1.7));
const RANGE={a0:-1.26,a1:1.26,e0:-.62,e1:1};
/* directions of the grid, in the frame of the first camera: x right, y up, z ahead */
export function directions(shape){
  const D=new Float32Array(GW*GH*3);let i=0;
  for(let r=0;r<GH;r++)for(let c=0;c<GW;c++){let x,y,z;
    if(shape.pano){const a=RANGE.a0+(RANGE.a1-RANGE.a0)*c/(GW-1),e=RANGE.e1+(RANGE.e0-RANGE.e1)*r/(GH-1);x=Math.sin(a)*Math.cos(e);y=Math.sin(e);z=Math.cos(a)*Math.cos(e)}
    else{x=(c/(GW-1)*2-1)*shape.tw;y=shape.h+(1-r/(GH-1)*2)*shape.th;z=1;const l=Math.hypot(x,y,z);x/=l;y/=l;z/=l}
    D[i++]=x;D[i++]=y;D[i++]=z}
  return D
}
/* the simple road: ground, two sides, distance. Used where the pictures say nothing */
export function modelInverse(x,y,z,high,side=13,far=90){const g=y<-.001?-y/high:0,up=Math.min(1,Math.max(0,(y-.2)/.35)),s=Math.abs(x)/side*(1-up),f=1/far*(1-up*.8);return Math.max(g,Math.sqrt(s*s+f*f))}

function box(L,w,h,r){const t=new Float32Array(L.length),o=new Float32Array(L.length),n=2*r+1;
  for(let y=0;y<h;y++){let s=0;const b=y*w;for(let x=-r;x<=r;x++)s+=L[b+Math.min(w-1,Math.max(0,x))];for(let x=0;x<w;x++){t[b+x]=s/n;s+=L[b+Math.min(w-1,x+r+1)]-L[b+Math.max(0,x-r)]}}
  for(let x=0;x<w;x++){let s=0;for(let y=-r;y<=r;y++)s+=t[Math.min(h-1,Math.max(0,y))*w+x];for(let y=0;y<h;y++){o[y*w+x]=s/n;s+=t[Math.min(h-1,y+r+1)*w+x]-t[Math.max(0,y-r)*w+x]}}
  return o}
const pics=new Map();
function ready(p){if(!p.hp){const L=Float32Array.from(p.L),b=box(L,p.w,p.h,5);p.g=box(L,p.w,p.h,1);if(!p.pano)p.b=box(L,p.w,p.h,3);p.hp=new Float32Array(L.length);for(let i=0;i<L.length;i++)p.hp[i]=L[i]-b[i]}return p}
let sg=0,sh=0;
/* grey value and fine detail of a picture in a direction of its own camera; false when it does not reach there */
function sample(p,s,x,y,z){
  let u,v;
  if(p.pano){u=(.5+Math.atan2(x,z)/6.2831853)*p.w-.5;v=(.5-Math.atan2(y,Math.sqrt(x*x+z*z))/3.1415927)*p.h-.5;if(u<0)u+=p.w}
  else{if(z<.08)return false;u=((x/z)/s.tw*.5+.5)*p.w-.5;v=(.5-((y/z)-s.h)/s.th*.5)*p.h-.5;if(u<0||v<0||u>p.w-1||v>p.h-1)return false}
  const i=u|0,j=Math.min(p.h-2,Math.max(0,v|0)),i2=i+1>=p.w?(p.pano?0:i):i+1,f=u-i,g=Math.min(1,Math.max(0,v-j)),a=j*p.w,b=a+p.w,i1=Math.min(i,p.w-1);
  const A=(1-f)*(1-g),B=f*(1-g),C=(1-f)*g,D=f*g;sg=p.g[a+i1]*A+p.g[a+i2]*B+p.g[b+i1]*C+p.g[b+i2]*D;sh=p.hp[a+i1]*A+p.hp[a+i2]*B+p.hp[b+i1]*C+p.hp[b+i2]*D;return true}
const cost=(g,h,G,H)=>Math.min(34,Math.abs(h-H)*1.5)+Math.min(16,Math.abs(g-G)*.4);

/* The road ahead of both cameras (6 to 30 m), read from a sharper strip of the pictures: how well does it fall on itself? 1 = perfectly, 0 = not at all.
   v = [turn, tilt, direction driven, slope of the road against the camera] */
function strip(p){const r=p.R;if(!r)return null;if(!r.hp){const L=Float32Array.from(r.L),b=box(L,r.w,r.h,6),g=box(L,r.w,r.h,1);r.hp=new Float32Array(L.length);for(let i=0;i<L.length;i++)r.hp[i]=Math.max(-30,Math.min(30,g[i]-b[i]))}return r}
const at=(r,x,y,z)=>{const u=(.5+Math.atan2(x,z)/6.2831853)*r.W-r.x0-.5,v=(.5-Math.atan2(y,Math.sqrt(x*x+z*z))/3.1415927)*r.H-r.y0-.5;if(u<0||v<0||u>=r.w-1||v>=r.h-1)return NaN;const i=u|0,j=v|0,f=u-i,g=v-j,a=j*r.w+i;return (r.hp[a]*(1-f)+r.hp[a+1]*f)*(1-g)+(r.hp[a+r.w]*(1-f)+r.hp[a+r.w+1]*f)*g};
function road(A,B,high,X,Z,yaw,v,fine){
  const c=Math.cos(yaw+v[0]),q=Math.sin(yaw+v[0]),cp=Math.cos(v[1]),sp=Math.sin(v[1]),Xd=X*Math.cos(v[2])+Z*Math.sin(v[2]),Zd=Z*Math.cos(v[2])-X*Math.sin(v[2]);
  let n=0,m=0,sa=0,sb=0,aa=0,bb=0,ab=0;const dz=fine?.7:1.4,dx=fine?.16:.32;
  for(let z=7;z<27;z+=dz*(.5+z/16))for(let x=-4.4;x<4.5;x+=dx){m++;const Xw=x+Xd,Zw=z+Zd,g=A.high,y=-high+v[3]*Zw,a=at(A.R,Xw,y,Zw);if(a!==a)continue;
    const x2=c*x-q*z,z2=q*x+c*z,y2=-high+v[3]*z,b=at(B.R,x2,cp*y2-sp*z2,sp*y2+cp*z2);if(b!==b)continue;n++;sa+=a;sb+=b;aa+=a*a;bb+=b*b;ab+=a*b}
  if(n<m*.45)return -1;const va=aa-sa*sa/n,vb=bb-sb*sb/n;return va<n*1.2||vb<n*1.2?0:(ab-sa*sb/n)/Math.sqrt(va*vb)}
/* sum over a thin grid of the best cost over all distances: small when the turn (and for windscreen cameras the mounting) is right */
function fitness(A,B,s,D,ga,ha,bx,bz,yaw,pitch,step=4){
  const c=Math.cos(yaw),q=Math.sin(yaw),cp=Math.cos(pitch),sp=Math.sin(pitch);let sum=0,n=0;
  for(let r=2;r<GH-1;r+=step)for(let col=3;col<GW-2;col+=step){const i=r*GW+col,dx=D[i*3],dy=D[i*3+1],dz=D[i*3+2];if(A.pano&&dy<HOOD+.02)continue;if(Math.abs(ha[i])<2.5)continue;
    let best=99;
    for(let k=0;k<K;k+=k<4?1:2){const t=1/INV[k],x=dx*t-bx,y=dy*t,z=dz*t-bz,x2=c*x-q*z,z2=q*x+c*z,y3=cp*y-sp*z2,z3=sp*y+cp*z2;
      if(!sample(B,s,x2,y3,z3))continue;const e=cost(ga[i],ha[i],sg,sh);if(e<best)best=e}
    if(best<99){sum+=best;n++}}
  return n>60?sum/n:50
}
/* Where does a camera behind a windscreen point? When one drives, everything in the picture flows out of one point: the direction of travel, on the horizon.
   So about 150 clear spots are followed from one picture to the next, and the point is taken from which their ways lead away. Returns [x, y, dx, dy] in half widths */
function half(p){if(p.half)return p.half;const w=p.w>>1,h=p.h>>1,L=new Float32Array(w*h);for(let y=0;y<h;y++)for(let x=0;x<w;x++){const i=y*2*p.w+x*2;L[y*w+x]=(p.L[i]+p.L[i+1]+p.L[i+p.w]+p.L[i+p.w+1])/4}const b=box(L,w,h,4);for(let i=0;i<L.length;i++)b[i]=L[i]-b[i];return p.half={w,h,L:b}}
function flow(A,B){
  const a=half(A),b=half(B),{w,h}=a,out=[];if(b.w!==w||b.h!==h)return out;const R=3,spots=[];
  for(let cy=0;cy<11;cy++)for(let cx=0;cx<18;cx++){let best=0,px=0,py=0;for(let y=Math.floor(h*(.04+cy*.08));y<h*(.04+(cy+1)*.08);y+=2)for(let x=Math.floor(w*(.05+cx*.05));x<w*(.05+(cx+1)*.05);x+=2){if(x<R+1||y<R+1||x>w-R-2||y>h-R-2)continue;let gx=0,gy=0;for(let v=-2;v<3;v+=2)for(let u=-2;u<3;u+=2){const i=(y+v)*w+x+u;gx+=Math.abs(a.L[i+1]-a.L[i-1]);gy+=Math.abs(a.L[i+w]-a.L[i-w])}const g=Math.min(gx,gy);if(g>best){best=g;px=x;py=y}}if(best>90)spots.push([px,py])}
  for(const [x,y] of spots){let s=0,ss=0;const T=[];for(let v=-R;v<=R;v++)for(let u=-R;u<=R;u++){const g=a.L[(y+v)*w+x+u];T.push(g);s+=g;ss+=g*g}const n=T.length,ma=s/n,va=Math.sqrt(ss-n*ma*ma);if(va<25)continue;
    let top=-1,tx=0,ty=0,next=-1;for(let q=-13;q<=15;q++)for(let p=-20;p<=20;p++){const X=x+p,Y=y+q;if(X<R||Y<R||X>=w-R||Y>=h-R)continue;let t=0,tt=0,c=0,k=0;for(let v=-R;v<=R;v++)for(let u=-R;u<=R;u++){const g=b.L[(Y+v)*w+X+u];t+=g;tt+=g*g;c+=g*T[k++]}const vb=Math.sqrt(Math.max(0,tt-t*t/n)),r=(c-t*ma)/(va*vb+40);if(r>top){if(Math.hypot(p-tx,q-ty)>2.5)next=top;top=r;tx=p;ty=q}else if(r>next&&Math.hypot(p-tx,q-ty)>2.5)next=r}
    if(top>.72&&top-next>.05&&Math.hypot(tx,ty)>1.4&&Math.abs(tx)<20&&ty<15&&ty>-13)out.push([(x+.5)/w*2-1,1-(y+.5)/h*2,tx/w*2,-ty/h*2])}
  return out}
const mounts=new Map();
export function solve(job){
  const A=ready(pics.get(job.a)),B=ready(pics.get(job.b)),{bx,bz,yaw,high}=job,n=GW*GH;let s=job.shape;
  const gridOf=s=>{const D=directions({...s,pano:A.pano}),ga=new Float32Array(n),ha=new Float32Array(n);for(let i=0;i<n;i++){sample(A,s,D[i*3],D[i*3+1],D[i*3+2]);ga[i]=sg;ha[i]=sh}return {D,ga,ha}};
  /* a camera behind a windscreen: where does it look? Found once for each series, from the point out of which everything grows */
  if(!A.pano){let m=mounts.get(job.seq);if(!m)mounts.set(job.seq,m={sum:new Map(),n:0,yaw:0,h:s.h});
    if(m.n<16&&Math.abs(yaw)<.06&&bz>4&&bz<24){const F=flow(A,B);if(F.length>14){m.n++;let low=1e9;
      for(let h=-.12;h<.36;h+=.015)for(let y=-.225;y<=.226;y+=.015){const X=-y/s.tw,Y=-h/s.th;let f=0;
        for(const [x,v,dx,dv] of F){const rx=(x-X)*s.tw,ry=(v-Y)*s.th,ax=(dx*s.tw+yaw),ay=dv*s.th,l=Math.hypot(rx,ry)||1e-4,k=(ax*rx+ay*ry)/l;f+=Math.min(.03,Math.abs(ax*ry-ay*rx)/l)+(k<0?.012:0)}
        const key=h.toFixed(3)+'|'+y.toFixed(3),v=(m.sum.get(key)||0)+f/F.length+Math.abs(y)*.004+Math.abs(h-.1)*.002;m.sum.set(key,v);if(v<low){low=v;m.h=h;m.yaw=y}}
      m.spots=F.length;m.low=low/m.n}}
    s={...s,h:m.h,yaw0:m.yaw}}
  const y0=s.yaw0||0,cy=Math.cos(y0),sy=Math.sin(y0),X=cy*bx-sy*bz,Z=sy*bx+cy*bz; /* the way driven, in the frame of the camera itself */
  const {D,ga,ha}=gridOf(s);
  /* the small turn that the compass and the road do not know */
  const v0=[0,0,0],STEP=[1,.7,2.2],PRICE=[4,4,2.2],fit=v=>{const c=Math.cos(v[2]),q=Math.sin(v[2]);return fitness(A,B,s,D,ga,ha,X*c+Z*q,Z*c-X*q,yaw+v[0],v[1])+Math.abs(v[0])*PRICE[0]+Math.abs(v[1])*PRICE[1]+Math.abs(v[2])*PRICE[2]};
  let low=fit(v0);const start=low; /* turn, tilt, and the direction in which the car really moved */
  for(const w of [.035,.0175,.009])for(let turn=0;turn<2;turn++)for(let j=0;j<3;j++){let to=0;for(const u of [-1,1]){const v=v0.slice();v[j]+=u*w*STEP[j];const f=fit(v);if(f<low-.01){low=f;to=u}}if(to)v0[j]+=to*w*STEP[j]}
  let rail=0,slope=0;
  if(A.pano&&strip(A)&&strip(B)){
    const price=v=>(Math.abs(v[0]-v0[0])*.7+Math.abs(v[2]-v0[2])*.35+Math.abs(v[1]-v0[1])*1.5+Math.abs(v[3])*.8),f=(v,fine)=>road(A,B,high,X,Z,yaw,v,fine)-price(v);
    let best=[...v0,0],top=-9;for(const g of [0,-.05,.05])for(let y=-.15;y<.151;y+=.03)for(let d=-.24;d<.241;d+=.03){const v=[v0[0]+y,v0[1],v0[2]+d,g],w=f(v);if(w>top){top=w;best=v}}
    for(const k of [.015,.0075,.004])for(let turn=0;turn<3;turn++){let moved=false;for(let j=0;j<4;j++)for(const u of [-1,1]){const v=best.slice();v[j]+=u*k;const w=f(v,k<.01);if(k===.0075&&!turn&&!j&&u<0)top=f(best,true);if(w>top+.0005){top=w;best=v;moved=true}}if(!moved)break}
    rail=road(A,B,high,X,Z,yaw,best,true);const was=job.was=road(A,B,high,X,Z,yaw,[...v0,0],true);
    /* only when the road agrees clearly, and what stands beside it does not object */
    job.now=rail;if(rail>.2&&rail>was+.03&&fit(best.slice(0,3))<low+1.6){v0[0]=best[0];v0[1]=best[1];v0[2]=best[2];slope=best[3];low=fit(v0)}else rail=-Math.abs(rail)}
  const [dy,dp,da]=v0,Xd=X*Math.cos(da)+Z*Math.sin(da),Zd=Z*Math.cos(da)-X*Math.sin(da);
  const gs=box(ga,GW,GH,1),sky=new Uint8Array(n);
  /* the sky is known by its colour and is far away */
  if(A.S)for(let i=0;i<n;i++){const x=D[i*3],y=D[i*3+1],z=D[i*3+2];let u,v;if(A.pano){u=(.5+Math.atan2(x,z)/6.2831853)*A.w;v=(.5-Math.asin(y)/3.1415927)*A.h}else{u=((x/z)/s.tw*.5+.5)*A.w;v=(.5-((y/z)-s.h)/s.th*.5)*A.h}
    let c=0;for(let q=-1;q<2;q++)for(let p=-1;p<2;p++)c+=A.S[Math.min(A.h-1,Math.max(0,(v|0)+q))*A.w+Math.min(A.w-1,Math.max(0,(u|0)+p))];sky[i]=c>5?1:0}
  /* cost of every distance in every direction */
  const C=new Float32Array(n*K),c=Math.cos(yaw+dy),q=Math.sin(yaw+dy),cp=Math.cos(dp),sp=Math.sin(dp);
  for(let i=0;i<n;i++){const dx=D[i*3],e=D[i*3+1],dz=D[i*3+2],blind=A.pano&&e<HOOD;
    const wm=modelInverse(dx,e,dz,high),road=e<-.05&&Math.abs(dx)<.24,calm=Math.abs(ha[i])<3;let pk=0;while(pk<K-1&&INV[pk]<wm)pk++;
    const low=!road&&e<-.09&&Math.abs(dx)<.34,prior=blind?6:road?(calm?2.2:1.1):low?(calm?.4:.12):calm?.42:.17,goal=road||low||blind?pk:0;/* beside the road the ground is only a guess; elsewhere far is the quiet guess: something is near only when the pictures clearly say so */
    if(sky[i]){for(let k=0;k<K;k++)C[i*K+k]=Math.min(30,k*4);continue}
    for(let k=0;k<K;k++){let v=12;
      if(!blind){const t=1/INV[k],x=dx*t-Xd,y=e*t,z=dz*t-Zd,x2=c*x-q*z,z2=q*x+c*z,y3=cp*y-sp*z2,z3=sp*y+cp*z2;v=sample(B,s,x2,y3,z3)&&!(A.pano&&y3<HOOD*Math.hypot(x2,y3,z3))?cost(ga[i],ha[i],sg,sh):12}
      C[i*K+k]=v+Math.min(goal?8:21,Math.abs(k-goal))*prior}}
  /* neighbours support each other */
  let T=C;for(let turn=0;turn<2;turn++){const F=T;T=new Float32Array(n*K);for(let r=0;r<GH;r++)for(let x=0;x<GW;x++){const i=r*GW+x,l=x?i-1:i,m=x<GW-1?i+1:i,u=r?i-GW:i,d=r<GH-1?i+GW:i,w=j=>sky[i]!==sky[j]?0:.9/(1+Math.abs(gs[i]-gs[j])/14),a=w(l),b=w(m),c=w(u),e=w(d),q=1/(1+a+b+c+e);for(let k=0;k<K;k++)T[i*K+k]=q*(F[i*K+k]+a*F[l*K+k]+b*F[m*K+k]+c*F[u*K+k]+e*F[d*K+k])}}
  const S=new Float32Array(n*K),L=new Float32Array(n*K),P1=1.5;
  for(const [ox,oy] of [[1,0],[-1,0],[0,1],[0,-1]]){
    for(let rr=0;rr<GH;rr++){const r=oy<0?GH-1-rr:rr;for(let xx=0;xx<GW;xx++){const x=ox<0?GW-1-xx:xx,i=r*GW+x,px=x-ox,py=r-oy,a=i*K;
      if(px<0||py<0||px>=GW||py>=GH){for(let k=0;k<K;k++)S[a+k]+=L[a+k]=T[a+k];continue}
      const j=(py*GW+px)*K;let m=1e9;for(let k=0;k<K;k++)if(L[j+k]<m)m=L[j+k];
      const P2=m+(sky[i]!==sky[j/K]?.5:20/(1+Math.abs(gs[i]-gs[j/K])/8)+3);
      for(let k=0;k<K;k++){let v=L[j+k];if(k&&L[j+k-1]+P1<v)v=L[j+k-1]+P1;if(k<K-1&&L[j+k+1]+P1<v)v=L[j+k+1]+P1;if(P2<v)v=P2;S[a+k]+=L[a+k]=T[a+k]+v-m}}}
  }
  let W=new Float32Array(n),sum=0,sure=new Float32Array(n);
  for(let i=0;i<n;i++){const a=i*K;let b=0;for(let k=1;k<K;k++)if(S[a+k]<S[a+b])b=k;sum+=C[a+b];sure[i]=Math.max(0,Math.min(1,(13-C[a+b])/6))*(Math.abs(ha[i])>1.2?1:.55);
    let f=0;if(b&&b<K-1){const l=S[a+b-1],m=S[a+b],r=S[a+b+1],w=l+r-2*m;f=w>1e-4?Math.max(-.5,Math.min(.5,(l-r)/(2*w))):0}
    W[i]=f<0?INV[b]+(INV[b]-INV[b-1])*f:f>0?INV[b]+(INV[b+1]-INV[b])*f:INV[b]}
  /* single wrong points go (median of nine), then the edge of the field runs into the simple road */
  const v=new Float32Array(25);for(const R of [2,1]){const M=W.slice();for(let r=0;r<GH;r++)for(let x=0;x<GW;x++){let c=0;const i=r*GW+x,y1=Math.min(GH-1,r+R),x1=Math.min(GW-1,x+R);
    for(let y=Math.max(0,r-R);y<=y1;y++)for(let z=Math.max(0,x-R);z<=x1;z++){const j=y*GW+z;if(sky[i]===sky[j]&&Math.abs(gs[i]-gs[j])<26){const w=W[j];let q=c++;while(q>0&&v[q-1]>w){v[q]=v[q-1];q--}v[q]=w}}M[i]=v[c>>1]}W=M}
  /* how far the sides stand on the whole; where the pictures do not agree, the wall simply goes on at that distance */
  const side=[-1,1].map(k=>{const v=[];for(let i=0;i<n;i++)if(sure[i]>.45&&D[i*3]*k>.22&&D[i*3]*k<.75&&Math.abs(D[i*3+1])<.35)v.push(D[i*3]*k/W[i]);v.sort((p,q)=>p-q);return v.length>50?Math.max(2.5,Math.min(40,v[v.length>>1])):13});
  for(let i=0;i<n;i++)if(sky[i])sure[i]=0;
  /* unsure spots take the distance of what stands around them; only where nothing is known does the simple road step in */
  {let a=new Float32Array(n),b=sure.slice();for(let i=0;i<n;i++)a[i]=Math.log(W[i])*sure[i];a=box(box(a,GW,GH,3),GW,GH,3);b=box(box(b,GW,GH,3),GW,GH,3);sure=box(sure,GW,GH,1);
    for(let i=0;i<n;i++)if(!sky[i]&&b[i]>.06&&Math.abs(D[i*3+1])<.9&&D[i*3+1]>-.12){const k=Math.min(1,sure[i]*2.2);W[i]=Math.exp(Math.log(W[i])*k+a[i]/b[i]*(1-k));sure[i]=Math.max(sure[i],Math.min(.5,b[i]*2.4))}}
  for(let i=0;i<n;i++){if(sky[i])continue;const dx=D[i*3],wide=Math.abs(Math.atan2(dx,D[i*3+2])),k=Math.min(1,Math.max(0,(sure[i]-.12)/.3))*Math.min(1,Math.max(.15,(1.12-wide)/.35)),e=D[i*3+1],m=e<-.09&&Math.abs(dx)<.34?modelInverse(dx,e,D[i*3+2],high,side[dx<0?0:1]):Math.min(1/30,1/side[dx<0?0:1]);W[i]=W[i]*k+m*(1-k)}
  /* the large shape: median over a window of 13 by 13 degrees. Whole walls and slopes keep their edges, single wrong patches in them do not survive */
  for(let turn=0;turn<2;turn++){const M=W.slice();for(let r=0;r<GH;r++)for(let x=0;x<GW;x++){const i=r*GW+x;if(sky[i])continue;let c=0;for(let y=-4;y<5;y+=2)for(let z=-4;z<5;z+=2){const p=r+y,q=x+z;if(p<0||q<0||p>=GH||q>=GW)continue;const j=p*GW+q;if(sky[j])continue;const w=W[j];let k=c++;while(k>0&&v[k-1]>w){v[k]=v[k-1];k--}v[k]=w}if(c>8)M[i]=v[c>>1]}W=M}
  /* a small patch that stands alone at another distance is a mistake, or a thin pole: it goes with what is around it. Only large shapes keep their own edge */
  for(const [least,jump] of [[36,.3],[150,.45]]){const part=new Int32Array(n).fill(-1),line=new Int32Array(n),size=[];
    for(let i=0;i<n;i++){if(part[i]>=0||sky[i])continue;let a=0,b=0;const id=size.length;line[b++]=i;part[i]=id;while(a<b){const j=line[a++],x=j%GW,w=Math.log(W[j]);for(const [k,ok] of [[j-1,x>0],[j+1,x<GW-1],[j-GW,j>=GW],[j+GW,j<n-GW]])if(ok&&part[k]<0&&!sky[k]&&Math.abs(Math.log(W[k])-w)<jump){part[k]=id;line[b++]=k}}size.push(b)}
    const hole=new Uint8Array(n);let left=0;for(let i=0;i<n;i++)if(!sky[i]&&size[part[i]]<least){hole[i]=1;left++}
    for(let turn=0;turn<30&&left>0&&left<n*.7;turn++){const fill=[];for(let i=0;i<n;i++)if(hole[i]){const x=i%GW;let s=0,q=0;for(const [k,ok] of [[i-1,x>0],[i+1,x<GW-1],[i-GW,i>=GW],[i+GW,i<n-GW]])if(ok&&!hole[k]&&!sky[k]){s+=Math.log(W[k]);q++}if(q)fill.push([i,Math.exp(s/q)])}if(!fill.length)break;for(const [i,w] of fill){W[i]=w;hole[i]=0;left--}}}
  /* one surface is smooth; only where the distance really jumps does the edge stay */
  for(let i=0;i<n;i++)W[i]=Math.log(W[i]);
  for(let turn=0;turn<3;turn++){const M=W.slice();for(let r=1;r<GH-1;r++)for(let x=1;x<GW-1;x++){const i=r*GW+x,a=W[i];let s=a*2,q=2;for(let y=-GW;y<=GW;y+=GW)for(let z=-1;z<2;z++){const b=W[i+y+z];if(b-a<.55&&a-b<.55&&sky[i]===sky[i+y+z]){s+=b;q++}}M[i]=s/q}W=M}
  for(let i=0;i<n;i++)W[i]=Math.exp(W[i]);
  /* the edge of something near takes a narrow strip of what is behind it along: so a gap opens in the empty sky or the far slope, and the edge itself stays whole */
  for(let turn=0;turn<2;turn++){const M=W.slice();for(let r=1;r<GH-1;r++)for(let x=1;x<GW-1;x++){const i=r*GW+x;if(turn&&!sky[i])continue;let m=W[i];for(const j of [i-1,i+1,i-GW,i+GW])if(!(turn&&sky[j]&&W[j]<.002)&&W[j]>m)m=W[j];if(m>W[i]*1.5)M[i]=m}W=M}
  for(let r=0;r<GH;r++)for(let x=0;x<GW;x++){const i=r*GW+x,e=A.pano?Math.min(1,Math.min(x,GW-1-x)/9,r/4,(GH-1-r)/3):1;if(e<1&&!sky[i])W[i]=W[i]*e+modelInverse(D[i*3],D[i*3+1],D[i*3+2],high)*(1-e)}
  /* where the camera car hides the ground nothing was seen, so nothing may stand there: plain, flat road */
  if(A.pano)for(let i=0;i<n;i++){const e=Math.asin(D[i*3+1]);let k=Math.min(1,Math.max(0,(HOOD+.1-e)/.1));if(!k||sky[i])continue;k=k*k*(3-2*k);W[i]=Math.exp(Math.log(W[i])*(1-k)+Math.log(modelInverse(D[i*3],D[i*3+1],D[i*3+2],high,40))*k)}
  return {key:job.key,W,sky,yaw:dy,pitch:dp,drift:da,side,shape:{h:s.h,yaw0:y0},mounted:mounts.get(job.seq)?.n||0,spots:mounts.get(job.seq)?.spots,miss:mounts.get(job.seq)?.low,quality:sum/n,start,low,rail,slope,was:job.was,now:job.now}
}
export const add=p=>{pics.set(p.id,p);while(pics.size>26)pics.delete(pics.keys().next().value)};
if(typeof WorkerGlobalScope!=='undefined'&&self instanceof WorkerGlobalScope)self.onmessage=e=>{const d=e.data;if(d.pic)return add(d.pic);
  try{if(!pics.has(d.a)||!pics.has(d.b))throw Error('gone');const t=performance.now(),r=solve(d);r.ms=performance.now()-t;self.postMessage(r,[r.W.buffer,r.sky.buffer])}catch(x){self.postMessage({key:d.key,bad:String(x)})}};
