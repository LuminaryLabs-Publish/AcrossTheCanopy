import test from 'node:test';
import assert from 'node:assert/strict';
import { makeConfig, siteAt, neighbors, profiles } from '../src/regions/atlas.js';
import { journey, recipeFor, prefix, worldKey } from '../src/regions/journey.js';
import { createTerrain, span } from '../src/regions/routes.js';
import { act, newBook, advance, visitor } from '../src/regions/trade.js';
import { growStand } from '../src/regions/growth.js';
import { auditGrowth } from '../src/regions/growth-audit.js';
import { edit, preview } from '../src/regions/chart.js';
const storage = () => {
  const saved = new Map();
  return { getItem: (k) => saved.get(k), setItem: (k, v) => saved.set(k, v), saved };
};
const step = (game, n, input = {}) => {
  for (let i = 0; i < n; i++) game.step(input, 1 / 60);
};
const origin = makeConfig();
test('three arrangements, reversible changes, and bounded climate extremes reproduce real axes', () => {
  for (let layout = 0; layout < 3; layout++) {
    const a = makeConfig(38294, { layout });
    const b = edit(a, { name: 'gap', value: '.4' });
    const undo = edit(b, { name: 'gap', value: '0' });
    assert.notDeepEqual(growStand(siteAt(a, 0, 0, 0)), growStand(siteAt(b, 0, 0, 0)));
    assert.equal(preview(a), preview(undo));
    assert.notEqual(preview(a), preview(b));
    assert.throws(() => edit(a, { name: 'wind', value: 'NaN' }));
  }
  for (let k = 0; k < 16; k++)
    for (const sign of [-1, 1]) {
      const cfg = makeConfig(55 + k, {
        weights: profiles.map((_, n) => +(k === n)),
        gap: sign * 0.4,
        wind: sign * 0.4,
        density: sign * 0.4,
        age: sign * 0.4,
      });
      const site = siteAt(cfg, 0, 0, 0);
      assert.equal(site.profile, k + 1);
      for (const day of [1, 12, 120]) assert.deepEqual(auditGrowth(growStand(site, day)), []);
    }
});
test('sagging spans keep a continuous walking line going both ways, including signed layer edges', () => {
  for (let seed = 1; seed < 9; seed++) {
    const cfg = makeConfig(seed),
      land = createTerrain(cfg);
    const a = siteAt(cfg, -2, -1, 3);
    for (const b of neighbors(cfg, a).slice(0, 4)) {
      const line = span(a, b),
        reverse = span(b, a);
      let y = a.y;
      for (let n = 0; n <= 600; n++) {
        const [u, v, w] = line.point(n / 600);
        const x = u + a.x,
          z = w + a.z,
          height = land.floor(x, z, y + 0.42);
        assert.ok(Math.abs(y - height) < 0.1);
        if (n > 9 && n < 591) assert.ok(Math.abs(v + a.y - reverse.floor(x, z)) < 1e-5);
        y = height;
      }
      assert.equal(y, b.y);
    }
  }
});
test('deck to lift to neighboring economy, witness, shelter and return survive interruption', () => {
  const store = storage();
  store.setItem('atc:lift', 'original');
  store.setItem('signal', 'original2');
  let g = journey(origin, store);
  for (const c of ['tool', 'plan', 'build', 'accept', 'frame', 'load', 'mill', 'down']) g.command(c);
  assert.equal(g.s.ride.duration, 8);
  step(g, 500);
  assert.equal(g.s.home.id, '0:-1:0');
  assert.ok(g.docked());
  g.command('deliver');
  g.command('reply');
  g.save();
  const receipt = g.s.book.receipt;
  assert.ok(receipt);
  g = journey(origin, store);
  assert.deepEqual(g.s.book.receipt, receipt);
  g.command('up');
  step(g, 249);
  assert.equal(g.s.home.id, '0:0:0');
  g.command('finish');
  g.command('glider');
  g.command('rest');
  const result = journey(origin, store).s;
  const local = result.book.sites[result.home.id];
  assert.ok(local.shelter && local.answered && local.meal > 0);
  assert.equal(result.book.delivered, 1);
  assert.equal(store.getItem('atc:lift'), 'original');
  assert.equal(store.getItem('signal'), 'original2');
});
test('a late save cannot override selection or replace an unreadable world', () => {
  const store = storage();
  const one = journey(origin, store);
  const second = makeConfig(71237);
  store.setItem(prefix + 'last', JSON.stringify(second));
  one.save();
  assert.deepEqual(recipeFor(new URLSearchParams(), store), second);
  store.setItem(worldKey(second), 'damaged');
  const recovered = journey(second, store);
  assert.equal(recovered.save(), false);
  assert.equal(store.getItem(worldKey(second)), 'damaged');
  assert.ok(store.getItem(worldKey(origin)));
});
test('attended and unloaded work resolve to the same production on return. A still shaft stops', () => {
  const a = siteAt(origin, 0, 0, 0),
    b = siteAt(origin, 0, -1, 0);
  const loaded = newBook();
  act(loaded, a, 'mill');
  const remote = structuredClone(loaded);
  for (let i = 0; i < 960; i++) advance(loaded, 0.25, undefined, a);
  advance(remote, 240, undefined, b);
  const resident = visitor(loaded, a),
    evicted = visitor(remote, a);
  for (const key of ['made', 'food', 'stock', 'meal', 'beams', 'day', 'people'])
    assert.deepEqual(resident[key], evicted[key]);
  assert.ok(resident.made > 0);
  const still = newBook();
  act(still, a, 'mill');
  advance(still, 15, { x: 0, y: 4, z: 0 }, a);
  assert.equal(visitor(still, a).made, 0);
});
test('ordinary flight catches north lift, lands and recovers to the new deck', () => {
  const game = journey(origin);
  const dest = siteAt(origin, 0, 0, -1);
  const { s } = game;
  s.yaw = Math.atan2(s.p.x - dest.x, s.p.z - dest.z);
  game.step({ glide: true, forward: 1 }, 1 / 60);
  let peak = 0;
  for (let i = 0; i < 600 && !s.p.grounded; i++) {
    peak = Math.max(peak, s.p.y);
    step(game, 1, { forward: s.p.z > dest.z + 25 ? 1 : -1 });
  }
  assert.ok(peak > 101);
  assert.equal(s.home.id, dest.id);
  step(game, 1, { glide: true });
  step(game, 120, { dive: true });
  game.command('recall');
  assert.equal(s.p.y, dest.y);
  assert.ok(game.docked());
});
