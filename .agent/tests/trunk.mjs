import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {call} from '../app/runtime.mjs'
const proof=JSON.parse(readFileSync(new URL('../evidence/trunk.json',import.meta.url)))
const run=await call('factory',{factory:'Trunk',run:true})
const stages=['Planet','FungalOcean','Root','Trunk']
assert.deepEqual(run.dependencies.errors,[])
assert.deepEqual(run.work,stages.map(id=>'source/production/'+id+'.nexus'))
const r=run.evidence.results
assert.ok(r.passed)
assert.deepEqual(r.stages,stages)
assert.equal(r.root,proof.parent.output)
assert.equal(r.output,proof.output)
assert.equal(r.trees,proof.count)
assert.deepEqual(r.years,proof.years)
const checks=await call('validate',{query:'trunks',run:true})
assert.deepEqual(checks.checks,['test/trunk.test.js'])
assert.ok(checks.evidence.results.passed,checks.evidence.results.log)
console.log('Trunk verified',r.stages,r.output,r.years)
console.log('Whole-game drift',checks.drift)
