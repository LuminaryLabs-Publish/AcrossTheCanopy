import { test } from 'node:test';
import assert from 'node:assert/strict';
import {createExpedition,valid,fresh} from '../src/world/expedition.js';
import {strata,landing} from '../src/world/survey.js';
const run=(g,n,input={})=>{for(let k=0;k<n;k++)g.step(input,1/60)};
test('traverse the full shaft, resume in motion, record all nine bells once, return with freight',()=>{
 const old=fresh();delete old.records;
 let g=createExpedition(old);
 g.act('cargo');const job=g.save().job;
 for(const b of strata){
  assert.match(g.act('survey',b.id),/winch/);
  run(g,35);g=createExpedition(g.save());
  assert.equal(g.read().car.to,b.id);
  run(g,1500);
  assert.equal(landing(g.read().p),b);
  assert.match(g.act('read'),/Follow/);
  run(g,330,{dz:-1});assert.equal(landing(g.read().p),b);
  assert.ok(g.act('read').includes(b.text));
  const first=g.save();
  g.act('read');assert.deepEqual(g.save(),first);
 }
 g.act('survey',9);run(g,1500);
 assert.equal(g.read().p.y,38);assert.equal(g.read().records.length,9);
 assert.deepEqual(g.read().job,job);
});
test('rescue releases lift and malformed survey saves are rejected',()=>{
 const g=createExpedition();g.act('survey',8);run(g,100);
 const s=g.save();s.car.duration=0;assert.ok(!valid(s));
 g.act('rescue');assert.equal(g.read().car,undefined);
 const v=g.save();v.records=[1,1];assert.ok(!valid(v));
});
import {station} from '../src/world/survey.js';
import {prepareGrowth} from '../src/world/succession.js';
test('follow each spur by foot, feed a specific crew and preserve the recovery',()=>{
 for(const b of strata){
   const g=createExpedition(),s=g.read();
   g.act('survey',b.id);run(g,1500);run(g,330,{dz:-1});
   g.act('read');run(g,330,{dz:1});
   for(let i=0;i<1100&&!s.relays.length;i++){
     const [x,,z]=station(b,-40-s.p.x+.8);
     g.step({dx:x-s.p.x,dz:z-s.p.z},1/60);
     assert.equal(s.p.grounded,true,b.name+' at '+s.p.x);
   }
   assert.deepEqual(s.relays,[b.id],b.name);run(g,90);
   assert.equal(s.society.mills[b.spur.mill].feed,3);
   assert.equal(createExpedition(g.save()).read().society.mills[b.spur.mill].bond,1);
 }
});
test('height batches and route landmarks have finite triangle data',()=>{
 const map=new Map();
 prepareGrowth(map,t=>t,parts=>Float32Array.from(parts.flatMap(x=>Array.from(x))));
 for(const [name,mesh] of map){
   assert.ok(mesh.length&&mesh.length%30===0&&mesh.every(Number.isFinite),name);
 }
});
test('survey cage and trailing camera clear landing caps during Fungal to Unknown descent',()=>{
 const g=createExpedition();g.act('survey',6);run(g,1200);run(g,330,{dz:-1});
 g.act('read');g.act('survey',8);
 while(g.read().car){
   run(g,1);const p=g.read().p;
   if(p.y<-39&&p.y>-130){
     assert.equal(p.z,68);
     assert.equal(p.x,-40);
     assert.ok(p.z-56>8.15+2.4);
   }
 }
 assert.equal(g.read().p.y,-132);
});
