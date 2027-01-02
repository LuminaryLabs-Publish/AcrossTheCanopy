// Render the exact specimen at the three Sequence stops with the shipping
// WebGL renderer. Exclude the rest of the cell for inspection only.
import {createServer} from '../../source/node_modules/vite/dist/node/index.js'
import {resolve,join} from 'node:path'
import {mkdirSync,writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import {worldFactory} from '../../source/production/world.mjs'
import {sectionMesh} from '../../source/src/regions/sections.js'
import {growthFrame,connectedFrame,growthSlots} from '../../source/src/regions/woven.js'
import {placeCell} from '../../source/src/regions/cell.js'
import {sha} from '../app/store.mjs'
import {makeConfig,siteAt} from '../../source/src/regions/atlas.js'
import {currentRecipe} from '../../source/src/living/foundations.js'
import {createTerrain} from '../../source/src/regions/routes.js'
import {timber} from '../../source/src/regions/timber.js'
import {planCanopy,canopyMesh} from '../../source/src/regions/dense.js'
import {blueprint} from '../../source/src/regions/sections.js'
const cfg=makeConfig(41731,currentRecipe),ter=createTerrain(cfg)

const address=[10,-2,-18],seed=41731,day=1,id='10:-2:-18/giant1'
const site=siteAt(cfg,...address),all=ter.terrain(site,day).stand
const stand={...all,trees:all.trees.filter(t=>t.id===id||t.parentId===id)}
const factory=worldFactory(),folder=resolve('evidence/tree-pass02')
mkdirSync(folder,{recursive:true})
const poses=[
  ['crown',[75,49,23],[32,21,-35]],
  ['limb',[41,23,-15],[35.845,20.531,-22.994]],
  ['joint',[39,22,-31],[33.858,23.108,-36.716]]
]
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE??'playwright')
const server=await createServer({root:resolve('source'),configFile:resolve('source/vite.config.js'),logLevel:'error',
  plugins:[{name:'specimen',configureServer(server){
      server.middlewares.use((req,res,next)=>{
        if(!req.url.startsWith('/review?'))return next()
        res.setHeader('Content-Type','text/html')
        res.end('<style>body{margin:0}canvas{position:absolute;inset:0;width:100vw;height:100vh}</style><canvas id="game"></canvas>')
      })
    }}],server:{host:'127.0.0.1',port:4282,strictPort:true,hmr:false}})
await server.listen()
let browser
try{
  browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH,
    args:['--enable-gpu','--disable-software-rasterizer','--mute-audio',...(process.platform==='win32'?['--use-angle=d3d11']:[])]})
  const page=await browser.newPage({viewport:{width:3840,height:2160},deviceScaleFactor:1})
  page.on('pageerror',e=>console.error(e.message))
  page.on('console',m=>{if(/error|warning/.test(m.type()))console.log(m.text().slice(0,210))})
  let data
  await page.route('**/focus.bin*',route=>route.fulfill({body:Buffer.from(data.buffer,data.byteOffset,data.byteLength)}))
  await page.goto('http://127.0.0.1:4282/review?quality=4k&benchmark=1')
  await page.evaluate(async origin=>{
    const {createLivingForest}=await import('/src/providers/living-forest.js')
    const renderer=createLivingForest(document.querySelector('#game'),null,
      {regional:true,caverns:true,depths:true,seed:41731,staticMeshes:new Map()})
    const gl=document.querySelector('.forest-layer').getContext('webgl2')
    let revision=0
    window.drawTree=async (name,position,target,slots)=>{
      const [x,y,z]=position.map((v,i)=>v-target[i])
      const camera={position,yaw:Math.atan2(x,z),pitch:Math.atan2(-y,Math.hypot(x,z)),
        roll:0,aspect:16/9,near:.055,far:2000,fov:52}
      const data=new Float32Array(await (await fetch('/focus.bin?'+name)).arrayBuffer())
      const packet={camera,regions:new Map([[name,{data,woodCount:data.length/10,growth:new Float32Array(slots),growthBase:origin}]]),retained:new Set(),
        visible:[name],casters:[name],groves:[],boughs:[],plants:[],dynamic:new Map(),ui:[],
        player:[0,0,0],elapsed:1,materialDistance:1,prewarmAtlas:true,breeze:[.4,0,.2],
        climate:[.65,.55,.5,1],elevation:96,
        sunlight:{tile:{mask:new Uint8Array(64*64).fill(220),size:64},origin,atmosphere:[30,.5,.65,.68],
          weather:[0,0,0,1],center:[0,0,11],deck:[0,0,0,0],bulbs:new Float32Array(4),
          chamber:0,daylight:.7,foliage:[.3,.5,.25,1]}}
      for(let i=0;i<3600;i++){
        await new Promise(requestAnimationFrame)
        packet.revision=++revision
        renderer.executePass({packet})
        const f=window.__CANOPY_FRAME__
        if(i%300===299)console.warn('atlas',i,f?.availableBark,f?.leafSize,f?.material)
        if(i>=20&&f?.resident)break
      }
      const {native,software,resident,material}=window.__CANOPY_FRAME__
      return {native,software,resident,material,instances:window.__CANOPY_FRAME__.woven,error:gl.getError(),width:gl.drawingBufferWidth,height:gl.drawingBufferHeight}
    }
  },[site.x,site.y,site.z])
  let skeleton
  for(const [label,stage,mode] of [['A','TreeBlueprint','structure'],['B','Vegetation','fidelity'],['C','TreeSection','connected']]){
    if(process.argv[2]&&!process.argv[2].includes(label))continue
    const {assets,stages}=await factory.tree(stage,{seed,day,address,size:64})
    assert.equal(stages.at(-1),stage)
    const plan=assets.TreeBlueprint
    skeleton??=plan.skeleton
    assert.equal(skeleton,plan.skeleton)
    const sections=plan.sections.filter(s=>stand.trees.some(t=>t.id===s.tree))
    assert.deepEqual(sections,blueprint(site,stand).sections)
    const parts=[timber(site,stand,0,true,mode)]
    const full=planCanopy(site,all)
    const w=full.weave
    const owner=x=>stand.trees.some(t=>t.id===x.tree)
    const beds=w.beds.filter(owner),fans=w.fans.filter(owner)
    const ids=new Set([...beds,...fans].map(b=>b.id))
    const weave={...w,beds,fans,links:w.links.filter(l=>ids.has(l.from)&&ids.has(l.to))}
    assert.equal(sha(growthFrame(w,0,false)),plan.supports.sha256)
    if(label==='A')parts.push(growthFrame(weave,0,false))
    if(label!=='A'){
      const buds=assets.CanopyVolume.buds.filter(b=>stand.trees.some(t=>t.id===b.tree))
      const crown={...planCanopy(site,stand),weave}
      assert.deepEqual(crown.buds,buds)
      parts.push(canopyMesh(crown,0))
    }
    if(label==='C')parts.push(connectedFrame(weave,0))
    if(label==='C')for(const s of sections)parts.push(sectionMesh(s,0))
    data=placeCell(parts)
    const slots=label==='A'?[]:Array.from(growthSlots(weave,label==='C'))
    const result={label,stage,id,seed,address,day,skeleton,baseTriangles:data.length/30,sections:sections.length,frames:[]}
    for(const [name,eye,at] of poses){
      const view=label+'-'+name
      const frame=await page.evaluate(args=>window.drawTree(...args),[view,eye,at,slots])
      assert.ok(frame.native&&!frame.error&&frame.resident&&!frame.software,JSON.stringify(frame))
      const jpg=await page.screenshot({type:'jpeg',quality:98,scale:'device',timeout:60000})
      writeFileSync(join(folder,view+'.jpg'),jpg)
      result.frames.push({view,eye,at,...frame,sha:sha(jpg)})
    }
    writeFileSync(join(folder,label+'.json'),JSON.stringify(result,null,2))
    console.log(stage,result.baseTriangles,'base triangles',result.frames.length,'4K views')
  }
}finally{
  await browser?.close()
  await server.close()
}
