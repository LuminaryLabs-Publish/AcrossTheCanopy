import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeConfig, siteAt } from '../src/regions/atlas.js';
import { growStand } from '../src/regions/growth.js';
import { timber } from '../src/regions/timber.js';

const config = makeConfig(41731, { version: 2 });
const home = siteAt(config, 0, 0, 0);

test('silhouette controls reshape their own geometry without changing the growth axes', () => {
  const site = { ...home, profile: 7, density: 0.45 };
  const stand = growStand(site);
  const before = structuredClone(stand);
  const base = timber(site, stand);
  for (const [key, material] of Object.entries({
    fluting: 0, grainTwist: 0, collar: 0, crownSpread: 4, leafCurl: 1, leafSize: 1, drape: 3,
  })) {
    const variant = timber({ ...site, r8: { ...site.r8, [key]: 1 } }, stand);
    assert.equal(base.length, variant.length, key);
    let moved = false;
    for (let i = 0; i < base.length; i += 10) {
      if (base[i + 8] !== material) continue;
      if ([0, 1, 2].some((j) => base[i + j] !== variant[i + j])) {
        moved = true;
        break;
      }
    }
    assert.ok(moved, key);
  }
  assert.deepEqual(stand, before);
  assert.deepEqual(base, timber(site, stand));
});

// Every geometric edge must have exactly two opposing incident faces.
// Check the welded normals too, even where bark UVs wrap independently.
function assertWelded(mesh) {
  const points = new Map();
  const edges = new Map();
  function point(i) {
    const key = [mesh[i], mesh[i + 1], mesh[i + 2]].join(',');
    if (!points.has(key)) points.set(key, i);
    const id = points.get(key);
    for (let j = 3; j <= 5; j++) assert.equal(mesh[id + j], mesh[i + j]);
    return id;
  }
  for (let i = 0; i < mesh.length; i += 30) {
    if (mesh[i + 8] !== 0) continue;
    const face = [point(i), point(i + 10), point(i + 20)];
    for (let j = 0; j < 3; j++) {
      const a = face[j], b = face[(j + 1) % 3];
      assert.notEqual(a, b);
      const edge = Math.min(a, b) * mesh.length + Math.max(a, b);
      const incidents = edges.get(edge) ?? 0;
      const side = a < b ? 1 : 2;
      assert.equal(incidents & side, 0);
      edges.set(edge, incidents | side);
    }
  }
  assert.ok(edges.size);
  for (const mask of edges.values()) assert.equal(mask, 3);
}

test('rounded sockets stay watertight at grafts and beside hollow deadwood', () => {
  for (const profile of [3, 4]) {
    const site = { ...home, profile, r8: { ...home.r8, fluting: 1, grainTwist: 0, collar: 1 } };
    const stand = growStand(site, 15);
    assert.ok(stand.trees.some((t) => profile === 3 ? t.branches.some((b) => b.joint === 'graft') : t.hollow));
    assertWelded(timber(site, stand));
  }
});

test('a graft meets the host texture without stretching several bark repeats across one face', () => {
  for (const layout of [0, 1, 2]) {
    const site = siteAt(makeConfig(41731, { version: 2, layout }), 0, 0, 0);
    const stand = growStand(site);
    const mesh = timber(site, stand);
    for (let i = 0; i < mesh.length; i += 30) {
      if (mesh[i + 8] !== 0) continue;
      const v = [mesh[i + 7], mesh[i + 17], mesh[i + 27]];
      assert.ok(Math.max(...v) - Math.min(...v) < 1.5);
    }
  }
});

test('R08 preserves the timber detail budgets and central crossing at depth', () => {
  for (let profile = 1; profile <= 16; profile++) {
    const original = siteAt(config, profile, -(profile * profile), 0);
    const site = { ...original, profile, density: (profile % 4) / 3,
      r8: { ...original.r8, drape: 1, crownSpread: 1, leafSize: 1, leafCurl: 1 } };
    const stand = growStand(site, 15);
    for (let lod = 0; lod < 3; lod++) {
      const mesh = timber(site, stand, lod);
      let bark = 0;
      for (let i = 0; i < mesh.length; i += 10) {
        const x = mesh[i], y = mesh[i + 1], z = mesh[i + 2];
        assert.ok(Number.isFinite(x + y + z + mesh[i + 6] + mesh[i + 7] + mesh[i + 8] + mesh[i + 9]));
        assert.ok(Math.abs(Math.hypot(mesh[i + 3], mesh[i + 4], mesh[i + 5]) - 1) < 0.001);
        if (Math.abs(y) < 7) assert.ok(Math.min(Math.abs(x), Math.abs(z)) > 5);
        if (mesh[i + 8] === 0) bark++;
      }
      const count = mesh.length / 30;
      if (!lod) assert.ok(bark / 3 < 30000 && count - bark / 3 <= 12000);
      else assert.ok(count <= (lod === 1 ? 3000 : 200));
    }
  }
});
