import assert from 'node:assert/strict'
import {spawnSync} from 'node:child_process'
import {readFileSync,readdirSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
const base=fileURLToPath(new URL('../',import.meta.url))
const read=k=>readFileSync(base+k,'utf8').replaceAll('\r\n','\n')
const spec=JSON.parse(read('contracts/kit.json'))
const plugin=JSON.parse(read('.codex-plugin/plugin.json'))
const mcp=JSON.parse(read(plugin.mcpServers)).mcpServers.canopy
assert.equal(plugin.version,spec.version)
const inventory=Object.keys(JSON.parse(read('contracts/audits.json')))
const factories=[...spec.routes.slice(2),'QualityContract','WorldBuilder','WorldInspector','SimulationLab','VisualLab','PerformanceLab']
assert.deepEqual(readdirSync(base+'factories').sort(),factories.map(f=>f+'.nexus').sort())
assert.equal(inventory.length,13)
assert.equal(readdirSync(base+plugin.skills).length,19)
const requests=[{method:'initialize',params:{protocolVersion:'2025-06-18'}},{method:'tools/list'}]
function add(task,args){
 requests.push({method:'tools/call',params:{name:'canopy.'+task,arguments:args}})
 return requests.length-1
}
const probe=spec.tools.map(t=>add(t,{query:'Explain Skywell'}))
const routes=spec.skills.map(id=>{
 const body=read('skills/'+id+'/SKILL.md')
 assert.ok(body.startsWith('---\nname: canopy-'+id+'\ndescription: '))
 const tool=body.match(/Call .canopy\.([a-z]+)/)[1]
 return add(tool,{query:id})
})
const targeted=add('inspect',{audit:true,query:'inspect fire'})
const wrongNode=add('validate',{node:'invalid',run:true})
const wrongId=add('diagnose',{checkpoint:'../bad'})
const previewDisplay=add('profile',{mode:'display',run:false,audit:true})
const wrongDisplay=add('profile',{mode:'display',run:true})
const invalid=add('reconcile',{entry:{goal:'incomplete'}})
const bad=add('release',{run:true})
const drift=add('dependencies',{factory:'MissingProducer'})
const build=add('factory',{run:true,factory:'Forest'})
const tests=add('validate',{run:true,query:'skywell'})
const before=read('spine.jsonl')
const proc=spawnSync(mcp.command,mcp.args,{cwd:base+'../source',input:requests.map((r,id)=>JSON.stringify({id,jsonrpc:'2.0',...r})).join('\n')+'\n',encoding:'utf8',timeout:180000,maxBuffer:1e7})
assert.equal(proc.status,0,proc.stderr)
const lines=proc.stdout.trim().split('\n').map(x=>JSON.parse(x))
assert.equal(lines.length,requests.length)
assert.equal(lines[0].result.serverInfo.version,spec.version)
assert.deepEqual(lines[1].result.tools.map(t=>t.name),spec.tools.map(t=>'canopy.'+t))
const get=i=>{
 assert.ok(lines[i].result,JSON.stringify(lines[i]))
 return JSON.parse(lines[i].result.content[0].text)
}
for(const id of [...probe,...routes])get(id)
assert.ok(lines[invalid].error&&lines[bad].error)
assert.ok(get(drift).dependencies.errors.includes('Unbound MissingProducer'))
assert.equal(read('spine.jsonl'),before)
const sky=get(probe[2])
assert.deepEqual(sky.drift,get(probe[0]).revision===JSON.parse(read('evidence/rimwatch.json')).build?[]:['Game changed since Rimwatch evidence'])
assert.deepEqual(get(targeted).nodes.map(x=>x.node),['fire'])
assert.equal(get(previewDisplay).nodes[0].node,'hardware')
assert.ok([wrongNode,wrongId,wrongDisplay].every(i=>lines[i].error))
assert.deepEqual(lines[1].result.tools.find(t=>t.name==='canopy.validate').inputSchema.properties.node.enum,['all',...inventory])
assert.equal(sky.knowledge.length,3)
assert.ok(sky.reference.views.overhead&&sky.knowledge.some(k=>k.gap.includes('trunk')))
for(const id of ['Forest','Skywell','Vegetation','LOD'])assert.ok(sky.dependencies.producers.some(p=>p.id===id))
assert.equal(get(probe.at(-1)).ready,false)
for(const id of [build,tests]){
 const r=get(id).evidence.results
 assert.ok(r.passed,JSON.stringify(r))
 console.log(r.id??r.args,r.resources??r.log.slice(-125))
}
console.log('Passed plugin launch, 19 skill routes, 15 tools, selective Skywell retrieval, invalid requests, dependency drift and release checks')
