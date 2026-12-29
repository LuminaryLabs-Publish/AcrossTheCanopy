import {position} from '../living/placement.js';
import {bearingShare,fungalBinding} from '../living/bearing.js';
import recipe from '../../data/canopy.json' with {type:'json'};
import {succession,rootingSoil,planet} from '../living/planet.js';
import { biomeAt } from './atlas.js';
import { gyroid, gyroidGradient } from './gyroid.js';

// Regional growth axes. All coordinates are relative to the owning site, Y up.
// No renderer, wall clock or neighbour residency participates in development.
const clamp = (x, min = 0, max = 1) => Math.max(min, Math.min(max, x));
const mix = (x, y, t) => x + (y - x) * t;
const tau = Math.PI * 2;
function seedOf(seed, key) {
  let n = seed;
  for (let i = 0; i < key.length; i++) n = Math.imul(n ^ key.charCodeAt(i), 16777619);
  n = Math.imul(n ^ (n >>> 16), 0x7feb352d);
  n = Math.imul(n ^ (n >>> 15), 0x846ca68b);
  return (n ^ (n >>> 16)) >>> 0;
}
const random = (seed, key) => seedOf(seed, key) / 4294967296;

// Inherited internode turn, lateral reach, replacement-leader rhythm and terminal rise.
const habits = {
  spire: { turn: 2.4, reach: 0.78, fork: 4, rise: 0.65 },
  chalice: { turn: 2.02, reach: 1.18, fork: 3, rise: 0.41 },
  plait: { turn: 2.83, reach: 0.94, fork: 2, rise: 0.53 },
  curtain: { turn: 1.83, reach: 1.13, fork: 5, rise: -0.48 },
  pennant: { turn: 2.98, reach: 1.24, fork: 4, rise: 0.21 },
};
const speciesByProfile = [
  'spire',
  'chalice',
  'plait',
  'chalice',
  'curtain',
  'spire',
  'curtain',
  'pennant',
  'chalice',
  'curtain',
  'spire',
  'curtain',
  'plait',
  'chalice',
  'pennant',
  'pennant',
];
const pointOn = (a, b, t) => a.map((v, i) => mix(v, b[i], t));
function atHeight(path, y) {
  const i = path.findIndex((p) => p[1] >= y);
  if (i < 1) return path[i < 0 ? path.length - 1 : 0];
  return pointOn(path[i - 1], path[i], (y - path[i - 1][1]) / (path[i][1] - path[i - 1][1]));
}

// Protect the central landing and both axes. The same quadrant constraint extends
// down through lower decks because neighbouring vertical cells can overlap.
function reserve([x, y, z, r], [sx, , sz]) {
  const margin = 11.1 + r;
  return [
    Math.sign(sx) * clamp(x * Math.sign(sx), margin, 49 - r),
    y,
    Math.sign(sz) * clamp(z * Math.sign(sz), margin, 49 - r),
    r,
  ];
}

function fieldAt(site, [x, y, z], sample = gyroid) {
  return sample(site.x + x, site.y + y, site.z + z, site.r8.seed);
}

function shoot(tree, site, parent, origin, key, role, angle, length, rise, r) {
  const [x, y, z, base] = origin;
  const root = role === 'root';
  const count = role === 'twig' ? 3 : tree.generation ? 4 : 7;
  const seed = seedOf(tree.seed, key);
  const hook = random(seed, 'hook') - 0.5;
  const path = [[x, y, z, r]];
  // Old branches seek the connected wood field. Saplings turn toward its
  // lighter side. Weight the gradient continuously near a stationary point.
  let turn = 0;
  if (site.r8 && role !== 'twig') {
    const [dx, , dz] = fieldAt(site, origin, gyroidGradient);
    const lateral = dz * Math.cos(angle) - dx * Math.sin(angle);
    turn = (tree.generation ? -1 : 1) * (site.r8.weave ?? 0.5) * Math.tanh(53 * lateral);
  }
  for (let i = 1; i <= count; i++) {
    const t = i / count,
      d = base * 0.87 + t * length;
    const a = angle + hook * t * (tree.species === 'plait' ? 2 : 0.92);
    const bearing = a + turn * t * (0.86 - 0.27 * t);
    const dy = root
      ? -length * (t + t * t)
      : length * (0.16 * t + (rise - 0.16) * t * t + hook * 0.21 * Math.sin(Math.PI * t));
    const p = [
      x + d * Math.cos(bearing) + t * t * length * site.wind * 0.22,
      y + dy,
      z + d * Math.sin(bearing),
      r * (1 - 0.88 * t),
    ];
    const q = reserve(p, origin);
    // Redirect leaders touching a lane, preserving the first clear internode.
    const last = path.at(-1);
    if (Math.hypot(q[0] - last[0], q[1] - last[1], q[2] - last[2]) < 0.06) break;
    path.push(q);
  }
  if (path.length < 2 || Math.hypot(path[1][0] - x, path[1][2] - z) < base * 0.65) return;
  const axis = {
    id: tree.id + '/' + key,
    parentId: parent.id,
    role,
    path,
    joint: 'joined',
    order: (parent.order ?? 0) + 1,
    capacity: 12 * r * r,
    load: 0,
  };
  tree.branches.push(axis);
  return axis;
}

function crown(tree, site, leadersOnly=false) {
  const { path, seed, species, generation } = tree;
  const habit = habits[species];
  const phase = random(seed, 'phase') * tau;
  const n = generation
    ? 2 + Math.floor(random(seed, 'count') * 3)
    : Math.floor(7 + site.density * 4 + random(seed, 'count') * 4);
  const high = path.at(-1)[1],
    low = generation ? mix(path[0][1], high, 0.25) : -41;
  for (let i = 0; i < n; i++) {
    if(leadersOnly && i!==n-1 && i!==n-3)continue;
    const t = (i + 0.38) / n;
    const key = 'limb' + i;
    const a = phase + ((site.orientation ?? 0) * Math.PI) / 180 + habit.turn * i + random(seed, key) * 0.49;
    const origin = atHeight(path, mix(low, high, t));
    const fork = (i + (seed % habit.fork)) % habit.fork === 0;
    const crownSpread = (0.78 + 0.48 * random(seed, 'crown')) * (1 - 0.8 * (site.aperture ?? 0));
    const length =
      (generation ? (high - path[0][1]) * 0.39 : 21 * crownSpread) *
      habit.reach *
      (0.6 + random(seed, 'reach' + i) * 0.69) *
      (1 - 0.43 * t ** 3);
    const slope = (fork ? 1.09 : habit.rise) * (0.7 + site.light * 0.45) + random(seed, 'sun' + i) * 0.34;
    const branch = shoot(
      tree,
      site,
      tree,
      origin,
      key,
      fork ? 'fork' : 'bough',
      a,
      length,
      slope,
      origin[3] * (fork ? 0.397 : 0.32),
    );
    if (leadersOnly || generation || !branch || branch.path.length < 5 || random(seed, 'twig' + i) > 0.73) continue;
    const start = branch.path[3 + (i % 2)];
    shoot(
      tree,
      site,
      branch,
      start,
      'twig' + i,
      'twig',
      a + (i % 2 ? 1 : -1) * 1.12,
      length * 0.46,
      0.29 + site.light * 0.58,
      start[3] * 0.39,
    );
  }
}

// Two independently rooted stems wind around a common axis. Their centres
// diverge at the crown. Winding is measured at a shared altitude, not by age.
function entwined(site) {
  if (!site.r8) return false;
  if ([2, 3, 5, 7].includes(site.profile)) return true;
  const affinity = (site.r8.torsion ?? 0.5) * (site.density + (site.pattern?.coil ?? 0));
  return site.density >= 0.45 && random(site.seed, 'coil') < affinity;
}

function trunk(site, index, stride = 1) {
  const seed = seedOf(site.seed, 'giant' + index);
  const pair = index >= 2 && entwined(site);
  const side = pair && !site.well && random(site.seed, 'bank') < 0.5 ? -1 : 1;
  let x = index ? (index === 3 ? -1 : 1) * (24 + random(seed, 'x') * 12 + 13 * (site.aperture ?? 0)) : -21;
  let z = index ? (index === 1 ? -1 : 1) * (23 + random(seed, 'z') * 12 + 13 * (site.aperture ?? 0)) : -19;
  // Grow away from the NE well without clipping the trunk or its children.
  if (site.well && index === 1) { x = -x; z = -z; }
  if(!pair&&site.history)({x,z}=position(site,index,x,z));
  // Each root samples its surroundings independently of streaming and LOD.
  let species = speciesByProfile[index ? Math.floor(random(seed, 'species') * 8) : site.profile - 1];
  let habitat;
  if (site.config && index && stride === 1) {
    const local = biomeAt(site.config, site.x + (pair ? side * 30 : x), site.y, site.z + (pair ? 30 : z));
    const { moisture, wind, density, light } = local;
    habitat = { moisture, wind, density, light, sun: local.r8.sun, profile: local.profile };
    let pick = random(seed, 'species');
    const chosen = local.distribution.findIndex(weight => (pick -= weight) < 0);
    species = speciesByProfile[chosen] ?? species;
  }
  const form = site.pattern;
  const bend = random(seed, 'turn') * tau;
  // Water retention matters more at the buttress than at the crown.
  const h=site.history;
  const support=h?1+h.weight*(.18*(h.support-.5)+.14*(h.water-.5)-.06*h.void):1;
  const girth = (0.85 + site.age * 0.36) * (index ? 0.71 : 1) * support;
  const height = index ? 40 + random(pair ? site.seed : seed, 'height') * 25 : 59 + site.light * 7;
  const steps = pair ? 32 : 18;
  const rate = pair ? (0.044 + (0.044 + 0.091 * (form?.coil ?? 0)) * (site.r8.torsion ?? 0.5)) : 0;
  const handedness = site.profile !== 3 && random(site.seed, 'twist') < 0.5 ? -1 : 1;
  const phase0 = tau * random(site.seed, 'winding');
  const path = [];
  for (let i = 0; i <= steps; i += stride) {
    const t = i / steps,
      y = mix(-110, height, t);
    const r = girth * (1 + 8.7 * (1 - t) ** 0.6 + 1.4 * (1 - t) ** 5);
    let centre;
    if (pair) {
      const phase = phase0 + handedness * y * Math.min(0.136, rate);
      const offset = (index === 2 ? 1 : -1) * (r * 1.31 + 1.15 + 4 * t ** 6);
      centre = [side * 30 + offset * Math.cos(phase), y, 30 + offset * Math.sin(phase), r];
    } else {
      const wave = y * (species === 'plait' ? 0.115 : 0.061);
      const bow = (species === 'plait' ? 5 : 3) * (0.55 + 0.93 * random(seed, 'bow')) * (form?.bow ?? 1);
      const lean = (form?.lean ?? 1) * (habitat?.wind ?? site.wind) * (species === 'pennant' ? 16 : 6) * Math.max(0, y / height) ** 2;
      const sweep = species === 'pennant' ? -lean * (0.48 + random(seed, 'sweep') * 0.6) : 0;
      centre = [
        x + bow * (Math.sin(bend + wave) - Math.sin(bend)) + lean,
        y,
        z + bow * (Math.cos(bend + wave) - Math.cos(bend)) + sweep,
        r,
      ];
    }
    if (site.r8) {
      const [dx, , dz] = fieldAt(site, pair ? [side * 30, y, 30] : centre, gyroidGradient);
      const gain = (site.r8.weave ?? 0.5) * (pair ? 5.2 : 6.5);
      centre[0] += gain * Math.tanh(60 * dx);
      centre[2] += gain * Math.tanh(60 * dz);
    }
    path.push(reserve(centre, pair ? [side, y, 1] : [x, y, z]));
  }
  return { seed, species, path, girth, bend, pair, habitat };
}

function ancientCount(site) {
  if(site.empty)return 0;
  const density = site.r8
    ? clamp(site.density + (site.r8.gyroid ?? 0) * (site.r8.weave ?? 0.5) * 0.4)
    : site.density;
  return Math.max(
    entwined(site) ? 4 : 1,
    [3, 4, 5, 6, 11, 13].includes(site.profile) ? 2 : 1,
    1 + Math.floor(density * 3.15),
  );
}

// Downward trunks are present across cell boundaries even before their
// owning stand is resident. No need to grow the crowns or simulate history.
export function ancientPaths(site) {
  return Array.from({ length: ancientCount(site) }, (_, i) => trunk(site, i).path);
}

export function skylinePair(site,stride=2) {
  if(site.empty)return [];
  return entwined(site) ? [trunk(site, 2,stride).path, trunk(site, 3,stride).path] : [];
}

// Evaluate the same deterministic leader recipes without constructing
// saplings, occupants or transient growth at regional distances.
export function landmark(site){
  const tree={...trunk(site,0),id:site.id+'/giant0',generation:0,branches:[]};
  crown(tree,tree.habitat?{...site,...tree.habitat}:site,true);
  return tree;
}

export function skyline(site) {
  return trunk(site, 0);
}

// Deck and foundation sockets must agree with the generated trunk, including
// the first frame before any detailed wood is resident.
export function giantAnchor(site, y = 0) {
  return atHeight(trunk(site, 0).path, y);
}

function ancient(site, index, day) {
  const { seed, species, path, girth, bend, pair, habitat } = trunk(site, index);
  const tree = {
    id: site.id + '/giant' + index,
    role: 'ancient',
    generation: 0,
    parentId: null,
    species,
    seed,
    path,
    branches: [],
    anchor: { id: site.id + '/deep' + index, position: path[0].slice(0, 3) },
    age: 160 + Math.floor(800 * site.age + day / 365),
    capacity: 1000 * girth ** 2,
    load: 0,
    rot: 0,
    fungi: 0,
    hollow: false,
  };
  if (pair) {
    tree.joint = 'intertwined';
    tree.partnerId = site.id + '/giant' + (5 - index);
  }
  if (habitat) {
    tree.habitat = habitat;
    site = { ...site, ...habitat };
  }
  const roots = 3 + Math.floor(random(seed, 'roots') * 3);
  for (let i = 0; i < roots; i++) {
    const p = atHeight(path, -58 - 7 * i);
    shoot(
      tree,
      site,
      tree,
      p,
      'root' + i,
      'root',
      bend + (i * tau) / roots,
      16 + 8 * site.moisture,
      -1,
      p[3] * 0.36,
    );
  }
  crown(tree, site);
  // A climbing lateral on the deck tree makes the same growth habit
  // visible on approach, including when looking away from the twin stems.
  if (!index && entwined(site)) {
    const runner = [];
    for (let i = 0; i <= 24; i++) {
      const t = i / 24, y = -48 + 90 * t;
      const p = atHeight(path, y);
      const angle = bend + t * tau * (1.2 + (site.pattern?.coil ?? 0));
      const radius = 1.85 - 1.35 * t;
      const reach = Math.min(1, i / 2) * (p[3] + radius + 0.7);
      runner.push(reserve([p[0] + Math.cos(angle) * reach, y, p[2] + Math.sin(angle) * reach, radius], p));
    }
    tree.branches.push({ id: tree.id + '/runner', parentId: tree.id, role: 'runner', joint: 'joined',
      path: runner, order: 1, capacity: 36, load: 0 });
  }
  return tree;
}

// Sites sharing two giants can contain a living graft or suspended deadwood.
// The protected flight volume sits below these contacts, even at maximum sag.
function span(a, b, y, r, sag) {
  const left = atHeight(a.path, y),
    right = atHeight(b.path, y + 2);
  return Array.from({ length: 10 }, (_, i) => {
    const t = i / 9,
      p = pointOn(left, right, t);
    const arc = Math.sin(t * Math.PI);
    return [p[0], p[1] - arc * sag, p[2] - arc * 3, r * (1 - t * 0.21)];
  });
}

// A span's self weight acts at its midpoint. Descendants impose a point
// load at the actual rooting station. Only the reactions go to the anchors.
// Biological parentage stays independent of these two-way connections.
function suspend(stand, axis, a, b, mass) {
  axis.mass = mass;
  for (const support of [a, b]) {
    support.load += mass / 2;
    stand.supports.push({
      id: axis.id + '/bearing/' + support.id,
      fromId: axis.id,
      toId: support.id,
      kind: axis.joint,
      capacity: axis.capacity + mass / 2,
      load: mass / 2,
    });
  }
}

function history(site, stand) {
  const { trees, events, day } = stand;
  const [a, b] = trees;
  if (!b) return;
  const r8 = site.r8;
  const contact = r8 ? fieldAt(site, pointOn(atHeight(a.path, 28), atHeight(b.path, 30), 0.5)) : 0;
  const strength = r8 ? 0.65 + 0.7 * (r8.brace ?? 0.5) : 1;
  if (
    site.profile === 3 ||
    (r8 && random(site.seed, 'bridge') < (r8.graft ?? 0.5) * site.density * (1 + contact))
  ) {
    const graft = {
      id: a.id + '/graft',
      parentId: a.id,
      role: 'bough',
      joint: 'graft',
      path: span(a, b, 28 + contact * 3, 1.04, 4 - contact * 2),
      targetId: b.id,
      order: 1,
      capacity: 22 * strength,
      load: 0,
    };
    if (r8) {
      const start = graft.path[0],
        end = graft.path.at(-1);
      suspend(stand, graft, a, b, 0.11 * Math.hypot(start[0] - end[0], start[2] - end[2]));
    }
    a.branches.push(graft);
    events.push({ id: graft.id, day: -81, type: 'graft', cause: 'pressed cambium', targetId: b.id });
  }
  const prone = site.pattern && random(site.seed,'windthrow') < site.pattern.fall*(.75+site.disturbance);
  const old = site.profile === 4 || (site.pattern && site.profile === 6) ? 2
    : [5,6,11,13].includes(site.profile) || prone ? 1 : 0;
  // Keep a bounded historic cohort and one later storm, without stepping days on load.
  for (let i = 0; i <= old; i++) {
    const id = site.id + '/fall' + i,
      seed = seedOf(site.seed, id);
    const date =
      i < old
        ? -24 + 6 * i
        : 2 + Math.floor((1 - (site.disturbance ?? 0.25)) * 4 + random(seed, 'storm') * 4);
    const age = day - date;
    if (age < 0) continue;
    const colony = r8 ? (r8.fungi ?? site.moisture) : 0;
    const binding = fungalBinding(site.moisture,site.light,colony);
    const bed=site.history;
    const climate=bed?1+bed.weight*(.19*(bed.heat-.5)+.28*(bed.water-.5)-.1*bed.compact):1;
    const decay = (r8 ? 0.6 + 0.8 * (r8.decay ?? 0.5) : 1)*climate;
    const life = Math.round(((i < old ? 86 : 32) + (binding ? 30 + 20 * colony : 0)) / decay);
    const change = (offset, type, cause) => {
      if (age >= offset) events.push({ id, day: date + offset, type, cause });
    };
    change(0, 'fall', 'storm');
    change(0, 'catch', 'opposing trunks');
    change(4, 'rot', 'water in split bark');
    if (binding) change(8, 'bind', 'fungal shelf');
    change(life, 'collapse', 'catch decayed');
    if (age >= life) continue; // Remove dependent hosts before allocating any new loads.
    const rot = clamp((age - 4) / life),
      fungi = binding ? clamp((age - 7) / 9) : 0;
    const flat = site.pattern && (site.profile === 6 || random(seed,'level') < site.pattern.fall);
    const station = flat ? Math.min(24+i*10,b.path.at(-1)[1]-2) : 24+i*10;
    const path = span(a, b, station, 2.42 - 0.24 * i, flat ? .45 : i % 2 ? -2.5 : 3.3);
    if (flat) {
      // A lodged bole has lost its crown. Its broken end still bears on B.
      const end = atHeight(b.path, path[0][1]);
      for (let k=1;k<path.length;k++) {
        const t=k/(path.length-1);
        path[k][0] += t*(end[0]-path.at(-1)[0]);
        path[k][1] -= 2*t;
        path[k][2] += t*(end[2]-path.at(-1)[2]);
        path[k][3] *= 1.16-.42*t;
      }
    }
    const mass = path[0][3] * 8 * (1 - 0.25 * rot);
    if (a.capacity - a.load < mass || b.capacity - b.load < mass) {
      stand.rejected.push({ id, reason: 'catch overload' });
      continue;
    }
    if (!r8) {
      a.load += mass;
      b.load += mass;
    }
    const fallen = {
      id,
      parentId: a.id,
      targetId: b.id,
      seed,
      species: a.species,
      role: 'fallen',
      joint: 'caught',
      generation: 0,
      age: a.age,
      fallenDay: date,
      path,
      capacity: strength * (16 * (1 - rot) + (7 + 6 * colony) * fungi),
      load: 0,
      branches: [],
      rot,
      fungi,
      hollow: false,
    };
    if (flat) {
      fallen.windthrow = true;
      // Snapped limbs radiate from actual stations, away from the access lanes.
      for (const k of [1,3,6,8]) {
        const [x,y,z,r] = path[k];
        if (Math.min(Math.abs(x),Math.abs(z)) < 12) continue;
        const l = 2+random(seed,'snag'+k)*4;
        fallen.branches.push({id:id+'/snag'+k,parentId:id,role:'snag',joint:'joined',order:1,
          capacity:r*r,load:0,path:[[x,y,z,r*.44],[x,y+l*.6,z+1,r*.31],[x+1,y+l,z+1.6,r*.2]]});
      }
    }
    if (r8) suspend(stand, fallen, a, b, mass);
    trees.push(fallen);
  }
  const caught = trees.filter((tree) => tree.role === 'fallen' && day >= tree.fallenDay + 4);
  if (caught.length >= 2) {
    for (const tree of caught) tree.hollow = true;
    events.push({
      id: a.id,
      type: 'hollow',
      day: Math.max(...caught.map((t) => t.fallenDay + 4)),
      cause: 'overlapping catches',
      members: caught.map((t) => t.id),
    });
  }
}

function collect(site, stand, tree) {
  const dead = tree.role === 'fallen';
  const hosts = dead ? [tree] : tree.branches.filter((b) => b.role === 'fork' || b.role === 'bough');
  return hosts
    .map((host) => {
      const key = host.id + '/soil',
        seed = seedOf(tree.seed, key);
      const station = Math.floor((host.path.length - 1) * (dead ? 0.25 : 0.45));
      const pos = host.path[station];
      const fork = host.role === 'fork';
      const area = pos[3] ** 2 * (fork ? 3 : 1.7);
      const initialSoil = dead
        ? clamp(tree.rot * 3 + tree.fungi * 0.36)
        : clamp(
            (fork ? 0.44 : 0.08) + site.density * 0.31 + random(seed, 'litter') * 0.35 - 0.18 * site.wind,
          );
      const legacy=dead&&site.history?site.history.weight*site.history.nutrient*tree.rot*.37:0;
      const bed=initialSoil+(1-initialSoil)*legacy;
      const soil = stand.cohort ? rootingSoil(bed,stand.cohort,dead||fork?1:.82) : bed;
      const water = clamp(site.moisture * (0.7 + random(seed, 'drip') * 0.43 + soil * 0.34));
      const opening = stand.events.some((e) => e.type === 'collapse') ? 0.13 : 0;
      const light = clamp(
        opening + site.light * (0.62 + 0.53 * random(seed, 'sky')) + site.gap * 0.21 + (dead ? 0.18 : 0),
      );
      const strength = site.r8 ? 0.65 + 0.7 * (site.r8.brace ?? 0.5) : 1;
      const capacity = Math.min(host.capacity, strength * 8 * pos[3] ** 2 * (1 - tree.rot * 0.68));
      const pocket = {
        id: key,
        treeId: tree.id,
        branchId: host.id,
        position: pos.slice(0, 3),
        capacity,
        load: 0,
        water,
        light,
        soil,
        area,
      };
      stand.pockets.push(pocket);
      const stationRatio = station / (host.path.length - 1);
      const shelter = site.r8 ? fieldAt(site, pos) * (site.r8.weave ?? 0.5) : 0;
      return { pocket, host, seed, stationRatio, score: water + light + soil + Math.min(area, 1) + shelter };
    })
    .sort((a, b) => b.score - a.score || a.seed - b.seed);
}

function seedling(site, parent, pocket, seed, height, radius, age) {
  const start = pocket.position,
    generation = parent.generation + 1;
  const species = speciesByProfile[Math.floor(random(seed, 'variety') * 8)];
  const a = tau * random(seed, 'sun');
  const path = Array.from({ length: 6 }, (_, i) => {
    const t = i / 5,
      reach = height * t * (0.27 - t * 0.13);
    return reserve(
      [
        start[0] + reach * (Math.sin(a + t) + site.wind * 0.34),
        start[1] + height * t,
        start[2] + reach * Math.cos(a + t),
        radius * (1 - 0.89 * t),
      ],
      start,
    );
  });
  // A fallen axis may cross the lane above the traveller. Keep the taproot
  // exactly on that axis; the contacts are separate, never welded as branches.
  path[0] = [...start, radius];
  const child = {
    id: pocket.id + '/child',
    parentId: parent.id,
    pocketId: pocket.id,
    hostId: pocket.branchId,
    joint: 'rooted',
    generation,
    seed,
    role: 'sapling',
    age,
    species,
    path,
    branches: [],
    capacity: radius ** 2 * 10,
    load: 0,
    rot: 0,
    fungi: 0,
    hollow: false,
  };
  crown(child, site);
  return child;
}

function loadPath(stand, tree, host, pocket, stationRatio, ancestors) {
  const chain = new Map(ancestors);
  chain.set(pocket, 1);
  chain.set(host, 1);
  if (!host.targetId || !stand.supports) chain.set(tree, 1);
  if (stand.supports && host.targetId) {
    for (const bearing of stand.supports) {
      if (bearing.fromId !== host.id) continue;
      const reaction = bearingShare(stationRatio, bearing.toId === host.targetId);
      const anchor = stand.trees.find((t) => t.id === bearing.toId);
      chain.set(bearing, reaction);
      chain.set(anchor, reaction);
    }
  } else if (tree.role === 'fallen') {
    for (const t of stand.trees) if (t.id === tree.parentId || t.id === tree.targetId) chain.set(t, 1);
  }
  return chain;
}

function colonize(site, stand, tree, ancestors = []) {
  if (tree.generation >= recipe.generationLimit || (tree.generation > 0 && stand.day - tree.rootedDay < 8)) return;
  const dead = tree.role === 'fallen',
    juvenile = tree.generation > 0;
  const budget = juvenile || dead ? 1 : site.profile === 11 || site.density > 0.7 ? 2 : 1;
  const succession = site.r8?.succession ?? 0.5;
  let occupied = 0;
  for (const { pocket, host, seed, stationRatio } of collect(site, stand, tree)) {
    const reject = (reason) => stand.rejected.push({ id: pocket.id, reason });
    if (stand.cohort && (pocket.soil<planet.nursery.minimumSoil||stand.cohort.supply<planet.nursery.rootSupply)) {
      reject('nutrient supply');
      continue;
    }
    if (pocket.water < 0.18) {
      reject('dry');
      continue;
    }
    if (pocket.soil < 0.3 + (0.5 - succession) * 0.32) {
      reject('bare');
      continue;
    }
    if (pocket.light < 0.14) {
      reject('shade');
      continue;
    }
    if (pocket.area < (juvenile ? 0.009 : 0.21)) {
      reject('rooting area');
      continue;
    }
    if (dead && stand.day - tree.fallenDay < 11) {
      reject('fresh fall');
      continue;
    }
    const rooted = dead ? tree.fallenDay + 11 : juvenile ? tree.rootedDay + 8 : -15;
    // Accelerated establishment slows after the juvenile phase. A descendant
    // cannot age past its supporting cohort even in a long-running save.
    const days = stand.day - rooted;
    const age = Math.min(
      tree.age - 1,
      1 + Math.floor(Math.min(days, 36) / 4) + Math.floor(Math.max(days - 36, 0) / 365),
    );
    const scale = Math.min(1, 0.28 + age * (0.15 + (succession - 0.5) * 0.12));
    const height = (juvenile ? 4 : 15) * (0.75 + 0.44 * pocket.light + random(seed, 'size') * 0.36) * scale;
    const radius = height * (juvenile ? 0.04 : 0.057);
    const mass = radius ** 2 * height * 0.107;
    // A load travels through its host axis, the host tree and every older pocket.
    const chain = loadPath(stand, tree, host, pocket, stationRatio, ancestors);
    if ([...chain].some(([p, fraction]) => p.capacity - p.load < mass * fraction)) {
      reject('overload');
      continue;
    }
    if (occupied >= budget || stand.trees.length >= recipe.standLimit) {
      reject('competition');
      continue;
    }
    const [x, y, z] = pocket.position;
    if (
      stand.trees.some(
        (t) =>
          t.generation &&
          Math.hypot(t.path[0][0] - x, t.path[0][1] - y, t.path[0][2] - z) < (radius + t.path[0][3]) * 3,
      )
    ) {
      reject('occupied roots');
      continue;
    }
    const child = seedling(site, tree, pocket, seed, height, radius, age);
    child.rootedDay = rooted;
    for (const [p, fraction] of chain) p.load += mass * fraction;
    occupied++;
    child.mass = mass;
    stand.trees.push(child);
    stand.events.push({ id: child.id, day: rooted, type: 'root', cause: pocket.id });
    colonize(site, stand, child, chain);
  }
}

/** Pure, bounded simulation at a saved game day. Trees and axes appear parent-first.
 * Each pocket identifies the exact axis and centreline position supporting its child.
 * Capacities and loads share game mass units. Events are ordered in simulation days.
 */
export function growStand(site, day = 0) {
  if (
    !site ||
    typeof site.id !== 'string' ||
    !site.id ||
    !Number.isInteger(site.seed) ||
    site.seed < 0 ||
    site.seed > 0xffffffff ||
    !Number.isInteger(site.profile) ||
    site.profile < 1 ||
    site.profile > 16 ||
    ['age', 'wind', 'moisture', 'light', 'density', 'gap'].some(
      (k) => !Number.isFinite(site[k]) || site[k] !== clamp(site[k]),
    ) ||
    !Number.isFinite(day) ||
    !Number.isSafeInteger(Math.floor(day)) ||
    day < 0
  )
    throw new RangeError('Invalid stand site or game day');
  day = Math.floor(day);
  const count = ancientCount(site);
  const trees = Array.from({ length: count }, (_, i) => ancient(site, i, day));
  const stand = { day, trees, events: [], rejected: [], pockets: [] };
  if (site.r8) {
    stand.supports = [];
    for (const tree of trees) {
      stand.events.push({
        id: tree.id,
        day: -Math.floor((160 + 800 * site.age) * 365),
        type: 'establish',
        cause: tree.anchor.id,
      });
      if (tree.joint === 'intertwined' && tree.id < tree.partnerId)
        stand.events.push({ id: tree.id, day: -480, type: 'intertwine', targetId: tree.partnerId });
    }
  }
  if(site.empty)return stand;
  if(site.config?.living)stand.cohort=succession(site,day);
  history(site, stand);
  for (const tree of trees.slice().sort((a, b) => b.rot - a.rot)) colonize(site, stand, tree);
  if (site.r8) {
    for (const tree of trees) {
      if (tree.role !== 'sapling') continue;
      const parent = stand.trees.find((t) => t.id === tree.parentId);
      const pocket = stand.pockets.find((p) => p.id === tree.pocketId);
      stand.supports.push({
        id: tree.id + '/taproot',
        fromId: tree.id,
        toId: tree.hostId,
        kind: parent.role === 'fallen' ? 'regeneration' : 'rooted',
        load: pocket.load,
        capacity: pocket.capacity,
      });
    }
  }
  stand.events.sort((a, b) => a.day - b.day);
  return stand;
}
