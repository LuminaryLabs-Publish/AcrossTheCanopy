// Fail closed. Never combine proofs from two candidate source fingerprints.
// A successful audit records software coverage and leaves release review open.
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {buildId} from '../source/build-id.mjs';

const root=resolve(process.argv[2]??'evidence/checked');
const file=key=>readFileSync(resolve(root,key));
const json=key=>JSON.parse(file(key));
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const build=buildId();
function current(key){
  const report=json(key);
  assert.equal(report.build,build,key);
  return report;
}
const verified=current('audit.json');
const verify=fileURLToPath(new URL('./audit-world.mjs',import.meta.url));
assert.deepEqual(verified,JSON.parse(execFileSync(process.execPath,[verify,root])));
const sourceDist=fileURLToPath(new URL('../source/dist/',import.meta.url));
const files=dir=>readdirSync(dir,{recursive:true,withFileTypes:true})
  .filter(x=>x.isFile()).map(x=>resolve(x.parentPath,x.name).slice(resolve(dir).length+1)).sort();
const built=files(sourceDist);
assert.ok(built.includes('index.html')&&built.some(name=>name.endsWith('nexusgl.wasm')));
assert.deepEqual(files(resolve(root,'dist')),built);
const artifacts=built.map(name=>{
  const bytes=readFileSync(resolve(sourceDist,name));
  assert.ok(bytes.equals(file('dist/'+name)),name);
  return [name.replaceAll('\\','/'),hash(bytes)];
});
const log=file('validate.log').toString();
const tests=Object.fromEntries([...log.matchAll(/ℹ (tests|pass|fail|skipped|cancelled|todo) (\d+)/g)]
  .map(([,field,count])=>[field,Number(count)]));
assert.ok(tests.tests>0&&tests.tests===tests.pass&&log.includes('built in'));
for(const key of ['fail','skipped','cancelled','todo'])assert.equal(tests[key],0);
const region=json('region-check/integration.json');
assert.equal(region.curves.checked,4512);
assert.ok(region.curves.minimumResponse>0&&region.meshes>0);
const habitat=current('habitats.json');
assert.equal(habitat.habitats,36);
assert.equal(habitat.seasonalOpenings,36);
assert.equal(habitat.results.length,habitat.habitats+habitat.seasonalOpenings);
assert.equal(habitat.meshes,habitat.results.reduce((n,r)=>n+r.checked,0));
const journeys=current('continuity.json');
assert.equal(journeys.journeys.length,9);
assert.ok(journeys.journeys.every(r=>r.daysAdvanced===360&&r.seasons===4));
const flight=current('flight.json');
assert.ok(flight.descentMetres>=10000&&flight.peakSelected<=42&&flight.impactMps<3);
const wasm=json('wasm-migration-proof.json');
const {rejected,retainedPixels,subsequentFrame}=wasm.budgetRecovery;
assert.ok(wasm.story.completed&&wasm.simulatedSeconds===300&&rejected&&retainedPixels&&subsequentFrame);
assert.equal(wasm.disposed.resourceCount,0);

const timber=[];
for(const layout of [0,1,2])for(const level of [0,1,2]){
  const id='blender/detail-'+level+'/grove-'+layout;
  const r=current(id+'.json');
  assert.equal(r.recipe,verified.root);
  assert.equal(r.config.layout,layout);
  assert.equal(r.config.living,1);
  assert.equal(r.detail,level);
  assert.equal(r.resource.id,'wood-'+level);
  assert.equal(r.sha256,r.resource.sha256);
  assert.deepEqual(r.before,r.after);
  assert.ok(r.passed&&r.wood.volume>0&&r.wood.components.length===r.components);
  for(const issue of ['boundary','winding','duplicates','degenerate','nonmanifold'])assert.equal(r.wood[issue],0);
  const glb=file(id+'.glb');
  assert.equal(glb.subarray(0,4).toString(),'glTF');
  assert.equal(glb.readUInt32LE(4),2);
  assert.equal(glb.readUInt32LE(8),glb.length);
  timber.push({layout,level,blender:r.blender,triangles:r.resource.triangles,
    components:r.components,openEdges:r.wood.boundary,resource:r.sha256,glb:hash(glb)});
}

const browser=current('play/report.json');
assert.ok(browser.complete&&browser.checks.length>=8);
assert.deepEqual(browser.errors,[]);
const captures=['arrival','journal','changed','lift','signal','portrait','canopy','descent']
  .map(name=>({image:name+'.jpg',sha256:hash(file('play/'+name+'.jpg'))}));
assert.notEqual(captures[0].sha256,captures[2].sha256);
const uhd=current('uhd/report.json');
assert.ok(uhd.readback&&uhd.complete&&!uhd.pass);
assert.equal(uhd.engine,verified.engine);
assert.deepEqual(uhd.runs.map(r=>r.name),['settlement','flight','cavern','lift','storyNormal','signal']);
const routes=uhd.runs.map(r=>{
  assert.deepEqual(r.errors,[]);
  assert.equal(r.device.build,build);
  assert.deepEqual(r.device.resolution,[3840,2160]);
  const stem='uhd/'+r.name+'-'+r.index;
  const png=file(stem+'.png'), frames=json(stem+'.json');
  assert.equal(r.frames,1);
  assert.equal(frames.length,1);
  assert.deepEqual(frames[0].buffer,r.device.resolution);
  assert.equal(frames[0].format,'RGBA16F');
  assert.equal(png.subarray(0,8).toString('hex'),'89504e470d0a1a0a');
  assert.deepEqual([png.readUInt32BE(16),png.readUInt32BE(20)],r.device.resolution);
  return {route:r.name,size:r.device.resolution,frames:r.frames,
    resident:frames[0].resident,format:frames[0].format,sha256:hash(png)};
});
console.log(JSON.stringify({
  schema:'atc.living-world.review/1',build,engine:verified.engine,node:wasm.node,
  sourceAtLaunch:{base:uhd.game,uncommitted:uhd.dirty},tests,
  reproducedBuild:{files:built.length,sha256:hash(JSON.stringify(artifacts))},
  production:verified,regionalCompatibility:{...region.curves,meshes:region.meshes},
  livingCoverage:{habitats:habitat.habitats,seasonalOpenings:habitat.seasonalOpenings,
    meshesCompared:habitat.meshes,jobs:habitat.results.length,results:habitat.results},
  blender:timber,journeys,flight,
  replay:{seconds:wasm.simulatedSeconds,choice:wasm.story.choice,location:wasm.story.locationId,
    frame:wasm.frame,budgetRecovery:wasm.budgetRecovery,resourcesAfterDispose:wasm.disposed.resourceCount},
  browser:{...browser,captures},readback:{gpu:uhd.runs[0].device.gpu,screen:uhd.runs[0].device.screen,
    nativePerformanceQualified:false,mode:'One diagnostic frame per route, without waiting for texture residency',routes},
  release:{accepted:false,open:['Independent player and visual review including motion, characters and materials',
    'Physical 4K60 on NVIDIA and AMD with sustained timing, residency and memory evidence',
    'Phone endurance and touch play on a physical device'],
    scope:'Two existing adventures and a chapter system. The remaining narrative belongs to Simon.'}
},null,2));
