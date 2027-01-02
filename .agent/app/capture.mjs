// Read the production build using an isolated storage context for each view.
import {preview} from '../../source/node_modules/vite/dist/node/index.js'
import {makeConfig} from '../../source/src/regions/atlas.js'
import {currentRecipe} from '../../source/src/living/foundations.js'
import {journey,worldKey} from '../../source/src/regions/journey.js'
import {join} from 'node:path'
import {writeFileSync} from 'node:fs'
import {base,sha,hash,local} from './store.mjs'

export async function withPreview(fn){
  const server=await preview({root:join(base,'../source'),configFile:false,logLevel:'error',
    preview:{port:4281,strictPort:true,host:'127.0.0.1'}})
  try{return await fn('http://127.0.0.1:4281/')}finally{await server.close()}
}
export function slot(start,seed){
  const config=makeConfig(seed,currentRecipe)
  const db=new Map(),storage={setItem:(k,v)=>db.set(k,v),getItem:k=>db.get(k)??null}
  const game=journey(config,storage,{persistentCanopy:true,opening:true,start})
  game.command('glide')
  for(let i=0;i<900&&game.s.p.y>0&&game.s.p.gliding;i++)game.step({dive:true},1/60)
  if(!game.s.p.gliding||!game.save())throw Error('No gliding checkpoint')
  const key=worldKey(config)
  return {key,state:JSON.parse(db.get(key))}
}
export async function capture(db,id,d){
  const ref=local('references/audit.json')
  if(d.recipe.seed!==ref.seed||d.recipe.scenario!=='warning'||d.recipe.day!==1||d.recipe.address.some(n=>n!==0))
    throw Error('Reference poses require the original 41731 warning checkpoint')
  const {chromium}=await import(process.env.PLAYWRIGHT_MODULE??'playwright')
  const {key,state}=slot(db.slice(id,d,'capture').start,ref.seed)
  const record={checkpoint:id,build:d.build,reference:hash([ref,local('references/canopy.json')]),frames:[],errors:[]}
  const target=id+'/capture/'
  return withPreview(async url=>{
    const browser=await chromium.launch({headless:true,channel:process.env.CHROME_PATH?undefined:'chrome',
      executablePath:process.env.CHROME_PATH,args:['--enable-gpu','--disable-software-rasterizer','--mute-audio',
        ...(process.platform==='win32'?['--use-angle=d3d11']:[])]})
    try{
      for(const [name,[x,y,z,yaw,pitch]] of Object.entries(ref.poses)){
        const page=await browser.newPage({viewport:{width:3840,height:2160},deviceScaleFactor:1})
        page.on('pageerror',e=>record.errors.push(e.message))
        const s=state.passage
        s.yaw=yaw;s.pitch=pitch
        Object.assign(s.pilot,{x,y,z,vx:-12*Math.sin(yaw),vy:-1,vz:-12*Math.cos(yaw),facing:yaw,bank:0,tilt:0})
        // Still photographs only. Freeze the simulation timestamp while
        // workers and GPU uploads settle. Never install this in a timed run.
        await page.addInitScript(({key,saved})=>{
          localStorage.setItem(key,saved)
          const raf=window.requestAnimationFrame.bind(window)
          window.requestAnimationFrame=callback=>raf(()=>callback(0))
        },{key,saved:JSON.stringify(state)})
        await page.goto(url+'?quality=4k&benchmark=1',{waitUntil:'domcontentloaded'})
        await page.waitForFunction(()=>window.__CANOPY_FRAME__?.resident&&window.__CANOPY_FRAME__.revision>=240&&window.__REGIONS__,null,{timeout:90000})
        const row=await page.evaluate(()=>{
          const {p,site}=window.__REGIONS__.snapshot(),frame=window.__CANOPY_FRAME__
          const gl=document.querySelector('.forest-layer').getContext('webgl2')
          return {still:true,site:site.id,position:[p.x,p.y,p.z],gliding:p.gliding,build:window.__CANOPY_BUILD__,
            native:frame.native&&!frame.software&&gl.drawingBufferWidth===3840&&gl.drawingBufferHeight===2160,
            lost:gl.isContextLost()||gl.getError()!==0}
        })
        if(!row.position.every((v,i)=>Math.abs(v-[x,y,z][i])<.01))throw Error('Still camera drift '+name)
        if(row.build!==d.build||!row.native||row.lost||!row.gliding)throw Error('Invalid game frame '+name+' '+JSON.stringify(row))
        const png=await page.screenshot({type:'png',scale:'device',timeout:90000})
        writeFileSync(db.file(target+name+'.png',true),png)
        record.frames.push({...row,name,sha:sha(png)})
        await page.close()
      }
    }catch(e){record.errors.push(e.message);throw e}
    finally{await browser.close();db.write(target+'frames.json',record)}
  })
}
