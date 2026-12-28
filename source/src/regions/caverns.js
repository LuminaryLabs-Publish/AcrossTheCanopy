// Metres in absolute forest coordinates. Streaming, render origin and day are
// deliberately absent from the field. Positive opening means air, not a true SDF.
import {rimwatch,boundary} from '../living/rimwatch.js';
import { localShaft, rimSkeleton } from './ecology.js';
import { gyroid } from './gyroid.js';
const { sin, cos, floor, sqrt, min, max } = Math;
const tau = Math.PI * 2;
const unit = (n) => max(0, min(1, n));
const ease = (t) => t * t * t * (10 + t * (6 * t - 15));
const mix = (a, b, t) => a + (b - a) * t;

import {hash,noise3} from './spatial-noise.js';
export {noise3};
export const ledge = Object.freeze({ x: 0, y: -2496, z: 2016 });
export const flightLevel = (z) => ledge.y + (z - ledge.z) * 0.079;
export const vaultY = -2660;
const fields = new Map();
export function forestField(seed) {
  if (fields.has(seed)) return fields.get(seed);
  const rand = (i, j) => hash(seed, i, j, 238);
  const central = [0, vaultY, 0, 1820, 937, 2810];
  const chambers = [central],
    links = [];
  for (let i = 0; i < 16; i++) {
    const a = ((i + 0.5 + 0.26 * (rand(i, 0) - 0.5)) * Math.PI) / 8;
    const x = cos(a),
      z = sin(a),
      y = vaultY + (rand(i, 1) - 0.5) * 1800;
    const room = [
      x * (2800 + rand(i, 2) * 970),
      y,
      z * (3560 + rand(i, 3) * 640),
      410 + rand(i, 4) * 360,
      272 + rand(i, 5) * 252,
      480 + rand(i, 6) * 360,
    ];
    // The northern continuation is the mouth of the return airway.
    if (i === 11) {
      room[0] = (rand(i, 2) - 0.5) * 212;
      room[1] = flightLevel(-3700);
      room[2] = -3700 + rand(i, 3) * 120;
      room[3] = 708;
      room[4] = 486;
      room[5] = 884;
    }
    chambers.push(room);
    const start =
      i === 11 ? [0, flightLevel(-2050), -2050] : [1280 * x, vaultY + 0.23 * (y - vaultY), 1980 * z];
    const d = start.map((q, k) => room[k] - q);
    links.push({
      start,
      d,
      l: d[0] ** 2 + d[1] ** 2 + d[2] ** 2,
      r: i === 11 ? 272 : 168 + rand(i, 7) * 106,
    });
  }
  // A second route runs between the peripheral rooms, beyond the dense
  // buttresses. A local obstruction need not isolate a whole branch.
  for (let i = 1; i < chambers.length; i++) {
    const start = chambers[i].slice(0, 3),
      end = chambers[(i % 16) + 1];
    const d = start.map((q, k) => end[k] - q);
    links.push({ start, d, l: d[0] ** 2 + d[1] ** 2 + d[2] ** 2, r: 148 + rand(i, 8) * 58 });
  }
  // Limit the warp to the surfaces. The exact airway skeleton is reserved
  // through the union, so random lobes cannot pinch a connection shut.
  function sample(x, y, z) {
    const large = noise3(seed, x / 1320, y / 760, z / 1340);
    const folds = noise3(seed + 11, (x + large * 220) / 462, y / 342, (z - large * 205) / 464);
    const grain = gyroid(x, y, z, seed);
    const warp = 92 * large + 54 * folds + 26 * grain;
    let open = -Infinity;
    for (const [a, b, c, w, h, l] of chambers) {
      const delta = (1 - sqrt(((x - a) / w) ** 2 + ((y - b) / h) ** 2 + ((z - c) / l) ** 2)) * h;
      open = max(open, delta);
    }
    open += warp;
    for (const {
      start: [a, b, c],
      d: [u, v, w],
      l,
      r,
    } of links) {
      const t = unit(((x - a) * u + (y - b) * v + (z - c) * w) / l);
      const dist = sqrt((x - a - u * t) ** 2 + (y - b - v * t) ** 2 + (z - c - w * t) ** 2);
      const pipe = r - dist + 0.32 * warp,
        blend = max(0, 80 - Math.abs(pipe - open));
      open = max(open, pipe) + (blend * blend) / 320;
    }
    const mass = unit(0.58 + 0.31 * large + 0.23 * folds + 0.17 * grain);
    return { open, mass, density: mass * ease(unit(0.5 - open / 156)), warp };
  }
  function gradient(x, y, z) {
    const m = (a, b, c) => sample(a, b, c).density;
    return [
      (m(x + 6, y, z) - m(x - 6, y, z)) / 12,
      (m(x, y + 6, z) - m(x, y - 6, z)) / 12,
      (m(x, y, z + 6) - m(x, y, z - 6)) / 12,
    ];
  }
  const field = { sample, gradient, chambers, links, rand };
  if (fields.size >= 4) fields.delete(fields.keys().next().value);
  fields.set(seed, field);
  return field;
}

// Connected trees that reach around the air volume. One path description
// supplies both the wood sweep and its broad-phase collision capsules.
const skeletons = new WeakMap();
export function boughs(config) {
  if (skeletons.has(config)) return skeletons.get(config);
  const { sample, rand, chambers } = forestField(config.seed);
  const groups = [],
    grid = new Map();
  function register(path) {
    if(config.living)return;
    // Let the lower canopy close beneath the shaft. Adjust the skeleton
    // before registering capsules, sweeping bark or growing surface plants.
    if(config.wilds)for(const p of path){
      const well=localShaft(config.seed,p[0],p[2]);
      if(!well)continue;
      const gap=Math.hypot(p[0]-well.x,p[2]-well.z)-well.radius;
      const influence=ease(unit((360-gap)/115));
      p[1]=mix(p[1],min(p[1],well.bottom-1.6*p[3]-55),influence);
    }
    registerEdges(path);
  }
  function registerEdges(path){
    for (let k = 1; k < path.length; k++) {
      const a = path[k - 1],
        b = path[k],
        r = max(a[3], b[3]) + 18;
      const edge = [a, b];
      for (let i = floor((min(a[0], b[0]) - r) / 256); i <= floor((max(a[0], b[0]) + r) / 256); i++)
        for (let j = floor((min(a[2], b[2]) - r) / 256); j <= floor((max(a[2], b[2]) + r) / 256); j++) {
          const key = i + ',' + j;
          if (!grid.has(key)) grid.set(key, []);
          grid.get(key).push(edge);
        }
    }
  }
  for (let row = 0; row < 13; row++) {
    const z0 = 2520 - 420 * row,
      paths = [];
    const phase = rand(row, 90) * 6.28;
    const extent = sqrt(1 - (z0 / chambers[0][5]) ** 2);
    const span = 1920 * extent,
      rise = 927 * extent;
    const make = (steps, fn, kind) => {
      const path = Array.from({ length: steps + 1 }, (_, i) => {
        const [x, y, z, r] = fn(i / steps),
          { warp, mass } = sample(x, y, z);
        const X = x + warp * 0.39,
          Z = z + warp * 0.28,
          R = r * (0.73 + 0.46 * mass);
        let Y = y + warp * 0.39;
        // Allow for bark lobes and the crowns growing on top. Bend the
        // parent and its collider together, before decorating any LOD.
        const route = flightLevel(Z) + 16;
        const f = ease(unit((2.35 * R + 270 - Math.abs(X)) / 230));
        if (kind === 'crown') Y = mix(Y, min(Y, route - 2.15 * R - 93), f);
        if (kind === 'roof') Y = mix(Y, max(Y, route + 1.22 * R + 93), f);
        return [X, Y, Z, R];
      });
      paths.push({ kind, path });
      register(path);
    };
    for (const side of [-1, 1]) {
      // Long lateral, overlapping limbs. Their tips penetrate the next stand.
      for (let k = 0; k < 3; k++)
        make(
          36,
          (t) => {
            const a = t * Math.PI,
              wave = phase + 8 * t + 2 * k + side;
            return [
              (2 * t - 1) * span * 1.15,
              vaultY + side * (rise * (0.43 + 0.57 * sin(a)) + 99 * sin(wave) + 40 * cos(2.6 * wave)),
              z0 + 440 * (t - 0.5) * (k % 2 ? 1 : -1) + 124 * cos(wave) + 154 * (k - 1),
              (118 + 53 * rand(row, k + 54)) * (1 + 0.17 * cos(1.65 * wave)),
            ];
          },
          side > 0 ? 'roof' : 'crown',
        );
      // A few buttresses curl into the chamber. The others trace its rim.
      const near = (row % 2 ? 1 : -1) === side && row !== 6;
      const throat = near ? 172 + rand(row, 10) * 245 : span * (0.63 + 0.39 * rand(row, 12));
      const height = flightLevel(z0);
      for (let k = 0; k < 2; k++)
        make(
          32,
          (t) => {
            const angle = phase + 11 * t + Math.PI * k,
              f = sin(t * Math.PI);
            const bend = (span - throat) * (1 - f ** 2);
            return [
              side * (throat + bend + 49 * cos(angle) + 36 * sin(2.2 * angle)),
              mix(vaultY - rise, vaultY + rise, t) + (height - vaultY) * f + 48 * sin(angle),
              z0 + sin(6 * t + phase) * 129 + 76 * sin(angle) + 270 * (t - 0.5),
              (k ? 65 : 104) * (1 + 0.33 * cos(angle + phase)),
            ];
          },
          'arch',
        );
      // Smaller offshoots bind an arch to its companion and return to wood.
      const [a, b] = paths.slice(-2).map((o) => o.path);
      for (let branch = 0; branch < 3; branch++) {
        const path = a.map(([x, y, z, r], i) => {
          const u = i / 32,
            angle = phase + 17 * u + 2.09 * branch;
          const f = sin(u * Math.PI),
            t = branch === 0 ? u : 0.37 * f;
          const X = mix(x, b[i][0], t) + f * r * 1.29 * cos(angle);
          const Y = mix(y, b[i][1], t) + f * r * 0.61 * sin(angle * 1.51);
          const Z = mix(z, b[i][2], t) + f * r * 1.24 * sin(angle);
          const R = r * (0.09 + 0.091 * (1 + sin(angle * 0.57)));
          // Veer around the throat of the through route, even on other seeds.
          const radius = Math.max(0, 1 - Math.abs(Y - flightLevel(Z)) / 160);
          return [side * max(side * X, (R + 76) * radius), Y, Z, R];
        });
        paths.push({ path, kind: 'root' });
        register(path);
      }
    }
    groups.push({ paths, z: z0 });
  }
  // Wrap the peripheral volumes in transverse tree vaults. Leave their
  // long axes free so the through airways survive a change in room depth.
  for (let n = 1; n < chambers.length; n++) {
    const [x, y, z, w, h, l] = chambers[n],
      paths = [];
    const distance = Math.hypot(x, z),
      dx = x / distance,
      dz = z / distance;
    const width = Math.hypot(w * dz, l * dx),
      length = Math.hypot(w * dx, l * dz);
    for (let k = -2; k <= 2; k++) {
      const phase = rand(n, k + 128) * tau;
      const path = Array.from({ length: 41 }, (_, i) => {
        const a = (i * tau) / 40 + phase;
        const drift = 0.43 * k * length + 68 * sin(3 * a + phase) + 75 * cos(a);
        const cross = width * (0.96 + 0.12 * cos(3 * a + phase)) * cos(a);
        const X = x + dx * drift - dz * cross,
          Z = z + dz * drift + dx * cross;
        const Y = y + h * (0.97 + 0.1 * sin(4 * a)) * sin(a);
        const { warp, mass } = sample(X, Y, Z);
        return [
          X + warp * 0.32,
          Y + warp * 0.36,
          Z + warp * 0.21,
          (52 + 56 * mass) * (1 + 0.27 * sin(5 * a + phase)),
        ];
      });
      paths.push({ path, kind: 'arch' });
      register(path);
    }
    groups.push({ paths, x, z });
  }
  // An elder's limb supports the overlook from behind the pilot.
  const stem = Array.from({ length: 17 }, (_, i) => [
    i * i * 2,
    ledge.y - 17 - i ** 1.65 * 3,
    ledge.z + 23 + i * 20,
    18 + 4 * i,
  ]);
  register(stem);
  groups[1].paths.push({ path: stem, kind: 'launch' });
  // The two forks begin within the elder and frame the launch without
  // crossing the deck. Their surfaces and contacts share the same sweep.
  for (const side of [-1, 1]) {
    const angle = rand(42, side) * tau;
    const path = Array.from({ length: 31 }, (_, i) => {
      const t = i / 30;
      const bend = ease(unit(t * 2.35));
      const width = (3.24 - 1.72 * t) * ease(unit((1.04 - t) * 5));
      return [
        side * (5.1 + 1.6 * t + 5 * t ** 3 + 0.55 * sin(13 * t + angle)),
        ledge.y - 9 + 8 * bend + 0.63 * sin(8 * t + angle) - 7 * t ** 5,
        ledge.z + 22 - 51 * t,
        max(0.04, width),
      ];
    });
    register(path);
    groups[1].paths.push({ path, kind: 'fork' });
  }
  if(config.living){
    // Fracture the actual Underbough paths, before both worker meshing and
    // capsule registration. Never stretch a branch to the distant bottom.
    const w=rimwatch(config.seed);
    for(const group of groups){
      const parts=[];
      for(const {kind,path} of group.paths){
        let segment=[];
        const end=()=>{if(segment.length>=2){parts.push({kind,path:segment});registerEdges(segment);}segment=[];};
        for(const p of path){
          const x=p[0]-w.x,z=p[2]-w.z;
          if(Math.hypot(x,z)<boundary(w,...p)+p[3]*1.5+345)end();
          else segment.push(p);
        }
        end();
      }
      group.paths=parts;
    }
  }
  function nearby(x,z,y){
    const original=grid.get(floor(x / 256) + ',' + floor(z / 256)) ?? [];
    const well=config.wilds && localShaft(config.seed,x,z,y,config.living);
    if(!well)return original;
    const edges=rimSkeleton(well).near(x,z,y);
    return edges.length ? original.concat(edges) : original;
  }
  const result = { groups, nearby };
  skeletons.set(config, result);
  return result;
}

export function limbFloor(config, x, z, y) {
  let top = Math.abs(x) <= 4 && z >= ledge.z - 5 && z <= ledge.z + 23 && y >= ledge.y ? ledge.y : -Infinity;
  for (const [a, b] of boughs(config).nearby(x, z, y)) {
    const u = b[0] - a[0],
      v = b[1] - a[1],
      w = b[2] - a[2],
      l = u * u + w * w;
    if (!l || Math.abs(v) > sqrt(l) * 1.6) continue;
    const t = unit(((x - a[0]) * u + (z - a[2]) * w) / l);
    const q = mix(a[3], b[3], t) ** 2 - (x - a[0] - u * t) ** 2 - (z - a[2] - w * t) ** 2;
    if (q <= 0) continue;
    const h = a[1] + v * t + sqrt(q);
    if (h <= y) top = max(top, h);
  }
  return top;
}
export function deflect(config, p) {
  for (const [a, b] of boughs(config).nearby(p.x, p.z, p.y)) {
    const u = b[0] - a[0],
      v = b[1] - a[1],
      w = b[2] - a[2];
    const x = p.x - a[0],
      y = p.y + 1 - a[1],
      z = p.z - a[2];
    const t = unit((x * u + y * v + z * w) / (u * u + v * v + w * w));
    const dx = x - t * u,
      dy = y - t * v,
      dz = z - t * w,
      d = Math.hypot(dx, dy, dz);
    const push = mix(a[3], b[3], t) + 0.33 - d;
    if (push <= 0 || !d) continue;
    const velocity = min(0, (dx * p.vx + dy * p.vy + dz * p.vz) / d);
    p.x += (push * dx) / d;
    p.y += (push * dy) / d;
    p.z += (push * dz) / d;
    p.vx -= (velocity * dx) / d;
    p.vy -= (velocity * dy) / d;
    p.vz -= (velocity * dz) / d;
  }
}
