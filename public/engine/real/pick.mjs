/* Which photos, and where. Looks at a 120 px version of the promising ones (4 KB each): colour, light, sky, sharpness, and whether two are nearly the same picture. */
import {clamp} from '../geo.mjs';
import {safeImage} from './net.mjs';
const W=48,H=32;
let pad;
async function look(p,signal){
  if(p.look!==undefined)return p.look;p.look=null;
  const url=safeImage(p.src.replace(/\/\d+px-/,'/120px-'));if(!url||typeof document==='undefined')return null;
  const img=new Image();img.crossOrigin='anonymous';img.decoding='async';img.referrerPolicy='strict-origin-when-cross-origin';
  const stop=()=>{img.src=''};signal?.addEventListener('abort',stop,{once:true});
  try{
    await new Promise((ok,bad)=>{const t=setTimeout(bad,7000);img.onload=()=>{clearTimeout(t);ok()};img.onerror=()=>{clearTimeout(t);bad(Error())};img.src=url});
    pad??=Object.assign(document.createElement('canvas'),{width:W,height:H});const c=pad.getContext('2d',{willReadFrequently:true});
    c.drawImage(img,0,0,W,H);const a=c.getImageData(0,0,W,H).data,n=W*H,L=new Float32Array(n);
    let rg=0,yb=0,rg2=0,yb2=0,sat=0,sum=0,sky=0,blue=0,green=0,dark=0,burnt=0;
    for(let i=0;i<n;i++){const r=a[i*4],g=a[i*4+1],b=a[i*4+2],x=r-g,y=(r+g)/2-b,l=.3*r+.59*g+.11*b,mx=Math.max(r,g,b),mn=Math.min(r,g,b);
      L[i]=l;rg+=x;yb+=y;rg2+=x*x;yb2+=y*y;sat+=mx?(mx-mn)/mx:0;sum+=l;if(l<28)dark++;if(l>250)burnt++;
      if(b>r+12&&b>=g-4&&l>60)blue++;if(g>r+4&&g>b+8)green++;
      if(i<n*.3&&((b>=r-6&&l>105)||l>205))sky++}
    let edge=0;for(let y=1;y<H-1;y++)for(let x=1;x<W-1;x++){const i=y*W+x;edge+=Math.abs(4*L[i]-L[i-1]-L[i+1]-L[i-W]-L[i+W])}
    const m1=rg/n,m2=yb/n,colour=Math.sqrt(Math.max(0,rg2/n-m1*m1)+Math.max(0,yb2/n-m2*m2))+.3*Math.hypot(m1,m2),light=sum/n;
    let bits='';for(let y=0;y<8;y++)for(let x=0;x<8;x++){const q=(u,v)=>{let s=0;for(let j=0;j<4;j++)for(let i=0;i<5;i++)s+=L[(v*4+j)*W+Math.min(W-1,Math.floor(u*5.2)+i)];return s};bits+=q(x,y)>q(x+1,y)?1:0}
    let frame=0;for(const x of [0,W-1]){let s=0;for(let y=0;y<H;y++)s+=L[y*W+x]>244||L[y*W+x]<7?1:0;if(s>H*.94)frame++}for(const y of [0,H-1]){let s=0;for(let x=0;x<W;x++)s+=L[y*W+x]>247||L[y*W+x]<5?1:0;if(s>W*.96)frame++}
    p.look={frame,colour,light,sat:sat/n,sky:sky/(n*.3),blue:blue/n,green:green/n,dark:dark/n,burnt:burnt/n,edge:edge/n,bits}
  }catch{p.look=null}finally{signal?.removeEventListener('abort',stop)}
  return p.look
}
const alike=(a,b)=>{if(!a?.bits||!b?.bits)return false;let d=0;for(let i=0;i<64;i++)if(a.bits[i]!==b.bits[i])d++;return d<=14};
/* points for what the picture looks like: colour, daylight, open sky at the top, water and green; grey, dark and flat pictures lose */
function beauty(k,judged){
  if(!k)return 0;if(k.sat<.045||k.colour<7)return -9;if(k.frame>1)return -3;
  return clamp((k.colour-34)/20,-1.2,1.3)+clamp(k.sky*1.5-.35,-.35,.9)+clamp(k.blue*2.2,0,.9)+clamp(k.green*.8,0,.35)-clamp((k.dark-.22)*5,0,2)-clamp((k.burnt-.16)*4,0,1.2)-clamp((78-k.light)/30,0,1.4)-(k.edge<9?.5:0)-(k.sky<.12&&k.blue<.06&&!judged?1.1:0)
}
const OFFROAD=/\b(trail|sentiero|hike|hiking|wanderweg|footpath|path of the gods|randonn\w+|senda|sender|summit view|from the air|aerial|drone|dji)\b/i;
const SMALL=/(borne|milestone|marker|panneau|wegweiser|schild|guidepost|croix|cross |kreuz|bunker|fountain|fontana|gable|souvenir|ceramic|head[s]?\b|dome of|tower of|campanile|bell tower|portal|facade|fa[cç]ade|courtyard|cloister|chiostro|staircase|garden of|villa |hotel|restaurant|ristorante|shop|bar |mule|boat |boats|ship|yacht|ferry|chapel|church|chiesa|kirche|[ée]glise|cathedral|duomo|museum|monument|memorial)/i;
export async function choose(track,list,{looks=true,signal,max}={}){
  const L=track.length,N=max||clamp(Math.round(L/480),6,44);
  const base=p=>{
    let s=p.score-(p.distance>260?clamp((p.distance-260)/260,0,2.4):0)-(OFFROAD.test(p.title+' '+p.about)&&p.distance>90?1.5:0)-(SMALL.test(p.title)?1.3:0)+(p.distance<30?.5:0);
    if((p.m<6||p.m>L-6)&&p.distance>140)s-=6; /* lies behind the start or beyond the end: the road does not pass it */
    return s};
  for(const p of list)p.base??=p.score,p.score=(p.base,base({...p,score:p.base}));
  let pool=[...list].sort((a,b)=>b.score-a.score);
  if(looks){
    /* the best of the whole road, and in each stretch its own best, so that no stretch is forgotten */
    const cells=new Map(),cell=Math.max(500,L/36),see=new Set(pool.slice(0,46));
    for(const p of pool){const k=Math.floor(p.m/cell),n=cells.get(k)||0;if(n<4){cells.set(k,n+1);see.add(p)}}
    const line=[...see],run=async()=>{while(line.length&&!signal?.aborted)await look(line.shift(),signal)};
    await Promise.all([run(),run(),run(),run(),run(),run()]);
    for(const p of pool)p.score+=see.has(p)?beauty(p.look,p.judged):-1.2;
    pool.sort((a,b)=>b.score-a.score)
  }
  const out=[],gap=Math.max(260,Math.min(L/N*.72,1500)),name=p=>p.title.toLowerCase().replace(/[^a-zà-ÿα-ω]+/g,' ').trim().slice(0,26);
  /* first what was photographed at the road or close to it; farther away only where a long stretch would stay empty */
  /* where a road has few pictures, a plain but true one is better than none */
  const floor=pool.filter(p=>p.score>=.9).length<N*.7?-.6:.9;
  for(const [reach,space] of [[330,gap],[1600,Math.max(900,gap*1.8)]])for(const p of pool){
    if(out.length>=N||p.score<floor)break;
    if(p.distance>reach||out.includes(p)||out.some(o=>Math.abs(o.m-p.m)<space||alike(o.look,p.look)||(name(o)===name(p)&&Math.abs(o.m-p.m)<gap*3))||out.filter(o=>o.author===p.author&&name(o)===name(p)).length>1)continue;
    out.push(p)
  }
  out.sort((a,b)=>b.score-a.score);
  out.forEach((p,i)=>p.rank=i);
  return out.sort((a,b)=>a.m-b.m)
}
