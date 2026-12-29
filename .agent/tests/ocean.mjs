// Ocean-only proof is separate from the full-game release and Rimwatch gates.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {call} from '../app/runtime.mjs'

const expected=JSON.parse(readFileSync(new URL('../evidence/ocean-checkpoint.json',import.meta.url)))
const factory='FungalOcean'
const result=await call('factory',{factory,run:true})
assert.deepEqual(result.dependencies.errors,[])
assert.ok(result.work.includes('source/production/FungalOcean.nexus'))
const proof=result.evidence.results
assert.ok(proof.passed)
assert.deepEqual(proof.stages,['Planet',factory])
assert.deepEqual(proof.ocean,expected.ocean)
assert.equal(proof.output,expected.output)
assert.equal(proof.patchHash,expected.patchHash)
const checks=await call('validate',{query:'ocean',run:true})
assert.deepEqual(checks.checks,['test/ocean.test.js'])
assert.ok(checks.evidence.results.passed,checks.evidence.results.log)
console.log('FungalOcean verified',proof.stages,proof.patchHash)
console.log('Whole-game drift',checks.drift)

const rooted=await call('factory',{factory:'Root',run:true})
assert.deepEqual(rooted.dependencies.errors,[])
assert.deepEqual(rooted.work,['source/production/Planet.nexus','source/production/FungalOcean.nexus','source/production/Root.nexus'])
const summary=rooted.evidence.results
assert.deepEqual(summary.stages,['Planet','FungalOcean','Root'])
assert.equal(summary.ocean,proof.output)
assert.ok(summary.trees>0&&summary.paths>summary.trees)
const rootChecks=await call('validate',{query:'roots',run:true})
assert.deepEqual(rootChecks.checks,['test/root.test.js'])
assert.ok(rootChecks.evidence.results.passed,rootChecks.evidence.results.log)
console.log('Root verified',summary)
