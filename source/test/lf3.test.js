import assert from 'node:assert/strict';
import test from 'node:test';
import { createHabitat, habitatCellSize } from '../src/forest/habitat.js';

test('habitat streams deterministic cached cells and keeps the authored corridor clear', () => {
  const first = createHabitat(73);
  const second = createHabitat(73);
  const cells = first.update([0, 86, 56]);
  assert.equal(cells.length, 361);
  assert.deepEqual(cells, second.update([0, 86, 56]));
  assert.equal(first.update([0, 86, 56])[0], cells[0]);
  assert.equal(cells[0].radius, habitatCellSize * Math.SQRT1_2 + 12);

  const trees = cells.flatMap(({ trees: cellTrees }) => cellTrees);
  assert.ok(trees.length >= 10_000, `expected 10k trees in streamed region, got ${trees.length}`);
  assert.ok(
    trees.some(({ x, z }) => Math.hypot(x, z - 56) < 50),
    'near-player detail should remain outside route buffers',
  );
  assert.ok(Math.max(...trees.map(({ y, height }) => y + height)) >= 95);
  assert.ok(
    trees.every(
      ({ x, y, z, height, yaw, variant, tint }) =>
        [x, y, z, height, yaw, variant, tint].every(Number.isFinite) &&
        height > 0 &&
        yaw >= 0 &&
        yaw < Math.PI * 2 &&
        variant >= 0 &&
        variant <= 7 &&
        Number.isInteger(variant) &&
        tint >= 0 &&
        tint <= 1,
    ),
  );
  const routes = [
    [
      [0, 56],
      [0, 42],
      [0, 32],
    ],
    [
      [0, 32],
      [8, 22],
      [16, 10],
      [13, -2],
      [8, -12],
    ],
    [
      [-5, 9],
      [-8, -2],
      [-8, -14],
    ],
    [
      [8, -12],
      [8, -20],
      [10, -28],
      [16, -36],
      [19, -43],
      [22, -50],
      [28, -56],
    ],
    [
      [4, -40],
      [8, -46],
      [14, -52],
    ],
    [
      [38, -76],
      [42, -84],
      [46, -91],
      [46, -96],
    ],
    [
      [44, -94],
      [32, -66],
      [6, -18],
    ],
  ];
  for (const tree of trees) {
    for (const route of routes) {
      for (let i = 1; i < route.length; i += 1) {
        const [ax, az] = route[i - 1];
        const [bx, bz] = route[i];
        const dx = bx - ax;
        const dz = bz - az;
        const t = Math.max(
          0,
          Math.min(1, ((tree.x - ax) * dx + (tree.z - az) * dz) / (dx * dx + dz * dz || 1)),
        );
        assert.ok(Math.hypot(tree.x - ax - dx * t, tree.z - az - dz * t) >= 19);
      }
    }
  }
});

test('terrain sampling is deterministic and remains below the authored world', () => {
  const a = createHabitat(73);
  const b = createHabitat(73);
  for (const [x, z] of [
    [0, 0],
    [-800, 430],
    [73.25, -91.5],
  ]) {
    assert.equal(a.heightAt(x, z), b.heightAt(x, z));
    assert.ok(a.heightAt(x, z) < 18);
  }
});
