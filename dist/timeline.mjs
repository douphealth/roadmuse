/* The time line of the ride is the road itself: its height profile, coloured by steepness, with tunnels and the places that have a photograph.
   timeline(host, track, {seek}) -> {at(m), facts(f), photos(list), cover([{from,to}]), grade(m), resize(), dispose()} */
import {clamp} from './geo.mjs';
import {km,node} from './ui.mjs';
const STEEP=[[3,'#8fc7b4'],[6,'#d9d27a'],[9,'#f0a35a'],[99,'#e8674f']];
export const steepColour=g=>STEEP.find(([to])=>Math.abs(g)<to)[1];

export function timeline(host,track,{seek}){
  const canvas=node('canvas',{className:'tl-canvas'}),range=node('input',{type:'range',min:0,max:Math.max(1,Math.round(track.length)),step:Math.max(1,Math.round(track.length/2000)),value:0,className:'tl-range'}),here=node('span',{className:'tl-here'}),end=node('span',{className:'tl-end'}),dots=node('div',{className:'tl-dots'});
  canvas.setAttribute('aria-hidden','true');range.setAttribute('aria-label','Position on the route');end.textContent=km(track.length);
  host.replaceChildren(canvas,dots,range,here,end);
  let facts=null,heights=null,still=null,shown=-1,photos=[],cover=[];
  range.addEventListener('input',()=>{const v=Number(range.value);seek(v+Number(range.step)>track.length?track.length:v)});
  /* heights without the noise of the model (a road on a cliff reads the cliff): a mean over about 300 m */
  function smooth(f){const h=f.heights,w=Math.max(1,Math.round(150/f.step)),out=new Float32Array(h.length);let sum=0,n=0,a=0,b=0;for(let i=0;i<h.length;i++){while(b<=Math.min(h.length-1,i+w)){sum+=h[b++];n++}while(a<i-w){sum-=h[a++];n--}out[i]=sum/n}return out}
  const height=m=>{if(!heights)return 0;const x=clamp(m/facts.step,0,heights.length-1),i=Math.floor(x);return heights[i]+(heights[Math.min(i+1,heights.length-1)]-heights[i])*(x-i)};
  const grade=m=>{if(!heights)return 0;const a=clamp(m-60,0,track.length),b=clamp(m+60,0,track.length);return b>a?100*(height(b)-height(a))/(b-a):0};
  /* metres climbed in all; ups and downs of less than 12 m are the model's, not the road's */
  const climb=()=>{if(!heights)return 0;let sum=0,low=heights[0],top=heights[0];for(const h of heights){if(h>top)top=h;if(top-h>12){if(top-low>12)sum+=top-low;low=top=h}else if(h<low&&top-low<12)low=top=h}return sum+(top-low>12?top-low:0)};
  function paint(){
    const d=Math.min(devicePixelRatio||1,2),w=host.clientWidth,h=canvas.clientHeight;if(!w||!h)return;
    canvas.width=w*d;canvas.height=h*d;still=document.createElement('canvas');still.width=w*d;still.height=h*d;
    const c=still.getContext('2d');c.scale(d,d);
    const base=h-3;let lo=0,hi=1;if(heights){lo=Math.min(...heights);hi=Math.max(...heights,lo+60)}
    const y=m=>heights?base-3-(height(m)-lo)/(hi-lo)*(h-13):base-4;
    /* the ground under the road */
    c.beginPath();c.moveTo(0,h);for(let x=0;x<=w;x+=2)c.lineTo(x,y(x/w*track.length));c.lineTo(w,h);c.closePath();c.fillStyle='#ffffff1c';c.fill();
    /* the road, coloured where it is steep */
    c.lineWidth=3;c.lineCap='round';for(let x=0;x<w;x+=3){const m=x/w*track.length;c.beginPath();c.moveTo(x,y(m));c.lineTo(Math.min(w,x+3.4),y((x+3.4)/w*track.length));c.strokeStyle=heights?steepColour(grade(m)):'#ffffff70';c.stroke()}
    /* tunnels: the line goes under */
    for(const e of facts?.edges||[])if(e.tunnel&&e.to-e.from>25){const a=e.from/track.length*w,b=Math.max(a+2,e.to/track.length*w);c.fillStyle='#0b1513';c.fillRect(a,y((e.from+e.to)/2)-2,b-a,4)}
    /* where the ride can show real photographs */
    c.fillStyle='#d6fc65';for(const q of cover){const a=q.from/track.length*w,b=Math.max(a+2,q.to/track.length*w);c.fillRect(a,h-2.5,b-a,2.5)}
    shown=-1;put(last)
  }
  let last=0;
  function put(m){
    last=m;const w=canvas.width,x=Math.round(m/track.length*w);if(x===shown||!still)return;shown=x;
    const c=canvas.getContext('2d'),h=canvas.height;c.clearRect(0,0,w,h);c.globalAlpha=.62;c.drawImage(still,0,0);c.globalAlpha=1;
    if(x>0){c.save();c.beginPath();c.rect(0,0,x,h);c.clip();c.drawImage(still,0,0);c.globalCompositeOperation='source-atop';c.fillStyle='#d6fc6538';c.fillRect(0,0,x,h);c.restore()}
    c.fillStyle='#fff';c.fillRect(x-1,0,2,h);
    range.value=m;range.setAttribute('aria-valuetext',km(m)+' of '+km(track.length));here.textContent=km(m)
  }
  function pin(){dots.replaceChildren(...photos.filter((p,i,a)=>p.kind==='place'&&a.findIndex(q=>q.kind==='place'&&Math.abs(q.m-p.m)<track.length/60)===i).slice(0,24).map(p=>{const s=node('span');s.style.left=p.m/track.length*100+'%';return s}))}
  paint();
  return {at:put,grade,height,climb,resize:paint,facts(f){facts=f;heights=f?.heights?smooth(f):null;paint()},photos(list){photos=list;pin()},cover(list){cover=list||[];paint()},dispose(){host.replaceChildren()}}
}
