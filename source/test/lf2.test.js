import assert from 'node:assert/strict';
import test from 'node:test';
import specimen from '../src/game/specimen.json' with { type: 'json' };
import { growFoliage } from '../src/forest/foliage.js';

const tree = { wood: specimen.wood, leaves: specimen.leaves };

test('foliage emits deterministic finite flat triangles within the LOD budgets', () => {
  const limits = [60_000, 1_100, 120, 32];
  for (let lod = 0; lod < limits.length; lod++) {
    const a = growFoliage(17, lod, tree);
    const b = growFoliage(17, lod, tree);
    assert.deepEqual(a, b);
    assert.equal(a.length % 30, 0, `LOD ${lod} output is complete 10-float triangles`);
    assert.ok(a.length > 0);
    assert.ok(a.every(Number.isFinite));
    assert.ok(a.length / 30 <= limits[lod], `LOD ${lod} exceeds triangle budget`);
  }
});
