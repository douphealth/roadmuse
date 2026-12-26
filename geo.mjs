// Public preview endpoints. Use dedicated instances at scale. All points here are [longitude, latitude].
export const services={
  search:'https://photon.komoot.io/api/',
  router:'https://valhalla1.openstreetmap.de/route',
  tiles:'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
  photo:'https://api.panoramax.xyz/api/search',
  tilejson:'https://tiles.openfreemap.org/planet'
};
export const rad=Math.PI/180, meter=6371008.8*rad;
export const clamp=(val,min,max)=>Math.min(max,Math.max(min,val));
export const delta=x=>((x+540)%360)-180;
export function isLL(p){return Array.isArray(p)&&Number.isFinite(p[0])&&Number.isFinite(p[1])&&Math.abs(p[0])<=180&&Math.abs(p[1])<=90}
export function parseLL(value){
  const pair=value.trim().match(/^([+-]?\d{1,2}(?:\.\d+)?)\s*[,;]\s*([+-]?\d{1,3}(?:\.\d+)?)$/);
  const p=pair&&[Number(pair[2]),Number(pair[1])];return isLL(p)?p:null
}
export const label=p=>p[1].toFixed(5)+', '+p[0].toFixed(5);
export const dist=(a,b)=>Math.hypot((b[1]-a[1])*meter,delta(b[0]-a[0])*meter*Math.cos((a[1]+b[1])*.5*rad));
export function heading(a,b){return (Math.atan2(delta(b[0]-a[0])*Math.cos((a[1]+b[1])*.5*rad),b[1]-a[1])/rad+360)%360}
export const profiles={
  auto:{name:'Car',icon:'CarFront',height:1.32,speed:57},
  motor_scooter:{name:'Scooter',icon:'Motorbike',height:1.62,speed:39},
  bicycle:{name:'Bicycle',icon:'Bike',height:1.73,speed:21}
};
export const place=(name,p)=>({name,p});
export const trips=[
  ['Amalfi Coast',place('Amalfi, Italy',[14.60282,40.63323]),place('Positano, Italy',[14.48512,40.63097])],
  ['Athens Riviera',place('Glyfada, Greece',[23.7528,37.8608]),place('Vouliagmeni, Greece',[23.776,37.8118])],
  ['San Francisco',place('Ferry Building, San Francisco',[-122.3941,37.7952]),place('Fort Point, San Francisco',[-122.4765,37.8094])],
  ['Central Paris',place('Place de la Concorde, Paris',[2.3211,48.8656]),place('Arc de Triomphe, Paris',[2.295,48.8737])],
  ['Tokyo Bay',place('Tokyo Station, Japan',[139.765,35.6813]),place('Tokyo Tower, Japan',[139.7454,35.6588])]
];
export function decode6(encoded){
  if(typeof encoded!=='string'||encoded.length>4000000)throw Error('Missing or oversized route geometry.');
  let at=0,x=0,y=0;
  function read(){
    let num=0,shift=0,part;
    do{
      part=encoded.charCodeAt(at++)-63;
      if(!(part>=0&&part<=63)||shift>30)throw Error('Invalid route geometry.');
      num+=(part&31)*2**shift;shift+=5;
    }while(part>=32);
    return num%2?-(num+1)/2:num/2
  }
  const lines=[];
  while(at<encoded.length){y+=read();x+=read();lines.push([x/1e6,y/1e6])}
  return lines;
}
export class Path{
  constructor(points,turns=[]){
    if(!Array.isArray(points)||points.length<2||points.length>250000||!points.every(isLL))throw Error('Invalid route coordinates.');
    this.coords=points.map(p=>[p[0],p[1]]);
    this.m=new Float64Array(points.length);
    for(let i=1;i<points.length;i++){
      const len=dist(points[i-1],points[i]);
      if(len>15000)throw Error('Route has a gap of over 15 km. Choose a continuous road or track.');
      this.m[i]=this.m[i-1]+len
    }
    this.length=this.m.at(-1);
    if(this.length<5)throw Error('Choose two different places at least a few metres apart.');
    this.turns=turns.filter(t=>this.m[t.begin_shape_index]!=null).map(t=>({
      at:this.m[t.begin_shape_index],name:t.street_names?.[0]||'',instruction:String(t.instruction||''),ferry:Boolean(t.ferry),rough:Boolean(t.rough)
    }));
  }
  index(m){
    let a=0,b=this.m.length-1;
    while(b-a>1){let i=(a+b)>>1;if(this.m[i]<=m)a=i;else b=i}
    return a
  }
  at(m){
    if(m<=0)return this.coords[0];if(m>=this.length)return this.coords.at(-1);
    const i=this.index(m),a=this.coords[i],b=this.coords[i+1],f=(m-this.m[i])/(this.m[i+1]-this.m[i]||1);
    return [delta(a[0]+delta(b[0]-a[0])*f),a[1]+(b[1]-a[1])*f]
  }
  bearing(m,span=4){return heading(this.at(m-span),this.at(m+span))}
  speed(m,mode){
    const base=profiles[mode].speed/3.6;
    const corner=Math.max(...[0,6,14].map(s=>Math.abs(delta(this.bearing(m+s+7)-this.bearing(m+s-4)))));
    const limited=base/(1+Math.min(3,corner/35));
    return Math.max(1.7,Math.min(limited,Math.sqrt(Math.max(0,4*(this.length-m)))))
  }
  nearest(p){
    let best=Infinity,at=0;
    for(let i=1;i<this.coords.length;i++){
      const a=this.coords[i-1],b=this.coords[i],k=Math.cos(p[1]*rad);
      const x=delta(a[0]-p[0])*k,y=a[1]-p[1],dx=delta(b[0]-a[0])*k,dy=b[1]-a[1];
      const t=clamp(-(x*dx+y*dy)/(dx*dx+dy*dy||1),0,1),d=(x+t*dx)**2+(y+t*dy)**2;
      if(d<best){best=d;at=this.m[i-1]+t*(this.m[i]-this.m[i-1])}
    }
    return at
  }
}
export async function getJSON(url,{ms=10000,signal,headers}={}){
  const ctrl=new AbortController(),cancel=()=>ctrl.abort();
  if(signal?.aborted)cancel();
  signal?.addEventListener('abort',cancel,{once:true});
  const timer=setTimeout(cancel,ms);
  try{
    const r=await fetch(url,{headers,signal:ctrl.signal,credentials:'omit'});
    if(!r.ok){const e=new Error('The service returned '+r.status);e.code=r.status;throw e}
    return await r.json()
  } finally{clearTimeout(timer);signal?.removeEventListener('abort',cancel)}
}
export async function geocode(query,signal){
  const url=new URL(services.search);url.search=new URLSearchParams({q:query,limit:6,lang:'en'});
  const data=await getJSON(url,{signal,ms:6500});
  return (data.features||[]).filter(f=>isLL(f.geometry?.coordinates)).map(f=>{
    const a=f.properties;
    const names=[a.name,[a.housenumber,a.street].filter(Boolean).join(' '),a.city||a.county,a.state,a.country];
    return place([...new Set(names.filter(Boolean))].join(', ')||label(f.geometry.coordinates),f.geometry.coordinates)
  })
}
export function tripData(data,start,end){
  const leg=data?.trip?.legs?.[0];
  if(!leg||data.trip.legs.length!==1)throw Error('No continuous route was found. Try points closer to a connected road.');
  const track=new Path(decode6(leg.shape),leg.maneuvers);
  const offset=Math.max(dist(start,track.coords[0]),dist(end,track.coords.at(-1)));
  if(offset>1200)throw Error('A road is more than 1.2 km from a selected point. Move the pin closer to the road.');
  return {track,offset,seconds:data.trip.summary?.time||0,source:'Valhalla · OpenStreetMap'}
}
export async function route(start,end,mode,signal){
  if(!Object.hasOwn(profiles,mode)||!isLL(start)||!isLL(end))throw Error('Check both locations and vehicle.');
  if(dist(start,end)<5)throw Error('Choose a different destination.');
  const opts={locations:[start,end].map(([lon,lat])=>({lon,lat})),costing:mode,units:'kilometers',language:'en-US',shape_format:'polyline6'};
  const url=services.router+'?json='+encodeURIComponent(JSON.stringify(opts));
  const data=await getJSON(url,{signal,ms:14000,headers:{'X-Client-Id':location.hostname||'roadmuse'}}).catch(e=>{
    if(signal?.aborted)throw e;
    if(e.code===429)throw Error('Routing is busy. Please wait a moment or try the Monaco circuit.');
    if([400,404,442].includes(e.code))throw Error('No route found for this vehicle. Try nearer points on the same road network.');
    throw Error('Could not reach the route service. Retry or try the Monaco circuit below.')
  });
  return tripData(data,start,end)
}
export function streetURL(track,m){
  const [x,y]=track.at(m);
  return 'https://www.google.com/maps/@?'+new URLSearchParams({api:1,map_action:'pano',viewpoint:y.toFixed(6)+','+x.toFixed(6),heading:String(Math.round(track.bearing(m))%360),pitch:'0'})
}
export async function photos(track,m,signal){
  const point=track.at(m),url=new URL(services.photo);
  const d=36/meter,k=d/Math.max(.05,Math.cos(point[1]*rad));
  url.search=new URLSearchParams({bbox:[point[0]-k,point[1]-d,point[0]+k,point[1]+d].join(','),limit:70});
  const data=await getJSON(url,{signal,ms:6200});
  const options=data.features.filter(f=>isLL(f.geometry?.coordinates)&&/^[a-f0-9-]{36}$/i.test(f.id)).map(f=>({
    feature:f,distance:dist(point,f.geometry.coordinates),date:String(f.properties?.datetime||'').slice(0,10),
    url:'https://api.panoramax.xyz/?focus=pic&pic='+f.id+'&xyz='+Math.round(track.bearing(m))%360+'/0/15'
  }));
  const score=o=>o.distance+(o.feature.properties?.['pers:interior_orientation']?.field_of_view===360?0:6);
  return options.filter(o=>o.distance<=35).sort((a,b)=>score(a)-score(b))[0];
}
