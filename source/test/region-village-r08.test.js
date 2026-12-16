import test from 'node:test';
import assert from 'node:assert/strict';
import { makeConfig, siteAt } from '../src/regions/atlas.js';
import { growStand } from '../src/regions/growth.js';
import { visitor, newBook } from '../src/regions/trade.js';
import { settlement, villageLife, villageObstacles, foundation } from '../src/regions/village.js';

const config = makeConfig(41731, { version: 2 });
const home = siteAt(config, 0, 0, 0);
const adjust = (site, changes) => ({ ...site, r8: { ...site.r8, ...changes } });

function check(mesh, max) {
  assert.ok(mesh.length % 30 === 0 && mesh.length > 0 && mesh.length <= max * 30, String(mesh.length / 30));
  for (let i = 0; i < mesh.length; i += 10) {
    const x = mesh[i],
      y = mesh[i + 1],
      z = mesh[i + 2];
    assert.ok(Number.isFinite(x + y + z + mesh[i + 6] + mesh[i + 7] + mesh[i + 8] + mesh[i + 9]));
    assert.ok(Math.abs(Math.hypot(mesh[i + 3], mesh[i + 4], mesh[i + 5]) - 1) < 1e-4);
    if (y > 0.07 && y < 3.25) {
      assert.ok(Math.min(Math.abs(x), Math.abs(z)) > 3.3, 'launch');
      assert.ok(z < 10 || x < 5.4 || x > 8.6, 'cargo');
    }
  }
}

test('R08 foundations follow both sockets on live stems at depth and keep routes and lift clear', () => {
  const materials = new Set();
  for (let profile = 1; profile <= 16; profile++) {
    const original = siteAt(config, profile, -profile * 10, -1);
    const site = adjust(
      { ...original, profile },
      { trussWeight: 1, gardenScale: 1, roofPitch: 1, beaconPower: 1 },
    );
    const f = foundation(site);
    materials.add(f.material);
    const trunk = growStand(site, 16).trees.find((t) => t.id === f.anchor);
    for (const anchor of [f.upper, f.lower]) {
      const i = trunk.path.findIndex((point) => point[1] >= anchor[1]);
      const a = trunk.path[i - 1],
        b = trunk.path[i],
        t = (anchor[1] - a[1]) / (b[1] - a[1]);
      for (let j = 0; j < 4; j++) assert.ok(Math.abs(a[j] + t * (b[j] - a[j]) - anchor[j]) < 1e-6);
    }
    for (const lod of [0, 1, 2]) check(settlement(site, lod), [12000, 2100, 200][lod]);
    check(villageLife(site, { ...visitor(newBook(), site), shelter: true }), 6000);
    for (const { x, z, r } of villageObstacles(site, { shelter: true })) {
      assert.ok(Math.min(Math.abs(x), Math.abs(z)) - r > 3.3 && Math.hypot(x, z) + r < 14);
    }
  }
  assert.deepEqual(materials, new Set(['wood', 'metal', 'hybrid']));
});

test('R08 resource access changes geometry even at the same technology and wealth', () => {
  const variants = [0, 0.5, 1].map((v) =>
    adjust(home, { technology: 1, salvage: v, foundry: v, commerce: v }),
  );
  assert.deepEqual(
    variants.map((site) => foundation(site).material),
    ['wood', 'hybrid', 'metal'],
  );
  const [pins, retrofit, plating] = variants.map((site) => {
    const mesh = settlement(site);
    let faces = 0;
    for (let i = 8; i < mesh.length; i += 30) if (mesh[i] === 9) faces++;
    return faces;
  });
  assert.equal(pins, 0);
  assert.ok(retrofit > 0 && plating > retrofit);
  for (const lod of [0, 1, 2]) {
    const [wood, hybrid, metal] = variants.map((site) => settlement(site, lod).filter((_, i) => i % 10 < 3));
    assert.notDeepEqual(wood, hybrid);
    assert.notDeepEqual(hybrid, metal);
  }
  assert.notDeepEqual(
    settlement(adjust(home, { technology: 0 }), 2),
    settlement(adjust(home, { technology: 1 }), 2),
  );
});

test('all architecture controls affect their meshes, and only a driven hoist raises the freight cage', () => {
  const base = settlement(home);
  for (const key of ['roofPitch', 'mastHeight', 'trussWeight', 'gardenScale', 'beaconPower']) {
    assert.notDeepEqual(base, settlement(adjust(home, { [key]: 1 })), key);
  }
  assert.deepEqual(base, settlement(home));
  const height = (site, hoist, angle) => {
    const mesh = villageLife(site, { hoist, angle });
    let low = 0;
    for (let i = 0; i < mesh.length; i += 10)
      if (mesh[i] < -11 && mesh[i + 2] > 10) low = Math.min(low, mesh[i + 1]);
    return low;
  };
  assert.equal(height(home, false, 0), height(home, false, Math.PI));
  assert.ok(height(home, true, Math.PI) > height(home, true, 0));
  assert.ok(height(adjust(home, { hoistDrop: 1 }), false, 0) < height(home, false, 0));
});
