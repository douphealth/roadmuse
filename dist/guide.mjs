/* The route guide: what the road is like, what to do and what to leave, where to stop and what one passes.
   Everything is worked out from open data at the moment it is opened: heights and road facts (OpenStreetMap through Valhalla), stops (OpenStreetMap through Overpass),
   places (Wikipedia), travel articles (Wikivoyage). Nothing is invented: what nobody has mapped is not mentioned.
   openGuide({trip,facts,photos,strip,signal,seek}) -> {open(), at(m), arrival(host), dispose()} */
import {node,icon,dialog,close,km,button} from './ui.mjs';
const rad=Math.PI/180,clamp=(x,a,b)=>Math.min(b,Math.max(a,x)),round=(x,n)=>Math.round(x/n)*n,many=(n,one,more)=>n+' '+(n===1?one:more);
const metres=(a,b)=>{const k=Math.cos((a[1]+b[1])/2*rad);return Math.hypot((b[0]-a[0])*k,b[1]-a[1])*111195},number=x=>Math.round(x).toLocaleString('en');

/* ---------- the shape of the road ---------- */
/* a hairpin: the road turns by more than 130 degrees within 90 metres */
export function hairpins(track){
  const step=10,n=Math.floor(track.length/step),turn=new Float32Array(n+1),found=[];let last=null,before=null;
  for(let i=0;i<=n;i++){const p=track.at(i*step);if(before){const k=Math.cos(p[1]*rad),h=Math.atan2((p[0]-before[0])*k,p[1]-before[1]);if(last!==null)turn[i]=Math.atan2(Math.sin(h-last),Math.cos(h-last))/rad;last=h}before=p}
  let sum=0;const w=9;for(let i=0;i<=n;i++){sum+=turn[i]-(i>=w?turn[i-w]:0);if(Math.abs(sum)>130&&(!found.length||(i-w/2)*step-found.at(-1)>70))found.push((i-w/2)*step)}
  return found
}
/* neighbouring pieces with the same property become one */
const runs=(edges,is,gap=25)=>{const out=[];for(const e of edges||[]){if(!is(e))continue;const l=out.at(-1);if(l&&e.from-l.to<=gap){l.to=e.to;l.name||=e.name}else out.push({from:e.from,to:e.to,name:e.name})}return out};
const total=list=>list.reduce((s,r)=>s+r.to-r.from,0);

/* where the sun stands, good to about half a degree; hour = true solar time */
export function sun(lat,day,hour){const d=23.44*Math.sin(360*(284+day)/365*rad),h=15*(hour-12),s=Math.sin(lat*rad)*Math.sin(d*rad)+Math.cos(lat*rad)*Math.cos(d*rad)*Math.cos(h*rad),up=Math.asin(clamp(s,-1,1))/rad,az=Math.atan2(-Math.cos(d*rad)*Math.sin(h*rad),Math.sin(d*rad)*Math.cos(lat*rad)-Math.cos(d*rad)*Math.sin(lat*rad)*Math.cos(h*rad))/rad;return {up,az:(az+360)%360}}
/* how much of the road looks into a low sun (3 to 22 degrees up, within 28 degrees of straight ahead), in the morning and in the evening */
export function glare(track,date=new Date()){
  const lat=track.at(track.length/2)[1],day=Math.floor((date-new Date(date.getFullYear(),0,0))/864e5),heads=[];
  for(let m=0;m<track.length-40;m+=Math.max(40,track.length/300)){const a=track.at(m),b=track.at(m+40);heads.push((Math.atan2((b[0]-a[0])*Math.cos(a[1]*rad),b[1]-a[1])/rad+360)%360)}
  const share=(from,to)=>{let hit=0,all=0;for(let h=from;h<to;h+=.25){const s=sun(lat,day,h);if(s.up<3||s.up>22)continue;for(const g of heads){all++;if(Math.abs(((s.az-g+540)%360)-180)<28)hit++}}return all?hit/all:0};
  return {morning:share(3,12),evening:share(12,21)}
}

/* ---------- services, all without key ---------- */
const kept=new Map();
async function get(url,body,signal,wait=16000){
  const key=url+(body||'');if(kept.has(key))return kept.get(key);const c=new AbortController(),t=setTimeout(()=>c.abort(),wait),stop=()=>c.abort();signal?.addEventListener('abort',stop,{once:true});
  try{const r=await fetch(url,{method:body?'POST':'GET',body,signal:c.signal,credentials:'omit',headers:body?{'Content-Type':'application/x-www-form-urlencoded'}:{}});if(!r.ok)return null;const j=await r.json();kept.set(key,j);return j}catch{return null}finally{clearTimeout(t);signal?.removeEventListener('abort',stop)}
}
/* where along the road a place lies: [metre, distance from the road] */
export function place(track,p){let best=[0,Infinity];const step=Math.max(25,track.length/2500);for(let m=0;m<=track.length;m+=step){const d=metres(track.at(m),p);if(d<best[1])best=[m,d]}for(let m=Math.max(0,best[0]-step);m<=Math.min(track.length,best[0]+step);m+=8){const d=metres(track.at(m),p);if(d<best[1])best=[m,d]}return best}
const KINDS=[
  ['view','Viewpoint','Binoculars',t=>t.tourism==='viewpoint',350],
  ['pass','Mountain pass','Mountain',t=>t.mountain_pass==='yes'||t.natural==='saddle'&&t.name,150],
  ['fall','Waterfall','Waves',t=>t.waterway==='waterfall',500],
  ['beach','Beach','Waves',t=>t.natural==='beach'&&t.name,450],
  ['food','Café or restaurant','Coffee',t=>['cafe','restaurant'].includes(t.amenity)&&t.name,120],
  ['hut','Mountain hut','Coffee',t=>t.tourism==='alpine_hut',300],
  ['picnic','Picnic place','MapPin',t=>t.tourism==='picnic_site',150],
  ['water','Drinking water','Waves',t=>t.amenity==='drinking_water',120],
  ['fuel','Petrol station','Fuel',t=>t.amenity==='fuel',250],
  ['charge','Charging point','Fuel',t=>t.amenity==='charging_station',250],
  ['park','Car park','CircleParking',t=>t.amenity==='parking'&&t.access!=='private'&&t.access!=='customers',80]
];
export async function stopsAlong(track,signal){
  if(track.length>160000)return null;const n=clamp(Math.round(track.length/350),8,110),line=[];for(let i=0;i<=n;i++){const p=track.at(track.length*i/n);line.push(p[1].toFixed(5),p[0].toFixed(5))}
  const R=Math.round(clamp(track.length/n*.55+120,200,700)),at=`(around:${R},${line.join(',')})`,q=`[out:json][timeout:14];(nwr${at}[tourism~"^(viewpoint|picnic_site|alpine_hut)$"];node${at}[mountain_pass=yes];node${at}[natural=saddle][name];node${at}[waterway=waterfall];nwr${at}[natural=beach][name];nwr${at}[amenity~"^(cafe|restaurant)$"][name];nwr${at}[amenity~"^(fuel|charging_station|drinking_water|parking)$"];);out center 700;`;
  const data=await get('https://overpass-api.de/api/interpreter','data='+encodeURIComponent(q),signal)||await get('https://overpass.kumi.systems/api/interpreter','data='+encodeURIComponent(q),signal);if(!data?.elements)return null;
  const out=[];for(const e of data.elements){const t=e.tags||{},k=KINDS.find(k=>k[3](t)),p=e.center?[e.center.lon,e.center.lat]:[e.lon,e.lat];if(!k||!Number.isFinite(p[0]))continue;const [m,off]=place(track,p);if(off>k[4])continue;const name=t['name:en']||t.name||'';if(out.some(o=>o.kind===k[0]&&(Math.abs(o.m-m)<60||name&&o.name===name)))continue;out.push({kind:k[0],what:k[1],icon:k[2],name,m,off,ele:Number(t.ele)||0,fee:t.fee==='yes'})}
  return out.sort((a,b)=>a.m-b.m)
}
const WIKI='action=query&format=json&origin=*&prop=extracts|info|coordinates&exintro=1&explaintext=1&inprop=url';
async function near(host,p,radius,limit,sentences,signal){const j=await get(`https://en.${host}.org/w/api.php?${WIKI}&exsentences=${sentences}&exlimit=${Math.min(20,limit)}&colimit=${limit}&generator=geosearch&ggscoord=${p[1].toFixed(5)}|${p[0].toFixed(5)}&ggsradius=${Math.round(radius)}&ggslimit=${limit}`,null,signal,9000);return Object.values(j?.query?.pages||{})}
export async function sightsAlong(track,signal){
  const n=clamp(Math.round(track.length/5000),2,7),jobs=[];for(let i=0;i<=n;i++)jobs.push(near('wikipedia',track.at(track.length*i/n),clamp(track.length/n*.6,1200,4000),16,3,signal));
  /* 'X is a commune in the department of Y' says nothing to a traveller: only what comes after it counts */
  const dull=/^[^.]*\b(is|was) (an? |the )?([\w-]+ ){0,4}(commune|municipality|village|hamlet|comune|frazione|town|locality|settlement|quarter|neighbou?rhood|district|railway station|canton)\b[^.]*\.\s*/i,worth=t=>{const r=t.replace(/\s*\([^()]*\)/g,'').replace(/\s+/g,' ').trim(),x=r.replace(dull,'').replace(/[,;]?\s*(It|He|She)?[^.]*\bi\.e\.$/,'');return x===r?r:x.length>70?x:''};
  const seen=new Map();for(const p of (await Promise.all(jobs)).flat())if(p.coordinates?.[0]&&p.extract&&!seen.has(p.pageid)&&!/diocese|deanery|department|arrondissement|province|region|canton|railway|station|battle|election|\b(19|20)\d\d\b/i.test(p.title)){const text=worth(p.extract);if(text.length<60)continue;const c=p.coordinates[0],[m,off]=place(track,[c.lon,c.lat]);if(off<1300)seen.set(p.pageid,{title:p.title,text:text.length>330?text.slice(0,330).replace(/\s\S*$/,"")+"…":text,url:p.fullurl,size:p.length,m,off})}
  /* the articles with most to say, spread along the road */
  const all=[...seen.values()].sort((a,b)=>b.size/(1+b.off/500)-a.size/(1+a.off/500)),out=[];for(const p of all)if(out.length<8&&!out.some(o=>Math.abs(o.m-p.m)<track.length/40))out.push(p);return out.sort((a,b)=>a.m-b.m)
}
async function travel(track,signal){
  const l=(await Promise.all([0,.5,1].map(f=>near('wikivoyage',track.at(track.length*f),10000,4,1,signal)))).flat(),seen=new Map();for(const p of l)if(p.fullurl&&!seen.has(p.pageid))seen.set(p.pageid,p);return [...seen.values()].sort((a,b)=>b.length-a.length).slice(0,3)
}

/* ---------- advice: each sentence stands on a measured or mapped fact ---------- */
export function advice({mode,length,strip,facts,bends,stops,light,top}){
  const yes=[],no=[],bike=mode==='bicycle',scooter=mode==='motor_scooter',edges=facts?.edges||[],tunnels=runs(edges,e=>e.tunnel).filter(t=>t.to-t.from>30),rough=total(runs(edges,e=>e.unpaved)),longest=Math.max(0,...tunnels.map(t=>t.to-t.from));
  let steep=0,where=0,up=0;if(facts?.heights)for(let m=0;m<=length-1000;m+=100){const g=(strip.height(m+1000)-strip.height(m))/10;if(g<steep){steep=g;where=m}up=Math.max(up,g)}
  const fuel=stops?.find(s=>s.kind==='fuel'),food=stops?.find(s=>s.kind==='food'||s.kind==='hut'),water=stops?.find(s=>s.kind==='water'),views=stops?.filter(s=>s.kind==='view'&&s.m>300)||[],place=stops?.find(s=>s.m>300&&['view','park','picnic'].includes(s.kind));
  if(top>1500)yes.push(`Ask whether the road is open before you leave: it climbs to ${number(round(top,10))} m, and high roads are often closed by snow from autumn to late spring.`);
  if(top>1200)yes.push(bike||scooter?'Take a jacket for the way down. It is about 6 degrees colder for each 1,000 m you climb.':'Take something warm. It is about 6 degrees colder for each 1,000 m you climb.');
  if(steep<-6)yes.push(bike?`Brake early and in turns, front and back: ${where<700?"right at the start":"at km "+(where/1000).toFixed(0)} the road falls ${Math.abs(steep).toFixed(0)} % for a kilometre.`:`Go down in a low gear, so that the brakes stay cool: ${where<700?"right at the start":"at km "+(where/1000).toFixed(0)} the road falls ${Math.abs(steep).toFixed(0)} % for a kilometre.`);
  if(bike&&up>5)yes.push(`Keep something in your legs: the hardest kilometre climbs ${up.toFixed(0)} %.`);
  if(tunnels.length)yes.push(bike?`Bring lights front and back, also by day: ${many(tunnels.length,'tunnel','tunnels')}, the longest ${number(round(longest,10))} m.`:`Take off your sunglasses and switch on the lights in time: ${many(tunnels.length,'tunnel','tunnels')}, the longest ${number(round(longest,10))} m.`);
  if(stops&&length>15000&&!bike)fuel?length>40000&&yes.push(`Fill up at km ${(fuel.m/1000).toFixed(0)}${fuel.name?' ('+fuel.name+')':''}: the map shows ${many(stops.filter(s=>s.kind==='fuel').length,'petrol station','petrol stations')} on this road.`):yes.push('Fill up before you start: the map shows no petrol station on this road.');
  if(stops&&(bike?length>8000:length>20000)&&!food&&!water)yes.push('Bring water and food: the map shows no café and no fountain on this road.');else if(bike&&water)yes.push(`You can fill your bottle at km ${(water.m/1000).toFixed(1)}.`);
  if(views.length)yes.push(`Plan time to stop: ${many(views.length,'viewpoint','viewpoints')}, the first after ${km(Math.max(50,views[0].m))}.`);
  if(bends.length>4)no.push(`Do not cut the ${bends.length} tight bends. Buses and lorries may need the whole width.`);
  if(place&&(top>600||bends.length>4))no.push(`Do not stop on the road for a photograph. ${place.what==='Viewpoint'?'A viewpoint':'A '+place.what.toLowerCase()} is at km ${(place.m/1000).toFixed(1)}.`);
  if(rough>100)no.push((scooter||bike?'Do not brake hard where the surface is loose: ':'Do not hurry where the surface is loose: ')+`${km(rough)} are marked as unpaved.`);
  if(light.morning>.22||light.evening>.22){const e=light.evening>=light.morning;no.push(`Do not start ${e?'in the last two hours before sunset':'in the first two hours after sunrise'} if you dislike low sun: at this time of year it shines into your eyes on about ${Math.round((e?light.evening:light.morning)*100)} % of the road.`)}
  if(edges.length&&edges.filter(e=>e.left).length>edges.length/2)no.push('Do not forget: traffic keeps to the left here.');
  return {yes,no,tunnels,rough}
}

export const GUIDE_CSS=`.gd{display:grid;gap:26px}.gd h3{font-size:20px;letter-spacing:-.02em;margin:0 0 10px}.gd p{margin:0}
.gd-facts{display:grid;grid-template-columns:repeat(auto-fit,minmax(118px,1fr));gap:10px}.gd-facts div{padding:12px 14px;border-radius:16px;background:#ffffff12;font-size:14px;color:var(--muted);line-height:1.35}.gd-facts b{display:block;font-size:22px;line-height:1.2;color:#fff;letter-spacing:-.02em}
.gd-hill{position:relative;height:150px;border-radius:16px;background:#0c1715;overflow:hidden;cursor:pointer;touch-action:pan-y}.gd-hill svg{position:absolute;inset:0;width:100%;height:100%}.gd-hill span{position:absolute;top:8px;left:12px;font-size:13px;color:#fff;text-shadow:0 1px 4px #000}.gd-hill small{position:absolute;bottom:6px;font-size:13px;color:#dfe8e4;text-shadow:0 1px 4px #000}.gd-hill small:first-of-type{left:12px}.gd-hill small:last-of-type{right:12px}
.gd-two{display:grid;grid-template-columns:1fr 1fr;gap:14px}.gd-two>div{padding:16px 18px;border-radius:18px;background:#ffffff0f}.gd-two .no{background:#3a231acc}.gd-two ul{margin:0;padding:0;list-style:none;display:grid;gap:11px;font-size:15px;line-height:1.5}
.gd-stops{display:grid;grid-template-columns:repeat(auto-fill,minmax(250px,1fr));gap:8px}.gd-stops button{display:flex;align-items:center;gap:12px;min-height:56px;padding:9px 14px;border-radius:14px;background:#ffffff10;text-align:left;font-weight:400;justify-content:flex-start}.gd-stops button:hover{background:#ffffff22}.gd-stops svg{flex:none;width:22px;height:22px;color:var(--acid)}.gd-stops span{flex:1;min-width:0;font-size:15px;line-height:1.3;overflow-wrap:anywhere}.gd-stops small{display:block;font-size:13px;color:var(--muted)}
.gd-see{display:grid;grid-template-columns:repeat(auto-fill,minmax(250px,1fr));gap:12px}.gd-see article{padding:15px 17px;border-radius:18px;background:#ffffff0f;font-size:14px;line-height:1.5;color:var(--muted)}.gd-see strong{display:block;font-size:17px;line-height:1.3;color:#fff;margin-bottom:5px}.gd-see button,.gd-see a{display:inline-flex;align-items:center;min-height:44px;margin-right:16px;padding:0;background:none;font-size:14px;font-weight:600;color:var(--acid);text-decoration:none}
.gd-from{font-size:13px;line-height:1.55;color:var(--muted)}.gd-from a{color:inherit;display:inline-block;padding:4px 0}
.gd-end{display:flex;flex-wrap:wrap;gap:9px;margin:14px 0 4px}.gd-end button{display:flex;align-items:center;gap:9px;min-height:48px;padding:0 17px;border-radius:24px;background:#ffffff1f;color:#fff;font-size:15px}.gd-end svg{width:20px;height:20px;color:var(--acid)}
@media(max-width:620px){.gd-two{grid-template-columns:1fr}.gd-hill{height:120px}.gd{gap:22px}}`;

export async function openGuide({trip,facts,photos=()=>[],strip,signal,seek}={}){
  const track=trip.track,mode=trip.mode||trip.profile||'auto',local=trip.local,bends=hairpins(track);let known=null,stops,sights,links,asked=null,live=null;facts?.then?.(f=>{known=f;live?.()});
  const style=node('style',{},GUIDE_CSS);document.head.append(style);
  const look=()=>asked||=local?Promise.resolve():Promise.all([stopsAlong(track,signal).then(s=>{stops=s;live?.()}),sightsAlong(track,signal).then(s=>{sights=s;live?.()}).catch(()=>{sights=[];live?.()}),travel(track,signal).then(s=>{links=s;live?.()}).catch(()=>{links=[]})]);
  const go=m=>{close();seek?.(clamp(m-60,0,track.length-1))};
  const top=()=>{let t=0;if(known?.heights)for(let m=0;m<=track.length;m+=100)t=Math.max(t,strip.height(m));return t};
  function hill(){
    const h=node('div',{className:'gd-hill',role:'img',ariaLabel:'Heights along the road'});if(!known?.heights)return null;const N=240,v=[];for(let i=0;i<=N;i++)v.push(strip.height(track.length*i/N));const lo=Math.min(...v),hi=Math.max(...v),span=Math.max(hi-lo,60),y=x=>132-(x-lo)/span*98,xy=v.map((a,i)=>(i/N*1000).toFixed(1)+' '+y(a).toFixed(1));
    const steep=v.slice(0,-1).map((a,i)=>{const g=Math.abs(strip.grade(track.length*(i+.5)/N));return `<path d="M${xy[i]}L${xy[i+1]}" stroke="${g>9?'#ff6b4a':g>6?'#ffb054':g>3?'#f3e27a':'#d6fc65'}"/>`}).join('');
    h.innerHTML=`<svg viewBox="0 0 1000 150" preserveAspectRatio="none" aria-hidden="true"><path d="M0 150L${xy.join('L')}L1000 150Z" fill="#ffffff1c"/><g fill="none" stroke-width="3" vector-effect="non-scaling-stroke">${steep}</g></svg>`;h.append(node('span',{},number(round(Math.max(hi,top()),10))+' m at the top'),node('small',{},number(round(v[0],10))+' m'),node('small',{},number(round(v[N],10))+' m'));
    h.onclick=e=>{const r=h.getBoundingClientRect();go(track.length*(e.clientX-r.left)/r.width+60)};return h
  }
  function draw(el){
    const t=top(),a=advice({mode,length:track.length,strip,facts:known,bends,stops,light:glare(track),top:t}),box=node('div',{className:'gd'}),fact=(b,s)=>node('div',{},node('b',{},b),s);
    const F=[fact(km(track.length),'to drive'.replace('drive',mode==='auto'?'drive':'ride'))];if(known?.heights){const c=strip.climb();if(c>=20)F.push(fact(number(round(c,10))+' m','of climbing'));if(t>=100)F.push(fact(number(round(t,10))+' m','highest point'))}if(bends.length)F.push(fact(String(bends.length),bends.length===1?'tight bend':'tight bends'));if(a.tunnels.length)F.push(fact(String(a.tunnels.length),a.tunnels.length===1?'tunnel':'tunnels'));
    box.append(node('div',{className:'gd-facts'},...F));const h=hill();if(h)box.append(h);
    if(a.yes.length||a.no.length)box.append(node('div',{className:'gd-two'},...[['Do',a.yes,'yes'],['Better not',a.no,'no']].filter(x=>x[1].length).map(([title,l,c])=>node('div',{className:c},node('h3',{},title),node('ul',{},...l.map(s=>node('li',{},s)))))));
    const good=(stops||[]).filter(s=>!['park','charge'].includes(s.kind)||!(stops||[]).some(o=>o.kind==='view')&&s.kind==='park'),order={view:0,pass:0,fall:0,beach:1,hut:1,picnic:2,food:2,water:3,fuel:3,park:4},pick=[...good].sort((x,y)=>(order[x.kind]??5)-(order[y.kind]??5)||!!y.name-!!x.name).slice(0,14).sort((x,y)=>x.m-y.m);
    if(pick.length)box.append(node('section',{},node('h3',{},'Where to stop'),node('div',{className:'gd-stops'},...pick.map(s=>{const b=node('button',{type:'button',onclick:()=>go(s.m)});b.innerHTML=icon(s.icon);b.append(node('span',{},s.name||s.what,node('small',{},(s.name?s.what+' · ':'')+'km '+(s.m/1000).toFixed(1)+(s.ele>400?' · '+number(s.ele)+' m':''))));return b}))));
    else if(stops===undefined&&!local)box.append(node('p',{className:'gd-from'},'Looking for places to stop…'));else if(stops===null)box.append(node('p',{className:'gd-from'},'The service that knows the places to stop does not answer at the moment.'));
    if(sights?.length)box.append(node('section',{},node('h3',{},'What you pass'),node('div',{className:'gd-see'},...sights.map(p=>node('article',{},node('strong',{},p.title),p.text+' ',node('div',{},node('button',{type:'button',onclick:()=>go(p.m)},'Go to km '+(p.m/1000).toFixed(1)),node('a',{href:p.url,target:'_blank',rel:'noopener'},'Wikipedia')))))));
    const from=node('p',{className:'gd-from'},'Worked out from open data, which can be old or incomplete. Signs and people on the spot come first. ');const link=(t,u)=>node('a',{href:u,target:'_blank',rel:'noopener'},t);
    if(links?.length){from.append('Travel articles: ');links.forEach((l,i)=>from.append(i?', ':'',link(l.title,l.fullurl)));from.append('. ')}
    from.append('Sources: ',link('© OpenStreetMap contributors','https://www.openstreetmap.org/copyright'),' (road, stops), heights: ',link('Mapterhorn','https://mapterhorn.com/attribution/'),...(sights?.length?[', short texts from Wikipedia, ',link('CC BY-SA 4.0','https://creativecommons.org/licenses/by-sa/4.0/')]:[]),'.');box.append(from);el.replaceChildren(box)
  }
  const api={
    open(){const d=dialog('Before you go',true,()=>{live=null}),el=node('div');d.append(el);live=()=>{if(el.isConnected)draw(el);else live=null};draw(el);look()},
    at(){},
    arrival(host){look()?.then(()=>{if(!host?.isConnected||signal?.aborted)return;const best=(stops||[]).filter(s=>['view','fall','pass','beach'].includes(s.kind)).sort((a,b)=>!!b.name-!!a.name).slice(0,3).sort((a,b)=>a.m-b.m),row=node('div',{className:'gd-end'},...best.map(s=>{const b=node('button',{type:'button',onclick:()=>{seek?.(clamp(s.m-60,0,track.length-1))}});b.innerHTML=icon(s.icon);b.append(s.name||s.what+' at km '+(s.m/1000).toFixed(1));return b})),g=node('button',{type:'button',onclick:()=>api.open()});g.innerHTML=icon('BookOpen');g.append('What to know before you go');row.append(g);host.replaceChildren(row)})},
    dispose(){live=null;style.remove()}
  };
  return api
}
