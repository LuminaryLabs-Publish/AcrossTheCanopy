import {readFileSync} from 'node:fs'
import {join} from 'node:path'
import {spawn} from 'node:child_process'
import {base,hash,sha,storeAt,local} from './store.mjs'
import {index,names,policy,select,affected,prerequisites,sequence,stamp} from './sequence.mjs'

const modules={WorldInspector:'inspector',SimulationLab:'simulation',VisualLab:'visual',PerformanceLab:'performance'}
const shared=['sequence','quality','store','audits','runtime'].map(f=>sha(readFileSync(join(base,'app',f+'.mjs'))))
const nodeStamp=k=>{
  const pair=local('factories/'+index[k].workflow+'.nexus').steps.filter(s=>s.id===k||s.id===k+'Gate')
  return hash([index[k],pair,stamp(k),shared,policy])
}
const brief=k=>({node:k,...Object.fromEntries(['workflow','skill','factory','needs'].map(p=>[p,index[k][p]]))})
const compact=r=>({node:r.node,status:r.status,reason:r.reason})
const fail=x=>x?.status!=='passed'
const hints={hardware:'Collect display timings with the hardware protocol',visual:'Compare matched images and record a human decision'}
const tools=['inspect','plan','dependencies','diagnose','factory','validate','capture','profile','compare','release']
const writes=['factory','validate','capture','profile']
export const supported=tools
export const schema={
  audit:{type:'boolean'},workflow:{type:'string',enum:[...new Set(names.map(k=>index[k].workflow))]},
  node:{type:'string',enum:['all',...names]},checkpoint:{type:'string',pattern:'^[a-f0-9]{64}$'},
  retry:{type:'boolean'},stage:{type:'string',enum:['FungalOcean','Root','Trunk','WoodStructure','WoodDecay',
    'WoodCollapse','WoodRenewal','WoodValidation','PlanetHistory','TreeBlueprint','Vegetation','TreeSection','WorldBuild']},
  seed:{type:'integer',minimum:0,maximum:4294967295},day:{type:'integer',minimum:0,maximum:1000000},
  scenario:{type:'string',enum:['warning','flying','landed','torn','nursery']},
  address:{type:'array',minItems:3,maxItems:3,items:{type:'integer'}}
}

async function profile(db,id,mode){
  const {withPreview}=await import('./capture.mjs')
  const dir=db.file(id+'/profile/report.json',true)
  await withPreview(url=>new Promise((resolve,reject)=>{
    const args=['scripts/qualify-4k.mjs',url,join(dir,'..')]
    if(mode!=='display')args.push(mode==='probe'?'--probe':'--readback','--forest')
    // Keep targeted retries small. An explicit batch covers the six routes
    // plus Skywell. Only the separate display protocol can qualify hardware.
    const all=mode==='probe'&&process.env.CANOPY_PROBE_ALL==='1'
    const env={...process.env,SMOKE_ROUTE:all?'':'skywell'}
    const p=spawn(process.execPath,args,{cwd:join(base,'..'),env,stdio:['ignore','ignore','pipe']})
    let detail=''
    p.stderr.on('data',x=>{detail=(detail+x).slice(-500)})
    p.once('error',reject)
    p.once('exit',code=>code===0?resolve():reject(Error('Profile failed '+detail)))
  }))
  const record=db.read(id+'/profile/report.json')
  db.write(id+'/profile/report.json',{...record,checkpoint:id})
}

export async function audit(env,task,args,db=storeAt()){
  if(!tools.includes(task)||args.factory!==undefined||args.entry!==undefined)throw Error('Invalid audit request')
  const {run=false,retry=false,query='',workflow,mode}=args
  if(typeof run!=='boolean'||typeof retry!=='boolean'||typeof query!=='string'||query.length>1500||
    (run&&!writes.includes(task))||(retry&&(!run||!args.checkpoint))||
    (mode!==undefined&&(task!=='profile'||!['readback','probe','display'].includes(mode))))throw Error('Invalid audit options')
  if(['node','workflow','stage','scenario','mode','checkpoint'].some(k=>k in args&&typeof args[k]!=='string')||
    ('audit' in args&&typeof args.audit!=='boolean'))throw Error('Invalid route parameters')
  if(args.checkpoint!==undefined&&['seed','stage','address','day','scenario'].some(k=>k in args))throw Error('Checkpoint inputs are immutable')
  const forced={capture:'visual',profile:'hardware',compare:'visual',release:'all'}[task]
  if(forced&&args.node!==undefined&&forced!==args.node)throw Error('Wrong node for '+task)
  let id=args.checkpoint,descriptor,summary={}
  const build=env.build,engine=env.engine
  if(id!==undefined){
    descriptor=db.open(id,build,engine)
    summary=db.read(id+'/summary.json')??{}
  }
  // The summary is a small index. Only open individual reports along
  // the selected dependency path, never the entire evidence directory.
  const current=k=>{
    const s=summary[k]
    return !!s&&s.recipe===nodeStamp(k)&&s.status!=='stale'&&
      index[k].needs.every(n=>s.inputs?.[n]===summary[n]?.identity&&current(n))
  }
  function prior(k){
    if(!current(k))return null
    const row=db.read(id+'/reports/'+k+'.json')
    return row&&hash(row)===summary[k].receipt&&row.checkpoint===id&&row.node===k&&row.status===summary[k].status?row:null
  }
  const failures=()=>names.filter(k=>summary[k]&&fail(summary[k])).map(k=>compact(summary[k]))
  if(task==='diagnose'&&!args.node&&!query&&!workflow)return {checkpoint:id??null,failures:failures()}
  const node=forced??args.node??(!workflow&&!query&&task==='factory'?'checkpoint':undefined)
  const targets=select({node,workflow,query})
  if(!run&&task!=='release'){
    return {checkpoint:id??null,nodes:targets.map(k=>{
      const row=prior(k)
      return {...brief(k),status:row?.status??(summary[k]?'stale':'untested'),reason:row?.reason??summary[k]?.reason??null,
        ...(task==='diagnose'||task==='compare'||task==='profile'?{metrics:row?.metrics??{},checks:row?.checks??{},
          affected:affected([k]).slice(1),next:hints[k]??'Inspect '+index[k].factory+'.nexus and retry '+k}:{}),
        ...(k==='visual'?{criteria:local('references/audit.json').criteria}:{}),...(k==='hardware'?{policy}:{}),
      }
    })}
  }
  if(task==='release'&&!id)return {ready:false,publish:false,open:['No audited checkpoint']}
  if(!id&&!targets.includes('checkpoint'))throw Error('Select WorldBuilder.checkpoint first')
  if(retry&&targets.length!==1)throw Error('Retry one node by name')
  if(retry&&(!summary[targets[0]]||!fail(prior(targets[0]))))throw Error('Retry requires an unresolved node')
  const scope=retry?affected(targets).filter(k=>summary[k]):targets
  const required=prerequisites(scope)
  // A saved checkpoint is a cut in the graph. Reuse only verified parents.
  const cached={},keys=[]
  for(const k of required){
    const item=id&&prior(k)
    if(!scope.includes(k)&&item&&!fail(item)&&index[k].needs.every(n=>cached[n]))cached[k]=item
    else keys.push(k)
  }
  let created
  const observe=async(k,config,job)=>{
    const {results}=job
    const stopped=index[k].needs.find(n=>fail(results[n]??cached[n]))
    if(stopped)return {blocked:'Resolve '+stopped+' first'}
    try{
      if(k==='checkpoint'||k==='replay'){
        if(!descriptor||k==='replay'){
          const {generate}=await import('./builder.mjs')
          const input={...job.recipe,stage:job.stage}
          const fresh=await generate(input,build,engine)
          if(!descriptor){created=fresh;id=fresh.id;descriptor=fresh.descriptor}
          if(fresh.id!==id)throw Error('Production replay differs from '+id)
        }
        return {metrics:{id,seed:descriptor.recipe.seed,stage:descriptor.stage,stages:descriptor.stages.length,
          resources:descriptor.resources,output:descriptor.output},checks:{identity:id===hash(descriptor),
          stage:descriptor.stages.at(-1)===descriptor.stage,verified:descriptor.stage!=='WorldBuild'||descriptor.resources>0}}
      }
      const mod=await import('./'+modules[index[k].workflow]+'.mjs')
      if(k==='visual'||k==='hardware'){
        if(descriptor.stage!=='WorldBuild')return {missing:'Requires a WorldBuild checkpoint'}
        if(task==='capture'&&k==='visual')await (await import('./capture.mjs')).capture(db,id,descriptor)
        if(task==='profile'&&k==='hardware')await profile(db,id,mode)
        return mod[k]({...db,id,descriptor,policy})
      }
      if(!Object.hasOwn(descriptor.slices,k))return {missing:'No '+k+' slice at '+descriptor.stage}
      const data=created?created.data[k]:db.slice(id,descriptor,k)
      return mod[k](data,config,descriptor)
    }catch(e){return {error:String(e.message||e).slice(0,500)}}
  }
  const purpose=task==='release'?'validate':task
  const ticket={task:purpose,query:query||keys.join(' '),revision:build,engine,checkpoint:id??null,targets:keys,
    recipe:descriptor?.recipe??{seed:args.seed??41731,day:args.day??1,address:args.address??[0,0,0],scenario:args.scenario??'warning',size:64},
    stage:descriptor?.stage??args.stage??'WorldBuild',mode:mode??null,
    inputs:Object.fromEntries(Object.keys(cached).map(k=>[k,summary[k].identity]))}
  const session=await sequence(env,keys,ticket,observe)
  const rows=keys.map(k=>({...session.results[k],...brief(k),checkpoint:id??null}))
  const open=rows.filter(fail).map(compact)
  if(task==='release')return {checkpoint:id,ready:!open.length,publish:false,open}
  if(created){
    db.save(created)
    summary=db.read(id+'/summary.json')??{}
  }
  if(id){
    const invalid=affected(rows.filter(fail).map(r=>r.node))
    for(const n of invalid)if(!keys.includes(n)&&summary[n])summary[n]={...summary[n],status:'stale',reason:'Upstream failure'}
    for(const row of rows){
      const k=row.node
      const report={...row,build,engine,lock:session.lock,output:session.output,recipe:nodeStamp(k),
        inputs:Object.fromEntries(index[k].needs.map(n=>[n,summary[n]?.identity??null]))}
      db.write(id+'/reports/'+k+'.json',report)
      const identity=hash([row,report.recipe,report.inputs])
      if(summary[k]&&summary[k].identity!==identity)for(const next of affected([k])){
        if(!keys.includes(next)&&summary[next])summary[next]={...summary[next],status:'stale',reason:'Updated '+k}
      }
      summary[k]={...compact(row),recipe:report.recipe,inputs:report.inputs,identity,receipt:hash(report)}
    }
    db.write(id+'/summary.json',summary)
  }
  return {checkpoint:id??null,executed:keys,reused:Object.keys(cached),passed:!open.length,open,
    ...(keys.length===1?{result:rows[0]}:{summary:rows.map(compact)}),
    evidence:{output:session.output,lock:session.lock,path:id?'.agent/evidence/workflows/'+id:null}}
}
