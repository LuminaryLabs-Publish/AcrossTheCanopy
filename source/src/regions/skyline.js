import { siteAt, STEP, HEIGHT, TOP } from './atlas.js';
import { skyline, skylinePair } from './growth.js';
import { ramp } from './depth.js';

const size = 96,
  width = 144;
export const solar = (x, y, z) => [x + 0.68 * y, z - 0.38 * y];
// A cached transmittance map in the same sheared sun space as the near
// shadow pass. Sample at world addresses even beyond the draw distance.
export function lightTile(cfg, p) {
  const [sx, sz] = solar(p.x, p.y, p.z);
  const x = Math.round(sx / 36) * 36,
    z = Math.round(sz / 36) * 36;
  const j = Math.min(0, Math.round((p.y - TOP) / HEIGHT));
  const mask = new Uint8Array(size * size).fill(255);
  let count = 0;
  function block(u, v, r, transmission) {
    const cx = ((u - x) * size) / width + size * 0.5,
      cy = ((v - z) * size) / width + size * 0.5;
    const radius = r * (size / width);
    for (let row = Math.max(0, Math.floor(cy - radius)); row < Math.min(size, cy + radius); row++)
      for (let col = Math.max(0, Math.floor(cx - radius)); col < Math.min(size, cx + radius); col++) {
        const d2 = ((col + 0.5 - cx) ** 2 + (row + 0.5 - cy) ** 2) / (radius * radius);
        if (d2 < 1) mask[row * size + col] *= transmission + (1 - transmission) * ramp(0.62, 1, d2);
      }
  }
  // Trace upwards first. Opaque layers terminate early. At extreme depths
  // the remaining unresolved volume is conservatively treated as opaque.
  const ceiling = Math.min(0, j + 48);
  for (let layer = j; layer <= ceiling; layer++) {
    const h = TOP + layer * HEIGHT,
      i0 = Math.round((x - 0.68 * h) / STEP),
      k0 = Math.round((z + 0.38 * h) / STEP);
    for (let i = i0 - 1; i <= i0 + 1; i++)
      for (let k = k0 - 1; k <= k0 + 1; k++) {
        const a = siteAt(cfg, i, layer, k);
        const [u, v] = solar(a.x, h, a.z);
        if (Math.abs(x - u) > 157 || Math.abs(z - v) > 151) continue;
        if(a.empty)continue;
        const path = skyline(a).path;
        count++;
        if (layer > j) block(...solar(a.x, a.y, a.z), 14, 0);
        for (let n = 1; n < path.length; n++) {
          const [dx, dy, dz, r] = path[n];
          if (a.y + dy <= TOP + j * HEIGHT + 12) continue;
          const [tx, tz] = solar(a.x + dx, a.y + dy, a.z + dz);
          block(tx, tz, r + 2.4, 0);
          if (n === 16 || n === 18) block(tx, tz, 14 + a.density * 24, 0.12 + 0.76 * a.gap);
        }
        const density = a.r8.coverage * (1 - a.gap) * a.density;
        if (density > 0.025)
          for (const side of [-1, 1]) {
            const [tx, tz] = solar(a.x + side * 26, a.y + 35, a.z + 29);
            block(tx, tz, 12 + 44 * density, 1 - Math.min(0.97, density * 2));
          }
      }
    if ((layer - j) % 6 === 5 && !mask.some((v) => v > 2)) break;
  }
  if (ceiling < 0) mask.fill(0);
  return { mask, x, z, j, size, width, count };
}
export function visibility(tile, p) {
  const [u, v] = solar(p.x, p.y, p.z);
  const idx = (q) => Math.min(size - 1, Math.max(0, Math.floor((q / width + 0.5) * size)));
  return tile.mask[idx(v - tile.z) * size + idx(u - tile.x)] / 255;
}
export function sunlight(config) {
  let tile;
  return (p) => {
    const [u, v] = solar(p.x, p.y, p.z);
    if (
      !tile ||
      Math.abs(tile.x - u) > 36 ||
      Math.abs(tile.z - v) > 36 ||
      tile.j !== Math.min(0, Math.round((p.y - TOP) / HEIGHT))
    )
      tile = lightTile(config, p);
    return tile;
  };
}

// Far geometry is drawn in sparse 4x4x4 blocks. Every proxy inherits its
// primary stem from the same site as the playable stand. Parallax is real.
function proxy(out, a, origin) {
  if(a.empty)return;
  const path = skyline(a).path;
  const coords = ([x, y, z]) => [a.x + x - origin[0], a.y + y - origin[1], a.z + z - origin[2]];
  const add = (point, value) => out.push(...point, 0, 1, 0, value, a.r8.fungi, 20, a.r8.dark);
  const tri = (a, b, c, v) => {
    add(a, v);
    add(b, v);
    add(c, v);
  };
  const shift = (p, d, r) => p.map((v, i) => (i === d ? v + r : v));
  function ribbons(axis, step) {
    for (let n = 0; n + step < axis.length; n += step) {
      const b = coords(axis[n]), c = coords(axis[n + step]);
      const r = axis[n][3], s = axis[n + step][3];
      for (const d of [0, 2]) {
        tri(shift(b, d, -r), shift(c, d, -s), shift(c, d, s), 0.04);
        tri(shift(c, d, s), shift(b, d, r), shift(b, d, -r), 0.04);
      }
    }
  }
  ribbons(path, 6);
  for (const axis of skylinePair(a)) ribbons(axis, 1);
  for (const n of [13, 17]) {
    const center = coords(path[n]),
      r = (a.config?.wilds && a.j===0 ? 2.45 : 1) * (13 + a.density * 15) * (n === 17 ? 0.74 : 1);
    const peak = shift(center, 1, 6 + a.r8.fungi * 5);
    const ring = Array.from({ length: 6 }, (_, k) => [
      center[0] + r * Math.cos(k * 1.0472),
      center[1] + Math.sin(k * 2 + a.seed) * 3,
      center[2] + r * Math.sin(k * 1.0472),
    ]);
    for (let k = 0; k < 6; k++) tri(peak, ring[k], ring[(k + 1) % 6], 0.42 + 0.05 * k);
  }
}
export function distantForest(cfg) {
  let stamp = '',
    blocks = new Map(),
    todo = [],
    base;
  return (p, origin, low) => {
    const q = [p.x / STEP, p.y / HEIGHT - TOP / HEIGHT, p.z / STEP].map((x) => Math.floor(x / 4));
    const id = q.join('/') + '/' + origin.join('/') + '/' + low;
    if (stamp !== id) {
      stamp = id;
      if (base !== origin) {
        if (base)
          for (const [key, mesh] of blocks) {
            const data = mesh.data.slice();
            for (let n = 0; n < data.length; n += 10)
              for (let a = 0; a < 3; a++) data[n + a] += base[a] - origin[a];
            blocks.set(key, { data });
          }
        base = origin;
      }
      todo = [];
      const wanted = new Set(),
        r = low ? 2 : 3;
      for (let i = q[0] - r; i <= q[0] + r; i++)
        for (let j = q[1] - r; j <= Math.min(0, q[1] + r); j++)
          for (let k = q[2] - r; k <= q[2] + r; k++) {
            const d = Math.hypot((i - q[0]) * 448, (j - q[1]) * 288, (k - q[2]) * 448);
            if (d > (low ? 940 : 1350)) continue;
            const key = (low ? 'l/' : 'h/') + [i, j, k].join('/');
            wanted.add(key);
            if (!blocks.has(key)) todo.push({ key, i, j, k, d });
          }
      for (const key of blocks.keys()) if (!wanted.has(key)) blocks.delete(key);
      todo.sort((a, b) => b.d - a.d);
    }
    const until = performance.now() + 1.6;
    for (let b = 0; b < 6 && todo.length && performance.now() < until; b++) {
      const { key, i, j, k } = todo.pop(),
        out = [];
      for (let y = 4 * j; y <= Math.min(0, j * 4 + 3); y++)
        for (let x = 4 * i; x < 4 * i + 4; x++) {
          const z = 4 * k + ((Math.imul(x, 17) ^ Math.imul(y, 37) ^ cfg.seed ^ k) & 3);
          if (low && (x ^ y ^ k) & 1) continue;
          proxy(out, siteAt(cfg, x, y, z), origin);
        }
      if (out.length) blocks.set(key, { data: new Float32Array(out) });
    }
    const show = new Map();
    for (const [id, mesh] of blocks) {
      const [, i, j, k] = id.split('/').map(Number);
      const d = Math.hypot(
        (4 * i + 1.5) * STEP - p.x,
        (4 * j + 1.5) * HEIGHT + TOP - p.y,
        (4 * k + 1.5) * STEP - p.z,
      );
      if (d < (low ? 982 : 1430)) show.set(id, mesh);
    }
    return show;
  };
}
