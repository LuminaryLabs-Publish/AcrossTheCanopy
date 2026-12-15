import test from 'node:test';
import assert from 'node:assert/strict';
import { siteAt, makeConfig } from '../src/regions/atlas.js';
import { newBook, visitor } from '../src/regions/trade.js';
import { settlement, villageLife, villageObstacles } from '../src/regions/village.js';

const home = siteAt(makeConfig(), 0, 0, 0);
const wind = { x: 4, y: 0.5, z: 2 };
function inspect(mesh, max) {
  assert.ok(mesh instanceof Float32Array && mesh.length > 0 && mesh.length % 30 === 0);
  assert.ok(mesh.length / 30 <= max);
  assert.ok(mesh.every(Number.isFinite));
  for (let i = 0; i < mesh.length; i += 10) {
    const x = mesh[i],
      y = mesh[i + 1],
      z = mesh[i + 2];
    if (y > 0.07 && y < 3.2) assert.ok(Math.min(Math.abs(x), Math.abs(z)) > 3.3, 'Launch corridor blocked');
    const n = Math.hypot(mesh[i + 3], mesh[i + 4], mesh[i + 5]);
    assert.ok(Math.abs(n - 1) < 1e-4, 'Invalid normal');
  }
}

test('regional meshes preserve supports and both launch corridors within detail budgets', () => {
  for (let profile = 1; profile <= 16; profile++) {
    const site = { ...home, profile };
    for (const lod of [0, 1, 2]) {
      const m = settlement(site, lod);
      inspect(m, [12000, 2100, 200][lod]);
      let saddle = false;
      for (let i = 0; i < m.length; i += 10)
        if (Math.hypot(m[i] + 21, m[i + 1] + 11.5, m[i + 2] + 19) < 2) saddle = true;
      assert.ok(saddle);
    }
    const v = visitor({ ...newBook(), clock: 5 }, site);
    inspect(villageLife(site, { ...v, shelter: true }, wind, 5), 6000);
    for (const { x, z, r } of villageObstacles(site, { shelter: true })) {
      assert.ok(Math.min(Math.abs(x), Math.abs(z)) - r > 3.3);
      assert.ok(Math.hypot(x, z) + r < 14);
    }
  }
});

test('the southern cargo landing stays clear of railing and supports', () => {
  const mesh = settlement(home);
  for (let i = 0; i < mesh.length; i += 10) {
    const x = mesh[i],
      y = mesh[i + 1],
      z = mesh[i + 2];
    assert.ok(y < 0.07 || y > 3.25 || z < 10 || x < 5.4 || x > 8.6);
  }
});

test('preserve local topology at distant world positions and vary the actual regional silhouette', () => {
  assert.deepEqual(settlement(home), settlement({ ...home, x: 1e6, y: -900, z: -1e7 }));
  const silhouette = (profile) => settlement({ ...home, profile }, 2).filter((_, i) => i % 10 < 3);
  assert.notDeepEqual(silhouette(1), silhouette(3));
  assert.notDeepEqual(silhouette(3), silhouette(5));
  assert.notDeepEqual(silhouette(1), silhouette(5));
});

test('the selected belt, lift angle, real air vector and shift determine separate visible changes', () => {
  const parked = { belt: 'mill', angle: 0, brake: true };
  const draw = (v, air, t) => villageLife(home, v, air, t);
  const idle = draw(parked);
  assert.deepEqual(idle, draw(parked, undefined, 48));
  assert.notDeepEqual(idle, draw({ ...parked, belt: 'hoist' }));
  const live = { belt: 'hoist', hoist: true, angle: Math.PI };
  assert.notDeepEqual(draw(live), draw({ ...live, angle: 0 }));
  assert.notDeepEqual(draw(live, wind), draw(live, { ...wind, x: -4 }));
  const shift = visitor({ ...newBook(), clock: 5 }, home);
  assert.notDeepEqual(draw(shift), draw(shift, undefined, 2));
  assert.deepEqual(draw(shift, wind, 2), draw(shift, wind, 2));
});

test('marking a frame reserves the berth until cancellation or replacement', () => {
  const reserved = { planned: true },
    built = { shelter: true };
  assert.equal(villageObstacles(home).length, 3);
  assert.equal(villageObstacles(home, reserved).length, 4);
  assert.deepEqual(villageObstacles(home, built), villageObstacles(home, reserved));
  assert.ok(villageLife(home, reserved).length > villageLife(home).length);
  assert.ok(villageLife(home, built).length > villageLife(home, reserved).length);
  assert.throws(() => settlement(home, 3), RangeError);
  assert.throws(() => settlement({}), TypeError);
  assert.throws(() => villageLife(home, {}, { ...wind, x: NaN }), TypeError);
});
