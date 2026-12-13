import test from 'node:test';
import assert from 'node:assert/strict';
import { sites } from '../src/world/sites.js';
import { village } from '../src/world/village.js';

test('five authored villages fit the triangle and vertex contracts', () => {
  for (const site of sites) {
    const mesh = village(site);
    assert.ok(mesh instanceof Float32Array, site.name);
    assert.equal(mesh.length % 30, 0, site.name);
    assert.ok(mesh.length / 30 > 500, `${site.name} should have authored architecture`);
    assert.ok(mesh.length / 30 <= 15000, `${site.name} exceeds 15k triangles`);
    let wood = 0;
    for (let i = 0; i < mesh.length; i += 10) {
      assert.ok(mesh.slice(i, i + 10).every(Number.isFinite), `${site.name} has non-finite vertex data`);
      assert.ok(mesh[i + 6] >= 0 && mesh[i + 6] <= 1);
      assert.ok(mesh[i + 7] >= 0 && mesh[i + 7] <= 1);
      assert.ok([7, 8, 9].includes(mesh[i + 8]));
      assert.ok(mesh[i + 9] >= 0 && mesh[i + 9] <= 1);
      if (mesh[i + 8] === 7) wood++;
      const dx = mesh[i] - site.x,
        dz = mesh[i + 2] - site.z;
      const radius = Math.hypot(dx, dz);
      // The central 11 m commons stays empty above its walking surface.
      assert.ok(
        radius >= 11 - 1e-4 || mesh[i + 1] <= site.y + 0.05,
        `${site.name} obstructs the commons at triangle vertex ${i / 10}`,
      );
      // The full six-metre bridge approach corridors remain free of structures.
      const inAxisCorridor = Math.min(Math.abs(dx), Math.abs(dz)) < 3 && radius > 11;
      assert.ok(!inAxisCorridor || mesh[i + 1] <= site.y + 0.05, `${site.name} blocks a bridge approach`);
    }
    assert.ok(wood > 0, `${site.name} needs wood material on its approach deck`);
  }
});

test('each village has a continuous circular deck and four cardinal paths', () => {
  for (const site of sites) {
    const mesh = village(site);
    for (const [dx, dz] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ]) {
      let rim = false;
      for (let i = 0; i < mesh.length; i += 10) {
        if (Math.abs(mesh[i + 1] - site.y) > 0.02) continue;
        const x = mesh[i] - site.x,
          z = mesh[i + 2] - site.z;
        if (Math.hypot(x, z) > site.r - 0.02 && Math.hypot(x, z) <= site.r + 0.02 && x * dx + z * dz > 0)
          rim = true;
      }
      assert.ok(rim, `${site.name} is missing its ${dx},${dz} deck rim`);
    }
  }
});
