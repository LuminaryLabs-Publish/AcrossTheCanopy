// Regression for a new traveler's journey. All movement comes from 60 Hz
// controller inputs. No spawn coordinates, debug cameras or book mutations.
import assert from 'node:assert/strict';
import {buildId} from '../source/build-id.mjs';
import {makeConfig,siteAt} from '../source/src/regions/atlas.js';
import {journey} from '../source/src/regions/journey.js';
import {currentRecipe} from '../source/src/living/foundations.js';
import {cityDesk} from '../source/src/regions/dispatch.js';
import {chase} from '../source/src/regions/chase.js';
import {createStream} from '../source/src/regions/stream.js';

const config=makeConfig(41731,currentRecipe), slots=new Map();
const storage={getItem:k=>slots.get(k)??null,setItem:(k,x)=>slots.set(k,x)};
const load=()=>journey(config,storage,{persistentCanopy:true});
const game=load(),{s}=game,stream=createStream(config,siteAt);
const camera={},seen=new Set(),motion=[];
const stats={build:buildId(),mode:'fixed 60 Hz input, 10 Hz camera and residency, no rendering',
  seed:config.seed,steps:0,peakSelected:0,contacts:0};
function step(input){
  const wasGrounded=s.p.grounded;
  game.step(input,1/60);
  const p=s.p;
  assert.ok([p.x,p.y,p.z,p.vx,p.vy,p.vz,p.bank].every(Number.isFinite));
  if(!wasGrounded&&p.grounded)stats.contacts++;
  if(stats.steps++%6===0){
    const view=chase(s,16/9,false,false,camera);
    assert.ok(view.position.every(Number.isFinite));
    const current=stream.update(p,view);
    assert.equal(current[0].site.id,s.site.id);
    assert.equal(new Set(current.map(c=>c.site.id)).size,current.length);
    assert.ok(current.length<=42);
    stats.peakSelected=Math.max(stats.peakSelected,current.length);
    seen.add(s.site.id);
  }
  if(stats.steps%3600===0){
    global.gc?.();
    motion.push({second:stats.steps/60,cell:s.site.id,altitude:Math.round(p.y),
      ...(global.gc?{nodeHeapMiB:Math.round(process.memoryUsage().heapUsed/1048576)}:{})});
  }
}
for(let tick=0;tick<120;tick++)step({forward:1,right:0});
game.command('recall');
game.log('fit');
assert.equal(s.chronicle.flight,'earned');
cityDesk(game).action('well-1');
const start=s.site,well=s.target;
assert.equal(well.name,'Rimwatch');
let diving=false;
for(let tick=0;tick<60*700&&start.y-s.p.y<10000;tick++){
  diving||=Math.hypot(s.p.x-well.x,s.p.z-well.z)<360;
  step({forward:0,right:0,glide:s.p.grounded,dive:diving,run:diving,climb:!diving&&s.p.y<well.y});
}
stats.descentMetres=Math.floor(start.y-s.p.y);
stats.surveyMetres=s.chronicle.wells?.['0,0'];
assert.ok(stats.descentMetres>=10000&&stats.surveyMetres>0);
assert.equal(s.target,null);
assert.equal(game.save(),true);
game.command('recall');
assert.ok(game.docked());
assert.equal(s.site.id,start.id);
stats.recovery='Recall to '+s.site.id;
assert.equal(load().s.chronicle.wells['0,0'],stats.surveyMetres);

// Perform a separate unaided arrival on an adjacent round deck.
const dest=siteAt(config,0,0,-1);
// Lead into the crosswind. Steering remains limited to the two arrow keys.
for(let i=0;i<900;i++){
  const {p,air,yaw}=s;
  const distance=Math.hypot(p.x-dest.x,p.z-dest.z);
  const lead=Math.max(.4,Math.min(4.5,distance/Math.max(8,Math.hypot(p.vx,p.vz))));
  const bearing=Math.atan2(p.x-dest.x+air.x*lead,p.z-dest.z+air.z*lead);
  const error=Math.atan2(Math.sin(yaw-bearing),Math.cos(yaw-bearing));
  const turn=Math.abs(error)<.016?0:Math.sign(error);
  step({turn,space:true,jump:i===0,forward:distance>25?1:-1});
  if(s.p.grounded)break;
}
assert.ok(game.docked()&&s.p.impact<3&&s.p.impact>0);
assert.equal(s.home.id,dest.id);
const restored=load();
assert.equal(restored.s.home.id,dest.id);
assert.equal(restored.s.chronicle.wells['0,0'],stats.surveyMetres);
console.log(JSON.stringify({...stats,uniqueCells:seen.size,landing:s.home.id,
  impactMps:+s.p.impact.toFixed(3),motion},null,2));
