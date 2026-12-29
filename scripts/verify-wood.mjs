import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {runWood,hash} from './wood.mjs'
import {digest} from '../source/production/runtime.mjs'
import {call} from '../.agent/app/runtime.mjs'
const [src,dir]=process.argv.slice(2)
const read=p=>readFileSync(resolve(dir,p))
const raw=readFileSync(src)
const {checkpoint,assets}=await runWood(raw,'WoodValidation')
const stages=checkpoint.stages.slice(4)
const expected=JSON.parse(readFileSync(new URL('../.agent/evidence/wood.json',import.meta.url)))
assert.equal(expected.source,checkpoint.source)
function verify(id,saved){
  assert.equal(saved.source,checkpoint.source)
  assert.deepEqual(saved.stages,checkpoint.stages.slice(0,checkpoint.stages.indexOf(id)+1))
  assert.equal(hash(saved.wood),checkpoint.receipts[id])
  assert.equal(saved.output,expected.steps[id]?.output??checkpoint.output)

  for(const key of saved.stages.slice(4))assert.equal(saved.receipts[key],checkpoint.receipts[key])
}
for(const id of stages){
  const saved=JSON.parse(read(id+'.json')),shot=JSON.parse(read(id+'-capture.json'))
  verify(id,saved)
  const replay=await call('factory',{factory:id,run:true})
  assert.equal(replay.evidence.results.output,saved.output)
  assert.equal(shot.source,checkpoint.source)
  assert.deepEqual(shot.pose,expected.steps.WoodStructure.shot.pose)
  assert.equal(shot.image,digest(read(id+'.jpg')))
  assert.equal(shot.alternate,digest(read(id+'-alt.jpg')))
  assert.deepEqual([shot.width,shot.height,shot.error],[3840,2160,0])
  saved.wood.seed++
  assert.throws(()=>verify(id,saved))
  console.log(id,'verified and corruption rejected')
}
assert.equal(assets.WoodValidation.summary.passed,true)
console.log('Kit replay',checkpoint.output)
