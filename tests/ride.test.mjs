/* The ride page: road facts, the list of drives, and that every file and icon it names is shipped. No network. */
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync,existsSync} from 'node:fs';
import {Path,decode6,trips,dist,isLL} from '../public/engine/geo.mjs';
import {encode6,roadFacts} from '../public/engine/edges.mjs';
const root=new URL('../public/engine/',import.meta.url),text=f=>readFileSync(new URL(f,root),'utf8');
const line=new Path([[8.5013,46.598],[8.49,46.597],[8.48,46.595],[8.47,46.59]]);

test('A route survives being packed for the road service',()=>{
  const back=decode6(encode6(line.coords));
  assert.equal(back.length,line.coords.length);back.forEach((p,i)=>assert.ok(dist(p,line.coords[i])<.2));
  assert.deepEqual(decode6(encode6([[-179.999999,-89.999999],[179.999999,89.999999]])),[[-179.999999,-89.999999],[179.999999,89.999999]])
});
test('Road facts are placed in metres along the route, and a busy service gives nothing instead of an error',async t=>{
  let busy=true;t.mock.method(globalThis,'fetch',async(url,o)=>{
    assert.equal(o.credentials,'omit');if(busy)return new Response('',{status:429});
    const b=JSON.parse(o.body);
    if(String(url).endsWith('height'))return Response.json({height:decode6(b.encoded_polyline).map((_,i)=>1500+i)});
    return Response.json({edges:[{names:['Furkastrasse'],begin_shape_index:0,end_shape_index:2,speed_limit:80,tunnel:true,drive_on_right:true},{begin_shape_index:2,end_shape_index:3,surface:'gravel',unpaved:true,drive_on_right:false}]})
  });
  assert.equal(await roadFacts(new Path(line.coords)),null);busy=false;
  const track=new Path(line.coords),f=await roadFacts(track);
  assert.equal(f.edges.length,2);assert.equal(f.edges[0].name,'Furkastrasse');assert.equal(f.edges[0].from,0);assert.equal(f.edges[0].to,track.m[2]);assert.equal(f.edges[1].to,track.length);
  assert.ok(f.edges[0].tunnel&&!f.edges[0].left&&f.edges[1].left&&f.edges[1].unpaved);
  assert.ok(Math.abs(f.heights.length-(Math.floor(track.length/f.step)+1))<=1);assert.equal(f.heights[0],1500)
});
test('Every drive on offer has two real, different points, a country and a sentence',()=>{
  assert.ok(trips.length>=12);const ids=new Set();
  for(const [name,a,b,m] of trips){assert.ok(name&&isLL(a.p)&&isLL(b.p)&&dist(a.p,b.p)>300,name);assert.ok(m.where&&m.note.length>15&&m.note.length<70,name);assert.match(m.id,/^[a-z]+(-[a-z]+)?$/);ids.add(m.id)}
  assert.equal(ids.size,trips.length)
});
test('Every icon named in the page and the code exists',()=>{
  const svg=text('assets/icons.svg'),names=new Set([...readFileSync(new URL('../src/components/roadmuse/EngineShell.tsx',import.meta.url),'utf8').matchAll(/icon="([^"]+)"/g)].map(m=>m[1]));
  for(const f of readdirSync(root).filter(f=>f.endsWith('.mjs')))for(const m of text(f).matchAll(/icon\('([A-Za-z0-9]+)'\)/g))names.add(m[1]);
  for(const m of text('ride.mjs').match(/const ARROW=\{[^}]+\}/)[0].matchAll(/'([A-Za-z0-9]+)'/g))names.add(m[1]);
  for(const n of names)assert.ok(svg.includes('id="'+n+'"'),n)
});
test('Every element the ride looks for is in the page, and every module it imports is shipped',()=>{
  const page=readFileSync(new URL('../src/components/roadmuse/EngineShell.tsx',import.meta.url),'utf8'),code=text('ride.mjs');
  for(const m of code.matchAll(/(?:\$|tap|on)\('#([A-Za-z]+)'/g))assert.ok(page.includes('id="'+m[1]+'"'),'#'+m[1]);
  for(const f of readdirSync(root).filter(f=>f.endsWith('.mjs')))for(const m of text(f).matchAll(/(?:from|import)\s*\(?'(\.\/[^']+)'/g))assert.ok(existsSync(new URL(m[1],root)),f+' needs '+m[1])
});
test('No key, no paid map and no library from a stranger’s server',()=>{
  const all=readdirSync(root,{recursive:true}).filter(f=>/\.(mjs|html|css)$/.test(f)).map(f=>[f,text(String(f).replaceAll('\\','/'))]);
  for(const [f,t] of all){assert.ok(!/(maps|tile|mt\d)\.googleapis|arcgisonline|virtualearth|api\.mapbox|unpkg\.com|jsdelivr|cdnjs/.test(t),f);assert.ok(!/[?&](key|access_token)=[A-Za-z0-9_-]{16,}/.test(t),f)}
});
