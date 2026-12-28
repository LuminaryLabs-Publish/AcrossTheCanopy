import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {buildId} from '../source/build-id.mjs';
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE??'playwright');
const host=process.argv[2]??'http://127.0.0.1:4173/';
const dir=resolve(process.argv[3]??'evidence/expedition/browser');
await mkdir(dir,{recursive:true});
const browser=await chromium.launch({executablePath:process.env.CHROME_PATH,
  args:['--enable-unsafe-swiftshader','--use-angle=swiftshader','--disable-dev-shm-usage','--mute-audio']});
const report={build:buildId(),browser:browser.version(),errors:[],steps:[],complete:false};
const page=await browser.newPage({viewport:{width:960,height:600}});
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
  await page.screenshot({path:resolve(dir,name+'.jpg'),quality:83,type:'jpeg',timeout:120000});
  return record;
}
try{
  await page.goto(host,{waitUntil:'domcontentloaded'});
  await ready();
  await wait(()=>!!document.querySelector('#opening strong')?.textContent);
  assert.equal((await snap('warning')).escape,'warning');
  await page.keyboard.press('Space');
  await page.keyboard.down('ShiftLeft');
  await wait(()=>window.__REGIONS__.snapshot().fall?.flight);
  assert.ok((await snap('flight')).gliding);
  await wait(()=>window.__REGIONS__.snapshot().chronicle.field.escape==='landed');
  await page.keyboard.up('ShiftLeft');
  await wait(()=>window.__REGIONS__.snapshot().stats.sections?.resident>0);
  assert.equal((await snap('landing')).site,'0:0:0');
  await page.keyboard.press('h');
  await page.keyboard.press('j');
  await page.locator('[data-do="log-rafts"]').click();
  await page.locator('[data-do="log-resolve:ferry"]').click();
  assert.equal((await snap('crew')).choice,'ferry');
  await page.reload({waitUntil:'domcontentloaded'});
  await ready();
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
