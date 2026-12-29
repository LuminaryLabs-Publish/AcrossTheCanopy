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
 page.on('pageerror',e=>{errors.push(e.message);console.error(e.message)})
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
 assert.deepEqual(errors,[])
 writeFileSync(file+'-capture.json',JSON.stringify(check,null,2)+'\n')
 console.log(check.frame,check.width,check.height,check.pose)
}finally{await browser.close()}
