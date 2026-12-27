// The road does not begin at the start: behind the vehicle (mirrors!) and beyond the finish it goes on for some 150 m,
// along the real road of the map where there is one, else a short straight piece.
import {decode} from './town.mjs';
import {clamp} from './util.mjs';
const ROAD=/^(motorway|trunk|primary|secondary|tertiary|minor|service|track|raceway|busway|path)$/;
async function lines(frame,x,z){
  // two timers in a row: when the page itself was busy, an answer that is already there still wins
  const [a,b]=frame.tileAt(14,x,z),c=new AbortController();let t=setTimeout(()=>{t=setTimeout(()=>c.abort(),500)},2400);
  try{const r=await fetch(`https://tiles.openfreemap.org/planet/latest/14/${a}/${b}.pbf`,{signal:c.signal,credentials:'omit'});if(!r.ok)return [];return decode(new Uint8Array(await r.arrayBuffer()),frame,14,a,b).transportation.filter(f=>f.type===2&&ROAD.test(f.p.class)).flatMap(f=>f.rings)}catch{return []}finally{clearTimeout(t)}
}
/* follow the lines L from x,z in the direction dx,dz for "want" metres, always the straightest way on */
export function walk(L,x,z,dx,dz,want){
  const out=[],used=new Set();let left=want;
  for(let hop=0;hop<14&&left>1;hop++){
    let best=null,top=-1e9;
    L.forEach((q,n)=>{if(used.has(n))return;for(let i=0;i<q.length-2;i+=2){const ex=q[i+2]-q[i],ez=q[i+3]-q[i+1],l=Math.hypot(ex,ez);if(l<.3)continue;const t=clamp(((x-q[i])*ex+(z-q[i+1])*ez)/(l*l),0,1),px=q[i]+ex*t,pz=q[i+1]+ez*t,d=Math.hypot(px-x,pz-z);if(d>(hop?4:12))continue;
      for(const s of [1,-1]){const c=(ex*dx+ez*dz)/l*s,rest=(s>0?1-t:t)*l+((s>0?i+4<q.length:i>0)?9:0);if(c<.25||rest<1)continue;const v=c*10-d;if(v>top){top=v;best={n,i,s,px,pz}}}}});
    if(!best)break;used.add(best.n);const q=L[best.n];let cx=best.px,cz=best.pz,k=best.s>0?best.i+2:best.i;
    while(k>=0&&k<q.length&&left>0){const l=Math.hypot(q[k]-cx,q[k+1]-cz);if(l>.5){const f=Math.min(1,left/l);dx=(q[k]-cx)/l;dz=(q[k+1]-cz)/l;cx+=dx*l*f;cz+=dz*l*f;left-=l*f;out.push([cx,cz])}k+=2*best.s}
    x=cx;z=cz
  }
  const have=want-left;if(have<60)out.push([x+dx*(60-have),z+dz*(60-have)]);return out
}
/* {track, facts, pre}: the route made longer at both ends; pre = metres added before the start */
export async function lead(frame,track,facts,want=150){
  const P=track.coords.map(p=>[frame.x(p[0]),frame.z(p[1])]),n=P.length,far=(a,s)=>{let i=a;while(i+s>=0&&i+s<n&&Math.hypot(P[i][0]-P[a][0],P[i][1]-P[a][1])<10)i+=s;return P[i]},A=P[0],B=P[n-1],a=far(0,1),b=far(n-1,-1),unit=(p,q)=>{const x=p[0]-q[0],z=p[1]-q[1],l=Math.hypot(x,z)||1;return [x/l,z/l]};
  const [La,Lb]=await Promise.all([lines(frame,...A),lines(frame,...B)]),before=walk(La,...A,...unit(A,a),want).reverse(),after=walk(Lb,...B,...unit(B,b),want);
  const len=l=>{let s=0;for(let i=1;i<l.length;i++)s+=Math.hypot(l[i][0]-l[i-1][0],l[i][1]-l[i-1][1]);return s},pre=len([...before,A]),ll=p=>[frame.lonOf(p[0]),frame.latOf(p[1])],m=[];
  let s=0;before.forEach((p,i)=>{if(i)s+=Math.hypot(p[0]-before[i-1][0],p[1]-before[i-1][1]);m.push(s)});for(const v of track.m)m.push(v+pre);s=pre+track.length;let last=B;for(const p of after){s+=Math.hypot(p[0]-last[0],p[1]-last[1]);m.push(s);last=p}
  const T={coords:[...before.map(ll),...track.coords,...after.map(ll)],m,length:s};let F=facts;
  if(facts){const E=facts.edges||[],plain=e=>({...e,tunnel:false,bridge:false});F={...facts,edges:E.length?[{...plain(E[0]),from:0,to:pre},...E.map(e=>({...e,from:e.from+pre,to:e.to+pre})),{...plain(E.at(-1)),from:pre+track.length,to:s}]:E};
    if(facts.heights){const k=Math.round(pre/facts.step),h=Array.from(facts.heights);F.heights=[...Array(k).fill(h[0]),...h,...Array(Math.ceil((s-pre-track.length)/facts.step)+1).fill(h.at(-1))]}}
  return {track:T,facts:F,pre}
}
