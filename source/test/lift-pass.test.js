import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sites, bridges, service } from '../src/world/sites.js';
import { fly,spawn } from '../src/world/flight.js';
import { createExpedition,fresh } from '../src/world/expedition.js';
import { carriedWeight,capacity } from '../src/world/pack.js';
import { exchangeIssue } from '../src/world/exchange.js';
import assets from '../src/world/market-mesh.js';

test('walk all eight directed ramps without reliance on wind or fares',()=>{
 for(const {a,b} of bridges)for(const [from,to] of [[a,b],[b,a]]){
   const p={...spawn(from),z:from.z};
   for(let j=0;j<860;j++){
     fly(p,{dx:(to.x-from.x)/64,dz:(to.z-from.z)/64},1/60,sites,bridges);
     assert.equal(p.grounded,true);
   }
   assert.equal(p.respawn,to.id);
 }
});
test('ramps under market admit a round trip, one clue and manual return',()=>{
 const g=createExpedition(),s=g.read();
 Object.assign(s.p,{x:-13,z:50});
 const walk=(dx,n)=>{for(let k=0;k<n;k++)g.step({dx},1/60)};
 walk(-1,140);assert.equal(s.knot,true);assert.equal(s.p.y,33.5);assert.equal(s.p.respawn,0);
 walk(1,170);assert.equal(s.p.y,38);assert.match(g.act('talk',0),/knot/);
 assert.equal(createExpedition(g.save()).read().knot,true);
 g.act('rescue');assert.equal(g.read().p.z,61);
});
test('each tower supports release, loaded reload, reversal, manual and automatic rescue',()=>{
 for(const site of sites){
   const r=service(site),g=createExpedition(),s=g.read();
   s.p={...spawn(site),x:r.x,z:r.z};
   g.act('cargo');g.act('gather',s.job.item);
   g.step({climb:true},1/60);
   for(let k=0;k<30;k++)g.step({},1/60);
   assert.equal(s.p.y,site.y);
   for(let k=0;k<210;k++)g.step({climb:true},1/60);
   const h=createExpedition(g.save());h.step({},1/60);
   const p=h.read().p;assert.equal(p.y,r.top);assert.equal(p.grounded,true);
   for(let k=0;k<60;k++)h.step({jump:k===0,glide:true,dz:-1},1/60);
   const speed=p.vz;
   for(let k=0;k<60;k++)h.step({glide:true,dz:1,brake:true},1/60);
   assert.ok(p.vz>0&&speed<0);
   Object.assign(p,{x:site.x+12,y:site.y-1,z:site.z,vy:-1,grounded:false});
   h.step({},1/60);assert.ok(p.y<site.y-1);
   p.y=-1;h.step({},1/60);
   assert.equal(p.respawn,site.id);
   h.act('rescue');assert.deepEqual(h.read().job,s.job);
   assert.deepEqual(h.read().pack.items,s.pack.items);
 }
});
test('prior shipment and two reversible carriers each settle exactly once',()=>{
 for(const mode of ['hand','sling','line']){
   const old=fresh();delete old.orders;delete old.knot;delete old.receipts;
   old.job={from:0,dest:1,item:'fiber'};
   const g=createExpedition(old);assert.match(g.act('cargo'),/Deliver/);
   g.act('gather','fiber');
   if(mode!=='hand'){
     const before=g.save();g.act(mode);g.act('unload');assert.deepEqual(g.save(),before);
     g.act(mode);const staged=g.save();g.act(mode);assert.deepEqual(g.save(),staged);
     assert.equal(carriedWeight(g.read().pack),mode==='line'?0:4.2);
   }
   const t=createExpedition(g.save());t.act('ride',1);
   assert.match(t.act('cargo','0in'),/delivered/);
   const paid=t.save();t.act('cargo','0in');assert.deepEqual(t.save(),paid);
   assert.equal(t.read().pack.items.fiber.count,0);
   assert.equal(t.read().receipts.length,1);
   t.act('gather','resin');assert.deepEqual(t.read().receipts,paid.receipts);
   t.act('dismiss');assert.equal(t.read().receipts.length,0);
 }
});
test('missing goods, full satchel, shift exhaustion and cancellation are atomic',()=>{
 const g=createExpedition(),s=g.read();g.act('cargo');g.act('ride',1);
 assert.match(g.act('cargo'),/Bring/);g.act('ride',0);
 g.act('gather','fiber');s.pack.items.stone.count=29;
 const before=g.save();g.act('sling');assert.deepEqual(g.save(),before);
 g.act('cancel');assert.equal(s.job,null);
 s.pack.items.stone.count=0;s.pack.items.fruit.count=20;s.pack.items.fiber.count=3;
 assert.match(exchangeIssue(s,0),/fit/);
 const blocked=g.save();g.act('exchange');assert.deepEqual(g.save(),blocked);
 s.pack.items.fruit.count=0;g.act('exchange');assert.match(exchangeIssue(s,0),/sold out/);
 assert.ok(carriedWeight(s.pack)<=capacity(s.pack));
});
test('runtime mesh bases, blade anchors, colours, unit normals and contact',()=>{
 for(const [id,verts] of Object.entries(assets)){
   let min=Infinity,max=-Infinity,base=0,tip=0;
   for(let j=0;j<verts.length;j+=10){
     const y=verts[j+1];min=Math.min(min,y);max=Math.max(max,y);
     assert.ok(Math.abs(Math.hypot(...verts.slice(j+3,j+6))-1)<.002,id);
     const code=verts[j+8];assert.ok([0,1,7,8,9].includes(code));
     if(code===1){base+=Number(verts[j+7]===0);tip+=Number(verts[j+7]===1);}
   }
   if(id==='leaves')assert.ok(base&&tip);
   if(['stall','bunks','ladder'].includes(id))assert.ok(Math.abs(min)<.01,id);
   if(id==='ladder')assert.ok(max>11);
 }
});

