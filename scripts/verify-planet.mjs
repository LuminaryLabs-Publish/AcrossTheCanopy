// Cold replay from the authored seed. Saved P01-P10 files are comparison
// targets only, never inputs to the factory run.
import {readFileSync,existsSync} from 'node:fs'
import assert from 'node:assert/strict'
import {worldFactory} from '../source/production/world.mjs'
import {digest} from '../source/production/runtime.mjs'
import {unpack,sha} from '../source/src/living/planet-history.js'
const read=f=>JSON.parse(readFileSync(f))
const proof=read('.agent/evidence/planet.json')
const home=read('.agent/evidence/ocean-checkpoint.json').input
const wood=read('.agent/evidence/wood.json')
const engine=worldFactory()
let previous
for(let step=1;step<=10;step++){
 const f='evidence/Planet/P'+String(step).padStart(2,'0')
 const result=await engine.wood('PlanetHistory',{...home,history:{step,placement:'archive',...(previous?{previous}:{})}})
 const state=result.wood
 for(const [id,v] of Object.entries(wood.steps))assert.equal(sha(result.assets[id]),v.hash)
 const target=proof.passes[step-1]
 if(target)assert.equal(state.digest,target.hash)
 else assert.ok(existsSync(f+'.json'),'Missing comparison checkpoint '+step)
 assert.equal(state.previous,previous?.digest??null)
 assert.equal(unpack(state).length,state.count)
 assert.equal(state.anchor,proof.anchor)
 if(existsSync(f+'.json'))assert.deepEqual(read(f+'.json'),state)
 if(existsSync(f+'-capture.json')){
   const shot=read(f+'-capture.json')
   assert.equal(shot.source,state.digest)
   assert.equal(shot.image,digest(readFileSync(f+'.jpg')))
   assert.equal(shot.width*shot.height,3840*2160)
   if(step===10)assert.equal(shot.field.image,digest(readFileSync(f+'-field.jpg')))
 }
 console.log('OK',step,state.digest,state.count,state.generations)
 previous=state
}