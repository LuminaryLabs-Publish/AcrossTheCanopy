import test from 'node:test';
import assert from 'node:assert/strict';
import { makeConfig, nearestSite, siteAt } from '../src/regions/atlas.js';
import { journey, worldKey } from '../src/regions/journey.js';
import {
  boughs,
  deflect,
  flightLevel,
  forestField,
  ledge,
  limbFloor,
  noise3,
  vaultY,
} from '../src/regions/caverns.js';
import { archMesh } from '../src/regions/cavern-mesh.js';
import { growStand, ancientPaths } from '../src/regions/growth.js';
import { inhabited, discovery } from '../src/regions/civilization.js';
import { colonies } from '../src/regions/fungi.js';

const config = makeConfig(41731, { version: 2, cities: true, caverns: true });
const field = forestField(config.seed);

test('S02 | signed lattice noise and field samples are continuous, seeded and order independent', () => {
  const points = [];
  for (let i = -25; i <= 25; i++) {
    const x = 112 * i,
      y = vaultY + i * 72,
      z = i * 165;
    const e = 1e-6;
    assert.ok(Math.abs(noise3(7, i - e, 1.3, 2.6) - noise3(7, i + e, 1.3, 2.6)) < 1e-9);
    for (const axis of [0, 1, 2]) {
      const a = [x, y, z],
        b = [x, y, z];
      a[axis] -= e;
      b[axis] += e;
      const left = field.sample(...a),
        right = field.sample(...b);
      for (const key of ['density', 'mass', 'warp', 'open'])
        assert.ok(Math.abs(left[key] - right[key]) < 1e-4);
    }
    assert.ok(field.gradient(x, y, z).every(Number.isFinite));
    points.push([x, y, z]);
  }
  const before = points.map((p) => field.sample(...p));
  for (let i = 0; i < 8; i++) forestField(i);
  assert.deepEqual(
    points
      .slice()
      .reverse()
      .map((p) => forestField(41731).sample(...p))
      .reverse(),
    before,
  );
  assert.notDeepEqual(forestField(41732).sample(...points[0]), before[0]);
});

test('S03 | signed world volume contains both forest mass and open space', () => {
  let count = 0,
    forest = 0,
    air = 0;
  for (let i = -5000; i <= 5000; i += 250)
    for (let j = -5000; j <= 5000; j += 250)
      for (let k = -5000; k <= 5000; k += 250) {
        const { density, open } = field.sample(i, vaultY + j, k);
        assert.ok(density >= 0 && density <= 1 && Number.isFinite(open));
        if (density > 0.45) forest++;
        if (open > 125) air++;
        count++;
      }
  assert.equal(count, 68921);
  assert.ok(forest > 30000 && air > 650);
  assert.equal(boughs(config).groups.filter((g) => g.x === undefined).length, 13);
  for (const row of [1, 6, 24]) {
    const near = archMesh(config, row),
      far = archMesh(config, row, 2);
    assert.ok(near.length % 30 === 0 && far.length % 30 === 0 && far.length < near.length);
    assert.ok(near.every(Number.isFinite) && far.every(Number.isFinite));
    assert.deepEqual(archMesh(config, row), near);
  }
});

test('S04 | chamber spans more than 5 km longitudinally and 1.5 km vertically', () => {
  for (const [axis, radius] of [
    [2, 2500],
    [1, 750],
  ])
    for (let i = -radius; i <= radius; i += 5) {
      const p = [0, vaultY, 0];
      p[axis] += i;
      assert.ok(field.sample(...p).open > 0);
    }
  for (const { start, d } of field.links)
    for (let i = 0; i <= 100; i++)
      assert.ok(field.sample(...start.map((x, k) => x + (d[k] * i) / 100)).open > 70);
  for (const [x, y, z] of field.chambers) {
    const s = nearestSite(config, x, y, z);
    assert.ok(s.empty && !s.well && !inhabited(s) && !discovery(s));
    const stand = growStand(s);
    assert.deepEqual([stand.trees, colonies(s, stand), ancientPaths(s)], [[], [], []]);
  }
});

test('S04 | launch, 210 seconds of real flight physics, fold and recall never touch a save', () => {
  const regular = makeConfig(41731, { version: 2, cities: true });
  assert.ok(!('caverns' in regular) && !('empty' in siteAt(regular, 0, -36, 18)));
  assert.notEqual(worldKey(regular), worldKey(config));
  let touches = 0;
  const g = journey(config, {
    getItem() {
      touches++;
    },
    setItem() {
      touches++;
    },
  });
  assert.equal(limbFloor(config, 0, 2016, -2495), ledge.y);
  const crossed = new Set();
  for (let i = 0; i < 210 * 60; i++) {
    g.step({ space: true, jump: i === 0 }, 1 / 60);
    const { p, site } = g.s;
    crossed.add(site.id);
    if (i > 15) assert.ok(p.gliding && !p.grounded);
    assert.ok(site.empty && Math.abs(p.x) < 20 && Math.abs(p.y + 2660) < 400);
  }
  assert.ok(crossed.size >= 48 && g.s.p.z < -3500);
  g.step({}, 1 / 60);
  assert.equal(g.s.p.gliding, false);
  g.command('recall');
  assert.equal(g.s.p.z, ledge.z);
  assert.ok(g.s.p.grounded && !g.save());
  assert.equal(touches, 0);
});

test('S04 | wood displaces the pilot and removes inward velocity', () => {
  const [x, y, z] = boughs(config).groups[3].paths[3].path[14];
  const p = { x: x + 1, y: y - 1, z, vx: -6, vy: 0, vz: 0 };
  deflect(config, p);
  assert.ok(Math.hypot(p.x - x, p.y - y + 1, p.z - z) > 1 && Math.hypot(p.vx, p.vy, p.vz) < 6);
});

test('S04 | rendered crowns and bark clear the north approach at every detail level', () => {
  // Conservative projected triangle bounds include the wings and chase camera.
  for (const row of [11, 12, 24])
    for (const lod of [0, 1, 2]) {
      const data = archMesh(config, row, lod);
      for (let i = 0; i < data.length; i += 30) {
        const a = data[i + 2],
          b = data[i + 12],
          c = data[i + 22];
        if (Math.min(a, b, c) > -2000 || Math.max(a, b, c) < -3610) continue;
        if (
          Math.min(data[i], data[i + 10], data[i + 20]) > 23 ||
          Math.max(data[i], data[i + 10], data[i + 20]) < -23
        )
          continue;
        const u = data[i + 1] - flightLevel(a),
          v = data[i + 11] - flightLevel(b),
          w = data[i + 21] - flightLevel(c);
        assert.ok(
          Math.min(u, v, w) > 58 || Math.max(u, v, w) < -16,
          'obstruction in group ' + row + ' LOD ' + lod,
        );
      }
    }
});
