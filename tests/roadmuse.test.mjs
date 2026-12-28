import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Path,dist,parseLL,decode6,profiles,tripData,route,streetURL,photos} from '../public/engine/geo.mjs';
import {decodeTile,mercator} from '../public/engine/scenery.mjs';
const track=new Path(JSON.parse(readFileSync(new URL('../public/engine/assets/monaco.geojson',import.meta.url))).features[0].geometry.coordinates);
const near=(x,y,n=1e-6)=>assert.ok(Math.abs(x-y)<n,x+' differs from '+y);
function fixture(points){
  let x=0,y=0,s='';
  const enc=k=>{let v=k>=0?2*k:-2*k-1;while(v>=32){s+=String.fromCharCode(95+v%32);v=Math.floor(v/32)}s+=String.fromCharCode(v+63)};
  for(let [a,b] of points){a=Math.round(a*1e6);b=Math.round(b*1e6);enc(b-y);enc(a-x);x=a;y=b}
  return {trip:{legs:[{shape:s,maneuvers:[{begin_shape_index:1,instruction:'Turn right.'}]}],summary:{time:20}}}
}
test('Public coordinates are latitude first, internal order longitude first',()=>{
  assert.deepEqual(parseLL(' 37.98, 23.72 '),[23.72,37.98]);assert.deepEqual(parseLL('-33.8; 151.2'),[151.2,-33.8]);
  for(const s of ['100,0','0,200','40.2','1e4,0','north',''])assert.equal(parseLL(s),null)
});
test('Decodes Valhalla polyline6 and locates maneuver indices in metres',()=>{
  const points=[[14.60282,40.63323],[14.60213,40.6321],[14.601998,40.632004]];
  const data=fixture(points);assert.deepEqual(decode6(data.trip.legs[0].shape),points);
  const trip=tripData(data,points[0],points[2]);near(trip.track.turns[0].at,dist(...points));assert.equal(trip.seconds,20);
  assert.throws(()=>decode6('~~'));assert.throws(()=>tripData(data,[0,0],points[2]),/1.2 km/);
  assert.throws(()=>tripData({},points[0],points[1]),/continuous/)
});
test('Repeated points, dateline crossings and endpoints stay on the path',()=>{
  const line=new Path([[179.998,0],[179.998,0],[-179.998,0]]);
  near(Math.abs(line.at(line.length/2)[0]),180);near(line.bearing(3),90);
  assert.deepEqual(line.at(-42),line.coords[0]);assert.deepEqual(line.at(1000),line.coords.at(-1));near(line.nearest([180,0]),line.length/2)
});
test('Rejects disconnected, invalid or zero length data',()=>{
  for(const pts of [[],[[1,2],[1,2]],[[91,0],[-10,9]],[[4,91],[4,91.1]],[[2,2],[2,NaN]]])assert.throws(()=>new Path(pts))
});
test('Monaco source geometry and projection agree across 160 measured positions',()=>{
  assert.equal(track.coords.length,160);near(track.length,3324.2754,.02);
  for(let i=0;i<160;i++)assert.ok(dist(track.at(track.m[i]),track.coords[i])<.001);
  near(track.nearest(track.at(1000)),1000,.01)
});
for(const key of Object.keys(profiles))test('Full simulation reaches the destination with '+key,()=>{
  let t=0,m=0,lo=Infinity,hi=0;
  while(m<track.length&&t<3000){
    const speed=track.speed(m,key);assert.ok(speed>0&&speed<=profiles[key].speed/3.6);
    lo=Math.min(lo,speed);hi=Math.max(hi,speed);m+=speed/30;t+=1/30
  }
  assert.ok(lo<hi);assert.ok(t<3000);assert.deepEqual(track.at(m),track.coords.at(-1))
});
test('All profiles reach the router without substitution',async t=>{
  const a=[23.71113,37.94],b=[23.71214,37.94];
  t.mock.method(globalThis,'fetch',async(url,params)=>{
    const data=JSON.parse(new URL(url).searchParams.get('json'));
    assert.equal(params.credentials,'omit');assert.equal(data.costing,expected);
    assert.deepEqual(data.locations,[{lon:a[0],lat:a[1]},{lon:b[0],lat:b[1]}]);
    return Response.json(fixture([a,b]))
  });
  let expected;globalThis.location={hostname:'test.local'};
  try{
    for(expected of ['auto','motor_scooter','bicycle'])assert.ok((await route(a,b,expected)).track.length>0);
    await assert.rejects(route(a,b,'invalid'));await assert.rejects(route(a,a,'auto'))
  }finally{delete globalThis.location}
});
test('A listed drive keeps to its road with every vehicle, also the other way round',async t=>{
  const a=[3.208,44.192],b=[3.411,44.366],asked=[];
  t.mock.method(globalThis,'fetch',async url=>{asked.push(JSON.parse(new URL(url).searchParams.get('json')).costing);const way=[a,[3.3,44.27],b];return Response.json(fixture(asked.length%2?way:way.reverse()))});
  globalThis.location={hostname:'test.local'};
  try{const x=await route(a,b,'bicycle'),y=await route(b,a,'motor_scooter');assert.deepEqual(asked,['auto','auto']);assert.equal(x.road,'auto');assert.ok(x.about&&y.about);near(x.seconds,x.track.length/17*3.6);near(y.seconds,24)}
  finally{delete globalThis.location}
});
test('Street View position and orientation change with playback',()=>{
  const a=new URL(streetURL(track,0)),b=new URL(streetURL(track,200));
  assert.equal(a.searchParams.get('viewpoint'),'43.739404,7.427191');
  assert.equal(a.searchParams.get('map_action'),'pano');assert.notEqual(a.href,b.href)
});
test('Never presents distant street imagery as local coverage',async t=>{
  const p=track.at(5);const f=coordinates=>({id:'50000000-0000-0000-0000-000000000001',geometry:{coordinates},properties:{}});
  let features=[f([p[0],p[1]+.01])];t.mock.method(globalThis,'fetch',async()=>Response.json({features}));
  assert.equal(await photos(track,5),undefined);features.push(f(p));near((await photos(track,5)).distance,0)
});
test('Vector decoder skips unrecognized data and rejects truncated lengths',()=>{
  assert.deepEqual(mercator([0,0]),[8192,8192]);assert.throws(()=>decodeTile(new Uint8Array([26,200,1]),1,1));
  assert.deepEqual(decodeTile(new Uint8Array([26,5,10,3,111,110,101]),1,1),[]);
  const name=[...Buffer.from('building')],geom=[9,2,2,18,8,0,0,8,15],feature=[24,3,34,geom.length,...geom],layer=[10,name.length,...name,18,feature.length,...feature];
  const polygons=decodeTile(new Uint8Array([26,layer.length,...layer]),1,2);assert.equal(polygons.length,1);assert.equal(polygons[0].points.length,3);
  assert.equal(polygons[0].name,'building')
});
test('Every app icon and relative JS entry is shipped locally',()=>{
  const data=f=>readFileSync(new URL('../public/engine/'+f,import.meta.url),'utf8'),svg=data('assets/icons.svg');
  for(const block of readFileSync(new URL('../src/components/roadmuse/EngineShell.tsx',import.meta.url),'utf8').matchAll(/icon="([^"]+)"/g))assert.ok(svg.includes('id="'+block[1]+'"'));
  for(const f of ['geo','ride','app','world','views','photos','scenery','ui','cockpit'])assert.ok(data(f+'.mjs').length>250)
});

