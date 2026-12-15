import { growWood } from '../forest/wood.js';
import { growFoliage } from '../forest/foliage.js';

const TAU = Math.PI * 2;
const TREE_X = 32;
const TREE_Z = -40;
export const GIANT_GROWTH_LAYERS = 225;
const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
const mix = (a, b, t) => a + (b - a) * t;
const smooth = (t) => t * t * (3 - 2 * t);
const length2 = (x, z) => Math.hypot(x, z) || 1;

function trunkPath(seed, pass) {
  const points = [];
  const count = GIANT_GROWTH_LAYERS;
  for (let i = 0; i <= count; i += 1) {
    const t = i / count;
    const y = -44 + 226 * t;
    const envelope = Math.sin(Math.PI * t) ** 0.72;
    const swell = 1 + 0.06 * Math.sin(t * 46 + seed) + 0.025 * Math.sin(t * 121 + 1.7);
    const radius = (13.2 * (1 - t) ** 0.68 + 1.72 * t ** 1.4) * swell;
    const x = TREE_X + 1.8 * Math.sin(t * 3.7 + 0.3) * envelope + 0.35 * Math.sin(t * 23 + seed) * envelope;
    const z =
      TREE_Z + 2.2 * Math.sin(t * 2.8 + 1.1) * envelope + 0.32 * Math.cos(t * 19 + seed * 0.7) * envelope;
    points.push([x, y, z, Math.max(pass === 1 ? 0.65 : 0.8, radius)]);
  }
  return points;
}

function bezierPath(a, b, c, d, radius, count = 20, tipRadius = 0.13) {
  const points = [];
  for (let i = 0; i <= count; i += 1) {
    const t = i / count;
    const q = 1 - t;
    const xyz = [0, 1, 2].map(
      (k) => q ** 3 * a[k] + 3 * q * q * t * b[k] + 3 * q * t * t * c[k] + t ** 3 * d[k],
    );
    const tapered = tipRadius + (radius - tipRadius) * (1 - t) ** 1.08;
    points.push([...xyz, tapered]);
  }
  return points;
}

function supportBranch(site, index, side) {
  const dx = site.x - TREE_X;
  const dz = site.z - TREE_Z;
  const dist = length2(dx, dz);
  const ux = dx / dist;
  const uz = dz / dist;
  const tx = -uz;
  const tz = ux;
  const reach = Math.max(0, (site.r || 16) - 2.5);
  const terminal = side * (6.4 + Math.sin(index)*.45);
  const targetX = site.x - ux * reach + tx * terminal;
  const targetZ = site.z - uz * reach + tz * terminal;
  const startY = Math.max(-10, site.y - 19 - index * 0.3 - side*2.15);
  const start = [TREE_X + ux * 7.6, startY, TREE_Z + uz * 7.6];
  const end = [targetX, site.y - 1.26 - Math.abs(side)*.25, targetZ];
  // The long reach stays low; the final sweep climbs beneath the deck's outer rim.
  const lowT = 0.76;
  const lowX = mix(start[0], end[0], lowT)+tx*side*(4+index*.35);
  const lowZ = mix(start[2], end[2], lowT)+tz*side*(4+index*.35);
  const lowY = site.y - (index === 0 ? 13.5 : 10.5)+side*1.42;
  const p0 = [start[0], start[1], start[2]];
  const p1 = [
    start[0] + ux * dist * 0.22 + tx * side * 2,
    startY + 1.2,
    start[2] + uz * dist * 0.22 + tz * side * 2,
  ];
  const p2 = [lowX - ux * 4, lowY, lowZ - uz * 4];
  const p3 = [lowX, lowY, lowZ];
  const pathA = bezierPath(p0, p1, p2, p3, (index === 0 ? 5.1 : 3.1)*(side?.72:1), 17, side?1.02:1.58);
  const p4 = [lowX, lowY, lowZ];
  const p5 = [lowX + ux * 2.4 + tx * side, site.y - 6.2, lowZ + uz * 2.4 + tz * side];
  const p6 = [end[0] - ux * 1.8, site.y - 2.6, end[2] - uz * 1.8];
  const pathB = bezierPath(p4, p5, p6, end, side?1.02:1.58, 13, side?.48:.73).slice(1);
  return [...pathA, ...pathB];
}

function crownSkeleton(seed, pass) {
  const wood = [];
  const leaves = [];
  const masses = [];
  const count = pass === 1 ? 8 : pass === 2 ? 11 : 14;
  const baseY = pass === 1 ? 136 : 136;
  for (let i = 0; i < count; i += 1) {
    const angle = (i * TAU) / count + 0.23 * Math.sin(i * 8.1 + seed);
    const tier = i % 4;
    const startY = baseY + tier * 8.0 + 1.4 * Math.sin(i * 1.7);
    const span = (pass === 1 ? 28 : 48) * (0.72 + (i % 5) * 0.073);
    const startX = TREE_X + 1.5 * Math.sin(i + seed);
    const startZ = TREE_Z + 1.4 * Math.cos(i * 1.3 + seed);
    const endX = startX + Math.cos(angle) * span;
    const endZ = startZ + Math.sin(angle) * span;
    const endY = startY + 6.2 + (i % 3) * 1.1;
    const main = bezierPath(
      [startX, startY, startZ],
      [startX + Math.cos(angle) * span * 0.34, startY + 0.8, startZ + Math.sin(angle) * span * 0.34],
      [endX - Math.cos(angle) * span * 0.27, endY - 1.3, endZ - Math.sin(angle) * span * 0.27],
      [endX, endY, endZ],
      3.1 - tier * 0.16,
      16,
    );
    wood.push({ id: `crown-limb-${i}`, parent: 'main', path: main });

    const forkCount = pass === 1 ? 1 : 2;
    for (let f = 0; f < forkCount; f += 1) {
      const t = 0.48 + f * (0.39 / Math.max(1, forkCount - 1));
      const base = main[Math.round(t * (main.length - 1))];
      const forkAngle = angle + (f - (forkCount - 1) / 2) * 0.58;
      const forkSpan = 5.4 + ((i * 7 + f * 3) % 6) * 0.63;
      const tip = [
        base[0] + Math.cos(forkAngle) * forkSpan,
        base[1] + 3.3 + (f % 2) * 1.2,
        base[2] + Math.sin(forkAngle) * forkSpan,
      ];
      const fork = bezierPath(
        base.slice(0, 3),
        [
          base[0] + Math.cos(forkAngle) * forkSpan * 0.4,
          base[1] + 1.7,
          base[2] + Math.sin(forkAngle) * forkSpan * 0.4,
        ],
        [tip[0] - Math.cos(forkAngle) * 1.6, tip[1] - 1.2, tip[2] - Math.sin(forkAngle) * 1.6],
        tip,
        0.78,
        8,
      );
      wood.push({ id: `crown-fork-${i}-${f}`, parent: `crown-limb-${i}`, path: fork });
      if (i % 4 === 0 && f === 0) {
        const s = 3.8 + ((i + f * 2) % 5) * 0.45;
        leaves.push({ id: `crown-spray-${i}-${f}`, tip, scale: [s, 3.3, s * (0.9 + (i % 3) * 0.06)] });
      }
    }
    // Overlapping textured foliage masses grow along each limb, not just at tips.
    const massCount = pass === 1 ? 2 : 3;
    for (let c = 0; c < massCount; c += 1) {
      const t = 0.39 + c * (0.61 / Math.max(1, massCount - 1));
      const p = main[Math.round(t * (main.length - 1))];
      const twist = angle + (c % 2 ? 0.42 : -0.34);
      const offset = 1.8 + ((i + c * 3) % 4) * 0.8;
      const center = [
        p[0] + Math.cos(twist) * offset,
        p[1] + 0.65 + (c % 2) * 0.8,
        p[2] + Math.sin(twist) * offset,
      ];
      const r = 8.4 + ((i * 3 + c * 5) % 5) * 0.36;
      masses.push({ center, scale: [r, 5.7 + (c % 2) * 0.25, r * (0.88 + (i % 3) * 0.04)], key: i * 9 + c });
    }
  }
  if (pass > 1) masses.push({ center: [TREE_X, 169, TREE_Z], scale: [9.2, 8.2, 9.0], key: 911 });
  return { wood, leaves, masses };
}

function foliageMass({ center, scale, key }, out) {
  const [rx, ry, rz] = scale;
  const lon = 10,
    lat = 6;
  const point = (j, i) => {
    const v = -Math.PI / 2 + (Math.PI * j) / lat;
    const u = (Math.PI * 2 * i) / lon;
    const wobble =
      1 +
      0.095 * Math.sin(3 * u + key) * Math.cos(2 * v + key * 0.37) +
      0.042 * Math.sin(7 * u - 2 * v + key * 0.11);
    const radial = [Math.cos(v) * Math.cos(u), Math.sin(v), Math.cos(v) * Math.sin(u)];
    return {
      position: [
        center[0] + radial[0] * rx * wobble,
        center[1] + radial[1] * ry * wobble,
        center[2] + radial[2] * rz * wobble,
      ],
      normal: radial,
      uv: [0.5 + radial[0] * 0.48, 0.5 + radial[1] * 0.48],
      shade: 0.74 + 0.18 * (radial[1] + 1) * 0.5 + 0.045 * Math.sin(u * 5 + key),
    };
  };
  const tri = (a, b, c) => {
    for (const p of [a, b, c]) out.push(...p.position, ...p.normal, ...p.uv, 1, clamp(p.shade, 0.55, 1));
  };
  for (let j = 0; j < lat; j += 1)
    for (let i = 0; i < lon; i += 1) {
      const a = point(j, i),
        b = point(j, i + 1),
        c = point(j + 1, i),
        d = point(j + 1, i + 1);
      if (j > 0) tri(a, b, c);
      if (j < lat - 1) tri(b, d, c);
    }
}

export function makeSkeleton(sites, pass) {
  const trunk = trunkPath(2.3, pass);
  const wood = [{ id: 'main', parent: null, path: trunk }];
  const leaves = [];
  for (const [index, site] of sites.entries()) {
    const direction = Math.atan2(site.z - TREE_Z, site.x - TREE_X);
    // Three flowing boughs meet the deck from its inner edge, leaving the 11 m commons open.
    for (const side of [-1, 0, 1]) {
      const path = supportBranch(site, index, side);
      // Follow the actual trunk centre, even at the narrow upper decks.
      const joint = trunk[Math.round(((path[0][1] + 44) * GIANT_GROWTH_LAYERS) / 226)];
      for (let j = 0; j < 5; j++) {
        const w = 1 - smooth(j / 5);
        for (const k of [0, 2]) path[j][k] = mix(path[j][k], joint[k], w);
        path[j][3] *= 1 + 0.32 * w;
      }
      wood.push({ id: `deck-buttress-${site.id}-${side}`, parent: 'main', path });
      if (index === 0) {
        const end = path.at(-1);
        leaves.push({
          id: `deck-moss-${site.id}-${side}`,
          tip: [end[0], end[1] - 0.7, end[2]],
          scale: [1.6, 0.55, 1.25],
        });
      }
    }
    // Slender upward shoots mark the five inhabited decks without obscuring their routes.
    if (index < 4) {
      const path = supportBranch(site, index, 0);
      const p = path[Math.floor(path.length * 0.68)];
      const small = bezierPath(
        p.slice(0, 3),
        [p[0], p[1] + 2, p[2]],
        [p[0] + Math.cos(direction) * 1.5, p[1] + 5, p[2] + Math.sin(direction) * 1.5],
        [p[0] + Math.cos(direction) * 3.5, p[1] + 6, p[2] + Math.sin(direction) * 3.5],
        0.34,
        8,
      );
      wood.push({ id: `deck-shoot-${site.id}`, parent: `deck-buttress-${site.id}-0`, path: small });
    }
  }
  const crown = crownSkeleton(4.2, pass);
  for (const limb of crown.wood) {
    if (limb.parent === 'main') {
      const socket = trunk[Math.round(((limb.path[0][1] + 44) * GIANT_GROWTH_LAYERS) / 226)];
      for (const k of [0, 2]) limb.path[0][k] = socket[k];
    } else {
      // Local taper tracks the available parent cross section.
      const parent = crown.wood.find((b) => b.id === limb.parent);
      const node = parent.path.find((p) => p[0] === limb.path[0][0]);
      for (const [i, p] of limb.path.entries())
        p[3] *= Math.min(1, node[3] * 0.84) * (1 + 0.36 * Math.exp(-i));
    }
  }
  wood.push(...crown.wood);
  leaves.push(...crown.leaves);
  return { wood, leaves, masses: crown.masses };
}

function build(sites, pass = 3) {
  if (
    !Array.isArray(sites) ||
    sites.length !== 5 ||
    sites.some((s) => !Number.isFinite(s?.x + s?.y + s?.z))
  ) {
    throw new TypeError('giant expects the five authored village sites');
  }
  const skeleton = makeSkeleton(sites, pass);
  const bark = growWood(41731, 0, skeleton).vertices;
  const detailed = growFoliage(41731, 0, skeleton);
  const massVertices = [];
  for (const mass of skeleton.masses) foliageMass(mass, massVertices);
  const canopy = new Float32Array(detailed.length + massVertices.length);
  canopy.set(detailed);
  canopy.set(massVertices, detailed.length);
  const values = new Float32Array(bark.length + canopy.length);
  values.set(bark);
  values.set(canopy, bark.length);
  // World meshes carry xyz, normal xyz, uv, material and shade (10 floats/vertex).
  if (values.length / 30 >= 30000) throw new RangeError('giant tree exceeds the 30k triangle budget');
  return values;
}

/** The central hero tree, with a complete trunk, all five under-deck supports and its canopy. */
export function giant(sites) {
  return build(sites, 3);
}

/** Iteration entry point used by the three coordinator visual reviews. */
export function giantPass(sites, pass) {
  const iteration = clamp(Math.trunc(pass), 1, 3);
  return build(sites, iteration);
}
