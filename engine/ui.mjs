export const $=s=>document.querySelector(s);
export const icon=(name)=>'<svg aria-hidden="true" data-id="'+name+'"><use href="/roadmuse/engine/assets/icons.svg#'+name+'"></use></svg>';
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
  const p=(title,text)=>node('p',{},node('strong',{},title+' '),text);
  const a=(href,text)=>node('a',{href,target:'_blank',rel:'noopener',textContent:text});
  el.append(
    p('Choose your route.','Search for a place or an address, type latitude and longitude, or set pins on the map. Car, scooter and bicycle each get their own route.'),
    p('Ride along.','Watch from the driver’s seat, from outside or from a drone. Drag to look around, tap to pause, and use the height line at the bottom to go anywhere on the road. Behind the slider button you set the time of day, a calmer camera, or drive yourself.'),
    p('What is real.','The road, the shape of the land and the colours of the ground are real: open height data with aerial or satellite photographs laid on it. Where a country gives away sharp aerial photographs you see almost every rock. Elsewhere there is only a satellite picture, so grass, stones and trees near the road are added by the app. Houses stand where the map has them, with invented fronts. Anything called a photo is a real photograph, with its author. A ride through real photos loads about 10 to 20 MB for each kilometre, so use Wi-Fi for the long ones.'),
    p('Before you go.','The land and the photographs can be older than today, and passes close in winter. Check closures, signs and weather before you travel, and never use this page while you drive.'),
    Object.assign(p('Privacy.','There is no account and nothing is stored outside this browser. To show a ride, your browser asks open services directly for the route, the map, the landscape and the photographs around it: Photon, Valhalla, OpenFreeMap, OpenStreetMap, Mapterhorn, the mapping agency of the country, Wikimedia and Panoramax. An imported track is not sent to the route service, but its surroundings are requested in the same way.'),{className:'hint'}),
    node('p',{className:'hint'},a('https://www.openstreetmap.org/copyright','© OpenStreetMap contributors'),' · ',a('https://www.openstreetmap.org/fixthemap','Correct the map'),' · ',a('/roadmuse/engine/assets/monaco-license.txt','Monaco track by Tomislav Bacinger'))
  )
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
