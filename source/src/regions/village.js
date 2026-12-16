// Windwright quays. Geometry and coverage are derived from local site records.
// No resident, inventory, or machinery simulation lives in a mesh.
import {
  tau,
  sin,
  cos,
  mix,
  circle,
  tint,
  oak,
  cedar,
  ink,
  hemp,
  brass,
  bronze,
  iron,
  paper,
  ember,
  glow,
  jade,
  red,
} from './village-mesh.js';
import {
  joinery,
  architecture,
  cantilever,
  foundry,
  steel,
  greenhouse,
  flywheel,
} from './village-foundry.js';
export { foundation } from './village-foundry.js';
import { community } from './trade-community.js';
import { rotor, workingLife } from './village-motion.js';

const wood = [0xad7650, 0xca8a52, 0xbd7a49, 0xb47848, 0xca9058, 0xb27142].map((c) => tint(c, 7));
const grass = [0x87bb44, 0x40734a, 0xb0cf64, 0x78a531].map((c) => tint(c));
const sides = [-1, 1];
const darkSteel = tint(0x66808c, 9);

import { inhabited } from './civilization.js';
const recipes = new WeakMap();
function pattern(site) {
  if (recipes.has(site)) return recipes.get(site);
  if (
    !Number.isInteger(site?.seed) ||
    !Number.isInteger(site.profile) ||
    site.profile < 1 ||
    site.profile > 16
  )
    throw new TypeError('Expected a regional site with seed and profile');
  const open = [1, 8, 15, 16].includes(site.profile),
    damp = [4, 5, 7, 9, 10, 12].includes(site.profile);
  const fabric = open
    ? [0xd44329, 0xe05928, 0xb6362c]
    : damp
      ? [0x137674, 0x345675, 0x275e65]
      : [0x8e3542, 0x386353, 0x395176];
  const dye = tint(fabric[(site.seed >>> 5) % 3]);
  const town = community(site);
  const { fungi, goods } = town;
  const recipe = {
    open,
    damp,
    dye,
    fungi,
    goods,
    accent: open ? jade : damp ? tint(0xe88747) : tint(0xe2a445),
    vanes: open ? 4 : damp ? 7 : 5,
    height: open ? 7.4 : damp ? 6.25 : 6.9,
    seed: site.seed,
    ...(site.r8 ? architecture(site, town) : {}),
  };
  if (site.r8 && Object.isFrozen(site) && Object.isFrozen(site.r8)) recipes.set(site, recipe);
  return recipe;
}

// Cylinders expressed in deck-relative metres, exclusive of the walking surface.
// Leave the fourth berth free until the shelter has an actual frame.
export function villageObstacles(site, view = {}) {
  if (!inhabited(site))return [];
  const p = pattern(site);
  return [
    {
      x: -7,
      z: -7,
      r: 3.1,
      h: p.metal
        ? p.worksHeight + (p.level === 5 ? 6.21 : 3.92)
        : p.site
          ? 4.4 + 2.27 * p.pitch
          : p.open
            ? 6.5
            : 7.1,
    },
    { x: 7, z: -7, r: 3.1, h: p.height + 3.5 },
    { x: -7, z: 7, r: 3.1, h: p.site ? 3.65 + 1.68 * p.pitch : 4.8 },
    ...(view.planned || view.shelter ? [{ x: 7, z: 7, r: 3.1, h: 4.4 }] : []),
  ];
}

function floor(m, p, lod) {
  const n = (p.site ? [64, 24, 12] : [64, 32, 16])[lod],
    center = [0, lod ? 0 : -0.034, 0],
    base = [0, -0.56, 0];
  for (let i = 0; i < n; i++) {
    const a = (tau * i) / n,
      b = (tau * (i + 1)) / n;
    const A = circle(14, center[1], a),
      B = circle(14, center[1], b);
    const C = circle(14, -0.56, b),
      D = circle(14, -0.56, a);
    m.tri(center, A, B, lod ? (p.facing ?? cedar) : p.metal ? iron : ink);
    m.tri(base, C, D, ink);
    m.quad(A, D, C, B, i % 3 ? (p.frame ?? oak) : (p.facing ?? cedar));
    if (lod < 2) {
      m.quad(
        circle(14.02, -0.1, a),
        circle(14.02, -0.22, a),
        circle(14.02, -0.22, b),
        circle(14.02, -0.1, b),
        bronze,
      );
      m.quad(
        circle(14.04, 0.007, a),
        circle(14.04, 0.007, b),
        circle(13.62, 0.007, b),
        circle(13.62, 0.007, a),
        i % 4 ? oak : brass,
      );
    }
  }
  if (p.site) cantilever(m, p, lod);
  else {
    // Two branching trusses share the same saddle on the living trunk.
    const saddle = [-21, -11.5, -19],
      fork = [-3, -4.4, -3];
    m.rod(saddle, fork, 1.75, oak, lod === 2 ? 4 : 9, 1.18);
    for (const s of sides) {
      const heel = [-6 + s * 4, -5.1, -6 - s * 4],
        end = [6 + s * 5, -0.66, 6 - s * 5];
      m.rod(saddle, heel, 1.28, ink, 5, 0.85);
      m.rod(heel, end, 0.82, oak, 5, 0.57);
      if (lod === 2) continue;
      m.rod(heel, [s * 11, -0.61, -s * 7], 0.64, oak, 6, 0.48);
      m.rod(fork, [s * 9, -0.65, -s * 8], 0.67, ink, 6, 0.36);
      m.rod([-21, 11, -19], s > 0 ? [-4.45, -0.26, -12.97] : [-12.97, -0.26, -4.45], 0.092, hemp, 5);
      if (!lod) {
        for (let j = 1; j <= 4; j++) {
          m.rod(mix(heel, end, 0.19 * j), mix(heel, end, 0.19 * j + 0.025), 0.86 - j * 0.052, bronze, 7);
        }
        for (let k = 1; k < 5; k++) {
          const extent = Math.sqrt(13.8 ** 2 - (2.56 * k) ** 2);
          m.rod([2.56 * s * k, -0.61, -extent], [2.56 * s * k, -0.61, extent], 0.29, ink, 5);
        }
      }
    }
  }
  if (lod !== 0) return;
  // Staggered hand-cut lengths, rabbeted dark seam underneath, brass inlay above.
  for (let i = 0; i < 72; i++) {
    const z = 28 * (i / 72 - 0.5) + 0.009,
      Z = z + 28 / 72 - 0.018;
    const w = Math.sqrt(196 - z * z),
      W = Math.sqrt(196 - Z * Z);
    const count = Math.ceil((w + W) / 4.8);
    let l = -w,
      L = -W;
    for (let j = 1; j <= count; j++) {
      const a = j === count ? 1 : (2 * (j + (i % 2 ? -0.22 : 0.22))) / count - 1;
      const r = w * a,
        R = W * a;
      m.quad(
        [l, 0, z],
        [L, 0, Z],
        [R - 0.011, 0, Z],
        [r - 0.011, 0, z],
        p.metal
          ? (i + j) % 3
            ? steel
            : darkSteel
          : p.reinforced && j % 4 === 0
            ? steel
            : wood[(i * 13 + j * 17 + p.seed) % wood.length],
      );
      if (j !== count && Math.abs(z) < 9)
        m.tri([r - 0.1, 0.005, z + 0.08], [r - 0.07, 0.005, z + 0.15], [r - 0.03, 0.005, z + 0.09], bronze);
      l = r;
      L = R;
    }
  }
  for (const r of [1.95, 2.14, 12.84])
    for (let i = 0; i < 64; i++) {
      const a = (tau * i) / 64,
        b = (tau * (i + 1)) / 64;
      m.quad(
        circle(r, 0.01, a),
        circle(r, 0.01, b),
        circle(r - 0.066, 0.01, b),
        circle(r - 0.066, 0.01, a),
        r === 1.95 ? p.dye : brass,
      );
    }
  for (let i = 0; i < 16; i++) {
    const a = (tau * i) / 16,
      root = circle(0.48, 0.016, a),
      tip = circle(i % 4 ? 1.32 : 1.83, 0.016, a);
    m.tri(root, circle(0.94, 0.016, a - 0.14), tip, hemp);
    m.tri(root, tip, circle(0.94, 0.016, a + 0.14), i % 4 ? bronze : p.dye);
  }
  for (let i = 0; i < 4; i++)
    for (const sign of sides) {
      const a = (tau * i) / 4;
      const point = (x, z) => [z * sin(a) + x * cos(a), 0.012, z * cos(a) - x * sin(a)];
      for (let j = 0; j < 10; j++) {
        const z = 2.6 + j;
        m.quad(
          point(1.64 * sign, z),
          point(1.64 * sign, z + 0.87),
          point(1.71 * sign, z + 0.87),
          point(1.71 * sign, z),
          j % 3 ? hemp : p.dye,
        );
      }
    }
}

function lantern(m, x, y, z, h = 0.92, small = false) {
  const r = small ? 0.135 : 0.22;
  m.post(x, z, y - h, y, 0.018, ink, 3);
  y -= h;
  m.post(x, z, y - 0.28, y, r, ember, 7, r * 0.58);
  m.post(x, z, y - 0.46, y - 0.28, r * 0.81, glow, 7, r);
  m.post(x, z, y - 0.52, y - 0.46, r * 0.59, bronze, 7, r * 0.87, true);
  m.post(x, z, y - 0.05, y + 0.03, r * 0.98, brass, 7, r * 0.36, true);
  m.post(x, z, y - 0.72, y - 0.5, 0.03, red, 4, 0.019);
}

function rim(m, p, lod) {
  for (let k = 0; k < 4; k++) {
    const at = (u, y) => circle(13.65, y, (k * tau) / 4 + 0.29 + u * (tau / 4 - 0.58));
    const tall = k === 1 || k === 2;
    const h = tall ? 4.38 : 2.34;
    for (let j = 0; j <= 4; j++) {
      // Leave the south hoist platform open between x=5.4 and x=8.6.
      const y = j === 0 || j === 4 ? h : 1.14,
        u = k === 0 && j === 1 ? 0.09 : j / 4;
      m.rod(at(u, -0.42), at(u, y), 0.135, p.frame ?? oak, 5, 0.092, !lod);
      if (!lod) {
        m.rod(at(u, y - 0.18), at(u, y - 0.08), 0.116, brass, 6);
        if (j === 0 || j === 4) {
          const [x, , z] = at(u, y);
          lantern(m, x, y + 0.75, z, 0.07, true);
          m.rod(at(u, y - 0.04), at(u, y + 0.12), 0.13, bronze, 5, 0.07, true);
        }
      }
      if (!j || lod || (k === 0 && j === 2)) continue;
      for (const level of [0.48, 1]) m.line(at((j - 1) / 4, level), at(u, level), 0.16, 0.036, hemp, 4);
    }
    if (!tall || lod) continue;
    // Hanging guide lights on the rim, away from all four launch lanes.
    const a = at(0, h - 0.25),
      b = at(1, h - 0.25);
    m.line(a, b, 0.93, 0.032, ink, 16);
    for (let i = 1; i < 16; i++) {
      const u = i / 16,
        [x, y, z] = mix(a, b, u),
        Y = y - 3.72 * u * (1 - u);
      if (i % 4 === 0) lantern(m, x, Y, z, 0.12, true);
      else {
        const q = mix(a, b, (i + 0.66) / 16);
        q[1] -= ((3.72 * (i + 0.66)) / 16) * (1 - (i + 0.66) / 16);
        m.tri([x, Y, z], q, [(x + q[0]) / 2, Y - 0.46, (z + q[2]) / 2], i % 3 ? p.dye : paper);
      }
    }
  }
}

// The dry rim uses a lifted, four-corner membrane. Wet sites shed water in
// wide overlapping scallops. Crowded crossings use steep, stacked reed roofs.
function canopy(m, p, x, z, y, r, lod, farm = false) {
  const n = p.site ? (lod === 2 ? 7 : p.metal ? 8 : p.damp ? 14 : 10) : p.open ? 12 : p.damp ? 18 : 10;
  const height = (p.pitch ?? 1) * (p.metal ? 0.82 : p.open ? 1.68 : p.damp ? 1.14 : 2.27) * (farm ? 0.74 : 1);
  const top = [x + (p.open ? 0.37 : 0), y + height, z];
  const point = (j, u) => {
    const a = (tau * j) / n + Math.PI / 4;
    const flare = p.open ? 0.39 * cos(a * 4 + Math.PI) : p.damp ? 0.14 * cos(6 * a) : 0.08 * cos(5 * a);
    const edge = Math.min(p.site ? 3.07 : Infinity, r * (p.open ? 1 + flare * 0.36 : 1 + flare * 0.21));
    return circle(
      edge * u,
      y + height * (1 - u) + (p.damp ? 0.35 : -0.36) * sin(u * Math.PI) + flare * u * u,
      a,
      x + (top[0] - x) * (1 - u),
      z,
    );
  };
  for (let j = 0; j < n; j++) {
    const a = point(j, 1),
      b = point(j + 1, 1);
    const hue = p.metal
      ? j % 2
        ? steel
        : iron
      : p.level === 1 && j % 2
        ? hemp
        : (p.open ? j % 3 === 1 : j % 5 === 0)
          ? paper
          : farm
            ? p.accent
            : p.dye;
    if (lod === 2) {
      m.tri(top, a, b, hue);
      continue;
    }
    const c = point(j, 0.49),
      d = point(j + 1, 0.49);
    m.tri(top, c, d, hue);
    m.quad(c, a, b, d, hue);
    const u = [a[0], a[1] - 0.19, a[2]],
      v = [b[0], b[1] - 0.19, b[2]];
    m.quad(a, u, v, b, p.reinforced ? (j % 3 ? bronze : p.lamp) : j % 3 ? hemp : p.accent);
    if (lod) continue;
    m.rod(a, b, 0.046, ink, 4);
    if (j % 2 === 0 || p.open) {
      m.rod(top, c, 0.047, hemp, 4);
      m.rod(c, a, 0.052, hemp, 4);
    }
    const f = mix(u, v, 0.5);
    f[1] -= j % 2 ? 0.28 : 0.15;
    m.tri(u, f, v, j % 2 ? p.dye : paper);
    if (j % 3 === 0) m.rod([x, y - 0.3, z], a, 0.082, oak, 4, 0.052);
  }
  if (lod < 2) {
    m.rod([x, y - 0.43, z], top, 0.12, ink, 6);
    m.post(top[0], z, top[1] - 0.1, top[1] + 0.56, 0.15, brass, 6, 0.01, true);
    if (!farm && !p.open) {
      const h = top[1];
      m.post(x, z, h - 0.45, h + 0.16, 1.22, p.accent, 10, 0.11);
      m.post(x, z, h - 0.51, h - 0.45, 1.23, brass, 10);
    }
  }
}

// Hang the town's actual export in miniature behind the counter. Shape carries
// the distinction even when coloured illumination is weak.
function tradeSign(m, p, h, z = -5.36) {
  const Y = h - 1.09;
  const face = (u, v, d = 0) => [-7 + u, Y + v, z + d];
  for (const s of sides) m.rod(face(0.21 * s, 0.35), face(0.34 * s, 0.91), 0.024, hemp, 4);
  m.rod(face(0, 0, -0.11), face(0, 0), 0.49, brass, 12, 0.46, true);
  m.rod(face(0, 0, 0), face(0, 0, 0.018), 0.39, ink, 12, 0.4, true);
  const symbol = (x, y) => face(x, y, 0.037);
  if (p.goods === 'gears' || p.goods === 'lenses') {
    const gear = p.goods === 'gears';
    m.rod(face(0, 0, 0.024), face(0, 0, 0.07), 0.243, gear ? hemp : jade, 10, 0.218, true);
    m.rod(face(0, 0, 0.062), face(0, 0, 0.078), 0.11, gear ? ink : glow, 8, 0.078, true);
    for (let i = 0; i < 8; i++) {
      const a = (i * tau) / 8;
      m.rod(
        symbol(0.202 * cos(a), 0.202 * sin(a)),
        symbol(0.33 * cos(a), 0.33 * sin(a)),
        gear ? 0.063 : 0.021,
        hemp,
        4,
        0.046,
        true,
      );
    }
  } else if (p.goods === 'salt') {
    for (const s of [-1, 0, 1]) {
      const x = 0.18 * s;
      m.quad(
        symbol(x, -0.23),
        symbol(x + 0.097, 0.04),
        symbol(x, 0.31 - 0.19 * Math.abs(s)),
        symbol(x - 0.097, 0.04),
        s ? hemp : glow,
      );
    }
  } else if (p.goods === 'cloth') {
    for (let i = -2; i <= 2; i++) {
      const x = i * 0.105;
      m.box(-7 + x, Y - 0.046 * i, z + 0.05, 0.094, 0.4, 0.043, i % 2 ? p.dye : paper);
    }
  } else {
    for (let j = 0; j < 2; j++)
      for (let i = 0; i < 12; i++) {
        const at = (a) => symbol(0.24 * cos(a), 0.15 * sin(a) + 0.08 - j * 0.16);
        m.rod(at((i * tau) / 12), at(((i + 1) * tau) / 12), 0.041, j ? paper : brass, 4);
      }
  }
}

function market(m, p, lod) {
  if (p.metal) {
    foundry(m, p, lod);
    if (!lod) tradeSign(m, p, 3.12, -4.53);
    return;
  }
  const h = p.open ? 3.42 : p.damp ? 3.21 : 3.83;
  canopy(m, p, -7, -7, h, 3.18, lod);
  if (lod === 2) {
    m.post(-7, -7, 0, h, 2, oak, 5);
    return;
  }
  m.post(-7, -7, 0.06, h - 0.08, 1.5, ink, 10, 1.44);
  m.post(-7, -7, h - 0.92, h - 0.52, 1.53, ember, 10);
  for (const s of sides)
    for (const t of sides) {
      const x = -7 + 1.78 * s,
        z = -7 + 1.52 * t;
      m.post(x, z, 0, h + 0.14, 0.125, cedar, 6, 0.095);
      if (p.reinforced && !lod) {
        m.post(x, z, 0, 1.29, 0.19, iron, 6);
        m.post(x, z, 1.24, 1.43, 0.22, brass, 6);
      } else if (!lod) {
        m.post(x, z, 0.08, 0.31, 0.154, bronze);
        m.post(x, z, h - 0.49, h - 0.33, 0.135, brass);
        m.rod([x, h - 0.98, z], [x - 0.84 * s, h - 0.14, z], 0.088, oak, 4);
        m.rod([x, h - 0.98, z], [x, h - 0.14, z - 0.81 * t], 0.088, oak, 4);
      }
    }
  for (const s of sides) {
    m.box(-7, h - 0.14, -7 + 1.52 * s, 3.82, 0.18, 0.18, cedar);
    m.box(-7 + 1.78 * s, h - 0.14, -7, 0.18, 0.18, 3.14, cedar);
  }
  m.box(-7, 0.43, -5.27, 3.64, 0.86, 0.78, oak);
  m.box(-7, 0.91, -5.27, 3.86, 0.14, 0.94, cedar);
  if (lod) return;
  tradeSign(m, p, h);
  for (const s of sides) lantern(m, -7 + 1.5 * s, h - 0.16, -5.42, 0.62);
  for (let i = 0; i < 12; i++) {
    const a = (tau * i) / 12;
    m.rod(circle(1.53, 0, a, -7, -7), circle(1.53, h, a, -7, -7), 0.057, cedar, 4);
    const x = -8.67 + 0.303 * i;
    m.box(x, 0.56, -4.862, 0.275, 0.57, 0.035, i % 3 ? p.dye : p.accent);
    m.tri([x - 0.14, 0.48, -4.84], [x, 0.27, -4.84], [x + 0.14, 0.48, -4.84], hemp);
  }
  for (let j = 0; j < 5; j++) {
    const x = -8.4 + j * 0.7;
    m.post(x, -5.18, 0.98, 1.14, 0.24, hemp, 8, 0.31, true);
    for (let i = 0; i < 6; i++) {
      const [X, , Z] = circle(i ? 0.16 : 0, 0, (i * tau) / 5, x, -5.18);
      const y = i ? 1.18 : 1.29;
      m.post(X, Z, y - 0.08, y, 0.07, [red, brass, jade][j % 3], 5, 0.103);
      m.post(X, Z, y, y + 0.09, 0.103, [red, brass, jade][j % 3], 5, 0.035, true);
    }
  }
  for (const x of [-8.16, -5.84]) {
    m.box(x, h - 0.74, -5.49, 0.43, 1.22, 0.055, p.dye);
    m.box(x, h - 1.23, -5.49, 0.45, 0.086, 0.069, brass);
    const q = [x, h - 0.37, -5.45],
      r = [x, h - 0.99, -5.45];
    m.quad(q, [x - 0.17, h - 0.68, -5.45], r, [x + 0.17, h - 0.68, -5.45], paper);
  }
}

function garden(m, p, lod) {
  if (p.site && lod !== 2) greenhouse(m, p, lod);
  canopy(m, p, -7, 7, 3.08, p.site ? 2.52 + 0.43 * p.crop : 2.95, lod, true);
  if (lod === 2) {
    m.post(-7, 7, 0, 3.1, 0.31, oak, 4);
    return;
  }
  m.post(-7, 7, 0, 3.24, 0.21, p.frame ?? oak);
  for (const s of sides) {
    m.post(-7 + 1.71 * s, 7, 0, 3.27, 0.12, cedar);
    m.rod([-7 + 1.71 * s, 2.95, 7], [-7, 2.95, 7], 0.1, ink, 5);
    if (!lod) lantern(m, -7 + 1.27 * s, 2.97, 7, 0.2, true);
    const z = 7 + s * 1.57;
    m.box(-7, 0.43, z, 3.82, 0.86, 1.14, oak);
    m.box(-7, 0.85, z, 3.96, 0.12, 1.23, cedar);
    m.box(-7, 0.92, z, 3.64, 0.04, 1.04, ink);
    if (lod) continue;
    const count = p.site ? Math.floor(5 + 5 * p.crop) : 13;
    for (let j = 0; j < count; j++) {
      const x = -8.6 + j * (p.site ? 3.18 / (count - 1) : 0.265),
        Z = z + (j % 2 ? 0.21 : -0.16);
      if (p.fungi) {
        const h = 1.14 + 0.13 * cos(j * 4);
        m.post(x, Z, 0.92, h, 0.06, paper, 5, 0.044);
        m.post(x, Z, h - 0.024, h + 0.04, 0.084, p.lamp ?? glow, 7, 0.23);
        m.post(x, Z, h + 0.04, h + 0.175, 0.23, j % 2 ? red : p.dye, 7, 0.038, true);
      } else {
        for (let k = 0; k < 6; k++) {
          const a = (tau * k) / 6 + j,
            t = 0.3 + 0.13 * cos(j * 1.2 + k);
          const tip = circle(t, 1.28 + t * 0.45, a, x, Z);
          const A = circle(0.21, 1.24, a - 0.54, x, Z),
            B = circle(0.21, 1.24, a + 0.54, x, Z);
          m.quad([x, 0.91, Z], A, tip, B, grass[(j + k) % 4]);
        }
      }
    }
  }
}

function tower(m, p, lod) {
  if (p.reinforced && !p.metal) flywheel(m, p, lod);
  if (p.site && lod === 2) m.rod([7, p.height, -7], [7, p.height, -5.18], 0.31, p.frame, 3);
  const h = p.height;
  for (const s of sides) {
    const foot = [7 + 1.68 * s, 0, -7],
      head = [7 + 0.45 * s, h + 0.15, -7];
    m.rod(foot, head, p.metal ? 0.44 : 0.29, p.reinforced ? steel : cedar, lod === 2 ? 3 : 6, 0.154);
    if (lod === 2) continue;
    if (s > 0) m.rod([7, -0.1, -8.89], [7, h, -7], 0.226, ink, 5, 0.115);
    m.rod([7 + 1.4 * s, 0.87, -7], [7 - 0.77 * s, 4.46, -7], 0.12, ink, 4);
    m.rod([7 + 1.54 * s, 0.86, -7], [7, 2.67, -8.17], 0.15, oak, 5);
    m.box(7 + s * 1.68, 0.18, -7, 0.67, 0.36, 0.66, iron);
    if (!lod) {
      for (const f of [0.19, 0.24, 0.62, 0.89])
        m.rod(mix(foot, head, f), mix(foot, head, f + 0.023), 0.32 - 0.14 * f, bronze, 7);
    }
  }
  if (lod < 2) {
    if (p.reinforced) {
      m.post(7, -7.43, 0, h, p.metal ? 1.1 : 0.62, iron, 7, 0.46);
      for (let i = 0; i < p.level; i++) {
        const y = (h * (i + 1)) / (p.level + 1);
        m.post(7, -7.43, y - 0.16, y + 0.16, 1.24 - (0.54 * y) / h, i % 2 ? brass : p.lamp, 7);
      }
    }
    m.box(7, h, -7, 1.27, 0.57, 1.11, ink);
    m.rod([7, h, -7.75], [7, h, -5.41], 0.21, bronze, 7);
    m.box(7, 4.38, -7, 2.53, 0.28, 0.42, oak);
    m.box(7, 1.55, -6.55, 3.58, 0.28, 1.22, oak);
    for (const x of [5.84, 8.16]) m.rod([x, 1.58, -6.1], [x, 1.58, -5.69], 0.15, iron, 6);
    m.box(7, 0.47, -5.46, 1.67, 0.94, 0.81, ink);
    m.box(7, 0.96, -5.46, 1.93, 0.12, 1, cedar);
    m.post(5.84, -6.47, 0, 0.94, 0.81, oak, 9);
    m.post(5.84, -6.47, 0.91, 1.16, 0.88, iron, 9, 0.79, true);
    m.post(9.25, -7.36, 0, 4.51, 0.15, oak, 6);
    m.box(8.52, 4.39, -6.35, 2.61, 0.23, 0.25, cedar);
    m.rod([8, 4.39, -7], [9.25, 4.39, -7.36], 0.14, oak);
    m.rod([9.25, 4.39, -7.36], [9.25, 4.39, -6.35], 0.14, oak);
    m.rod([9.25, 3.37, -7.36], [9.25, 4.4, -6.56], 0.1, ink, 4);
    if (!lod) {
      lantern(m, 9.74, 4.4, -6.35, 0.19);
      for (let j = 0; j < 10; j++) {
        const y = 1.88 + j * 0.4;
        m.box(7, y, -7.42, 0.88, 0.083, 0.12, cedar);
      }
      for (const s of sides) m.post(7 + 0.39 * s, -7.42, 1.69, h, 0.061, oak);
      m.post(7, -7, 4.41, 4.6, 1.61, ink, 10);
      m.post(7, -7, 4.6, 5.26, 1.61, p.dye, 10, 0.49);
      m.post(7, -7, 4.54, 4.68, 1.63, brass, 10, 1.47);
    }
  }
  if (lod > 0) rotor(m, p, 0.48, lod);
}

/** Static geometry in metres. LOD 0 pairs with villageLife, 1/2 include parked sails. */
export function settlement(site, lod = 0) {
  if (![0, 1, 2].includes(lod)) throw new RangeError('Expected village LOD 0, 1 or 2');
  const p = pattern(site),
    m = joinery(p, [12000, 2100, 200][lod]);
  floor(m, p, lod);
  if (lod < 2) rim(m, p, lod);
  market(m, p, lod);
  garden(m, p, lod);
  tower(m, p, lod);
  return m.finish();
}

/** Dynamic near geometry. Supply trade.visitor, measured air in m/s and seconds. */
export function villageLife(site, view = {}, air = { x: 0, y: 0, z: 0 }, t = 0) {
  if (![t, air.x, air.y, air.z].every(Number.isFinite)) throw new TypeError('Expected measured air and time');
  return workingLife(pattern(site), view, air, t);
}
