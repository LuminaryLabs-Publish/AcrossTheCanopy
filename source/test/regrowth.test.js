import {test} from 'node:test';
import assert from 'node:assert/strict';
import {growthPhase,forestYield} from '../src/world/regrowth.js';
import {strata} from '../src/world/survey.js';
import {scarGrove} from '../src/world/succession.js';
import {fresh,createExpedition} from '../src/world/expedition.js';
import {advanceIndustry,validSociety} from '../src/world/society.js';

test('nine groves cycle through distinct forms without obstructing bells or lift',()=>{
 for(const b of strata){
  const cycle=Array.from({length:8},(_,i)=>growthPhase(i+1,b.id));
  assert.equal(new Set(cycle).size,4);
  assert.equal(growthPhase(9,b.id),cycle[0]);
  const variants=new Set();
  for(let i=0;i<4;i++){
   const mesh=scarGrove(b,i);
   assert.ok(mesh.length>0&&mesh.length%30===0&&mesh.every(Number.isFinite));
   for(let n=0;n<mesh.length;n+=10)assert.ok(mesh[n]>-32);
   variants.add(mesh.length);
  }
  assert.equal(variants.size,4);
 }
});
test('reopening graft and spore trails changes supply on the right shifts and persists',()=>{
 for(const [id,i] of [[5,0],[6,1]]){
  const s=fresh(); s.records=[id];
  let total=0;
  for(let day=1;day<=8;day++){
   s.day=day;s.relays=[];assert.equal(forestYield(s,i),0);
   s.relays=[id];const harvested=forestYield(s,i);
   const mill=s.society.mills[i]; mill.bins=0;mill.feed=0;
   s.society.mills[(i+4)%5].bins=0;
   advanceIndustry(s);assert.equal(mill.bins,harvested);total+=harvested;
   assert.ok(validSociety(s.society,s.day));
  }
  assert.equal(total,i===0?1:2);
  const g=createExpedition(s); const restored=createExpedition(g.save()).read();
  assert.deepEqual(restored.relays,[id]);assert.equal(restored.day,8);
 }
});
