// Run against the local production bundle. Flight fixtures are disposable
// saves made through the gameplay controller, never a special renderer.
import {preview} from '../source/node_modules/vite/dist/node/index.js'
import {readFileSync,writeFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
import {buildId} from '../source/build-id.mjs'
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE??'playwright')
const dir=resolve('evidence/Foundations')
const pass=Number(process.argv[2])
const gallery=process.argv[3]==='gallery'
const file=dir+(gallery?'/Gallery':'/F0'+pass)
const name=process.argv[3]??'flight-1095'
const load=p=>JSON.parse(readFileSync(p))
import {rimwatch,axis} from '../source/src/living/rimwatch.js'
const fixture=name.startsWith('stem-')?name.split('-').slice(1).map(Number):null
const save=name==='start'?null:load(dir+'/crossings/'+(fixture||gallery?'depth-20736':name)+'.json')
if(fixture){
 const state=JSON.parse(save.saved),s=state.passage,w=rimwatch(state.config.seed)
 const [stem,depth,dist=112,decline=0]=fixture,y=w.top-depth
 const [x,,z]=axis(w,stem,y)
 const yaw=Math.atan2(w.x-x,w.z-z),dx=-Math.sin(yaw),dz=-Math.cos(yaw)
 s.yaw=yaw;s.pitch=-decline
 Object.assign(s.pilot,{x:x-dist*dx,y,z:z-dist*dz,vx:12*dx,vy:-1,vz:12*dz,facing:yaw,bank:0,tilt:0})
 save.saved=JSON.stringify(state)
}
if(gallery){
 const {sea}=await import('../source/src/living/ocean-floor.js')
 const {hydrology}=await import('../source/src/living/fungal-ocean.js')
 const state=JSON.parse(save.saved),s=state.passage,o=sea(state.config.seed)
 const h=33-4*o.network.tier,{sx,sz}=hydrology(o,h)
 s.yaw=-Math.PI/2;s.pitch=-.2
 Object.assign(s.pilot,{x:sx,y:o.datum+h,z:sz,vx:12,vy:-1,vz:0,facing:s.yaw,bank:0,tilt:0})
 save.saved=JSON.stringify(state)
}
const previewServer=await preview({root:resolve('source'),preview:{port:4281,strictPort:true,host:'127.0.0.1'},logLevel:'error'})
const errors=[]
let browser
try{
 browser=await chromium.launch({executablePath:process.env.CHROME_PATH,
   args:['--enable-gpu','--disable-software-rasterizer','--mute-audio',...(process.platform==='win32'?['--use-angle=d3d11']:[])]})
 const page=await browser.newPage({viewport:{width:3840,height:2160}})
 page.on('pageerror',e=>{errors.push(e.message);console.error(e.stack?.slice(0,380))})
 page.setDefaultTimeout(65000)
 await page.addInitScript(data=>{
   if(data)localStorage.setItem(data.key,data.saved)
   let t=performance.now(),queue=[]
   const frame=requestAnimationFrame.bind(window)
   window.requestAnimationFrame=cb=>queue.push(cb)
   window.renderTick=async dt=>{
     const pending=queue;queue=[];t+=dt
     for(const cb of pending)cb(t)
     await new Promise(r=>frame(()=>r()))
   }
 },save)
 await page.goto('http://127.0.0.1:4281/?quality=4k',{waitUntil:'domcontentloaded'})
 await page.waitForFunction(()=>window.__REGIONS__!==undefined||document.querySelector('.boot-error'),null,{polling:150})
 const data=await page.evaluate(async({save})=>{
   if(!window.__REGIONS__)throw Error(document.body.innerText.slice(0,320))
   for(let n=0;n<(save?64:16);n++)await window.renderTick(n===0?0:(save?(n<16?45:0):435))
   const {p,site,elapsed}=window.__REGIONS__.snapshot()
   const gl=document.querySelector('.forest-layer').getContext('webgl2')
   return {build:document.documentElement.dataset.build,site:site.id,gliding:p.gliding,
     position:[p.x,p.y,p.z],elapsed,gpu:gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL),
     width:gl.drawingBufferWidth,height:gl.drawingBufferHeight,lost:gl.isContextLost(),error:gl.getError()}
 },{save:!!save})
 assert.equal(data.build,buildId())
 assert.deepEqual([data.width,data.height,data.lost,data.error],[3840,2160,false,0])
 assert.doesNotMatch(data.gpu,/swiftshader|llvmpipe/i)
 if(save)assert.equal(data.gliding,true)
 if(gallery)assert.ok(data.position[1]<-21600)
 const jpeg=await page.screenshot({path:file+'.jpg',type:'jpeg',quality:94})
 const thumb=await page.evaluate(async bytes=>{
   const img=new Image()
   img.src='data:image/jpeg;base64,'+bytes;await img.decode()
   const c=document.createElement('canvas');c.width=720;c.height=405
   const ctx=c.getContext('2d')
   ctx.drawImage(img,0,0,720,405)
   if(new Set(ctx.getImageData(0,0,720,405).data).size<60)throw Error('Empty frame')
   return c.toDataURL('image/jpeg',.9).split(',')[1]
 },jpeg.toString('base64'))
 writeFileSync(file+'-small.jpg',Buffer.from(thumb,'base64'))
 assert.deepEqual(errors,[])
 writeFileSync(file+'.json',JSON.stringify({...data,name,pass,sha256:createHash('sha256').update(jpeg).digest('hex')},null,2)+'\n')
 console.log(name,data.site,data.position,data.width,data.height,data.gpu)
}finally{
 await browser?.close()
 await previewServer.close()
}
