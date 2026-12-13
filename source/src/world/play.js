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
  const ui = display(host, game, save);
  let yaw = 0,
    pitch = -0.23,
    first = false,
    drag = null,
    keys = new Set(),
    jump = false;
  function look(dx, dy) {
    yaw -= dx * 0.004;
    pitch = Math.min(1.1, Math.max(-1.15, pitch - dy * 0.003));
  }
  const reset = () => {
    keys.clear();
    drag = null;
    jump = false;
  };
  canvas.onpointerdown = (e) => {
    drag = e.pointerId;
    canvas.setPointerCapture(drag);
  };
  canvas.onpointermove = (e) => {
    if (e.pointerId === drag) look(e.movementX, e.movementY);
  };
  canvas.onlostpointercapture = () => (drag = null);
  addEventListener('blur', reset);
  addEventListener('pagehide', save);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      reset();
      save();
    }
  });
  addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    let k = e.key.toLowerCase();
    if (k === ' ' || k.startsWith('arrow')) e.preventDefault();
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
  const held = (k) => Number(keys.has(k));
  function frame(now) {
    const dt = Math.max(0, Math.min(0.2, (now - last) * 0.001));
    last = now;
    const s = game.read();
    if (!ui.page) {
      paused = false;
      elapsed += dt;
      yaw += (held('arrowleft') - held('arrowright')) * dt * 1.7;
      const forward = held('w') - held('s') + held('arrowup') - held('arrowdown'),
        right = held('d') - held('a');
      acc += dt;
      while (acc >= 1 / 60) {
        const msg = game.step(
          {
            dx: Math.cos(yaw) * right - Math.sin(yaw) * forward,
            dz: -Math.sin(yaw) * right - Math.cos(yaw) * forward,
            jump,
            run: !!held('shift'),
            glide: !!held(' ') || !!held('g'),
          },
          1 / 60,
        );
        jump = false;
        acc -= 1 / 60;
        if (msg) {
          ui.notify(msg);
          save();
        }
      }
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
    const p = s.p,
      d = first ? 0 : 6.4,
      cam = {
        position: [
          p.x + Math.sin(yaw) * d * Math.cos(pitch),
          p.y + (first ? 1.7 : 1.9) - d * Math.sin(pitch),
          p.z + Math.cos(yaw) * d * Math.cos(pitch),
        ],
        yaw,
        pitch,
        fov: 65,
        far: 720,
      };
    const project = scene.draw(s, cam, elapsed, first);
    ui.update(project);
    requestAnimationFrame(frame);
  }
  globalThis.__COMMON_LIFT__ = Object.freeze({
    snapshot: () => structuredClone(game.read()),
    performance: scene.renderer.getSnapshot,
    save,
  });
  requestAnimationFrame(frame);
  if (!loaded) ui.notify('WASD to move · Drag to look · Hold Space to glide · E to meet the crew');
}
