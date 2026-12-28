import test from 'node:test'
import assert from 'node:assert/strict'
import {rimwatch,growBand} from '../src/living/rimwatch.js'
import {horizon,growth} from '../src/living/orchard.js'

test('Skywell crown layer retains deterministic fork sockets and continuous cover',()=>{
 for(const seed of [41731,217,42]){
  const w=rimwatch(seed),row=growBand(w,0)
  assert.deepEqual(row.trees,growBand(w,0).trees)
  assert.equal(growBand(w,1).trees.length,0)
  assert.ok(row.trees.length>600)
  const tips=new Set(row.paths.flat())
  for(const t of row.trees){
   assert.ok(tips.has(t.tip)&&tips.has(t.parent))
   assert.ok(Math.abs(t.tip[2]-w.z)>55)
  }
  const mass=[...row.trees,...horizon(w)]
  let total=0,covered=0
  for(let i=-60;i<=60;i++)for(let k=-60;k<=60;k++){
   const x=i*35,z=k*35
   if(Math.hypot(x,z)<w.radius*1.6)continue
   total++
   if(mass.some(({tip,r,overhang=0})=>((tip[0]-w.x-x)**2+(tip[2]+overhang-w.z-z)**2)<r*r))covered++
  }
  assert.ok(covered/total>.94,String(covered/total))
  assert.ok(horizon(w).every(t=>Math.hypot(t.tip[0]-w.x,t.tip[2]-w.z)>growth.reach))
 }
})
