// Run against the built game on a 4K display. Each scenario receives
// disposable, isolated browser storage. No existing save is touched.
import {mkdir, writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {execFileSync} from 'node:child_process';
import {measure} from './frame-criteria.mjs';
import {buildId} from '../source/build-id.mjs';
import {cpus,totalmem,platform} from 'node:os';
import {NEXUS_COMMIT} from '../source/src/game/content.js';

const {chromium}=await import(process.env.PLAYWRIGHT_MODULE??'playwright');
const root=new URL(process.argv[2]??'http://127.0.0.1:4173/');
const dir=resolve(process.argv[3]??'evidence/native-4k');
const readback=process.argv.includes('--readback');
const quick=readback||process.argv.includes('--smoke');
const frameLimit=readback?1:3;
const probe=process.argv.includes('--probe');
if(quick && probe)throw Error('Select one diagnostic mode');
const diagnostic=quick||probe;
const game=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();
const dirty=!!execFileSync('git',['status','--porcelain','--','source','scripts'],{encoding:'utf8'}).trim();
if(dirty&&!diagnostic)throw Error('Build and test a clean checkout for hardware qualification');
const browser=await chromium.launch({headless:diagnostic,channel:process.env.CHROME_PATH?undefined:'chrome',
  executablePath:process.env.CHROME_PATH,args:['--start-fullscreen','--enable-precise-memory-info',
    '--mute-audio',
    ...(probe?['--enable-gpu','--disable-software-rasterizer',...(platform()==='win32'?['--use-angle=d3d11']:[])]:[]),
    ...(quick?['--enable-unsafe-swiftshader','--use-angle=swiftshader']:[])]});
const report={game,dirty,engine:NEXUS_COMMIT,build:buildId(),platform:platform(),
  cpu:cpus()[0]?.model,ram:totalmem(),
  started:new Date().toISOString(),browser:browser.version(),smoke:quick,readback,offscreenGPU:probe,runs:[]};
const routes=[['settlement','wilds=1&vista=city'],['flight','wilds=1'],['cavern','caverns=1'],
  ['lift','world=lift'],['storyNormal','story=signal'],['signal','story=signal&capture=1']];
// Additional diagnostic route through the actual opening, never a replacement
// for the six standard workloads or the physical display endurance run.
if((probe||readback) && process.argv.includes('--forest'))routes.push(['skywell','']);
await mkdir(dir,{recursive:true});
async function run([name,query],seconds,index) {
  const page=await browser.newPage({viewport:quick?{width:1280,height:720}:probe?{width:3840,height:2160}:null});
  const errors=[];
  const deadline=setTimeout(()=>{
    errors.push('Render timeout or blocked presentation');
    page.close().catch(()=>{});
  },(seconds+(quick?1200:360))*1000);
  page.on('pageerror',e=>errors.push(String(e)));
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
  const url=new URL('?quality=4k&benchmark=1&'+(name==='skywell'?'':'seed=41731&')+query,root);
  try {
    if(quick)await page.addInitScript(limit=>{
      // Software smoke checks prove framebuffer allocation and readback.
      // Limit submissions so the CPU renderer can finish the
      // queued 4K draws. GPU probes and release runs retain the real clock.
      const next=window.requestAnimationFrame.bind(window);
      const frames=window.__CANOPY_SMOKE__=[];
      window.requestAnimationFrame=cb=>next(time=>{
        if(frames.length>=limit)return;
        cb(time);
        const frame=window.__CANOPY_FRAME__;
        if(frame && frame.time!==frames.at(-1)?.time)frames.push({...frame});
      });
    },frameLimit);
    const start=Date.now();
    await page.goto(url.href,{waitUntil:'domcontentloaded',timeout:120000});
    await page.waitForFunction(()=>window.__CANOPY_FRAME__||document.querySelector('.boot-error'),null,{polling:100,timeout:120000});
    const firstFrameMs=Date.now()-start;
    const device=await page.evaluate(()=>{
      const el=document.querySelector('.forest-layer'),gl=el?.getContext('webgl2');
      if(!gl)throw Error(document.querySelector('.boot-error')?.textContent??'Missing WebGL layer');
      const ext=gl.getExtension('WEBGL_debug_renderer_info');
      return {build:window.__CANOPY_BUILD__,gpu:gl.getParameter(ext?.UNMASKED_RENDERER_WEBGL??gl.RENDERER),screen:[screen.width,screen.height],dpr:devicePixelRatio,
        resolution:[gl.drawingBufferWidth,gl.drawingBufferHeight],vendor:gl.getParameter(gl.VENDOR)};
    });
    if(device.build!==report.build)throw Error('Served game does not match local source');
    if(!quick){
      if(!await page.evaluate(()=>window.__CANOPY_FRAME__?.native))throw Error('Expected visible 1:1 UHD presentation');
      await page.waitForFunction(()=>window.__CANOPY_FRAME__?.resident,null,{timeout:90000,polling:200});
      await page.waitForTimeout(probe?3000:10000);
    }
    if(name==='settlement'||name==='cavern')await page.keyboard.down('ArrowLeft');
    if(name==='flight'){if(!probe)await page.keyboard.press('Digit1');await page.keyboard.down('KeyA');}
    if(name==='skywell'){
      await page.keyboard.press('Space');
      await page.keyboard.down('ShiftLeft');
    }
    if(name==='lift')await page.keyboard.down('ArrowRight');
    // Replay the existing review vistas through the game input path. Each
    // key resets direction, so bank again after each return to the air.
    if(quick)await page.waitForFunction(n=>window.__CANOPY_SMOKE__.length>=n,frameLimit,{polling:100,timeout:180000});
    const frames=quick?await page.evaluate(()=>window.__CANOPY_SMOKE__):await page.evaluate(async ({seconds,route,probe})=>{
      const list=[];
      let prior,hop=0;
      function key(code,down=true){
        window.dispatchEvent(new KeyboardEvent(down?'keydown':'keyup',{code,bubbles:true}));
      }
      const begin=performance.now(),end=begin+seconds*1000;
      await new Promise(resolve=>{
        function sample(){
          const frame=window.__CANOPY_FRAME__;
          if(frame && frame.time!==prior){
            prior=frame.time;
            list.push({...frame,heap:performance.memory?.usedJSHeapSize??null});
          }
          const intervalMs=probe?10000:15000;
          if(route==='flight' && performance.now()<end && performance.now()-begin>=(hop+1)*intervalMs){
            key('KeyA',false);key('KeyD',false);
            const code='Digit'+(probe?[2,6][hop%2]:[2,3,5,6,1][hop%5]);
            key(code);key(code,false);
            key(hop%2?'KeyA':'KeyD');hop++;
          }
          if(performance.now()>=end && list.length>=2)resolve();
          else requestAnimationFrame(sample);
        }
        sample();
      });
      return list;
    },{seconds,route:name,probe});
    const result=readback?{frames:frames.length,pass:false,reason:'Single readback, no timing sample'}:measure(frames,seconds,name);
    if(probe && frames.length && ['flight','settlement','skywell'].includes(name)){
      result.peakSections=Math.max(...frames.map(f=>f.sectionCount??0));
      result.peakSectionBytes=Math.max(...frames.map(f=>f.sectionBytes??0));
      result.sectionWorker=frames.every(f=>f.sectionWorker);
      if(name==='skywell'&&!frames.some(f=>f.gliding))errors.push('Skywell descent missing');
    }
    const glError=await page.evaluate(()=>document.querySelector('.forest-layer').getContext('webgl2').getError());
    if(glError)errors.push('WebGL error '+glError);
    const stem=name+'-'+index;
    await writeFile(resolve(dir,stem+'.json'),JSON.stringify(frames));
    const png=await page.evaluate(()=>{
      const canvas=document.querySelector('.forest-layer'),g=canvas.getContext('webgl2');
      const c=document.createElement('canvas');
      c.width=canvas.width;c.height=canvas.height;
      const ctx=c.getContext('2d');
      ctx.drawImage(canvas,0,0);
      const sample=document.createElement('canvas');sample.width=32;sample.height=18;
      const thumb=sample.getContext('2d');thumb.drawImage(c,0,0,32,18);
      if(new Set(new Uint32Array(thumb.getImageData(0,0,32,18).data.buffer)).size<10||g.isContextLost())
        throw Error('Blank or lost graphics frame');
      return c.toDataURL().split(',')[1];
    });
    await writeFile(resolve(dir,stem+'.png'),Buffer.from(png,'base64'));
    return {name,index,seconds,device,firstFrameMs,...result,errors,
      timingPassed:result.pass,pass:!diagnostic && result.pass && !errors.length && /nvidia|geforce|radeon|amd|intel/i.test(device.gpu)
        && !/swiftshader|software|llvmpipe|basic render|warp/i.test(device.gpu)};
  }catch(e){return {name,index,seconds,pass:false,errors:[...errors,String(e)]};}
  finally {clearTimeout(deadline);await page.close();}
}
try{
  const smokeRoutes=process.env.SMOKE_ROUTE?routes.filter(([name])=>name===process.env.SMOKE_ROUTE):routes;
  if(diagnostic && !smokeRoutes.length)throw Error('Unknown smoke route');
  const cases=diagnostic?smokeRoutes:[...Array.from({length:3},()=>routes).flat(),routes[1]];
  for(const [i,route] of cases.entries()){
    const seconds=readback?0:quick?2:probe?(route[0]==='flight'?30:18):i===cases.length-1?1800:120;
    const result=await run(route,seconds,i);
    report.runs.push(result);
    report.complete=report.runs.length===cases.length;
    report.pass=!diagnostic && report.complete && report.runs.every(r=>r.pass);
    console.log(JSON.stringify(result));
    await writeFile(resolve(dir,'report.json'),JSON.stringify(report,null,2));
    if(!quick && !result.device)break;
  }
}finally{await browser.close();}
if(!diagnostic && !report.pass)process.exitCode=1;
if(diagnostic && report.runs.some(r=>r.errors.length||!r.frames||(probe&&/swiftshader|software|llvmpipe|basic render|warp/i.test(r.device?.gpu))||r.device?.resolution.join('x')!=='3840x2160'))process.exitCode=1;
