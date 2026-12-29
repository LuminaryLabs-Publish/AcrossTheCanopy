// Capture the executable local viewer. No fabricated meshes or camera overlays.
import assert from 'node:assert/strict'
import {readFileSync,writeFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {trunkAt} from '../source/src/living/trunk-time.js'
import {digest} from '../source/production/runtime.mjs'
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE??'playwright')
const dir=process.argv[2]??'evidence/trunk'
const width=Number(process.argv[3]||3840),height=Math.round(width*9/16)
const saved=JSON.parse(readFileSync(resolve(dir,'checkpoint.json')))
const {trunks:{trees,years}}=saved
assert.deepEqual(saved.stages,['Planet','FungalOcean','Root','Trunk'])
const browser=await chromium.launch({executablePath:process.env.CHROME_PATH,args:[
 '--enable-gpu','--disable-software-rasterizer',...(process.platform==='win32'?['--use-angle=d3d11']:[])]})
try{
  const page=await browser.newPage({viewport:{width,height}})
  const errors=[]
  page.on('pageerror',e=>{errors.push(e.message);console.error(e.message)})
  await page.goto(pathToFileURL(resolve(dir,'Trunks.html')).href+'#still')
  await page.waitForFunction(()=>document.querySelector('canvas').dataset.ready)
  const gpu=await page.evaluate(()=>{
    const gl=document.querySelector('canvas').getContext('webgl2')
    return [gl.drawingBufferWidth,gl.drawingBufferHeight,gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL)]
  })
  console.log(gpu)
  assert.deepEqual(gpu.slice(0,2),[width,height])
  const frames={}
  const canvas=page.locator('canvas')
  const settle=()=>page.evaluate(()=>new Promise(ok=>requestAnimationFrame(()=>requestAnimationFrame(ok))))
  const shot=async (name,cam,age)=>{
    const year=typeof age==='number'?age:years[age]
    await page.keyboard.press(String(cam))
    if(typeof age==='number'){
      await page.locator('#years').evaluate((s,t)=>{s.value=t;s.dispatchEvent(new Event('input'))},year)
    }else await page.locator('[data-time="'+age+'"]').click()
    await page.waitForFunction(y=>Number(document.querySelector('canvas').dataset.year)===y,year)
    await page.keyboard.press('h')
    await settle()
    const pose=JSON.parse(await canvas.getAttribute('data-pose'))
    const stats=JSON.parse(await canvas.getAttribute('data-stand'))
    const counts=[0,0,0,0]
    for(const t of trees){
      const phase=trunkAt(t,year).phase
      if(phase!=='root')counts[({growing:0,standing:0,dead:1,falling:1,fallen:2,reclaimed:3})[phase]]++
    }
    assert.ok(pose.every(Number.isFinite))
    assert.deepEqual(stats,counts)
    assert.equal(await page.locator('header').isVisible(),false)
    const image=await page.screenshot({path:resolve(dir,name+'.jpg'),type:'jpeg',quality:95})
    frames[name]={year,pose,counts,sha256:digest(image)}
    await page.keyboard.press('h')
    console.log(name,year,counts)
  }
  await shot('Roots',1,'start')
  await shot('Young',1,Math.round(years.mature*.45))
  await shot('Mature',1,'mature')
  await shot('Waterline',2,'mature')
  await shot('Collar',5,'mature')
  await shot('Falling',4,'collapse')
  await shot('Stack',6,'pile')
  await shot('Spread',6,Math.round((years.pile+years.fallen)*.5))
  await shot('Fallen',3,'fallen')
  await shot('Reclaimed',6,'end')
  assert.deepEqual(frames.Stack.pose,frames.Reclaimed.pose)
  assert.notEqual(frames.Stack.sha256,frames.Reclaimed.sha256)
  await page.locator('[data-time="start"]').click()
  await page.locator('#play').click()
  await page.waitForFunction(()=>Number(document.querySelector('canvas').dataset.year)>0)
  await page.locator('#play').click()
  await settle()
  const paused=await canvas.getAttribute('data-year')
  await settle()
  assert.equal(await canvas.getAttribute('data-year'),paused)
  await page.locator('[data-time="mature"]').click()
  await page.setViewportSize({width:412,height:824})
  await settle()
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth&&
    document.querySelector('.timeline').getBoundingClientRect().bottom<=innerHeight))
  assert.deepEqual(errors,[])
  writeFileSync(resolve(dir,'capture.json'),JSON.stringify({gpu,frames,playback:true},null,2)+'\n')
}finally{await browser.close()}
