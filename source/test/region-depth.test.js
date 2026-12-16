import test from 'node:test';
import assert from 'node:assert/strict';
import { makeConfig, siteAt, TOP } from '../src/regions/atlas.js';
import { tuning, bands, keys } from '../src/regions/depth.js';
import { journey, recipeFor, worldKey } from '../src/regions/journey.js';
import { visitor } from '../src/regions/trade.js';
import { chase } from '../src/regions/view.js';
import { lightTile, visibility, distantForest, solar } from '../src/regions/skyline.js';

const config = makeConfig(41731, { version: 2 });
function memory() {
  const map = new Map();
  return { setItem: (k, v) => map.set(k, v), getItem: (k) => map.get(k) };
}
test('depth controls interpolate continuously and do not mutate original recipes', () => {
  assert.equal(new Set(keys).size * bands.length, 282);
  const a = makeConfig(21, { version: 2, curves: { '3/weave/100': 1, '3/weave/0': 0 } });
  assert.equal(tuning(a, 3, 50).weave, 0.5);
  assert.equal(tuning(a, 3, 100).weave, 1);
  assert.equal(tuning(a, 4, 100).weave, 0.5);
  assert.equal(tuning(a, 3, 3000).weave, 0.5);
  assert.throws(() => makeConfig(21, { version: 2, curves: { '3/weave/200': 0 } }));
  assert.throws(() => makeConfig(21, { version: 2, curves: { '3/weave/250': 1.1 } }));
  assert.deepEqual(makeConfig(21, JSON.parse(JSON.stringify(a))), a);
  assert.ok(Object.isFrozen(a.curves));
});
test('old links resolve the original world and a new edition has independent storage', () => {
  const old = makeConfig(),
    store = memory(),
    query = new URLSearchParams('seed=41731');
  assert.equal(recipeFor(query, store).version, 2);
  assert.ok(journey(old, store).save());
  assert.deepEqual(recipeFor(query, store), old);
  query.set('generation', '2');
  assert.deepEqual(recipeFor(query, store), config);
  const saved = store.getItem(worldKey(old));
  assert.ok(journey(config, store).save());
  assert.equal(store.getItem(worldKey(old)), saved);
  assert.notEqual(worldKey(old), worldKey(config));
});
test('the sun can reach below 500 m through a gap and adjacent cover stays dark', () => {
  const s = siteAt(config, 0, -7, 0);
  assert.ok(TOP - s.y >= 500);
  assert.equal(s.r8.dark, 1);
  const field = lightTile(config, s);
  assert.ok(field.mask.some((v) => v === 0));
  assert.ok(field.mask.some((v) => v > 80));
  const a = visibility(field, s),
    b = visibility(field, { x: s.x - 0.68 * 8, y: s.y + 8, z: s.z + 0.38 * 8 });
  assert.equal(a, b);
  assert.ok(solar(s.x, s.y, s.z).every(Number.isFinite));
  assert.equal(visibility(lightTile(config, siteAt(config, 0, -16, 0)), siteAt(config, 0, -16, 0)), 0);
});
test('horizon retains world positions across an origin change', () => {
  for (const reduced of [false, true]) {
    const render = distantForest(config),
      p = { x: 768, y: 96, z: 0 },
      origin = [0, 0, 0];
    let before;
    for (let n = 0; n < 120; n++) before = render(p, origin, reduced);
    const after = render({ ...p, x: 769 }, [1024, 0, 0], reduced);
    assert.ok(before.size > 20 && after.size >= before.size - 2);
    for (const [id, v] of after) {
      if (before.has(id)) assert.ok(Math.abs(v.data[0] + 1024 - before.get(id).data[0]) < 0.001);
    }
  }
});
test('the upward camera clears a platform', () => {
  const { s } = journey(config);
  s.pitch = 1.2;
  assert.ok(chase(s, 1.7, false, false).position[1] > s.p.y + 0.1);
});
for (let layout = 0; layout < 3; layout++) {
  test('shelter, night, optional story and freight survive a lift round trip ' + layout, () => {
    const cfg = makeConfig(41731, { version: 2, layout }),
      store = memory();
    let game = journey(cfg, store);
    const act = (k) => game.command(k);
    const visit = () => visitor(game.s.book, game.s.site);
    const ride = (action) => {
      act(action);
      for (let t = 0; t < 500 && game.s.ride; t++) game.step({}, 1 / 60);
      assert.ok(game.docked());
    };
    act('tool');
    act('plan');
    if (visit().actions.some((a) => a.verb === 'brace' && !a.disabled)) act('brace');
    act('build');
    assert.ok(game.s.book.sites['0:0:0'].shelter);
    const balance = game.s.book.credits;
    act('rest');
    assert.equal(game.s.book.day, 2);
    assert.equal(game.s.book.credits, balance);
    act('accept');
    act('frame');
    act('load');
    assert.ok(game.s.book.cargo);
    game = journey(cfg, store);
    assert.ok(game.s.book.cargo && game.s.book.lead);
    ride('down');
    assert.equal(game.s.home.id, '0:-1:0');
    act('deliver');
    act('reply');
    assert.equal(game.s.book.delivered, 1);
    assert.ok(game.s.book.credits > balance);
    ride('up');
    act('finish');
    act('glider');
    game = journey(cfg, store);
    assert.equal(game.s.home.id, '0:0:0');
    assert.equal(game.s.book.rig, 'glider');
    assert.ok(game.s.book.sites['0:0:0'].answered);
    assert.ok(game.s.book.sites['0:0:0'].shelter);
    assert.equal(game.s.book.cargo, null);
  });
}

test('base URL opens living depths while legacy worlds remain selectable', () => {
  let previous = makeConfig(91, { version: 1 });
  const store = { getItem: () => JSON.stringify(previous) };
  assert.equal(recipeFor(new URLSearchParams(), store, { currentEdition: true }).version, 2);
  assert.deepEqual(recipeFor(new URLSearchParams('world=regions'), store), previous);
  previous = makeConfig(75, { version: 2, curves: { '3/wind/0': 0.8 } });
  assert.deepEqual(recipeFor(new URLSearchParams(), store, { currentEdition: true }), previous);
});
