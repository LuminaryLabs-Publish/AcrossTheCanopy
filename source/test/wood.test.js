import test from 'node:test'
import assert from 'node:assert/strict'
import {worldFactory} from '../production/world.mjs'
import {loadDocuments} from '../production/runtime.mjs'
import {reactions,WoodStructure,sum} from '../src/living/wood-1.js'
const site={seed:41731,address:[0,0,-18]}
let run
const fixture=()=>run??=worldFactory().wood('WoodValidation',site)

test('a span carries point loads in proportion to distance and flags an overhang',()=>{
 const seats=()=>[0,10].map(at=>({at,force:0}))
 const s=seats()
 assert.equal(reactions([{at:3,force:10}],s).error,0)
 assert.deepEqual(s.map(p=>p.force),[7,3])
 assert.ok(reactions([{at:12,force:10}],seats()).error>0)
})
test('saved timber carries every section to a bearing without a branch or leaf',async()=>{
 const {assets,stages}=await fixture()
 const {logs,summary,cfg}=assets.WoodStructure
 assert.deepEqual(stages.slice(0,5),['Planet','FungalOcean','Root','Trunk','WoodStructure'])
 assert.ok(stages.every(k=>!['Branch','Leaf','FoliageCluster'].includes(k)))
 assert.equal(summary.sections,2308)
 assert.ok(Math.abs(summary.ground-summary.weight)<1e-7)
 assert.equal(summary.onWood,3)
 const b=logs.find(l=>l.id==='base/41731/1/-13/trunk')
 assert.equal(new Set(b.seats.map(s=>s.on)).size,2)
 assert.ok(b.unbalanced<1e-8)
 for(const l of logs){
   assert.ok(Math.abs(sum(l.seats,v=>v.force)-l.weight-l.carried)<1e-7)
   assert.ok(l.seats.every(v=>v.force>=0))
   assert.ok(l.sections.every(s=>s.limit>0&&s.dry>0&&Number.isFinite(s.ratio)))
 }
 assert.throws(()=>WoodStructure(assets,{...cfg,density:0}),/density/)
 assert.equal(WoodStructure({Trunk:{...assets.Trunk,trees:[]}},cfg).logs.length,0)
 assert.throws(()=>worldFactory().wood('Branch',site),/Unknown/)
 const docs=loadDocuments()
 docs.get('AcrossTheCanopy').steps[4].bind.Trunk='Root.asset'
 assert.throws(()=>worldFactory(docs).preflight(site),/Unresolved/)
})

import {condition} from '../src/living/wood-2.js'
test('fungal attachment and internal strength can vary independently',()=>{
 const v={dry:100,sound:2,ratio:0}
 const climate={heat:.56,wet:.7,air:1,cover:1,years:80,contact:1,wound:1}
 const cfg={rate:.02,binding:.9}
 const bound=condition(v,climate,cfg),free=condition(v,climate,{...cfg,binding:0})
 assert.ok(bound.tie>free.tie&&bound.sound===free.sound)
 assert.ok(bound.sound<condition(v,{...climate,wet:0},cfg).sound)
 assert.ok(bound.rot>condition(v,{...climate,air:.1},cfg).rot)
 assert.equal(condition(v,{...climate,years:0},cfg).loss,0)
})
test('dry mass and additional water reconcile as the same covered patch weakens',async()=>{
 const {assets}=await fixture()
 const a=assets.WoodStructure,b=assets.WoodDecay
 assert.ok(b.summary.water>0&&b.summary.loss>0&&b.summary.ties>0)
 assert.ok(Math.abs(a.summary.weight-(b.summary.dry+b.summary.loss)*a.cfg.gravity/1e6)<1e-6)
 assert.ok(b.logs.every((l,j)=>l.sections.every((s,i)=>s.dry<=a.logs[j].sections[i].dry&&s.sound>0&&s.rot<=1)))
 assert.ok(Math.abs(b.summary.weight-b.summary.ground)<1e-6)
})

import {envelope} from '../src/living/pile.js'
const bearingPlane=(samples,at)=>{
 const pos=[0,0]
 envelope(samples.map(v=>({i:0,j:-1,x:v.at,b:v.base,at:v.at})),pos,0,at)
 return {offset:pos[0],pitch:pos[1]}
}
test('removing a bearing drops the span and leaves the distant bed intact',()=>{
 const points=[0,2,5,9].map((at,i)=>({at,base:[0,8,3,0][i],on:'mat'}))
 const a=bearingPlane(points,4),b=bearingPlane(points.filter(p=>p.at!==2),4)
 assert.ok(a.offset+a.pitch*4>b.offset+b.pitch*4)
 assert.ok(points.every(p=>a.offset+a.pitch*p.at>=p.base-1e-7))
})
test('a cascade transfers loads to surviving pieces without duplicating a section',async()=>{
 const {assets}=await fixture(),a=assets.WoodCollapse,b=assets.WoodDecay
 assert.ok(a.summary.breaks>0&&a.summary.rounds>1)
 assert.equal(a.logs.length,b.logs.length+a.events.length)
 assert.ok(Math.abs(a.summary.dry-b.summary.dry)<1e-4)
 assert.ok(Math.abs(a.summary.weight-a.summary.ground)<1e-6)
 assert.equal(a.summary.unstable,0)
 const seen=new Set(['mat','water'])
 for(const p of a.logs){
   assert.ok(p.contacts.length&&p.contacts.every(c=>seen.has(c.on)))
   assert.ok(!seen.has(p.id));seen.add(p.id)
   assert.ok(p.debris||p.sections.every(v=>v.ratio<=1))
 }
 for(const log of b.logs){
   const pieces=a.logs.filter(p=>p.origin===log.id)
   assert.deepEqual(pieces.flatMap(p=>p.sections.map((q,j)=>j+p.first)),log.sections.map((q,j)=>j))
 }
 assert.ok(a.events.every(e=>e.peak>1))
})

import {WoodRenewal} from '../src/living/wood-4.js'
test('renewal respects host contacts, material availability and applied weight',async()=>{
 const {assets}=await fixture(),a=assets.WoodRenewal,b=a.summary
 assert.ok(a.stems.length>0&&a.stems.length<a.beds.length)
 assert.equal(b.unstable,0)
 assert.ok(Math.abs(b.returned-b.hardened-b.litter-b.soil-b.seedlings-b.lost)<1e-4)
 assert.ok(Math.abs(b.ground-assets.WoodCollapse.summary.ground-b.seedlings*9.81/1e6)<1e-6)
 for(const t of a.stems){
   assert.ok(!t.branches&&!t.leaves&&t.roots.length===6)
   const host=a.logs.find(l=>l.id===t.parent)
   assert.ok(host&&host.sections[Math.floor(t.station)].guest===t.mass)
   const bed=a.beds.find(v=>v.id===t.parent)
   assert.ok(!bed.reason&&bed.spent===t.mass&&bed.spent<=bed.stock.soil)
 }
})
test('washout prevents renewal without modifying the saved pile',async()=>{
 const {assets}=await fixture(),prior=JSON.stringify(assets.WoodCollapse)
 const cfg=loadDocuments().get('WoodRenewal').steps[0].config
 const a=WoodRenewal(assets,{...cfg,retention:0})
 assert.deepEqual(a.stems,[])
 assert.equal(JSON.stringify(assets.WoodCollapse),prior)
})

test('no fallen stem is granted a nursery after support rejection',async()=>{
 const {assets}=await fixture()
 const {stems,beds}=assets.WoodRenewal
 const rejected=beds.filter(b=>b.reason==='overload')
 assert.ok(rejected.length>0)
 for(const b of rejected){
   assert.ok(b.spent===0&&!stems.some(s=>s.parent===b.id))
 }
 assert.equal(new Set(stems.map(t=>t.id)).size,stems.length)
})

import {WoodValidation} from '../src/living/wood-5.js'
import {WoodCollapse} from '../src/living/wood-3.js'
import {WoodDecay} from '../src/living/wood-2.js'
test('the independent check rejects missing sections, broken supports and duplicate food',async()=>{
 const {assets}=await fixture()
 const cfg=loadDocuments().get('WoodValidation').steps[0].config
 assert.ok(assets.WoodValidation.summary.passed)
 for(const change of [a=>a.logs[0].sections.pop(),a=>a.logs[0].seats[0].force+=10,
   a=>a.beds[0].stock.litter+=10000,a=>a.stems.push(a.stems[0])]){
   const bad=structuredClone(assets.WoodRenewal)
   change(bad)
   assert.throws(()=>WoodValidation({...assets,WoodRenewal:bad},cfg),/Timber validation/)
 }
})
test('a second impact changes the failure set and fungal ties protect bearings',async()=>{
 const {assets}=await fixture()
 const docs=loadDocuments()
 const cfg=docs.get('WoodDecay').steps[0].config
 const free=WoodDecay(assets,{...cfg,binding:0})
 assert.ok(free.logs.some((l,i)=>l.sections.some((v,j)=>v.ratio>assets.WoodDecay.logs[i].sections[j].ratio)))
 const second=WoodCollapse(assets,{...docs.get('WoodCollapse').steps[0].config,shock:1.5})
 const initial=assets.WoodCollapse.history[0].breaks
 assert.ok(second.history[0].breaks>initial)
 assert.equal(second.summary.unstable,0)
})
test('zero ocean supply and no roots leave an empty, finite wood stop',async()=>{
 const r=await worldFactory().wood('WoodValidation',{...site,ocean:{supply:0}})
 assert.equal(r.wood.summary.stems,0)
 assert.equal(r.wood.summary.sections,0)
 assert.equal(r.wood.summary.pieces,0)
 assert.ok(r.wood.summary.passed)
})
