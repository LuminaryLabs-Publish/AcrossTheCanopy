// Untimed photographic replay. Keep this separate from PerformanceLab.
// node .agent/tests/tree-repeat.mjs <WorldBuild checkpoint> [concurrent windows]
import {mkdirSync,readFileSync,writeFileSync,existsSync} from 'node:fs'
import {resolve,join} from 'node:path'
import assert from 'node:assert/strict'
import {auditEnvironment} from '../app/runtime.mjs'
import {slot,withPreview} from '../app/capture.mjs'
import {local,storeAt,sha} from '../app/store.mjs'
const ref=local('references/tree-views.json')
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE??'playwright')
const env=auditEnvironment(),db=storeAt(),id=process.argv[2],d=db.open(id,env.build,env.engine)
assert.equal(d.stage,'WorldBuild')
assert.equal(d.recipe.seed,ref.seed)
assert.deepEqual(d.recipe.address,[0,0,0])
assert.equal(d.recipe.day,1)
const start=slot(db.slice(id,d,'capture').start,ref.seed)
const prior=local('evidence/tree-pass01.json').views.hashes
const folder=resolve('evidence/tree-pass02/after')
mkdirSync(folder,{recursive:true})
const queue=ref.rows.slice(),results=[]
const windows=Math.min(3,Math.max(1,Number(process.argv[3])||1))
const photo=async(browser,url,r)=>{
  const {n,pose,first,site}=r
  const file=join(folder,String(n).padStart(2,'0'))
  if(existsSync(file+'.json')&&existsSync(file+'.jpg')){
    const old=JSON.parse(readFileSync(file+'.json'))
    if(old.checkpoint===id&&old.build===d.build&&old.first===first&&old.site===site&&
      old.pose.every((v,i)=>v===pose[i])&&sha(readFileSync(file+'.jpg'))===old.sha)return old
  }
  const [x,y,z,yaw,pitch]=pose
  const page=await browser.newPage({viewport:{width:3840,height:2160},deviceScaleFactor:1})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  try{
    const state=structuredClone(start.state)
    const s=state.passage
    s.yaw=yaw;s.pitch=pitch
    Object.assign(s.pilot,{x,y,z,vx:-12*Math.sin(yaw),vy:-1,vz:-12*Math.cos(yaw),facing:yaw,bank:0,tilt:0})
    await page.addInitScript(({key,saved})=>{
      localStorage.setItem(key,saved)
      const raf=window.requestAnimationFrame.bind(window)
      window.requestAnimationFrame=cb=>raf(()=>cb(0))
    },{key:start.key,saved:JSON.stringify(state)})
    await page.goto(url+'?quality=4k&benchmark=1',{waitUntil:'domcontentloaded'})
    await page.waitForFunction(()=>window.__REGIONS__&&window.__CANOPY_FRAME__?.revision>=4,null,{timeout:90000})
    if(first)await page.keyboard.press('v')
    await page.waitForFunction(expected=>{
      const f=window.__CANOPY_FRAME__
      return f?.resident&&f.revision>=240&&window.__REGIONS__.snapshot().first===expected
    },first,{timeout:150000})
    const row=await page.evaluate(()=>{
      const {p,site,first,yaw,pitch,book}=window.__REGIONS__.snapshot()
      const gl=document.querySelector('.forest-layer').getContext('webgl2'),f=window.__CANOPY_FRAME__
      return {build:window.__CANOPY_BUILD__,position:[p.x,p.y,p.z],first,site:site.id,yaw,pitch,
        day:book.day,gliding:p.gliding,revision:f.revision,triangles:f.triangles,draws:f.draws,
        instances:f.woven,native:f.native&&!f.software&&f.resident,buffer:[gl.drawingBufferWidth,gl.drawingBufferHeight],
        lost:gl.isContextLost(),glError:gl.getError()}
    })
    assert.ok([...row.position,row.yaw,row.pitch].every((v,i)=>Math.abs(v-pose[i])<.0001),'Drift '+JSON.stringify(row))
    assert.ok(row.build===d.build&&row.native&&row.gliding&&!row.lost&&!row.glError&&row.first===first&&
      row.site===site&&row.day===1&&row.buffer[0]===3840&&row.buffer[1]===2160,JSON.stringify(row))
    const jpg=await page.screenshot({scale:'device',type:'jpeg',quality:97,timeout:90000})
    assert.deepEqual(errors,[])
    writeFileSync(file+'.jpg',jpg)
    const result={...r,...row,original:prior[r.n-1],checkpoint:id,bytes:jpg.length,sha:sha(jpg)}
    writeFileSync(file+'.json',JSON.stringify(result,null,2))
    console.log(n,r.label,Math.round(jpg.length/1024)+' KiB')
    return result
  }finally{await page.close()}
}
await withPreview(async url=>{
  const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH,
    args:['--enable-gpu','--disable-software-rasterizer','--mute-audio',...(process.platform==='win32'?['--use-angle=d3d11']:[])]})
  const errors=[]
  try{
    async function work(){
      while(queue.length&&!errors.length){
        const next=queue.shift()
        try{results.push(await photo(browser,url,next))}
        catch(e){errors.push('Frame '+next.n+': '+e.message)}
      }
    }
    await Promise.all(Array.from({length:windows},work))
    if(errors.length)throw Error(errors.join('\n'))
  }finally{await browser.close()}
})
assert.equal(results.length,50)
assert.equal(new Set(results.map(r=>r.sha)).size,50)
writeFileSync(join(folder,'manifest.json'),JSON.stringify({build:d.build,id,rows:results.sort((a,b)=>a.n-b.n)},null,2))
