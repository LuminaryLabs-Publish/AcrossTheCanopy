import test from 'node:test';
import assert from 'node:assert/strict';
import { makeConfig, siteAt } from '../src/regions/atlas.js';
import { growStand } from '../src/regions/growth.js';
import { colonies, fungi, mushroomFloor, pavilionFloor } from '../src/regions/fungi.js';
import { createTerrain } from '../src/regions/routes.js';
import { stepPilot } from '../src/regions/soar.js';

const cfg = makeConfig(41731, { version: 2 });
const deep = siteAt(cfg, 0, -120, 0);
const near = (a, b) => assert.ok(Math.abs(a - b) < 0.0001, a + ' vs ' + b);

test('R08 fungal controls alter deterministic morphology or light, preserving old recipes', () => {
  const old = siteAt(makeConfig(41731, { version: 1 }), 0, -120, 0);
  assert.equal(fungi(old, 0).length, 0);
  const recipe = (overrides) => ({ ...deep, r8: { ...deep.r8, fungi: 1, ...overrides } });
  assert.equal(fungi(recipe({ fungi: 0 }), 0).length, 0);
  const mesh = fungi(recipe({}), 0);
  assert.deepEqual(fungi(recipe({}), 0), mesh);
  for (const key of ['stature', 'breadth', 'terraces', 'tendrils', 'lumen', 'hue', 'colony'])
    assert.notDeepEqual(fungi(recipe({ [key]: 0 }), 0), fungi(recipe({ [key]: 1 }), 0), key);
});

test('R08 host contact, ordered supports and clear approaches survive layer changes', () => {
  const world = createTerrain(cfg);
  let n = 0,
    shelves = 0;
  for (let k = 0; k < 48; k++) {
    const site = siteAt(cfg, k, -16 - k, k % 5);
    const { caps, stand } = world.terrain(site, 0);
    assert.deepEqual(caps, colonies(site, growStand(site, 0)));
    const axes = new Map(stand.trees.map((tree) => [tree.id, tree.path]));
    for (const cap of caps) {
      n++;
      if (cap.shelf) shelves++;
      assert.ok(!axes.has(cap.id));
      const parent = axes.get(cap.parentId);
      assert.ok(parent);
      const [x, y, z] = cap.path[0];
      const i = parent.findIndex((p) => p[1] >= y);
      assert.ok(i > 0);
      const a = parent[i - 1],
        b = parent[i],
        t = (y - a[1]) / (b[1] - a[1]);
      near(x, a[0] + t * (b[0] - a[0]));
      near(z, a[2] + t * (b[2] - a[2]));
      axes.set(cap.id, cap.path);
      const p = { x: site.x + cap.x, y: site.y + cap.y, z: site.z + cap.z, vx: 0, vz: 0 };
      near(world.floor(p.x, p.z, p.y + 0.01), p.y);
      world.resolve(p, site, 0, []);
      near(p.x - site.x, cap.x);
      near(p.z - site.z, cap.z);
    }
  }
  assert.ok(n > 100 && shelves > 40);
});

test('R08 visible mushroom triangles agree with one-way floor including sloped edges', () => {
  const site = {
    ...deep,
    r8: { ...deep.r8, fungi: 1, stature: 1, breadth: 1, terraces: 1, colony: 1, tendrils: 1 },
  };
  const caps = colonies(site);
  let count = 0;
  for (const lod of [0, 1, 2]) {
    const data = fungi(site, lod);
    assert.ok(data.length > 0 && data.length / 30 <= [8600, 1600, 240][lod]);
    assert.ok(data.every(Number.isFinite));
    for (let i = 0; i < data.length; i += 10) {
      assert.ok(Math.abs(data[i]) > 11 && Math.abs(data[i + 2]) > 11);
      if (lod || i % 30 || data[i + 8] !== 13 || data[i + 4] <= 0) continue;
      const [x, y, z] = [0, 1, 2].map((h) => (data[i + h] + data[i + h + 10] + data[i + h + 20]) / 3);
      near(mushroomFloor(caps, x, z, y + 0.0001), y);
      assert.ok(mushroomFloor(caps, x, z, y - 0.01) < y - 0.01);
      count++;
    }
  }
  assert.ok(count > 500);
});

test('R08 a braking pilot lands on a cap, walks, and relaunches', () => {
  const world = createTerrain(cfg),
    { caps, houses } = world.terrain(deep, 0);
  const cap = caps[0];
  const p = {
    x: deep.x + cap.x,
    y: deep.y + cap.y + 1,
    z: deep.z + cap.z + 1,
    vz: -5,
    vy: -4,
    gliding: true,
    wings: 1,
  };
  const tick = (input) => {
    stepPilot(p, input, 1 / 60, { x: 0, y: 0, z: 0 }, world.floor);
    world.resolve(p, deep, 0, []);
  };
  for (let i = 0; i < 60 && !p.grounded; i++) tick({ brake: true });
  assert.ok(p.grounded && !p.gliding);
  near(p.y - deep.y, mushroomFloor(caps, p.x - deep.x, p.z - deep.z, Infinity));
  for (let i = 0; i < 15; i++) tick({ right: 1 });
  assert.ok(p.grounded);
  tick({ glide: true });
  assert.ok(p.gliding && !p.grounded && p.vy > 0);
  const h = houses[0];
  near(pavilionFloor(houses, h.x, h.z, Infinity), h.y + h.h + h.r);
  assert.equal(pavilionFloor(houses, h.x, h.z, h.y + 0.1), -Infinity);
});

test('R08 pavilion eaves and landing centers clear descending trunks before the layer above streams in', () => {
  const world = createTerrain(cfg);
  let houses = 0,
    landings = 0;
  for (let i = 0; i < 250; i++) {
    const site = siteAt(cfg, i, -15, 0);
    const record = world.terrain(site, 0);
    const above = siteAt(cfg, i, -14, 0);
    const probe = (x, y, z) => {
      const p = { x: site.x + x, y: site.y + y, z: site.z + z, vx: 0, vz: 0 };
      world.resolve(p, above, 0, []);
      near(p.x - site.x, x);
      near(p.z - site.z, z);
    };
    for (const cap of record.caps) {
      probe(cap.x, cap.y, cap.z);
      landings++;
    }
    for (const house of record.houses) {
      const { x, y, z, r, h, a } = house;
      probe(x, y, z);
      for (let n = 0; n < 8; n++) {
        const angle = a + (n * Math.PI) / 4;
        probe(x + 1.38 * r * Math.sin(angle), y + h - 0.13 - 1, z + 1.38 * r * Math.cos(angle));
      }
      houses++;
    }
    if (i === 10) {
      // This exact site formerly displaced the player by 1.116 m inside a house.
      const p = { x: 1144.1369426367, y: -986.3206933521, z: -27.3527830999, vx: 0, vz: 0 };
      world.resolve(p, above, 0, []);
      assert.ok(Math.hypot(p.x - 1144.1369426367, p.z + 27.3527830999) > 1);
      assert.deepEqual(colonies(site), record.caps);
    }
  }
  assert.ok(houses > 500 && landings > 1200);
});
