import {rimRowCount,rimRowTop,rimSkeleton,shaft} from '../src/regions/ecology.js';
import {displayClock} from '../src/game/display-clock.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {currentRecipe} from '../src/living/foundations.js';
import {makeConfig,nearestSite} from '../src/regions/atlas.js';
import {flightPrefetch,uploadWindow} from '../src/regions/flight-prefetch.js';
import {airAt} from '../src/regions/soar.js';
import {Joinery} from '../src/regions/village-mesh.js';

test('late frames retain uploads for at most one draw and preserve the regional catch-up cap',()=>{
  const hold=uploadWindow();
  assert.equal(hold(undefined,9),false);
  assert.equal(hold(10,14),false);
  assert.equal(hold(20,28),true);
  assert.equal(hold(40,48),false);
  assert.equal(hold(60,70),true);
  assert.equal(hold(80,82),false);
  assert.equal(hold(110,111),true);
  assert.equal(hold(145,146),false);
  const ticks=displayClock(1/60,.5);
  assert.equal(ticks(0),0);
  assert.equal(ticks(1000),30);
  for(let i=1;i<=60;i++)assert.equal(ticks(1000+i*1000/60+(i%2?.11:0)),1);
});

function scheduler(){
  const idle=new Map();
  let next=0;
  return {
    idle,
    requestIdleCallback(callback){ idle.set(++next,callback); return next; },
    cancelIdleCallback(id){idle.delete(id);},
    tick(budget){
      assert.equal(idle.size,1);
      const [id,callback]=idle.entries().next().value;
      idle.delete(id);
      callback({timeRemaining:()=>budget});
    }
  };
}

test('flight reserve respects idle time, replaces predictions and cancels cleanly',()=>{
  const host=scheduler();
  const config=makeConfig(41731,currentRecipe);
  assert.equal(flightPrefetch(config,{}),null);
  const warm=flightPrefetch(config,host);
  const p={x:0,y:160,z:-2016,vx:8,vy:-28,vz:15,gliding:true};
  for(let i=0;i<100;i++)warm.predict({...p,x:i*140});
  host.tick(0);
  host.tick(1);
  const late=host.idle.values().next().value;
  warm.dispose();
  late({timeRemaining:()=>5});
  warm.reserve(p);
  assert.equal(host.idle.size,0);
});

test('idle prefetch has no simulation side effects and preserves cold wind exactly',()=>{
  const host=scheduler();
  const a=makeConfig(41731,currentRecipe),b=makeConfig(41731,currentRecipe);
  const warm=flightPrefetch(a,host);
  const p=Object.freeze({x:-4096,y:96,z:-2090,vx:8,vy:-28,vz:15,gliding:true});
  for(let i=0;i<30;i++)warm.reserve(p);
  warm.predict(p);
  let steps=0;
  while(host.idle.size && ++steps<100)host.tick(6);
  assert.ok(steps>2&&steps<100);
  assert.equal(host.idle.size,0);
  for(let n=-5;n<=5;n++){
    const point=[p.x+n*p.vx,p.y+n*p.vy,p.z+n*p.vz];
    const sample=cfg=>airAt(nearestSite(cfg,...point),...point,51);
    assert.deepEqual(sample(a),sample(b));
  }
  warm.dispose();
});

test('sparse rim culling uses exactly the physical bands, including the final partial row',()=>{
  for(const i of [-3,-1,1,2]){
    const well=shaft(41731,i,0,true);
    assert.ok(!well.profile);
    const {rows}=rimSkeleton(well);
    assert.equal(rimRowCount(well),rows.length);
    for(const [level,row] of rows.entries())assert.equal(rimRowTop(level),row.top);
  }
});

test('scalar particle stream preserves face order, normals, paint and degenerate rejection',()=>{
  const m=new Joinery(0),paint=[.1,.5,.9,35];
  m.triangle(1,2,3,3,2,3,1,4,3,paint);
  m.tri([1,2,3],[3,2,3],[1,4,3],paint);
  m.triangle(1,2,3,1,2,3,1,4,3,paint);
  const batch=Float32Array.from([[1,2,3],[3,2,3],[1,4,3]].flatMap(p=>[...p,0,0,1,...paint]));
  assert.deepEqual(m.finish(),Float32Array.from([...batch,...batch]));
});
