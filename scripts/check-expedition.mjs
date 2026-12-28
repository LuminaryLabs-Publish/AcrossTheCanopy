import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {buildId} from '../source/build-id.mjs';
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE??'playwright');
const host=process.argv[2]??'http://127.0.0.1:4173/';
const dir=resolve(process.argv[3]??'evidence/expedition/browser');
await mkdir(dir,{recursive:true});
const uhd=process.argv.includes('--uhd');
const hardware=uhd||process.argv.includes('--hardware');
const browser=await chromium.launch({executablePath:process.env.CHROME_PATH,
  args:hardware?['--enable-gpu','--disable-software-rasterizer','--mute-audio',
    ...(process.platform==='win32'?['--use-angle=d3d11']:[])]:
    ['--enable-unsafe-swiftshader','--use-angle=swiftshader','--disable-dev-shm-usage','--mute-audio']});
const report={build:buildId(),browser:browser.version(),errors:[],steps:[],complete:false};
const page=await browser.newPage({viewport:uhd?{width:3840,height:2160}:hardware?{width:1920,height:1080}:{width:960,height:600}});
page.setDefaultTimeout(150000);
page.on('pageerror',e=>{console.error(e);report.errors.push(e.message);});
page.on('console',e=>{if(e.type()==='error'){console.error(e.text());report.errors.push(e.text());}});
const wait=(fn)=>page.waitForFunction(fn,undefined,{polling:200});
async function ready(){
  await wait(()=>!!window.__REGIONS__||!!document.querySelector('.boot-error'));
  assert.ok(await page.evaluate(()=>!!window.__REGIONS__),await page.locator('body').innerText());
  assert.equal(await page.evaluate(()=>document.documentElement.dataset.build),report.build);
}
async function snap(name){
  const record=await page.evaluate(()=>{
    const s=window.__REGIONS__.snapshot();
    return {site:s.site.id,elapsed:s.elapsed,escape:s.chronicle.field.escape,items:s.chronicle.field.gathered,
      choice:s.chronicle.finished.rafts?.choice,sections:s.stats.sections?.resident,gliding:s.p.gliding,panel:s.panel};
  });
  report.steps.push({name,...record});console.log(name,JSON.stringify(record));
  await page.screenshot({path:resolve(dir,name+'.jpg'),quality:hardware?95:86,type:'jpeg',timeout:120000});
  return record;
}
try{
  const url=new URL(host);
  if(uhd)url.searchParams.set('quality','4k');
  await page.goto(url.href,{waitUntil:'domcontentloaded'});
  await ready();
  await wait(()=>!!document.querySelector('#opening strong')?.textContent);
  if(hardware){
    report.device=await page.evaluate(()=>{
      const gl=document.querySelector('.forest-layer').getContext('webgl2');
      const ext=gl.getExtension('WEBGL_debug_renderer_info');
      return {gpu:gl.getParameter(ext?.UNMASKED_RENDERER_WEBGL??gl.RENDERER),size:[gl.drawingBufferWidth,gl.drawingBufferHeight]};
    });
    if(uhd)assert.deepEqual(report.device.size,[3840,2160]);
    assert.doesNotMatch(report.device.gpu,/llvmpipe|swiftshader|software|warp/i);
    await wait(()=>window.__REGIONS__.snapshot().fall?.seconds>=5);
  }
  assert.equal((await snap('warning')).escape,'warning');
  await page.keyboard.press('Space');
  await page.keyboard.down('ShiftLeft');
  await wait(()=>window.__REGIONS__.snapshot().p.gliding);
  await wait(()=>window.__REGIONS__.snapshot().p.y<60);
  assert.ok((await snap('flight')).gliding);
  await page.keyboard.up('ShiftLeft');
  assert.notEqual(report.steps.at(-1).site,'0:0:0');
  report.marketAccess='player recall';
  await page.keyboard.press('r');
  await wait(()=>window.__REGIONS__.snapshot().docked);
  await wait(()=>window.__REGIONS__.snapshot().stats.sections?.resident>0);
  assert.equal((await snap('landing')).site,'0:0:0');
  await page.keyboard.press('h');
  await page.keyboard.press('j');
  await page.locator('[data-do="log-rafts"]').click();
  await page.locator('[data-do="log-resolve:ferry"]').click();
  assert.equal((await snap('crew')).choice,'ferry');
  await page.reload({waitUntil:'domcontentloaded'});
  await ready();
  await wait(()=>window.__REGIONS__.snapshot().stats.sections?.resident>0);
  const restored=await snap('resume');
  assert.equal(restored.items,1);assert.equal(restored.choice,'ferry');
  assert.equal(restored.escape,'landed');
  const canLose=await page.evaluate(()=>{
    const layer=document.querySelector('.forest-layer');
    const gl=layer.getContext('webgl2');
    const trigger=gl.getExtension('WEBGL_lose_context');
    if(!trigger)return false;
    layer.addEventListener('webglcontextlost',()=>setTimeout(()=>trigger.restoreContext(),250),{once:true});
    layer.dataset.beforeLoss='true';trigger.loseContext();return true;
  });
  assert.ok(canLose,'Browser must support a deliberate loss for this check');
  await wait(()=>document.querySelectorAll('.forest-layer').length===1&&!document.querySelector('[data-before-loss],.boot-error')&&
    window.__REGIONS__.snapshot().stats.sections?.resident>0);
  const recovered=await snap('recovered');
  assert.equal(recovered.items,1);assert.equal(recovered.choice,'ferry');
  assert.deepEqual(report.errors,[]);
  report.complete=true;
}finally{
  await writeFile(resolve(dir,'browser.json'),JSON.stringify(report,null,2));
  await browser.close();
}
