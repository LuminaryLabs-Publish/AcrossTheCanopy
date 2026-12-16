import test from 'node:test';
import assert from 'node:assert/strict';
import { makeConfig } from '../src/regions/atlas.js';
import { archMesh } from '../src/regions/cavern-mesh.js';
import { canopyGarden, sprite } from '../src/regions/epiphytes.js';
import { flightLevel } from '../src/regions/caverns.js';

const config = makeConfig(41731, { version: 2, cities: true, caverns: true });
test('underbough garden | repeatable surface samples leave the wood intact', () => {
  const wood = archMesh(config, 1, 0);
  const copy = wood.slice();
  const data = canopyGarden(wood, config.seed, 1, 0);
  assert.deepEqual(data, canopyGarden(wood, config.seed, 1, 0));
  assert.notDeepEqual(data, canopyGarden(wood, config.seed + 1, 1, 0));
  assert.deepEqual(copy, wood);
  assert.equal(data.length % 30, 0);
  assert.ok(data.length / 30 < 60000);
  const seen = new Set();
  assert.ok(data.every(Number.isFinite));
  for (let i = 0; i < data.length; i += 10) {
    seen.add(data[i + 8]);
    for (const offset of [6, 7]) assert.ok(data[i + offset] >= 0 && data[i + offset] <= 1);
  }
  assert.deepEqual(seen, new Set(Object.values(sprite)));
});
test('underbough garden | reduced detail drops petals and distant geometry', () => {
  for (const row of [1, 2, 11, 12, 24]) {
    const data = canopyGarden(archMesh(config, row, 1), config.seed, row, 1);
    assert.ok(data.length > 0 && data.length / 30 < 3000);
    for (let i = 8; i < data.length; i += 10) assert.ok(data[i] < sprite.leaf);
    assert.equal(canopyGarden(archMesh(config, row, 2), config.seed, row, 2).length, 0);
  }
});
test('underbough garden | hanging growth clears the north approach', () => {
  for (const row of [11, 12, 24])
    for (const lod of [0, 1]) {
      const data = canopyGarden(archMesh(config, row, lod), config.seed, row, lod);
      for (let i = 0; i < data.length; i += 30) {
        const vertices = [i, i + 10, i + 20];
        if (vertices.every((v) => data[v + 2] > -2000) || vertices.every((v) => data[v + 2] < -3610))
          continue;
        if (vertices.every((v) => data[v] > 23) || vertices.every((v) => data[v] < -23)) continue;
        const h = vertices.map((v) => data[v + 1] - flightLevel(data[v + 2]));
        assert.ok(Math.min(...h) > 58 || Math.max(...h) < -16, 'plant crossing lane in group ' + row);
      }
    }
});
