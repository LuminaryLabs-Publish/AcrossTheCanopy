import test from 'node:test';
import assert from 'node:assert/strict';
import { actor } from '../src/world/actors.js';

const kit = { boots: true, charm: true };
const pose = (tick, flying = false, gear = kit) => actor(42, tick, flying, null, gear);

test('courier bind mesh and glider retain finite, noncollapsed triangles and normalized normals', () => {
  for (const flying of [false, true]) {
    const mesh = pose(0.42, flying);
    assert.equal(mesh.length % 30, 0);
    assert.ok(mesh.every(Number.isFinite));
    assert.ok(mesh.length / 30 < (flying ? 4300 : 3300));
    for (let i = 0; i < mesh.length; i += 10) {
      const n = Math.hypot(mesh[i+3], mesh[i+4], mesh[i+5]);
      assert.ok(Math.abs(n - 1) < 0.002);
      if (i % 30) continue;
      const edge = base => [0, 1, 2].map(j => mesh[i+base+j] - mesh[i+j]);
      const [x,y,z] = edge(10), [u,v,w] = edge(20);
      assert.ok(Math.hypot(x*v-u*y, x*w-z*u, y*w-v*z) > 1e-9);
    }
  }
});

test('stride wraps continuously, plants a boot, deploys wings and preserves equipment changes', () => {
  const tau = Math.PI * 2;
  for (let t = 0; t < 80; t++) {
    const mesh = pose(t * tau / 80);
    let sole = Infinity;
    for (let i = 1; i < mesh.length; i += 10) sole = Math.min(sole, mesh[i]);
    assert.ok(sole >= 0 && sole < 0.01);
  }
  const last = pose(tau - 1e-6), first = pose(0);
  assert.ok(last.every((v, i) => Math.abs(v - first[i]) < 0.00001));
  assert.ok(pose(0, false, {}).length < first.length);
  assert.ok(pose(0, false, {boots: true}).length < first.length);
  assert.ok(pose(0, false, {charm: true}).length < first.length);
  assert.ok(pose(0, true).length > first.length);
  assert.deepEqual(pose(0), first);
});
