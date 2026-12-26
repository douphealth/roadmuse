/* The worker for the shape of the roadside. The sums are in shape.mjs. Pictures come straight from the worker that loads them (pictures.mjs), so the page itself is never held up.
   For each two neighbours it returns the inverse distance (1/m) in GW x GH directions as seen from the first picture, how the second camera was really turned (R) and moved (T),
   and how far the ride would seem to step back at the hand-over (back, in metres): chain.mjs makes the hand-over as long as that needs. */
import {GW,GH,HOOD,directions,modelInverse,motion,glance,sweep,distances,anchor,steps,rotation,clamp} from './shape.mjs';
export {GW,GH,HOOD,directions,modelInverse};
const pics=new Map(),mounts=new Map(),grids=new Map();
const middle=a=>{const s=[...a].sort((x,y)=>x-y);return s[s.length>>1]};
const grid=s=>{const key=s.pano?'o':s.h.toFixed(4)+'|'+s.th.toFixed(3);let D=grids.get(key);if(!D){grids.set(key,D=directions(s));if(grids.size>4)grids.delete(grids.keys().next().value)}return D};
export function solve(job){
  const A=pics.get(job.a),B=pics.get(job.b),{bx,bz,yaw,high}=job;let s={...job.shape,pano:A.pano};
  /* a camera behind a windscreen: where does it look? Everything in the picture flows out of the point one drives to. The middle of what the pairs of a series say */
  let m=null;if(!A.pano){m=mounts.get(job.seq);if(!m)mounts.set(job.seq,m={h:s.h,yaw:0,hs:[],ys:[]});s={...s,h:m.h,yaw0:m.yaw}}
  const y0=s.yaw0||0,cy=Math.cos(y0),sy=Math.sin(y0),X=cy*bx-sy*bz,Z=sy*bx+cy*bz,L=Math.hypot(X,Z); /* the way driven, in the frame of the camera itself */
  let M=motion(A,B,s,yaw,X,Z,A.pano?[0,0,0,0,0]:glance(A,B,s,yaw));if(!A.pano&&M.good<14){const Q=[M,motion(A,B,s,yaw,X,Z,[0,0,0,0,0]),motion(A,B,s,yaw,X,Z,[-yaw,0,0,0,0])];M=Q.reduce((a,b)=>b.good>a.good?b:a)}
  if(m&&M.good>24&&M.share>.5&&Math.abs(yaw)<.12){m.hs.push(s.h-Math.tan(M.v[4]));m.ys.push(y0-M.v[3]);if(m.hs.length>21){m.hs.shift();m.ys.shift()}}
  const D=grid(s),w=sweep(A,B,s,D,M,yaw,high),W=anchor(distances(w,D,high,A.pano),w.sky,s,M.sure);
  if(m&&m.hs.length>2){m.h=clamp(middle(m.hs),-.2,.45);m.yaw=clamp(middle(m.ys),-.3,.3)}
  const trust=clamp((M.share-.25)/.25,0,1)*clamp((M.good-7)/9,0,1)*clamp((10.4-w.cost)/1.6,0,1);
  /* where the pictures do not explain each other: the simple road, and what stands beside it rather too far than too near. Too far, the ride leaps a little; too near, it would step back */
  const N=GW*GH;if(trust<1)for(let i=0;i<N;i++)if(!w.sky[i])W[i]=Math.exp(Math.log(W[i])*trust+Math.log(modelInverse(D[i*3],D[i*3+1],D[i*3+2],high,17,240))*(1-trust));
  const v=M.v.map((x,i)=>i<3&&!A.pano?x:x*trust),R=rotation(yaw+v[0],v[1],v[2]),c=Math.cos(v[3]),q=Math.sin(v[3]),k=Math.cos(v[4]),T=[(X*c+Z*q)*k,Math.sin(v[4])*L,(Z*c-X*q)*k];
  let st=steps(W,s,M.sure,L),back=L*.16,mid=0;
  if(st.length>7){for(let n=0;n<4&&st[Math.floor(st.length*.3)]<-.35;n++){for(let i=0;i<N;i++){const g=D[i*3+1]<-.03?W[i]*high/-D[i*3+1]:9;/* the road itself stays */if(!w.sky[i]&&(g>1.15||g<.85))W[i]*=.92}st=steps(W,s,M.sure,L)}back=Math.max(0,-st[Math.floor(st.length*.2)]);mid=st[st.length>>1]}
  return {key:job.key,W,sky:w.sky,R,T,turn:v,yaw:M.v[0],pitch:M.v[1],roll:M.v[2],drift:M.v[3],climb:M.v[4],shape:{h:s.h,yaw0:y0},mounted:m?m.hs.length:0,to:m?{h:m.h,yaw0:m.yaw}:null,quality:w.cost,trust,share:M.share,good:M.good,back,mid}
}
const waiting=[];
export const add=p=>{pics.delete(p.id);pics.set(p.id,p);while(pics.size>14)pics.delete(pics.keys().next().value)};
if(typeof WorkerGlobalScope!=='undefined'&&self instanceof WorkerGlobalScope){
  /* one pair at a time, the one needed next first; between two pairs new pictures and orders are heard */
  let busy=false;const go=()=>{if(busy)return;let k=-1;for(let i=0;i<waiting.length;i++)if(pics.has(waiting[i].a)&&pics.has(waiting[i].b)&&(k<0||waiting[i].at<waiting[k].at))k=i;if(k<0)return;busy=true;const d=waiting.splice(k,1)[0];
    setTimeout(()=>{try{const t=performance.now(),r=solve(d);r.ms=performance.now()-t;self.postMessage(r,[r.W.buffer,r.sky.buffer])}catch(x){self.postMessage({key:d.key,bad:String(x)})}busy=false;go()},0)};
  const hear=e=>{const d=e.data;if(d.port){d.port.onmessage=hear;return}if(d.pic){add(d.pic);go();return}if(d.drop!=null){for(let i=waiting.length;i--;)if(waiting[i].at<d.drop)self.postMessage({key:waiting.splice(i,1)[0].key,bad:'late'});return}waiting.push(d);go()};self.onmessage=hear}
