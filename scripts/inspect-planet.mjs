import {readFileSync,writeFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {digest} from '../source/production/runtime.mjs'
import assert from 'node:assert/strict'
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE??'playwright')
const step=Number(process.argv[2])
const file=resolve('evidence/Planet','P'+String(step).padStart(2,'0'))
const data=JSON.parse(readFileSync(file+'.json'))
const browser=await chromium.launch({executablePath:process.env.CHROME_PATH,args:['--enable-gpu','--disable-software-rasterizer',...(process.platform==='win32'?['--use-angle=d3d11']:[])]})
try{
 const page=await browser.newPage({viewport:{width:3840,height:2160}})
 const errors=[]
 page.on('pageerror',e=>{errors.push(e.message);console.error(e.stack?.slice(0,360)??e.message)})
 await page.goto(pathToFileURL(file+'.html').href+'#still')
 await page.waitForFunction(()=>document.querySelector('canvas').dataset.ready)
 const canvas=page.locator('canvas').first()
 const check=await canvas.evaluate(c=>{
   const gl=c.getContext('webgl2')
   return {gpu:gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL),width:gl.drawingBufferWidth,height:gl.drawingBufferHeight,pose:JSON.parse(c.dataset.pose),frame:c.dataset.frame,source:c.dataset.source,error:gl.getError()}
 })
 assert.equal(check.source,data.digest)
 assert.equal(check.error,0)
 assert.deepEqual([check.width,check.height],[3840,2160])
 assert.doesNotMatch(check.gpu,/swiftshader|llvmpipe/i)
 await page.keyboard.press('h')
 const shoot=async suffix=>{
  await page.evaluate(()=>new Promise(ok=>requestAnimationFrame(()=>requestAnimationFrame(ok))))
  const buf=await page.screenshot({path:file+suffix+'.jpg',type:'jpeg',quality:94})
  const thumb=await page.evaluate(async s=>{
    const img=new Image();img.src='data:image/jpeg;base64,'+s;await img.decode()
    const c=document.createElement('canvas');c.width=720;c.height=405
    const ctx=c.getContext('2d');ctx.drawImage(img,0,0,720,405)
    if(new Set(ctx.getImageData(0,0,720,405).data).size<50)throw Error('Blank capture')
    return c.toDataURL('image/jpeg',.9).split(',')[1]
  },buf.toString('base64'))
  writeFileSync(file+suffix+'-small.jpg',Buffer.from(thumb,'base64'))
  return digest(buf)
 }
 check.image=await shoot('')
 if(step===10){
   // Exercise both surfaces and the timeline. Frame intervals are measured
   // from the active field renderer, never inferred from the atlas snapshot.
   for(const [i,key] of data.globe.frames.entries()){
     await page.locator('#when').evaluate((e,i)=>{e.value=i;e.dispatchEvent(new Event('input'))},i)
     assert.equal(await canvas.evaluate(e=>e.dataset.frame),'Planet '+key.generation)
   }
   await page.keyboard.press('h')
   await page.locator('#visit').click()
   await page.waitForFunction(()=>document.querySelector('#survey').contentDocument?.querySelector('canvas')?.dataset.ready==='true')
   const frame=page.frameLocator('#survey')
   const field=frame.locator('canvas[data-ready="true"]').first()
   await field.waitFor({timeout:25000})
   await page.locator('#back').evaluate(e=>e.style.visibility='hidden')
   const local=await field.evaluate(c=>{
     document.body.classList.add('clean')
     const gl=c.getContext('webgl2')
     return {w:gl.drawingBufferWidth,h:gl.drawingBufferHeight,source:c.dataset.source,pose:JSON.parse(c.dataset.pose),stream:JSON.parse(c.dataset.stream),error:gl.getError()}
   })
   assert.deepEqual([local.w,local.h,local.source,local.error],[3840,2160,data.digest,0])
   check.field={...local,image:await shoot('-field')}
   const perf=await field.evaluate(async c=>{
     const gl=c.getContext('webgl2')
     const key=(on,code)=>c.dispatchEvent(new KeyboardEvent(on?'keydown':'keyup',{code,key:code.at(-1).toLowerCase(),bubbles:true}))
     const next=()=>new Promise(ok=>requestAnimationFrame(ok))
     const eyes=[],times=[],coverage=[]
     for(let i=0;i<15;i++)await next()
     let last=await next()
     for(let n=0;n<300;n++){
       if(n%100===0){key(false,'KeyS');key(true,'KeyW')}
       if(n%100===50){key(false,'KeyW');key(true,'KeyS')}
       const t=await next()
       times.push(t-last);last=t
       eyes.push(JSON.parse(c.dataset.pose))
       coverage.push(JSON.parse(c.dataset.stream))
     }
     key(false,'KeyS')
     const sorted=times.slice().sort((a,b)=>a-b)
     return {samples:times.length,fps:times.length*1000/times.reduce((a,b)=>a+b),p50:sorted[149],p95:sorted[284],p99:sorted[296],worst:sorted.at(-1),
       fineMax:Math.max(...coverage.map(a=>a[0])),prefetch:Math.max(...coverage.map(a=>a[2])),
       poses:[eyes[0],eyes[49],eyes.at(-1)],contextLost:gl.isContextLost(),error:gl.getError(),times}
   })
   console.log('4K local',perf.fps,perf.p95,perf.poses,perf.prefetch)
   assert.deepEqual([perf.contextLost,perf.error],[false,0])
   assert.ok(perf.fineMax>0&&perf.fineMax<=90&&perf.prefetch>0)
   assert.ok(Math.hypot(...perf.poses[1].slice(0,3).map((x,i)=>x-perf.poses[0][i]))>10)
   check.timing=perf
   await page.locator('#back').evaluate(e=>{e.style.visibility='visible';e.click()})
   await canvas.waitFor({state:'visible'})
 }
 assert.deepEqual(errors,[])
 writeFileSync(file+'-capture.json',JSON.stringify(check,null,2)+'\n')
 console.log(check.frame,check.width,check.height,check.pose)
}finally{await browser.close()}
