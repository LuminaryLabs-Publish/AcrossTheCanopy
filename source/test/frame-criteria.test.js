import test from 'node:test';
import assert from 'node:assert/strict';
import {measure} from '../../scripts/frame-criteria.mjs';

test('4K qualification rejects scaled, synthetic, incomplete and GPU-starved traces',()=>{
  const frames=Array.from({length:121},(_,i)=>({time:i*1000/60,native:true,software:false,
    sample:i,gpu:14,cpu:3,heap:30,geometry:200,resident:true}));
  assert.equal(measure(frames,2).pass,true);
  for(const patch of [{native:false},{software:true},{gpu:21},{gpu:null},{resident:false},{sample:1},{time:0}])
    assert.equal(measure(frames.map(f=>({...f,...patch})),2).pass,false);
  assert.equal(measure(frames,120).pass,false);
  assert.equal(measure(frames,2,'flight').pass,false);
  const flight=frames.map((f,i)=>({...f,gliding:true,speed:21,worker:true,site:i<45?'a':'b'}));
  assert.equal(measure(flight,2,'flight').pass,true);
  for(const patch of [{cpu:NaN},{upload:4194305},{worker:false},{site:'a'},{gliding:false},{speed:3}])
    assert.equal(measure(flight.map(f=>({...f,...patch})),2,'flight').pass,false);
});
