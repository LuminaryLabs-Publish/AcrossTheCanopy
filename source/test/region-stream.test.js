import test from 'node:test';
import assert from 'node:assert/strict';
import { makeConfig, siteAt, nearestSite, STEP, TOP, HEIGHT } from '../src/regions/atlas.js';
import { createStream } from '../src/regions/stream.js';

const recipe = makeConfig(321);
const origin = { x: 0, y: TOP, z: 0 };
const ids = (rows) => rows.map((r) => r.site.id);
const detail = (rows, id) => rows.find((r) => r.site.id === id)?.lod;

function verify(stream, p, view) {
  const rows = stream.update(p, view);
  const stats = stream.stats();
  assert.equal(rows[0].site.id, nearestSite(recipe, p.x, p.y, p.z).id);
  assert.equal(rows[0].lod, 0);
  assert.equal(new Set(ids(rows)).size, rows.length);
  assert.equal(stats.resident, rows.length);
  assert.ok(stats.roots <= 12 && stats.visited <= stats.roots * 585 && stats.culled > 0);
  for (const [lod, limit] of [2, 8, 32].entries()) {
    assert.equal(stats.lodCounts[lod], rows.filter((item) => item.lod === lod).length);
    assert.ok(stats.lodCounts[lod] <= limit);
  }
  return rows;
}

test('signed corners pin each touching owner once and remain bounded after eviction', () => {
  const s = createStream(recipe, siteAt);
  const initial = verify(s, origin, {})[0].site;
  for (const i of [-9, -1, 7, 2 ** 32 + 7]) {
    const p = { x: (i + 0.5) * STEP, y: TOP - 7.5 * HEIGHT, z: -0.5 * STEP };
    const rows = verify(s, p, { pitch: Math.PI / 2 });
    for (const x of [i, i + 1])
      for (const y of [-8, -7]) for (const z of [-1, 0]) assert.ok(ids(rows).includes([x, y, z].join(':')));
  }
  for (let t = 1; t <= 64; t++)
    verify(s, { x: -16 * t * STEP, y: TOP - t * HEIGHT, z: 12 * t * STEP, vx: -190, vz: 160 }, { yaw: t });
  const back = verify(s, origin, {})[0].site;
  assert.notEqual(back, initial);
  assert.deepEqual(back, initial);
});

test('downward forest survives reversals and the reserve leads a dive behind the camera', () => {
  const s = createStream(recipe, siteAt);
  for (const sign of [-1, 1])
    for (let t = 0; t < 28; t++) {
      const j = sign < 0 ? -t : t - 28;
      const p = { ...origin, y: TOP + j * HEIGHT, vy: sign * 150 };
      const rows = verify(s, p, { pitch: (-sign * Math.PI) / 2 });
      for (let n = 1; n <= 4; n++) {
        assert.ok(ids(rows).includes('0:' + (j - n) + ':0'));
        if (j + n * sign <= 0) assert.ok(ids(rows).includes('0:' + (j + n * sign) + ':0'));
      }
      assert.ok(s.stats().reserved >= 2);
    }
});

test('LOD retention prevents thrashing. Crossing a seam keeps both decks detailed', () => {
  const s = createStream(recipe, siteAt);
  const at = (x) => s.update({ ...origin, x }, { yaw: 0 });
  assert.equal(detail(at(40), '1:0:0'), 1);
  assert.equal(detail(at(49), '1:0:0'), 0);
  for (const x of [47, 49, 55.9, 56.1, 55.9, 56.1, 65]) {
    const rows = at(x);
    assert.equal(detail(rows, '1:0:0'), 0);
    assert.equal(detail(rows, '0:0:0'), 0);
  }
  assert.notEqual(detail(at(81), '0:0:0'), 0);
});

test('frustum responds to the view while flight reserve uses measured latency and velocity', () => {
  const s = createStream(recipe, siteAt);
  const first = verify(s, origin, {});
  assert.ok(ids(first).includes('0:0:-3'));
  assert.ok(!ids(first).includes('0:0:3'));
  assert.deepEqual(s.update(origin, {}), first);
  assert.equal(s.stats().generated, 0);
  assert.ok(ids(s.update(origin, { yaw: Math.PI })).includes('0:0:3'));
  const moving = { ...origin, vx: 52 };
  s.update(moving, { yaw: Math.PI / 2 });
  const reach = s.stats().prefetchMeters;
  for (let t = 0; t < 15; t++) s.observeLoad(1500);
  const after = s.update(moving, { yaw: Math.PI / 2 });
  assert.ok(s.stats().prefetchMeters > reach);
  assert.ok(ids(after).includes('2:0:0'));
});

test('a failed plan does not evict the last complete level or accept bad coordinates', () => {
  const s = createStream(recipe, (cfg, i, j, k) => (i > 99 ? null : siteAt(cfg, i, j, k)));
  const complete = s.update(origin);
  const before = s.stats();
  assert.throws(() => s.update({ ...origin, x: 200 * STEP }), /owner/);
  assert.throws(() => s.update({ ...origin, z: NaN }), RangeError);
  assert.throws(() => s.update(origin, { fov: 180 }), RangeError);
  assert.deepEqual(s.stats(), before);
  assert.deepEqual(s.update(origin), complete);
  assert.equal(s.stats().generated, 0);
});
