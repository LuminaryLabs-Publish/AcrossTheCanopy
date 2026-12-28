import {readFileSync,writeFileSync,mkdirSync} from 'node:fs'
import {buildId} from '../source/build-id.mjs'
import {rimwatch} from '../source/src/living/rimwatch.js'
import assert from 'node:assert/strict'
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE??'playwright')
const url=process.argv[2]??'http://127.0.0.1:47123/'
const root='evidence/crown'
const w=rimwatch(41731)
const browser=await chromium.launch({executablePath:process.env.CHROME_PATH,args:['--enable-gpu','--disable-software-rasterizer','--mute-audio',...(process.platform==='win32'?['--use-angle=d3d11']:[])]})
const frames=[]
try{
 for(const [id,slot,view] of [['Overhead','flight-390',[0,1790,286,-1.36]],['Oblique','flight-390',[0,1230,880,-.83]],['Forest','flight-1095'],['Return','flight-390'],['Jump',null]]){
  const page=await browser.newPage({viewport:{width:3840,height:2160}})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  if(slot){
   const save=JSON.parse(readFileSync(root+'/crossings/'+slot+'.json'))
   if(view){
    const data=JSON.parse(save.saved)
    const [x,y,z,pitch]=view
    Object.assign(data.passage.pilot,{x:w.x+x,y,z:w.z+z,vx:0,vy:0,vz:-17,facing:0,bank:0})
    Object.assign(data.passage,{yaw:0,pitch})
    save.saved=JSON.stringify(data)
   }
   await page.addInitScript(({key,saved})=>localStorage.setItem(key,saved),save)
  }
  await page.goto(new URL('?quality=4k&benchmark=1',url).href)
  await page.waitForFunction(()=>window.__CANOPY_FRAME__?.resident||document.querySelector('.boot-error'),null,{timeout:90000})
  if(!slot){await page.keyboard.press('Space');await page.keyboard.down('ShiftLeft')}
  if(view)await page.keyboard.press('KeyV')
  await page.waitForTimeout(2100)
  const info=await page.evaluate(()=>{
   const gl=document.querySelector('.forest-layer').getContext('webgl2')
   const s=window.__REGIONS__.snapshot()
   return {build:document.documentElement.dataset.build,renderer:gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL),
   width:gl.drawingBufferWidth,height:gl.drawingBufferHeight,lost:gl.isContextLost(),pilot:[s.p.x,s.p.y,s.p.z],gliding:s.p.gliding}
  })
  assert.equal(info.build,buildId())
  assert.ok(info.gliding&&!info.lost&&info.width===3840&&info.height===2160)
  assert.deepEqual(errors,[])
  await page.screenshot({path:root+'/'+id+'.jpg',quality:94,type:'jpeg'})
  frames.push({id,slot,view,...info})
  console.log(id,info.pilot,info.renderer)
  await page.close()
 }
 writeFileSync(root+'/frames.json',JSON.stringify(frames,null,2))
}finally{await browser.close()}
