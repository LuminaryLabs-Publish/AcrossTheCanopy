import test from 'node:test';
import assert from 'node:assert/strict';
import { makeTextureData, setupSurface } from '../src/forest/surface.js';

test('Bark and leaves have repeatable, distinct surface detail and variable occlusion', () => {
  const bark = makeTextureData(0, 64);
  const leaf = makeTextureData(1, 64);
  assert.deepEqual(bark, makeTextureData(0, 64));
  assert.notDeepEqual(bark.data, leaf.data);
  for (const { data, normal } of [bark, leaf]) {
    assert.equal(data.length, 64 * 64 * 4);
    assert.equal(normal.length, data.length);
    assert.ok(data.every((v, i) => i % 4 !== 3 || v === 255));
    for (const c of [0, 1, 3]) assert.ok(new Set(normal.filter((v, i) => i % 4 === c)).size > 1);
  }
});
test('4K runtime baking stays off the synchronous startup path', () => {
  assert.throws(() => setupSurface(null, null, { textureSize: 4096 }), RangeError);
  assert.throws(() => makeTextureData(0, 4097), RangeError);
});
