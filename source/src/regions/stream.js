import {detailAt} from './structure.js';
// A region site owns its features at every level of detail. Octree nodes
// partition the search only. They never create a second drawable owner.
import { prepareBoxFrustum } from 'nexusengine/domains/render/visibility';
import { STEP, HEIGHT, TOP } from './atlas.js';

const ROOT = 8,
  RANGE = 390;
const LIMITS = [2, 8, 32];
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const sq = (v) => v * v;
const key = (i, j, k) => i + ':' + j + ':' + k;

// Infinite-far, camera-relative clip matrix. The independent residency sphere
// caps work. Keep the projection in doubles even at distant signed roots.
export function viewOf(camera, p) {
  const { yaw = 0, pitch = 0, fov = 78, aspect = 16 / 9, position = [p.x, p.y, p.z] } = camera;
  const [x, y, z] = position;
  if (![x, y, z, yaw, pitch, fov, aspect].every(Number.isFinite) || aspect <= 0 || fov <= 0 || fov >= 180)
    throw new RangeError('Invalid region camera');
  const sy = Math.sin(yaw),
    cy = Math.cos(yaw),
    sp = Math.sin(pitch),
    cp = Math.cos(pitch);
  const fx = -sy * cp,
    fy = sp,
    fz = -cy * cp;
  const v = 1 / Math.tan((fov * Math.PI) / 360),
    h = v / aspect;
  const intersects = prepareBoxFrustum([
    h * cy,
    v * sy * sp,
    fx,
    fx,
    0,
    v * cp,
    fy,
    fy,
    -h * sy,
    v * cy * sp,
    fz,
    fz,
    0,
    0,
    -0.02,
    0,
  ]);
  const bounds = { min: [0, 0, 0], max: [0, 0, 0] };
  return {
    x,
    y,
    z,
    fx,
    fy,
    fz,
    zoom: clamp(v * 0.81, 0.75, 1.5),
    visible(dx, dy, dz, width, height) {
      bounds.min[0] = dx - width;
      bounds.min[1] = dy - height;
      bounds.min[2] = dz - width;
      bounds.max[0] = dx + width;
      bounds.max[1] = dy + height;
      bounds.max[2] = dz + width;
      return intersects(bounds);
    },
  };
}

// Swept cell bounds include deck jitter and a margin at bridge seams.
// Test the same segment against parents and leaves, even behind the eye.
function flightPath(p, latency) {
  const { vx = 0, vy = 0, vz = 0 } = p;
  const speed = Math.hypot(vx, vy, vz);
  if (!Number.isFinite(speed)) throw new RangeError('Invalid region velocity');
  const reach = Math.min(280, speed * latency + (speed * speed) / (2 * 12));
  const scale = speed ? reach / speed : 0;
  const dx = vx * scale,
    dy = vy * scale,
    dz = vz * scale;
  return {
    reach,
    touches(x, y, z, w, h) {
      let near = 0,
        far = 1;
      if (dx) {
        near = Math.max(near, (dx > 0 ? x - w : x + w) / dx);
        far = Math.min(far, (dx > 0 ? x + w : x - w) / dx);
      } else if (Math.abs(x) > w) return false;
      if (dy) {
        near = Math.max(near, (dy > 0 ? y - h : y + h) / dy);
        far = Math.min(far, (dy > 0 ? y + h : y - h) / dy);
      } else if (Math.abs(y) > h) return false;
      if (dz) {
        near = Math.max(near, (dz > 0 ? z - w : z + w) / dz);
        far = Math.min(far, (dz > 0 ? z + w : z - w) / dz);
      } else if (Math.abs(z) > w) return false;
      return near <= far;
    },
  };
}

// A ground-velocity track already includes present wind. Only add forecast
// changes, plus an arc corresponding to the pilot's current bank.
export function corridor(p, latency, windChange) {
  const centre=flightPath(p,latency);
  if(!p.gliding || !windChange) return centre;
  const turn=clamp((p.bank||0)*(.4+latency),-.8,.8);
  const c=Math.cos(turn), s=Math.sin(turn);
  const arc=flightPath({vx:p.vx*c-p.vz*s+windChange.x, vy:p.vy+windChange.y,
    vz:p.vz*c+p.vx*s+windChange.z},latency);
  return {reach:Math.max(centre.reach,arc.reach),touches:(x,y,z,w,h)=>centre.touches(x,y,z,w,h)||arc.touches(x,y,z,w,h)};
}

function select(p, view, flight, previous) {
  const candidates = [];
  let roots = 0,
    visited = 0,
    culled = 0;
  const py = Math.min(p.y, TOP);
  const pi = Math.round(p.x / STEP),
    pj = Math.round((py - TOP) / HEIGHT),
    pk = Math.round(p.z / STEP);
  function visit(i, j, k, size) {
    visited++;
    const half = (size - 1) * 0.5;
    const x = (i + half) * STEP,
      y = TOP + (j + half) * HEIGHT,
      z = (k + half) * STEP;
    const dx = x - p.x,
      dy = y - py,
      dz = z - p.z;
    const w = half * STEP,
      h = half * HEIGHT;
    const nearestSq =
      sq(Math.max(0, Math.abs(dx) - w)) +
      sq(Math.max(0, Math.abs(dy) - h)) +
      sq(Math.max(0, Math.abs(dz) - w));
    if (nearestSq > RANGE * RANGE) {
      culled++;
      return;
    }

    const cx = x - view.x,
      cy = y - view.y,
      cz = z - view.z;
    const visible = view.visible(cx, cy, cz, w + 72, h + 90);
    const path = flight.touches(dx, dy, dz, w + STEP / 2 + 9, h + HEIGHT / 2 + 8);
    // The column below remains present through a camera reversal.
    const below = pi >= i && pi < i + size && pk >= k && pk < k + size && j < pj && j + size > pj - 4;
    if (!visible && !path && !below && nearestSq > 150 * 150) {
      culled++;
      return;
    }
    if (size > 1) {
      const s = size / 2;
      for (let octant = 0; octant < 8; octant++)
        visit(i + (octant & 1) * s, j + ((octant >> 1) & 1) * s, k + (octant >> 2) * s, s);
      return;
    }

    const id = key(i, j, k),
      prior = previous.get(id)?.lod;
    const current = i === pi && j === pj && k === pk;
    const range = Math.sqrt(nearestSq);
    const depth = cx * view.fx + cy * view.fy + cz * view.fz;
    const facing = depth / Math.max(1, Math.hypot(cx, cy, cz));
    const projected = range / view.zoom;
    // Hysteresis on both projected size and admission at a full budget.
    const tier=detailAt(projected);
    const hero = current || tier<2 || range < (prior === 0 ? 78 : 64);
    const middle = tier<=3 || (prior<=1 && projected<192);
    const score = Math.min(tier,5)*2 + range * (1 - 0.32 * facing) + (visible ? 0 : 100) - (path ? 85 : 0) - (below ? 28 : 0);
    candidates.push({ id, i, j, k, prior, current, hero, middle, score, range, path, below });
  }

  // Signed floor division, including the upper layer in the last vertical
  // root [-7,0]. Never walk roots between the old and new positions.
  const root = (n) => Math.floor(n / ROOT) * ROOT;
  const startI = root((p.x - RANGE) / STEP),
    endI = root((p.x + RANGE) / STEP);
  const startJ = root((py - TOP - RANGE) / HEIGHT - 1) + 1;
  const endJ = Math.min(1 - ROOT, root((py - TOP + RANGE) / HEIGHT - 1) + 1);
  const startK = root((p.z - RANGE) / STEP),
    endK = root((p.z + RANGE) / STEP);
  for (let i = startI; i <= endI; i += ROOT)
    for (let j = startJ; j <= endJ; j += ROOT)
      for (let k = startK; k <= endK; k += ROOT) {
        roots++;
        visit(i, j, k, ROOT);
      }

  const counts = [0, 0, 0],
    selected = [];
  function admit(lod, eligible, rank) {
    const pool = candidates.filter((c) => c.lod === undefined && eligible(c));
    for (const c of pool) c.rank = rank(c) - (c.prior <= lod ? 16 : 0);
    pool.sort((a, b) => a.rank - b.rank);
    for (const c of pool.slice(0, LIMITS[lod])) {
      c.lod = lod;
      selected.push(c);
      counts[lod]++;
    }
  }
  admit(
    0,
    (c) => c.hero,
    (c) => (c.current ? -1000 : c.range),
  );
  admit(
    1,
    (c) => c.middle,
    (c) => c.score,
  );
  admit(
    2,
    () => true,
    (c) => c.score - (c.path || c.below || c.range < 127 ? 500 : 0),
  );
  selected.sort(
    (a, b) =>
      b.current - a.current ||
      a.lod - b.lod ||
      b.path - a.path ||
      a.score - b.score ||
      a.id.localeCompare(b.id),
  );
  return {
    selected,
    stats: {
      roots,
      visited,
      culled,
      candidates: candidates.length,
      lodCounts: counts,
      resident: selected.length,
      prefetchMeters: flight.reach,
      reserved: selected.filter((c) => c.path).length,
    },
  };
}

/**
 * One stream per immutable recipe. update returns desired {site,lod,distance}
 * entries, current first. The renderer retains each site's existing mesh until
 * its replacement is ready. observeLoad accepts request-to-ready milliseconds.
 */
export function createStream(config, siteAt) {
  if (!config || typeof siteAt !== 'function') throw new TypeError('Region stream needs a recipe and siteAt');
  let previous = new Map(),
    latency = 0.25,
    stats = { resident: 0, lodCounts: [0, 0, 0] };
  return {
    observeLoad(ms) {
      if (!Number.isFinite(ms) || ms < 0) throw new RangeError('Invalid region load duration');
      latency = 0.8 * latency + 0.2 * clamp(ms / 1000, 0.016, 2);
    },
    update(p, camera = {}, windChange) {
      if (
        ![p?.x, p?.y, p?.z].every((n) => Number.isFinite(n) && Math.abs(n) < Number.MAX_SAFE_INTEGER - 2048)
      )
        throw new RangeError('Invalid region position');
      const next = select(p, viewOf(camera, p), corridor(p, latency,windChange), previous);
      const pending = new Map();
      let generated = 0;
      for (const { id, i, j, k, lod } of next.selected) {
        let site = previous.get(id)?.site;
        if (!site) {
          site = siteAt(config, i, j, k);
          generated++;
          if (site?.id !== id || ![site.x, site.y, site.z].every(Number.isFinite))
            throw new Error('Invalid region owner ' + id);
        }
        pending.set(id, { site, lod, distance: Math.hypot(site.x - p.x, site.y - p.y, site.z - p.z) });
      }
      // Publish only complete plans. Failed site generation leaves the last
      // complete snapshot and its owner references intact.
      stats = { ...next.stats, current: next.selected[0].id, generated, latencyMs: latency * 1000 };
      previous = pending;
      return [...pending.values()];
    },
    stats: () => ({ ...stats, lodCounts: stats.lodCounts.slice() }),
  };
}
