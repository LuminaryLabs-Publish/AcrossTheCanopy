import {createLivingForest} from './providers/living-forest.js';
import './style.css';
import { createAcrossTheCanopyRuntime } from './game/nexus-runtime.js';
import { createGameSession, FIXED_DELTA } from './game/game-session.js';
import { createCaptureDirector } from './game/capture-director.js';
import { createWorkerProvider } from './providers/worker-provider.js';
import { createNexusGLProvider } from './providers/nexusgl-provider.js';
import { createNexusGLPickAdapter } from './adapters/nexusgl-pick.js';
import { createBrowserInputAdapter } from './adapters/browser-input.js';

async function bootstrap() {
  const canvas = document.querySelector('#world');
  if (!canvas) throw new Error('Across the Canopy requires the #world canvas.');
  const quality=new URLSearchParams(location.search).get('quality');
  const uhd=quality==='4k' || (!quality && innerWidth*devicePixelRatio>=3840 && innerHeight*devicePixelRatio>=2160);
  const captureEnabled = new URLSearchParams(location.search).get('capture') === '1';
  const surface = {
    surfaceId: 'atc:surface/main',
    width: uhd ? 3840 : 2560,
    height: uhd ? 2160 : 1440,
    pixelRatio: 1
  };
  const renderLimits = { backend: 'wasm', memoryBudgetBytes: 192 * 1024 ** 2, maxResourceBytes: 64 * 1024 ** 2, maxFragments: 262144 };
  const workerProvider = createWorkerProvider(renderLimits);
  const runtime = createAcrossTheCanopyRuntime({
    treeCount: 2300,
    surface,
    graphicsLanguage: { ...renderLimits, selection: { provider: workerProvider, reservationBytes: 416 * 1024 ** 2 } }
  });
  let provider;
  if (new URLSearchParams(location.search).get('renderer') !== 'wasm') {
    try { provider = createLivingForest(canvas,runtime.graphicsLanguage); }
    catch (error) {
      if (['4k','cinema'].includes(new URLSearchParams(location.search).get('quality'))) throw error;
      console.warn('Forest initialization failed',error);
    }
  }
  provider ??= createNexusGLProvider({ graphics: runtime.graphicsLanguage, canvas, ...surface, onError: (error) => console.error('NexusGL frame failed.', error) });
  let session = null;
  const capture = captureEnabled ? createCaptureDirector({
    dispatch: (action) => session.dispatch(action),
    setPlayer: (descriptor) => session.setPlayer(descriptor),
    setCamera: (descriptor) => session.setCamera(descriptor),
    setFov: (value) => session.setFov(value),
    getStory: () => session.getStory()
  }) : null;
  session = createGameSession({ runtime, provider, capture, ...surface });
  await session.initialize({ surface: canvas, ...surface });

  if(new URLSearchParams(location.search).get('resume')==='1'){
    try{session.load();}catch(error){console.warn('Unavailable signal checkpoint',error);}
  }
  const picker = createNexusGLPickAdapter({ getPacket: () => provider.getPickContext().packet ?? session.getPacket() });
  const input = captureEnabled ? null : createBrowserInputAdapter({
    canvas,
    pick: picker.pick,
    getPresentation: session.getPresentation,
    dispatch: session.dispatch,
    setLook: session.setLook,
    setMovement: session.setMovement,
    setFov: session.setFov
  });

  let previous = performance.now();
  // Round the display clock to the nearest simulation tick. Fractional
  // 16.6/16.7 ms display timestamps otherwise skip a tick and then spend
  // the next refresh catching up. Fixed step size and save time stay intact.
  let accumulator = FIXED_DELTA * .5;
  let running = true;
  function frame(now) {
    if (!running) return;
    accumulator = Math.min(0.25, accumulator + Math.max(0, (now - previous) / 1000));
    previous = now;
    while (accumulator >= FIXED_DELTA) {
      session.step(FIXED_DELTA, { present: accumulator < FIXED_DELTA * 2 });
      accumulator -= FIXED_DELTA;
    }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);

  function resize() {
    session.resize(
      surface.width,
      surface.height,
      1
    );
  }
  addEventListener('resize', resize, { passive: true });
  addEventListener('pagehide', () => {
    running = false;
    input?.dispose();
    provider.dispose();
  }, { once: true });
  addEventListener('pageshow', (event) => {
    if (event.persisted) location.reload();
  });

  const getRenderDiagnostics = () => provider.capabilities?.backend === 'webgl2'
    ? { backend: 'webgl2', status: 'ready', ...provider.getSnapshot() }
    : workerProvider.getDiagnostics();

  globalThis.__ACROSS_THE_CANOPY__ = Object.freeze({
    getSnapshot: session.getSnapshot,
    getRenderDiagnostics,
    getMovementDiagnostics: () => { const state=runtime.engine.n.actionLocomotion.getState(); return {sequence:state.sequence,operationReceipts:Object.keys(state.operationReceipts??{}).length,serializedBytes:new TextEncoder().encode(JSON.stringify(state)).length}; },
    getDisplayedView: () => { const p=provider.getPickContext().packet; return p ? { camera: structuredClone(p.camera), revision: p.revision } : null; },
    getPerformanceSnapshot: () => ({ provider: provider.getSnapshot(), execution: getRenderDiagnostics() }),
    captureFrame: provider.getCompletedFrame,
    save: session.save,
    load: (...args) => { input?.setFocusId(null); return session.load(...args); },
    reset: () => { input?.setFocusId(null); return session.reset(); },
    capabilities: session.capabilities
  });
}

async function start(){
 document.documentElement.dataset.build=typeof __ATC_BUILD__==='string'?__ATC_BUILD__:''
 const params=new URLSearchParams(location.search)
 if(!params.has('story')&&!params.has('capture')&&params.get('renderer')!=='wasm'&&document.createElement('canvas').getContext('webgl2')){
   if (params.get('world') !== 'lift') {
     const {play}=await import('./regions/play.js')
     return play(params)
   }
   const {play}=await import('./world/play.js')
   return play()
 }
 if(!params.has('story')&&!params.has('capture')){
   const notice=document.createElement('p')
   notice.className='boot-error'
   notice.innerHTML='Across the Canopy needs WebGL2. <a href="">Retry</a>'
   document.querySelector('#app').replaceChildren(notice)
   return
 }
 document.title='The Upward Signal · Across the Canopy'
 await bootstrap()
 const link=document.createElement('a')
 link.className='signal-back'
 link.href='./'
 link.textContent='Canopy ↗'
 link.setAttribute('aria-label','Return to the canopy')
 document.body.append(link)
}
start().catch((error) => {
  console.error('Across the Canopy failed to start.', error);
  document.documentElement.dataset.boot = 'failed';
  const notice = document.createElement('p');
  notice.className = 'boot-error';
  notice.setAttribute('role', 'alert');
  notice.textContent = `Across the Canopy could not start NexusGL. Reload to retry. ${error.message}`;
  const retry=document.createElement('a');
  retry.href=location.href;retry.textContent=' Retry now';notice.append(retry);
  document.querySelector('#app')?.replaceChildren(notice);
});
