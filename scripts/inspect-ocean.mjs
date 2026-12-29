import {pathToFileURL} from 'node:url'
import {resolve} from 'node:path'
import {readFileSync,writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE??'playwright')
const dir=process.argv[2]??'evidence/ocean'
const compare=process.argv[4]
const width=Number(process.argv[3]||1920)
const browser=await chromium.launch({executablePath:process.env.CHROME_PATH,args:['--enable-gpu','--disable-software-rasterizer',...(process.platform==='win32'?['--use-angle=d3d11']:[])]})
try{
 const page=await browser.newPage({viewport:{width,height:Math.round(width*9/16)}})
 const errors=[]
 page.on('pageerror',e=>{errors.push(e.message);console.error(e.message)})
 await page.goto(pathToFileURL(resolve(dir,'Fungal-Ocean.html')).href+'#still')
 await page.waitForFunction(()=>document.querySelector('canvas')?.dataset.ready,null,{timeout:30000})
 const metrics=await page.evaluate(()=>{
   const gl=document.querySelector('canvas').getContext('webgl2')
   return [gl.drawingBufferWidth,gl.drawingBufferHeight,gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL)]
 })
 console.log(metrics)
 assert.deepEqual(metrics.slice(0,2),[width,Math.round(width*9/16)])
 await page.keyboard.press('h')
 const settle=()=>page.evaluate(()=>new Promise(ok=>requestAnimationFrame(()=>requestAnimationFrame(()=>ok()))))
 // Use raw framebuffer bytes for equality, before Chrome composites and encodes JPEG.
 const pixels=()=>page.evaluate(async()=>{
   const gl=document.querySelector('canvas').getContext('webgl2')
   const w=gl.drawingBufferWidth,h=gl.drawingBufferHeight
   const bytes=new Uint8Array(w*h*4)
   gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,bytes)
   if(gl.getError()||gl.isContextLost())throw Error('Cannot read inspection buffer')
   const hash=await crypto.subtle.digest('SHA-256',bytes)
   return Array.from(new Uint8Array(hash),v=>v.toString(16).padStart(2,'0')).join('')
 })
 const views={}
 const previous=compare&&JSON.parse(readFileSync(resolve(compare,'pixels.json'),'utf8'))
 const rootCount=async()=>Number(await page.locator('canvas').getAttribute('data-root-count'))
 // Wait for actual compositor convergence at UHD. Never compare a stale frame.
 const capture=async path=>{
   let prior
   for(let frame=0;frame<6;frame++){
     await settle()
     await page.evaluate(()=>document.querySelector('canvas').getContext('webgl2').finish())
     const next=await page.screenshot({path,type:'jpeg',quality:94})
     if(prior?.equals(next))return next
     prior=next
   }
   throw Error('Unstable inspection frame')
 }
 const manifest=JSON.parse(readFileSync(resolve(dir,'checkpoint.json'),'utf8'))
 const count=manifest.roots?.paths.length??0
 if(compare)assert.deepEqual(manifest.parent,JSON.parse(readFileSync(resolve(compare,'checkpoint.json'),'utf8')))
 for(const [i,name] of ['Above','Surface','Deep','Heat','Bank','Channel'].entries()){
   await page.keyboard.press(String(i+1))
   await page.waitForFunction(i=>document.querySelectorAll('button')[i].getAttribute('aria-pressed')==='true',i)
   await settle()
   console.log(name,await page.locator('canvas').getAttribute('data-pose'))
   const position=JSON.parse(await page.locator('canvas').getAttribute('data-pose'))
   assert.ok(position.every(Number.isFinite))
   if(name==='Deep')assert.ok(position[1]<-200)
   assert.equal(await rootCount(),name==='Heat'?0:count)
   const image=await capture(resolve(dir,name+'.jpg'))
   const hash=await pixels()
   views[name]={position,hash}
   if(compare){
     assert.deepEqual(position,previous[name].position)
     const original=readFileSync(resolve(compare,name+'.jpg'))
     if(count&&['Above','Surface','Deep','Bank'].includes(name))assert.ok(!image.equals(original)&&hash!==previous[name].hash,name+' has no visible roots')
     await page.keyboard.press('r')
     await settle()
     assert.equal(await rootCount(),0)
     // A paused WebGL capture can alternate between distinct framebuffer
     // results even with no input. Require repeat pixel-exact reproduction.
     const observed={}
     for(let j=0;j<8;j++){
       await settle()
       const off=await pixels()
       observed[off]=(observed[off]??0)+1
     }
     const matches=observed[previous[name].hash]??0
     console.log(name,matches,'of 8 exact matches,',Object.keys(observed).length,'distinct buffers')
     assert.ok(matches>=2,name+' did not repeatedly restore the standalone ocean pixels')
     views[name].off=observed
     await page.keyboard.press('r')
     await settle()
   }
 }
 assert.deepEqual(errors,[])
 writeFileSync(resolve(dir,'pixels.json'),JSON.stringify(views,null,2)+'\n')
}finally{await browser.close()}
