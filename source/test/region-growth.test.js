import test from 'node:test';
import assert from 'node:assert/strict';
import { makeConfig, profiles, siteAt } from '../src/regions/atlas.js';
import { growStand } from '../src/regions/growth.js';
import { auditGrowth, structuralForm, routeForm } from '../src/regions/growth-audit.js';

const sample = (profile) =>
  siteAt(
    makeConfig(41731, {
      weights: profiles.map((_, i) => +(i + 1 === profile)),
    }),
    0,
    0,
    0,
  );

test('stand reconstruction is independent of load order, fractional days and LOD', () => {
  const sites = profiles.map((_, i) => sample(i + 1));
  const fixtures = sites.map((s) => growStand(s, 24));
  for (const [i, s] of [...sites.entries()].reverse()) {
    const copy = growStand({ ...s, lod: 2 }, 24.99);
    assert.deepEqual(copy, fixtures[i]);
    assert.ok(copy.trees.length <= 16);
    const giant = copy.trees[0];
    assert.equal(giant.path[0][1], -110);
    assert.ok(giant.path.at(-1)[1] >= 59);
    for (const day of [0, 4, 26, 65, 210, 85000]) {
      assert.deepEqual(auditGrowth(growStand(s, day)), [], s.name + ' day ' + day);
    }
  }
});

test('loaded forks have traceable descendants and dry or overloaded pockets stay empty', () => {
  const site = sample(3),
    stand = growStand(site);
  const grandchild = stand.trees.find((t) => t.generation === 2);
  const child = stand.trees.find((t) => t.id === grandchild.parentId);
  const host = stand.trees.find((t) => t.id === child.parentId);
  assert.equal(host.parentId, null);
  assert.ok(host.load >= child.mass + grandchild.mass);
  assert.ok(host.branches.find((b) => b.id === child.hostId).load >= child.mass + grandchild.mass);
  assert.ok(stand.rejected.some((r) => r.reason === 'overload'));
  assert.ok(stand.trees.some((t) => t.branches.some((b) => b.joint === 'graft' && b.targetId)));
  const dry = growStand({ ...site, moisture: 0 });
  assert.ok(dry.rejected.every((r) => r.reason === 'dry'));
  assert.ok(dry.pockets.length && dry.pockets.every((p) => p.load === 0));
  assert.ok(dry.trees.every((t) => t.generation === 0));
});

test('old and live catches decay, support a nursery and release its load after collapse', () => {
  const site = sample(4),
    initial = growStand(site);
  const catches = initial.trees.filter((t) => t.role === 'fallen');
  assert.equal(catches.length, 2);
  assert.ok(catches.every((t) => t.hollow && t.fungi && t.rot && t.load));
  assert.ok(initial.events.some((e) => e.type === 'hollow'));
  const future = growStand(site, 200);
  const storm = future.events.find((e) => e.type === 'fall' && e.day > 0);
  const live = growStand(site, storm.day + 20);
  const log = live.trees.find((t) => t.id === storm.id);
  assert.ok(log.fungi && log.rot);
  assert.ok(live.trees.some((t) => t.parentId === log.id));
  assert.ok(live.events.every((e, i, a) => e.day <= live.day && (!i || e.day >= a[i - 1].day)));
  assert.ok(future.events.some((e) => e.type === 'collapse' && e.id === log.id));
  assert.ok(future.trees.every((t) => !t.id.startsWith(log.id)));
  assert.ok(future.trees.some((t) => t.generation === 2));
  assert.deepEqual(growStand(site), initial);
});

test('canonical growth ignores yaw, translation, tint, owner labels and sibling order', () => {
  const stand = growStand(sample(4)),
    moved = structuredClone(stand);
  const c = Math.cos(0.81),
    s = Math.sin(0.81);
  for (const t of moved.trees.reverse())
    for (const axis of [t, ...t.branches.reverse()]) {
      axis.path = axis.path.map(([x, y, z, r]) => [c * x - s * z + 37, y - 281, c * z + s * x - 43, r]);
      axis.tint = 'red';
      axis.seed = 7;
      for (const key of ['id', 'parentId', 'targetId', 'hostId']) if (axis[key]) axis[key] += '.copy';
    }
  assert.equal(structuralForm(moved), structuralForm(stand));
  moved.trees.find((t) => t.role === 'ancient').branches.pop();
  assert.notEqual(structuralForm(moved), structuralForm(stand));
  assert.ok(routeForm(stand).walk > 0);
});

test('independent audit identifies corrupt relationships and invalid inputs', () => {
  const site = sample(3),
    st = growStand(site),
    last = st.trees.at(-1);
  last.parentId = last.id;
  last.path[0][1] += 5;
  st.trees.push(last);
  st.trees[1].parentId = 'missing';
  st.trees[0].load = 1e9;
  const reasons = auditGrowth(st);
  for (const e of ['floating joint', 'overload', 'ancestry cycle', 'duplicate owner', 'orphaned host'])
    assert.ok(reasons.includes(e), e);
  for (const bad of [null, { ...site, moisture: NaN }, { ...site, profile: 17 }, { ...site, seed: -1 }])
    assert.throws(() => growStand(bad), RangeError);
  for (const bad of [-1, Infinity, NaN, '3']) assert.throws(() => growStand(site, bad), RangeError);
});
