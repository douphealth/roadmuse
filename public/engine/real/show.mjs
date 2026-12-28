/* What the person sees of the photographs of places: the small print that says what comes next, and the large view.
   All words from outside go in as text, never as html. */
import {clamp} from '../geo.mjs';
export const el=(tag,props={},...kids)=>{const n=document.createElement(tag);for(const [k,v] of Object.entries(props))if(v!=null)k in n&&k!=='list'?n[k]=v:n.setAttribute(k,v);n.append(...kids.filter(x=>x!=null&&x!==''));return n};
export const far=m=>m<950?Math.max(10,Math.round(m/(m<200?10:50))*(m<200?10:50))+' m':(m/1000).toFixed(m<9950?1:0)+' km';
const link=(href,text)=>href?el('a',{href,target:'_blank',rel:'noopener noreferrer',textContent:text}):document.createTextNode(text);
const ICON={back:'M15 5l-7 7 7 7',next:'M9 5l7 7-7 7',close:'M6 6l12 12M18 6L6 18'};
const glyph=k=>{const s=document.createElementNS('http://www.w3.org/2000/svg','svg'),p=document.createElementNS('http://www.w3.org/2000/svg','path');s.setAttribute('viewBox','0 0 24 24');s.setAttribute('aria-hidden','true');p.setAttribute('d',ICON[k]);s.append(p);return s};
const calm=()=>matchMedia('(prefers-reduced-motion: reduce)').matches;
export const nameOf=p=>p.place||p.title;
export const byLine=p=>p.author+' · '+p.licence;

/* the small print: stands at the upper left, over sky and trees, never over the road */
export function makeCard(host,{open,signal}){
  const img=el('img',{alt:'',decoding:'async'}),name=el('b'),where=el('span',{className:'rl-far'}),by=el('small'),pic=el('button',{type:'button',className:'rl-print'},img,el('span',{className:'rl-words'},el('span',{className:'rl-head'},name,where),by)),box=el('div',{className:'rl-card',hidden:true},pic);
  host.append(box);let now=null,want=null,timer=0,said='';
  pic.addEventListener('click',()=>now&&open(now));
  const tell=t=>{if(t!==said)where.textContent=said=t};
  function hide(){if(!now&&!want)return;want=null;now=null;box.classList.remove('in');clearTimeout(timer);timer=setTimeout(()=>{if(!now)box.hidden=true},calm()?0:320)}
  function set(p){
    want=p;const i=new Image();i.srcset=p.srcset||'';i.sizes='220px';i.referrerPolicy='strict-origin-when-cross-origin';
    i.onload=()=>{if(want!==p||signal?.aborted)return;const put=()=>{if(want!==p)return;now=p;img.sizes='220px';img.srcset=p.srcset||'';img.src=i.currentSrc||p.src;img.alt='Photograph: '+nameOf(p);name.textContent=nameOf(p);by.textContent='Photo '+byLine(p);pic.setAttribute('aria-label','Open the photo of '+nameOf(p)+', by '+p.author);box.hidden=false;void box.offsetWidth;box.classList.add('in')};
      clearTimeout(timer);if(now&&!calm()){box.classList.remove('in');timer=setTimeout(put,260)}else put()};
    i.onerror=()=>{p.broken=true;if(want===p)want=now};i.src=p.src
  }
  return {show(p,gap){if(!p)return hide();if(p!==want)set(p);if(now===p)tell(gap>45?far(gap):gap>-40?(p.distance<25?'here':p.side==='left'?'here, on the left':p.side==='right'?'here, on the right':'here'):'just passed')},hide,get now(){return now},dispose(){clearTimeout(timer);box.remove()}}
}

/* the large view, with who made the picture and under which licence, and a way to the spot itself */
let sheet;
export function showLarge(list,at,{seek,track,onClose}={}){
  sheet?.close();let i=clamp(at,0,list.length-1);
  const img=el('img',{alt:''}),title=el('h2',{id:'rl-title'}),facts=el('p',{className:'rl-facts'}),credit=el('p',{className:'rl-credit'}),count=el('span',{className:'rl-count'}),
    prev=el('button',{type:'button',className:'rl-round','aria-label':'Previous photo'},glyph('back')),next=el('button',{type:'button',className:'rl-round','aria-label':'Next photo'},glyph('next')),shut=el('button',{type:'button',className:'rl-round rl-shut','aria-label':'Close the photo'},glyph('close')),go=el('button',{type:'button',className:'rl-go',textContent:'Go to this place'});
  const d=el('dialog',{className:'rl-large','aria-labelledby':'rl-title'},el('div',{className:'rl-stage'},img),el('div',{className:'rl-info'},el('div',{className:'rl-text'},title,facts,credit),el('div',{className:'rl-acts'},seek?go:'',el('span',{className:'rl-steps'},prev,count,next))),shut);
  const put=()=>{const p=list[i];img.classList.remove('in');img.onload=()=>img.classList.add('in');img.sizes='100vw';img.srcset=p.srcset||'';img.src=p.src;img.alt=nameOf(p);if(img.complete)img.classList.add('in');
    title.textContent=nameOf(p);facts.textContent=[Number.isFinite(p.m)?far(p.m)+' from the start':'',p.distance>=25?far(p.distance)+(p.side==='left'?' to the left of the road':p.side==='right'?' to the right of the road':' from the road'):'taken at the road',p.date?'taken '+p.date:''].filter(Boolean).join(' · ');
    credit.replaceChildren('Photo: ',link(p.page,p.author),' · ',link(p.licenceUrl,p.licence),' · ',p.source||'Wikimedia Commons');
    count.textContent=(i+1)+' of '+list.length;prev.disabled=i<1;next.disabled=i>=list.length-1};
  const step=n=>{const j=clamp(i+n,0,list.length-1);if(j!==i){i=j;put()}};
  prev.onclick=()=>step(-1);next.onclick=()=>step(1);shut.onclick=()=>d.close();go.onclick=()=>{const m=list[i].m;d.close();seek?.(Math.max(0,m-60))};
  d.addEventListener('keydown',e=>{if(e.key==='ArrowRight')step(1);if(e.key==='ArrowLeft')step(-1);e.stopPropagation()});
  let x0=null;d.addEventListener('pointerdown',e=>{x0=e.pointerType==='touch'?e.clientX:null});d.addEventListener('pointerup',e=>{if(x0!=null&&Math.abs(e.clientX-x0)>60)step(e.clientX<x0?1:-1);x0=null});
  d.addEventListener('click',e=>{if(e.target===d||e.target.className==='rl-stage')d.close()});
  d.addEventListener('close',()=>{d.remove();if(sheet===d)sheet=null;onClose?.()},{once:true});
  document.body.append(d);sheet=d;put();d.showModal();shut.focus({preventScroll:true});return d
}
export const closeLarge=()=>sheet?.close();
export function styles(){if(![...document.querySelectorAll('link[rel=stylesheet]')].some(l=>/\/real\.css$/.test(l.href)))document.head.append(el('link',{rel:'stylesheet',href:new URL('../real.css',import.meta.url).href}))}
