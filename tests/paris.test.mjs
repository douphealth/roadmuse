import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {LANDMARKS,ARCH,OBELISK,model,cityAt} from '../public/engine/world/landmarks.mjs';
import {makeCurve,Frame} from '../public/engine/world/util.mjs';
import {unpack} from '../public/engine/world/plant.mjs';
import {trips} from '../public/engine/geo.mjs';

const reach=g=>{let u=0,h=0;for(let i=0;i<g.P.length;i+=3){u=Math.max(u,Math.hypot(g.P[i],g.P[i+2]));h=Math.max(h,g.P[i+1])}return [u,h]};
test('The Arc de Triomphe is drawn at its real size, with its vaults open',()=>{
  const l=LANDMARKS.find(l=>l.id==='arc-de-triomphe'),g=model(l),[r,h]=reach(g);
  assert.ok(Math.abs(h-49.54)<.01,'50 m high');
  assert.ok(r<Math.hypot(ARCH.wide/2+1,ARCH.deep/2+1)+.01&&r>24,'45 m by 22 m');
  /* nothing may stand in the great vault: along the avenue, below the springing, between the piers */
  const b=l.bearing*Math.PI/180,ux=Math.cos(b),uz=Math.sin(b);
  for(let i=0;i<g.P.length;i+=3){const across=g.P[i]*ux+g.P[i+2]*uz;assert.ok(!(Math.abs(across)<ARCH.vault[0]/2-.05&&g.P[i+1]<ARCH.vault[1]-ARCH.vault[0]/2-.05),'a corner stands in the vault')}
  for(let i=0;i<g.N.length;i+=3)assert.ok(Math.abs(Math.hypot(g.N[i],g.N[i+1],g.N[i+2])-1)<1e-3);
  assert.ok(Math.abs(l.lon-2.295)<.001&&Math.abs(l.lat-48.8738)<.001)
});
test('The obelisk of the Place de la Concorde is 33 m high and slender',()=>{
  const g=model(LANDMARKS.find(l=>l.id==='luxor-obelisk')),[r,h]=reach(g);
  assert.ok(Math.abs(h-OBELISK.high)<.01);assert.ok(r<4.2)
});
test('Only Paris gets the look of Paris',()=>{
  assert.equal(cityAt(2.3211,48.8656),'paris');assert.equal(cityAt(6.416,43.792),'');assert.equal(cityAt(-122.47,37.8),'')
});
test('A two-way avenue is as wide as the lanes of both directions; a mountain road stays as it was',()=>{
  const frame=new Frame(2.3,48.87),coords=[[2.3,48.87],[2.29,48.87]],ms=[0,734],edge=o=>({from:0,to:734,cls:'primary',lanes:4,...o});
  const wide=makeCurve(coords,ms,734,frame,{edges:[edge({both:true})]},'auto'),half=makeCurve(coords,ms,734,frame,{edges:[edge({oneway:true})]},'auto'),pass=makeCurve(coords,ms,734,frame,{edges:[edge({cls:'secondary',lanes:1,both:true})]},'auto');
  const mid=a=>a[Math.floor(a.length/2)];
  assert.ok(Math.abs(mid(wide.width)-26.8)<.01,'eight lanes of 3.2 m and their edges');assert.equal(mid(wide.flags)&48,16);
  assert.ok(Math.abs(mid(half.width)-14)<.01);assert.equal(mid(half.flags)&48,48);
  assert.ok(Math.abs(mid(pass.width)-6.4)<.01);assert.equal(mid(pass.flags)&48,0)
});
test('The mapped trees of the Champs-Élysées come with the app and lie along the avenue',()=>{
  const t=unpack(JSON.parse(readFileSync(new URL('../public/engine/world/places/paris-trees.json',import.meta.url),'utf8')));
  assert.ok(t.trees.length>1500);for(const [lon,lat] of t.trees)assert.ok(lon>2.29&&lon<2.325&&lat>48.863&&lat<48.877)
});
test('The first page and the planner say the same about street photographs',()=>{
  const page=readFileSync(new URL('../src/data/drives.ts',import.meta.url),'utf8');
  for(const t of trips){const block=page.split('id: "'+t[3].id+'"')[1].split('\n  },')[0],m=block.match(/photos: (\d+)/);assert.equal(m?Number(m[1]):undefined,t[3].photos,t[3].id)}
});
