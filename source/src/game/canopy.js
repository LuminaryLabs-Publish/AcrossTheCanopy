import specimen from './specimen.json' with { type: 'json' };
import { multiRaycast, sweepQuery } from 'nexusengine/domains/physics/queries';
import { ROUTES } from './content.js';

export const eye = 1.72;
const distance = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const mid = (a, b) => a.slice(0, 3).map((v, i) => (v + b[i]) / 2);
const sub = (a, b) => a.slice(0, 3).map((v, i) => v - b[i]);
const shift = (a, y) => [a[0], a[1] + y, a[2]];
const xyz = (a) => a.slice(0, 3);
export function grow({ origin = [-17, 9, -26], angle = 0, scale = 1 } = {}) {
  if (!(scale > 0 && Number.isFinite(scale))) throw Error('Invalid scale');
  const c = Math.cos(angle),
    s = Math.sin(angle);
  const place = ([x, y, z]) => [c * x + s * z, y, c * z - s * x].map((v, i) => origin[i] + scale * v);
  const byId = new Map();
  for (const { id, parent, rings } of specimen.wood) {
    const path = rings.map((p) => [...place(p), p[3] * scale]);
    if (parent) {
      const base = byId
        .get(parent)
        .path.reduce((a, b) => (distance(a, path[0]) < distance(b, path[0]) ? a : b));
      if (distance(base, path[0]) > 0.05) path.unshift([...xyz(base), path[0][3] * 1.2]);
    }
    byId.set(id, { id, parent, path });
  }
  return {
    wood: [...byId.values()],
    leaves: specimen.leaves.map((p) => ({ ...p, tip: place(p.tip), scale: p.scale.map((v) => v * scale) })),
  };
}
export const tree = grow();
const route = (id) => ROUTES['atc:route/' + id].path;
const upper = route('trunk-switchback');
const bridge = route('rows-market-bridge');
const market = [28, 61, -60],
  gate = [38, 59, -76],
  station = [46, 36, -96];
export const rows = [8, 71, -20];
const loop = [
  [-8, 71, -19],
  [-16, 71, -12],
  [-27, 71, -15],
  [-33, 70, -24],
  [-31, 71, -46],
  [-20, 73, -46],
  [-9, 71, -46],
  [-6, 71, -34],
];
// Each edge describes a continuous walking surface, independent of the camera.
export const trails = [
  ['perch', route('starter-branch')],
  ['climb', upper],
  ['rows', [upper.at(-1), ...bridge.slice(1), market]],
  ['circuit', [rows, ...loop, rows]],
  ['launch', [upper[2], [4, 79, 13], [-5, 79, 9]]],
  ['landing', [[-8, 72, -14], loop[0]]],
  [
    'orchard',
    [
      [10, 71, -28],
      [4, 71, -36],
      [4, 70, -40],
    ],
  ],
  ['dock', [[14, 61, -52], market]],
  ['lock', [market, [36, 61, -69], gate]],
  ['lower', [gate, [49, 54, -81], [61, 49, -78], [69, 44, -87], [61, 40, -94], station]],
  ['terminal', [station, [50, 35, -105]]],
  ['lift', [station, [44, 35, -94]]],
];
export const decks = [
  ['starter-perch', [0, 86, 48], 19, 22, 2.2],
  ['hanging-rows', [8, 71, -24], 31, 25, 1.4],
  ['low-market', market, 31, 19, 2.2],
  ['old-descent-station', [50, 35, -105], 25, 24, 3],
];
export const surfaces = [],
  obstacles = [];
export function capsule(id, a, b, radius) {
  const [x, y, z] = sub(b, a),
    l = distance(a, b);
  if (l < 1e-6) return { id, shape: { id, type: 'sphere', radius }, pose: { position: xyz(a) } };
  const q = [z, 0, -x, l + y],
    m = Math.hypot(...q);
  return {
    id,
    shape: { id, type: 'capsule', halfHeight: l / 2, radius },
    pose: { position: mid(a, b), rotation: m < 1e-9 ? [1, 0, 0, 0] : q.map((v) => v / m) },
  };
}
function panel(id, a, b, width, thick = 0.32, depth) {
  const [x, y, z] = sub(b, a),
    length = distance(a, b);
  const yaw = Math.atan2(x, z),
    pitch = -Math.atan2(y, Math.hypot(x, z));
  const sy = Math.sin(yaw / 2),
    cy = Math.cos(yaw / 2),
    sp = Math.sin(pitch / 2),
    cp = Math.cos(pitch / 2);
  const normal = [Math.sin(yaw) * Math.sin(pitch), Math.cos(pitch), Math.cos(yaw) * Math.sin(pitch)];
  const position = shift(mid(a, b), -eye).map((v, i) => v - (normal[i] * thick) / 2);
  const halfExtents = [width / 2, thick / 2, depth ? depth / 2 : length / 2 + 0.16];
  surfaces.push({
    id,
    shape: { id, type: 'box', halfExtents },
    pose: { position, rotation: [cy * sp, sy * cp, -sy * sp, cy * cp] },
    reach: Math.hypot(...halfExtents) + 2,
    locked: id.startsWith('lower/'),
  });
}
for (const [id, p, w, d, h] of decks) panel(id, p, p, w, h, d);
for (const [id, path] of trails)
  for (let i = 1; i < path.length; i++) panel(id + '/' + i, path[i - 1], path[i], id === 'climb' ? 4 : 3.5);
for (const { id, path } of tree.wood) {
  const stride = path.length > 50 ? 4 : 3;
  for (let i = 0; i < path.length - 1; i += stride) {
    const a = path[i],
      b = path[Math.min(path.length - 1, i + stride)];
    const radius = Math.max(a[3], b[3]);
    obstacles.push({ ...capsule(id + '/' + i, a, b, radius), reach: radius + distance(a, b) / 2 });
  }
}
export function support(point, unlocked = false, drop = 0.85) {
  const scene = surfaces.filter(
    (t) => (unlocked || !t.locked) && distance(point, t.pose.position) < t.reach + drop,
  );
  const hits = multiRaycast(scene, {
    origin: shift(point, 0.65 - eye),
    direction: [0, -1, 0],
    maxDistance: drop + 0.65,
    surface: true,
  });
  const top = hits.find((h) => !h.initialContact && h.normal[1] > 0.75);
  return top && { id: top.id, y: top.surfacePoint[1] + eye };
}
export function blocked(a, b, solid = obstacles) {
  const radius = distance(a, b) + 2;
  const near = solid.filter(
    (t) =>
      Math.abs(t.pose.position[1] - a[1]) < t.reach + radius &&
      distance(a, t.pose.position) < t.reach + radius,
  );
  if (!near.length) return false;
  // Overlapping spheres cover the full 1.72m profile with a conservative waist.
  return [0.31, 0.67, 1.04, 1.41].some((y) =>
    sweepQuery(near, {
      origin: shift(a, -y),
      end: shift(b, -y),
      shape: { id: 'body', type: 'sphere', radius: 0.32 },
    }),
  );
}
export function step(a, b, open, air = false) {
  const n = Math.max(1, Math.ceil(distance(a, b) / 0.25));
  let last = a;
  for (let i = 1; i <= n; i++) {
    const next = a.map((v, k) => v + ((b[k] - v) * i) / n);
    if (!air) {
      next[1] = last[1];
      const floor = support(next, open);
      if (!floor) return null;
      next[1] = floor.y;
    }
    if (blocked(last, next)) return null;
    last = next;
  }
  return last;
}

// Route waypoints guide the controller. Only a swept, supported edge is admitted.
export function walkPath(start, goal, open, reverse = true) {
  const nodes = new Map(),
    edges = new Map();
  function add(p) {
    const k = p.join(',');
    if (!nodes.has(k)) {
      nodes.set(k, p);
      edges.set(k, new Set());
    }
    return k;
  }
  const source = add(start),
    target = add(goal);
  for (const [name, path] of trails) {
    if (name === 'lower' && !open) continue;
    for (let i = 1; i < path.length; i++) {
      const a = add(path[i - 1]),
        b = add(path[i]);
      edges.get(a).add(b);
      if (name !== 'lower' || reverse) edges.get(b).add(a);
    }
  }
  for (const k of [source, target]) {
    for (const [id, p] of nodes) {
      if (id === k || distance(nodes.get(k), p) > 30) continue;
      const [a, b] = k === source ? [k, id] : [id, k];
      if (!reverse && nodes.get(a)[1] < 40 && nodes.get(b)[1] >= 40) continue;
      const result = step(nodes.get(a), nodes.get(b), open);
      if (result && distance(result, nodes.get(b)) < 1.1) edges.get(a).add(b);
    }
  }
  // Identical endpoints need no edges. Preserve a valid target interaction.
  if (source === target) return [start, goal];
  const queue = [source],
    via = new Map([[source, null]]);
  for (const key of queue) {
    if (key === target) {
      const result = [];
      for (let k = key; k; k = via.get(k)) result.unshift(nodes.get(k));
      return result;
    }
    for (const next of edges.get(key))
      if (!via.has(next)) {
        via.set(next, key);
        queue.push(next);
      }
  }
  return [];
}
