import { freight, steel, joinery } from './village-foundry.js';
import { actor } from '../world/actors.js';
import {
  tau,
  sin,
  cos,
  mix,
  circle,
  oak,
  cedar,
  ink,
  brass,
  bronze,
  iron,
  paper,
  glow,
  jade,
  red,
  hemp,
} from './village-mesh.js';

export function rotor(m, p, angle, lod = 0) {
  const h = p.height,
    r = p.radius ?? (p.open ? 3.42 : p.damp ? 2.61 : 3.01);
  const z = -5.18;
  for (let i = 0; i < p.vanes; i++) {
    const a = angle + (tau * i) / p.vanes;
    const point = (u, v, bend = 0) => [
      7 + r * (cos(a) * u - sin(a) * v),
      h + r * (sin(a) * u + cos(a) * v),
      z + bend,
    ];
    const tip = point(1, 0),
      tail = point(0.89, 0.31, -0.14);
    if (p.metal) {
      const blade = p.level === 5 ? 0.19 : 0.28;
      m.quad(point(0, 0), tip, point(0.78, blade, -0.26), point(0.21, 0.12), steel);
      if (lod !== 2) {
        m.quad(
          point(0.87, 0, 0.012),
          point(1, 0, 0.012),
          point(0.78, blade, -0.23),
          point(0.72, blade, -0.23),
          p.lamp,
        );
        m.rod(point(0, 0), tip, 0.083, iron, 4, 0.041);
      }
      continue;
    }
    if (lod === 2) {
      m.quad(point(0.03, 0), tip, tail, point(0.36, 0.114), paper);
      continue;
    }
    m.rod(point(0, 0), tip, 0.065, oak, 4, 0.033);
    const row = (u, v, w) => {
      const A = point(u, 0),
        B = point(u * 0.9, v, -0.14);
      const C = point(w, 0),
        D = point(w * 0.9, w * 0.31, -0.14);
      m.quad(A, C, D, B, u > 0.8 ? p.dye : u > 0.67 ? p.accent : paper);
      if (!lod) m.rod(A, B, 0.021, bronze, 3);
    };
    row(0.28, 0.087, 0.69);
    row(0.69, 0.69 * 0.31, 0.79);
    row(0.79, 0.79 * 0.31, 0.86);
    row(0.86, 0.86 * 0.31, 1);
    if (!lod) {
      m.rod(tip, tail, 0.034, brass, 3);
      m.rod(tail, point(0.252, 0.087, -0.14), 0.017, hemp, 3);
      m.rod(point(0.27, 0), point(0.269, 0.084, -0.14), 0.028, ink, 3);
      m.rod(point(0.11, 0, 0.21), point(0.65, 0), 0.014, hemp, 3);
    }
  }
  if (lod < 2) {
    m.rod([7, h, -5.61], [7, h, z + 0.03], 0.36, iron, 10, 0.31, true);
    m.rod([7, h, z + 0.025], [7, h, z + 0.33], 0.237, brass, 9, 0.066, true);
  }
}

function pulley(m, x, y, a) {
  m.rod([x, y, -5.83], [x, y, -5.49], 0.385, bronze, 12, 0.385, true);
  m.rod([x, y, -5.49], [x, y, -5.47], 0.31, iron, 10, 0.31, true);
  for (let i = 0; i < 3; i++) {
    const u = a + (i * tau) / 3;
    m.rod([x, y, -5.45], [x + 0.38 * cos(u), y + 0.38 * sin(u), -5.45], 0.034, brass, 4);
  }
  m.rod([x, y, -5.46], [x, y, -5.36], 0.12, brass, 6, 0.08, true);
}

function machinery(m, p, v) {
  // Each endpoint shares the measured shaft angle. No wind or timer can override a brake.
  const a = v.angle ?? 0,
    x = v.belt === 'mill' ? 5.84 : 8.16,
    y = 1.58;
  rotor(m, p, a);
  pulley(m, 7, p.height, a);
  pulley(m, 5.84, y, v.mill ? a : 0);
  pulley(m, 8.16, y, v.hoist ? a : 0);
  const length = Math.hypot(x - 7, p.height - y),
    dx = ((p.height - y) * 0.39) / length,
    dy = ((x - 7) * 0.39) / length;
  for (const s of [-1, 1]) {
    const A = [7 + s * dx, p.height + s * dy, -5.63],
      B = [x + s * dx, y + s * dy, -5.63];
    m.rod(A, B, 0.056, v.broken ? red : ink, 4);
    for (let i = 0; i < 6; i++) {
      const u = (i + 1 + (v.mill || v.hoist ? (s * a) / tau : 0)) / 8;
      m.rod(mix(A, B, u), mix(A, B, u + 0.021), 0.064, hemp, 4);
    }
  }
  const lever = [7 + (v.brake ? -0.24 : 0.23), 1.51, -5.07];
  m.rod([7, 0.98, -5.23], lever, 0.051, brass, 5);
  m.rod(
    [lever[0] - 0.14, 1.51, -5.07],
    [lever[0] + 0.14, 1.51, -5.07],
    0.083,
    v.brake ? red : jade,
    6,
    0.083,
    true,
  );
  m.box(7, 0.74, -5.03, 0.68, 0.13, 0.08, v.broken ? red : glow);
  // Counterweighted rope basket under the beam. Park at the lower dock when braked.
  const Y = 0.11 + (v.hoist ? 1.19 * (1 - cos(a)) : 0);
  const hook = [9.32, 4.32, -6.35];
  m.rod([8.16, 1.58, -5.86], [8.16, 4.23, -6.35], 0.043, ink, 4);
  m.rod([8.16, 4.23, -6.35], hook, 0.043, ink, 4);
  m.rod([9.18, 4.24, -6.35], [9.46, 4.24, -6.35], 0.15, brass, 7, 0.15, true);
  const knot = [9.32, Y + 1.22, -6.35];
  m.rod(hook, knot, 0.042, hemp, 4);
  m.box(9.32, Y + 0.34, -6.35, 1.02, 0.68, 0.78, cedar);
  for (const sign of [-1, 1]) {
    for (const side of [-1, 1])
      m.rod([9.32 + sign * 0.49, Y + 0.67, -6.35 + side * 0.37], knot, 0.026, hemp, 4);
    m.box(9.32 + sign * 0.385, Y + 0.345, -6.35, 0.077, 0.72, 0.83, ink);
    m.box(9.32, Y + 0.34 + sign * 0.245, -6.35, 1.09, 0.079, 0.866, bronze);
  }
  m.rod([8.88, Y + 0.08, -5.91], [9.75, Y + 0.63, -5.91], 0.051, hemp, 4);
}

function telltales(m, air, t, p) {
  const speed = Math.hypot(air.x, air.z),
    u = Math.min(speed / 5, 1);
  const dir = Math.atan2(air.x, air.z);
  // Ties share the actual rim-post coordinates, including the calm hanging rest pose.
  for (const angle of [Math.PI / 2 + 0.29, Math.PI - 0.29, Math.PI + 0.29, Math.PI * 1.5 - 0.29]) {
    const [x, y, z] = circle(13.65, 4.34, angle);
    const point = (j, k) => {
      const f = j / 9,
        a = dir + 0.22 * sin(t * 4 - f * 5 + x),
        d = 2.37 * u * f;
      return [
        x + d * sin(a),
        y +
          k * 0.24 * (1 - 0.55 * f) -
          1.84 * f * (1 - u) +
          u * f * (0.14 * sin(t * 6 - 7 * f) + 0.15 * air.y),
        z + d * cos(a),
      ];
    };
    for (let j = 0; j < 9; j++) {
      m.quad(point(j, 0), point(j, 1), point(j + 1, 1), point(j + 1, 0), j % 4 === 1 ? paper : p.dye);
    }
    m.tri(point(9, 1), point(10, 1), point(9, 0), p.accent);
  }
}

function shelter(m, p, complete) {
  for (const s of [-1, 1]) {
    for (const t of [-1, 1]) {
      const x = 7 + 1.64 * s,
        z = 7 + 1.59 * t;
      m.post(x, z, 0, complete ? 2.62 : 0.53, 0.12, cedar, 5, 0.105, true);
      m.post(x, z, 0.33, 0.44, 0.14, brass, 6);
    }
    m.box(7, 0.14, 7 + 1.59 * s, 3.53, 0.28, 0.21, oak);
    m.box(7 + 1.64 * s, 0.14, 7, 0.21, 0.28, 3.19, oak);
    if (!complete) continue;
    m.box(7 + 1.64 * s, 2.6, 7, 0.24, 0.24, 3.31, oak);
    m.box(7, 2.6, 7 + 1.59 * s, 3.42, 0.24, 0.21, oak);
    m.box(7 + 1.64 * s, 1.01, 7, 0.12, 1.54, 3.15, cedar);
    m.box(7 + 1.64 * s, 2.1, 7, 0.12, 0.49, 3.15, glow);
    for (let j = -2; j <= 2; j++) m.post(7 + 1.7 * s, 7 + j * 0.55, 1.75, 2.53, 0.04, ink, 4);
    const A = [7, 4.06, 4.81],
      B = [7, 4.06, 9.19];
    const C = [7 + 2.18 * s, 2.29, 4.81],
      D = [7 + 2.18 * s, 2.29, 9.19];
    m.quad(A, B, D, C, p.dye);
    m.rod(A, C, 0.08, hemp, 5);
    m.rod(B, D, 0.08, hemp, 5);
    m.rod(C, D, 0.11, bronze, 5);
    m.tri([7, 4, 7 + s * 1.59], [5.38, 2.6, 7 + s * 1.59], [8.62, 2.6, 7 + s * 1.59], p.accent);
  }
  if (complete) {
    m.rod([7, 4.02, 4.64], [7, 4.02, 9.36], 0.12, oak, 6, 0.12, true);
    m.box(7, 1.37, 8.59, 3.18, 2.42, 0.14, oak);
  }
}

// Reuse story rig poses. At most four styles with five local keyframes each.
// The site, shift and pose are always supplied by the trade simulation.
const poses = new Map();
export function citizen(m, person, style, t) {
  const working = person.onDuty && !person.walking;
  const kind = person.walking ? 'step' : working ? 'work' : 'rest';
  const key = kind + style;
  let pair = poses.get(key);
  if (!pair) {
    const first = actor(style, person.walking ? -Math.PI / 2 : 0, false, working ? 0.12 : null);
    pair = [
      first,
      kind === 'rest' ? first : actor(style, person.walking ? Math.PI / 2 : 0, false, working ? 0.84 : null),
    ];
    poses.set(key, pair);
  }
  const [a, b] = pair,
    f = 0.5 + 0.5 * sin(t * (person.walking ? 5 : 2.3) + style);
  const scale=person.scale??1;
  const beat=person.walking?Math.abs(2*f-1)*.048:.011*sin(t*2.1+style);
  const rise=(person.y??0)+(person.scale?beat:0);
  const yaw = person.yaw+(person.scale&&!person.walking?.082*sin(t*1.3):0),
    c = cos(yaw),
    s = sin(yaw);
  m.reserve(a.length);
  const out = m.data;
  let n = m.used;
  for (let i = 0; i < a.length; i += 10) {
    const x = a[i] + (b[i] - a[i]) * f,
      z = a[i + 2] + (b[i + 2] - a[i + 2]) * f;
    out[n++] = person.x + scale*(c*x+s*z);
    out[n++] = rise+scale*(a[i+1]+(b[i+1]-a[i+1])*f);
    out[n++] = person.z + scale*(-s*x+c*z);
    const nx = a[i + 3] + (b[i + 3] - a[i + 3]) * f,
      ny = a[i + 4] + (b[i + 4] - a[i + 4]) * f,
      nz = a[i + 5] + (b[i + 5] - a[i + 5]) * f;
    const inv = 1 / (Math.sqrt(nx * nx + ny * ny + nz * nz) || 1);
    out[n++] = (c * nx + s * nz) * inv;
    out[n++] = ny * inv;
    out[n++] = (-s * nx + c * nz) * inv;
    out[n++] = a[i + 6];
    out[n++] = a[i + 7];
    out[n++] = a[i + 8];
    out[n++] = a[i + 9];
  }
  m.used = n;
  if (working) {
    const X = person.x - 0.47 * s,
      Z = person.z - 0.47 * c,
      H = rise+scale*(1.09 + 0.235 * f);
    m.rod([X - 0.37 * c, H, Z + 0.37 * s], [X + 0.37 * c, H, Z - 0.37 * s], 0.038, cedar, 6, 0.038, true);
    m.rod(
      [X - 0.14 * c, H, Z + 0.14 * s],
      [X + 0.14 * c, H, Z - 0.14 * s],
      0.09,
      style % 2 ? brass : paper,
      6,
      0.09,
      true,
    );
  }
}

export function workingLife(p, v, air, t) {
  if (!Number.isFinite(v.angle ?? 0)) throw new TypeError('Expected a finite drive angle');
  const people = v.people ?? [];
  const m = joinery(p, 1600 + people.length * 965);
  machinery(m, p, v);
  if (p.site) freight(m, p, v);
  telltales(m, air, t, p);
  if (v.shelter || v.planned) shelter(m, p, v.shelter);
  people.forEach((person, i) => {
    if (![person.x, person.z, person.yaw].every(Number.isFinite))
      throw new TypeError('Expected local resident poses');
    citizen(m, person, (p.seed + i) % 4, t);
  });
  return m.finish();
}
