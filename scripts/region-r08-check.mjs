// Node 22+. Run from the repository with an external evidence directory:
// node --expose-gc scripts/region-r08-check.mjs /path/to/qa [census|reverse|soak|integration]
// Default runs all three checks. No browser, synthetic clock, no drawing.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdirSync, writeFileSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { makeConfig, siteAt, profiles, HEIGHT } from '../source/src/regions/atlas.js';
import { bands, keys } from '../source/src/regions/depth.js';
import { timber } from '../source/src/regions/timber.js';
import { fungi, colonies, mushroomFloor } from '../source/src/regions/fungi.js';
import { lightTile, visibility, distantForest } from '../source/src/regions/skyline.js';
import { visitor } from '../source/src/regions/trade.js';
import { growStand, skyline } from '../source/src/regions/growth.js';
import { auditGrowth, structuralForm, routeForm } from '../source/src/regions/growth-audit.js';
import * as village from '../source/src/regions/village.js';
import { foundation } from '../source/src/regions/village-foundry.js';
import { journey, worldKey } from '../source/src/regions/journey.js';
import { createStream } from '../source/src/regions/stream.js';
import { chase } from '../source/src/regions/view.js';

const dir = process.argv[2],
  mode = process.argv[3] ?? 'all';
if (!dir || !['all', 'census', 'reverse', 'soak', 'integration'].includes(mode))
  throw Error('Supply external report directory and optional check name.');
mkdirSync(dir, { recursive: true });
const save = (name, data) => writeFileSync(join(dir, name + '.json'), JSON.stringify(data, null, 2) + '\n');
const hash = (x) => createHash('sha256').update(x).digest('hex');
const count = (bag, key) => (bag[key] = (bag[key] || 0) + 1);
const seeds = Array.from({ length: 64 }, (_, i) => 41731 + 73471 * i);
const layers = [0, -1, -2, -4, -7, -15, -42, -141];
const addresses = layers.flatMap((y) => Array.from({ length: 8 }, (_, n) => [(n % 4) - 2, y, (n >> 2) - 1]));
const size = profiles.length * seeds.length * addresses.length;

// Check both foundations against the actual stem polyline, independently
// interpolated. Exercise the largest village layout, including the shelter.
function attached(point, tree) {
  if (!point?.every(Number.isFinite) || !(point[3] > 0)) return false;
  for (let i = 1; i < tree.path.length; i++) {
    const a = tree.path[i - 1],
      b = tree.path[i];
    if (point[1] < a[1] || point[1] > b[1]) continue;
    const t = (point[1] - a[1]) / (b[1] - a[1]);
    return [0, 2, 3].every((d) => Math.abs(point[d] - a[d] - t * (b[d] - a[d])) < 1e-6);
  }
  return false;
}
function inspect(site, stand) {
  const errors = auditGrowth(stand);
  const axes = new Map();
  for (const tree of stand.trees) {
    axes.set(tree.id, tree);
    for (const b of tree.branches) axes.set(b.id, b);
  }
  const ids = new Set([...axes.keys(), ...stand.pockets.map((p) => p.id)]);
  const reactions = new Map();
  for (const edge of stand.supports) {
    if (
      !axes.has(edge.fromId) ||
      !axes.has(edge.toId) ||
      edge.fromId === edge.toId ||
      !(edge.load >= 0 && edge.load <= edge.capacity && Number.isFinite(edge.capacity))
    )
      errors.push('invalid support');
    reactions.set(edge.fromId, (reactions.get(edge.fromId) ?? 0) + edge.load);
    if (edge.id != null) {
      if (ids.has(edge.id)) errors.push('duplicate support');
      ids.add(edge.id);
    }
  }
  for (const axis of axes.values()) {
    if (axis.targetId && !(Math.abs(axis.mass + axis.load - reactions.get(axis.id)) < 1e-6))
      errors.push('unbalanced span');
  }
  const f = foundation(site),
    tree = axes.get(f.anchor);
  if (!tree?.anchor || !(f.upper[1] > f.lower[1]) || !attached(f.lower, tree) || !attached(f.upper, tree))
    errors.push('invalid anchor');
  const lots = village.villageObstacles(site, { shelter: true });
  if (lots.length < 4) errors.push('missing building');
  for (let i = 0; i < lots.length; i++) {
    const { x, z, h, r } = lots[i];
    if (!(h > 0 && r > 0 && Math.hypot(x, z) + r <= 14)) errors.push('outside deck');
    for (let j = 0; j < i; j++)
      if (Math.hypot(x - lots[j].x, z - lots[j].z) < r + lots[j].r) errors.push('overlapping buildings');
  }
  const { r8 } = site;
  if (
    !Object.isFrozen(r8) ||
    !(Math.abs(r8.gyroid) <= 1 && r8.depthM >= 0) ||
    ![r8.dark, r8.sun, r8.fungi].every((n) => n >= 0 && n <= 1)
  )
    errors.push('invalid fields');
  return { errors: [...new Set(errors)], f, axes: axes.size };
}

function census(reverse) {
  const start = performance.now();
  const forms = new Set(),
    routes = new Set(),
    credited = new Set();
  const result = {
    version: 2,
    day: 0,
    seeds,
    addresses,
    attempts: 0,
    valid: 0,
    invalid: 0,
    failures: {},
    examples: [],
    axes: 0,
    supports: 0,
    levels: {},
    materials: {},
    profiles: [],
  };
  const hashes = Buffer.alloc(size * 32);
  for (let k = 0; k < profiles.length; k++) {
    const index = reverse ? profiles.length - 1 - k : k;
    const row = { name: profiles[index][0], valid: 0, rooted: 0, structural: 0, attempts: 0 };
    const local = new Set();
    for (let a = 0; a < seeds.length; a++) {
      const b = reverse ? seeds.length - 1 - a : a;
      const seed = seeds[b];
      const cfg = makeConfig(seed, { version: 2, weights: profiles.map((_, i) => +(i === index)) });
      for (let n = 0; n < addresses.length; n++) {
        const j = reverse ? addresses.length - 1 - n : n;
        const slot = (index * seeds.length + b) * addresses.length + j;
        const site = siteAt(cfg, ...addresses[j]);
        assert.equal(site.profile, index + 1);
        assert.equal(site.r8.seed, seed);
        const stand = growStand(site, 0);
        const { errors, f, axes } = inspect(site, stand);
        row.attempts++;
        result.attempts++;
        result.axes += axes;
        result.supports += stand.supports.length;
        count(result.levels, f.level);
        count(result.materials, f.material);
        const route = routeForm(stand);
        const form = errors.length ? null : hash(structuralForm(stand));
        hashes.write(
          hash(JSON.stringify([site, form, route, stand.supports, f, errors])),
          slot * 32,
          32,
          'hex',
        );
        if (errors.length) {
          result.invalid++;
          for (const e of errors) count(result.failures, e);
          if (result.examples.length < 12) result.examples.push({ seed, index, site: site.id, errors });
          continue;
        }
        row.valid++;
        result.valid++;
        local.add(form);
        forms.add(form);
        // The prior regional benchmark also required a rooted cohort and
        // de-duplicated on a coarse travel vector. Report it separately.
        if (route.children) {
          row.rooted++;
          const travel = JSON.stringify(route);
          if (!routes.has(travel) && !credited.has(form)) {
            routes.add(travel);
            credited.add(form);
          }
        }
      }
    }
    row.structural = local.size;
    result.profiles[index] = row;
    console.log(row.name, row.valid, Math.round(performance.now() - start), 'ms');
  }
  result.structural = forms.size;
  result.rooted = result.profiles.reduce((n, r) => n + r.rooted, 0);
  result.legacyRouteCredit = credited.size;
  result.digest = hash(hashes);
  result.wallMs = Math.round(performance.now() - start);
  result.numericalPass =
    Object.keys(result.materials).length === 3 &&
    Object.keys(result.levels).length === 5 &&
    result.attempts === 65536 &&
    result.invalid === 0 &&
    result.structural >= 32768;
  if (reverse) {
    const baseline = JSON.parse(readFileSync(join(dir, 'census.json'), 'utf8'));
    result.sameDigest = baseline.digest === result.digest;
    result.numericalPass &&= result.sameDigest;
  }
  save(reverse ? 'reverse' : 'census', result);
  console.log(result.digest, result.structural, result.failures, result.examples.slice(0, 3));
  if (!result.numericalPass) process.exitCode = 1;
}

function soak() {
  const start = performance.now(),
    seed = 779943;
  const config = makeConfig(seed, { version: 2 });
  const slots = new Map();
  const storage = { getItem: (k) => slots.get(k) ?? null, setItem: (k, v) => slots.set(k, v) };
  const game = journey(config, storage),
    { s } = game,
    stream = createStream(config, siteAt);
  const legacy = worldKey(makeConfig(seed, { version: 1 }));
  assert.notEqual(worldKey(config), legacy);
  const seen = new Set(),
    memory = [];
  const stats = {
    seed,
    version: config.version,
    clock: 'fixed 60 Hz, no rendering',
    ticks: 0,
    peakResident: 0,
    heapMiB: memory,
  };
  function tick(input = {}) {
    game.step(input, 1 / 60);
    assert.ok([s.p.x, s.p.y, s.p.z, s.p.vx, s.p.vy, s.p.vz].every(Number.isFinite));
    const out = stream.update(s.p, chase(s, 16 / 9, false, false));
    assert.equal(s.site.id, out[0].site.id);
    assert.equal(new Set(out.map((o) => o.site.id)).size, out.length);
    assert.ok(out.length <= 42);
    stats.peakResident = Math.max(stats.peakResident, out.length);
    seen.add(s.site.id);
    if (++stats.ticks % 3600 === 0 && global.gc) {
      global.gc();
      memory.push(+(process.memoryUsage().heapUsed / 1048576).toFixed(1));
    }
  }
  function checkpoint() {
    assert.ok(game.docked());
    assert.ok(game.save());
    const recipe = makeConfig(seed, JSON.parse(JSON.stringify(config)));
    const restored = journey(recipe, storage);
    assert.ok(restored.docked());
    assert.deepEqual(restored.s.site, s.site);
    assert.deepEqual(restored.s.book, s.book);
    assert.equal(slots.size, 1);
    assert.ok(!slots.has(legacy));
    return {
      address: s.site.id,
      depthM: s.site.r8.depthM,
      bytes: Buffer.byteLength(slots.get(worldKey(config))),
    };
  }
  const origin = s.site;
  game.command('frame');
  game.command('load');
  assert.ok(s.book.cargo);
  stats.loaded = checkpoint();
  const levels = 141;
  for (const direction of ['down', 'up']) {
    for (let i = 1; i <= levels; i++) {
      game.command(direction);
      assert.ok(s.ride);
      const end = stats.ticks + 540;
      while (s.ride && stats.ticks < end) tick();
      assert.ok(game.docked());
      assert.equal(s.site.j, direction === 'down' ? -i : i - levels);
      assert.equal(s.home.id, s.site.id);
    }
    if (direction === 'down') {
      assert.ok(origin.y - s.p.y > 10000);
      stats.dropM = origin.y - s.p.y;
      game.command('deliver');
      game.command('glider');
      assert.equal(s.book.delivered, 1);
      assert.equal(s.book.receipt.to, s.site.id);
      assert.equal(s.book.rig, 'glider');
      stats.bottom = checkpoint();
    }
  }
  assert.deepEqual(origin, s.site);
  assert.equal(s.book.receipt.from, origin.id);
  stats.returned = checkpoint();
  stats.liftSeconds = s.elapsed;
  const flightStart = s.elapsed;
  seen.clear();
  let flown = 0,
    airborne = 0;
  for (let i = 0; i < 108000; i++) {
    const { x, y, z } = s.p;
    tick({
      glide: s.p.grounded || (!s.p.gliding && i % 60 === 0),
      forward: 1,
      dive: i % 300 < 72,
      climb: i % 300 >= 72 && i % 300 < 118,
      right: i % 900 < 65 ? 0.47 : 0,
    });
    flown += Math.hypot(s.p.x - x, s.p.y - y, s.p.z - z);
    if (s.p.gliding) airborne++;
  }
  assert.ok(airborne > 54000 && seen.size > 1);
  stats.flight = {
    ticks: 108000,
    seconds: s.elapsed - flightStart,
    glidingTicks: airborne,
    pathM: flown,
    sites: seen.size,
  };
  game.command('recall');
  stats.recalled = checkpoint();
  stats.wallMs = Math.round(performance.now() - start);
  save('soak', stats);
  console.log(stats);
}
if (mode === 'all' || mode === 'census') census(false);
if (mode === 'all' || mode === 'reverse') census(true);
if (mode === 'all' || mode === 'soak') soak();

// Endpoint perturbation at the nearest playable deck to each depth knot.
// Measures parameter transmission to production sites, not perceived differences.
function curveSweep(seed) {
  const controls = new Set(keys);
  assert.equal(controls.size, keys.length);
  const result = {
    properties: keys.length,
    depths: bands,
    settingsPerProfile: keys.length * bands.length,
    checked: 0,
    minimumResponse: Infinity,
  };
  for (let n = 0; n < profiles.length; n++) {
    const weights = profiles.map((_, i) => +(i === n));
    for (const key of keys)
      for (const band of bands) {
        const address = [n + 1, key, band].join('/');
        const [a, b] = [0, 1].map((level) => {
          const recipe = makeConfig(seed, { version: 2, weights, curves: { [address]: level } });
          const restored = makeConfig(seed, JSON.parse(JSON.stringify(recipe)));
          assert.deepEqual(recipe, restored);
          return siteAt(restored, 0, -Math.round(band / HEIGHT), 0);
        });
        assert.equal(a.profile, n + 1);
        assert.equal(a.id, b.id);
        assert.deepEqual([a.x, a.y, a.z], [b.x, b.y, b.z]);
        const delta = b.r8[key] - a.r8[key];
        assert.ok(delta > 0 && delta <= 1, address);
        result.minimumResponse = Math.min(result.minimumResponse, delta);
        result.checked++;
      }
  }
  return result;
}

function integration() {
  const cfg = makeConfig(41731, { version: 2 });
  const slots = new Map(),
    storage = { getItem: (k) => slots.get(k), setItem: (k, v) => slots.set(k, v) };
  const { s, command, step, docked, save: store } = journey(cfg, storage);
  for (const cmd of ['tool', 'recover', 'forge', 'frame', 'metal', 'down']) command(cmd);
  assert.equal(s.book.cargo.goods, 'metal');
  assert.ok(s.ride);
  for (let i = 0; s.ride && i < 540; i++) step({}, 1 / 60);
  assert.ok(docked());
  const rating = () => visitor(s.book, s.site).rating;
  const before = rating();
  command('deliver');
  assert.equal(s.book.receipt.goods, 'metal');
  assert.equal(s.book.receipt.to, s.site.id);
  command('reinforce');
  assert.equal(rating(), before + 2);
  assert.ok(store());
  const reload = journey(cfg, storage);
  assert.deepEqual(reload.s.book, s.book);
  reload.command('deliver');
  reload.command('reinforce');
  assert.deepEqual(reload.s.book, s.book);
  const result = {
    seed: cfg.seed,
    receipt: s.book.receipt,
    before,
    after: rating(),
    meshes: 0,
    caps: 0,
    peakTriangles: {},
    light: [],
  };
  result.curves = curveSweep(cfg.seed);
  result.horizon = [];
  for (const reduced of [false, true]) {
    const horizon = distantForest(cfg);
    for (const j of [0, -141, 0]) {
      const p = siteAt(cfg, 0, j, 0),
        origin = [p.x, p.y, p.z];
      let visible;
      // The incremental builder pulls at least one block per slice. Allow
      // the entire 7 by 7 by 7 search volume to settle between rebases.
      for (let frame = 0; frame < 350; frame++) visible = horizon(p, origin, reduced);
      assert.ok(visible.size > 0 && visible.size <= 343);
      let triangles = 0;
      for (const [id, { data, indices }] of visible) {
        assert.ok(id.startsWith(reduced ? 'l/' : 'h/') && data.length > 0 && data.length % 10 === 0);
        assert.ok(indices instanceof Uint32Array && indices.length > 0 && indices.length % 3 === 0);
        assert.ok(indices.every(i => i < data.length / 10));
        for (let i = 0; i < data.length; i += 10) {
          assert.ok(Math.hypot(data[i], data[i + 1], data[i + 2]) < 2000);
        }
        triangles += indices.length / 3;
      }
      result.horizon.push({ reduced, j, visibleBlocks: visible.size, triangles });
    }
    assert.deepEqual(result.horizon.at(-1), result.horizon.at(-3));
  }
  for (const j of layers) {
    const site = siteAt(cfg, 0, j, 0);
    const tile = lightTile(cfg, site),
      direct = visibility(tile, site);
    assert.ok(direct >= 0 && direct <= 1);
    result.light.push({ depth: site.r8.depthM, dark: site.r8.dark, direct, casters: tile.count });
  }
  assert.equal(result.light[0].dark, 0);
  assert.equal(result.light.at(-1).dark, 1);
  for (let index = 0; index < profiles.length; index++) {
    const recipe = makeConfig(cfg.seed, { version: 2, weights: profiles.map((_, n) => +(n === index)) });
    for (const j of [0, -7, -42, -141]) {
      const site = siteAt(recipe, 0, j, 0),
        stand = growStand(site, s.book.day);
      assert.deepEqual(inspect(site, stand).errors, []);
      assert.deepEqual(skyline(site).path, stand.trees[0].path);
      const caps = colonies(site, stand);
      result.caps += caps.length;
      const owners = new Set(stand.trees.map((t) => t.id));
      for (const c of caps) {
        assert.ok(owners.has(c.parentId) && !owners.has(c.id));
        owners.add(c.id);
        assert.equal(mushroomFloor([c], c.x, c.z, c.y), c.y);
      }
      for (let lod = 0; lod < 3; lod++) {
        const meshes = { timber: timber(site, stand, lod), village: village.settlement(site, lod) };
        if (caps.length) meshes.fungi = fungi(site, lod, stand);
        for (const [key, mesh] of Object.entries(meshes)) {
          assert.ok(
            mesh.length > 0 && mesh.length % 30 === 0 && mesh.every(Number.isFinite),
            site.id + ' ' + key,
          );
          const peaks = (result.peakTriangles[key] ??= [0, 0, 0]);
          peaks[lod] = Math.max(peaks[lod], mesh.length / 30);
          result.meshes++;
        }
      }
    }
  }
  assert.ok(result.caps > 0);
  save('integration', result);
  console.log(result);
}
if (mode === 'all' || mode === 'integration') integration();
