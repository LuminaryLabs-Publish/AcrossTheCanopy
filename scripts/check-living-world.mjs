// Local production build, isolated browser context, ordinary player controls.
import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {buildId} from '../source/build-id.mjs';
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE??'playwright');
const host=process.argv[2]??'http://127.0.0.1:4173/';
const dir=resolve(process.argv[3]??'evidence/living-world');
await mkdir(dir,{recursive:true});
const browser=await chromium.launch({executablePath:process.env.CHROME_PATH,
  args:['--enable-unsafe-swiftshader','--use-angle=swiftshader','--disable-dev-shm-usage','--mute-audio']});
const report={build:buildId(),browser:browser.version(),checks:[],errors:[],complete:false};
const page=await browser.newPage({viewport:{width:900,height:555},reducedMotion:'reduce'});
const trace=(name,data={})=>{console.log(name,JSON.stringify(data));report.checks.push({name,...data});};
const fail=error=>{console.error(String(error));report.errors.push(String(error));};
page.on('pageerror',fail);
page.on('console',msg=>{if(msg.type()==='error')fail(msg.text());});
page.setDefaultTimeout(180000);
// Pace software WebGL explicitly to keep snapshots reproducible on CPU-only
// machines. This is a functional test, never a timing qualification.
await page.addInitScript(()=>{
  const next=requestAnimationFrame.bind(window);
  let cleanups=[],timer=performance.now();
  window.requestAnimationFrame=fn=>{
    const at=cleanups.push(fn);
    return at;
  };
  window.__advanceFrame=()=>{
    const callbacks=cleanups;cleanups=[];
    timer=Math.max(timer,performance.now())+460;
    for(const fn of callbacks)fn(timer);
    return new Promise(resolve=>next(()=>resolve()));
  };
});
const frame=()=>page.evaluate(()=>window.__advanceFrame());
const capture=async name=>page.screenshot({path:resolve(dir,name+'.jpg'),quality:83,type:'jpeg'});
async function ready(exists){
  await page.waitForFunction(expr=>!!window[expr]||document.querySelector('.boot-error'),exists,{polling:200});
  assert.ok(await page.evaluate(expr=>!!window[expr],exists),await page.locator('body').innerText());
  assert.equal(await page.evaluate(()=>document.documentElement.dataset.build),report.build);
}
async function open(query=''){
  await page.goto(host+query,{waitUntil:'domcontentloaded'});
  await ready('__REGIONS__');
}
const snap=()=>page.evaluate(()=>{
  const s=window.__REGIONS__.snapshot();
  return {seed:s.config.seed,site:s.site.id,journal:s.chronicle,weather:s.conditions?.label,
    town:s.city,glide:s.p.gliding,production:s.production?.version,panel:s.panel};
});
const click=id=>page.locator('[data-do="'+id+'"]').first().click({force:true});
try{
  await open('?training=1');
  const initial=await snap();
  assert.equal(initial.production,1);
  assert.equal(initial.journal.flight,'walking');
  trace('home',initial);
  await capture('arrival');
  await page.keyboard.down('w');
  for(let i=0;i<5&&(await snap()).journal.walked<6;i++)await frame();
  await page.keyboard.up('w');
  await page.keyboard.press('r');
  await page.keyboard.press('j');
  await capture('journal');
  await click('log-fit');
  await click('log-mast');
  await click('log-garden');
  assert.equal((await snap()).journal.flight,'earned');
  const mast=(await snap()).journal.masts[initial.site];
  assert.ok(mast);
  assert.ok((await snap()).journal.gardens[initial.site]);
  trace('walking, fitting and building',{mast});
  await click('close');
  await page.reload({waitUntil:'domcontentloaded'});
  await ready('__REGIONS__');
  assert.equal((await snap()).journal.masts[initial.site],mast);
  assert.ok((await snap()).journal.gardens[initial.site]);
  await capture('changed');
  await page.keyboard.press('m');
  assert.ok((await page.locator('dialog section').innerText()).includes('Rimwatch'));
  await click('city-well-1');
  assert.equal((await snap()).panel,'');
  trace('charted bearing');
  await click('logbook');
  await page.getByText('Field notes and backups',{exact:true}).click({force:true});
  const pending=page.waitForEvent('download');
  await click('backup');
  const file=await pending;
  const backup=await file.path();
  await click('log-pause');
  assert.equal((await snap()).journal.paused,true);
  await page.getByText('Field notes and backups',{exact:true}).click({force:true});
  const chooser=page.waitForEvent('filechooser');
  await click('restore');
  page.once('dialog',d=>d.accept());
  await Promise.all([page.waitForEvent('domcontentloaded'),(await chooser).setFiles(backup)]);
  await ready('__REGIONS__');
  assert.equal((await snap()).journal.paused,false);
  trace('cold load and backup restore');
  await click('logbook');
  await click('log-lift');
  await ready('__COMMON_LIFT__');
  await frame();await capture('lift');
  await page.locator('a.sign').click({force:true});
  await ready('__REGIONS__');
  assert.equal((await snap()).journal.active,'lift');
  await click('logbook');
  await click('log-leave');
  await click('log-signal');
  await ready('__ACROSS_THE_CANOPY__');
  await frame();await capture('signal');
  const rect=await page.locator('a.signal-back').boundingBox();
  assert.ok(rect&&rect.y+rect.height<.8*page.viewportSize().height);
  await page.locator('a.signal-back').click({force:true});
  await ready('__REGIONS__');
  assert.equal((await snap()).journal.active,'signal');
  trace('both adventures and return');
  await page.setViewportSize({width:390,height:780});
  await click('logbook');
  assert.ok(await page.locator('dialog section').evaluate(el=>el.scrollWidth<=el.clientWidth+1));
  await capture('portrait');
  await click('close');
  await page.setViewportSize({width:800,height:480});
  await open('?seed=115202&layout=1&quality=cinema&wilds=1');
  const preview=await snap();
  assert.equal(preview.seed,115202);
  assert.equal(preview.journal.flight,'free');
  trace('cinema',preview);
  await capture('canopy');
  await page.keyboard.press('Digit3');
  await frame();
  await capture('descent');
  await open('?world=regions&generation=1&seed=779943');
  assert.equal((await snap()).journal,null);
  trace('first generation slot');
  await open();
  assert.equal((await snap()).journal.flight,'earned');
  assert.equal((await snap()).seed,41731);
  trace('returned to original slot');
  assert.deepEqual(report.errors,[]);
  report.complete=true;
} catch(error){
  fail(error.stack);
  await capture('failure').catch(()=>{});
  process.exitCode=1;
} finally {
  await writeFile(resolve(dir,'report.json'),JSON.stringify(report,null,2));
  await browser.close();
}
