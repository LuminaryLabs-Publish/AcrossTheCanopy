// Capture the production renderer in disposable storage. Frame stepping is
// only for reproducing screenshots on software WebGL. Never report FPS here.
import {readFileSync,mkdirSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import assert from 'node:assert/strict';
import {buildId} from '../source/build-id.mjs';
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE??'playwright');
const root=resolve(process.argv[3]??'evidence/sky');
const dir=resolve(root,'screens');
mkdirSync(dir,{recursive:true});
const browser=await chromium.launch({executablePath:process.env.CHROME_PATH,
 args:['--enable-unsafe-swiftshader','--use-angle=swiftshader','--disable-dev-shm-usage','--mute-audio']});
const frames=[],errors=[],build=buildId();
async function visit(name){
  const page=await browser.newPage({viewport:{width:1280,height:720}});
  page.setDefaultTimeout(160000);
  page.on('pageerror',e=>{errors.push(e.message);console.error(String(e))});
  page.on('console',e=>{if(e.type()==='error')console.error(e.text())});
  page.on('crash',()=>console.error('Tab crashed'));
  const save=name?JSON.parse(readFileSync(resolve(root,'crossings',name+'.json'))):null;
  await page.addInitScript(data=>{
    if(data)localStorage.setItem(data.key,data.saved);
    let t=performance.now(),queue=[];
    const frame=requestAnimationFrame.bind(window);
    window.requestAnimationFrame=cb=>queue.push(cb);
    window.nextShot=async dt=>{
      const pending=queue;queue=[];t+=dt;for(const cb of pending)cb(t);
      await new Promise(r=>frame(()=>r()));
    };
  },save);
  await page.goto(process.argv[2],{waitUntil:'domcontentloaded',timeout:120000});
  await page.waitForFunction(()=>!!window.__REGIONS__||document.querySelector('.boot-error'),null,{polling:200});
  assert.equal(await page.evaluate(()=>document.documentElement.dataset.build),build);
  const tick=dt=>page.evaluate(n=>window.nextShot(n),dt);
  async function snap(label){
    const s=await page.evaluate(()=>{
      const {p,site,incident,elapsed}=window.__REGIONS__.snapshot();
      const gl=document.querySelector('.forest-layer').getContext('webgl2');
      return {x:p.x,y:p.y,z:p.z,elapsed,gliding:p.gliding,site:site.id,incident,
        lost:gl.isContextLost(),buffer:[gl.drawingBufferWidth,gl.drawingBufferHeight]};
    });
    assert.ok(!s.lost);
    if(name)assert.ok(s.gliding);
    await page.screenshot({path:resolve(dir,label+'.jpg'),type:'jpeg',quality:93,timeout:120000});
    console.log(label,s.site,s.elapsed,s.y,s.buffer);
    frames.push({label,save:name,...s});
  }
  await tick(0);
  if(!name){
    for(let i=0;i<15;i++)await tick(480);
    await snap('01-Rimwatch');
    await page.keyboard.press('Space');
    await page.keyboard.down('ShiftLeft');
    for(let i=0;i<6;i++)await tick(430);
    await snap('02-Escape');
    for(let i=0;i<13;i++)await tick(460);
    await snap('03-Descent');
    assert.ok(frames.at(-1).gliding&&frames.at(-1).y<50);
  }else{
    for(let i=0;i<10;i++)await tick(90);
    await snap(name);
  }
  await page.close();
}
try{
  for(const name of process.argv.length>4?process.argv.slice(4).map(k=>k==='opening'?null:k):[null,'flight-1095','flight-390','depth-10368'])await visit(name);
  assert.deepEqual(errors,[]);
}finally{
  writeFileSync(resolve(dir,'frames.json'),JSON.stringify({build,frames,errors},null,2));
  await browser.close();
}
