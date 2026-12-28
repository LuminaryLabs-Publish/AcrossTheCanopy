import {createInterface} from 'node:readline'
import {call,spec} from '../app/runtime.mjs'
const descriptions=[
 'Read the engine pin, revision and routing decision.',
 'Find intent, gaps and recent decisions by topic.',
 'Explain a system, references, providers and current shortcomings.',
 'Trace registered game producers and direct consumers.',
 'Retrieve criteria for overhead, oblique and flight captures.',
 'Compare current build and recorded observations with target criteria.',
 'Order implementation files and checks for a goal.',
 'Inspect a producer or set run=true to build and replay the game graph and inspect its asset.',
 'List tests or set run=true to execute the selected regression suite.',
 'Inspect view criteria or set run=true to capture the local preview opening.',
 'Read performance evidence or run a local readback or hardware probe.',
 'Trace log and contract failures to related files.',
 'Read recent production decisions.',
 'Preview gaps. Supply entry to append an authorized decision once.',
 'Evaluate readiness and return open gates without publishing.'
]
const list=spec.tools.map((id,i)=>{
 const properties={query:{type:'string',maxLength:1500}}
 if(['factory','dependencies'].includes(id))properties.factory={type:'string',pattern:'^[A-Za-z0-9]+$'}
 if(['factory','capture','profile','validate'].includes(id))properties.run={type:'boolean'}
 if(id==='diagnose')properties.log={type:'string',maxLength:4000}
 if(id==='profile')properties.mode={type:'string',enum:['readback','probe']}
 if(id==='reconcile')properties.entry={type:'object',additionalProperties:false,required:spec.required,
  properties:Object.fromEntries(spec.required.map(k=>[k,{type:'string',minLength:1,maxLength:1500}]))}
 return {name:'canopy.'+id,description:descriptions[i],inputSchema:{type:'object',properties,additionalProperties:false}}
})
const reply=value=>process.stdout.write(JSON.stringify({jsonrpc:'2.0',...value})+'\n')
for await(const line of createInterface({input:process.stdin})){
 let id=null
 try{
  const msg=JSON.parse(line)
  if(msg.id===undefined)continue
  id=msg.id
  const p=msg.params??{}
  if(msg.method==='initialize'){
   const versions=['2025-11-25','2025-06-18','2025-03-26','2024-11-05']
   reply({id,result:{protocolVersion:versions.includes(p.protocolVersion)?p.protocolVersion:versions[0],
     capabilities:{tools:{}},serverInfo:{name:'across-the-canopy-kit',version:spec.version}}})
  }else if(msg.method==='ping')reply({id,result:{}})
  else if(msg.method==='tools/list')reply({id,result:{tools:list}})
  else if(msg.method==='tools/call'){
   const tool=list.find(t=>t.name===p.name),args=p.arguments??{}
   if(!tool||Object.keys(args).some(k=>!Object.hasOwn(tool.inputSchema.properties,k))||
      (args.mode&&!['probe','readback'].includes(args.mode)))throw Error('Invalid tool or parameters')
   const result=await call(tool.name.slice(7),args)
   reply({id,result:{content:[{type:'text',text:JSON.stringify(result)}],isError:result.evidence?.results?.passed===false}})
  }else reply({id,error:{code:-32601,message:'Method not found'}})
 }catch(e){reply({id,error:{code:id===null?-32700:-32602,message:e.message}})}
}
