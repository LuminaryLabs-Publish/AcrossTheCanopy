import assert from 'node:assert/strict';
import test from 'node:test';
import { createAcrossTheCanopyRuntime } from '../src/game/nexus-runtime.js';
import { createGameSession } from '../src/game/game-session.js';
import { createMockRenderProvider } from '../src/providers/mock-provider.js';
import { grow, tree, trails, step, support, walkPath } from '../src/game/canopy.js';
import { ROUTES } from '../src/game/content.js';
import { cameraBoomFraction } from '../src/game/third-person.js';
import { canopyGeometry } from '../src/providers/nexusgl-provider.js';

test('the authored tree retains stable dimensions, ownership, variation and finite batches', () => {
  assert.deepEqual(tree, grow());
  assert.equal(tree.wood.length, 59);
  assert.equal(tree.leaves.length, 48);
  assert.equal(tree.wood[0].path.at(-1)[1], 91);
  const alt = grow({ origin: [1, 0, 1], angle: 0.7, scale: 0.5 });
  assert.equal(alt.wood[0].path.at(-1)[1], 41);
  for (const s of tree.wood.slice(1)) assert.ok(tree.wood.some((p) => p.id === s.parent));
  for (const b of canopyGeometry())
    for (const a of [b.near, b.far]) {
      assert.ok(a.length && a.length % 9 === 0 && a.every(Number.isFinite));
    }
});
test('all walking edges continuous in both directions, guided flights clear, sealed exit inaccessible', () => {
  for (const [name, path] of trails)
    for (const points of [path, path.slice().reverse()]) {
      let pos = points[0];
      for (const goal of points.slice(1)) {
        pos = step(pos, goal, true);
        assert.ok(pos, name + ' ' + goal);
        assert.ok(Math.abs(goal[1] - pos[1]) < 0.85, name + ' ' + goal + ' reached ' + pos);
      }
    }
  for (const route of Object.values(ROUTES))
    for (let i = 1; i < route.path.length; i++)
      assert.ok(step(route.path[i - 1], route.path[i], true, true), route.id);
  assert.equal(support([61, 49, -78], false), undefined);
  assert.equal(walkPath([0, 86, 56], [46, 36, -96], false).length, 0);
  for (const [a, b] of [
    [
      [0, 86, 56],
      [46, 36, -96],
    ],
    [
      [46, 36, -96],
      [0, 86, 56],
    ],
  ])
    assert.ok(walkPath(a, b, true).length > 1);
  const wall = { position: [0, 0, 0], visual: { shape: 'box', size: [2, 2, 2] } };
  assert.equal(cameraBoomFraction([-5, 1.15, 1.15], [5, 1.15, 1.15], [wall]), 1);
});
for (const ending of ['answer-beacon', 'recover-cell'])
  test('live controller, saved return and climb ' + ending, async () => {
    const runtime = createAcrossTheCanopyRuntime({ treeCount: 16 });
    const s = createGameSession({ runtime, provider: createMockRenderProvider() });
    await s.initialize();
    const tick = () => s.step(1 / 15, { present: false });
    const act = (type, targetId, extra = {}) => {
      s.dispatch({ type, targetId, ...extra });
      tick();
      tick();
      for (let i = 0; i < 550; i++) {
        const state = s.getStory();
        if (state.dialogue) s.dispatch({ type: 'advance' });
        else if (!state.navigation && !state.traversal) {
          tick();
          if (s.getStory().mode === state.mode) {
            return;
          }
        }
        tick();
      }
      assert.fail(type + ' timed out');
    };
    try {
      act('begin');
      act('inspect', 'atc:story/echo-spindle');
      act('talk', 'atc:npc/sela-oren');
      act('traverse', 'atc:route/starter-branch');
      act('climb', 'atc:route/trunk-switchback');
      act('inspect', 'atc:clue/crew-notch');
      act('inspect', 'atc:interact/rows-lantern');
      act('traverse', 'atc:route/rows-market-bridge');
      act('inspect', 'atc:clue/market-route-board');
      for (const key of 'abc') act('turn', 'atc:puzzle/descent-lock/dial-' + key);
      act('submit', 'atc:puzzle/descent-lock/submit');
      assert.ok(s.getStory().flags.descent_lock_open, s.getStory().feedback);
      if (ending === 'answer-beacon') act('zipline', 'atc:route/descent-line');
      else act('move-to', 'old-descent-station', { point: [46, 36, -96] });
      assert.ok(
        s.getStory().flags.station_reached,
        s.getStory().feedback + ' ' + s.getSnapshot().player.position,
      );
      act('inspect', 'atc:story/station-console');
      act('choose', 'atc:choice/' + ending);
      act('confirm-choice');
      act('return', 'atc:route/station-return');
      act('talk', 'atc:npc/sela-oren');
      assert.ok(s.getStory().completed, s.getStory().feedback);
      s.save('trip');
      s.load('trip');
      assert.ok(s.getStory().completed);
      act('move-to', 'starter-perch', { point: [0, 86, 56] });
      assert.ok(Math.hypot(...s.getSnapshot().player.position.map((v, i) => v - [0, 86, 56][i])) < 1e-6);
    } finally {
      await runtime.graphicsLanguage.dispose();
    }
  });

test('continuous keyboard descent and ascent with the lock and return open', async () => {
  const runtime = createAcrossTheCanopyRuntime({ treeCount: 16 });
  const s = createGameSession({ runtime, provider: createMockRenderProvider() });
  await s.initialize();
  const tick = () => s.step(1 / 30, { present: false });
  try {
    s.load({
      schema: 'atc.greybox.v1',
      story: { station_reached: true, descent_lock_open: true },
      choice: 'recover_cell',
      player: { position: [0, 86, 56] },
    });
    const path = ['perch', 'climb', 'rows', 'lock', 'lower'].flatMap(
      (name) => trails.find((t) => t[0] === name)[1],
    );
    for (const goal of [...path, ...path.reverse()]) {
      let reached = false;
      for (let i = 0; i < 190; i++) {
        const [x, y, z] = s.getSnapshot().player.position;
        const dx = goal[0] - x,
          dz = goal[2] - z;
        if (Math.hypot(dx, dz) < 0.6 && Math.abs(y - goal[1]) < 1) {
          reached = true;
          break;
        }
        s.setLook({ yaw: Math.atan2(-dx, -dz) });
        s.setMovement({ forward: Math.min(1, Math.hypot(dx, dz) / 3), right: 0 });
        tick();
      }
      assert.ok(reached, 'missed ' + goal + ' from ' + s.getSnapshot().player.position);
    }
  } finally {
    await runtime.graphicsLanguage.dispose();
  }
});

test('both glide landings, cancellation and invalid save recovery', async () => {
  const runtime = createAcrossTheCanopyRuntime({ treeCount: 16 });
  const s = createGameSession({ runtime, provider: createMockRenderProvider() });
  await s.initialize();
  const tick = () => s.step(1 / 15, { present: false });
  try {
    const load = (position) =>
      s.load({ schema: 'atc.greybox.v1', player: { position }, story: { crew_code_recorded: true } });
    for (const id of ['atc:route/high-glide', 'atc:route/rows-market-glide']) {
      const path = ROUTES[id].path;
      load(path[0]);
      s.dispatch({ type: 'glide', targetId: id });
      tick();
      tick();
      s.dispatch({ type: 'cancel' });
      tick();
      assert.deepEqual(s.getSnapshot().player.position, path[0]);
      s.dispatch({ type: 'glide', targetId: id });
      tick();
      for (let i = 0; i < 180 && s.getStory().traversal; i++) tick();
      assert.ok(Math.hypot(...s.getSnapshot().player.position.map((v, i) => v - path.at(-1)[i])) < 0.01);
    }
    load([150, -250, 999]);
    assert.deepEqual(s.getSnapshot().player.position, [0, 86, 56]);
    assert.ok(s.getStory().flags.crew_code_recorded);
  } finally {
    await runtime.graphicsLanguage.dispose();
  }
});

test('continuous horizon across yaw wrap and opaque downward views from every elevation', async () => {
  const { fillHorizon } = await import('../src/providers/horizon.js');
  function sample(y, yaw, pitch) {
    const forward = [-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch)];
    const right = [Math.cos(yaw), 0, -Math.sin(yaw)],
      up = [Math.sin(yaw) * Math.sin(pitch), Math.cos(pitch), Math.sin(pitch) * Math.cos(yaw)];
    const pixels = new Uint8ClampedArray(128 * 72 * 4);
    pixels.set([1, 2, 3, 255]);
    fillHorizon(
      { pixels, width: 128, height: 72 },
      { position: [0, y, -40], fov: 78 },
      { forward, right, up },
    );
    assert.deepEqual([...pixels.slice(0, 4)], [1, 2, 3, 255]);
    assert.ok(pixels.every((v, i) => i % 4 !== 3 || v === 255));
    return pixels;
  }
  for (const y of [35, 44, 61, 71, 86]) {
    assert.deepEqual(sample(y, -Math.PI, 0), sample(y, Math.PI, 0));
    for (const yaw of [0, 1.6, 3.14, 4.7]) sample(y, yaw, -1.565);
  }
});
