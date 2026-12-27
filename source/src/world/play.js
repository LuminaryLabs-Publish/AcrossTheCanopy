import {gestures,settings,sound} from './controls.js';
import { buildScene } from './scene.js';
import { display } from './interface.js';
import { slot, createExpedition } from './expedition.js';
import { nearest, onDeck } from './sites.js';
import './world.css';
export function play() {
  const canvas = document.querySelector('#world'),
    host = document.querySelector('#app');
  let loaded;
  try {
    loaded = JSON.parse(localStorage.getItem(slot));
  } catch {}
  const game = createExpedition(loaded),
    scene = buildScene(canvas);
  const save = () => {
    try {
      localStorage.setItem(slot, JSON.stringify(game.save()));
      return true;
    } catch {
      return false;
    }
  };
  host.classList.add('explorer');
  document.title='Across the Canopy · The Common Lift';
  const options=settings(),audio=sound(options.prefs,game.cues());
  const ui = display(host, game, save,options,audio,()=>{
    reset();audio.hush();
  },()=>{first=!first;},()=>{first=false;pitch=-.23;yaw=0;});
  let yaw = 0,
    pitch = -0.23,
    first = false,
    flightLens = 0,

    keys = new Set(),
    jump = false;
  function look(dx, dy) {
    yaw -= dx * 0.004;
    pitch = Math.min(1.1, Math.max(-1.15, pitch - dy * 0.003));
  }
  const reset = () => {
    keys.clear();
    touch.cancel();
    jump = false;
  };
  const touch=gestures(host,canvas,()=>jump=true,look,()=>ui.page);
  addEventListener('pointercancel',reset);
  addEventListener('orientationchange',reset);
  addEventListener('resize',reset);
  addEventListener('blur',()=>{reset();audio.hush();save();});
  document.querySelector('.forest-layer').addEventListener('webglcontextlost',e=>{
    e.preventDefault();reset();save();ui.show('lost');
  });
  addEventListener('pagehide', save);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      reset();audio.hush();
      save();
    }
  });
  addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    let k = e.key.toLowerCase();
    if(k==='tab'&&ui.page){
      const list=[...host.querySelectorAll('section button:not(:disabled)')];
      if((e.shiftKey&&document.activeElement===list[0])||(!e.shiftKey&&document.activeElement===list.at(-1))){
        e.preventDefault();list[e.shiftKey?list.length-1:0].focus();
      }
      return;
    }
    if(k===' '&&document.activeElement?.tagName==='BUTTON'&&ui.page)return;
    if (!ui.page&&(k === ' ' || k.startsWith('arrow'))) e.preventDefault();
    if (e.repeat) return;
    if (k === 'escape') {
      ui.show(ui.page ? '' : 'help');
      reset();
      return;
    }
    const tab = { i: 'bag', j: 'journal', e: 'town', k: 'skills', m: 'map', c: 'craft', n: 'people' }[k];
    if (tab) {
      ui.show(ui.page === tab ? '' : tab);
      reset();
      return;
    }
    if (ui.page) return;
    if (k === 'r') ui.command('rescue');
    if (k === 'v') first = !first;
    if (k === ' ') jump = true;
    keys.add(k);
  });
  addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));
  let last = performance.now(),
    autosave = last,
    elapsed = 0,
    acc = 0,
    paused = false;
  const held = (k) => Number(keys.has(k)||touch.held(k));
  function frame(now) {
    const dt = Math.max(0, Math.min(0.2, (now - last) * 0.001));
    last = now;
    const s = game.read();
    if (!ui.page) {
      paused = false;
      elapsed += dt;
      yaw += (held('arrowleft') - held('arrowright')) * dt * 1.7;
      const [x,z]=touch.axes();
      const forward = z+held('w') - held('s') + held('arrowup') - held('arrowdown'),
        right = x+held('d') - held('a');
      acc += dt;
      while (acc >= 1 / 60) {
        const ground=s.p.grounded,old=s.p.y;
        const msg = game.step(
          {
            dx: Math.cos(yaw) * right - Math.sin(yaw) * forward,
            dz: -Math.sin(yaw) * right - Math.cos(yaw) * forward,
            jump,
            climb: !!held('f'),
            brake: !!held('b'),
            run: !!held('shift'),
            glide: !!held(' ') || !!held('g'),
          },
          1 / 60,
        );
        if(s.p.y>old+10)audio.cue('rescue');
        else if(!ground&&s.p.grounded)audio.cue('land');
        else if(s.p.climbing&&Math.floor(old)!==Math.floor(s.p.y))audio.cue('rope');
        else if(ground&&s.p.grounded&&Math.floor((elapsed-acc)*3)!==Math.floor((elapsed-acc+1/60)*3)&&(forward||right))audio.cue('boot');
        jump = false;
        acc -= 1 / 60;
        if (msg) {
          ui.notify(msg);
          save();
        }
      }
      audio.atmosphere(s.p);
      if (now - autosave >= 6000) {
        autosave = now;
        save();
      }
    } else if (paused) {
      requestAnimationFrame(frame);
      return;
    } else {
      reset();
      paused = true;
    }
    const p = s.p;
    // Smooth the chase distance and field of view together. Keep the manual
    // look axis stable on landing and respect the reduced motion preference.
    const speed = p.gliding ? Math.min(1, (p.airspeed || 0) / 18) : 0;
    flightLens = options.prefs.still ? 0 : flightLens + (speed-flightLens)*(1-Math.exp(-4*dt));
    const d = first ? 0 : 6.4 + flightLens*1.4,
      cam = {
        position: [
          p.x + Math.sin(yaw) * d * Math.cos(pitch),
          p.y + (first ? 1.7 : 1.9) - d * Math.sin(pitch),
          p.z + Math.cos(yaw) * d * Math.cos(pitch),
        ],
        yaw,
        pitch,
        aspect:scene.renderer.mode ? scene.renderer.mode.width/scene.renderer.mode.height : innerWidth/Math.max(1,innerHeight),
        fov: (innerWidth<innerHeight?85:65) + flightLens*(first?6:13),
        far: 720,
      };
    const project = scene.draw(s, cam, options.prefs.still?0:elapsed, first);
    ui.update(project,held("b"));
    requestAnimationFrame(frame);
  }
  globalThis.__COMMON_LIFT__ = Object.freeze({
    snapshot: () => structuredClone(game.read()),
    performance: scene.renderer.getSnapshot,
    save,
  });
  requestAnimationFrame(frame);
  if(!save())ui.notify('Storage unavailable · session only');
}
