// Sample the sandbox volume in world metres. This test does not model
// aerodynamic turn radii. A linked sample is a candidate route, not a flight.
import { makeConfig } from '../source/src/regions/atlas.js';
import { forestField, boughs, vaultY } from '../source/src/regions/caverns.js';
import { journey } from '../source/src/regions/journey.js';
const seed = Number(process.argv[2] ?? 41731);
const config = makeConfig(seed, { version: 2, cities: true, caverns: true });
const field = forestField(seed),
  { nearby, groups } = boughs(config);
const clearance = 18,
  spacing = 52;
function free(x, y, z) {
  for (const [a, b] of nearby(x, z)) {
    const u = b[0] - a[0],
      v = b[1] - a[1],
      w = b[2] - a[2];
    const dx = x - a[0],
      dy = y - a[1],
      dz = z - a[2];
    const t = Math.max(0, Math.min(1, (dx * u + dy * v + dz * w) / (u * u + v * v + w * w)));
    if (
      (dx - t * u) ** 2 + (dy - t * v) ** 2 + (dz - t * w) ** 2 <
      (a[3] + t * (b[3] - a[3]) + clearance) ** 2
    )
      return false;
  }
  return true;
}
function open(x, y, z) {
  return field.sample(x, y, z).open > 15 && free(x, y, z);
}
const m = Math.floor(5000 / spacing),
  n = 2 * m + 3,
  stride = n * n;
const pending = [0],
  visited = new Set([0]),
  hit = new Set();
const rooms = field.chambers.map(
  ([x, y, z]) =>
    Math.round(x / spacing) + Math.round((y - vaultY) / spacing) * n + Math.round(z / spacing) * stride,
);
const dirs = [
  [1, 0, 0],
  [-1, 0, 0],
  [0, 1, 0],
  [0, -1, 0],
  [0, 0, 1],
  [0, 0, -1],
];
for (const id of pending) {
  if (rooms.includes(id)) hit.add(rooms.indexOf(id));
  const z = Math.round(id / stride),
    y = Math.round((id - z * stride) / n),
    x = id - z * stride - y * n;
  for (const [dx, dy, dz] of dirs) {
    const key = id + dx + n * dy + stride * dz;
    if (visited.has(key)) continue;
    const a = x + dx,
      b = y + dy,
      c = z + dz;
    if (Math.max(Math.abs(a), Math.abs(b), Math.abs(c)) > m) continue;
    const X = a * spacing,
      Y = vaultY + b * spacing,
      Z = c * spacing;
    if (!open(X, Y, Z)) {
      visited.add(key);
      continue;
    }
    // Check the edge too. A blocked edge can still be bypassed by a turn.
    if (
      ![0.25, 0.5, 0.75].every((t) => free(X - spacing * t * dx, Y - spacing * t * dy, Z - spacing * t * dz))
    )
      continue;
    visited.add(key);
    pending.push(key);
  }
}
function span(axis) {
  let total = 0;
  for (const dir of [1, -1]) {
    const p = [0, vaultY, 0];
    while (field.sample(...p).open > 0 && total < 10000) {
      p[axis] += dir;
      total++;
    }
  }
  return total;
}
const game = journey(config);
let continuous = true;
for (let i = 0; i < 12600; i++) {
  game.step({ space: true, jump: i === 0 }, 1 / 60);
  if (i > 15 && (!game.s.p.gliding || game.s.p.grounded)) continuous = false;
}
const { p } = game.s;
const report = {
  seed,
  layout: 'Confluence',
  volumeSideM: 10000,
  spacingM: spacing,
  woodMarginM: clearance,
  testedPoints: visited.size,
  connectedPoints: pending.length,
  reachableRooms: hit.size,
  totalRooms: rooms.length,
  missedRooms: rooms.map((_, i) => i).filter((i) => !hit.has(i)),
  mainFormations: groups.filter((g) => g.x === undefined).length,
  axialOpeningM: { length: span(2), height: span(1) },
  flight: {
    seconds: 210,
    continuous,
    displacementM: Math.round(Math.hypot(p.x, 2016 - p.z)),
    depthM: Math.round(96 - p.y),
  },
};
console.log(JSON.stringify(report, null, 2));
if (hit.size !== rooms.length || !continuous || report.flight.displacementM < 3000) process.exitCode = 1;
