import assert from 'node:assert/strict';
import test from 'node:test';
import { createVisibility } from '../src/forest/visibility.js';

const camera = { position: [0, 0, 0], yaw: 0, pitch: 0, fov: 78, far: 700 };

test('visibility culls cells and trees and emits six-float instance batches', () => {
  const cells = [
    {
      x: 0,
      z: -40,
      radius: 8,
      trees: [{ x: 0, y: -40, z: -40, height: 80, yaw: 0.2, variant: 'oak', tint: 0.7 }],
    },
    {
      x: 0,
      z: 200,
      radius: 8,
      trees: [{ x: 0, y: 0, z: 200, height: 15, yaw: 0, variant: 'pine', tint: 0.5 }],
    },
  ];
  const result = createVisibility()(cells, { ...camera, position: [0, 30, 0] }, 16 / 9);
  assert.equal(result.stats.visibleTrees, 1);
  assert.equal(result.stats.culledCells, 1);
  assert.equal(result.batches.length, 1);
  assert.ok(result.batches[0].data instanceof Float32Array);
  assert.equal(result.batches[0].data.length, 6);
});

test('LOD transitions have hysteresis and LOD4 merges variants', () => {
  const tree = { x: 0, y: 0, z: -49, height: 12, yaw: 0, variant: 'oak', tint: 0.8 };
  const cell = { x: 0, z: -49, radius: 5, trees: [tree] };
  const select = createVisibility();
  assert.equal(select([cell], camera).batches[0].lod, 1);
  const cached = select([cell], camera);
  assert.equal(select([cell], camera), cached);
  assert.equal(select([cell], { ...camera, position: [0, 0, 4] }).batches[0].lod, 1);
  assert.equal(select([cell], { ...camera, position: [0, 0, 8] }).batches[0].lod, 2);

  const distant = Array.from({ length: 4 }, (_, index) => ({
    x: index,
    y: 0,
    z: -220,
    height: 12,
    yaw: 0,
    variant: `variant-${index}`,
    tint: 0.6,
  }));
  const far = select([{ x: 0, z: -220, radius: 10, trees: distant }], camera);
  assert.equal(far.batches.length, 1);
  assert.equal(far.batches[0].lod, 4);
  assert.equal(far.batches[0].variant, 'billboard');
  assert.equal(far.batches[0].data.length, 24);
});

test('triangle cap demotes farthest first and stabilizes its repeated result', () => {
  const trees = Array.from({ length: 200 }, (_, index) => ({
    x: (index % 20) - 10,
    y: -2,
    z: -30 - Math.floor(index / 20),
    height: 16,
    yaw: 0,
    variant: `variant-${index % 4}`,
    tint: 0.7,
  }));
  const select = createVisibility();
  const first = select([{ x: 0, z: -35, radius: 50, trees }], camera);
  const second = select([{ x: 0, z: -35, radius: 50, trees }], camera);
  assert.ok(first.stats.triangles <= 120_000);
  assert.ok(first.stats.budgetDowngrades > 0);
  assert.deepEqual(first.stats.lodCounts, second.stats.lodCounts);
  assert.equal(first.stats.triangles, second.stats.triangles);
});
