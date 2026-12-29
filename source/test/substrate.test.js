import {test} from 'node:test'
import assert from 'node:assert/strict'
import {makeConfig,siteAt} from '../src/regions/atlas.js'
import {historyKey,substrate} from '../src/living/substrate.js'
import {currentRecipe,chartWorld} from '../src/living/foundations.js'
import {worldFactory} from '../production/world.mjs'
import {skywell} from '../src/living/weatherfront.js'
const seed=41731,config=makeConfig(seed,currentRecipe),home=[0,0,0]
test('Planet, Skywell and WorldBuild resolve the same regional history',async()=>{
 const {world:{assets}}=await worldFactory().build({size:64})
 const p=chartWorld({job:{seed,recipe:currentRecipe,address:home}})
 assert.deepEqual(assets.Planet.history,p.history)
 assert.equal(assets.Skywell.history.generation,160)
 assert.equal(assets.PlanetHistory.history.hash,p.history.hash)
 assert.equal(assets.Geometry.history.hash,p.history.hash)
 assert.throws(()=>skywell({Planet:p,PlanetHistory:{history:historyKey(8)}}),/history/)
})
test('history is continuous in metres, with no leakage into custom seeds',()=>{
 const site=siteAt(config,...home)
 assert.equal(site.history.weight,1)
 assert.equal(substrate(8,0,-2016).weight,0)
 assert.equal(substrate(seed,9e5,-2016).weight,0)
 for(const x of [-624,-208,208,624]){
   const a=substrate(seed,x-.0001,-2016),b=substrate(seed,x+.0001,-2016)
   assert.ok(Object.keys(a).every(k=>Math.abs(a[k]-b[k])<1e-5))
 }
})
