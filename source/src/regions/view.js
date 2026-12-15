import { createLivingForest } from '../providers/living-forest.js';
import { flyer } from '../world/courier.js';
import { siteAt } from './atlas.js';
import { createStream } from './stream.js';
import { timber } from './timber.js';
import { crossings, cabin } from './routes.js';
import { settlement, villageLife, villageObstacles } from './village.js';
import { airAt } from './soar.js';
import { visitor } from './trade.js';
import { Joinery, brass, ink, cedar, hemp, glow, jade, paper, tint } from './village-mesh.js';

function assemble(chunks, x = 0, y = 0, z = 0) {
  const data = new Float32Array(chunks.reduce((sum, chunk) => sum + chunk.length, 0));
  let head = 0;
  for (const c of chunks) {
    data.set(c, head);
    head += c.length;
  }
  for (let i = 0; i < data.length; i += 10) {
    data[i] += x;
    data[i + 1] += y;
    data[i + 2] += z;
  }
  return data;
}

function gear(p, book) {
  const m = new Joinery(),
    c = Math.cos(p.facing),
    s = Math.sin(p.facing);
  const q = (u, h, v) => [p.x + c * u + s * v, p.y + h, p.z - s * u + c * v];
  if (book.rig === 'frame') {
    for (const w of [-0.25, 0.25]) {
      m.rod(q(w, 0.64, 0.28), q(w, 1.63, 0.28), 0.037, ink);
      m.rod(q(w, 0.7, 0.28), q(w, 0.7, 0.65), 0.041, brass);
    }
    if (book.cargo) {
      for (let n = 0; n < 4; n++) {
        const h = 0.75 + n * 0.19;
        m.rod(q(-0.31, h, 0.43), q(0.31, h, 0.43), 0.18, n % 2 ? cedar : jade, 4, 0.18, true);
      }
      for (const w of [-0.2, 0.2]) m.rod(q(w, 0.67, 0.62), q(w, 1.48, 0.62), 0.026, hemp);
    }
  }
  if (book.tool) {
    m.rod(q(0.34, 0.68, 0), q(0.45, 0.99, 0.06), 0.034, ink);
    for (const w of [-1, 1]) m.rod(q(0.45, 0.99, 0.06), q(0.46 + w * 0.07, 1.08, 0), 0.026, brass);
  }
  return m.finish();
}

// Windborne catkins follow the same uplift as the sail. Turquoise tips mark lift.
function weather(s, origin) {
  const { site, p, air, book } = s,
    out = new Joinery();
  const lift = airAt(site, site.x, site.y, site.z - 26, book.clock).y;
  const t = book.clock,
    x = site.x - origin[0],
    y = site.y - origin[1],
    z = site.z - origin[2];
  const blue = tint(0x81f0df, 11);
  for (let i = 0; i < 82; i++) {
    const d = i * 0.754877666,
      u = (d + t * (0.024 + 0.018 * lift)) % 1;
    const a = d * 6.283 + t * 0.65 + u * 2.2,
      r = 4 + 4.4 * Math.sin(i * 13) ** 2;
    const v = [x + Math.cos(a) * r, y - 7 + 32 * u, z - 26 + Math.sin(a) * r];
    const w = (1 - Math.abs(2 * u - 1)) * 0.13;
    out.tri(
      v,
      [v[0] + w, v[1] + 0.17, v[2] - w],
      [v[0] - 0.35 * Math.sin(a), v[1] + 0.16 * lift, v[2] + 0.35 * Math.cos(a)],
      i % 4 ? blue : glow,
    );
  }
  const vel = [air.x - p.vx, air.y - p.vy, air.z - p.vz];
  for (let n = 1; n <= 96; n++) {
    const point = [p.x, p.y, p.z].map(
      (v, i) =>
        ((((Math.sin(n * (i + 1) * 87.17) * 750 + t * [air.x * 0.38, -0.64, air.z * 0.48][i] - v) % 36) +
          54) %
          36) -
        18 +
        v -
        origin[i],
    );
    const tip = point.map((e, i) => e + vel[i] * (p.gliding ? 0.029 : 0.011));
    const w = 0.019 + 0.024 * Math.cos(n) ** 2;
    out.tri(point, [point[0] + w, point[1] + w, point[2] + w], tip, n % 3 ? paper : glow);
  }
  return out.finish();
}

export function chase(s, aspect, first, still) {
  const { p, site, yaw } = s;
  const pitch = Math.max(-1.44, Math.min(1.17, s.pitch + (still ? 0 : 0.39 * p.tilt * p.wings)));
  const eye = p.y + (first ? 1.61 : 1.29);
  const dx = Math.sin(yaw) * Math.cos(pitch),
    dz = Math.cos(yaw) * Math.cos(pitch);
  let back = first ? 0 : (4.15 + (still ? 0 : 2.65 * p.wings)) / Math.min(1, Math.sqrt(aspect));
  // Keep the lens on the player's side of the nearest roof or trunk.
  const objects = villageObstacles(site, s.book.sites[site.id]);
  for (const tree of s.terrain.terrain(site, s.book.day).stand.trees) {
    if (tree.role !== 'ancient') continue;
    for (let n = 1; n < tree.path.length; n++) {
      const [x, y, z, r] = tree.path[n];
      if (site.y + y >= eye) {
        objects.push({ x, z, r, h: y + 12 });
        break;
      }
    }
  }
  for (let t = 0.4; t < back; t += 0.22) {
    const x = p.x + dx * t - site.x,
      z = p.z + dz * t - site.z,
      y = eye - Math.sin(pitch) * t - site.y;
    if (y >= -0.7 && objects.some((o) => y < o.h + 0.2 && Math.hypot(x - o.x, z - o.z) < o.r + 0.2))
      back = Math.max(0.19, t - 0.29);
  }
  return {
    position: [p.x + dx * back, eye - Math.sin(pitch) * back + (first ? 0 : 0.45), p.z + dz * back],
    yaw,
    roll: still ? 0 : p.bank * 0.085,
    pitch: pitch - (first ? 0 : 0.067),
    fov: still ? 74 : p.fov,
    aspect,
    far: 510,
    near: 0.055,
  };
}

export function openView(canvas, s) {
  const visible = new Map(),
    stream = createStream(s.config, siteAt);
  const renderer = createLivingForest(canvas, null, {
    regional: true,
    seed: s.config.seed,
    staticMeshes: [],
    exclude: () => false,
  });
  if (!renderer) throw Error('WebGL2 is required for the forest.');
  let origin = [0, 0, 0],
    frame = 0,
    climate = null,
    report = {},
    last = 0;
  const stats = () => ({ ...renderer.getSnapshot(), stream: stream.stats(), ...report });
  function draw(first, still) {
    const begin = performance.now(),
      { p, book, site, terrain } = s;
    const camera = chase(s, canvas.clientWidth / Math.max(1, canvas.clientHeight), first, still);
    const positions = [p.x, p.y, p.z];
    if (positions.some((v, i) => Math.abs(v - origin[i]) > 768)) {
      const next = positions.map((v) => Math.round(v / 1024) * 1024);
      for (const [id, old] of visible)
        visible.set(id, { ...old, data: assemble([old.data], ...origin.map((v, i) => v - next[i])) });
      origin = next;
    }
    const near = stream.update(p, camera);
    const chosen = new Set(near.map((r) => r.site.id));
    for (const id of visible.keys()) if (!chosen.has(id)) visible.delete(id);
    let builds = 0,
      bytes = 0;
    for (const { site: a, lod } of near) {
      const old = visible.get(a.id);
      if (old?.lod === lod && old.day === book.day) continue;
      if (builds && performance.now() - begin > 5) break;
      const record = terrain.terrain(a, book.day);
      const data = assemble(
        [timber(a, record.stand, lod), settlement(a, lod), crossings(s.config, a, lod)],
        a.x - origin[0],
        a.y - origin[1],
        a.z - origin[2],
      );
      visible.set(a.id, { data, lod, day: book.day });
      bytes += data.byteLength;
      builds++;
    }
    const built = performance.now();
    const player = positions.map((v, i) => v - origin[i]);
    const local = { ...p, x: player[0], y: player[1], z: player[2] };
    const actors = [];
    const casters = [];
    for (const { site: a, distance } of near) {
      if (visible.get(a.id)?.lod !== 0) continue;
      if (distance < 64) casters.push(a.id);
      const localAir = airAt(a, a.x + 7, a.y + 9, a.z - 7, book.clock);
      const life = villageLife(a, visitor(book, a), localAir, book.clock);
      actors.push(assemble([life], a.x - origin[0], a.y - origin[1], a.z - origin[2]));
    }
    if (!first)
      actors.push(
        flyer({ phase: s.phase, p: local, pack: { equipment: { boots: true, charm: true } } }, p.facing),
        gear(local, book),
      );
    if (s.ride) actors.push(cabin(local));
    const dynamic = [
      ['crew', assemble(actors)],
      ['thermal', weather(s, origin)],
    ];
    const target = [site.light, site.moisture, site.gap, 1];
    const f = 1 - Math.exp(-3 * (s.elapsed - last));
    last = s.elapsed;
    climate = climate ? climate.map((v, i) => v + (target[i] - v) * f) : target;
    const elevation = camera.position[1];
    camera.position = camera.position.map((v, i) => v - origin[i]);
    const queued = performance.now();
    renderer.executePass({
      packet: {
        regions: visible,
        visible: [...visible.keys()],
        casters,
        dynamic,
        camera,
        player,
        elapsed: s.elapsed,
        breeze: [s.air.x, s.air.y, s.air.z],
        climate,
        elevation,
        revision: ++frame,
      },
    });
    const end = performance.now();
    if (builds) stream.observeLoad(end - begin);
    report = {
      ready: visible.size,
      builds,
      buildMs: built - begin,
      actorsMs: queued - built,
      uploadBytes: bytes,
      meshBytes: [...visible.values()].reduce((a, b) => a + b.data.byteLength, 0),
      submitMs: end - queued,
      frameMs: end - begin,
    };
  }
  return { draw, stats, dispose: renderer.dispose };
}
