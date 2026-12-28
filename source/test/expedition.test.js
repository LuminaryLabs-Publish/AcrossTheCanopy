import test from 'node:test';
import assert from 'node:assert/strict';
import {journey,worldKey,unpack} from '../src/regions/journey.js';
import {makeConfig} from '../src/regions/atlas.js';
import {currentRecipe,chartWorld,bindCampaign} from '../src/living/foundations.js';
import {gameState,encounter} from '../src/living/expedition.js';
import {blueprint,sectionMesh,selectSection,sectionStream} from '../src/regions/sections.js';
import {fallGeometry,stepFall,fallingBeam} from '../src/living/fall.js';
import {available,observe,reachable,fieldGeometry} from '../src/living/field.js';
import {vent,convection,temperature} from '../src/living/thermals.js';
import {corridor} from '../src/regions/stream.js';
import {campaign,canStart,passageSeconds} from '../src/living/chronicle.js';
import {worldFactory} from '../production/world.mjs';
import {digest} from '../production/runtime.mjs';

const config=makeConfig(41731,currentRecipe);
function slot(){
  const db=new Map();
  return {getItem:k=>db.get(k)??null,setItem:(k,v)=>db.set(k,v)};
}
function fresh(scenario='landed',storage=slot(),recipe=config){
  const job={seed:recipe.seed,recipe,scenario,address:[0,0,0],day:1};
  const Planet=chartWorld({job}),Campaign=bindCampaign({Planet}),Encounter=encounter({Campaign});
  const start=gameState({job,Campaign,Encounter});
  return journey(recipe,storage,{persistentCanopy:true,opening:true,start});
}
function dive(g){
  for(let i=0;i<600&&g.s.fall;i++)g.step({dive:1},1/60);
  assert.ok(g.docked());
  assert.equal(g.s.chronicle.field.escape,'landed');
}
test('a new game shows the warning, opens a glider and keeps the landing after reload',()=>{
  const storage=slot(),g=fresh('warning',storage);
  assert.equal(g.s.fall.flight,false);
  for(let i=0;i<721;i++)g.step({},1/60);
  assert.ok(g.s.p.gliding&&g.s.fall.flight);
  const resume=fresh('warning',storage);
  assert.ok(resume.s.fall.flight);
  dive(resume);
  assert.equal(fresh('warning',storage).s.fall,undefined);
  assert.ok(reachable(resume.s));
});
test('fire geometry and retries preserve the launch position and do not grant items',()=>{
  const g=fresh('flying'),s=g.s;
  const shape=fallGeometry(s.fall,s.fall.from);
  assert.ok(shape.length>2000&&shape.every(Number.isFinite));
  for(let i=0;i<3;i++){
    s.fall.cooldown=0;
    const [x,y,z]=fallingBeam(s.fall,i);
    Object.assign(s.p,{x,y,z});
    assert.equal(stepFall(s,0),i<2?'flying':'retry');
  }
  const bag=structuredClone(s.book.civic.bag);
  g.command('recall');
  assert.equal(s.fall.damage,0);
  assert.deepEqual(s.book.civic.bag,bag);
  dive(g);
});
test('a factory state installs once and survives actual save serialization in the same game',async()=>{
  const result=await worldFactory().build({scenario:'nursery',size:64});
  const storage=slot();
  const g=journey(config,storage,{persistentCanopy:true,opening:true,start:result.world.assets.GameState});
  assert.ok(g.s.chronicle.gardens[g.s.site.id]);
  assert.ok(g.save());
  const resumed=fresh('warning',storage);
  assert.equal(resumed.snapshot(),g.snapshot());
  assert.equal(result.world.stream.scenario,'nursery');
  assert.throws(()=>worldFactory().preflight({scenario:'bad'}));
  assert.throws(()=>journey(config,slot(),{persistentCanopy:true,opening:true,start:{...result.world.assets.GameState,seed:100}}));
});
test('legacy walking saves stay playable and corrupt data stays protected',()=>{
  const storage=slot(),k=worldKey(config);
  const g=journey(config,storage,{persistentCanopy:true});
  delete g.s.chronicle.field;
  assert.ok(g.save());
  const next=fresh('warning',storage);
  assert.equal(next.s.chronicle.flight,'walking');
  assert.equal(next.s.fall,undefined);
  const bad=JSON.parse(next.snapshot());bad.chronicle.field.condition=-1;
  storage.setItem(k,JSON.stringify(bad));
  assert.throws(()=>unpack(config,storage.getItem(k)));
  assert.equal(fresh('warning',storage).save(),false);
  assert.equal(storage.getItem(k),JSON.stringify(bad));
});
test('harvest consumes one placement, persists and returns after the correct number of dawns',()=>{
  const storage=slot(),g=fresh('landed',storage),s=g.s;
  const ids=available(s).map(n=>n.id);
  assert.equal(new Set(ids).size,ids.length);
  assert.ok(ids.some(id=>id.includes('/tree/')));
  const id=reachable(s).id, n=s.book.civic.bag.resin;
  assert.ok(fieldGeometry(s,[0,0,0]).every(Number.isFinite));
  g.log('gather');g.log('gather');
  assert.equal(s.book.civic.bag.resin,n+1);
  const resumed=fresh('warning',storage).s;
  assert.ok(!available(resumed).some(q=>q.id===id));
  resumed.book.day+=3;
  assert.equal(reachable(resumed).id,id);
});
test('save conflicts and quota errors roll back harvesting and wing repair',()=>{
  const storage=slot(),g=fresh('torn',storage);
  const before=g.snapshot();
  storage.setItem=()=>{throw Error('quota');};
  g.log('mend');g.log('gather');
  assert.equal(g.snapshot(),before);
  const saves=slot(),first=fresh('landed',saves),second=fresh('landed',saves);
  first.log('gather');second.log('mast');
  assert.deepEqual(second.s.chronicle.masts,{});
  assert.equal(fresh('warning',saves).s.chronicle.field.gathered,1);
});
test('hard arrivals wear cloth, repairs use the workshop bag, calm air and heat have distinct readings',()=>{
  const g=fresh(),s=g.s;
  s.p.impact=14;observe(s,true);
  assert.equal(s.chronicle.field.condition,86);
  const cloth=s.book.civic.bag.cloth;
  g.log('mend');g.log('mend');
  assert.equal(s.chronicle.field.condition,100);
  assert.equal(s.book.civic.bag.cloth,cloth-1);
  const v=vent(s.site);
  assert.ok(convection(v,v.x,v.y+5,v.z,0)>4);
  assert.equal(convection(v,v.x+v.radius,v.y,v.z,0),0);
  const cold=temperature(s.site,s.p,0);
  Object.assign(s.p,{x:v.x,y:v.y+5,z:v.z,gliding:true});
  observe(s,false);
  assert.ok(temperature(s.site,s.p,0)>cold&&s.chronicle.field.notes.lift);
});
test('the same section sockets and card prefixes survive all detail changes on held-out seeds',()=>{
  for(const seed of [41731,115202,779943,25127,60613]){
    const g=fresh('landed',slot(),makeConfig(seed,currentRecipe)),{s}=g;
    const plan=blueprint(s.site,s.terrain.terrain(s.site,1).stand);
    const seen=new Map();
    for(const {id,points} of plan.sections){
      const axis=id.split('/span/')[0];
      if(seen.has(axis))assert.deepEqual(seen.get(axis),points[0]);
      seen.set(axis,points.at(-1));
    }
    assert.equal(new Set(plan.sections.map(t=>t.id)).size,plan.sections.length);
    assert.ok(plan.sections.length>4);
    for(const section of plan.sections.slice(0,15)){
      const full=sectionMesh(section,0);
      assert.ok(full.every(Number.isFinite));
      for(let lod=1;lod<=4;lod++){
        const sample=sectionMesh(section,lod);
        assert.deepEqual(sample,full.slice(0,sample.length));
      }
      assert.equal(selectSection(section,section.center).level,0);
      assert.equal(selectSection(section,[999,999,999]).level,4);
    }
  }
});
test('residency stays bounded, copies rebase, distance hysteresis avoids chatter, forecast retains straight path',()=>{
  const {s}=fresh(),stream=sectionStream();
  const load=(origin,budget)=>{
    const map=new Map([[s.site.id,{}]]),ids=[];
    const stats=stream.update([{site:s.site,distance:1}],s.terrain,1,origin,s.p,1,map,ids,budget);
    assert.ok(stats.builds<=5&&stats.bytes<=budget&&stats.resident<=54);
    return {stats,data:map.get(ids[0])?.data};
  };
  const origin=[0,0,0];
  assert.equal(load(origin,0).stats.builds,0);
  const first=load(origin,4000000);
  assert.ok(first.stats.resident>0);
  for(let i=0;i<20;i++)load(origin,4000000);
  const rebased=load([1024,0,0],4000000);
  assert.ok(Math.abs(first.data[0]-rebased.data[0]-1024)<.001);
  const section={center:[0,0,0],radius:0};
  assert.equal(selectSection(section,[16,0,0],0).level,0);
  assert.equal(selectSection(section,[16,0,0],1).level,1);
  const track=corridor({gliding:true,bank:1,vx:0,vy:0,vz:-40},.4,{x:2,y:0,z:0});
  assert.ok(track.touches(0,0,-48,1,1));
  assert.ok(track.touches(40,0,-36,4,4));
});
test('both raft choices write one receipt, change available paths and keep distinct saved outcomes',()=>{
  const results=[];
  for(const choice of ['bridge','ferry']){
    const storage=slot(),g=fresh('landed',storage);
    g.log('rafts');g.log('resolve:'+choice);
    assert.equal(g.s.chronicle.finished.rafts,undefined);
    g.log('gather');g.log('resolve:'+choice);
    const snapshot=g.snapshot();
    g.log('resolve:'+choice);
    assert.equal(g.snapshot(),snapshot);
    const {s}=fresh('warning',storage);
    assert.equal(s.chronicle.finished.rafts.choice,choice);
    assert.equal(canStart(s.chronicle,campaign.chapters.find(c=>c.id==='riggers')),choice==='bridge');
    results.push([digest(snapshot),passageSeconds(s,{id:'1:0:0'},1000)]);
  }
  assert.notEqual(results[0][0],results[1][0]);
  assert.ok(results[0][1]>results[1][1]);
});
