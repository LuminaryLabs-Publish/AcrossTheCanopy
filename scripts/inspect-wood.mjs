import {readFileSync,writeFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {digest} from '../source/production/runtime.mjs'
import assert from 'node:assert/strict'
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE??'playwright')
const [stage,dir]=process.argv.slice(2)
const get=name=>resolve(dir,stage+name)
const data=JSON.parse(readFileSync(get('.json')))
const browser=await chromium.launch({executablePath:process.env.CHROME_PATH,args:['--enable-gpu','--disable-software-rasterizer',...(process.platform==='win32'?['--use-angle=d3d11']:[])]})
try{
 const page=await browser.newPage({viewport:{width:3840,height:2160}})
 const errors=[]
 page.on('pageerror',e=>{errors.push(e.message);console.error(e.message)})
 await page.goto(pathToFileURL(get('.html')).href+'#still')
 await page.waitForFunction(()=>document.querySelector('canvas').dataset.ready)
 const canvas=page.locator('canvas')
 const check=await canvas.evaluate(c=>{
   const gl=c.getContext('webgl2')
   return {gpu:gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL),width:gl.drawingBufferWidth,height:gl.drawingBufferHeight,pose:JSON.parse(c.dataset.pose),frame:c.dataset.frame,source:c.dataset.source,error:gl.getError()}
 })
 assert.equal(check.source,data.source)
 assert.equal(check.frame,stage.slice(4))
 assert.equal(check.error,0)
 assert.deepEqual([check.width,check.height],[3840,2160])
 assert.doesNotMatch(check.gpu,/swiftshader|llvmpipe/i)
 await page.keyboard.press('h')
 const snap=async suffix=>{
   await page.evaluate(()=>new Promise(ok=>requestAnimationFrame(()=>requestAnimationFrame(ok))))
   const buf=await page.screenshot({path:get(suffix+'.jpg'),type:'jpeg',quality:94})
   const thumb=await page.evaluate(async s=>{
     const img=new Image();img.src='data:image/jpeg;base64,'+s;await img.decode()
     const c=document.createElement('canvas');c.width=720;c.height=405
     const ctx=c.getContext('2d');ctx.drawImage(img,0,0,720,405)
     const p=ctx.getImageData(0,0,720,405).data
     if(new Set(p).size<50)throw Error('Blank capture')
     return c.toDataURL('image/jpeg',.9).split(',')[1]
   },buf.toString('base64'))
   writeFileSync(get(suffix+'-small.jpg'),Buffer.from(thumb,'base64'))
   return digest(buf)
 }
 check.image=await snap('')
 await page.keyboard.press('h')
 await page.locator('#stress').click()
 await page.keyboard.press('h')
 check.alternate=await snap('-alt')
 assert.notEqual(check.image,check.alternate)
 if(stage==='WoodValidation'){
   await page.keyboard.press('h')
   await page.locator('#stress').click()
   for(const [value,name] of [[0,'Structure'],[1,'Decay'],[1.3,'Decay'],[1.94,'Decay'],[2,'Collapse'],[2.55,'Collapse'],[3,'Renewal'],[4,'Validation']]){
     await page.locator('#years').evaluate((el,v)=>{el.value=v;el.dispatchEvent(new Event('input'))},value)
     await page.waitForFunction(([v,n])=>{
       const c=document.querySelector('canvas')
       return Number(c.dataset.year)===v&&c.dataset.frame===n
     },[value,name])
     assert.equal(await canvas.evaluate(c=>c.getContext('webgl2').getError()),0)
   }
   await page.locator('[data-time=wood1]').click()
   await page.locator('#play').click()
   await page.waitForFunction(()=>Number(document.querySelector('canvas').dataset.year)>1.02)
   await page.locator('#play').click()
   await page.reload()
   await page.waitForFunction(()=>document.querySelector('canvas').dataset.frame==='Validation')
   assert.equal(await canvas.getAttribute('data-source'),data.source)
   check.reloaded=true
   check.playback=true
 }
 assert.deepEqual(errors,[])
 writeFileSync(get('-capture.json'),JSON.stringify(check,null,2)+'\n')
 console.log(check)
}finally{await browser.close()}
