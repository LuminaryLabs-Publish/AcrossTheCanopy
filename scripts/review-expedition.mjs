// Fold the independent artifact audit and the expedition checks into one
// reproducible software checkpoint. Never confer release or performance approval.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {buildId} from '../source/build-id.mjs';
import {digest} from '../source/production/runtime.mjs';

const dir=resolve(process.argv[2]??'evidence/checked');
const build=buildId();
const read=p=>readFileSync(resolve(dir,p));
function current(p){
  const data=JSON.parse(read(p));
  assert.equal(data.build,build,p);
  return data;
}
const review=current('review.json');
const reviewer=fileURLToPath(new URL('./review-living-world.mjs',import.meta.url));
assert.deepEqual(JSON.parse(execFileSync(process.execPath,[reviewer,dir])),review);
assert.equal(review.production.childRecipes,48);
assert.equal(review.production.textureSize,4096);
const states=current('states/report.json');
assert.equal(states.seeds,40);
assert.equal(states.states.length,200);
assert.equal(states.restored,states.states.length);
assert.equal(states.syntheticBranchCombinations,2048);
assert.equal(states.verifiedChoices.length,20);
assert.equal(new Set(states.states.map(s=>s.save)).size,states.restored);
for(const {seed,scenario,save} of states.states){
  assert.ok(Number.isSafeInteger(seed)&&['warning','flying','landed','torn','nursery'].includes(scenario));
  const raw=read('states/'+seed+'-'+scenario+'.json');
  assert.equal(digest(raw),save);
  assert.equal(JSON.parse(raw).config.seed,seed);
}
const section=current('section-flight.json');
assert.ok(section.simulatedAtlasFault.fallback&&section.flights.length===3&&section.replays===2);
assert.ok(section.flights.every(r=>r.peak<=54&&r.samples===240&&r.transitions>12));
const routes=current('routes.json');
assert.deepEqual(routes.routes.map(r=>r.receipts.homeward.choice),['harbour','road']);
assert.ok(routes.routes.every(r=>r.landings===11&&r.gathered===41&&Object.keys(r.receipts).length===11));
const runtime=current('habitats.json');
assert.equal(runtime.runtimeMeshes,runtime.results.reduce((n,row)=>n+row.streamed,0));
assert.ok(runtime.results.every(r=>r.streamed>=3&&r.sections>=0));
const browser=current('browser/browser.json');
assert.ok(browser.complete);
assert.deepEqual(browser.errors,[]);
assert.deepEqual(browser.steps.map(s=>s.name),['warning','flight','landing','crew','resume','recovered']);
assert.ok(browser.steps[1].gliding);
assert.ok(browser.steps.slice(2).every(s=>s.sections>0&&s.sections<=54));
assert.ok(browser.steps.slice(3).every(s=>s.items===1&&s.choice==='ferry'));
const frames=browser.steps.map(s=>{
  const frame=read('browser/'+s.name+'.jpg');
  assert.equal(frame.readUInt16BE(0),0xffd8);
  assert.equal(frame.readUInt16BE(frame.length-2),0xffd9);
  return {name:s.name,sha256:digest(frame)};
});
assert.equal(new Set(frames.map(s=>s.sha256)).size,frames.length);
console.log(JSON.stringify({
  schema:'atc.expedition.review/1',build,engine:review.engine,base:review.sourceAtLaunch.base,
  tests:review.tests,distribution:review.reproducedBuild,production:review.production,
  section,forest:{habitats:runtime.habitats,seasonalOpenings:runtime.seasonalOpenings,
    staticMeshes:runtime.meshes,streamedMeshes:runtime.runtimeMeshes,blenderReopens:review.blender.length},
  continuity:{journeys:review.journeys.journeys.length,daysPerJourney:360,flightSteps:review.flight.steps,
    descentMetres:review.flight.descentMetres,peakSelected:review.flight.peakSelected},
  logic:{seeds:states.seeds,saves:states.restored,syntheticCombinations:states.syntheticBranchCombinations,
    testedChoices:states.verifiedChoices,journeys:routes},
  browser:{...browser,frames,legacy:review.browser.checks.map(c=>c.name)},
  replay:review.replay,readback:review.readback,
  release:{accepted:false,open:[...review.release.open,
    'Authored twelve-hour journey and uninterrupted fresh-save and alternate-route playthroughs',
    'Final sign-off and post-publication delivery audit']}
},null,2));
