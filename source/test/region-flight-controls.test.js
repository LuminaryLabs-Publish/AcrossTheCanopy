import test from 'node:test';
import assert from 'node:assert/strict';
import { stepPilot } from '../src/regions/soar.js';
import { makeConfig, siteAt } from '../src/regions/atlas.js';
import { journey } from '../src/regions/journey.js';

const pilot = () => ({x:0,y:96,z:0,grounded:true});
const calm = {x:0,y:0,z:0};
const floor = () => 96;
const empty = () => -Infinity;
function fly(p, frames, input, support = empty, load = 0) {
  for (let i=0; i<frames; i++) stepPilot(p, input, 1/60, calm, support, load);
}

test('Space distinguishes a short jump from a sustained launch', () => {
  const p = pilot();
  fly(p,1,{jump:true,space:true},floor);
  fly(p,5,{space:true},floor);
  assert.ok(!p.grounded && !p.gliding);
  fly(p,70,{space:false},floor);
  assert.ok(p.grounded);
  fly(p,1,{jump:true,space:true});
  fly(p,9,{space:true});
  assert.ok(p.gliding && p.vz < -15);
  fly(p,15,{space:false});
  assert.ok(!p.gliding && p.wings < .05);
  const speed = p.airspeed;
  fly(p,1,{jump:true,space:true});
  assert.ok(p.gliding && p.airspeed <= speed + 16/60);
});

test('G can fold during a hold, and toggle flight survives Space-up', () => {
  const p = pilot();
  fly(p,1,{jump:true,space:true});
  fly(p,13,{space:true});
  fly(p,1,{glide:true,space:true});
  fly(p,20,{space:true});
  assert.ok(!p.gliding);
  fly(p,1,{glide:true,space:true});
  fly(p,10,{space:false});
  assert.ok(p.gliding);
});

test('Confluence freight rig blocks sustained deployment', () => {
  const game = journey(makeConfig(41731,{version:2,layout:0}));
  game.s.book.rig = 'frame';
  for(let i=0;i<45;i++) {
    game.step({jump:i===0,space:true},1/60);
    assert.ok(!game.s.p.gliding);
  }
});

test('Pitch continuously sweeps the wings and braking overrides dive through touchdown', () => {
  const p = pilot();
  fly(p,1,{jump:true,space:true});
  for (const [pitch,span] of [[0,1],[-.8,.58],[-1.37,.12]]) {
    fly(p,50,{pitch,space:true});
    assert.ok(Math.abs(p.wings-span)<.02);
  }
  const height = p.y - 12;
  const deck = () => height;
  fly(p,20,{pitch:-1.37,brake:true,space:true},deck);
  assert.ok(p.wings>.93);
  fly(p,300,{brake:true,space:true},deck);
  assert.ok(p.grounded && !p.gliding && !p.spaceFlight);
});

test('Steep dives recover within a second and 24 m, including under load', () => {
  for(const load of [0,1]){
    const p=pilot();
    fly(p,1,{glide:true},empty,load);
    fly(p,60,{},empty,load);
    const cruise=p.airspeed;
    fly(p,120,{pitch:-1.37},empty,load);
    const depth=p.y, speed=p.airspeed;
    let frames=0;
    while(p.vy<0 && frames<60) {
      fly(p,1,{pitch:1},empty,load);
      frames++;
    }
    assert.ok(speed>cruise && p.vy>=0 && depth-p.y<24);
  }
});

test('Low-speed pull-up stalls, regains airspeed and cannot hover',()=>{
  const p={...pilot(),grounded:false,gliding:true,wings:1,vz:-4};
  fly(p,30,{pitch:1});
  assert.ok(p.vy<0 && p.airspeed>4);
  fly(p,150,{pitch:0});
  assert.ok(p.airspeed>11 && p.y<96);
});

test('Confluence held launch reaches Skywells and stays grounded with Space held', () => {
  const config = makeConfig(41731,{version:2,layout:0});
  const game = journey(config);
  const dest = siteAt(config,0,0,-1);
  const {s} = game;
  const {p} = s;
  s.yaw = Math.atan2(p.x-dest.x,p.z-dest.z);
  for(let i=0;i<720;i++){
    game.step({space:true,jump:i===0,forward:p.z>dest.z+25?1:-1},1/60);
    if(p.grounded) break;
  }
  assert.equal(s.home.id,dest.id);
  assert.ok(p.impact>0 && p.impact<3);
  for(let i=0;i<30;i++) game.step({space:true},1/60);
  assert.ok(game.docked() && !p.gliding);
});
