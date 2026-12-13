import { crewIndex } from './commons.js';
import { sites, bridges, spots } from './sites.js';
import { resident } from './people.js';
import { actor } from './actors.js';
import { village } from './village.js';
import { giant } from './giant.js';
import { createLivingForest } from '../providers/living-forest.js';
import { viewProjection } from '../providers/nexusgl-provider.js';

function move(mesh, x, y, z, angle = 0) {
  const c = Math.cos(angle),
    s = Math.sin(angle),
    result = mesh.slice();
  for (let i = 0; i < mesh.length; i += 10) {
    for (let j of [i, i + 3]) {
      result[j] = c * mesh[j] + s * mesh[j + 2];
      result[j + 2] = -s * mesh[j] + c * mesh[j + 2];
    }
    result[i] += x;
    result[i + 1] += y;
    result[i + 2] += z;
  }
  return result;
}
function combine(parts) {
  const out = new Float32Array(parts.reduce((a, v) => a + v.length, 0));
  let i = 0;
  for (const v of parts) {
    out.set(v, i);
    i += v.length;
  }
  return out;
}
function trail(p, elapsed) {
  const data = [];
  const arc = (x, y, z, r, angle) => [
    x + Math.cos(angle) * r,
    y,
    z + Math.sin(angle) * r,
    0,
    1,
    0,
    0.98,
    0.76,
    8,
    0.37,
  ];
  for (const t of sites) {
    if (Math.hypot(t.x - p.x, t.z - p.z) > 35) continue;
    for (let j = 0; j < 5; j++) {
      const f = (elapsed * 0.42 + j * 0.2) % 1;
      const y = t.y + 0.025 + (j === 0 ? 0 : 3.2 * f),
        r = j === 0 ? 1.5 : 0.42 + f * 0.85;
      for (let i = 0; i < 32; i++) {
        const a = i * 0.19635 + elapsed,
          b = a + 0.199,
          at = (w, k) => arc(t.x + 6, y, t.z, w, k);
        if (j !== 0 && i % 8 > 4) continue;
        data.push(
          ...at(r, a),
          ...at(r, b),
          ...at(r + 0.04, b),
          ...at(r, a),
          ...at(r + 0.04, b),
          ...at(r + 0.04, a),
        );
      }
    }
  }
  return new Float32Array(data);
}
export function paths() {
  const out = [];
  function face(a, b, c, d, color) {
    let u = b.map((v, i) => v - a[i]),
      v = c.map((v, i) => v - a[i]);
    let n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    n = n.map((x) => x / (Math.hypot(...n) || 1));
    for (let p of [a, b, c, c, d, a]) out.push(...p, ...n, ...color);
  }
  for (let { a, b, width } of bridges) {
    const dx = (b.x - a.x) / 64,
      dz = (b.z - a.z) / 64;
    const point = (t, w, h) => [
      a.x + dx * t - dz * w,
      a.y + Math.max(0, Math.min(1, (t - 15) / 34)) * (b.y - a.y) + h,
      a.z + dz * t + dx * w,
    ];
    for (let i = 0; i < 50; i++) {
      const l = 15 + 0.68 * i,
        r = l + 0.68,
        w = width / 2;
      face(point(l, -w, 0), point(l, w, 0), point(r, w, 0), point(r, -w, 0), [
        0.67 + (i % 3) * 0.035,
        0.43,
        7,
        0.22,
      ]);
      face(point(l, -w, 0), point(l, -w, -0.18), point(l, w, -0.18), point(l, w, 0), [0.38, 0.24, 7, 0.12]);
      for (const side of [-w, w]) {
        if (i % 5 === 0)
          face(
            point(l, side, 0),
            point(l + 0.15, side, 0),
            point(l + 0.15, side, 1.12),
            point(l, side, 1.12),
            [0.49, 0.28, 7, 0.15],
          );
        for (const h of [0.96, -0.14])
          face(
            point(l, side, h),
            point(r, side, h),
            point(r, side, h + 0.08),
            point(l, side, h + 0.08),
            [0.81, 0.61, 8, 0.3],
          );
      }
    }
  }
  return new Float32Array(out);
}
export function buildScene(canvas) {
  const staticMeshes = new Map([
    ['trunk', giant(sites)],
    ['paths', paths()],
  ]);
  for (const s of sites) {
    const mesh = village(s);
    // Apply the deck shader only to horizontal platform faces.
    for (let i = 0; i < mesh.length; i += 30) {
      if ([1, 11, 21].every((j) => Math.abs(mesh[i + j] - s.y) < 0.001)) {
        for (let j of [8, 18, 28]) mesh[i + j] = 10;
      }
    }
    staticMeshes.set(s.id, mesh);
  }
  const exclude = (x, z) => x > -35 && x < 99 && z > -106 && z < 90;
  const renderer = createLivingForest(canvas, null, { staticMeshes, exclude });
  if (!renderer) throw Error('WebGL2 unavailable');
  let frame = 0,
    previous = '',
    locals = [];
  const draw = (state, camera, elapsed, first) => {
    let p = state.p,
      near = sites.filter((s) => Math.hypot(s.x - p.x, s.z - p.z) < 86);
    const visible = ['trunk', 'paths', ...near.map((s) => s.id)];
    const district = near.filter((s) => Math.hypot(s.x - p.x, s.z - p.z) < 30);
    const key = district.map((s) => s.id).join(',') + '-' + state.day;
    let dynamic = [['thermal', trail(p, elapsed)]];
    if (key !== previous || frame === 0) {
      previous = key;
      locals = combine(
        district.flatMap((s) =>
          spots.map(([x, z], i) =>
            move(
              actor(resident(s.id, crewIndex(s.id, i, state.day)).look, 0),
              s.x + x,
              s.y,
              s.z + z,
              Math.atan2(x, z),
            ),
          ),
        ),
      );
    }
    if (locals.length) dynamic.push(['people', locals]);
    if (!first)
      dynamic.push(['player', move(actor(42, state.phase, p.gliding), p.x, p.y, p.z, state.facing)]);
    renderer.beginFrame({ frame: ++frame });
    renderer.executePass({
      packet: { visible, dynamic, camera, elapsed, revision: frame, player: [p.x, p.y, p.z] },
    });
    const m = viewProjection(camera, 16, 9);
    return (x, y, z) => {
      const c = (i) => m[i] * x + m[i + 4] * y + m[i + 8] * z + m[i + 12],
        w = c(3);
      return w > 0 ? [50 + (50 * c(0)) / w, 50 - (50 * c(1)) / w] : null;
    };
  };
  return { draw, renderer };
}
