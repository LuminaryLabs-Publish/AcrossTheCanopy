import test from 'node:test';
import assert from 'node:assert/strict';
import { gyroid, gyroidGradient } from '../src/regions/gyroid.js';
import { makeConfig, profiles, siteAt } from '../src/regions/atlas.js';
import { giantAnchor, growStand, skyline } from '../src/regions/growth.js';
import { auditGrowth } from '../src/regions/growth-audit.js';

function sample(profile, changes = {}) {
  const config = makeConfig(41731, { version: 2, weights: profiles.map((_, i) => +(i + 1 === profile)) });
  const site = siteAt(config, 0, 0, 0);
  const r8 = { ...site.r8, ...changes };
  return Object.freeze({ ...site, r8: Object.freeze(r8) });
}

test('warped gyroid varies smoothly in world space at altitude and depth', () => {
  const samples = [];
  for (let i = -100; i < 100; i++) {
    const p = [112 * i, 96 - i * i, i * 33];
    const g = gyroid(...p, 42);
    samples.push(g);
    assert.ok(g >= -1 && g <= 1);
    assert.notEqual(g, gyroid(...p, 43));
    const gradient = gyroidGradient(...p, 42);
    for (let d = 0; d < 3; d++) {
      const next = [...p];
      next[d] += 0.01;
      const derivative = (gyroid(...next, 42) - g) / 0.01;
      assert.ok(Math.abs(gradient[d] - derivative) < 0.0001);
    }
  }
  assert.ok(Math.min(...samples) < -0.5 && Math.max(...samples) > 0.5);
});

test('intertwined stems retain independent anchors, flight lanes and exact deck sockets', () => {
  const site = sample(3);
  const stand = growStand(site);
  assert.deepEqual(stand, growStand({ ...site, lod: 2 }, 0.9));
  const pair = stand.trees.filter((t) => t.joint === 'intertwined');
  assert.equal(pair.length, 2);
  for (const t of pair) {
    assert.equal(t.parentId, null);
    assert.equal(t.partnerId, pair.find((other) => other !== t).id);
    assert.ok(t.anchor && stand.events.some((e) => e.cause === t.anchor.id));
  }
  const path = skyline(site).path;
  assert.deepEqual(path, stand.trees[0].path);
  assert.deepEqual(path, growStand(site, 200).trees[0].path);
  assert.notDeepEqual(path, skyline(sample(3, { weave: 0 })).path);
  for (const p of path) {
    const q = giantAnchor(site, p[1]);
    assert.ok(q.every((v, i) => Math.abs(v - p[i]) < 1e-9));
  }
  assert.deepEqual(auditGrowth(stand), []);
});

test('each span transfers exactly its own and descendant mass to two separate anchors', () => {
  const kinds = new Set();
  for (let profile = 1; profile <= 16; profile++) {
    const site = sample(profile, { fungi: 0.9, graft: 1, succession: 0.8 });
    for (const day of [0, 25, 65, 200]) {
      const stand = growStand(site, day);
      assert.deepEqual(auditGrowth(stand), [], site.name + ' day ' + day);
      assert.ok(stand.trees.length <= 16);
      const axes = new Map(stand.trees.flatMap((t) => [t, ...t.branches]).map((a) => [a.id, a]));
      const ids = new Set();
      for (const e of stand.supports) {
        assert.ok(!ids.has(e.id) && axes.has(e.fromId) && axes.has(e.toId));
        assert.ok(e.load > 0 && e.load <= e.capacity + 1e-8);
        ids.add(e.id);
        kinds.add(e.kind);
      }
      for (const axis of axes.values()) {
        if (!axis.targetId) continue;
        const ends = stand.supports.filter((e) => e.fromId === axis.id);
        assert.deepEqual(ends.map((e) => e.toId), [axis.parentId, axis.targetId]);
        assert.ok(Math.abs(ends[0].load + ends[1].load - axis.mass - axis.load) < 1e-8);
      }
    }
  }
  assert.deepEqual(kinds, new Set(['graft', 'caught', 'rooted', 'regeneration']));
});

test('fungal reinforcement delays failure and collapse releases only the affected catches', () => {
  const site = sample(4, { fungi: 1, graft: 1 });
  const initial = growStand(site);
  const log = initial.trees.find((t) => t.role === 'fallen');
  const collapseDay = (s) => growStand(s, 400).events.find((e) => e.id === log.id && e.type === 'collapse').day;
  const failure = collapseDay(site);
  assert.ok(failure > collapseDay(sample(4, { fungi: 0 })));
  assert.ok(failure > collapseDay(sample(4, { fungi: 1, decay: 1 })));
  const before = growStand(site, failure - 1);
  const after = growStand(site, failure);
  assert.ok(before.supports.some((e) => e.fromId === log.id));
  assert.ok(after.supports.every((e) => !e.fromId.startsWith(log.id) && !e.toId.startsWith(log.id)));
  assert.ok(after.supports.some((e) => e.kind === 'caught'));
  assert.deepEqual(auditGrowth(after), []);
});

test('depth controls affect the corresponding growth and support decisions', () => {
  function edit(key, value, profile = 4) {
    const config = makeConfig(41731, {
      version: 2,
      weights: profiles.map((_, i) => +(i + 1 === profile)),
      curves: { [profile + '/' + key + '/0']: value },
    });
    return growStand(siteAt(config, 0, 0, 0));
  }
  const log = (s) => s.trees.find((tree) => tree.role === 'fallen');
  const grafted = (s) => s.supports.some((edge) => edge.kind === 'graft');
  const seedling = (s) => s.trees.find((tree) => tree.role === 'sapling');
  assert.notDeepEqual(edit('weave', 0).trees[0].path, edit('weave', 1).trees[0].path);
  assert.equal(grafted(edit('graft', 0)), false);
  assert.equal(grafted(edit('graft', 1)), true);
  assert.ok(log(edit('brace', 0)).capacity < log(edit('brace', 1)).capacity);
  assert.ok(log(edit('decay', 0)).rot < log(edit('decay', 1)).rot);
  assert.ok(seedling(edit('succession', 0)).mass < seedling(edit('succession', 1)).mass);
  assert.notDeepEqual(edit('torsion', 0, 3).trees[2].path, edit('torsion', 1, 3).trees[2].path);
});
