/* Everything that comes from outside passes through here: few requests, one after the other for each service, kept for the session,
   and only https addresses of the services we know. All texts are plain texts: put them into the page with textContent only. */
const IMAGE=/^(?:upload\.wikimedia\.org|thumb\.wikimedia\.org|api\.panoramax\.xyz|panoramax\.ign\.fr|panoramax\.openstreetmap\.fr|panoramax-storage-public-fast\.s3\.gra\.perf\.cloud\.ovh\.net|(?:storage\d+|cdn)\.(?:openstreetcam|kartaview)\.org)$/;
const LINK=/^(?:commons\.wikimedia\.org|www\.wikidata\.org|(?:[a-z-]{2,12}\.)?(?:wikipedia|wikivoyage)\.org|creativecommons\.org|www\.etalab\.gouv\.fr|api\.panoramax\.xyz|panoramax\.(?:ign|openstreetmap)\.fr|panoramax\.fr|kartaview\.org|www\.openstreetmap\.org|openfreemap\.org|openmaptiles\.org|www\.mapillary\.com)$/;
const good=(s,re)=>{try{const u=new URL(String(s));return u.protocol==='https:'&&!u.username&&!u.port&&re.test(u.hostname)?u.href:null}catch{return null}};
export const safeImage=s=>good(s,IMAGE);
export const safeLink=s=>good(String(s).replace(/^http:\/\/creativecommons/,'https://creativecommons'),LINK);
/* html or wiki text from outside -> one line of plain text, without e-mail addresses: nobody asked to have theirs spread */
const NAMED={amp:'&',lt:'<',gt:'>',quot:'"',apos:"'",nbsp:' ',ndash:'–',mdash:'—',hellip:'…',eacute:'é',egrave:'è',agrave:'à',ouml:'ö',uuml:'ü',auml:'ä',szlig:'ß',copy:'©'};
export function plain(s,max=240){
  let t=String(s??'').replace(/<(style|script)[\s\S]*?<\/\1>/gi,' ').replace(/<[^>]*>/g,' ').replace(/&(#x?[\da-f]+|\w+);/gi,(all,k)=>{
    if(k[0]==='#'){const n=k[1]==='x'||k[1]==='X'?parseInt(k.slice(2),16):parseInt(k.slice(1),10);return n>31&&n<0x110000?String.fromCodePoint(n):' '}
    return NAMED[k.toLowerCase()]??' '}).replace(/[\w.+-]+\s*(?:@|\((?:at|AT)\)|\[at\])\s*[\w-]+(?:\s*(?:\.|\(dot\))\s*[\w-]+)+/g,' ').replace(/[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g,' ').replace(/\s+/g,' ').trim();
  return t.length>max?t.slice(0,max).replace(/\s+\S*$/,'')+'…':t
}
const memory=new Map(),chain=new Map(),rest=new Map();
export const traffic={requests:0,bytes:0,byHost:{}};
/* one request after the other for each host (two for the picture tiles), and a host that says "too many" is left alone for as long as it asks */
async function turn(host,fn,signal){
  const wide=/openfreemap|panoramax/.test(host)?4:/wik/.test(host)?2:1,q=chain.get(host)||chain.set(host,{busy:0,line:[]}).get(host);
  if(q.busy>=wide)await new Promise(ok=>q.line.push(ok));else q.busy++;
  try{if(signal?.aborted)throw new DOMException('Stopped','AbortError');return await fn()}
  finally{const next=q.line.shift();if(next)next();else q.busy--}
}
export async function ask(url,{signal,ms=12000,as='json',tries=2}={}){
  const u=String(url),key=as+u;if(memory.has(key))return memory.get(key);
  const host=new URL(u).host;
  const job=turn(host,async()=>{
    for(let n=0;;n++){
      if((rest.get(host)||0)>Date.now()+4000)throw Error(host+' asks for a pause');
      const ctrl=new AbortController(),stop=()=>ctrl.abort(),timer=setTimeout(stop,ms);signal?.addEventListener('abort',stop,{once:true});
      let wait=0;
      try{
        const r=await fetch(u,{signal:ctrl.signal,credentials:'omit',referrerPolicy:'strict-origin-when-cross-origin'});
        traffic.requests++;const h=traffic.byHost[host]??={n:0,kb:0};h.n++;
        if(r.status===429||r.status===503){wait=Math.min(60,Number(r.headers.get('retry-after'))||6)*1000;rest.set(host,Date.now()+wait)}
        else if(!r.ok)throw Object.assign(Error(host+' answered '+r.status),{code:r.status});
        else{
          const buf=await r.arrayBuffer();traffic.bytes+=buf.byteLength;h.kb+=buf.byteLength/1024;
          if(as==='bytes')return new Uint8Array(buf);
          const text=new TextDecoder().decode(buf);if(as==='text')return text;
          const j=JSON.parse(text);
          if(j?.error?.code&&/busy|ratelimit|maxlag/.test(j.error.code))wait=2500*(n+1);else return j
        }
      }finally{clearTimeout(timer);signal?.removeEventListener('abort',stop)}
      if(n>=tries||signal?.aborted)throw Error(host+' is busy');
      await new Promise(ok=>setTimeout(ok,wait))
    }
  },signal);
  memory.set(key,job);if(memory.size>400)memory.delete(memory.keys().next().value);
  job.catch(()=>memory.delete(key));
  return job
}
/* results that are worth keeping for the visit (chosen photos of a route); nothing personal, gone when the tab closes */
export const keep={
  get(k){try{return JSON.parse(sessionStorage.getItem('rl:'+k))}catch{return null}},
  set(k,v){try{sessionStorage.setItem('rl:'+k,JSON.stringify(v))}catch{}}
};
export const trackKey=t=>{let h=2166136261;for(let i=0;i<=24;i++){const p=t.at(t.length*i/24);for(const v of [p[0],p[1]]){h^=Math.round(v*2e4)&0xffffff;h=Math.imul(h,16777619)}}return (h>>>0).toString(36)+Math.round(t.length)};
