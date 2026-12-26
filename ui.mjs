export const $=s=>document.querySelector(s);
export const icon=(name)=>'<svg aria-hidden="true" data-id="'+name+'"><use href="assets/icons.svg#'+name+'"></use></svg>';
export function node(tag,props={},...kids){
  const n=Object.assign(document.createElement(tag),props);n.append(...kids);return n
}
export function button(text,action,cls='',glyph){
  const el=node('button',{type:'button',onclick:action,className:cls});
  if(glyph)el.innerHTML=icon(glyph);
  el.append(text);return el
}
export function item(title,subtitle,action,glyph='MapPin'){
  return button(node('span',{className:'item-name'},title,node('small',{},subtitle)),action,'list-item',glyph)
}
export const km=m=>m<1000?Math.round(m)+' m':(m/1000).toFixed(m>=100000?0:2)+' km';
export const time=secs=>secs>=3600?Math.floor(secs/3600)+' h '+Math.floor((secs%3600)/60)+' min':Math.max(1,Math.round(secs/60))+' min';
let hide;
export function toast(s){const t=$('#toast');t.hidden=false;t.textContent=s;clearTimeout(hide);hide=setTimeout(()=>t.hidden=true,3400)}
const modal=$('#modal');
let cleanup;
export function close(){modal.close()}
export function dialog(title,wide=false,clean){
  cleanup?.();cleanup=clean;
  $('#dialogTitle').textContent=title;
  modal.classList.toggle('wide-modal',wide);
  const el=$('#body');el.replaceChildren();if(!modal.open)modal.showModal();return el
}
$('.close').onclick=close;
modal.addEventListener('close',()=>{if(!modal.open){cleanup?.();cleanup=null;$('#body').replaceChildren()}});
modal.addEventListener('click',e=>{
  if(e.target!==modal)return;
  const r=modal.getBoundingClientRect();if(e.clientX<r.left||e.clientY<r.top||e.clientX>r.right||e.clientY>r.bottom)close()
});
export function help(){
  const el=dialog('How Roadmuse works');
  el.innerHTML='<p><strong>Choose your route.</strong> Search for a place or address, enter latitude, longitude or set pins on the map. Scooter means a motor scooter. Each vehicle uses its own routing profile.</p><p><strong>Ride along.</strong> The camera follows the route automatically. Drag to look around. Press Space to pause, use the timeline to seek or tap the speed to fast-forward. Playback speed is simulated. Travel times are route estimates.</p><p><strong>Know what’s real.</strong> The route follows mapped roads or a recorded track. The scenery, dashboard, lane markings and cover image are illustrations. Street photos opens nearby Panoramax imagery where available, with a Google Street View link. Photos may be older or on an adjacent street. Use this for previews only.</p><p class="hint"><strong>Privacy.</strong> Searches go to Photon. Route endpoints go to Valhalla. Map views request OpenStreetMap tiles. Simulations use OpenFreeMap tiles around the route, except for imported tracks. Street photos shares the current point with Panoramax and loads images from contributors’ servers, and with Google only if you open its link. Saved routes stay in this browser. Use public landmarks if you prefer.</p><p class="hint"><a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">© OpenStreetMap contributors</a> · <a href="https://www.openstreetmap.org/fixthemap" target="_blank" rel="noopener">Fix the map</a> · <a href="assets/monaco-license.txt" target="_blank" rel="noopener">Monaco track by Tomislav Bacinger</a></p>';
}
export function saved(){
  try{return JSON.parse(localStorage.getItem('rm.trips.1')||'[]').filter(x=>x?.id&&x.points&&x.title)}catch{return []}
}
export function saveList(list){
  try{localStorage.setItem('rm.trips.1',JSON.stringify(list));return true}
  catch{toast('Storage unavailable or full. Export your route from Map.');return false}
}
export function exportTrack(trip){
  const feature={type:'Feature',properties:{title:trip.title,source:trip.source,attribution:'© OpenStreetMap contributors, ODbL where applicable'},geometry:{type:'LineString',coordinates:trip.track.coords}};
  const a=node('a',{download:'roadmuse-track.geojson',href:URL.createObjectURL(new Blob([JSON.stringify(feature)],{type:'application/geo+json'}))});
  a.click();setTimeout(()=>URL.revokeObjectURL(a.href),2000)
}
