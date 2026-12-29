import {local,hash,base,sha} from './store.mjs'
import {readFileSync} from 'node:fs'
import {join} from 'node:path'
import {grade} from './quality.mjs'

export const index=local('contracts/audits.json')
export const names=Object.keys(index)
export const workflows=[...new Set(Object.values(index).map(n=>n.workflow))]
const file=id=>local('factories/'+id+'.nexus')
const ordered=new Set()
for(const [id,node] of Object.entries(index)){
  if(!node.needs.every(k=>ordered.has(k)))throw Error('Missing or forward dependency '+id)
  ordered.add(id)
}
export function select({node,workflow,query=''}){
  if(workflow&&!workflows.includes(workflow))throw Error('Unknown workflow')
  if(node!==undefined){
    if(node==='all'&&!workflow)return names
    if(!Object.hasOwn(index,node)||workflow&&index[node].workflow!==workflow)throw Error('Unknown audit node')
    return [node]
  }
  const list=names.filter(k=>!workflow||index[k].workflow===workflow)
  if(!query&&workflow)return list
  const q=query.toLowerCase()
  const hits=list.flatMap(k=>[k,...index[k].terms].filter(t=>q.includes(t)).map(t=>[k,t.length]))
  if(!hits.length)throw Error('Specify a workflow or audit node')
  return [hits.sort((a,b)=>b[1]-a[1])[0][0]]
}
export function affected(keys){
  const selected=new Set(keys)
  for(const k of names)if(index[k].needs.some(n=>selected.has(n)))selected.add(k)
  return names.filter(k=>selected.has(k))
}
export function prerequisites(keys){
  const selected=new Set(keys)
  for(const k of [...names].reverse())if(selected.has(k))for(const parent of index[k].needs)selected.add(parent)
  return names.filter(k=>selected.has(k))
}
export const contract=file('QualityContract')
export const policy=contract.steps[0].config
const stamps=new Map()
const modules={WorldBuilder:'builder',WorldInspector:'inspector',SimulationLab:'simulation',VisualLab:'visual',PerformanceLab:'performance'}
export function stamp(k){
  if(!stamps.has(k)){
    const path=join(base,'app',modules[index[k].workflow]+'.mjs')
    stamps.set(k,sha(readFileSync(path)))
  }
  return stamps.get(k)
}
// Project the authored sequence to the chosen nodes. Only the incoming job port
// changes at a cut. Monarch still resolves, lints, locks and executes every step.
function project(flow,keys){
  const doc=file(flow)
  if(doc.id!==flow)throw Error('Workflow identity drift')
  const steps=[]
  for(const key of keys){
    const i=doc.steps.findIndex(s=>s.id===key)
    const op=doc.steps[i],gate=doc.steps[i+1]
    if(op?.use!=='audit.'+key||gate?.use!=='QualityContract'||gate.bind.job!==key+'.asset'||
       op.bind.job!==(i?doc.steps[i-1].id+'.asset':'input.job'))throw Error('Broken audit binding '+key)
    steps.push({...op,bind:{job:steps.length?steps.at(-1).id+'.asset':'input.job'}},gate)
  }
  return {...doc,steps,publish:{asset:steps.at(-1).id+'.asset'}}
}
export async function sequence(env,keys,context,observe){
  const {createEngine,defineRuntimeKit,steps,root,revision}=env
  const docs=new Map([['QualityContract',contract]])
  const chain=root.steps.slice(0,2)
  for(const {use} of chain)docs.set(use,local('app/'+use+'.nexus'))
  for(const flow of workflows){
    const subset=keys.filter(k=>index[k].workflow===flow)
    if(!subset.length)continue
    docs.set(flow,project(flow,subset))
    chain.push({id:flow,use:flow,version:'1',bind:{job:chain.at(-1).id+'.asset'}})
  }
  const doc={...root,steps:chain,publish:{asset:chain.at(-1).id+'.asset'}}
  function validate(id,c){
    const ok=a=>Array.isArray(a)&&a.length>0
    if(id==='audit.assess'){
      if(!c.requireHuman||c.version!=='0.2.0'||c.resolution?.join('x')!=='3840x2160'||!(c.fps>=60&&c.low>=55&&c.endurance>=1800&&c.seconds>=120&&c.repeat>=3&&c.routes?.length===6&&c.views?.length>=5&&c.criteria?.length>=6&&c.maxUpload<=4194304&&c.maxTextures<=268435456&&c.maxStalls===0&&c.maxHeapGrowth<=134217728))throw Error('Invalid quality policy')
    }else if(!( {'audit.wind':ok(c.sampleSeconds),'audit.collapse':c.tolerance>0&&c.tolerance<=1e-4,
      'audit.ecology':c.minTrees>=1,'audit.structure':c.minDecks>=1,'audit.shading':ok(c.surfaces),
      'audit.foliage':ok(c.lods),'audit.streaming':ok(c.banks)&&ok(c.latencies)}[id]??!Object.keys(c).length))throw Error('Invalid audit config '+id)
  }
  const provider=(id,execute,version=revision)=>({
    validateConfig:c=>validate(id,c),
    id,version:'1',revision:version,inputs:{job:'object'},outputs:{asset:'object'},
    execute:async({job},run)=>({asset:await execute(job,run.config??{})})
  })
  const engine=createEngine({sequence:{resolve:id=>docs.get(id)}})
  engine.installKit(defineRuntimeKit({id:'canopy-audits',operations:[
    ...['Bootstrap','Router'].map(k=>provider('kit.'+k,job=>({...job,...steps[k](job)}))),
    ...keys.map(k=>provider('audit.'+k,async(job,cfg)=>{
      const pending=await observe(k,cfg,job)
      return {...job,pending:{...pending,node:k}}
    },hash([revision,stamp(k)]))),
    provider('audit.assess',({pending,...job},p)=>{
      const result=grade(pending,p)
      return {...job,results:{...job.results,[result.node]:result}}
    })
  ]}))
  const seq=engine.n.sequence,inputs={job:{...context,results:{}}}
  const lint=seq.lint(doc,{inputs})
  if(!lint.ok)throw Error(JSON.stringify(lint.diagnostics))
  const lock=seq.prepare(doc).lock
  const r=await seq.run(doc,inputs,{record:true,lock})
  return {results:r.outputs.asset.results,output:r.receipt.output,lock:hash(lock)}
}
