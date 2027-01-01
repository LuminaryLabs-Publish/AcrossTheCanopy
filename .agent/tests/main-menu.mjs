// Run after npm run validate. Use a fresh Chrome profile and production bytes.
// No injected screenshots, fixtures or camera poses. Navigate with normal input.
import assert from 'node:assert/strict';
import {mkdirSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {withPreview} from '../app/capture.mjs';
import {base,sha} from '../app/store.mjs';
import {buildId} from '../../source/build-id.mjs';

const {chromium}=await import(process.env.PLAYWRIGHT_MODULE??'playwright');
const out=process.env.CANOPY_MENU_OUT??join(base,'../evidence/city');
mkdirSync(out,{recursive:true});
const report={build:buildId(),engine:'c4820cd95900292ed1a704b8fbbc41e8580e0e51',
  test:'Production Vite preview, Chrome headless, device scale 1, native WebGL2 offscreen. No display certification.',
  checks:[],frames:[],errors:[]};
function pass(name){report.checks.push(name);console.log('Passed',name)}
const viewport={width:3840,height:2160};
await withPreview(async url=>{
  const browser=await chromium.launch({headless:true,channel:process.env.CHROME_PATH?undefined:'chrome',
    executablePath:process.env.CHROME_PATH,args:['--enable-gpu','--disable-software-rasterizer','--mute-audio',
      ...(process.platform==='win32'?['--use-angle=d3d11']:[])]});
  try{
    const page=await browser.newPage({viewport,deviceScaleFactor:1});
    page.setDefaultTimeout(60000);
    page.on('pageerror',e=>{report.errors.push(e.message);console.log(e.message)});
    page.on('console',m=>{if(m.type()==='error')report.errors.push(m.text().slice(0,220))});
    const click=id=>page.locator('[data-action="'+id+'"]').first().click();
    const press=key=>page.keyboard.press(key);
    const menu=async()=>{
      await page.waitForFunction(()=>document.documentElement.dataset.boot==='menu'&&
        document.querySelector('#folio canvas')?.dataset.status==='ready');
      await page.evaluate(()=>document.fonts.ready);
      assert.equal(await page.evaluate(()=>document.documentElement.dataset.build),report.build);
      assert.equal(await page.evaluate(()=>!!window.__REGIONS__),false);
    };
    async function game(){
      await page.waitForFunction(()=>window.__REGIONS__&&!document.querySelector('#folio')&&!document.querySelector('#app').inert);
      return page.evaluate(()=>{
        const s=window.__REGIONS__.snapshot();
        return {seed:s.config.seed,opening:!!s.fall,gliding:s.p.gliding,y:s.p.y,t:s.incident?.seconds,still:s.still};
      });
    }
    async function snap(name,selector='#folio canvas'){
      const row=await page.evaluate(selector=>{
        const canvas=document.querySelector(selector),gl=canvas.getContext('webgl2');
        const e=gl.getExtension('WEBGL_debug_renderer_info');
        return {width:gl.drawingBufferWidth,height:gl.drawingBufferHeight,renderer:e&&gl.getParameter(e.UNMASKED_RENDERER_WEBGL),
          lost:gl.isContextLost(),error:gl.getError(),scale:devicePixelRatio};
      },selector);
      assert.deepEqual([row.width,row.height,row.scale,row.lost,row.error],[3840,2160,1,false,0]);
      assert.ok(row.renderer&&!/swiftshader|llvmpipe|software|basic render/i.test(row.renderer));
      const png=await page.screenshot({type:'png',scale:'device',timeout:90000});
      assert.deepEqual([png.readUInt32BE(16),png.readUInt32BE(20)],[3840,2160]);
      assert.ok(png.length>120000);
      writeFileSync(join(out,name+'.png'),png);
      report.frames.push({...row,name,sha:sha(png),bytes:png.length});
      console.log('3840x2160',name,png.length);
    }
    await page.goto(url,{waitUntil:'domcontentloaded'});
    await menu();
    assert.equal(await page.evaluate(()=>localStorage.length),0);
    assert.equal(await page.locator('[data-action=continue]').isDisabled(),true);
    assert.equal(await page.locator('[data-action=load]').isDisabled(),true);
    assert.equal(await page.evaluate(()=>document.activeElement.dataset.action),'new');
    pass('Fresh menu before game startup');
    await page.waitForFunction(()=>document.querySelector('#folio canvas').dataset.shot==='forest');
    await page.waitForTimeout(860);
    assert.equal(await page.locator('#folio canvas').getAttribute('data-bands'),'6');
    assert.equal(await page.locator('#folio canvas').getAttribute('data-format'),'RGBA16F');
    assert.ok(Number(await page.locator('#folio canvas').getAttribute('data-horizon'))>=128);
    await snap('01-Forest');
    await page.waitForFunction(()=>document.querySelector('#folio canvas').dataset.shot==='rim');
    await page.waitForTimeout(1300);
    await snap('02-Rim');
    await page.waitForFunction(()=>document.querySelector('#folio canvas').dataset.shot==='rimwatch');
    await snap('03-Rimwatch');
    await page.waitForTimeout(1000);
    const measure=msLimit=>page.evaluate(async limit=>{
      const times=[];
      await new Promise(resolve=>{
        const sample=t=>{
          times.push(t);
          if(t-times[0]<limit)requestAnimationFrame(sample);else resolve();
        };
        requestAnimationFrame(sample);
      });
      const dt=times.slice(1).map((v,i)=>v-times[i]).sort((a,b)=>a-b);
      const ms=times.at(-1)-times[0];
      const rnd=v=>Math.round(v*100)/100;
      const percentile=p=>rnd(dt[Math.ceil(dt.length*p)-1]);
      return {frames:dt.length,ms:rnd(ms),fps:rnd(1000*dt.length/ms),p50:percentile(.5),p95:percentile(.95),
        p99:percentile(.99),worst:percentile(1),over25ms:dt.filter(t=>t>25).length};
    },msLimit);
    report.menu=await measure(8500);
    console.log(report.menu);
    // Keep PNG encoding and forced recovery outside the full route trace.
    await page.reload({waitUntil:'domcontentloaded'});
    await menu();
    report.flight=await measure(14500);
    console.log('Forest into Rimwatch',report.flight);
    assert.equal(await page.locator('#folio canvas').getAttribute('data-shot'),'rimwatch');
    await press('ArrowDown');await press('Enter');
    await page.locator('[data-action=motion]').waitFor();
    await click('quality');await click('quality');
    await click('sound');
    await page.mouse.move(2560,680);
    await snap('04-Settings');
    await click('motion');
    await page.reload({waitUntil:'domcontentloaded'});await menu();await click('settings');
    assert.match(await page.locator('[data-action=motion]').innerText(),/reduced/i);
    assert.match(await page.locator('[data-action=sound]').innerText(),/muted/i);
    assert.match(await page.locator('[data-action=quality]').innerText(),/native 4k/i);
    await click('motion');await press('Escape');
    pass('Keyboard controls and persisted options');
    await page.evaluate(async()=>{
      const canvas=document.querySelector('#folio canvas');
      const gl=canvas.getContext('webgl2'),control=gl.getExtension('WEBGL_lose_context');
      if(!control)throw Error('Context recovery extension unavailable');
      const wait=type=>new Promise(resolve=>canvas.addEventListener(type,resolve,{once:true}));
      const lost=wait('webglcontextlost');
      control.loseContext();await lost;
      await new Promise(r=>setTimeout(r,240));
      const ready=wait('webglcontextrestored');
      control.restoreContext();await ready;
      if(canvas.dataset.status!=='ready'||gl.isContextLost())throw Error('Menu recovery failed');
    });
    pass('Forced context loss and restore');
    const old=await page.locator('#folio canvas').elementHandle();
    await click('new');await page.waitForSelector('#folio.busy');
    report.opening=await game();
    assert.equal(report.opening.seed,41731);assert.equal(report.opening.opening,true);
    assert.equal(await old.evaluate(el=>!el.isConnected),true);
    await snap('05-Skywell','.forest-layer');
    await press('Space');
    await page.waitForFunction(()=>window.__REGIONS__.snapshot().p.gliding);
    await page.waitForTimeout(1450);
    await snap('06-Flight','.forest-layer');
    await press('Escape');
    await page.locator('dialog [data-do=main-menu]').click();
    await menu();
    const primary=await page.evaluate(()=>{
      const k=Object.keys(localStorage).find(k=>k.startsWith('atc:regions:v1:world:'));
      return {key:k,value:localStorage.getItem(k)};
    });
    assert.ok(JSON.parse(primary.value).passage.pilot.gliding);
    pass('New Journey, jump, pause and save');
    await click('new');
    assert.equal((await game()).opening,true);
    assert.equal(await page.evaluate(k=>localStorage.getItem(k),primary.key),primary.value);
    await press('Escape');
    await page.locator('dialog [data-do=main-menu]').click();
    await menu();await click('load');
    await page.mouse.move(2700,1100);
    assert.equal(await page.locator('[data-action=slot]').count(),2);
    await page.waitForTimeout(400);
    assert.match(await page.locator('#folio nav').innerText(),/journey 2/i);
    assert.match(await page.locator('#folio nav').innerText(),/in flight/i);
    await snap('07-Journeys');
    await page.locator('[data-action=slot]').filter({hasText:'Original'}).click();
    report.loaded=await game();
    assert.equal(report.loaded.gliding,true);
    await press('Escape');await page.locator('dialog [data-do=main-menu]').click();await menu();
    await snap('08-Continue');
    await click('continue');
    report.continued=await game();
    assert.equal(report.continued.gliding,true);
    pass('Separate campaign slots, Load Game and airborne Continue');
    await page.goto(url+'?seed=733',{waitUntil:'domcontentloaded'});
    assert.equal((await game()).seed,733);
    pass('Direct seed entry');
    await page.close();

    const touch=await browser.newPage({viewport:{width:390,height:844},deviceScaleFactor:1,hasTouch:true,reducedMotion:'reduce'});
    touch.on('pageerror',e=>report.errors.push(e.message));
    await touch.goto(url);
    await touch.locator('#folio.still button[data-action=settings]').tap();
    await touch.locator('[data-action=back]').tap();
    const inside=()=>touch.evaluate(()=>[...document.querySelectorAll('#folio button')].every(el=>{
      const b=el.getBoundingClientRect();
      return b.left>=0&&b.top>=0&&b.bottom<=innerHeight&&b.right<=innerWidth;
    }));
    assert.ok(await inside());
    await touch.setViewportSize({width:844,height:390});
    await touch.waitForTimeout(200);
    assert.ok(await inside());
    await touch.locator('[data-action=new]').tap();
    await touch.waitForFunction(()=>window.__REGIONS__&&!document.querySelector('#folio'));
    assert.equal(await touch.evaluate(()=>window.__REGIONS__.snapshot().still),true);
    await touch.close();pass('Portrait, landscape, touch and reduced motion');
    assert.deepEqual(report.errors,[]);
    report.complete=true;
  }catch(err){report.errors.push(err.message);throw err}
  finally{
    writeFileSync(join(out,'verification.json'),JSON.stringify(report,null,2)+'\n');
    await browser.close();
  }
});
