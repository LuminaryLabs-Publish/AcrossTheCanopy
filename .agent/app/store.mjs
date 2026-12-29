import {createHash,randomUUID} from 'node:crypto'
import {existsSync,lstatSync,mkdirSync,readFileSync,renameSync,writeFileSync} from 'node:fs'
import {join,resolve,sep} from 'node:path'
import {fileURLToPath} from 'node:url'

export const base=fileURLToPath(new URL('../',import.meta.url))
export const sha=x=>createHash('sha256').update(x).digest('hex')
export const hash=x=>sha(JSON.stringify(x))
export const local=name=>JSON.parse(readFileSync(join(base,name),'utf8'))
export const validId=s=>typeof s==='string'&&/^[a-f0-9]{64}$/.test(s)
export function storeAt(root=join(base,'evidence/workflows')){
  // Path components are fixed names or checked, content-addressed identifiers.
  const file=(name,create=false)=>{
    const target=resolve(root,name)
    if(!target.startsWith(resolve(root)+sep))throw Error('Invalid audit path')
    if(existsSync(join(base,'evidence'))&&lstatSync(join(base,'evidence')).isSymbolicLink())throw Error('Unsafe evidence root')
    let p=root
    for(const part of ['',...name.split('/')]){
      if(part&&!/^[a-zA-Z0-9][a-zA-Z0-9_.-]*$/.test(part))throw Error('Unsafe audit path')
      p=join(p,part)
      if(existsSync(p)&&lstatSync(p).isSymbolicLink())throw Error('Linked audit path')
      if(create&&p!==target&&!existsSync(p))mkdirSync(p,{recursive:true})
    }
    return target
  }
  const bytes=name=>{
    const p=file(name)
    if(!existsSync(p))return null
    const stat=lstatSync(p)
    if(!stat.isFile()||stat.size>256*1024*1024)throw Error('Invalid evidence file '+name)
    return readFileSync(p)
  }
  const read=name=>{
    const b=bytes(name)
    return b===null?null:JSON.parse(b.toString('utf8'))
  }
  const write=(name,value)=>{
    const dest=file(name,true),temp=dest+'.'+randomUUID()
    writeFileSync(temp,JSON.stringify(value)+'\n',{flag:'wx'})
    renameSync(temp,dest)
  }
  function save({id,descriptor,data}){
    if(!validId(id)||hash(descriptor)!==id)throw Error('Invalid checkpoint')
    for(const [key,fact] of Object.entries(data))write(id+'/facts/'+key+'.json',fact)
    write(id+'/checkpoint.json',descriptor)
  }
  function open(id,build,engine){
    if(!validId(id))throw Error('Expected checkpoint digest')
    const d=read(id+'/checkpoint.json')
    if(!d||hash(d)!==id)throw Error('Missing or modified checkpoint')
    if(d.build!==build||d.engine!==engine)throw Error('Stale checkpoint. Regenerate WorldBuilder.checkpoint')
    return d
  }
  function slice(id,d,key){
    if(!Object.hasOwn(d.slices,key))throw Error('Stage '+d.stage+' has no '+key+' data. Build a later checkpoint')
    const value=read(id+'/facts/'+key+'.json')
    if(!value||hash(value)!==d.slices[key])throw Error('Missing or corrupt checkpoint slice '+key)
    return value
  }
  return {file,bytes,read,write,open,save,slice}
}
