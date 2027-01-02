import {groundCover} from './environment.js';
import {crownLimits} from './silhouette.js';
import { joinedWood, simpleWood, unit, between, offset, distance, difference, cross } from './timber-wood.js';

const tau = 2 * Math.PI;
function dice(seed) {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}
const point = (p, n, u, v, shade) => [p, n, u, v, shade];
const room = (p) => Math.max(0.25, Math.min(Math.abs(p[0]), Math.abs(p[2])) - 7.5);

class Mesh {
  constructor(triangles) {
    this.buffer = new Float32Array(triangles * 30);
    this.cursor = 0;
  }
  vertex(p, x, y, z, u, v, m, k) {
    let b = this.buffer,
      i = this.cursor;
    if (i === b.length) {
      this.buffer = new Float32Array(b.length * 2);
      this.buffer.set(b);
      b = this.buffer;
    }
    b[i] = p[0];
    b[i + 1] = p[1];
    b[i + 2] = p[2];
    b[i + 3] = x;
    b[i + 4] = y;
    b[i + 5] = z;
    b[i + 6] = u;
    b[i + 7] = v;
    b[i + 8] = m;
    b[i + 9] = k;
    this.cursor += 10;
  }
  put(m, q) {
    const d = q[1];
    this.vertex(q[0], d[0], d[1], d[2], q[2], q[3], m, q[4]);
  }
  tri(m, a, b, c) {
    this.put(m, a);
    this.put(m, b);
    this.put(m, c);
  }
}

// A radial stack can form a ragged leaf cluster or a scalloped bracket.
// Cap and gill UVs share a polar origin. The shader reads signed height
// to place wet margins, radial gills, pores and growth bands.
function rosette(out, p, r, h, phase, segments, rings, cap, drift = 0) {
  const mat = cap ? 13 : 4;
  function sample(t, w, y, slope, shade) {
    const a = t * tau + phase,
      x = Math.cos(a),
      z = -Math.sin(a);
    const ripple =
      Math.sin(a * 5 + phase) + 0.7 * Math.cos(3 * a + 2 * phase) + 0.55 * Math.sin(9 * a - 3 * phase);
    const fold = cap ? 0 : Math.sin(2 * a - phase * 0.6);
    const width = w * (1 + ripple * (cap ? 0.033 : 0.16) + fold * 0.16);
    const serration=cap?0:.034*w*Math.sin(11*a+phase)*Math.sin(3*a-phase);
    const lift = y + w * (cap ? 0.055 : 0.27) * Math.sin(phase + 7 * a) + fold * w * 0.19 + serration;
    const q = [p[0] + r * (x * width + drift * (lift + 0.4)), p[1] + h * lift, p[2] + r * z * width];
    const normal = unit([x * w, slope, z * w]);
    const k = cap ? shade : Math.min(1, shade + 0.05 * ripple);
    return point(q, normal, cap ? x * width : q[0] / 5, cap ? z * width : q[2] / 5, k);
  }
  let last = null;
  for (let i = 0; i < rings.length; i++) {
    const ring = [];
    for (let j = 0; j < segments; j++) ring.push(sample(j / segments, ...rings[i]));
    const pole = i ? null : sample(0, 0, cap ? -0.92 : -0.7, -1, cap ? -1 : 0.31);
    for (let j = 0; j < segments; j++) {
      const k = (j + 1) % segments;
      if (last) {
        out.tri(mat, last[j], last[k], ring[j]);
        out.tri(mat, last[k], ring[k], ring[j]);
      } else out.tri(mat, pole, ring[k], ring[j]);
    }
    last = ring;
  }
  const top = sample(0, 0, 1, 1, 1);
  for (let j = 0; j < segments; j++) out.tri(mat, last[j], last[(j + 1) % segments], top);
}

const fanRings = [
  [1, -0.21, -0.46, 0.52],
  [0.71, 0.39, 1.26, 0.84],
];
const lowRings = [[1, 0, 0.4, 0.72]];
const fungusRings = [
  [0.82, -0.29, -1.7, -0.38],
  [1, 0, -0.32, -0.02],
  [0.98, 0.19, 0.51, 0.17],
  [0.73, 0.61, 1.18, 0.64],
];
const bracketRings = [[1, 0, 0, 0]];

// A concave leaflet with a raised midrib. The base has zero flutter weight.
function blade(out, p, a, length, rise, width, droop) {
  const x = Math.cos(a),
    z = Math.sin(a),
    side = [-z, 0, x];
  const normal = unit([-x * rise, 1, -z * rise]);
  const end = [p[0] + length * x, p[1] + length * (rise - droop), p[2] + length * z];
  const mid = between(p, end, 0.46);
  mid[1] += length * droop * 0.24;
  const tip = point(end, unit([x * (2 * droop - rise), 1, z * (2 * droop - rise)]), 0.5, 1, 1);
  const base = point(p, normal, 0.5, 0, 0.52);
  const ridge = point(offset(mid, normal, width * 0.38), normal, 0.5, 0.46, 0.99);
  const l = point(offset(mid, side, width), unit(offset(normal, side, 0.47)), 0, 0.46, 0.76);
  const r = point(offset(mid, side, -width), unit(offset(normal, side, -0.47)), 1, 0.46, 0.82);
  out.tri(1, base, l, ridge);
  out.tri(1, ridge, l, tip);
  out.tri(1, base, ridge, r);
  out.tri(1, ridge, tip, r);
}

function flower(out, p, phase, length, count, wind) {
  for (let i = 0; i < count; i++) {
    const a = i * 2.4 + phase;
    const size = length * (0.81 + 0.2 * Math.sin(a * 4)) * (1 + wind * 0.26 * Math.cos(a));
    blade(
      out,
      p,
      a,
      size,
      0.35 + i / count,
      size * (0.12 + (0.11 * i) / count),
      0.72 + 0.36 * Math.cos(phase + i),
    );
  }
}

function crown(out, tree, branch, site, lod, rand, detail) {
  const leader = branch === tree,
    small = tree.role === 'sapling',
    twig = branch.role === 'twig';
  const p = branch.path.at(-1),
    flag = tree.species === 'pennant',
    skirt = tree.species === 'curtain';
  // Use the terminal itself as a seed so culling a neighbouring twig
  // never reshapes a retained crown as the stand changes detail.
  const growth = site.r8;
  if (growth) rand = dice(tree.seed ^ Math.round(p[0] * 971 + p[1] * 613 + p[2] * 337));
  const phase = rand() * tau,
    species = tree.species;
  const size = small
    ? Math.min(4, distance(tree.path[0], tree.path.at(-1)) * 0.31)
    : leader
      ? 10.4
      : twig
        ? 5.2
        : 8.1;
  // Buds facing a bright opening spread laterally. At depth the crowns
  // thin, exposing structure while keeping the identifiable leading tips.
  const sun = (tree.habitat?.sun ?? growth?.sun ?? site.light) * (1 - 0.86 * (growth?.dark ?? 0));
  const lean = growth?.gyroid ?? 0;
  const spread = growth ? (0.65 + 0.76 * (growth.crownSpread ?? 0.5)) * (0.52 + 0.58 * sun) : 1;
  const width = size * (0.84 + rand() * 0.36) * (0.87 + 0.32 * (tree.habitat?.density ?? site.density));
  const broad=site.config?.wilds && site.j===0 && !site.well && !small;
  const spacing=out.limits?.get(p)??Infinity;
  const target=width*spread*(broad?2.45:1);
  const r=Math.min(room(p)*(broad?.93:growth?.44:.65),broad&&Number.isFinite(spacing)?Math.min(target*1.65,spacing):target);
  const h =
    r *
    (broad ? .48 : 1) * (flag ? 0.31 : species === 'spire' ? 0.76 : skirt ? 0.62 : 0.44) *
    (0.98 + 0.27 * Math.sin(phase * 3));
  const drift = (flag ? 0.53 * site.wind : 0.13 * site.wind) + lean * 0.18;
  const fine = !lod && (!small || detail);
  rosette(out, p, r, h, phase, fine ? 10 : lod === 2 ? 4 : 5, fine ? fanRings : lowRings, false, drift);
  if (!fine) return;
  const patch=site.environment?groundCover(growth.seed,site.x+p[0],site.y+p[1],site.z+p[2]):.5;
  const scale = growth ? (0.66 + 0.93 * (growth.leafSize ?? 0.5))*(.8+.4*patch) : 1;
  const curl = growth ? 0.42 + 1.07 * (growth.leafCurl ?? 0.5) : 1;
  // Offset lobes break up the silhouette. The petioles start inside an
  // existing leaf mass and carry increasingly narrow, sunlit outer leaves.
  for (let i = 0; i < (detail ? 5 : 3); i++) {
    const angle = phase + 2.4 * i,
      dx = Math.cos(angle),
      dz = Math.sin(angle);
    const shelf = 0.07 + 0.54 * Math.sin(angle * 4) + dx * lean * 0.17;
    const anchor = [p[0] + r * 0.7 * dx, p[1] + h * shelf, p[2] + r * 0.7 * dz];
    const radius = r * (0.58 + 0.15 * Math.cos(angle * 3));
    rosette(out, anchor, radius, h * 0.69, angle, 5, lowRings, false, drift);
    const edge = [anchor[0] + radius * 0.58 * dx, anchor[1] + h * 0.12, anchor[2] + radius * 0.58 * dz];
    for (let j = 0; j < 4; j++) {
      const len = Math.min(room(edge), r * (0.48 + 0.16 * Math.sin(angle + j)) * scale);
      blade(
        out,
        edge,
        angle + (j - 1.5) * 0.78,
        len,
        0.21 + j * 0.43,
        len * (0.14 + 0.03 * j),
        (skirt ? 1.69 : 0.91) * curl,
      );
    }
  }
}

function liana(out, p, length, angle, seed, lod) {
  const path = [],
    n = lod ? 3 : 7;
  const radius = 0.075 + length * 0.005;
  for (let j = 0; j <= n; j++) {
    const t = j / n,
      a = angle + t * 4.8;
    const q = [
      p[0] + Math.sin(a) * t * 1.5,
      p[1] - t * length,
      p[2] + Math.cos(a) * t,
      radius * (1 - 0.83 * t),
    ];
    path.push(q);
    if (!lod && j > 0) {
      for (let k = 0; k < 2; k++) {
        const size = 0.27 + 0.58 * Math.abs(Math.sin(seed + j + k));
        blade(out, q, a + Math.PI * k, size, 0.17, size * 0.24, 0.82);
      }
    }
  }
  simpleWood(path, 3, out, 3);
}

function brackets(out, tree, site, lod, rand, budget) {
  const fallen = tree.role === 'fallen';
  const wet = site.moisture * (1 - 0.51 * site.light),
    colony = Math.max(tree.fungi, wet * 0.65 + tree.rot * 0.35);
  const groups = site.profile === 5 ? 6 : Math.floor(0.77 + 4 * colony);
  for (let i = 0; i < groups; i++) {
    const a =
      tree.path[Math.floor((fallen ? 0.19 + rand() * 0.59 : 0.43 + rand() * 0.32) * (tree.path.length - 1))];
    const phase = Math.atan2(-a[2], -a[0]) + i * 2.4 - 0.34;
    const patch=site.environment?groundCover(site.r8.seed,site.x+a[0],site.y+a[1],site.z+a[2]):.5;
    const size = (.7+.6*patch)*(site.profile === 5 ? 5.3 : 1.3 + 2 * colony) * (1 - (0.62 * i) / groups);
    for (let j = 0; j < 3; j++) {
      if ((lod && j) || out.cursor / 30 + 100 > budget) break;
      const angle = phase + Math.sin(5 * j) * 0.62,
        scale = size * (1 - j * 0.25);
      const edge = a[3] * 0.86 + scale * 0.21;
      const p = [a[0] + Math.cos(angle) * edge, a[1] + j * size * 0.58, a[2] + Math.sin(angle) * edge];
      const r = Math.min(scale, room(p) * 0.89);
      rosette(out, p, r, r * 0.41, angle, lod ? 6 : 12, lod ? bracketRings : fungusRings, true);
    }
  }
}

function sample(path, n) {
  if (n >= path.length) return path;
  return Array.from({ length: n }, (_, i) => path[Math.round((i * (path.length - 1)) / (n - 1))]);
}

// Coarse, site-local card source. Never pay for joined hero wood or fine leaf fans.
export function proxyWood(site, stand) {
  const out=new Mesh(360);
  if(site.config?.wilds && site.j===0)out.limits=crownLimits(stand.trees);
  distant(out,stand.trees,site);
  return out.buffer.slice(0,out.cursor);
}

function distant(out, trees, site) {
  const old = trees.filter((t) => t.role === 'ancient');
  const braided = old.some(t => t.joint === 'intertwined');
  for (const t of old) {
    const rand = dice(t.seed);
    simpleWood(sample(t.path, t.joint === 'intertwined' ? 12 : old.length > 2 ? 4 : 7), old.length > 2 ? 3 : 4, out);
    crown(out, t, t, site, 2, rand, false);
    // Spend the 200 triangle budget on the two silhouettes before small limbs.
    if (braided) continue;
    // Retain a wide fork and the largest lateral cloud of each old trunk.
    const limbs = t.branches.filter((b) =>
      (b.role === 'fork' || b.role === 'bough') && (!site.r8 || b.joint !== 'graft'),
    );
    const limit = old.length > 2 ? 1 : old.length > 1 ? 2 : 5;
    for (let i = 0; i < Math.min(limit, limbs.length); i++) {
      const b = limbs[Math.floor(((i + 0.5) * limbs.length) / limit)];
      simpleWood(sample(b.path, 3), 3, out);
      crown(out, t, b, site, 2, rand, false);
    }
  }
  // A living bridge is a more important distant landmark than a fallen log.
  if (site.r8) {
    for (const t of old)
      for (const b of t.branches)
        if (b.joint === 'graft' && out.cursor / 30 <= 188) simpleWood(sample(b.path, 3), 3, out);
  }
  for (const t of trees)
    if (t.role === 'fallen' && out.cursor / 30 < 188) simpleWood(sample(t.path, 3), 3, out);
}

// Child trees remain separate solids. Their roots wrap around the exact
// bearing station chosen in growth.js, so a fallen host works as well.
function rootPads(out,trees){
  const hosts=new Map(trees.flatMap(t=>[t,...t.branches]).map(t=>[t.id,t.path]));
  for(const child of trees){
    if(!child.generation)continue;
    const path=hosts.get(child.hostId);
    const foot=child.path[0];
    const j=path?.findIndex(p=>distance(p,foot)<1e-6)??-1;
    if(j<0)throw Error('Missing root contact '+child.id);
    const support=path[j][3],radius=foot[3];
    const axis=unit(difference(path[Math.min(j+1,path.length-1)],path[Math.max(0,j-1)]));
    const normal=unit(cross(axis,Math.abs(axis[1])>.94?[1,0,0]:[0,1,0]));
    const lift=unit(cross(normal,axis));
    for(const sign of [-1,1]){
      const start=offset(foot,unit(difference(child.path[1],foot)),support+radius*.84);
      const elbow=offset(offset(foot,normal,sign*.72*support),lift,.79*support);
      const end=offset(offset(foot,normal,sign*.79*support),axis,sign*support*.38);
      simpleWood([[...start,.41*radius],[...elbow,.34*radius],[...end,.075*radius]],5,out,0,true);
    }
  }
}

/** Build a Float32 triangle stream in the forest provider's 10-float format.
 * lod 0: continuous unions, layered foliage and epiphytes
 * lod 1: exposed axes, reduced crowns and dominant hanging structures
 * lod 2: broad silhouette, without view-dependent geometry
 */
export function timber(site, stand, lod = 0, streamed = false, stage = 'connected') {
  const trees = stand?.trees;
  if (![0, 1, 2].includes(lod) || !Array.isArray(trees) || !Number.isInteger(site?.seed)) {
    throw new TypeError('timber requires a seeded site, stand and lod 0..2');
  }
  const old = trees.filter((t) => t.role === 'ancient').length;
  const out = new Mesh(lod ? (lod === 2 ? 200 : 3000) : 12000 + old * 6300);
  const preserve=site.config?.wilds;
  const closeAxes=!!site.config?.living;
  if(preserve && site.j===0)out.limits=crownLimits(trees);
  if (lod === 2 && !preserve) {
    distant(out, trees, site);
    return out.buffer.slice(0, out.cursor);
  }
  const living = streamed && closeAxes;
  if (!lod && (!streamed || (living && stage === 'connected')))
    joinedWood(trees, out, old >= 3 || trees.length > 7, site.r8, streamed);
  else {
    for (const t of trees) {
      const small = t.role === 'sapling';
      const path = preserve?t.path:sample(t.path, small ? (site.r8 ? 3 : 4) : t.joint === 'intertwined' ? 17 : 11);
      simpleWood(path, preserve ? (small ? 4 : lod===2 ? 9 : 11) : small ? 3 : t.role === 'fallen' ? 4 : old >= 4 ? 6 : 7, out, 0, closeAxes);
      for (const b of t.branches) {
        if (!preserve && (b.role === 'twig' || (small && old >= 3))) continue;
        const coarse = old >= 4 || b.role === 'root';
        const samples = b.role === 'runner' ? 13 : small ? 2 : site.r8 && old >= 4 && b.role === 'root' ? 3 : old >= 3 ? 4 : 5;
        simpleWood(preserve?b.path:sample(b.path, samples), preserve ? (small || coarse ? 4 : lod===2 ? 5 : 6) : small || coarse ? 3 : 4, out, 0, closeAxes);
      }
    }
  }
  if (!lod && living && stage === 'connected') rootPads(out,trees);
  if (stage === 'structure') return out.buffer.slice(0, out.cursor);
  // Each live crown has one owner. Only the distant proxy and legacy
  // recipes need their own rosettes. Keep bark, roots and fungi here.
  const foliage=streamed?1:preserve?0:lod;
  const budget = foliage ? 3000 : out.cursor / 30 + 11800;
  // Preserve a low-cost cloud at every terminal even in a mature stand.
  const tipCount = trees.reduce((total, t) => total + t.branches.length + 1, 0);
  let fineBudget = budget - out.cursor / 30 - 10 * tipCount - 1200;
  const hanging = [7, 12].includes(site.profile);
  const drape = site.r8 ? 0.48 + 1.12 * (site.r8.drape ?? 0.5) : 1;
  if (!living || lod===2) for (const t of trees) {
    if (t.role === 'fallen') continue;
    // One stressed younger cohort thins while the older host retains its crown.
    if(t.generation && stand.cohort && (t.seed%100)/100<stand.cohort.decline*.75)continue;
    const rand = dice(t.seed);
    const detailed = old < 2 && t.role === 'ancient';
    crown(out, t, t, site, foliage, rand, detailed);
    fineBudget -= detailed ? 170 : 108;
    for (const b of t.branches) {
      if (
        b.joint === 'graft' ||
        b.role === 'root' ||
        (!streamed && foliage && (b.role === 'twig' || (t.role === 'sapling' && old >= 3)))
      )
        continue;
      const coarse = t.role === 'sapling' || (old >= 4 && b.role === 'twig') || fineBudget < 180;
      crown(out, t, b, site, foliage || (coarse ? 1 : 0), rand, detailed);
      if (!coarse) fineBudget -= detailed ? 170 : 108;
    }
  }
  for (const t of trees) if (t.role !== 'sapling') brackets(out, t, site, foliage, dice(t.seed + 484), budget);
  // Distribute remaining detail across hosts before adding secondary growth.
  const boughs = trees
    .filter((t) => t.role === 'ancient')
    .flatMap((t) => t.branches.filter((b) => b.role === 'bough' || b.role === 'fork'))
    .sort((a, b) => Math.abs(a.path[0][1]) - Math.abs(b.path[0][1]));
  for (let k = 0; k < boughs.length && out.cursor / 30 + 120 < budget; k++) {
    const b = boughs[k],
      rand = dice(site.seed + k * 137);
    if (!lod && !streamed) {
      const p = b.path[Math.floor(b.path.length * 0.53)];
      const base = [p[0], p[1] + 0.78 * p[3], p[2]];
      flower(out, base, rand() * tau, 1.2 + site.moisture * 2.4, 9, site.wind);
      if (site.moisture > 0.37) {
        const carpet = b.path.slice(1, -1).map(([x, y, z, r]) => [x, y + r * 0.83, z, r * 0.28]);
        if (carpet.length > 1) simpleWood(carpet, 5, out, 2);
      }
    }
    if (b.joint === 'graft' || (!hanging && rand() > 0.21 + site.moisture * 0.56)) continue;
    const count = hanging ? 5 : 1;
    for (let j = 0; j < count && out.cursor / 30 + 100 < budget; j++) {
      const p = b.path[Math.floor((0.42 + rand() * 0.54) * b.path.length)];
      const length = (hanging ? 27 : 11) * (0.63 + 0.82 * rand()) * drape;
      liana(out, p, length, tau * rand(), k * 9 + j, lod);
    }
  }
  return out.buffer.slice(0, out.cursor);
}
