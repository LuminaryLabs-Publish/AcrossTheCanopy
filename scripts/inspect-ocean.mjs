import {pathToFileURL} from 'node:url'
import {resolve} from 'node:path'
import assert from 'node:assert/strict'
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE??'playwright')
const dir=process.argv[2]??'evidence/sponge'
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
 for(const [i,name] of ['Above','Surface','Deep','Heat'].entries()){
   await page.keyboard.press(String(i+1))
   await page.waitForFunction(i=>document.querySelectorAll('button')[i].getAttribute('aria-pressed')==='true',i)
   await page.evaluate(()=>new Promise(ok=>requestAnimationFrame(()=>requestAnimationFrame(()=>ok()))))
   console.log(name,await page.locator('canvas').getAttribute('data-pose'))
   const position=JSON.parse(await page.locator('canvas').getAttribute('data-pose'))
   assert.ok(position.every(Number.isFinite))
   if(name==='Deep')assert.ok(position[1]<-200)
   await page.screenshot({path:resolve(dir,name+'.jpg'),quality:94,type:'jpeg'})
 }
 assert.deepEqual(errors,[])
}finally{await browser.close()}
