import test from 'node:test'
import assert from 'node:assert/strict'
import {worldFactory} from '../production/world.mjs'
import {loadDocuments} from '../production/runtime.mjs'
import {reactions,WoodStructure,sum} from '../src/living/wood-1.js'
const site={seed:41731,address:[0,0,-18]}
let run
const fixture=()=>run??=worldFactory().wood('WoodDecay',site)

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
