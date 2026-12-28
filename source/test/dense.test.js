import test from 'node:test';
import assert from 'node:assert/strict';
import {makeConfig,siteAt} from '../src/regions/atlas.js';
import {createTerrain} from '../src/regions/routes.js';
import {currentRecipe} from '../src/living/foundations.js';
import {rimForest} from '../src/living/rimwood.js';
import {canopyRules as policy,habitat,planCanopy,canopyMesh} from '../src/regions/dense.js';
import {blueprint,sectionMesh,sectionStream,forecast} from '../src/regions/sections.js';
import {cellStream} from '../src/regions/cell-stream.js';
import {budget} from '../src/forest/finishes.js';

const config=makeConfig(115202,currentRecipe),site=siteAt(config,0,0,0);
const terrain=createTerrain(config),stand=terrain.terrain(site,1).stand;

test('climate chooses density across all profiles and deep shade drapes longer',()=>{
  for(let profile=1;profile<=16;profile++){
    const light=habitat({...site,profile,j:0}),dark=habitat({...site,profile,j:-8});
    assert.ok(dark.density>0&&dark.density<light.density&&dark.drape>light.drape);
  }
});
test('rooted children and crown tips are stable, native host sockets clear the walking cross',()=>{
  const plan=planCanopy(site,stand);
  assert.ok(plan.roots.length>0&&plan.buds.length>0);
  const index=new Map(stand.trees.flatMap(t=>[t,...t.branches]).map(t=>[t.id,t]));
  for(const root of plan.roots){
    assert.ok(index.has(root.parent)&&index.has(root.host));
    assert.ok(root.generation<=policy.generationLimit);
    assert.deepEqual(index.get(root.id).path[0].slice(0,3),root.at);
  }
  for(const bud of plan.buds){
    assert.deepEqual(bud.at,index.get(bud.id).path.at(-1).slice(0,3));
    assert.ok(bud.r>0&&Number.isFinite(bud.r));
  }
  const levels=[0,1,2].map(l=>canopyMesh(plan,l));
  assert.ok(levels[0].length>levels[1].length&&levels[1].length>levels[2].length&&levels[2].length>0);
  assert.deepEqual(canopyMesh(planCanopy(site,stand),0),levels[0]);
  for(const data of levels){
    assert.ok(data.every(Number.isFinite));
    for(let i=0;i<data.length;i+=10){
      assert.ok(Math.min(Math.abs(data[i]),Math.abs(data[i+2]))>7.5);
      if(data[i+8]>=31&&data[i+8]<35)assert.ok([0,1].includes(data[i+7]));
    }
  }
  assert.throws(()=>canopyMesh(plan,3));
});
test('rim fits one transfer, leaves open flight lane, rebases consistently',()=>{
  const vertices=rimForest([0,0,0],[0,0,0]);
  assert.ok(vertices.byteLength<=budget.uploads&&vertices.length>0);
  assert.deepEqual(vertices,rimForest([1024,0,0],[1024,0,0]));
  for(let k=0;k<vertices.length;k+=10)assert.ok(Math.abs(vertices[k])>=policy.well.clearance);
});
test('forecast follows velocity and applies wind only to the banked path',()=>{
  const p={gliding:true,vx:10,vy:1,vz:-35,bank:.46};
  const [direct,banked]=forecast(p,5000,{x:2,y:3,z:-2});
  assert.equal(direct[0],10*policy.detail.leadMax);
  assert.notEqual(direct[2],banked[2]);
  assert.equal(banked[1],4*policy.detail.leadMax);
  assert.deepEqual(forecast({...p,gliding:false},20),[]);
});
test('one bounded worker batch, stale day discarded, local results rebase, failure falls back',()=>{
  const messages=[],worker={postMessage(m){if(m.details)messages.push(m);},terminate(){}};
  const cells=cellStream(config,terrain,{},()=>worker);
  const stream=sectionStream(cells),origin=[0,0,0],rebased=[1024,0,0];
  const update=(day,frame,limit=budget.uploads)=>{
    const regions=new Map([[site.id,{}]]),ids=[];
    const stats=stream.update([{site,distance:0}],terrain,day,frame,site,1,regions,ids,limit);
    return {...stats,first:regions.get(ids[0])?.data};
  };
  const reply=()=>{
    const details=messages.shift().details.map(({key,section,level})=>({key,vertices:sectionMesh(section,level)}));
    worker.onmessage({data:{details}});
    return details[0].vertices;
  };
  update(1,origin,0);
  assert.equal(messages.length,0);
  assert.equal(update(1,origin).builds,0);
  update(1,origin);
  assert.equal(messages.length,1);
  assert.ok(messages[0].details.length<=policy.detail.maxBuilds);
  reply();
  assert.equal(update(2,origin).builds,0);
  const local=reply(),ready=update(2,rebased);
  assert.equal(ready.first[0],Math.fround(local[0]+site.x-1024));
  assert.ok(ready.bytes<=policy.detail.bytes*policy.detail.maxBuilds);
  worker.onerror();
  const sync=update(2,origin);
  assert.ok(!sync.worker&&sync.builds>0);
  for(const part of blueprint(site,stand).sections)assert.ok(sectionMesh(part,0).byteLength<=policy.detail.bytes);
  cells.dispose();
});
