/* Real photographs along a route. Three things:
   alongRoute  - photographs of the places the road passes (Wikimedia Commons), with author and licence;
   the film    - the road itself in real street photographs, picture after picture, seen from the driver's seat (Panoramax, KartaView);
   openReal    - both together for the ride page. Exact calls: HOOKS.md. */
import {clamp} from './geo.mjs';
import {findPhotos} from './real/commons.mjs';
import {choose} from './real/pick.mjs';
import {createFilm} from './real/film.mjs';
import {keep,trackKey} from './real/net.mjs';
import {makeCard,showLarge,closeLarge,styles} from './real/show.mjs';
const best=l=>[...l].sort((a,b)=>a.rank-b.rank);

/* -> photographs, best first. onFound is called as soon as a first few are known, and again with the final choice */
export async function alongRoute(track,{signal,onFound}={}){
  const key='p2'+trackKey(track),old=keep.get(key);if(old){onFound?.(old);return old}
  let first=null,early=[];const slim=l=>best(l).map(({look,cats,about,base,score,credit,object,...p})=>({...p,about:String(about||'').slice(0,160)}));
  const found=await findPhotos(track,{signal,onFound(add,judged){if(!judged)return;early.push(...add);clearTimeout(first);first=setTimeout(async()=>{first=0;const l=await choose(track,early.map(p=>({...p})),{signal,max:8});if(!signal?.aborted&&first===0&&l.length)onFound?.(slim(l))},350)}});
  clearTimeout(first);if(signal?.aborted)return [];const list=slim(await choose(track,found.photos,{signal}));first=-1;if(signal?.aborted)return [];
  if(list.length||!found.fail.length)keep.set(key,list);onFound?.(list);return list
}

/* for the ride page. host: where the street film stands; ahead: where the small print stands */
export async function openReal({track,mode='auto',host,ahead,signal,seek,pause,onFound,onCover,onCredit,mapillary=null,quality='auto',data='auto'}={}){
  styles();let photos=[],road=[],off=false,credit=null;
  const film=createFilm({track,host,signal,mapillary,quality,data,onCover,onCredit(c){credit=c;onCredit?.(credits())}});
  const credits=()=>credit?[{text:credit.source+', '+credit.author+' · '+credit.licence+(credit.date?' · '+credit.date:''),url:credit.page||credit.licenceUrl,now:true}]:[];
  const large=p=>{pause?.();const l=[...photos].sort((a,b)=>a.m-b.m);showLarge(l,Math.max(0,l.indexOf(p)),{seek,track})};
  const card=ahead?makeCard(ahead,{open:large,signal}):null;
  const looking=alongRoute(track,{signal,onFound(l){if(off)return;photos=l;road=l.filter(p=>p.kind==='place').sort((a,b)=>a.m-b.m);onFound?.(l)}}).catch(e=>{if(!signal?.aborted)console.warn('photographs',e);return []});
  const api={
    film,get cover(){return film.cover},get free(){return film.free},set free(v){film.free=v},get raised(){return film.raised},get photos(){return photos},looking,looked:film.looked,
    available:m=>film.available(m),reason:()=>film.reason(),show:m=>film.show(m),hide:()=>film.hide(),render:(m,dt,cam)=>film.render(m,dt,cam),busy:()=>film.busy(),hold:w=>film.hold(w),get set(){return film.set},get thirsty(){return film.thirsty},get view(){return film.view},
    seek(m,wait){film.seek(m,wait);card?.hide()},resize:()=>film.resize(),behind:()=>film.behind(),credits,
    /* the small print of what comes next; call it a few times a second */
    ahead(m,v=0){if(!card)return;const lead=clamp(v*26,320,1100),p=road.find(q=>!q.broken&&q.m>m-Math.max(18,v*2.2)&&q.m-m<lead);card.show(p||null,p?p.m-m:0)},
    open(p){const q=typeof p==='number'?best(photos).sort((a,b)=>Math.abs(a.m-p)-Math.abs(b.m-p))[0]:p||best(photos)[0];if(q)large(q)},
    dispose(){if(off)return;off=true;film.dispose();card?.dispose();closeLarge()}
  };
  signal?.addEventListener('abort',()=>api.dispose(),{once:true});return api
}
export {createFilm,showLarge};
