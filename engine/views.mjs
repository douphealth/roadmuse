import {place,label,services,photos,streetURL,clamp} from './geo.mjs';
import {node,dialog,close,button,km,time,exportTrack} from './ui.mjs';

let loading;
function leaflet(){
  if(window.L)return Promise.resolve(window.L);
  if(!loading)loading=new Promise((ok,bad)=>{
    const lib=node('script',{src:'/roadmuse/engine/lib/leaflet.min.js',onload:()=>ok(window.L),onerror:()=>{loading=null;bad(Error('Map library could not be loaded.'))}});
    document.head.append(node('link',{rel:'stylesheet',href:'/roadmuse/engine/lib/leaflet.css'}),lib)
  });
  return loading
}
const ll=p=>[p[1],p[0]];
export async function showMap({places,select=0,accept,trip,m=0,seek}){
  let map,closed=false;
  const el=dialog(trip?'Route map':'Pick on the map',true,()=>{closed=true;map?.remove()});
  const help=node('p',{className:'hint'}),panel=node('div',{id:'map'}),note=node('p',{className:'hint',role:'status'});
  const marks=[],tabs=[],wrap=node('div',{className:'row'});
  let chosen=m;
  if(!trip){
    for(const i of [0,1]){
      const btn=button('',()=>{select=i;update();if(places[i])map?.panTo(ll(places[i].p))},'chip');
      tabs.push(btn);wrap.append(btn)
    }
    el.append(wrap)
  }
  el.append(help,panel,note);
  let L;
  try{L=await leaflet()}catch(e){note.textContent=e.message;return}
  if(closed)return;
  map=L.map(panel,{zoomControl:true,attributionControl:true,worldCopyJump:true});
  map.attributionControl.setPrefix(false);
  let fails=0;
  L.tileLayer(services.tiles,{attribution:'<a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">© OpenStreetMap contributors</a> · <a href="https://www.openstreetmap.org/fixthemap" target="_blank" rel="noopener">Fix the map</a>',maxZoom:19})
    .on('tileerror',()=>{if(++fails>=3)note.textContent='Some map tiles are unavailable. Try again when online.'}).addTo(map);
  function marker(p,name){
    return L.marker(ll(p),{icon:L.divIcon({html:name,className:'mapLabel',iconSize:[29,29],iconAnchor:[14,14]})}).addTo(map)
  }
  const pts=trip?[trip.track.coords[0],trip.track.coords.at(-1)]:places.filter(Boolean).map(p=>p.p);
  const bounds=trip?trip.track.coords.map(ll):pts.map(ll);
  const fit=()=>bounds.length>=2?map.fitBounds(bounds,{padding:[34,34],maxZoom:16,animate:false}):map.setView(bounds[0]||[29,11],bounds.length?13:2);
  fit();
  function update(){
    help.textContent='Tap to set the '+(select?'destination.':'starting point.')+' Select either field to move it.';
    tabs.forEach((t,i)=>{
      t.classList.toggle('active',i===select);
      t.textContent=(i?'To · ':'From · ')+(places[i]?.name||'Choose pin');
      marks[i]?.remove();if(places[i])marks[i]=marker(places[i].p,i?'B':'A')
    })
  }
  if(trip){
    L.polyline(bounds,{color:'#122d25',weight:8}).addTo(map);L.polyline(bounds,{color:'#b2f632',weight:4}).addTo(map);
    marker(pts[0],'A');marker(pts[1],'B');
    const dot=L.circleMarker(ll(trip.track.at(chosen)),{radius:8,color:'white',fillColor:'#eb6328',weight:3,fillOpacity:1}).addTo(map);
    const refresh=()=>{
      help.textContent=km(chosen)+' of '+km(trip.track.length)+(trip.seconds?' · Est. travel time '+time(trip.seconds):'')+' · Tap the route to jump there.';
      dot.setLatLng(ll(trip.track.at(chosen)))
    };refresh();
    map.on('click',({latlng:p})=>{chosen=trip.track.nearest([p.lng,p.lat]);refresh()});
    const acts=node('div',{className:'row'},button('Export GeoJSON',()=>exportTrack(trip),'chip','Download'),button('Go to point',()=>{seek(chosen);close()},'chip active','Navigation2'));
    el.append(acts)
  }else{
    map.on('click',({latlng})=>{
      const p=latlng.wrap(),coord=[p.lng,p.lat];places[select]=place(label(coord),coord);select=1-select;update()
    });
    update();el.append(button('Use these points',()=>{if(!places.every(Boolean)){note.textContent='Choose both points first.';return}accept(places);close()},'primary','Check'))
  }
  requestAnimationFrame(()=>{if(!closed){map.invalidateSize();fit()}})
}
export function showPhotos(track,m,seek,mode){
  let ctrl,at=m,rolling=false,timer;
  const el=dialog('Street photos',true,()=>{clearTimeout(timer);ctrl?.abort()});
  const box=node('div'),msg=node('p',{className:'hint',role:'status'}),where=node('span'),external=node('a',{className:'btn primary',target:'_blank',rel:'noreferrer',textContent:'Open Google Street View'});
  const go=(d)=>{at=clamp(at+d,0,track.length);seek(at);load()};
  const prev=button('−50 m',()=>go(-50),'chip'),next=button('+50 m',()=>go(50),'chip');
  const roll=button('Play photos',()=>{
    if(rolling){stop();return}
    rolling=true;roll.textContent='Pause';load()
  },'chip active');
  function stop(){rolling=false;clearTimeout(timer);roll.textContent='Play photos'}
  const controls=node('div',{className:'row photos'},prev,where,next,roll);
  el.append(controls,msg,box,external,node('p',{className:'hint'},'Each step follows the route. Nearby photos may show an adjacent street. Vehicle overlay is simulated. Playback stops at gaps in coverage.'));
  async function load(){
    clearTimeout(timer);ctrl?.abort();ctrl=new AbortController();const {signal}=ctrl;
    where.textContent=km(at);prev.disabled=at<=0;next.disabled=at>=track.length;
    box.replaceChildren();external.href=streetURL(track,at);
    msg.textContent='Checking Panoramax within 35 m…';
    try{
      const data=await photos(track,at,signal);if(signal.aborted)return;
      if(!data){stop();msg.textContent='No Panoramax photo within 35 m. Try Google Street View for this point.';return}
      msg.textContent='Panoramax · '+Math.round(data.distance)+' m away'+(data.date?' · '+data.date:'');
      const {showPicture}=await import('./photos.mjs');
      if(signal.aborted)return;
      const loaded=await showPicture(box,data,track.bearing(at),signal,mode);
      if(!signal.aborted&&rolling){
        if(!loaded||at>=track.length)stop();
        else timer=setTimeout(()=>go(20),2400)
      }
    }catch{if(!signal.aborted){stop();msg.textContent='Panoramax is unavailable. Try Street View for this position.'}}
  }
  load()
}
