/* How far away is what one sees, and how did the camera really move? From two neighbouring street photographs, in three steps:
   1. clear spots of the first picture are looked up in the second;  2. from them follows how the camera was turned and in which direction it moved
   (compass and position alone are wrong by one to three degrees: enough to make the ride step back at every hand-over);
   3. every direction of a grid is then moved along the one line on which it can lie, until both pictures agree.
   Pure sums, no page needed: runs in the worker (depth.mjs) and in the tests. */
export const GW=112,GH=64,HOOD=-.33;
export const RANGE={a0:-1.26,a1:1.26,e0:-.62,e1:.94};
export const clamp=(v,a,b)=>v<a?a:v>b?b:v,RAD=Math.PI/180;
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
/* angle of (x,y), good to a hundredth of a degree and several times quicker than Math.atan2 */
function turn(y,x){const ax=x<0?-x:x,ay=y<0?-y:y,a=ax<ay?ax/(ay+1e-12):ay/(ax+1e-12),s=a*a;let r=((-.0464964749*s+.15931422)*s-.327622764)*s*a+a;if(ay>ax)r=1.57079633-r;if(x<0)r=3.14159265-r;return y<0?-r:r}
export function box(L,w,h,rx,ry=rx){const t=new Float32Array(w*h),o=new Float32Array(w*h),nx=2*rx+1,ny=2*ry+1;
  for(let y=0;y<h;y++){let s=0;const b=y*w;for(let x=-rx;x<=rx;x++)s+=L[b+(x<0?0:x>=w?w-1:x)];for(let x=0;x<w;x++){t[b+x]=s/nx;const p=x+rx+1,q=x-rx;s+=L[b+(p>=w?w-1:p)]-L[b+(q<0?0:q)]}}
  const S=new Float32Array(w);for(let y=-ry;y<=ry;y++){const b=(y<0?0:y>=h?h-1:y)*w;for(let x=0;x<w;x++)S[x]+=t[b+x]}
  for(let y=0;y<h;y++){const b=y*w,p=Math.min(h-1,y+ry+1)*w,q=Math.max(0,y-ry)*w;for(let x=0;x<w;x++){o[b+x]=S[x]/ny;S[x]+=t[p+x]-t[q+x]}}
  return o}
/* smaller and smaller copies of a picture; px = radians for each point */
function halve(L,w,h){const W=w>>1,H=h>>1,o=new Float32Array(W*H);for(let y=0;y<H;y++)for(let x=0;x<W;x++){const i=y*2*w+x*2;o[y*W+x]=(L[i]+L[i+1]+L[i+w]+L[i+w+1])/4}return {L:o,w:W,h:H}}
export function levels(p){if(p.lv)return p.lv;const v=[{L:Float32Array.from(p.L),w:p.w,h:p.h}];while(v.at(-1).w>(p.pano?256:64))v.push(halve(v.at(-1).L,v.at(-1).w,v.at(-1).h));for(const l of v)l.px=p.pano?2*Math.PI/l.w:1.08/l.w;return p.lv=v}
const near=(p,px)=>{const v=levels(p);let b=v[0];for(const l of v)if(Math.abs(Math.log(l.px/px))<Math.abs(Math.log(b.px/px)))b=l;return b};
let U=0,V=0;
/* where a direction of its own camera lies in a picture -> U, V in points; false = outside */
function spot(p,s,l,x,y,z){
  if(p.pano){U=(.5+turn(x,z)*.15915494)*l.w-.5;V=(.5-turn(y,Math.sqrt(x*x+z*z))*.31830989)*l.h-.5;return true}
  if(z<.08)return false;U=((x/z)/s.tw*.5+.5)*l.w-.5;V=(.5-((y/z)-s.h)/s.th*.5)*l.h-.5;return U>=0&&V>=0&&U<=l.w-1&&V<=l.h-1}
function grey(p,l,u,v){const w=l.w,h=l.h;if(p.pano){if(u<0)u+=w;else if(u>=w)u-=w}const i=u|0,j=v<0?0:v>h-1.001?h-2:v|0,k=i+1>=w?(p.pano?0:i):i+1,f=u-i,g=v<0?0:v>h-1.001?1:v-j,a=j*w,b=a+w,L=l.L;return (L[a+i]*(1-f)+L[a+k]*f)*(1-g)+(L[b+i]*(1-f)+L[b+k]*f)*g}
/* the turn from the axes of the first camera to those of the second: yaw, then tilt, then roll. Row by row */
export function rotation(yaw,pitch,roll){const c=Math.cos(yaw),s=Math.sin(yaw),q=Math.cos(pitch),p=Math.sin(pitch),r=Math.cos(roll),t=Math.sin(roll);
  /* x2=c x - s z; z2=s x + c z; y3=q y - p z2; z3=p y + q z2; x4=r x2 - t y3; y4=t x2 + r y3 */
  const Y=[-p*s,q,-p*c],X=[c,0,-s];return [X[0]*r-Y[0]*t,X[1]*r-Y[1]*t,X[2]*r-Y[2]*t,X[0]*t+Y[0]*r,X[1]*t+Y[1]*r,X[2]*t+Y[2]*r,q*s,p,q*c]}

/* 1. clear spots: in each piece of the picture the one with the most structure in both directions */
function spots(A,s){const l=near(A,.0123),{w,h,L}=l,out=[],cell=Math.max(4,Math.round((A.pano?.085:.058)/l.px));
  const x0=A.pano?Math.round(w*(.5-80/360)):3,x1=A.pano?Math.round(w*(.5+80/360)):w-4,y0=A.pano?Math.round(h*(.5-42/180)):3,y1=A.pano?Math.round(h*(.5+17/180)):h-4;
  for(let cy=y0;cy<y1;cy+=cell)for(let cx=x0;cx<x1;cx+=cell){let best=9,bx=-1,by=0;for(let y=cy;y<Math.min(y1,cy+cell);y++)for(let x=cx;x<Math.min(x1,cx+cell);x++){if(x<2||y<2||x>w-3||y>h-3)continue;const i=y*w+x;let gx=0,gy=0;for(let v=-w;v<=w;v+=w)for(let u=-1;u<2;u++){const j=i+v+u,p=L[j+1]-L[j-1],q=L[j+w]-L[j-w];gx+=p<0?-p:p;gy+=q<0?-q:q}const g=gx<gy?gx:gy;if(g>best*9){best=g/9;bx=x;by=y}}
    if(bx<0)continue;let x,y,z;if(A.pano){const a=((bx+.5)/w-.5)*2*Math.PI,e=(.5-(by+.5)/h)*Math.PI;x=Math.sin(a)*Math.cos(e);y=Math.sin(e);z=Math.cos(a)*Math.cos(e)}else{x=((bx+.5)/w*2-1)*s.tw;y=s.h+(1-(by+.5)/h*2)*s.th;z=1;const q=Math.hypot(x,y,z);x/=q;y/=q;z/=q}out.push([x,y,z])}
  return out}
const SPREAD=[];for(let v=-3;v<4;v++)for(let u=-3;u<4;u++)if((u+v)%2===0)SPREAD.push([u,v]);const NS=SPREAD.length;
const uu=new Float32Array(NS),vv=new Float32Array(NS),tt=new Float32Array(NS);
/* looks for one spot: along its line (steps of distance) and a little beside it (reach, in steps). -> direction in the second camera, or null */
function look(A,B,s,a,T,R,px,reach,wide,ks){
  const la=near(A,px),lb=near(B,px),[x,y,z]=a,l=Math.hypot(x,z)||1e-6,rx=z/l,rz=-x/l,ux=-x*y/l,uy=l,uz=-z*y/l,st=px*1.15;let sm=0,ss=0;
  for(let n=0;n<NS;n++){const [u,v]=SPREAD[n];if(!spot(A,s,la,x+(rx*u+ux*v)*st,y+uy*v*st,z+(rz*u+uz*v)*st))return null;const g=grey(A,la,U,V);tt[n]=g;sm+=g;ss+=g*g}
  const va=Math.sqrt(Math.max(0,ss-sm*sm/NS));if(va<NS*.55)return null;sm/=NS;
  let top=-1,next=-1,tu=0,tv=0,tk=0;
  for(let k=0;k<ks.length;k++){const w=ks[k];let ok=true;
    for(let n=0;n<NS;n++){const [u,v]=SPREAD[n],X=x+(rx*u+ux*v)*st-T[0]*w,Y=y+uy*v*st-T[1]*w,Z=z+(rz*u+uz*v)*st-T[2]*w;if(!spot(B,s,lb,R[0]*X+R[1]*Y+R[2]*Z,R[3]*X+R[4]*Y+R[5]*Z,R[6]*X+R[7]*Y+R[8]*Z)){ok=false;break}uu[n]=U;vv[n]=V}
    if(!ok)continue;const sidew=wide&&k<ks.length*.5?wide:0;
    for(let q=-reach;q<=reach;q++)for(let p=-sidew;p<=sidew;p++){let b1=0,bb=0,ab=0;for(let n=0;n<NS;n++){const g=grey(B,lb,uu[n]+p,vv[n]+q);b1+=g;bb+=g*g;ab+=g*tt[n]}const r=(ab-b1*sm)/(va*Math.sqrt(Math.max(1,bb-b1*b1/NS)));
      const cu=uu[NS>>1]+p,cv=vv[NS>>1]+q;if(r>top){if(Math.abs(cu-tu)+Math.abs(cv-tv)>3.6)next=top;top=r;tu=cu;tv=cv;tk=k}else if(r>next&&Math.abs(cu-tu)+Math.abs(cv-tv)>3.6)next=r}}
  if(top<.78||top-next<(px>.01?.012:.03))return null;
  let bx,by,bz;if(B.pano){const e=(.5-(tv+.5)/lb.h)*Math.PI,g=((tu+.5)/lb.w-.5)*2*Math.PI;bx=Math.sin(g)*Math.cos(e);by=Math.sin(e);bz=Math.cos(g)*Math.cos(e)}else{bx=((tu+.5)/lb.w*2-1)*s.tw;by=s.h+(1-(tv+.5)/lb.h*2)*s.th;bz=1;const q=Math.hypot(bx,by,bz);bx/=q;by/=q;bz/=q}
  return [x,y,z,bx,by,bz,ks[tk],top]}
/* 2. how the camera turned and moved, so that every spot lies on its line. v = [yaw, tilt, roll, direction driven, climb], all as small angles added to what compass and map say */
const LOOSE=[.05,.035,.022,.11,.05];
function misses(M,v,yaw,X,Z,out){const R=rotation(yaw+v[0],v[1],v[2]),l=Math.hypot(X,Z)||1,c=Math.cos(v[3]),q=Math.sin(v[3]),tx=(X*c+Z*q)/l*Math.cos(v[4]),ty=Math.sin(v[4]),tz=(Z*c-X*q)/l*Math.cos(v[4]);
  for(let i=0;i<M.length;i++){const m=M[i],bx=R[0]*m[3]+R[3]*m[4]+R[6]*m[5],by=R[1]*m[3]+R[4]*m[4]+R[7]*m[5],bz=R[2]*m[3]+R[5]*m[4]+R[8]*m[5];
    const nx=ty*m[2]-tz*m[1],ny=tz*m[0]-tx*m[2],nz=tx*m[1]-ty*m[0],n=Math.hypot(nx,ny,nz);
    /* close to where one drives to, a spot hardly moves: there only the turn counts */
    const e=(bx*nx+by*ny+bz*nz)/Math.max(n,.12);out[i]=e}
  return out}
function pose(M,yaw,X,Z,v,c0,hold=LOOSE,turns=12){const n=M.length,e=new Float32Array(n),d=[0,1,2,3,4].map(()=>new Float32Array(n)),s=.0045;v=v.slice();
  for(let t=0;t<turns;t++){misses(M,v,yaw,X,Z,e);const sc=Math.max(s,1.6*[...e].map(Math.abs).sort((a,b)=>a-b)[n>>1]);for(let j=0;j<5;j++){const w=v.slice();w[j]+=1e-4;misses(M,w,yaw,X,Z,d[j]);for(let i=0;i<n;i++)d[j][i]=(d[j][i]-e[i])/1e-4}
    const H=Array.from({length:5},()=>new Float64Array(6));for(let i=0;i<n;i++){const q=e[i]/sc,w=1/(1+q*q)**2/(s*s);for(let a=0;a<5;a++){for(let b=0;b<5;b++)H[a][b]+=w*d[a][i]*d[b][i];H[a][5]-=w*d[a][i]*e[i]}}
    for(let a=0;a<5;a++){const p=2.5/hold[a]**2;H[a][a]+=p;H[a][5]-=p*(v[a]-c0[a])}
    for(let a=0;a<5;a++){let p=a;for(let b=a+1;b<5;b++)if(Math.abs(H[b][a])>Math.abs(H[p][a]))p=b;[H[a],H[p]]=[H[p],H[a]];for(let b=0;b<5;b++)if(b!==a){const f=H[b][a]/H[a][a];for(let c=a;c<6;c++)H[b][c]-=f*H[a][c]}}
    let far=0;for(let a=0;a<5;a++){const x=clamp(H[a][5]/H[a][a],-.05,.05);v[a]=clamp(v[a]+x,c0[a]-2.6*hold[a],c0[a]+2.6*hold[a]);far=Math.max(far,Math.abs(x))}if(far<1e-4)break}
  misses(M,v,yaw,X,Z,e);let good=0;for(let i=0;i<n;i++)if(Math.abs(e[i])<.012)good++;return {v,good,share:good/n,e}}
/* 0. a camera behind a windscreen: its direction is known only from the road. The two pictures as a whole say how far it was really turned; what is far away decides */
export function glance(A,B,s,yaw){const la=near(A,.0169),lb=near(B,.0169),{w,h}=la,H=Math.round(h*.62),ma=box(la.L,w,h,4),mb=box(lb.L,w,h,4),a=new Float32Array(w*h),b=new Float32Array(w*h);for(let i=0;i<a.length;i++){a[i]=la.L[i]-ma[i];b[i]=lb.L[i]-mb[i]}
  const px=2*s.tw/w;let best=-1,U0=0,V0=0,none=0;const c=w/2,m=h*.5;for(const z of [1,1.07,1.15])for(let q=-3;q<=3;q++)for(let p=-22;p<=22;p++){let ab=0,aa=0,bb=0,n=0;for(let y=1;y<H;y+=2)for(let x=1;x<w;x+=2){const u=Math.round(c+(x-c)*z+p),v=Math.round(m+(y-m)*z+q);if(u<0||v<0||u>=w||v>=H)continue;const g=a[y*w+x],k=b[v*w+u];ab+=g*k;aa+=g*g;bb+=k*k;n++}if(n<w*H*.12)continue;const r=ab/Math.sqrt(aa*bb+1)*(1-.007*Math.abs(p+yaw/px*.6)-.035*Math.abs(q));if(z===1&&!p&&!q)none=r;if(r>best){best=r;U0=p;V0=q}}
  if(best<.28)return [0,0,0,0,0];return [clamp(-Math.atan(U0*px)-yaw,-.3,.3),clamp(-V0*px,-.12,.12),0,0,0]}
const WS=[.0008,.003,.0065,.011,.017,.024,.033,.044,.058,.075,.097,.125,.16,.21];
export function motion(A,B,s,yaw,X,Z,start=[0,0,0,0,0]){
  const S=spots(A,s),L=Math.hypot(X,Z);let v=start,best=null;
  const dir=v=>{const c=Math.cos(v[3]),q=Math.sin(v[3]),k=Math.cos(v[4]);return [(X*c+Z*q)*k,Math.sin(v[4])*L,(Z*c-X*q)*k]};
  for(const [px,reach,wide,ks] of A.pano?[[.0245,2,2,WS],[.0123,2,1,WS],[.0061,2,1,null]]:[[.0169,3,3,WS],[.0085,2,2,WS],[.0042,2,1,null]]){const T=dir(v),R=rotation(yaw+v[0],v[1],v[2]),M=[];
    for(let i=0;i<S.length;i++){const a=S[i],k=ks||(a.k==null?null:[-.14,-.07,0,.07,.14].map(q=>a.k*(1+q)+(q>0?.0006:0)));if(!k)continue;const m=look(A,B,s,a,T,R,px,reach,ks?wide:wide,k);if(m){a.k=m[6];M.push(m)}}
    if(M.length<14)break;const p=pose(M,yaw,X,Z,v,start);v=p.v;best={...p,n:M.length,of:S.length,M}}
  const T=dir(v),R=rotation(yaw+v[0],v[1],v[2]);return best?{...best,T,R,sure:known(best.M,best.e,R,T)}:{v:start,good:0,share:0,n:0,of:S.length,T,R,sure:[]}}
/* spots found in both pictures and lying on their line: there the distance is certain. [direction, inverse distance, angle from the way] */
function known(M,e,R,T){const L=Math.hypot(...T),out=[];for(let i=0;i<M.length;i++){if(Math.abs(e[i])>.009)continue;const m=M[i],bx=R[0]*m[3]+R[3]*m[4]+R[6]*m[5],by=R[1]*m[3]+R[4]*m[4]+R[7]*m[5],bz=R[2]*m[3]+R[5]*m[4]+R[8]*m[5];
    const pa=Math.acos(clamp((m[0]*T[0]+m[1]*T[1]+m[2]*T[2])/L,-1,1)),pb=Math.acos(clamp((bx*T[0]+by*T[1]+bz*T[2])/L,-1,1)),d=pb-pa;if(pa<.05||pb>2.9)continue;const w=Math.sin(d)/(L*Math.sin(pb));if(w>.45||w<-.004)continue;out.push([m[0],m[1],m[2],Math.max(w,.0012),pa,pb])}return out}
/* where a direction lies in the grid */
export function cell(shape,x,y,z){if(shape.pano)return [(Math.atan2(x,z)-RANGE.a0)/(RANGE.a1-RANGE.a0)*(GW-1),(Math.atan2(y,Math.hypot(x,z))-RANGE.e1)/(RANGE.e0-RANGE.e1)*(GH-1)];return [(x/z/shape.tw+1)/2*(GW-1),(1-(y/z-shape.h)/shape.th)/2*(GH-1)]}
const at=(W,c,r)=>{const x=clamp(c,0,GW-1.001),y=clamp(r,0,GH-1.001),i=(y|0)*GW+(x|0),f=x%1,g=y%1;return (W[i]*(1-f)+W[i+1]*f)*(1-g)+(W[i+GW]*(1-f)+W[i+GW+1]*f)*g};
/* the shape is drawn to the spots that are certain; a spot speaks for what lies close by and at a similar distance */
export function anchor(W,sky,shape,sure){const R=GW/17,r=Math.ceil(R*2),N=GW*GH;for(let turn=0;turn<2;turn++){const a=new Float32Array(N),b=new Float32Array(N),P=[];
    for(const p of sure){const [c,q]=cell(shape,p[0],p[1],p[2]);if(!(c>=0&&q>=0&&c<=GW-1&&q<=GH-1))continue;const w=at(W,c,q);P.push([c,q,Math.log(w),clamp(Math.log(p[3]/w),-1.6,1.6)])}
    /* one spot alone may be wrong: what its neighbours at the same distance say counts more */
    const D=P.map(p=>{const v=[];for(const o of P)if((o[0]-p[0])**2+(o[1]-p[1])**2<R*R*3&&Math.abs(o[2]-p[2])<.5)v.push(o[3]);v.sort((a,b)=>a-b);const m=v[v.length>>1];return v.length<3?p[3]*.5:Math.abs(p[3]-m)>.4?null:m*.7+p[3]*.3});
    for(let k=0;k<P.length;k++){const d=D[k];if(d==null)continue;const [c,q,l]=P[k];
      for(let y=Math.max(0,Math.ceil(q-r));y<=Math.min(GH-1,q+r);y++)for(let x=Math.max(0,Math.ceil(c-r));x<=Math.min(GW-1,c+r);x++){const i=y*GW+x;if(sky[i])continue;const e=Math.log(W[i])-l,k=Math.exp(-((x-c)**2+(y-q)**2)/(R*R)-e*e*4);a[i]+=k*d;b[i]+=k}}
    for(let i=0;i<N;i++)if(b[i]>.01)W[i]*=Math.exp(a[i]/(b[i]+.12))}return W}
/* what the eye will see half way between the two, in metres of travel: + = the ride seems to leap ahead when the next picture takes over, - = it seems to step back */
export function steps(W,shape,sure,L,t=.5){const out=[];for(const p of sure){if(p[4]<.09)continue;const [c,q]=cell(shape,p[0],p[1],p[2]);if(!(c>=1&&q>=1&&c<=GW-2&&q<=GH-2))continue;const w=Math.max(at(W,c,q),1e-4),g=w=>Math.atan2(Math.sin(p[4]),Math.cos(p[4])-t*L*w),rate=Math.sin(g(p[3]))**2*p[3]/Math.sin(p[4]);out.push([g(p[3])-g(w),rate])}if(!out.length)return out;const mean=out.map(o=>o[1]).sort((a,b)=>a-b)[out.length>>1];return out.map(o=>o[0]/Math.max(o[1],mean*.6,.0008)).sort((a,b)=>a-b)}

/* 3. the distance in every direction. The steps are parts of the way between the two cameras: 1/distance = step / way. So one step moves the picture by one to three degrees, near or far */
const table=(first,grow,end)=>{const v=[.0012*14];let a=v[0],d=first;while(a<end){a+=d;v.push(a);d*=grow}return Float32Array.from(v)};
const ROUND=table(.015,1.05,3.1),FLAT=table(.009,1.05,1.9);
export function sweep(A,B,s,D,m,yaw,high,slope=0){
  const n=GW*GH,la=near(A,.0123),lb=near(B,.0123),T=m.T,L=Math.hypot(T[0],T[1],T[2]),v=m.v,R=rotation(yaw+v[0],v[1],v[2]),E=A.pano?ROUND:FLAT,K=E.length;
  const ga=new Float32Array(n),phi=new Float32Array(n),seen=new Uint8Array(n);
  for(let i=0;i<n;i++){const x=D[i*3],y=D[i*3+1],z=D[i*3+2];if(spot(A,s,la,x,y,z))ga[i]=grey(A,la,U,V);phi[i]=Math.acos(clamp((x*T[0]+y*T[1]+z*T[2])/L,-1,1));seen[i]=A.pano&&y<HOOD?0:1}
  /* the sky is known by its colour and is far away */
  const sky=new Uint8Array(n);if(A.S)for(let i=0;i<n;i++){const x=D[i*3],y=D[i*3+1],z=D[i*3+2],q=A.sk;let u,w;const W=q?q.w:A.w,H=q?q.h:A.h;if(A.pano){u=(.5+Math.atan2(x,z)/6.2831853)*W;w=(.5-Math.asin(y)/3.1415927)*H}else{u=((x/z)/s.tw*.5+.5)*W;w=(.5-((y/z)-s.h)/s.th*.5)*H}
    let c=0;for(let q=-1;q<2;q++)for(let p=-1;p<2;p++)c+=A.S[clamp((w|0)+q,0,H-1)*W+clamp((u|0)+p,0,W-1)];sky[i]=c>5?1:0}
  const aa=new Float32Array(n);for(let i=0;i<n;i++)aa[i]=ga[i]*ga[i];const WIN=[2,5].map(r=>{const m=box(ga,GW,GH,r),q=box(aa,GW,GH,r),v=new Float32Array(n);for(let i=0;i<n;i++)v[i]=Math.max(0,q[i]-m[i]*m[i]);return {r,m,v}}),va=WIN[0].v,ma=WIN[0].m;
  /* where the plain road lies, as a step */
  const plane=new Float32Array(n),pk=new Float32Array(n);
  for(let i=0;i<n;i++){const w=(slope*D[i*3+2]-D[i*3+1])/high;plane[i]=w;const q=w*L;let k=0;while(k<K-1&&E[k+1]<q)k++;pk[i]=q<=E[0]?0:q>=E[K-1]?K-1:k+(q-E[k])/(E[k+1]-E[k])}
  const C=new Float32Array(n*K),gb=new Float32Array(n),ab=new Float32Array(n),b2=new Float32Array(n),ok=new Uint8Array(n);
  for(let k=0;k<K;k++){const e=E[k]/L,tx=T[0]*e,ty=T[1]*e,tz=T[2]*e;
    for(let i=0;i<n;i++){const X=D[i*3]-tx,Y=D[i*3+1]-ty,Z=D[i*3+2]-tz;ok[i]=0;
      const by=R[3]*X+R[4]*Y+R[5]*Z,bx=R[0]*X+R[1]*Y+R[2]*Z,bz=R[6]*X+R[7]*Y+R[8]*Z;if(seen[i]&&spot(B,s,lb,bx,by,bz)&&!(B.pano&&by<HOOD*Math.sqrt(X*X+Y*Y+Z*Z))){gb[i]=grey(B,lb,U,V);ok[i]=1}else gb[i]=ga[i]*.2+ma[i]*.8;ab[i]=ga[i]*gb[i];b2[i]=gb[i]*gb[i]}
    for(const {r,m,v} of WIN){const mb=box(gb,GW,GH,r),sb=box(b2,GW,GH,r),sab=box(ab,GW,GH,r),part=r>2?.45:.55;
      for(let i=0;i<n;i++){const vb=sb[i]-mb[i]*mb[i],q=(sab[i]-m[i]*mb[i])/Math.sqrt((v[i]+9)*((vb>0?vb:0)+9)),d=m[i]-mb[i];/* unlike brightness counts a little too */C[i*K+k]+=ok[i]?part*((1-q)*11+Math.min(3,(d<0?-d:d)*.07)):part*9.5}}}
  /* what one expects, very softly: the road where the road is, else far rather than near */
  for(let i=0;i<n;i++){const y=D[i*3+1],x=D[i*3],w=plane[i],side=w>0?Math.abs(x)/w:99,road=y<-.03&&side<4.2,low=y<-.07&&side<9,bare=va[i]<16?1:0,a=i*K;
    if(sky[i]){for(let k=0;k<K;k++)C[a+k]=Math.min(30,k*4);continue}
    if(!seen[i]){for(let k=0;k<K;k++)C[a+k]=Math.min(40,Math.abs(k-pk[i])*6);continue}
    const goal=road||low?pk[i]:0,price=road?(bare?1.2:.55):low?.16:bare?.10:.05,most=road?7:low?3:2;for(let k=0;k<K;k++)C[a+k]+=Math.min(most,Math.abs(k-goal)*price)}
  /* neighbours support each other, along four lines */
  const S=new Float32Array(n*K),Q=new Float32Array(n*K),P1=1.1;
  for(const [ox,oy] of [[1,0],[-1,0],[0,1],[0,-1]]){
    for(let rr=0;rr<GH;rr++){const r=oy<0?GH-1-rr:rr;for(let xx=0;xx<GW;xx++){const x=ox<0?GW-1-xx:xx,i=r*GW+x,px=x-ox,py=r-oy,a=i*K;
      if(px<0||py<0||px>=GW||py>=GH){for(let k=0;k<K;k++)S[a+k]+=Q[a+k]=C[a+k];continue}
      const j=(py*GW+px)*K;let m0=1e9;for(let k=0;k<K;k++)if(Q[j+k]<m0)m0=Q[j+k];
      const g=ga[i]-ga[j/K],P2=m0+(sky[i]!==sky[j/K]?.4:12/(1+(g<0?-g:g)/9)+2.6);
      for(let k=0;k<K;k++){let v=Q[j+k];if(k&&Q[j+k-1]+P1<v)v=Q[j+k-1]+P1;if(k<K-1&&Q[j+k+1]+P1<v)v=Q[j+k+1]+P1;if(P2<v)v=P2;S[a+k]+=Q[a+k]=C[a+k]+v-m0}}}}
  const F=new Float32Array(n),sure=new Float32Array(n);let sum=0,cnt=0;
  for(let i=0;i<n;i++){const a=i*K;let b=0;for(let k=1;k<K;k++)if(S[a+k]<S[a+b])b=k;let f=0;if(b&&b<K-1){const l=S[a+b-1],m0=S[a+b],r=S[a+b+1],w=l+r-2*m0;f=w>1e-4?clamp((l-r)/(2*w),-.5,.5):0}F[i]=f<0?E[b]+(E[b]-E[b-1])*f:f>0?E[b]+(E[b+1]-E[b])*f:E[b];
    const c=C[a+b];sure[i]=sky[i]?0:!seen[i]?1:clamp((6.4-c)/3.2,0,1)*clamp(va[i]/14,.15,1);if(seen[i]&&!sky[i]&&va[i]>25){sum+=Math.min(12,c);cnt++}}
  return {F,sky,sure,seen,phi,plane,L,cost:cnt?sum/cnt:12,ga}}
/* from steps to a smooth shape */
export function distances(w,D,high,pano,slope=0){
  const n=GW*GH,{F,sky,sure,seen,phi,L,ga,plane}=w;let f=F;
  /* single wrong points go: median of nine among what looks alike */
  const v=new Float32Array(9);for(let turn=0;turn<2;turn++){const M=f.slice();for(let r=0;r<GH;r++)for(let x=0;x<GW;x++){const i=r*GW+x;if(sky[i]||!seen[i])continue;let c=0;for(let y=Math.max(0,r-1);y<=Math.min(GH-1,r+1);y++)for(let z=Math.max(0,x-1);z<=Math.min(GW-1,x+1);z++){const j=y*GW+z;if(sky[j])continue;const q=f[j];let k=c++;while(k>0&&v[k-1]>q){v[k]=v[k-1];k--}v[k]=q}M[i]=v[c>>1]}f=M}
  let W=new Float32Array(n);const least=1/220;
  for(let i=0;i<n;i++){if(sky[i]){W[i]=.0012;continue}if(!seen[i]){W[i]=Math.max(plane[i],least);continue}W[i]=clamp(f[i]/L,least,.42)}
  /* close to the point one drives to, distance cannot be read: it comes from around */
  for(let i=0;i<n;i++)if(!sky[i]&&seen[i])sure[i]*=clamp((phi[i]-.03)/.07,.02,1);
  /* unsure spots take the distance of what stands around them */
  {const e=box(sure,GW,GH,1),a=new Float32Array(n);for(let i=0;i<n;i++)a[i]=Math.log(W[i])*e[i];let A3=box(box(a,GW,GH,3),GW,GH,3),B3=box(box(e,GW,GH,3),GW,GH,3);
    for(let i=0;i<n;i++)if(!sky[i]&&seen[i]){const k=Math.min(1,e[i]*2.4);if(B3[i]>.03){const y=D[i*3+1],road=plane[i]>0&&y<-.05&&Math.abs(D[i*3])/plane[i]<5;const m=road?Math.log(Math.max(plane[i],least)):A3[i]/B3[i];W[i]=Math.exp(Math.log(W[i])*k+m*(1-k))}else W[i]=W[i]*k+modelInverse(D[i*3],D[i*3+1],D[i*3+2],high)*(1-k)}}
  /* the large shape: median over a window of about 13 degrees. Whole walls and slopes keep their edges, single wrong patches in them do not survive */
  {const q=new Float32Array(25);for(let turn=0;turn<2;turn++){const M=W.slice(),R=turn?4:5,s=turn?2:2.5;for(let r=0;r<GH;r++)for(let x=0;x<GW;x++){const i=r*GW+x;if(sky[i]||!seen[i])continue;let c=0;for(let v=-2;v<3;v++)for(let u=-2;u<3;u++){const y=r+Math.round(v*s),z=x+Math.round(u*s);if(y<0||z<0||y>=GH||z>=GW)continue;const j=y*GW+z;if(sky[j])continue;const w=W[j];let k=c++;while(k>0&&q[k-1]>w){q[k]=q[k-1];k--}q[k]=w}if(c>8)M[i]=q[c>>1]}W=M}}
  /* a small patch that stands alone at another distance is a mistake, or a thin pole: it goes with what is around it */
  for(const [small,jump] of [[44,.3],[180,.45]]){const part=new Int32Array(n).fill(-1),line=new Int32Array(n),size=[];
    for(let i=0;i<n;i++){if(part[i]>=0||sky[i])continue;let a=0,b=0;const id=size.length;line[b++]=i;part[i]=id;while(a<b){const j=line[a++],x=j%GW,w=Math.log(W[j]);for(const [k,ok] of [[j-1,x>0],[j+1,x<GW-1],[j-GW,j>=GW],[j+GW,j<n-GW]])if(ok&&part[k]<0&&!sky[k]&&Math.abs(Math.log(W[k])-w)<jump){part[k]=id;line[b++]=k}}size.push(b)}
    const hole=new Uint8Array(n);let left=0;for(let i=0;i<n;i++)if(!sky[i]&&size[part[i]]<small){hole[i]=1;left++}
    for(let turn=0;turn<20&&left>0&&left<n*.7;turn++){const fill=[];for(let i=0;i<n;i++)if(hole[i]){const x=i%GW;let s=0,q=0;for(const [k,ok] of [[i-1,x>0],[i+1,x<GW-1],[i-GW,i>=GW],[i+GW,i<n-GW]])if(ok&&!hole[k]&&!sky[k]){s+=Math.log(W[k]);q++}if(q)fill.push([i,Math.exp(s/q)])}if(!fill.length)break;for(const [i,w] of fill){W[i]=w;hole[i]=0;left--}}}
  /* one surface is smooth; where the distance really jumps the edge stays */
  for(let i=0;i<n;i++)W[i]=Math.log(W[i]);
  for(let turn=0;turn<3;turn++){const M=W.slice();for(let r=1;r<GH-1;r++)for(let x=1;x<GW-1;x++){const i=r*GW+x,a=W[i];let s=a*2,q=2;for(let y=-GW;y<=GW;y+=GW)for(let z=-1;z<2;z++){const b=W[i+y+z];if(b-a<.5&&a-b<.5&&sky[i]===sky[i+y+z]){s+=b;q++}}M[i]=s/q}W=M}
  for(let i=0;i<n;i++)W[i]=Math.exp(W[i]);
  /* the edge of something near takes a narrow strip of what is behind it along: so a gap opens in the empty sky or the far slope, and the edge itself stays whole */
  for(let turn=0;turn<2;turn++){const M=W.slice();for(let r=1;r<GH-1;r++)for(let x=1;x<GW-1;x++){const i=r*GW+x;if(turn&&!sky[i])continue;let m=W[i];for(const j of [i-1,i+1,i-GW,i+GW])if(!(turn&&sky[j]&&W[j]<.002)&&W[j]>m)m=W[j];if(m>W[i]*1.5)M[i]=m}W=M}
  /* at the edge of the field: the simple road */
  for(let r=0;r<GH;r++)for(let x=0;x<GW;x++){const i=r*GW+x,e=pano?Math.min(1,Math.min(x,GW-1-x)/12,r/5):1;if(e<1&&!sky[i])W[i]=W[i]*e+modelInverse(D[i*3],D[i*3+1],D[i*3+2],high)*(1-e)}
  /* where the camera car hides the ground nothing was seen, so nothing may stand there: plain, flat road */
  if(pano)for(let i=0;i<n;i++){const e=Math.asin(D[i*3+1]);let k=clamp((HOOD+.1-e)/.1,0,1);if(!k||sky[i])continue;k=k*k*(3-2*k);W[i]=Math.exp(Math.log(W[i])*(1-k)+Math.log(modelInverse(D[i*3],D[i*3+1],D[i*3+2],high,40))*k)}
  return W}
