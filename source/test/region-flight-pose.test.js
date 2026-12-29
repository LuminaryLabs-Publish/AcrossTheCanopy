import test from 'node:test';
import assert from 'node:assert/strict';
import { regionalPilot } from '../src/regions/flight-pose.js';
import { courierParts, flyer } from '../src/world/courier.js';
import { stepPilot } from '../src/regions/soar.js';

const origin = { x:0, y:0, z:0, facing:0, gliding:true, wings:1, airspeed:24, vy:0 };
const pose = extra => regionalPilot({...origin,...extra},0,true,false);
const base = courierParts.filter(part => part.name !== 'wings').reduce((n,part)=>n+part.data.length,0);
const skin = courierParts.find(part => part.name === 'wings').data;

test('Flight rig stays finite with unit normals and valid triangles from freefall through flare', () => {
  for (const wings of [0,.013,.06,.12,.35,.6,.85,1]) {
    for (const bank of [-.88,0,.88]) {
      const mesh = pose({wings,bank,tilt:-.9,brace:wings,vy:-22});
      assert.ok(mesh.every(Number.isFinite));
      for (let i=0;i<mesh.length;i+=10) {
        assert.ok(Math.abs(Math.hypot(mesh[i+3],mesh[i+4],mesh[i+5])-1)<.002);
        if(i%30) continue;
        const x=mesh[i+10]-mesh[i], y=mesh[i+11]-mesh[i+1], z=mesh[i+12]-mesh[i+2];
        const a=mesh[i+20]-mesh[i], b=mesh[i+21]-mesh[i+1], c=mesh[i+22]-mesh[i+2];
        assert.ok(Math.hypot(y*c-z*b,z*a-x*c,x*b-y*a)>1e-10);
      }
    }
  }
});

test('Spar tips retract progressively without crossing the opposite wing',()=>{
  let previous=0;
  for(const wings of [.06,.12,.25,.5,.75,1]){
    const mesh=pose({wings});
    let radius=0;
    for(let i=0;i<skin.length;i+=10){
      assert.ok(mesh[base+i]*skin[i]>0);
      radius=Math.max(radius,Math.abs(mesh[base+i]));
    }
    assert.ok(radius>previous);
    previous=radius;
  }
});

test('Braking moves the legs, speed flexes the distal spar, and gear follows the harness',()=>{
  const neutral=pose({airspeed:10}), fast=pose({airspeed:34}), brake=pose({brace:1});
  assert.notDeepEqual(neutral.slice(0,30),brake.slice(0,30));
  let flex=0;
  for(let i=0;i<skin.length;i+=10){
    const dy=Math.abs(neutral[base+i+1]-fast[base+i+1]);
    if(Math.abs(skin[i])<1.07) assert.equal(dy,0);
    else flex=Math.max(flex,dy);
  }
  assert.ok(flex>.05);
  assert.ok(regionalPilot(origin,0,true,true).length>neutral.length);
});

test('Fixed step drives posture and a landing restores the original planted walk',()=>{
  const p={...origin,grounded:false,vz:-20};
  const tick = brake => stepPilot(p,{brake},1/60,{x:0,y:0,z:0},()=>-Infinity);
  for(let i=0;i<30;i++) tick(true);
  assert.ok(p.brace>.98 && p.harness>.98);
  for(let i=0;i<30;i++) tick(false);
  assert.ok(p.brace<.02);
  p.grounded=true;
  assert.deepEqual(regionalPilot(p,1,false,false),flyer({phase:1,p:{...p,gliding:false,wings:0},pack:{equipment:{boots:true,charm:true}}}));
});

test('A prone dive carries both folded tips behind the harness instead of overhead',()=>{
  const mesh=pose({wings:.12,tilt:-.92,vy:-26});
  for(let i=0;i<skin.length;i+=10){
    if(Math.abs(skin[i])<1.95) continue;
    assert.ok(mesh[base+i+2]>1.2);
    assert.ok(mesh[base+i+1]<2.3);
  }
});

test('flight scratch buffers preserve every pose, the previous packet and view isolation',()=>{
  const slots=[{},{}];
  let previous,copy;
  for(const [i,wings] of [1,1,.2,0,.013,.7,1,1].entries()){
    const p={...origin,wings,x:i*27,bank:.21*i-.8,tilt:-.28};
    const slot=slots[i&1],expected=regionalPilot(p,0,true,i<2);
    const out=regionalPilot(p,0,true,i<2,slot);
    assert.equal(out.byteLength,expected.byteLength);
    assert.equal(Buffer.compare(Buffer.from(out.buffer,0,out.byteLength),Buffer.from(expected.buffer)),0);
    if(previous){
      assert.ok(out.buffer!==previous.buffer);
      assert.equal(Buffer.compare(Buffer.from(previous.buffer,0,previous.byteLength),copy),0);
    }
    if(i<2)slot.first=out.buffer;
    else assert.ok(slot.first===out.buffer);
    previous=out;copy=Buffer.from(new Uint8Array(out.buffer,0,out.byteLength));
  }
});
