import test from 'node:test'
import assert from 'node:assert/strict'
import {worldFactory} from '../production/world.mjs'
import {loadDocuments} from '../production/runtime.mjs'
import {sampleOcean,fruitingSite} from '../src/living/fungal-ocean.js'
import {checkpoint,oceanPatch} from '../../scripts/ocean.mjs'

test('ocean stop replays and survives a JSON round trip without running later stages',async()=>{
  const a=await checkpoint()
  assert.deepEqual(a.stages,['Planet','FungalOcean'])
  assert.match(a.output,/^sha256:[a-f0-9]{64}$/)
  assert.equal(a.patchHash.length,64)
  const copy=JSON.parse(JSON.stringify(a))
  assert.deepEqual(await checkpoint(copy),a)
  copy.ocean.sample.food+=.1
  await assert.rejects(checkpoint(copy),/mismatch/)
  assert.notEqual((await checkpoint({seed:17})).output,a.output)
  const docs=loadDocuments()
  docs.get('FungalOcean').steps[0].bind.Planet='input.job'
  await assert.rejects(worldFactory(docs).ocean(),/Unresolved/)
  for(const ocean of [{supply:-1},{supply:3},{maturity:NaN},{maturity:1.1},null,{extra:1}])
    await assert.rejects(checkpoint({ocean}),/ocean/)
})

test('adjacent ocean patches agree byte for byte across both signed edges',async()=>{
  const a=(await checkpoint()).ocean
  const [x,z]=a.centre
  const patch=(dx,dz)=>Buffer.from(oceanPatch({...a,centre:[x+dx,z+dz]},56,2).field,'base64')
  const here=patch(0,0),west=patch(-112,0),north=patch(0,-112)
  for(let i=0;i<57;i++){
    const start=i*57*4
    assert.deepEqual(here.subarray(start,start+4),west.subarray(start+224,start+228))
  }
  assert.deepEqual(here.subarray(0,228),north.subarray(-228))
  const q=sampleOcean(a,x-112,z)
  assert.deepEqual((await checkpoint({address:[-1,0,-18]})).ocean.sample,q)
})

test('currents carry food, supply changes growth and zero food leaves open water',async()=>{
  const base=(await checkpoint()).ocean
  const empty=(await checkpoint({ocean:{supply:0}})).ocean
  const young=(await checkpoint({ocean:{maturity:.3}})).ocean
  const foodless=oceanPatch(empty,64,6)
  assert.equal(foodless.sites.length,0)
  let colonies=0,water=0,low=Infinity,high=-Infinity
  for(let i=-10;i<=10;i++)for(let k=-66;k<=-46;k++){
    const at=o=>sampleOcean(o,i*36,k*36)
    const a=at(base),b=at(empty),c=at(young)
    assert.ok(Object.values(a).every(Number.isFinite))
    assert.deepEqual([a.vx,a.vz,a.food],[c.vx,c.vz,c.food])
    assert.deepEqual([a.vx,a.vz,0,0],[b.vx,b.vz,b.food,b.mat])
    assert.ok(a.mat>=c.mat&&a.height>=base.datum&&a.height<base.datum+16)
    if(!a.mat)water++
    const f=fruitingSite(base,i,k)
    if(f){
      colonies++
      assert.equal(f.at,sampleOcean(base,f.x,f.z).height)
      assert.ok(f.at+f.rise+f.span*.35<base.datum+72)
    }
    low=Math.min(low,a.vx);high=Math.max(high,a.vx)
  }
  assert.ok(colonies>20&&water>20&&low<0&&high>0)
})
