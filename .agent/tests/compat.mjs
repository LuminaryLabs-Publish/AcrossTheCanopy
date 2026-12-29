// Redirect imports only in this process. Never replace source/node_modules or its lock.
import {registerHooks,createRequire} from 'node:module'
import {readFileSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
import {join,resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import assert from 'node:assert/strict'
import {local,base} from '../app/store.mjs'

const candidate=local('contracts/kit.json').compatibility
if(!process.argv[2])throw Error('Pass the path of the clean Monarch '+candidate.commit+' checkout')
const dir=resolve(process.argv[2])
const git=(...args)=>execFileSync('git',['-C',dir,...args],{encoding:'utf8'}).trim()
assert.equal(git('rev-parse','HEAD'),candidate.commit)
assert.equal(git('status','--porcelain','--untracked-files=normal'),'','Dirty compatibility checkout')
const pkg=JSON.parse(readFileSync(join(dir,'package.json')))
assert.equal(pkg.name,'nexusengine')
const installed=pathToFileURL(createRequire(join(base,'../source/package.json')).resolve('nexusengine')).href
const target=pathToFileURL(join(dir,pkg.exports['.'])).href
const seen=new Set()
registerHooks({
  resolve(s,ctx,next){
    if(s===installed||s==='nexusengine'||s.startsWith('nexusengine/')){
      const sub=s===installed?'.':'.'+s.slice('nexusengine'.length)
      if(typeof pkg.exports[sub]!=='string')throw Error('No candidate export '+s)
      s=pathToFileURL(join(dir,pkg.exports[sub])).href
      seen.add(ctx.parentURL)
    }
    return next(s,ctx)
  },
  load(url,ctx,next){
    assert.notEqual(url,installed,'Compatibility run fell back to the game pin')
    return next(url,ctx)
  }
})
const {auditEnvironment,call}=await import('../app/runtime.mjs')
const env=auditEnvironment()
assert.equal(env.createEngine,(await import(target)).createEngine)
assert.equal((await call('bootstrap')).version,'0.2.0')
const {exercise}=await import('./workflows.mjs')
await exercise({...env,engine:candidate.commit})
assert.ok([...seen].some(u=>u?.endsWith('/production/runtime.mjs')),'Missing game import')
console.log('Isolated Monarch',candidate.branch,candidate.commit,'package',pkg.version,'checked on both Kit and game sequences')
