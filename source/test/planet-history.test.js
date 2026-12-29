import {test} from 'node:test'
import assert from 'node:assert/strict'
import {worldFactory} from '../production/world.mjs'
import {loadDocuments} from '../production/runtime.mjs'
import {PlanetHistory,anatomy,unpack,targets,ages,sha} from '../src/living/planet-history.js'
const runner=worldFactory(),home={seed:41731,address:[0,0,-18]}
let cache
const get=()=>cache??=runner.wood('PlanetHistory',{...home,history:{step:1}})
const cfg=loadDocuments().get('PlanetHistory').steps[0].config
test('history is a bare stop and the control remains addressable',async()=>{
 const {wood,stages}=await get()
 assert.equal(stages.length,10)
 assert.deepEqual(stages.slice(-2),['WoodValidation','PlanetHistory'])
 assert.equal(wood.count,1)
 const [r]=unpack(wood)
 const a=anatomy(r,.2),b=anatomy(r,1)
 assert.ok(a.height<b.height&&a.heart<b.heart&&b.sapwood>0&&b.wet>b.dry&&b.stress>0)
 assert.throws(()=>unpack({...wood,seed:0}),/checksum/)
})
