import { test } from 'node:test';
import assert from 'node:assert/strict';
import { biomeAt, makeConfig, profiles, siteAt, nearestSite, TOP, STEP, HEIGHT } from '../src/regions/atlas.js';
import { growStand, skylinePair, ancientPaths } from '../src/regions/growth.js';
import { auditGrowth } from '../src/regions/growth-audit.js';
import { chase } from '../src/regions/chase.js';
import { journey } from '../src/regions/journey.js';
import { airAt } from '../src/regions/soar-air.js';
import { timber } from '../src/regions/timber.js';

const cfg = makeConfig(41731, { version: 2 });

test('Braidwood and humid forests keep two winding stems from collision through the horizon', () => {
  for (const profile of [2, 3, 5, 7]) {
    const weights = profiles.map((_, i) => Number(i + 1 === profile));
    const site = siteAt(makeConfig(41731, { version: 2, weights }), 1, -15, -2);
    const stand = growStand(site, 1);
    const [a, b] = stand.trees.filter(t => t.partnerId);
    assert.deepEqual(auditGrowth(stand), []);
    assert.deepEqual(ancientPaths(site).slice(2), [a.path, b.path]);
    assert.deepEqual(skylinePair(site), [a, b].map(t => t.path.filter((_, i) => i % 2 === 0)));
    assert.ok(stand.trees[0].branches.some(axis => axis.role === 'runner'));
    let previous, rotation = 0;
    for (let i = 0; i < a.path.length; i++) {
      const [x, y, z, r] = a.path[i], [u, v, w, s] = b.path[i];
      assert.equal(y, v);
      const phase = Math.atan2(z - w, x - u);
      if (i) rotation += Math.atan2(Math.sin(phase - previous), Math.cos(phase - previous));
      if (y > -70) assert.ok(Math.hypot(x - u, z - w) > r + s);
      previous = phase;
    }
    assert.ok(Math.abs(rotation) > 4 * Math.PI);
    for (const lod of [1, 2]) assert.ok(timber(site, stand, lod).length / 30 <= (lod === 1 ? 3000 : 200));
  }
});

test('Ecology and air cross ownership boundaries smoothly on every axis', () => {
  for (const [axis, edge] of [[0, STEP / 2], [1, TOP - HEIGHT / 2], [2, -STEP / 2]]) {
    const side = delta => {
      const p = [17, TOP - 9, -9];
      p[axis] = edge + delta;
      const site = nearestSite(cfg, ...p);
      const habitat = biomeAt(cfg, ...p);
      const air = airAt(site, ...p, 2);
      return [site.id, [...habitat.distribution, habitat.moisture, habitat.light, habitat.wind,
        ...Object.values(habitat.r8), air.x, air.y, air.z]];
    };
    const [left, a] = side(-1e-5), [right, b] = side(1e-5);
    assert.notEqual(left, right);
    assert.ok(a.every((v, i) => Math.abs(v - b[i]) < 1e-4));
  }
});

test('The Braidwood to Skywells transition bends across the route and retains named decks', () => {
  const crossings = new Set();
  for (let x = -32; x <= 32; x += 8) {
    for (let z = 0; z >= -STEP; z--) {
      const h = biomeAt(cfg, x, TOP, z);
      assert.ok(Math.abs(h.distribution.reduce((a, b) => a + b, 0) - 1) < 1e-9);
      if (h.profile === 1) {
        crossings.add(z);
        break;
      }
    }
  }
  assert.ok(crossings.size >= 3);
  for (const k of [0, -1]) {
    const site = siteAt(cfg, 0, 0, k);
    assert.equal(biomeAt(cfg, site.x, site.y, site.z).name, site.name);
  }
  const old = makeConfig(41731);
  assert.equal(biomeAt(old, 0, TOP, 0), siteAt(old, 0, 0, 0));
  const trees = growStand(siteAt(cfg, 0, 0, 0)).trees;
  assert.notEqual(trees[1].habitat.moisture, trees[2].habitat.moisture);
});

test('Camera cutaway needs a real obstruction near the shoulder and clears immediately', () => {
  const { s } = journey(cfg);
  const frame = (first = false) => chase(s, 1.6, first, false);
  assert.equal(frame().cutaway, false);
  const trees = s.terrain.terrain(s.site, s.book.day).stand.trees;
  const x = s.p.x - s.site.x, z = s.p.z - s.site.z;
  trees.push({ path: [[x, -2, z, 1], [x, 5, z, 1]], branches: [] });
  assert.equal(frame().cutaway, true);
  assert.equal(frame(true).cutaway, false);
  trees.pop();
  assert.equal(frame().cutaway, false);
});
