import test from 'node:test';
import assert from 'node:assert/strict';
import { actor } from '../src/world/actors.js';

function points(mesh) {
  const result = [];
  for (let i = 0; i < mesh.length; i += 10) result.push(mesh.slice(i, i + 3));
  return result;
}

test('LW4 actors are deterministic, finite, locally rooted and use the village vertex contract', () => {
  const mesh = actor(24, 0, false);
  assert.ok(mesh instanceof Float32Array);
  assert.equal(mesh.length % 30, 0, 'each triangle has three 10-float vertices');
  assert.ok(
    mesh.length / 30 >= 800 && mesh.length / 30 <= 1400,
    'citizen remains near the 900-triangle budget',
  );
  assert.deepEqual(mesh, actor(24, 0, false));
  assert.ok(mesh.every(Number.isFinite));
  for (let i = 0; i < mesh.length; i += 10) {
    const normalLength = Math.hypot(mesh[i + 3], mesh[i + 4], mesh[i + 5]);
    assert.ok(normalLength > 0.8 && normalLength < 1.2);
    for (const channel of [6, 7, 9]) assert.ok(mesh[i + channel] >= 0 && mesh[i + channel] <= 1);
    assert.ok([7, 8, 9].includes(mesh[i + 8]));
  }
  const ps = points(mesh),
    ys = ps.map((p) => p[1]),
    xs = ps.map((p) => p[0]);
  assert.ok(Math.min(...ys) >= -0.01);
  assert.ok(Math.max(...ys) >= 1.78 && Math.max(...ys) <= 2.08);
  assert.ok(Math.max(...xs) < 0.7 && Math.min(...xs) > -0.7);
});

test('LW4 look and phase change appearance while gliding adds a broad attached wing rig', () => {
  const base = actor(11, 0, false);
  const varied = actor(12, 0, false);
  const walking = actor(11, 1.2, false);
  const gliding = actor(11, 0, true);
  assert.notDeepEqual(base, varied);
  assert.notDeepEqual(base, walking);
  assert.notDeepEqual(base, gliding);
  assert.ok(gliding.length > base.length);
  const citizenWidth =
    Math.max(...points(base).map((p) => p[0])) - Math.min(...points(base).map((p) => p[0]));
  const wingWidth =
    Math.max(...points(gliding).map((p) => p[0])) - Math.min(...points(gliding).map((p) => p[0]));
  assert.ok(wingWidth > citizenWidth * 2.5);
});
