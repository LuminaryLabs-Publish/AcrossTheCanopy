// Run with Node 22+ and an external report directory. All five passes use the
// same 8 x 32 x 32 roster. No retries or replacement samples.
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { writeFileSync, mkdirSync, mkdtempSync, cpSync, rmSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { profiles, makeConfig, siteAt } from '../source/src/regions/atlas.js';
import { growStand } from '../source/src/regions/growth.js';
import { timber } from '../source/src/regions/timber.js';
import { structuralForm, auditGrowth, routeForm } from '../source/src/regions/growth-audit.js';

const digest = (x) => createHash('sha256').update(x).digest('hex');
const addresses = Array.from({ length: 32 }, (_, n) => [
  (n % 4) - 2,
  -Math.floor(n / 16),
  ((n >> 2) % 4) - 2,
]);
const seeds = Array.from({ length: 32 }, (_, i) => 41731 + 73471 * i);
const contexts = profiles.slice(0, 8).map(([name], index) => ({ name, index }));
const trials = contexts.flatMap(({ index }) =>
  seeds.flatMap((seed) => {
    const config = makeConfig(seed, { weights: profiles.map((_, i) => +(index === i)) });
    return addresses.map((coords) => ({ config, coords, index }));
  }),
);
function sample(i) {
  const { config, coords, index } = trials[i];
  const site = siteAt(config, ...coords);
  if (site.profile !== index + 1) throw new Error('Mismatched profile');
  return [site, growStand(site)];
}

// Two independent side views, 32 x 32 occupancy. Distances are exact Hamming
// distances on masks. Review drawings retain unquantized axis locations.
function project(stand, draw) {
  for (const t of stand.trees) {
    for (const axis of [t, ...t.branches]) {
      for (let view = 0; view < 2; view++)
        draw(
          view,
          axis.path.map((p) => [((p[view * 2] + 52) * 32) / 104, ((105 - p[1]) * 32) / 240, p[3]]),
        );
    }
  }
}
function silhouette(stand) {
  const mask = new Int32Array(64);
  project(stand, (view, path) => {
    for (let k = 1; k < path.length; ++k) {
      const [x, y, r] = path[k - 1],
        dx = path[k][0] - x,
        dy = path[k][1] - y;
      const n = Math.ceil(Math.max(Math.abs(dx), Math.abs(dy)) * 2);
      for (let j = 0; j <= n; ++j) {
        const row = Math.floor(y + (dy * j) / n);
        if (row < 0 || row > 31) continue;
        const a = Math.floor(x + (dx * j) / n),
          width = Math.floor(r / 3.25);
        mask[row + view * 32] |= ((1 << (2 * width + 1)) - 1) << Math.max(0, a - width);
      }
    }
  });
  return mask;
}
function nearest(rows) {
  const pairs = [];
  let limit = Infinity;
  for (let i = 0; i < rows.length; i++)
    for (let j = 0; j < i; j++) {
      const a = rows[i],
        b = rows[j];
      if (a.form === b.form) continue;
      let d = 0;
      for (let k = 0; k < 64 && d < limit; k++) {
        let bits = a.mask[k] ^ b.mask[k];
        bits -= (bits >>> 1) & 0x55555555;
        bits = (bits & 0x33333333) + ((bits >>> 2) & 0x33333333);
        d += (((bits + (bits >>> 4)) & 0x0f0f0f0f) * 0x01010101) >>> 24;
      }
      if (d >= limit) continue;
      pairs.push({ a: a.i, b: b.i, distance: d });
      pairs.sort((a, b) => a.distance - b.distance);
      if (pairs.length > 8) pairs.pop();
      if (pairs.length === 8) limit = pairs.at(-1).distance;
    }
  return pairs;
}
function review(ids, filename) {
  const parts = [];
  ids.forEach((i, k) => {
    const [, stand] = sample(i);
    const x = (k % 4) * 278,
      y = Math.floor(k / 4) * 198;
    parts.push(`<g transform="translate(${x} ${y})"><text x="7" y="17">#${i}</text>`);
    project(stand, (v, path) => {
      const d = path
        .map((p) => (p[0] * 3.65 + v * 137 + 8).toFixed(1) + ',' + (p[1] * 5.3 + 20).toFixed(1))
        .join(' ');
      parts.push(`<polyline points="${d}" stroke-width="${Math.max(0.7, path[0][2] * 0.9)}"/>`);
    });
    parts.push('</g>');
  });
  writeFileSync(
    filename,
    `<svg xmlns="http://www.w3.org/2000/svg" width="1112" height="${198 * Math.ceil(ids.length / 4)}">
  <rect width="100%" height="100%" fill="white"/><g stroke="#254835" fill="none" font-family="DejaVu Sans" font-size="13">${parts.join('')}</g></svg>`,
  );
}

function pass(mode) {
  const order = trials.map((_, i) => i);
  if (mode === 'reverse') order.reverse();
  if (mode === 'shuffled') {
    let r = 7919;
    for (let i = order.length - 1; i > 0; i--) {
      r = Math.imul(r, 16807) >>> 0;
      const j = r % (i + 1);
      [order[i], order[j]] = [order[j], order[i]];
    }
  }
  const rows = [],
    checks = [];
  for (const i of order) {
    const [site, stand] = sample(i);
    if (mode === 'low') {
      const mesh = timber(site, stand, 2);
      if (!mesh.length || mesh.length % 30 || !mesh.every(Number.isFinite))
        throw new Error('Invalid low-detail mesh ' + i);
    }
    const errors = auditGrowth(stand);
    const form = errors.length ? null : digest(structuralForm(stand));
    const route = routeForm(stand);
    const rejected = {};
    for (const { reason } of stand.rejected) rejected[reason] = (rejected[reason] || 0) + 1;
    const reason = errors[0] || (!route.children ? 'no rooted cohort' : null);
    checks[i] = digest(JSON.stringify([form, route, errors, rejected, reason]));
    if (mode === 'baseline')
      rows[i] = {
        i,
        context: site.profile,
        seed: trials[i].config.seed,
        site: site.id,
        reason,
        errors,
        rejected,
        form,
        route,
        trees: stand.trees.length,
        axes: stand.trees.reduce((s, t) => s + t.branches.length + 1, 0),
        mask: silhouette(stand),
      };
  }
  return { rows, hash: digest(checks.join('')) };
}

function freshRun(dir) {
  const tmp = mkdtempSync(join(dir, 'isolated-'));
  try {
    const root = fileURLToPath(new URL('../', import.meta.url));
    for (const file of [
      'scripts/region-census.mjs',
      'source/package.json',
      ...['atlas', 'growth', 'growth-audit', 'timber', 'timber-wood'].map(
        (f) => 'source/src/regions/' + f + '.js',
      ),
    ])
      cpSync(join(root, file), join(tmp, file));
    const worker = spawnSync(process.execPath, ['scripts/region-census.mjs', '--worker'], {
      cwd: tmp,
      encoding: 'utf8',
      env: { HOME: tmp, TZ: 'UTC', LANG: 'C' },
    });
    if (worker.status !== 0) throw new Error(worker.stderr);
    return worker.stdout.trim();
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
}

function census(dir) {
  mkdirSync(dir, { recursive: true });
  const { rows, hash } = pass('baseline');
  writeFileSync(
    join(dir, 'attempts.jsonl'),
    rows.map(({ mask, ...row }) => JSON.stringify(row)).join('\n') + '\n',
  );
  const accepted = rows.filter((r) => !r.reason);
  // Conservatively credit at most one accepted graph per distinct travel
  // pattern. A quantized shape already seen cannot be credited twice either.
  function credited(group) {
    const shapes = new Set(),
      travel = new Set();
    for (const { form, route } of group) {
      const key = JSON.stringify(route);
      if (shapes.has(form) || travel.has(key)) continue;
      shapes.add(form);
      travel.add(key);
    }
    return shapes.size;
  }
  const summary = {
    day: 0,
    seeds,
    addresses,
    attempts: rows.length,
    accepted: accepted.length,
    distinct: credited(accepted),
    structural: new Set(accepted.map((r) => r.form)).size,
    rejected: rows.length - accepted.length,
    repeated: accepted.length - credited(accepted),
    invalid: rows.filter((r) => r.errors.length).length,
    digests: { baseline: hash },
    contexts: [],
  };
  for (const { index, name } of contexts) {
    const group = rows.filter((r) => r.context === index + 1),
      valid = group.filter((r) => !r.reason);
    const distinct = credited(valid),
      pairs = nearest(valid);
    const routes = new Map(),
      rejects = {},
      failures = {},
      outliers = new Set();
    for (const r of group) {
      for (const [k, v] of Object.entries(r.rejected)) rejects[k] = (rejects[k] || 0) + v;
      if (r.reason) {
        failures[r.reason] = (failures[r.reason] || 0) + 1;
        continue;
      }
      const key = JSON.stringify(r.route);
      routes.set(key, (routes.get(key) || 0) + 1);
    }
    for (const field of ['axes', 'trees']) {
      const sorted = valid.map((r) => r[field]).sort((a, b) => a - b);
      const q1 = sorted[Math.floor(sorted.length * 0.25)],
        q3 = sorted[Math.floor(sorted.length * 0.75)];
      const margin = Math.max(1, 1.5 * (q3 - q1));
      for (const row of valid) if (row[field] < q1 - margin || row[field] > q3 + margin) outliers.add(row.i);
    }
    const frequent = [...routes].sort((a, b) => b[1] - a[1])[0];
    const ids = [...pairs.flatMap((p) => [p.a, p.b]), ...outliers];
    review(ids, join(dir, 'context-' + (index + 1) + '.svg'));
    summary.contexts.push({
      name,
      attempts: group.length,
      accepted: valid.length,
      rejected: group.length - valid.length,
      failures,
      distinct,
      structural: new Set(valid.map((r) => r.form)).size,
      repeated: valid.length - distinct,
      seedlingRejections: rejects,
      routes: routes.size,
      mostFrequent: frequent && { route: JSON.parse(frequent[0]), count: frequent[1] },
      pairs,
      outliers: [...outliers],
    });
  }
  for (const mode of ['reverse', 'shuffled', 'low', 'fresh']) {
    summary.digests[mode] = mode === 'fresh' ? freshRun(dir) : pass(mode).hash;
    console.log(mode, summary.digests[mode]);
  }
  summary.numericalPass =
    summary.distinct >= 4096 &&
    !summary.invalid &&
    summary.contexts.every((c) => c.distinct >= 256) &&
    Object.values(summary.digests).every((h) => h === hash);
  writeFileSync(join(dir, 'summary.json'), JSON.stringify(summary, null, 2) + '\n');
  console.log(summary.distinct, 'distinct,', summary.invalid, 'invalid graphs');
  if (!summary.numericalPass) process.exitCode = 1;
}

if (process.argv[2] === '--worker') console.log(pass('fresh').hash);
else if (process.argv[2]) census(resolve(process.argv[2]));
else throw new Error('Supply a report directory outside the repository');
