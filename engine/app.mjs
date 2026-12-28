import {route,Path,place,profiles,trips,geocode,parseLL,label,getJSON} from './geo.mjs';
import {$,node,dialog,help,button,item,close,icon,km,saved,saveList} from './ui.mjs';

for(const i of document.querySelectorAll('i[data-icon]'))i.outerHTML=icon(i.dataset.icon);
for(const [id,p] of Object.entries(profiles)){
  const l=node('label',{className:'vehicle'});
  l.innerHTML=icon(p.icon);l.append(node('input',{type:'radio',name:'vehicle',value:id,checked:id==='auto',className:'sr'}),p.name);
  $('#vehicles').append(l)
}
const vehicle=()=>$('input[name=vehicle]:checked').value;
const fields=['from','to'].map(id=>({el:$('#'+id),list:$('#'+id+'list'),i:-1,items:[]}));
let job=null,locId=0;
function status(msg=''){$('#status').textContent=msg;$('#status').hidden=!msg}
function reset(f){
  clearTimeout(f.timer);f.req?.abort();f.i=-1;f.items=[];
  f.list.hidden=true;f.el.setAttribute('aria-expanded','false');f.el.removeAttribute('aria-activedescendant')
}
function setPoint(f,obj){
  if(f===fields[0])locId++;
  reset(f);f.value=obj;f.el.value=obj?.name||'';status()
}
function cancel(){
  job?.abort();job=null;
  $('#start span').textContent='Start drive';$('#start svg').outerHTML=icon('Play');status()
}
function setTrip(t){
  cancel();fields.forEach((f,i)=>setPoint(f,t[i+1]))
}
setTrip(trips[0]);
function options(f,rows,empty){
  f.items=rows;f.i=-1;f.list.hidden=false;f.el.setAttribute('aria-expanded','true');
  f.list.replaceChildren(...rows.map((obj,i)=>{
    const parts=obj.name.split(', '),el=item(parts.shift(),parts.join(', ')||label(obj.p),()=>{setPoint(f,obj);f.el.focus();reset(f)});
    el.id=f.el.id+'-opt'+i;el.tabIndex=-1;el.setAttribute('role','option');el.setAttribute('aria-selected','false');
    el.onmousedown=e=>e.preventDefault();return el
  }));
  if(!rows.length)f.list.append(node('p',{},empty));
}
async function search(f,commit=false){
  const q=f.el.value.trim();reset(f);
  if(!q||f.value)return;
  const ll=parseLL(q);
  if(ll){if(commit)setPoint(f,place(label(ll),ll));else options(f,[place(label(ll),ll)]);return}
  if(q.length<2){status('Enter a place, an address or latitude, longitude.');return}
  const req=f.req=new AbortController();options(f,[],'Finding places…');
  try{
    const rows=await geocode(q,req.signal);if(req.signal.aborted)return;
    if(commit&&rows.length===1){setPoint(f,rows[0]);return}
    options(f,rows,'No places found. Add the city or try coordinates.');
    if(commit&&rows.length)status('Choose the matching place to confirm the location.');
  }catch{if(!req.signal.aborted)options(f,[],'Search unavailable. Try latitude, longitude or pick on the map.')}
}
for(const f of fields){
  f.el.onfocus=()=>f.el.select();
  f.el.oninput=()=>{
    if(f===fields[0])locId++;cancel();reset(f);f.value=null;
    if(f.el.value.trim().length>=2)f.timer=setTimeout(()=>search(f),470)
  };
  f.el.onkeydown=e=>{
    if(e.key==='Escape'){reset(f);return}
    if(e.key==='Enter'&&f.items.length){e.preventDefault();setPoint(f,f.items[Math.max(0,f.i)]);return}
    if(!['ArrowDown','ArrowUp'].includes(e.key)||!f.items.length)return;
    e.preventDefault();f.i=(f.i+(e.key==='ArrowDown'?1:-1)+f.items.length)%f.items.length;
    Array.from(f.list.children).forEach((el,i)=>el.setAttribute('aria-selected',String(i===f.i)));
    const cur=f.list.children[f.i];cur.scrollIntoView({block:'nearest'});f.el.setAttribute('aria-activedescendant',cur.id)
  };
  f.el.onblur=()=>setTimeout(()=>{if(document.activeElement!==f.el&&!f.list.contains(document.activeElement))reset(f)},160)
}
$('#swap').onclick=()=>{
  const a=fields.map(f=>[f.value,f.el.value]).reverse();cancel();
  fields.forEach((f,i)=>{setPoint(f,a[i][0]);f.el.value=a[i][1]})
};
$('#vehicles').onchange=cancel;
$('#locate').onclick=()=>{
  cancel();const id=++locId;status('Locating you…');
  if(!navigator.geolocation)return status('Location unavailable. Pick your starting point on the map.');
  navigator.geolocation.getCurrentPosition(({coords:c})=>{
    if(id===locId)setPoint(fields[0],place('My location',[c.longitude,c.latitude]))
  },()=>{if(id===locId)status('Could not get your location. Type an address or pick on the map.')},{timeout:10000,maximumAge:60000})
};
$('#pick').onclick=$('#pin').onclick=async e=>{
  cancel();const to=e.currentTarget.id==='pin';
  const {showMap}=await import('./views.mjs');
  showMap({places:fields.map(f=>f.value),select:to?1:0,accept:(pts)=>setTrip(['',...pts])});
};
$('.help').onclick=help;
async function launch(data){
  const {begin}=await import('./ride.mjs');
  cancel();close();fields.forEach(reset);begin({...data,mode:data.mode||vehicle()})
}
$('#plan').onsubmit=async e=>{
  e.preventDefault();if(job)return cancel();++locId;
  for(const f of fields){
    if(f.value&&f.value.name!==f.el.value)f.value=null;
    if(!f.value){f.el.focus();await search(f,true);if(!f.value)return}
  }
  const [a,b]=fields.map(f=>f.value),mode=vehicle();status();
  const controller=job=new AbortController();
  $('#start span').textContent='Finding route · Cancel';$('#start svg').outerHTML=icon('X');
  try{
    const data=await route(a.p,b.p,mode,controller.signal);
    if(job!==controller)return;
    const title=[a,b].map(x=>parseLL(x.name)?x.name:x.name.split(',')[0]).join(' to ');
    await launch({...data,title,mode,dest:b.name,points:[a,b]});
  }catch(err){if(job===controller){cancel();status(err.message)}}
};
async function demo(){
  cancel();close();
  try{
    const data=await getJSON('/roadmuse/engine/assets/monaco.geojson');
    await launch({title:'Monaco circuit',dest:'Monaco circuit',source:'Recorded layout · T. Bacinger',track:new Path(data.features[0].geometry.coordinates),demo:true})
  }catch(e){status('Could not open the built-in track. '+e.message)}
}
$('#demo').onclick=demo;
$('#explore').onclick=()=>{
  cancel();const el=dialog('Explore drives',true);
  const show=only=>{
    grid.replaceChildren(...trips.filter(t=>!only||t[3].photos).map(trip=>{
      const m=trip[3],b=node('button',{type:'button',className:'drive',onclick:()=>{close();setTrip(trip);$('#start').focus()}});
      b.append(node('img',{src:'/roadmuse/engine/assets/drives/'+m.id+'.webp',alt:'',width:480,height:270,loading:'lazy',onerror(){this.remove()}}),node('span',{className:'drive-text'},node('strong',{},trip[0]),node('small',{},m.where),node('span',{},m.note),node('em',{},m.photos>97?'Real photos all the way':m.photos?'Real photos on about '+m.photos+'% of the road':'3D simulation only, no street photos')));return b
    }));all.setAttribute('aria-pressed',String(!only));real.setAttribute('aria-pressed',String(only))
  };
  const grid=node('div',{className:'drives'}),real=node('button',{type:'button',onclick:()=>show(true)},'With real photos'),all=node('button',{type:'button',onclick:()=>show(false)},'All drives');
  el.append(node('p',{},'Real roads worth knowing before you go. Choose one, then your vehicle.'),node('div',{className:'which',role:'group'},all,real),grid,item('Monaco circuit','A bundled track, works without a connection to the route service',demo,'Play'));show(false);
  /* the licences of the small pictures ask for the name of who took them */
  const deed=l=>{const m=l.match(/^CC (BY(?:-SA)?) ([0-9][.][0-9])(?: ([a-z]{2}))?$/i),u=m?'https://creativecommons.org/licenses/'+m[1].toLowerCase()+'/'+m[2]+'/'+(m[3]?m[3].toLowerCase()+'/':''):/^CC0/.test(l)?'https://creativecommons.org/publicdomain/zero/1.0/':/Licence Ouverte/.test(l)?'https://www.etalab.gouv.fr/licence-ouverte-open-licence/':'';return u?node('a',{href:u,target:'_blank',rel:'noopener'},l):l};
  const who=node('details',{className:'by'},node('summary',{},'Who took these pictures'));who.ontoggle=async()=>{if(!who.open||who.childElementCount>1)return;const l=await fetch('/roadmuse/engine/assets/drives/credits.json').then(r=>r.json()).catch(()=>[]),name=new Map(trips.map(t=>[t[3].id,t[0]])),p=node('p');for(const c of l)if(name.has(c.id)){if(p.childNodes.length)p.append(' · ');p.append(name.get(c.id)+': ',node('a',{href:c.page,target:'_blank',rel:'noopener'},c.author),', ',deed(c.licence),' ('+c.source+', cropped)')}who.append(p)};el.append(who)
};
function openSaved(){
  cancel();const el=dialog('Saved routes'),list=saved();
  el.append(node('p',{},list.length?'Stored on this device. Open a saved track to replay it.':'Tap the bookmark during a drive to keep the route on this device.'));
  if(!list.length)el.append(button('Explore drives',()=>$('#explore').click(),'primary','Compass'));
  for(const t of list){
    const row=node('div',{className:'row'});
    const remove=button('',()=>{
      const next=list.filter(j=>j.id!==t.id);
      if(saveList(next)){openSaved();const undo=button('Undo removal',()=>{if(saveList(list))openSaved()},'chip','RotateCcw');$('#body').prepend(undo)}
    },'round','Trash2');remove.setAttribute('aria-label','Remove '+t.title);
    row.append(item(t.title,profiles[t.mode]?.name+' · '+km(t.length),()=>{
      try{const track=new Path(t.points);track.turns=t.turns||[];launch({...t,track})}catch{row.textContent='This saved track is invalid.'}
    },'Play'),remove);el.append(row)
  }
}
$('#saved').onclick=openSaved;
$('#import').onclick=()=>$('#file').click();
$('#file').onchange=async e=>{
  cancel();const f=e.target.files[0];if(!f)return;e.target.value='';
  try{
    if(f.size>8000000)throw Error('Choose a GPX or GeoJSON under 8 MB.');
    const data=await f.text();let pts;
    if(/\.gpx$/i.test(f.name)){
      if(/<!DOCTYPE|<!ENTITY/i.test(data))throw Error('GPX files with custom entities are unsupported.');
      const doc=new DOMParser().parseFromString(data,'application/xml');
      if(doc.querySelector('parsererror')||doc.querySelectorAll('trkseg').length>1||doc.querySelectorAll('rte').length>1)throw Error('Choose one continuous GPX track or route.');
      const track=doc.querySelectorAll('trkpt');
      pts=[...(track.length?track:doc.querySelectorAll('rtept'))].map(a=>[Number.parseFloat(a.getAttribute('lon')),Number.parseFloat(a.getAttribute('lat'))])
    }else{
      const dataObj=JSON.parse(data),obj=dataObj.type==='FeatureCollection'&&dataObj.features.length===1?dataObj.features[0]:dataObj;
      const shape=obj.geometry||obj;if(shape.type!=='LineString')throw Error('Select one GeoJSON LineString.');pts=shape.coordinates
    }
    const data3={title:f.name.replace(/\.[^.]+$/,''),dest:'End of track',track:new Path(pts),source:'Imported track',imported:true};
    const ask=dialog('Your track is ready');ask.append(node('p',{},'The real landscape has to be fetched for the area of your track, so the map and photo services will see which area that is. The simple view keeps everything on this device.'),button('Show the real landscape',()=>launch(data3).catch(e=>status(e.message)),'primary','Mountain'),button('Simple view',()=>launch({...data3,local:true}).catch(e=>status(e.message)),'btn wide-btn'))
  }catch(e){status('Import failed. '+(e instanceof SyntaxError?'Select a valid GPX or GeoJSON file.':e.message))}
}

/* Lets the page around the planner choose a drive, start it, or open the sample. */
window.roadmuse={
  pick(id,go){const t=trips.find(t=>t[3].id===id);if(!t)return false;setTrip(t);if(go)$('#plan').requestSubmit();else $('#start').focus({preventScroll:true});return true},
  demo,
  plan(){$('#from').focus()}
};
dispatchEvent(new Event('roadmuse:ready'));
