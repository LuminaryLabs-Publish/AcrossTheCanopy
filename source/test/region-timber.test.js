import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeConfig, siteAt } from '../src/regions/atlas.js';
import { growStand } from '../src/regions/growth.js';
import { timber } from '../src/regions/timber.js';

// Weld only exact post-quantization positions. Exclude all deliberately
// open details. A graft joins two solids, a catch or a sapling does not.
function shell(mesh, stand, separateAxes = false) {
  const points = new Map(),
    edges = new Map(),
    parent = [],
    normals = [];
  function find(i) {
    while (parent[i] !== i) i = parent[i];
    return i;
  }
  function index(i) {
    const key = mesh[i] + ',' + mesh[i + 1] + ',' + mesh[i + 2];
    const normal = mesh.subarray(i + 3, i + 6);
    if (points.has(key)) {
      const id = points.get(key);
      for (let j = 0; j < 3; j++) assert.ok(Math.abs(normal[j] - normals[id][j]) < 1e-5);
      return id;
    }
    const id = points.size;
    points.set(key, id);
    normals.push(normal);
    parent.push(id);
    return id;
  }
  for (let i = 0; i < mesh.length; i += 30) {
    if (mesh[i + 8] !== 0) continue;
    const tris = [index(i), index(i + 10), index(i + 20)];
    for (let j = 0; j < 3; j++) {
      const a = tris[j],
        b = tris[(j + 1) % 3];
      assert.notEqual(a, b);
      parent[find(a)] = find(b);
      const key = Math.min(a, b) * 1e6 + Math.max(a, b);
      const value = edges.get(key) ?? 0;
      edges.set(key, value + (a < b ? 1 : 1000));
    }
  }
  // Each edge must have one forward and one reverse incident triangle.
  for (const value of edges.values()) assert.equal(value, 1001);
  const grafts = stand.trees.flatMap((t) => t.branches).filter((b) => b.joint === 'graft');
  const expected = separateAxes ? stand.trees.reduce((total, tree) => total + 1 + tree.branches.length, 0)
    : stand.trees.length - grafts.length;
  assert.equal(new Set(parent.map(find)).size, expected);
}

test('living timber closes every branch at both reduced levels in every opening layout', async () => {
  const {currentRecipe} = await import('../src/living/foundations.js');
  for (const layout of [0, 1, 2]) {
    const site = siteAt(makeConfig(41731, {...currentRecipe, layout}), 0, 0, 0);
    const stand = growStand(site, 1);
    for (const level of [1, 2]) shell(timber(site, stand, level), stand, true);
  }
});

test('closed hero shells, including grafts, hollow logs and separately rooted descendants', () => {
  for (const profile of [3, 4, 11]) {
    const site = { ...siteAt(makeConfig(), 0, 0, 0), profile };
    const stand = growStand(site, 14);
    const mesh = timber(site, stand);
    assert.deepEqual(mesh, timber(site, growStand(site, 14)));
    shell(mesh, stand);
  }
});

test('all regional growth habits keep their flight lanes and fit the per-site budget', () => {
  for (let profile = 1; profile <= 16; profile++) {
    const site = { ...siteAt(makeConfig(140 + profile), 0, 0, 0), profile, density: (profile % 4) / 3 };
    const stand = growStand(site, 15);
    for (let lod = 0; lod <= 2; lod++) {
      const mesh = timber(site, stand, lod);
      let bark = 0;
      assert.ok(mesh.length && mesh.length % 30 === 0);
      for (let i = 0; i < mesh.length; i += 10) {
        const x = mesh[i],
          y = mesh[i + 1],
          z = mesh[i + 2];
        assert.ok(Number.isFinite(x + y + z + mesh[i + 6] + mesh[i + 7] + mesh[i + 8] + mesh[i + 9]));
        assert.ok(Math.abs(Math.hypot(mesh[i + 3], mesh[i + 4], mesh[i + 5]) - 1) < 0.001);
        if (Math.abs(y) < 7) assert.ok(Math.min(Math.abs(x), Math.abs(z)) > 5);
        if (mesh[i + 8] === 0) bark++;
      }
      const tris = mesh.length / 30;
      if (lod === 0) {
        assert.ok(bark / 3 < 30000);
        assert.ok(tris - bark / 3 <= 12000);
      } else assert.ok(tris <= (lod === 1 ? 3000 : 200), profile + ' / ' + lod + ' / ' + tris);
    }
  }
  assert.throws(() => timber({ seed: 1 }, { trees: [] }, -1), TypeError);
});
