import assert from 'node:assert/strict';
import test from 'node:test';
import specimen from '../src/game/specimen.json' with { type: 'json' };
import { growWood } from '../src/forest/wood.js';

const count = ({ vertices }) => vertices.length / 30;
const hero = {
  wood: specimen.wood.map(({ id, parent, rings }) => ({ id, parent, path: rings })),
  leaves: specimen.leaves,
};

test('template branch wood is deterministic, rooted, and stays within each LOD budget', () => {
  const limits = [65_000, 1_600, 180, 24];
  for (let lod = 0; lod < limits.length; lod++) {
    const a = growWood('LF1-test', lod);
    assert.deepEqual(a, growWood('LF1-test', lod));
    assert.ok(count(a) > 0 && count(a) <= limits[lod]);
    assert.ok(a.vertices.every(Number.isFinite));
    assert.equal(a.vertices.length % 30, 0);
    assert.ok(a.wood.some((b) => b.id.startsWith('root-') && b.path.at(-1)[1] <= -0.09));
    assert.ok(a.leaves.length > 0);
    for (const leaf of a.leaves)
      assert.ok(
        a.wood.some((b) =>
          b.path
            .at(-1)
            .slice(0, 3)
            .every((n, i) => n === leaf.tip[i]),
        ),
      );
  }
});

test('bark vertices have transported smooth normals and tileable nonzero UVs', () => {
  const { vertices } = growWood('LF1-uv', 0);
  for (let i = 0; i < vertices.length; i += 10) {
    const normalLength = Math.hypot(vertices[i + 3], vertices[i + 4], vertices[i + 5]);
    assert.ok(Math.abs(normalLength - 1) < 1e-6);
    assert.equal(vertices[i + 8], 0);
  }
  assert.ok(vertices.some((_, i) => i % 10 === 6 && vertices[i] > 0));
  assert.ok(vertices.some((_, i) => i % 10 === 7 && vertices[i] > 0));
  assert.ok(vertices.some((_, i) => i % 10 === 7 && vertices[i] >= 5));
});

test('hero skeleton is preserved and roots extend into earth within hero triangle cap', () => {
  const heroBefore = structuredClone(hero);
  const grown = growWood('unused', 0, hero);
  assert.deepEqual(hero, heroBefore);
  assert.ok(count(grown) <= 65_000);
  assert.equal(grown.wood.length, hero.wood.length);
  for (const source of hero.wood) {
    const output = grown.wood.find((b) => b.id === source.id);
    assert.deepEqual(output.path.slice(0, source.path.length), source.path);
  }
  const root = grown.wood.find((b) => /root/i.test(b.id));
  assert.ok(root.path.at(-1)[1] <= -0.09);
  for (let lod = 1; lod <= 3; lod++)
    assert.ok(count(growWood('unused', lod, hero)) <= [0, 1_600, 180, 24][lod]);
});
