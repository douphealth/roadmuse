/* Street pictures in sequence along a route: Panoramax (free licences, 360 degrees in much of France), KartaView (CC BY-SA 4.0, through the windscreen, many countries),
   Mapillary (adapter, off without the owner's token). Works in pieces of the road, so that a long route asks only for what comes next.
   Drives that come with the app bring their list of pictures along (films/*.json): nothing has to be searched there, and it starts at once.
   createStreet(track, {signal, mapillary, films, onCover}) -> { ensure(m), overview(), runs, cover, next(m), share(), checked(m), credit(frame) } */
import {ask,plain,safeImage,safeLink} from './net.mjs';
import {readTile,tileOf} from './mvt.mjs';
import {dist,delta,heading,clamp} from '../geo.mjs';
import {cameraPose} from './projection.mjs';
const PIECE=2400,NEAR=15,JOIN=70,STEP=48,HOOD=-.36; /* metres: length of one piece, distance a camera may be from the road, largest step between two pictures of one run */
/* picture numbers of Panoramax are kept short in the lists: 22 characters instead of 36 */
const uuid=k=>{if(k.length===36)return k;const b=atob(k.replace(/-/g,'+').replace(/_/g,'/')),h=[...b].map(c=>c.charCodeAt(0).toString(16).padStart(2,'0')).join('');return h.slice(0,8)+'-'+h.slice(8,12)+'-'+h.slice(12,16)+'-'+h.slice(16,20)+'-'+h.slice(20)};
export const LICENCES={'etalab-2.0':['Licence Ouverte 2.0','https://www.etalab.gouv.fr/licence-ouverte-open-licence/'],'CC-BY-SA-4.0':['CC BY-SA 4.0','https://creativecommons.org/licenses/by-sa/4.0/'],'CC-BY-4.0':['CC BY 4.0','https://creativecommons.org/licenses/by/4.0/'],'CC0-1.0':['CC0','https://creativecommons.org/publicdomain/zero/1.0/']};
const HOST=/^https:\/\/(panoramax\.ign\.fr|panoramax\.openstreetmap\.fr|panoramax\.osm\.tw)\/?$/;

/* where on the road was this camera? On hairpins two legs lie close together: the direction of travel and the picture before decide */
export function snapper(track){
  const seg=[],C=track.coords;for(let i=1;i<C.length;i++){const a=C[i-1],b=C[i];seg.push([Math.min(a[0],b[0]),Math.min(a[1],b[1]),Math.max(a[0],b[0]),Math.max(a[1],b[1])])}
  return (p,dir,last=null,reach=NEAR)=>{
    const k=Math.cos(p[1]*Math.PI/180),dy=reach/111195,dx=dy/Math.max(.05,k);let best=null;
    for(let i=0;i<seg.length;i++){const s=seg[i];if(p[0]<s[0]-dx||p[0]>s[2]+dx||p[1]<s[1]-dy||p[1]>s[3]+dy)continue;
      const a=C[i],b=C[i+1],x=(p[0]-a[0])*k,y=p[1]-a[1],ux=(b[0]-a[0])*k,uy=b[1]-a[1],t=clamp((x*ux+y*uy)/(ux*ux+uy*uy||1),0,1);
      const d=Math.hypot(x-ux*t,y-uy*t)*111195;if(d>reach)continue;
      const m=track.m[i]+t*(track.m[i+1]-track.m[i]);let cost=d;
      if(dir!=null&&Number.isFinite(dir)){const a2=Math.abs(delta(dir-heading(a,b)));cost+=Math.min(a2,180-a2)*.25}
      if(last!=null)cost+=Math.min(30,Math.abs(m-last)*.12);
      if(!best||cost<best.cost)best={m,d,cost}}
    /* taken before the start or behind the end: it would stand at the wrong metre */
    return best&&(best.m<.5||best.m>track.length-.5)&&best.d>4?null:best}
}
/* a picture that looks another way than the road and its neighbours (the car turned round, or its compass was wrong) would throw the view about, or make the ride go backwards for a moment */
export function straight(run,track){if(!run.pano)return run.items;const I=run.items,E=I.map(o=>o.heading==null?0:delta(track.bearing(o.m,10)-o.heading-(o.spin||0)));
  return I.filter((o,i)=>{if(Math.abs(E[i])<34)return true;const a=I[i-1],b=I[i+1],look=o=>o.heading+(o.spin||0);if(!a||!b||o.heading==null||Math.abs(E[i])>75)return false;/* in a tight bend the car may look aside, but then it does so between its neighbours */return Math.abs(delta(look(o)-look(a)))<40&&Math.abs(delta(look(b)-look(o)))<40})}
/* a phone knows its place only to a few metres, but the pictures were taken at an even pace: neighbours put each other right, and the order stays */
export function even(I){for(let turn=0;turn<2;turn++){const m=I.map((o,i)=>i&&i<I.length-1&&I[i+1].m-I[i-1].m<70?(I[i-1].m+2*o.m+I[i+1].m)/4:o.m);I=I.map((o,i)=>m[i]===o.m?o:{...o,m:m[i],axis:undefined})}return I}
const FILMS=new URL('../films/',import.meta.url).href;
const near2=(a,b)=>Math.hypot(delta(b[0]-a[0])*111195*Math.cos(a[1]*Math.PI/180),(b[1]-a[1])*111195);
export function createStreet(track,{signal,mapillary=null,step=8,films=FILMS,karta=true,onCover}={}){
  const L=track.length,pieces=Math.ceil(L/PIECE),state=new Map(),snap=snapper(track),S={frames:[],runs:[],cover:[],version:0,fail:[],film:null};let guess=null,known=null;
  const seqs=new Map(),credits=new Map(),pages=new Set();
  const seqOf=(id,make)=>{let s=seqs.get(id);if(!s)seqs.set(id,s={id,items:new Map(),...make()});return s};
  /* --- Panoramax: picture tiles of zoom 15 ------------------------------------------------ */
  async function panoramax(a,b){
    const T=new Set();for(let m=a;m<=b+1;m+=150)T.add(tileOf(track.at(Math.min(m,L)),15).join('/'));
    await Promise.all([...T].map(async t=>{const key='px'+t;if(pages.has(key))return;pages.add(key);const [x,y]=t.split('/').map(Number);
      try{const buf=await ask(`https://api.panoramax.xyz/api/map/15/${x}/${y}.mvt`,{signal,as:'bytes'});if(!buf.length)return;
        for(const f of readTile(buf,15,x,y,['pictures'])){const p=f.lines[0]?.[0],q=f.props,sid=String(q.first_sequence||'');if(!p||!/^[\da-f-]{36}$/.test(String(q.id))||!/^[\da-f-]{36}$/.test(sid))continue;
          const pano=q.type==='equirectangular',h=Number.isFinite(q.heading)?q.heading:null,s=seqOf('p'+sid,()=>({by:'Panoramax',sid,pano,date:String(q.ts||'').slice(0,10)}));
          const at=snap(p,pano?null:h);if(at)s.items.set(q.id,{id:q.id,by:'Panoramax',seq:s.id,lon:p[0],lat:p[1],m:at.m,off:at.d,heading:h,pano,t:Date.parse(String(q.ts).replace(' ','T').replace(/\+00$/,'Z'))||0,date:s.date})}
      }catch(e){pages.delete(key);S.fail.push(e)}}));
  }
  /* --- KartaView: at most 100 questions an hour without a token, so: a look every 2.4 km, then only the pages that lie on the road ---- */
  const KV='https://api.kartaview.org/2.0/photo/?';
  const addKV=(q,s)=>{const p=[+q.lng,+q.lat],h=+q.heading;if(q.status!=='active'||q.visibility!=='public'||q.projection!=='PLANE'||!p.every(Number.isFinite))return null;
    const at=snap(p,h);if(!at)return null;const w=+q.width||0,hh=+q.height||0;if(w<=hh)return null;
    const src=safeImage(q.imageLthUrl);if(!src)return null;
    const o={id:'k'+q.id,by:'KartaView',seq:s.id,lon:p[0],lat:p[1],m:at.m,off:at.d,heading:h,pano:false,index:+q.sequenceIndex,date:String(q.shotDate||q.dateAdded||'').slice(0,10),src,big:safeImage(q.imageProcUrl),w,h:hh,sid:String(q.sequenceId)};
    s.items.set(o.id,o);return o};
  async function kartaview(a,b){
    const p=track.at((a+b)/2);let near=[];
    try{const j=await ask(KV+new URLSearchParams({lat:p[1].toFixed(5),lng:p[0].toFixed(5),radius:'500',itemsPerPage:'60',join:'sequence'}),{signal,tries:0});near=j?.result?.data||[]}catch(e){S.fail.push(e);return}
    const good=[];
    for(const q of near){const sid=String(q.sequence?.id||q.sequenceId||'');if(!/^\d+$/.test(sid))continue;const s=seqOf('k'+sid,()=>({by:'KartaView',sid,pano:false,count:+q.sequence?.countActivePhotos||0,date:String(q.shotDate||'').slice(0,10)}));const o=addKV(q,s);
      if(o&&Math.abs(delta(o.heading-track.bearing(o.m,8)))<50)good.push([s.count*(1+(Number(s.date.slice(0,4))-2015)*.05),s,o])}
    good.sort((x,y)=>y[0]-x[0]);
    /* the longest series that goes our way: open its pages from the spot found, forwards and backwards, while they stay on the road */
    for(const [,s,o] of good.slice(0,2)){if(s!==good[0][1]&&good[0][1].span>.8)break;
      const page=n=>`${s.sid}/${n}`,open=async n=>{const k='kv'+page(n);if(n<1||pages.has(k)||(s.count&&(n-1)*150>=s.count))return 0;pages.add(k);
        try{const j=await ask(KV+new URLSearchParams({sequenceId:s.sid,page:String(n),itemsPerPage:'150'}),{signal,tries:0});let hit=0;for(const q of j?.result?.data||[]){const z=addKV(q,s);if(z&&z.m>a-300&&z.m<b+300)hit++}return hit}catch(e){pages.delete(k);S.fail.push(e);return 0}};
      const mid=Math.floor(o.index/150)+1;await open(mid);const reach=()=>{let x=o.m,y=o.m;for(const z of s.items.values()){x=Math.min(x,z.m);y=Math.max(y,z.m)}return [x,y]};
      for(let n=1;n<4&&reach()[1]<b-60;n++)if(!await open(mid+n))break;
      for(let n=1;n<4&&reach()[0]>a+60;n++)if(!await open(mid-n))break;
      {const [x,y]=reach();s.span=(Math.min(b,y)-Math.max(a,x))/(b-a)}
    }
  }
  /* --- Mapillary: only with the owner's own token. Its terms (mapillary.com/legal, sections 3, 11, 12) leave open whether pictures may be shown on a commercial site: ask them first --- */
  async function mapillaryPart(a,b){
    if(!mapillary)return;let w=180,s=90,e=-180,n=-90;for(let m=a;m<=b;m+=100){const p=track.at(m);w=Math.min(w,p[0]);e=Math.max(e,p[0]);s=Math.min(s,p[1]);n=Math.max(n,p[1])}
    try{const j=await ask('https://graph.mapillary.com/images?'+new URLSearchParams({access_token:mapillary,fields:'id,sequence,computed_geometry,computed_compass_angle,is_pano,captured_at,thumb_2048_url,creator',bbox:[w-.0002,s-.0002,e+.0002,n+.0002].map(v=>v.toFixed(5)).join(','),limit:'2000'}),{signal});
      for(const q of j.data||[]){const p=q.computed_geometry?.coordinates;if(!p)continue;const at=snap(p,q.is_pano?null:q.computed_compass_angle);const src=/^https:\/\/[\w.-]+\.fbcdn\.net\//.test(q.thumb_2048_url||'')?q.thumb_2048_url:null;if(!at||!src)continue;
        const se=seqOf('m'+q.sequence,()=>({by:'Mapillary',sid:String(q.sequence),pano:!!q.is_pano,date:''}));se.items.set(q.id,{id:'m'+q.id,by:'Mapillary',seq:se.id,lon:p[0],lat:p[1],m:at.m,off:at.d,heading:q.computed_compass_angle,pano:!!q.is_pano,t:q.captured_at,src,author:plain(q.creator?.username,40)})}
    }catch(e2){S.fail.push(e2)}
  }
  /* --- a drive that came with the app: its series, picture by picture, and the way that was searched when the list was made ---- */
  const film=(async()=>{if(!films||typeof document==='undefined'&&!/^https?:/.test(films))return;
    try{const list=await (await fetch(films+'index.json',{signal})).json(),a=track.at(0),b=track.at(L/2);
      for(const f of list){if(![a,b,track.at(L)].some(p=>p[0]>f.box[0]-.01&&p[0]<f.box[2]+.01&&p[1]>f.box[1]-.01&&p[1]<f.box[3]+.01))continue;
        const j=await (await fetch(films+encodeURIComponent(f.id)+'.json',{signal})).json();known=(known||[]).concat(j.way);readFilm(j);S.film=f.id}
      if(known)weave()}catch(e){if(!signal?.aborted)S.fail.push(e)}})();
  function readFilm(j){
    for(const q of j.series){const pano=!!q.pano,s=seqOf((q.by==='Panoramax'?'p':'k')+q.id,()=>({by:q.by,sid:q.id,pano,date:q.date,count:q.count||0,host:q.host||null,hood:q.hood,back:q.back,crop:q.crop,quiet:q.quiet,own:true}));
      if(q.author)credits.set(s.id,Promise.resolve({source:q.by,author:q.author,ign:!!q.ign,licence:q.licence,licenceUrl:safeLink(q.licenceUrl)}));
      let x=0,y=0;for(const [k,dx,dy,h,n] of q.items){x+=dx;y+=dy;const p=[x/1e6,y/1e6],at=snap(p,pano?null:h);if(!at)continue;
        const o=q.by==='Panoramax'?{id:uuid(k),by:q.by}:{id:'k'+k,by:q.by,src:safeImage(q.base+n[0]),index:n[1],sid:q.id,w:q.w,h:q.h};if(o.src===null)continue;
        s.items.set(o.id,{...o,seq:s.id,lon:p[0],lat:p[1],m:at.m,off:at.d,heading:h,pano,date:q.date})}}
  }
  const searched=(a,b)=>!!known&&[0,.25,.5,.75,1].every(k=>{const p=track.at(a+(b-a)*k);return known.some(q=>near2(p,q)<140)});
  /* --- the whole road at one glance: the series of Panoramax as lines (tiles of zoom 11, about 15 KB for 14 km) ---- */
  let once;
  const overview=()=>once??=(async()=>{await film;if(searched(0,L)){return S.cover}
    const T=new Set();for(let m=0;m<=L;m+=400)T.add(tileOf(track.at(m),11).join('/'));const cell=new Map(),key=(p,i=0,j=0)=>Math.floor(p[0]*2500)+i+'|'+(Math.floor(p[1]*2500)+j);
    await Promise.all([...T].slice(0,60).map(async t=>{const [x,y]=t.split('/').map(Number);try{const buf=await ask(`https://api.panoramax.xyz/api/map/11/${x}/${y}.mvt`,{signal,as:'bytes'});if(!buf.length)return;
      for(const f of readTile(buf,11,x,y,['sequences'])){const pano=f.props.type==='equirectangular',date=String(f.props.date||'').slice(0,10);for(const l of f.lines)for(let i=1;i<l.length;i++){const a=l[i-1],b=l[i],n=Math.max(1,Math.ceil(near2(a,b)/14)),h=heading(a,b);for(let k=0;k<n;k++){const p=[a[0]+(b[0]-a[0])*k/n,a[1]+(b[1]-a[1])*k/n],c=key(p);(cell.get(c)||cell.set(c,[]).get(c)).push([p,h,pano,date])}}}
    }catch(e){S.fail.push(e)}}));
    guess=[];for(let m=0;m<=L;m+=25){const p=track.at(m),dir=track.bearing(m,10);let best=null;for(let i=-1;i<2;i++)for(let j=-1;j<2;j++)for(const [q,h,pano,date] of cell.get(key(p,i,j))||[]){if(near2(p,q)>24||(!pano&&Math.abs(delta(h-dir))>48))continue;const v=grade(pano,date);if(!best||v>best.quality)best={quality:v,date,pano}}guess.push(best)}
    recover();return S.cover})();
  const grade=(pano,date,gap=10)=>Math.round(clamp((pano?.86:.58)+clamp(((Number(String(date).slice(0,4))||2016)-2018)*.02,-.08,.14)-(gap>18?.12:0),.2,1)*100)/100;
  /* where real pictures carry the drive: known runs, and before a piece has been read, what the glance says. Short snippets are left out: a view that changes every few seconds is no drive */
  function recover(){
    const out=[],push=o=>{const l=out.at(-1);if(l&&l.source===o.source&&l.pano===o.pano&&o.from-l.to<40){l.to=Math.max(l.to,o.to);l.sure=l.sure&&o.sure}else out.push(o)};
    for(let i=0;i<pieces;i++){const a=i*PIECE,b=Math.min(L,a+PIECE);
      if(state.get(i)==='done'||searched(a,b))for(const r of S.runs){const from=Math.max(a,r.from),to=Math.min(b,r.to);if(to>from)push({from,to,quality:grade(r.pano,r.date,(r.to-r.from)/r.items.length),source:r.by,date:r.date,pano:r.pano,sure:true})}
      else if(guess){let open=null;for(let m=Math.ceil(a/25)*25;m<b;m+=25){const g=free||guess[m/25]?.pano?guess[m/25]:null;if(g&&open&&open.pano===g.pano){open.to=Math.min(b,m+12)}else{if(open)push(open);open=g?{from:Math.max(a,m-12),to:Math.min(b,m+12),quality:g.quality,source:'Panoramax',date:g.date,pano:g.pano,sure:false}:null}}if(open)push(open)}}
    const least=Math.min(220,L*.2);S.cover=out.filter(c=>c.to-c.from>=least).map(c=>({...c,from:Math.round(c.from),to:Math.round(c.to)}));onCover?.(S.cover)
  }
  /* A full circle has a middle, but the middle need not be our way: the photographer may have driven the road from the other end, or the camera stood sideways on the car.
     spin = degrees from the middle of the picture to our way. The road tells it: the neighbours agree on the quarter, the whole series on the rest */
  function spins(run){
    const I=run.items;if(!run.pano||I.every(o=>o.spin!=null))return;const off=I.map(o=>o.heading==null?null:delta(track.bearing(o.m,10)-o.heading)),quarter=I.map((o,i)=>{const n=[0,0,0,0];for(let k=Math.max(0,i-5);k<=Math.min(I.length-1,i+5);k++)if(off[k]!=null)n[((Math.round(off[k]/90)%4)+4)%4]++;return n.indexOf(Math.max(...n))*90});
    const rest=off.map((a,i)=>a==null?null:delta(a-quarter[i])).filter(a=>a!=null&&Math.abs(a)<40).sort((a,b)=>a-b),r=rest.length>20?rest[rest.length>>1]:0;I.forEach((o,i)=>o.spin??=delta(quarter[i]+(Math.abs(r)>4?r:0)))}
  /* --- put the best series together: long unbroken runs in our direction, 360 degrees and recent ones first ---------------- */
  function weave(){
    const runs=[];
    for(const s of seqs.values()){if(!free&&!s.pano&&!s.own)continue;
      let I=[...s.items.values()].filter(o=>o.pano||(o.heading!=null&&Math.abs(delta(o.heading-track.bearing(o.m,10)))<42)).sort((x,y)=>x.m-y.m);
      let run=[];const close=()=>{if(run.length>3&&run.at(-1).m-run[0].m>60)runs.push({by:s.by,seq:s.id,sid:s.sid,pano:s.pano,date:s.date,items:run,from:run[0].m,to:run.at(-1).m});const r=runs.at(-1);if(r&&r.items===run){spins(r);const n=straight(r,track);if(n.length>3){r.items=r.pano?n:even(n);r.from=r.items[0].m;r.to=r.items.at(-1).m}}run=[]};
      for(const o of I){const l=run.at(-1);if(l&&o.m-l.m>JOIN)close();if(run.length&&o.m-run.at(-1).m<step)continue;run.push(o)}
      close()
    }
    /* one photographer for as long as possible: long runs count more than their length */
    const worth=r=>Math.pow(r.to-r.from,1.3)*(r.pano?1.5:1)*(1+clamp((Number(r.date.slice(0,4))||2016)-2014,0,12)*.035)*(r.items.length/((r.to-r.from)/14)>.6?1:.7);
    runs.sort((x,y)=>worth(y)-worth(x));
    const taken=[],out=[];
    for(const r of runs){
      let parts=[[r.from,r.to]];for(const t of taken)parts=parts.flatMap(([a,b])=>t.to<=a||t.from>=b?[[a,b]]:[[a,t.from],[t.to,b]].filter(([x,y])=>y-x>110));
      for(const [a,b] of parts){const items=r.items.filter(o=>o.m>=a&&o.m<=b);if(items.length<4||items.at(-1).m-items[0].m<100)continue;const part={...r,items,from:items[0].m,to:items.at(-1).m};taken.push(part);out.push(part)}
    }
    out.sort((x,y)=>x.from-y.from);S.runs=out;S.version++;recover()
  }
  /* KartaView answers 100 questions an hour without a token: one ride uses at most a part of it */
  let asked=0;const allowance=()=>{if(asked>=16)return false;asked++;return true};
  const busy=new Map();
  const load=i=>{if(i<0||i>=pieces)return Promise.resolve();if(state.has(i))return busy.get(i)||Promise.resolve();
    state.set(i,'busy');const a=i*PIECE,b=Math.min(L,a+PIECE);
    const job=(async()=>{await film;if(searched(a,b)){state.set(i,'done');recover();return}
      await Promise.all([panoramax(a,b),mapillaryPart(a,b)]);
      let have=0;const cell=new Set();for(const s of seqs.values())for(const o of s.items.values())if(o.m>=a&&o.m<=b)cell.add(Math.floor(o.m/60));have=cell.size*60/(b-a);
      if(karta&&have<.55&&!signal?.aborted&&allowance())await kartaview(a,b);
      if(signal?.aborted){state.delete(i);return}
      state.set(i,'done');weave()})();
    busy.set(i,job);job.finally(()=>busy.delete(i));return job};
  let free=false;Object.defineProperty(S,'free',{get:()=>free,set(v){if(free===!!v)return;free=!!v;weave()}});
  return Object.assign(S,{overview,
    /* Read while the image itself loads, never on a drawing frame. Search tiles omit pitch/roll. */
    async orientation(o){
      if(!o.pano||o.by!=='Panoramax')return [0,0];
      const s=seqs.get(o.seq);
      try{const j=await ask(`https://api.panoramax.xyz/api/collections/${s.sid}/items/${o.id}`,{signal,ms:3500,tries:0});return cameraPose(j.properties)}catch{return [0,0]}
    },
    /* loads the piece at m and the one after it */
    ensure(m){const i=Math.floor(clamp(m,0,L-1)/PIECE);return Promise.all([load(i),(m-i*PIECE)>PIECE*.35?load(i+1):null]).then(()=>S)},
    /* looks at the whole road (short routes) or at evenly spread pieces, to be able to say how much there is */
    async survey(max=12){const n=Math.min(max,pieces);for(let k=0;k<n&&!signal?.aborted;k++)await load(Math.floor((k+.5)*pieces/n));return S.share()},
    share(){let seen=0,has=0;for(const [i,v] of state)if(v==='done'){const a=i*PIECE,b=Math.min(L,a+PIECE);seen+=b-a;for(const r of S.runs)has+=Math.max(0,Math.min(b,r.to)-Math.max(a,r.from))}return {checked:seen/L,share:seen?has/seen:0,metres:Math.round(has)}},
    checked:m=>state.get(Math.floor(clamp(m,0,L-1)/PIECE))==='done',
    run:m=>S.runs.find(r=>m>=r.from-1&&m<=r.to+1)||null,
    next:m=>S.runs.find(r=>r.from>m)||null,
    /* how much of the next `far` metres has pictures, 0..1 */
    ahead(m,far=500){const b=Math.min(L,m+far);if(b-m<5)return S.runs.some(r=>r.to>=L-30)?1:0;let has=0;for(const c of S.cover)has+=Math.max(0,Math.min(b,c.to)-Math.max(m,c.from));return clamp(has/(b-m),0,1)},
    /* the series that follows without a real gap, or came before */
    after:r=>{const n=S.runs[S.runs.indexOf(r)+1];return n&&n.from-r.to<STEP?n:null},before:r=>{const p=S.runs[S.runs.indexOf(r)-1];return p&&r.from-p.to<STEP?p:null},
    /* two neighbours of m and how far between them (0..1) */
    pair(m){const r=S.runs.find(q=>m>=q.from&&m<=q.to)||S.runs.find(q=>m>=q.from-1&&m<=q.to+1);
      if(!r){const p=S.runs.findLast?.(q=>q.to<m)||[...S.runs].reverse().find(q=>q.to<m),n=p&&S.after(p);if(!n||n.from<m)return null;const a=p.items.at(-1),b=n.items[0];return {run:p,next:n,cross:true,i:p.items.length-1,a,b,t:clamp((m-a.m)/(b.m-a.m||1),0,1)}}const I=r.items;let a=0,b=I.length-1;while(b-a>1){const c=(a+b)>>1;if(I[c].m<=m)a=c;else b=c}return {run:r,i:a,a:I[a],b:I[b],t:clamp((m-I[a].m)/(I[b].m-I[a].m||1),0,1)}},
    /* author, licence and page of a picture; asked once for each series */
    async credit(o){
      if(o.by==='KartaView')return {source:'KartaView',author:'© Grab and KartaView Contributors',licence:'CC BY-SA 4.0',licenceUrl:LICENCES['CC-BY-SA-4.0'][1],page:`https://kartaview.org/details/${o.sid}/${o.index}/track-info`,date:o.date};
      if(o.by==='Mapillary')return {source:'Mapillary',author:o.author||'Mapillary contributor',licence:'CC BY-SA 4.0',licenceUrl:LICENCES['CC-BY-SA-4.0'][1],page:'https://www.mapillary.com/app/?pKey='+o.id.slice(1),date:''};
      const s=seqs.get(o.seq);
      if(!credits.has(o.seq))credits.set(o.seq,ask('https://api.panoramax.xyz/api/collections/'+s.sid,{signal}).then(j=>{
        const via=(j.links||[]).find(l=>l.rel==='via')?.href||'',host=HOST.exec(via)?.[1]||null,known=LICENCES[j.license];s.host=host;
        const ign=host==='panoramax.ign.fr';
        return {source:'Panoramax',author:(ign&&/^ign/i.test(j.providers?.[0]?.name||'')?'IGN':(j.providers||[]).map(p=>plain(p.name,40)).filter(Boolean).filter((v,i,a)=>a.indexOf(v)===i).join(', '))||'Panoramax contributor',ign,licence:known?.[0]||plain(j.license,30)||'open licence',licenceUrl:known?.[1]||safeLink((j.links||[]).find(l=>l.rel==='license')?.href)}
      }).catch(()=>{credits.delete(o.seq);return null}));
      const c=await credits.get(o.seq);return {...(c||{source:'Panoramax',author:'Panoramax contributor',licence:'open licence',licenceUrl:null}),page:'https://api.panoramax.xyz/#focus=pic&pic='+o.id,date:o.date}
    },
    /* how far down one may look before the camera car itself comes into the picture (radians) */
    hood:(o,behind=false)=>{const turn=Math.abs(o.spin||0),t=behind?180-turn:turn;return seqs.get(o.seq)?.[t>90?'back':'hood']??(t>60?HOOD+.045:HOOD)}, /* the camera stands over the front of the car: towards the back one sees more of the roof */
    /* part of the picture's height, at the bottom, where the dashboard of the camera car stands: it is cut away */
    crop:o=>seqs.get(o.seq)?.crop||0,
    /* a series whose directions are not reliable: whole pictures and short fades, nothing is bent */
    quiet:o=>!!seqs.get(o.seq)?.quiet,
    host:o=>seqs.get(o.seq)?.host||null,
    picture:o=>o.by==='Panoramax'?`https://${seqs.get(o.seq)?.host||'api.panoramax.xyz'}/api/pictures/${o.id}/sd.jpg`:o.src,
    seqs,make:{seqOf,addKV,weave}
  })
}
