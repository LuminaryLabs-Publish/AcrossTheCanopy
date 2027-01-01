import assert from 'node:assert/strict'
import {mkdtempSync,readFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {pathToFileURL} from 'node:url'
import {audit} from '../app/audits.mjs'
import {grade} from '../app/quality.mjs'
import {hash,storeAt,base,local} from '../app/store.mjs'
import {index,names,select,workflows,policy} from '../app/sequence.mjs'

export async function exercise(env){
  const dir=mkdtempSync(join(tmpdir(),'canopy-audit-'))
  const db=storeAt(dir),spec=local('contracts/kit.json')
  const run=(args,task='validate')=>audit(env,task,{run:true,...args},db)
  const see=(args,task='diagnose')=>audit(env,task,args,db)
  const before=hash(readFileSync(join(base,'spine.jsonl'),'utf8'))
  assert.equal(workflows.length,5)
  assert.equal(names.length,13)
  for(const [k,entry] of Object.entries(index)){
    assert.ok(spec.skills.includes(entry.skill))
    assert.equal(local('../source/production/'+entry.factory+'.nexus').id,entry.factory)
    assert.deepEqual(select({node:k}),[k])
  }
  assert.deepEqual(select({query:'audit tree supports'}),['structure'])
  assert.deepEqual(select({query:'review shader materials'}),['shading'])
  assert.deepEqual(select({query:'low fps'}),['hardware'])
  await assert.rejects(see({node:'__proto__'}))
  await assert.rejects(see({checkpoint:'../untrusted'}))
  await assert.rejects(run({node:'structure'}))
  assert.equal((await run({node:'checkpoint',stage:'bad'})).passed,false)
  const small=await run({node:'checkpoint',stage:'FungalOcean',seed:41731,address:[0,0,-18]},'factory')
  assert.ok(small.passed,JSON.stringify(small))
  assert.equal(small.result.metrics.stages,2)
  assert.equal(small.result.metrics.output,local('evidence/ocean-checkpoint.json').output)
  assert.ok((await run({node:'replay',checkpoint:small.checkpoint})).passed)
  assert.equal((await run({node:'ecology',checkpoint:small.checkpoint})).result.status,'unverified')
  const all=await run({node:'all',seed:41731})
  assert.deepEqual(all.executed,names)
  assert.deepEqual(all.open.map(r=>[r.node,r.status]),[['visual','unverified'],['hardware','unverified']],JSON.stringify(all.open))
  const {checkpoint}=all
  const get=k=>db.read(checkpoint+'/reports/'+k+'.json')
  assert.ok(get('checkpoint').metrics.resources>0)
  assert.equal(get('checkpoint').metrics.stages,59)
  assert.equal(get('streaming').metrics.missed,0)
  assert.equal(get('structure').metrics.broken.length,0)
  console.log('WorldBuild',get('checkpoint').metrics.output,'stages',get('checkpoint').metrics.stages,'resources',get('checkpoint').metrics.resources)
  const untouched=['checkpoint','replay','shading','foliage','streaming','collapse','visual','hardware']
  const prior=untouched.map(k=>hash(get(k)))
  const facts=checkpoint+'/facts/structure.json',original=db.read(facts)
  db.write(facts,{...original,decks:[]})
  const bad=await run({checkpoint,node:'structure'})
  assert.deepEqual(bad.executed,['structure'])
  assert.match(bad.open[0].reason,/corrupt checkpoint slice/)
  const failed=(await see({checkpoint})).failures
  assert.deepEqual(failed.filter(f=>f.status==='stale').map(f=>f.node),['economy','wind','fire'])
  const shot=await see({checkpoint,node:'structure'})
  assert.equal(shot.nodes.length,1)
  assert.equal(shot.nodes[0].factory,'Settlement')
  const stillBad=await run({checkpoint,node:'structure',retry:true})
  assert.equal(stillBad.open.filter(r=>r.status==='blocked').length,3)
  db.write(facts,original)
  const repaired=await run({checkpoint,node:'structure',retry:true})
  assert.deepEqual(repaired.executed,['structure','economy','wind','fire'])
  assert.deepEqual(repaired.reused,['checkpoint','ecology'])
  assert.equal(repaired.passed,true)
  assert.deepEqual(untouched.map(k=>hash(get(k))),prior)
  await assert.rejects(run({checkpoint,node:'structure',retry:true}))
  console.log('Recovered',repaired.executed.join(','),'preserved',untouched.length,'unrelated receipts')
  const isolated=await run({node:'checkpoint',seed:41731},'factory')
  assert.equal(isolated.checkpoint,checkpoint)
  const old=await run({checkpoint,node:'hardware'})
  assert.equal(old.passed,false)
  const report={build:env.build,engine:env.engine,checkpoint,pass:true,complete:true,offscreenGPU:true,runs:[]}
  db.write(checkpoint+'/profile/report.json',report)
  assert.equal((await run({checkpoint,node:'hardware',retry:true})).result.status,'unverified')
  db.write(checkpoint+'/profile/report.json',{...report,build:'old'})
  assert.equal((await run({checkpoint,node:'hardware'})).result.status,'failed')
  db.write(checkpoint+'/review.json',{approved:true})
  assert.equal((await run({checkpoint,node:'visual'})).result.status,'unverified')
  assert.equal((await see({checkpoint},'release')).ready,false)
  assert.equal(grade({node:'empty'},policy).status,'failed')
  const fixture={native:true,physical:true,resolution:'3840x2160',runs:19,fps:60,low:55,gpu:16,upload:4096,heapGrowth:0,stalls:0,endurance:1800}
  for(const change of [{physical:false},{fps:59},{low:54},{gpu:17},{stalls:1},{resolution:'1280x720'},{runs:18},{endurance:120},{upload:4194305},{heapGrowth:134217729}]){
    assert.equal(grade({node:'hardware',metrics:{...fixture,...change}},policy).status,'failed')
  }
  const descriptor=db.read(checkpoint+'/checkpoint.json')
  db.write(checkpoint+'/checkpoint.json',{...descriptor,build:'tamper'})
  await assert.rejects(see({checkpoint,node:'fire'}),/modified/)
  assert.equal(before,hash(readFileSync(join(base,'spine.jsonl'),'utf8')))
  console.log('Passed 5 workflows, 13 nodes, isolated recovery, missing evidence, gate failures and immutable checkpoints')
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const {auditEnvironment}=await import('../app/runtime.mjs')
  await exercise(auditEnvironment())
}
