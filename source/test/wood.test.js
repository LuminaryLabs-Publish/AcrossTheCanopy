import test from 'node:test'
import assert from 'node:assert/strict'
import {worldFactory} from '../production/world.mjs'
import {loadDocuments} from '../production/runtime.mjs'
import {reactions,WoodStructure,sum} from '../src/living/wood-1.js'
const site={seed:41731,address:[0,0,-18]}
let run
const fixture=()=>run??=worldFactory().wood('WoodStructure',site)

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
