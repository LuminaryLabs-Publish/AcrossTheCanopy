// Run from the repository root after the production build. Advance only
// the animation clock. Camera transforms come from MainMenu.nexus.
// Use the separate real-time main-menu.mjs for frame timing.
import {withPreview} from '../app/capture.mjs'
import {buildId} from '../../source/build-id.mjs'
import {mkdirSync,writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE??'playwright')
const label=process.argv[2]??'render-poses'
if(!/^[a-zA-Z0-9_-]+$/.test(label))throw Error('Expected a capture label')
const out='evidence/optic/'+label+'/'
mkdirSync(out,{recursive:true})
const id=buildId()
await withPreview(async url=>{
  const b=await chromium.launch({channel:process.env.CHROME_PATH?undefined:'chrome',executablePath:process.env.CHROME_PATH,args:['--enable-gpu','--disable-software-rasterizer',...(process.platform==='win32'?['--use-angle=d3d11']:[]),'--mute-audio']})
  try{
    const p=await b.newPage({viewport:{width:3840,height:2160},deviceScaleFactor:1})
    const fail=[]
    p.on('pageerror',e=>{fail.push(e.message);console.log(e.message.slice(0,400))})
    p.on('console',m=>{if(m.type()==='error')console.log(m.text().slice(0,400))})
    await p.addInitScript(()=>{
        let time=100,queue=new Map(),next=0;
        const raf=requestAnimationFrame.bind(window);
        window.requestAnimationFrame=fn=>{queue.set(++next,fn);return next};
        window.cancelAnimationFrame=i=>queue.delete(i);
        window.step=async n=>{for(let j=0;j<n;j++){
          await new Promise(done=>raf(()=>{let tasks=[...queue.values()];queue.clear();time+=50;for(let fn of tasks)fn(time);done()}))
        }}
    })
    await p.goto(url,{waitUntil:'domcontentloaded'})
    await p.waitForFunction(()=>document.querySelector('#folio canvas')?.dataset.status==='ready',null,{polling:150,timeout:30000})
    await p.evaluate(()=>document.fonts.ready)
    assert.equal(await p.evaluate(()=>document.documentElement.dataset.build),id)
    const rows=[]
    let now=0
    for(const [name,frame] of [['forest',33],['rim',147],['rimwatch',288]]){
      await p.evaluate(n=>window.step(n),frame-now);now=frame
      const row=await p.evaluate(()=>{const c=document.querySelector('#folio canvas'),g=c.getContext('webgl2');return {shot:c.dataset.shot,instances:c.dataset.instances,size:[g.drawingBufferWidth,g.drawingBufferHeight],error:g.getError(),lost:g.isContextLost(),gpu:g.getParameter(g.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL)}})
      console.log(name,row.shot,row.size,row.error,row.instances)
      assert.equal(row.shot,name);assert.deepEqual(row.size,[3840,2160]);assert.equal(row.error,0);assert.equal(row.lost,false);assert.ok(row.gpu&&!/swiftshader|software|llvmpipe|basic render/i.test(row.gpu))
      await p.screenshot({path:out+name+'.png',timeout:60000});rows.push({...row,frame})
    }
    assert.deepEqual(fail,[])
    writeFileSync(out+'still.json',JSON.stringify({id,rows}))
  }finally{await b.close()}
})
