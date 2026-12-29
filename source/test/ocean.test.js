import test from 'node:test'
import assert from 'node:assert/strict'
import {worldFactory} from '../production/world.mjs'
import {loadDocuments} from '../production/runtime.mjs'
import {sampleOcean,colonySite,inspectOcean,hydrology,matSurface} from '../src/living/fungal-ocean.js'
import {checkpoint,oceanPatch,bakeVolume} from '../../scripts/ocean.mjs'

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
    const {solid,...values}=a
    assert.equal(typeof solid,'boolean')
    assert.ok(Object.values(values).every(Number.isFinite))
    assert.deepEqual([a.vx,a.vz,a.food],[c.vx,c.vz,c.food])
    assert.deepEqual([a.vx,a.vz,0,0],[b.vx,b.vz,b.food,b.mat])
    assert.ok(a.mat>=c.mat&&a.height>=base.datum&&a.height<base.datum+72)
    if(!a.mat)water++
    const f=colonySite(base,i,k)
    if(f){
      colonies++
      assert.equal(f.at,sampleOcean(base,f.x,f.z).height)
      assert.ok(f.at<base.datum+72&&f.mat>0&&f.food>0)
    }
    low=Math.min(low,a.vx);high=Math.max(high,a.vx)
  }
  assert.ok(colonies>4&&water>20&&low<0&&high>0)
})

test('Monarch reads the network from the ocean document and rejects a bad tier',async()=>{
  const docs=loadDocuments(),settings=docs.get('FungalOcean').steps[0].config
  settings.levels=5
  const {ocean}=await worldFactory(docs).ocean()
  assert.equal(ocean.network.levels,5)
  settings.tier=0
  assert.throws(()=>worldFactory(docs).preflight({}),/mycelium/)
})

test('open throat passes every metre and meets both galleries at every level',async()=>{
  for(const seed of [41731,0,59,101]){
    const {ocean}=await worldFactory().ocean({seed})
    const {levels,tier,pitch}=ocean.network
    for(let depth=-65;depth<=levels*tier;depth++){
      const {sx,sz}=hydrology(ocean,-depth)
      const v=inspectOcean(ocean,sx,ocean.datum-depth,sz)
      assert.equal(v.material,'air')
      assert.ok(v.space>10)
    }
    for(let i=1;i<=levels;i++){
      const y=33-i*tier,{sx,sz}=hydrology(ocean,y)
      for(let m=0;m<=pitch;m++){
        for(const [x,z] of [[sx+m,sz],[sx,sz+m]]){
          const v=inspectOcean(ocean,x,ocean.datum+y,z)
          assert.equal(v.material,'air')
          assert.ok(v.space>6)
        }
      }
    }
  }
})

test('each tier has heated water, a closed roof and steam only above a pool',async()=>{
  const {ocean:o}=await checkpoint()
  for(let i=0;i<=o.network.levels;i++){
    const y=o.datum-i*o.network.tier
    let wet=0,steam=0,roof=0
    for(let x=-150;x<=150;x+=7)for(let z=-150;z<=150;z+=7){
      const at=h=>inspectOcean(o,x,y+h,o.centre[1]+z)
      const b=at(-.001),a=at(5)
      if(b.material==='water')wet++
      if(a.steam>0){
        assert.equal(a.material,'air')
        assert.ok(at(0).space>0)
        assert.ok(a.thermal>.49)
        if(i>0){
          if(at(124).material==='mycelium')roof++
          else{
            // A winding drain can pass over a different pool farther below.
            const {sx,sz}=hydrology(o,124-i*o.network.tier)
            assert.ok(Math.hypot(x-sx,o.centre[1]+z-sz)<55)
          }
        }
        steam++
      }
      if(i===0&&matSurface(o,x,o.centre[1]+z)!==null)assert.ok(at(75).space>0)
    }
    if(i>0)assert.ok(roof>.7*steam)
    assert.ok(wet>40&&steam>15,'tier '+i)
  }
})

test('signed volume matches adjacent bricks and all inspection poses are in air',async()=>{
  const {ocean:o}=await checkpoint()
  const [x,z]=o.centre
  const brick=c=>bakeVolume({...o,centre:c},56,8)
  const a=brick([x,z]),b=brick([x+112,z])
  const decode=async v=>(await import('node:zlib')).gunzipSync(Buffer.from(v.brick,'base64'))
  const A=await decode(a),B=await decode(b)
  for(let i=0;i<A.length;i+=a.size)assert.equal(A[i+a.size-1],B[i])
  for(const [u,h,v] of [[0,432,114],[147,14,-171],[-28,-1528,-64],[-32,99,-45],[119,17,166]]){
    assert.equal(inspectOcean(o,u+x,o.datum+h,v+z).material,'air')
  }
})
