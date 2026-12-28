import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {trips} from '../public/engine/geo.mjs';
const page=readFileSync(new URL('../src/data/drives.ts',import.meta.url),'utf8');
test('The drives on the first page are the drives the planner can start',()=>{
  const shown=[...page.matchAll(/^\s+id: "([a-z-]+)"/gm)].map(m=>m[1]);
  assert.deepEqual(shown,trips.map(t=>t[3].id));
  for(const id of shown)assert.ok(readFileSync(new URL('../public/engine/assets/drives/'+id+'.webp',import.meta.url)).length>1000,id)
});
