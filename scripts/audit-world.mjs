// Read the files as a consumer. No provider code, generator caches or replay
// results from the process that created them are trusted as proof of content.
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {resolve} from 'node:path';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {buildId} from '../source/build-id.mjs';

const root=resolve(process.argv[2]??'evidence/final');
const docs=fileURLToPath(new URL('../source/production',import.meta.url));
const read=path=>JSON.parse(readFileSync(path,'utf8'));
const json=path=>read(resolve(root,path));
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const validateHash=hash=>assert.match(hash,/^[a-f0-9]{64}$/);
const bins=folder=>readdirSync(resolve(root,folder)).filter(s=>s.endsWith('.bin')).sort();
const definition=name=>read(resolve(docs,name+'.nexus'));
const graph=definition('AcrossTheCanopy'), receipt=json('world/receipt.json');
const data=json('world/world.json');
const expected=graph.steps.map(s=>s.id);
assert.equal(receipt.id,graph.id);
assert.deepEqual(receipt.definition,graph);
assert.equal(receipt.lock,json('world/lock.json'));
assert.equal(readFileSync(resolve(root,'preflight.log'),'utf8').trim(),
  'Resolved production lock '+sha(JSON.stringify(receipt.lock)));
assert.deepEqual(receipt.dependencies.map(d=>d.id).sort(),expected.slice().sort());
for(const dep of receipt.dependencies){
  assert.deepEqual(dep.definition,definition(dep.id));
  assert.equal(dep.children[0].id,'canopy.'+dep.id);
}
assert.deepEqual(Object.keys(data.assets).sort(),expected.filter(x=>x!=='WorldBuild').sort());
assert.deepEqual(data.assets.Region,data.region);
assert.deepEqual(data.assets.Validation,data.validation);
assert.deepEqual(data.assets.Planet.recipe,data.job.recipe);
assert.deepEqual(data.region.campaign.definition,read(resolve(docs,'../data/campaign.json')));
assert.equal(data.region.id,data.job.address.join(':'));
assert.equal(data.assets.TextureGeneration.size,data.job.size);
const references=new Map();
function collect(value){
  if(!value||typeof value!=='object')return;
  if(value.sha256){
    validateHash(value.sha256);
    assert.ok(Number.isSafeInteger(value.bytes)&&value.bytes>0);
    references.set(value.sha256,value);
  }else for(const child of Object.values(value))collect(child);
}
collect(data);
const ids=[...references.keys()].sort();
assert.deepEqual(ids,data.validation.hashes);
assert.deepEqual(bins('world'),ids.map(s=>s+'.bin'));
let total=0;
function check(folder,name,hash,count){
  validateHash(hash);
  const bytes=readFileSync(resolve(root,folder,name));
  assert.equal(sha(bytes),hash,name);
  if(count!==undefined){
    assert.ok(Number.isSafeInteger(count)&&count>0);
    assert.equal(bytes.length,count*120,name);
    const vertices=new Float32Array(bytes.buffer,bytes.byteOffset,bytes.byteLength/4);
    assert.ok(vertices.every(Number.isFinite),name);
  }
  return bytes.length;
}
for(const [hash,record] of references){
  const size=check('world',hash+'.bin',hash,record.triangles);
  assert.equal(size,record.bytes,record.id);
  total+=size;
}
assert.equal(total,data.stream.uniqueBytes);
const lift=json('lift/manifest.json').output;
assert.equal(lift.length,50);
assert.deepEqual(bins('lift'),lift.map(r=>r.profile+'-'+r.seed+'.bin').sort());
for(const row of lift){
  assert.match(row.profile,/^[\w -]+$/);
  assert.ok(Number.isSafeInteger(row.seed));
  check('lift',row.profile+'-'+row.seed+'.bin',row.deterministicHash,row.triangles);
}
const forest=json('forest/factory.json').results;
assert.equal(forest.length,10);
for(const row of forest){validateHash(row.receipt);validateHash(row.deterministicHash);}
const hero=forest.find(r=>r.profile==='hero');
check('forest','hero.bin',hero.deterministicHash,hero.triangles);
const region=json('region.log').results;
assert.equal(region.length,114);
for(const row of region){
  assert.equal(row.levels.length,3);
  assert.ok(row.levels.every(n=>Number.isSafeInteger(n)&&n>0));
  assert.match(row.deterministicHash,/^sha256:[a-f0-9]{64}$/);
}
const fingerprint=buildId();
assert.equal(readFileSync(resolve(root,'build.id'),'utf8').trim(),fingerprint);
console.log(JSON.stringify({build:fingerprint,engine:data.engine,root:graph.id,
  childRecipes:expected.length,lock:receipt.lock,output:receipt.output,textureSize:data.job.size,
  worldResources:references.size,worldBytes:total,liftMeshes:lift.length,forestCases:forest.length,
  forestMeshesReopened:1,regionConfigurations:region.length,levelsPerRegion:3},null,2));
