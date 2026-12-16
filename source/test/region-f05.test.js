import test from 'node:test';
import assert from 'node:assert/strict';
import { makeConfig, profiles, siteAt, HEIGHT } from '../src/regions/atlas.js';
import { chase, limitBoom } from '../src/regions/chase.js';
import { journey } from '../src/regions/journey.js';
import { growStand } from '../src/regions/growth.js';
import { auditGrowth } from '../src/regions/growth-audit.js';
import { airAt } from '../src/regions/soar-air.js';
import { flightMix } from '../src/world/controls.js';

const world = makeConfig(41731,{version:2});
test('Boom clears a leaning stem, a horizontal snag and negative elevation',()=>{
  const stem=[[-4,-92,3,1],[4,-88,3,1]];
  const arm=limitBoom([0,-90,0],[0,0,1],7,stem);
  assert.ok(arm>1 && arm<2);
  assert.equal(limitBoom([0,-60,0],[0,0,1],7,stem),7);
  assert.ok(limitBoom([0,0,0],[0,1,0],8,[[-5,5,0,1],[5,5,0,1]])<4);
});

test('Camera retracts instantly, returns smoothly, and respects first person and reduced motion',()=>{
  const {s}=journey(world);
  const memory={};
  Object.assign(s.p,{gliding:true,wings:1,grounded:false,airspeed:30,bank:.7,tilt:-.4,y:115});
  const frame=()=>chase(s,1.6,false,false,memory);
  const initial=frame();
  assert.ok(initial.roll>0 && initial.back>6);
  const trees=s.terrain.terrain(s.site,s.book.day).stand.trees;
  trees.push({path:[[0,14,8,1],[0,28,8,1]],branches:[]});
  s.elapsed+=1/60;
  const short=frame();
  assert.ok(short.back<2);
  trees.pop();
  s.elapsed+=1/60;
  const returning=frame();
  assert.ok(returning.back>short.back && returning.back<initial.back);
  assert.equal(chase(s,1.6,false,true,memory).roll,0);
  assert.equal(chase(s,1.6,true,false,memory).back,0);
});

test('Pressure rises with speed and thermal lift has its own tone',()=>{
  const p={airspeed:10,gliding:true,wings:1,windY:0,elapsed:1};
  const cruise=flightMix(p), dive=flightMix({...p,airspeed:35,wings:.12});
  assert.ok(dive.frequency>cruise.frequency && dive.gain>cruise.gain);
  assert.ok(flightMix({...p,windY:12}).resonance>cruise.resonance);
  assert.ok(flightMix({...p,brace:1}).gain>cruise.gain);
});

test('Biome recipes preserve supports and fallen boles lie across two trees',()=>{
  const patterns=new Set();
  for(let i=0;i<profiles.length;i++) {
    const cfg=makeConfig(41731,{version:2,weights:profiles.map((_,j)=>+(i===j))});
    const a=siteAt(cfg,0,0,0);
    patterns.add(JSON.stringify(a.pattern));
    const stand=growStand(a);
    assert.deepEqual(auditGrowth(stand),[]);
    if(a.profile===6) {
      const logs=stand.trees.filter(t=>t.windthrow);
      assert.equal(logs.length,2);
      for(const tree of logs) {
        assert.ok(Math.abs(tree.path[0][1]-tree.path.at(-1)[1])<1e-6);
        assert.equal(stand.supports.filter(e=>e.fromId===tree.id).length,2);
        assert.ok(tree.branches.length);
      }
    }
    if(a.profile===3) {
      const [a,b]=stand.trees.filter(t=>t.partnerId);
      const angles=a.path.map(([x,,z],j)=>Math.atan2(z-b.path[j][2],x-b.path[j][0]));
      let twist=0;
      for(let j=1;j<angles.length;j++){
        const d=angles[j]-angles[j-1];
        twist+=Math.atan2(Math.sin(d),Math.cos(d));
      }
      assert.ok(twist>Math.PI*4);
    }
  }
  assert.equal(patterns.size,16);
});

test('Open Skywell on the north route stays aligned across depth and permits actual freefall',()=>{
  const top=siteAt(world,0,0,-1), w=top.well;
  assert.ok(w.depth>=1728);
  const game=journey(world), {s}=game;
  for(let j=0;j>=-w.depth/HEIGHT;j--){
    const a=siteAt(world,0,j,-1);
    assert.deepEqual(a.well,w);
    assert.ok(airAt(a,w.x,a.y+10,w.z,1).y>0 || j===-w.depth/HEIGHT);
    for(let h=-32;h<36;h+=4)
      for(const [x,z] of [[0,0],[10,0],[-10,0],[0,10],[0,-10]]) {
        const y=a.y+h;
        assert.ok(s.terrain.floor(w.x+x,w.z+z,y,0)<y-4);
      }
  }
  Object.assign(s.p,{x:w.x,y:w.top,z:w.z,grounded:false});
  s.site=top;
  let steps=0;
  while(s.p.y>w.bottom && steps++<3600){
    game.step({},1/60);
    assert.ok(!s.p.grounded && Math.hypot(s.p.x-w.x,s.p.z-w.z)<1);
  }
  assert.ok(s.p.y<=w.bottom);
  console.log('Skywell freefall metres',w.depth,'fixed steps',steps);
});
