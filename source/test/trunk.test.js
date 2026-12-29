import test from 'node:test'
import assert from 'node:assert/strict'
import {loadDocuments} from '../production/runtime.mjs'
import {worldFactory} from '../production/world.mjs'
import {trunks,obstacle,floorAt} from '../src/living/trunk.js'
import {trunkLine,trunkAt} from '../src/living/trunk-time.js'
import {rootCheckpoint} from '../../scripts/ocean.mjs'
import {trunkCheckpoint} from '../../scripts/trunk.mjs'

const home={seed:41731,address:[0,0,-18]}
const cfg=loadDocuments().get('Trunk').steps[0].config
test('Only the fourth production step consumes the same saved ocean and roots',async()=>{
  const parent=await rootCheckpoint(home)
  const first=await trunkCheckpoint(parent)
  assert.deepEqual(first.stages,['Planet','FungalOcean','Root','Trunk'])
  assert.deepEqual(first.parent,parent)
  const replay=JSON.parse(JSON.stringify(first))
  assert.deepEqual(await trunkCheckpoint(replay),first)
  replay.trunks.trees[0].height++
  await assert.rejects(trunkCheckpoint(replay),/mismatch/)
  replay.parent.roots.trees[0].radius++
  await assert.rejects(trunkCheckpoint(replay),/mismatch/)
  await assert.rejects(trunkCheckpoint(parent.parent),/saved Root/)
})

test('Recipe settings are live and the Root port must bind the correct producer',async()=>{
  const docs=loadDocuments(),op=docs.get('Trunk').steps[0]
  op.config.spread=0
  assert.throws(()=>worldFactory(docs).preflight(home),/trunk life cycle/)
  op.config.spread=4
  op.config.heightLimit=185
  const partial=await worldFactory(docs).trunks(home)
  assert.ok(partial.trunks.trees.every(t=>t.height<=185))
  docs.get('AcrossTheCanopy').steps[3].bind.Root='Planet.asset'
  await assert.rejects(worldFactory(docs).trunks(home),/Unresolved input/)
})

test('A weaker base or loss of feeder connections changes the host, not the ocean',async()=>{
  const {ocean,roots}=await worldFactory().roots(home)
  const host=roots.trees[0]
  const one={...roots,trees:[host],paths:roots.paths.filter(p=>p.host===host.id)}
  const build=Root=>trunks({Root,FungalOcean:ocean,job:home},cfg).trees
  const original=JSON.stringify(one),[a]=build(one)
  const [weak]=build({...one,trees:[{...host,habitat:{...host.habitat,support:.35}}]})
  assert.equal(a.host,weak.host)
  assert.ok(a.height>weak.height&&a.radius>weak.radius)
  assert.ok(a.death>weak.death)
  assert.deepEqual(build({...one,paths:one.paths.filter(p=>!['feeder','uptake'].includes(p.kind))}),[])
  assert.equal(JSON.stringify(one),original)
  const dry=await worldFactory().trunks({...home,ocean:{supply:0}})
  assert.deepEqual(dry.trunks.trees,[])
  assert.ok(Object.values(dry.trunks.years).every(Number.isFinite))
})

test('The same rigid stem ages, dies, falls, stacks and is colonised in order',async()=>{
  const {trunks:stand,roots,ocean}=await worldFactory().trunks(home)
  assert.equal(stand.trees.length,roots.trees.length)
  assert.equal(new Set(stand.trees.map(t=>t.host)).size,roots.trees.length)
  const earlier=[],ids=new Set(),levels=new Map()
  for(const t of stand.trees){
    const tap=roots.paths.find(p=>p.host===t.host&&p.kind==='tap')
    assert.deepEqual([t.socket[0],t.socket[2]],[tap.points[0][0],tap.points[0][2]])
    assert.equal(trunkAt(t,0).phase,'root')
    assert.equal(trunkAt(t,t.mature).phase,'standing')
    assert.equal(trunkAt(t,t.death).phase,'dead')
    const middle=trunkAt(t,(t.fall+t.down)/2)
    assert.equal(middle.phase,'falling')
    assert.ok(middle.drop>0&&middle.drop<1)
    assert.equal(trunkAt(t,t.down).phase,'fallen')
    assert.equal(trunkAt(t,stand.years.end).phase,'reclaimed')
    const upright=trunkLine(t,trunkAt(t,t.mature))
    const length=line=>line.slice(1).reduce((v,p,i)=>v+Math.hypot(...p.slice(0,3).map((a,j)=>a-line[i][j])),0)
    const log=obstacle(t)
    assert.ok(Math.abs(length(log.points)-length(upright))<1e-5)
    assert.ok(Math.abs(length(trunkLine(t,middle))-length(upright))<1e-5)
    assert.ok(t.contacts.length>0)
    assert.ok(t.contacts.some(c=>c.gap<.01))
    let level=1
    for(const contact of t.contacts){
      if(['water','mat'].includes(contact.on))continue
      assert.ok(ids.has(contact.on))
      level=Math.max(level,1+levels.get(contact.on))
    }
    levels.set(t.id,level)
    // Independently resample the full centreline at quarter intervals.
    for(let k=1;k<log.points.length;k++){
      const a=log.points[k-1],b=log.points[k]
      for(const u of [.25,.5,.75,1]){
        const [x,y,z,r]=b.map((v,j)=>a[j]+u*(v-a[j]))
        assert.ok(y+.002>=floorAt(ocean,x,z,r,earlier).base)
      }
    }
    const covered=trunkLine(t,trunkAt(t,stand.years.end))
    assert.ok(log.points.every(p=>p[4]===0))
    assert.ok(covered.every(p=>p[4]>.999))
    assert.deepEqual(covered.map(p=>p.slice(0,4)),log.points.map(p=>p.slice(0,4)))
    assert.ok(Math.min(...t.arrival)<Math.max(...t.arrival))
    earlier.push(log)
    ids.add(t.id)
  }
  assert.ok(Math.max(...levels.values())>=3)
})
