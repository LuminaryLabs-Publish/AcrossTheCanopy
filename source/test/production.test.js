import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {worldFactory} from '../production/world.mjs';
import {loadDocuments,digest} from '../production/runtime.mjs';
import {NEXUS_COMMIT} from '../src/game/content.js';

test('the running Engine identity matches the package and lock',()=>{
  const read=p=>JSON.parse(readFileSync(new URL('../'+p,import.meta.url)));
  assert.equal(read('package.json').dependencies.nexusengine.split('#')[1],NEXUS_COMMIT);
  assert.equal(read('package-lock.json').packages['node_modules/nexusengine'].resolved.split('#')[1],NEXUS_COMMIT);
});
test('preflight fails closed on missing or unregistered operations and invalid parameters',()=>{
  const docs=loadDocuments();
  assert.equal(docs.size,44);
  const runner=worldFactory();
  assert.throws(()=>runner.preflight({address:[1,2]}));
  assert.throws(()=>runner.preflight({size:16384}));
  docs.get('Leaf').steps[0].use='missing';
  assert.throws(()=>worldFactory(docs).preflight({}),/missing/);
  const changed=loadDocuments();
  changed.get('AcrossTheCanopy').steps.find(s=>s.id==='Root').bind.Branch='Bark.asset';
  assert.throws(()=>worldFactory(changed).preflight({}),/Unresolved input/);
  const narrowed=loadDocuments();
  delete narrowed.get('Fungi').inputs.Variation;
  assert.throws(()=>worldFactory(narrowed).preflight({}),/port count/);
  docs.delete('Leaf');
  assert.throws(()=>worldFactory(docs),/Missing factory/);
});
test('all production layers replay from their seed and bind the bytes they publish',async()=>{
  const {world,blobs,receipt}=await worldFactory().build({size:64});
  assert.equal(world.engine,NEXUS_COMMIT);
  assert.equal(world.region.id,'0:0:0');
  assert.equal(world.region.campaign.home,world.region.id);
  assert.equal(world.region.community.town,'Braidwood');
  assert.equal(world.region.campaign.definition.targetMinutes,720);
  assert.ok(world.region.life.supply>0);
  assert.ok(Number.isFinite(world.region.sky.wind.rim.y));
  assert.equal(world.stream.levels.length,3);
  assert.equal(world.stream.sections,world.assets.TreeBlueprint.sections.length);
  assert.equal(world.assets.TreeSection.meshes.length,3);
  assert.ok(world.assets.Entity.nodes.length>0);
  assert.equal(world.assets.GameState.field.escape,'warning');
  assert.ok(world.stream.levels.every(level=>level.triangles>0));
  assert.match(receipt.output,/^sha256:[0-9a-f]{64}$/);
  assert.equal(world.validation.verified,blobs.size);
  for(const id of world.validation.hashes)assert.equal(digest(blobs.get(id)),id);
});
