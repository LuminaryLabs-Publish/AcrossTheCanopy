import test from 'node:test';
import assert from 'node:assert/strict';
import { giant, giantPass, GIANT_GROWTH_LAYERS } from '../src/world/giant.js';
import { sites } from '../src/world/sites.js';

const floatsPerVertex = 10;
const triangles = (mesh) => mesh.length / (floatsPerVertex * 3);

test('LW7 giant emits deterministic world mesh within the 30k triangle budget', () => {
  const first = giant(sites);
  const second = giant(sites);
  assert.ok(first instanceof Float32Array);
  assert.equal(first.length % (floatsPerVertex * 3), 0);
  assert.ok(triangles(first) > 10000);
  assert.ok(triangles(first) < 30000);
  assert.deepEqual(first, second);
});

test('LW7 giant preserves mesh attributes and its 200-plus growth layers', () => {
  assert.ok(GIANT_GROWTH_LAYERS >= 200);
  const mesh = giant(sites);
  let minY = Infinity;
  let maxY = -Infinity;
  for (let i = 0; i < mesh.length; i += floatsPerVertex) {
    const x = mesh[i],
      y = mesh[i + 1],
      z = mesh[i + 2];
    const nx = mesh[i + 3],
      ny = mesh[i + 4],
      nz = mesh[i + 5];
    const u = mesh[i + 6],
      v = mesh[i + 7],
      material = mesh[i + 8],
      shade = mesh[i + 9];
    assert.ok(Number.isFinite(x + y + z + nx + ny + nz + u + v + material + shade));
    assert.ok(Math.abs(Math.hypot(nx, ny, nz) - 1) < 0.035);
    minY = Math.min(minY, y);
    maxY = Math.max(maxY, y);
  }
  assert.ok(minY < -40, `trunk should descend into open canopy: ${minY}`);
  assert.ok(maxY > 175, `crown should tower over Crown Hall: ${maxY}`);
});

test('LW7 flowing buttresses reach under each authored deck outside the commons', () => {
  const mesh = giant(sites);
  for (const site of sites) {
    let supportVertices = 0;
    for (let i = 0; i < mesh.length; i += floatsPerVertex) {
      const dx = mesh[i] - site.x;
      const dz = mesh[i + 2] - site.z;
      const radial = Math.hypot(dx, dz);
      const y = mesh[i + 1];
      if (radial > 11.2 && radial < site.r && y < site.y && y > site.y - 4) supportVertices += 1;
    }
    assert.ok(
      supportVertices > 100,
      `${site.name} should be supported just beneath its rim; saw ${supportVertices}`,
    );
  }
});

test('LW7 coordinator visual iterations remain renderable and budgeted', () => {
  for (const pass of [1, 2, 3]) {
    const mesh = giantPass(sites, pass);
    assert.ok(mesh instanceof Float32Array);
    assert.ok(triangles(mesh) < 30000, `pass ${pass} exceeds the geometry budget`);
  }
});
