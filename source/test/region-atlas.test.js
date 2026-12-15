import test from 'node:test';
import assert from 'node:assert/strict';
import {
  makeConfig,
  siteAt,
  neighbors,
  nearestSite,
  STEP,
  TOP,
  HEIGHT,
  controls,
  defaults,
  profiles,
  layouts,
} from '../src/regions/atlas.js';

test('normalize valid editor recipes, reject invalid ranges, and preserve the last recipe', () => {
  const cfg = makeConfig('4294967295');
  assert.equal(cfg.seed, 0xffffffff);
  assert.equal(makeConfig(0).seed, 0);
  const saved = JSON.stringify(cfg);
  const copy = JSON.parse(saved);
  assert.deepEqual(makeConfig(copy.seed, copy), cfg);
  assert.ok(Object.isFrozen(cfg) && Object.isFrozen(cfg.weights));
  for (const [name, [, min, max]] of Object.entries(controls)) {
    assert.equal(cfg[name], defaults[name]);
    for (const v of [min, max]) assert.equal(makeConfig(1, { [name]: v })[name], v);
    for (const v of [min - 0.01, max + 0.01, NaN])
      assert.throws(() => makeConfig(1, { [name]: v }), RangeError);
  }
  for (const seed of [-1, 0.5, 'hello', 2 ** 32]) assert.throws(() => makeConfig(seed), RangeError);
  for (const edit of [
    { version: 2 },
    { layout: 3 },
    { weights: [] },
    { weights: profiles.map(() => 0) },
    { weights: profiles.map(() => 4.1) },
  ])
    assert.throws(() => makeConfig(1, edit), RangeError);
  assert.equal(JSON.stringify(cfg), saved);
});

test('three mixed openings are reproducible in reverse order and share fixed landing anchors', () => {
  const pins = [
    [0, 0, 0],
    [0, 0, -1],
    [1, 0, 0],
    [0, -1, 0],
    [0, -1, -1],
    [1, -1, 0],
  ];
  const anchor = ({ id, seed, x, y, z }) => [id, seed, x, y, z];
  const openings = layouts.map(([, ...expected], layout) => {
    const cfg = makeConfig(41731, { layout });
    const sites = pins.map((args) => siteAt(cfg, ...args));
    const replay = makeConfig(cfg.seed, cfg);
    assert.deepEqual(
      pins
        .slice()
        .reverse()
        .map((args) => siteAt(replay, ...args))
        .reverse(),
      sites,
    );
    assert.deepEqual(
      sites.map((s) => s.profile),
      expected,
    );
    for (const site of sites) {
      assert.ok(Math.abs(site.distribution.reduce((a, b) => a + b, 0) - 1) < 1e-12);
      assert.ok(site.distribution.filter((w) => w > 0).length >= 3);
      for (const key of ['wind', 'moisture', 'light', 'age', 'density', 'gap'])
        assert.ok(site[key] >= 0 && site[key] <= 1);
    }
    return sites.map(anchor);
  });
  assert.equal(openings.length, 3);
  assert.deepEqual(openings[0], openings[1]);
  assert.deepEqual(openings[0], openings[2]);
});

test('profile weights isolate one biome, gap edits and undo preserve coordinates', () => {
  const weights = profiles.map((_, n) => +(n === 15));
  const cfg = makeConfig(10, { weights });
  weights[0] = 1;
  const original = siteAt(cfg, -8, -4, 3);
  assert.equal(original.profile, 16);
  assert.equal(original.distribution[15], 1);
  const changed = siteAt(makeConfig(cfg.seed, { ...cfg, gap: 0.2 }), -8, -4, 3);
  assert.ok(changed.gap > original.gap);
  for (const name of ['x', 'y', 'z', 'seed', 'id']) assert.equal(changed[name], original[name]);
  assert.deepEqual(siteAt(makeConfig(cfg.seed, cfg), -8, -4, 3), original);
});

test('signed distant coordinates have reversible neighbours, a crown ceiling and unique IDs', () => {
  const cfg = makeConfig();
  assert.equal(neighbors(cfg, siteAt(cfg, 0, 0, 0)).length, 5);
  assert.equal(nearestSite(cfg, 0, TOP + 500, 0).id, '0:0:0');
  for (const i of [1, -1, 2 ** 32 + 1, -(2 ** 32) - 1]) {
    const site = siteAt(cfg, i, -8, -i);
    assert.equal(site.id, [i, -8, -i].join(':'));
    assert.ok(Math.abs(site.x - STEP * i) <= 7 && Math.abs(site.y - TOP + HEIGHT * 8) <= 6);
    assert.equal(nearestSite(cfg, site.x, site.y, site.z), site);
    const near = neighbors(cfg, site);
    assert.equal(new Set(near.map((n) => n.id)).size, 6);
    for (const n of near) assert.ok(neighbors(cfg, n).some((v) => v.id === site.id));
  }
  assert.throws(() => siteAt(cfg, 0, 1, 0), RangeError);
  assert.throws(() => siteAt(cfg, 1.1, 0, 0), RangeError);
});
