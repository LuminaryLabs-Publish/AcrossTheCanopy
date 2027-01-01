import {createRequire} from 'node:module'
import {fileURLToPath,pathToFileURL} from 'node:url'
import {join,resolve} from 'node:path'
import {readFileSync as read,readdirSync as ls,existsSync,appendFileSync,lstatSync} from 'node:fs'
import {spawnSync} from 'node:child_process'
import {createHash} from 'node:crypto'
import {buildId} from '../../source/build-id.mjs'

const base=fileURLToPath(new URL('../../',import.meta.url))
const path=p=>join(base,p)
const text=p=>read(path(p),'utf8')
const json=p=>JSON.parse(text(p))
const local=p=>json('.agent/'+p)
export const spec=local('contracts/kit.json')
const lock=json('source/package-lock.json').packages
const dep=json('source/package.json').dependencies.nexusengine
if(!dep.endsWith('#'+spec.pin)||lock[''].dependencies.nexusengine!==dep||
 lock['node_modules/nexusengine'].resolved.split('#')[1]!==spec.pin)throw Error('Monarch pin drift')
const require=createRequire(path('source/package.json'))
const modulePath=require.resolve('nexusengine')
const {createEngine,defineRuntimeKit}=await import(pathToFileURL(modulePath))
const topics=local('knowledge/index.json')
const matched=(q,words)=>words.some(w=>q.includes(w))
function route(query){
 const q=query.toLowerCase()
 const ids=Object.keys(topics).map(id=>[id,topics[id].filter(w=>w==='collapse'?/\bcollapse\b/.test(q):q.includes(w)).length+(q.startsWith(id)?5:0)])
 .filter(([,n])=>n).sort((a,b)=>b[1]-a[1]).slice(0,spec.limit).map(([id])=>id)
 const intent=Object.entries({debug:['debug','error','broken'],validate:['test','validate'],review:['compare','review'],plan:['plan'],implement:['build','implement','fix'],design:['design'],reconcile:['update','record']}).find(([,words])=>matched(q,words))?.[0]??'understand'
 return {intent,topics:ids.length?ids:['architecture']}
}
function history(query,task){
 return text('.agent/spine.jsonl').trim().split(/\r?\n/).filter(row=>task==='spine'||task==='bootstrap'||route(query).topics.some(t=>row.toLowerCase().includes(t))||row.toLowerCase().includes(query.toLowerCase())).slice(-3).map(row=>{
   const entry=JSON.parse(row)
   return row.length<1400?entry:{id:entry.id??entry.goal,excerpt:row.slice(0,900)}
 })
}
function graph(){
 const steps=json('source/production/AcrossTheCanopy.nexus').steps,edges=new Map(),errors=[]
 for(const {id,bind,use} of steps){
   if(!/^[A-Za-z0-9]+$/.test(id)||id!==use||edges.has(id))throw Error('Invalid producer '+id)
   const deps=Object.keys(bind).filter(x=>x!=='job')
   const p='source/production/'+id+'.nexus'
   if(!existsSync(path(p)))errors.push('Missing '+p)
   else {
     const doc=json(p)
     if(doc.id!==id||doc.steps[0].use!=='canopy.'+id||
        Object.keys(doc.inputs).length!==deps.length+1||
        Object.keys(bind).some(k=>!doc.inputs[k]||doc.steps[0].bind[k]!=='input.'+k))errors.push('Port drift '+id)
   }
   for(const key of deps)if(!edges.has(key)||bind[key]!==key+'.asset')errors.push('Broken '+id+'.'+key)
   edges.set(id,deps)
 }
 return {edges,errors}
}
// The title consumes the shared planet, capital and wind without pulling a campaign
// into the menu. Keep its Sequence boundary distinct from the world graph.
const menuNames=new Set(['MainMenu',...Object.keys(json('source/production/menu/MainMenu.nexus').outputs)])
const productPath=id=>'source/production/'+(menuNames.has(id)?'menu/':'')+id+'.nexus'
function inspectMenu(edges,errors){
 const root=json(productPath('MainMenu')),seen=new Set()
 for(const {id,use,bind} of root.steps){
   if(id!==use||seen.has(id)||(!menuNames.has(id)&&!edges.has(id)))throw Error('Invalid title producer '+id)
   const doc=json(productPath(id))
   const deps=[]
   for(const [port,link]of Object.entries(bind)){
     const [from,key]=link.split('.')
     if(!doc.inputs[port]||doc.steps[0].bind[port]!=='input.'+port||
       (port==='job'?link!=='input.job':!seen.has(from)||key!=='asset'))errors.push('Broken title port '+id+'.'+port)
     if(port!=='job')deps.push(from)
   }
   if(doc.id!==id||doc.steps[0].use!=='canopy.'+id||
     Object.keys(doc.inputs).length!==Object.keys(bind).length)errors.push('Title producer drift '+id)
   seen.add(id)
   if(menuNames.has(id))edges.set(id,[...new Set(deps)])
 }
 edges.set('MainMenu',Object.keys(root.outputs))
}
function inspect(selected,extra){
 const {edges,errors}=graph()
 const wanted=new Set(selected.flatMap(k=>k.factories))
 if(extra)wanted.add(extra)
 if([...wanted].some(id=>menuNames.has(id)))inspectMenu(edges,errors)
 for(const id of wanted)if(!edges.has(id))errors.push('Unbound '+id)
 const files=[...new Set(selected.flatMap(k=>[k.source,...k.files]))]
 for(const file of files)if(!existsSync(path(file)))errors.push('Missing '+file)
 const producers=[...edges].filter(([id])=>wanted.has(id)).map(([id,inputs])=>({
  id,inputs,consumers:[...edges].filter(([,list])=>list.includes(id)).map(([key])=>key)
 }))
 return {files,producers,errors}
}
const execute=(args,cwd='source')=>{
 const result=spawnSync(process.execPath,args,{cwd:path(cwd),env:{...process.env,SMOKE_ROUTE:'skywell'},encoding:'utf8',timeout:300000,maxBuffer:4e6})
 return {args,passed:result.status===0,log:(result.stdout+result.stderr+String(result.error??'')).slice(-1600)}
}
const sha=data=>createHash('sha256').update(data).digest('hex')
const steps={
 Bootstrap:s=>({version:spec.version,engine:spec.pin,task:s.task,revision:s.revision}),
 Router:s=>({route:s.targets?{intent:s.task,nodes:s.targets}:route(s.query)}),
 Inventory:s=>({inventory:{gameFactories:json('source/production/AcrossTheCanopy.nexus').steps.length,
   spines:ls(path('.agent/spines')).length,skills:spec.skills.length}}),
 Knowledge:s=>({knowledge:s.route.topics.map(id=>local('knowledge/'+id+'.json'))}),
 Context:s=>({decisions:s.history}),
 DependencyGraph:s=>({dependencies:inspect(s.knowledge,s.factory)}),
 Reference:s=>({reference:s.route.topics.some(t=>['world','rendering','ecology'].includes(t))||s.task==='references'?local('references/canopy.json'):null}),
 Requirements:s=>({goals:s.knowledge.map(k=>k.intent)}),
 Planning:s=>({plan:s.knowledge.map(k=>k.action)}),
 Implementation:s=>({work:s.dependencies.producers.map(p=>productPath(p.id)),checks:[...new Set(s.knowledge.map(k=>k.test))]}),
 Validation:s=>({drift:[...s.dependencies.errors,...s.checks.filter(p=>!existsSync(path('source/'+p))).map(p=>'Missing '+p),
   ...(s.revision===s.baseline?[]:['Game changed since Rimwatch evidence']),
   ...s.knowledge.filter(k=>k.version!==1||!k.intent||!k.action).map(k=>'Invalid knowledge '+k.id)]}),
 VisualReview:s=>({review:s.reference?{views:s.reference.views,observations:s.knowledge.map(k=>k.gap),status:'needs visual review'}:null}),
 Performance:s=>({performance:{target:'native 3840x2160 at 60 FPS',proof:s.performanceProof}}),
 Diagnostics:s=>({issues:[...s.drift,...(s.result?.passed===false?[s.result.log]:[]),...(s.log?[s.log]:[])]}),
 Reconciliation:s=>({next:s.issues.length?'Inspect producer, repair and repeat checks':'Review remaining gaps and record evidence',pending:s.entry??null}),
 Evidence:s=>({evidence:{source:'.agent/evidence/rimwatch.json',current:s.baseline===s.revision,results:s.result??null}}),
 Release:s=>{
   const open=[...s.issues,'Select a verified 0.2.0 checkpoint for release']
   if(!s.visualApproved)open.push('Visual approval')
   if(!s.performanceProof.hardware||!s.performanceProof.accepted||!(s.performanceProof.fps>=60))open.push('Sustained hardware qualification')
   return {ready:open.length===0,open,publish:false}
 }
}
const root=local('app/AcrossTheCanopyKit.nexus')
function legacy(){
  const docs=new Map()
  for(const id of spec.routes){
   const doc=local((['Router','Bootstrap'].includes(id)?'app/':'factories/')+id+'.nexus')
   if(doc.id!==id||!steps[id]&&id!=='AcrossTheCanopyKit')throw Error('Invalid document '+id)
   docs.set(id,doc)
  }
  if(JSON.stringify(root.steps.map(x=>x.use))!==JSON.stringify(spec.routes))throw Error('Kit sequence drift')
  const engine=createEngine({sequence:{resolve:id=>docs.get(id)}})
  engine.installKit(defineRuntimeKit({id:'across-canopy-kit',operations:spec.routes.map(id=>({
   id:'kit.'+id,version:'1',revision:sha(text('.agent/app/runtime.mjs')),inputs:{job:'object'},outputs:{asset:'object'},
   execute:({job})=>({asset:{...job,...steps[id](job)}})
  }))}))
  return engine.n.sequence
}
let generalSequence
async function run(job){
 const seq=generalSequence??=legacy()
 const inputs={job},lint=seq.lint(root,{inputs})
 if(!lint.ok)throw Error(JSON.stringify(lint.diagnostics))
 return (await seq.run(root,inputs,{record:true,lock:seq.prepare(root).lock})).outputs.asset
}
export function auditEnvironment(){
 return {root,steps,createEngine,defineRuntimeKit,engine:spec.pin,build:buildId(),revision:sha(text('.agent/app/runtime.mjs'))}
}
export async function call(task,args={}){
 if(!args||typeof args!=='object'||Array.isArray(args)||!spec.tools.includes(task))throw Error('Unknown tool')
 if(args.audit===true||['node','workflow','checkpoint','retry','stage','seed','day','address','scenario'].some(k=>k in args)){
   const {audit}=await import('./audits.mjs')
   return audit(auditEnvironment(),task,args)
 }
 if(args.mode!==undefined&&!['readback','probe'].includes(args.mode))throw Error('Display qualification requires a checkpoint')
 const {query=({profile:'performance',capture:'skywell',compare:'skywell',references:'skywell',factory:menuNames.has(args.factory)?'mainmenu':args.factory==='PlanetHistory'?'planetary':args.factory?.startsWith('Wood')?'wood':args.factory==='FungalOcean'?'ocean':args.factory==='Root'?'roots':args.factory==='Trunk'?'trunks':'forest',release:'performance'})[task]??task,factory,entry,log,run:perform=false,mode}=args
 if(typeof query!=='string'||query.length>1500||typeof perform!=='boolean'||(log!==undefined&&(typeof log!=='string'||log.length>4000)))throw Error('Invalid request')
 if(factory!==undefined&&(typeof factory!=='string'||!/^[A-Za-z0-9]+$/.test(factory)))throw Error('Invalid factory')
 if(entry!==undefined&&(task!=='reconcile'||!entry||spec.required.some(k=>typeof entry[k]!=='string'||!entry[k].trim()||entry[k].length>1500)||Object.keys(entry).length!==spec.required.length))throw Error('Invalid decision')
 const proof=local('evidence/rimwatch.json')
 const job={task,query,history:history(query,task),revision:buildId(),baseline:proof.build,visualApproved:proof.visualApproved===true,performanceProof:proof.native4k,...(factory?{factory}:{}),...(entry?{entry}:{}),...(log?{log}:{})}
 let s=await run(job)
 if(perform){
   if(s.dependencies.errors.length)throw Error(s.dependencies.errors.join(', '))
   let result
   if(task==='validate')result=execute(['--test',...s.checks])
   else if(task==='factory'){
     const id=factory??'Forest'
     if(menuNames.has(id)){
       const {replayMenu}=await import('../../source/production/menu/index.mjs')
       const scene=await replayMenu()
       const target=id==='MainMenu'?scene:scene[id]
       if(!target)throw Error('Missing menu output '+id)
       result={passed:true,id,keys:Object.keys(target),place:scene.MenuInterface.place,digest:sha(JSON.stringify(target))}
     }else if(id==='PlanetHistory'){
       const {producePass}=await import('../../scripts/planet.mjs')
       const step=Number(args.step??json('source/production/PlanetHistory.nexus').steps[0].config.stop)
       const result0=await producePass(step,args.output===true)
       result={passed:true,id,step,summary:result0.stats,digest:result0.digest}
     }else if(id.startsWith('Wood')){
       const {worldFactory}=await import('../../source/production/world.mjs')
       const run=await worldFactory().wood(id,local('evidence/ocean-checkpoint.json').input)
       const expected=local('evidence/trunk.json')
       if(run.assets.Trunk.seed!==expected.seed)throw Error('Trunk fixture drift')
       result={passed:true,id,stages:run.stages,summary:run.wood.summary,output:run.receipt.output}
     }else if(id==='FungalOcean'){
       const {checkpoint}=await import('../../scripts/ocean.mjs')
       result={passed:true,id,...await checkpoint()}
     }else if(id==='Trunk'){
       const {rootCheckpoint}=await import('../../scripts/ocean.mjs')
       const {trunkCheckpoint}=await import('../../scripts/trunk.mjs')
       const root=await rootCheckpoint(local('evidence/ocean-checkpoint.json'))
       if(root.output!==local('evidence/ocean.json').roots.output)throw Error('Root evidence drift')
       const {stages,trunks,output}=await trunkCheckpoint(root)
       result={passed:true,id,stages,output,root:root.output,trees:trunks.trees.length,years:trunks.years}
     }else if(id==='Root'){
       const {rootCheckpoint}=await import('../../scripts/ocean.mjs')
       const {parent,stages,roots,output}=await rootCheckpoint(local('evidence/ocean-checkpoint.json'))
       result={passed:true,id,stages,output,ocean:parent.output,trees:roots.trees.length,paths:roots.paths.length}
     }else{
       const {worldFactory}=await import('../../source/production/world.mjs')
       const runner=worldFactory()
       runner.preflight({size:64})
       const {world}=await runner.build({size:64})
       if(!Object.hasOwn(world.assets,id))throw Error('Unknown production asset')
       result={passed:true,id,resources:world.validation.verified,keys:Object.keys(world.assets[id])}
     }
   }else if(task==='capture')result=execute(['scripts/capture-rimwatch.mjs','http://127.0.0.1:4173/','.agent/evidence/capture','opening'],'.')
   else if(task==='profile')result=execute(['scripts/qualify-4k.mjs','http://127.0.0.1:4173/','.agent/evidence/profile',mode==='probe'?'--probe':'--readback','--forest'],'.')
   else throw Error('Unsupported execution')
   s=await run({...job,result})
 }
 if(entry!==undefined){
   const p=path('.agent/spine.jsonl')
   if(!lstatSync(p).isFile())throw Error('Unsafe spine')
   const record={id:'kit-'+sha(JSON.stringify([s.revision,entry])).slice(0,20),build:s.revision,...entry}
   const prior=read(p,'utf8')
   if(!prior.includes(record.id))appendFileSync(p,(prior.endsWith('\n')?'':'\n')+JSON.stringify(record)+'\n')
   return record
 }
 const fields={bootstrap:'version engine revision inventory route decisions',search:'route knowledge decisions',inspect:'route knowledge dependencies reference drift',dependencies:'dependencies work',references:'reference',compare:'review drift knowledge evidence',plan:'goals plan dependencies work checks review next',factory:'work dependencies evidence',validate:'checks drift evidence',capture:'reference evidence',profile:'performance evidence',diagnose:'issues dependencies next',spine:'decisions',reconcile:'issues pending next',release:'ready open publish evidence'}
 return Object.fromEntries(fields[task].split(' ').map(k=>[k,s[k]]))
}
if(process.argv[1]===fileURLToPath(import.meta.url))console.log(JSON.stringify(await call(process.argv[2]??'bootstrap',JSON.parse(process.argv[3]??'{}')),null,2))
