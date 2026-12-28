import { Joinery, tint, cos, sin, tau, brass, cedar, glow, hemp } from './village-mesh.js';
import { boughs, forestField, flightLevel, ledge } from './caverns.js';

const cross = ([a, b, c], [x, y, z]) => [b * z - c * y, c * x - a * z, a * y - b * x];
const norm = (p) => {
  const d = Math.hypot(...p) || 1;
  return p.map((v) => v / d);
};
const bark = tint(0x634436, 25),
  moss = tint(0x688533, 26),
  vine = tint(0x456833, 27),
  blue = tint(0x5bffe4, 28),
  gold = tint(0xffcd6a, 28),
  cap = tint(0x1a7883, 29);
const greens = [0x356848, 0x518235, 0x719338, 0x205b43, 0x94ac43].map((x) => tint(x, 30));

// Sweep lobed rings in a transported frame. Use radial normals on the
// continuous wood, retaining sharp silhouettes on moss and shelf lips.
export function sweep(m, path, phase, n, trunk=false) {
  let frame = [0, 0, 1],
    last;

  path.forEach(([x, y, z, r], i) => {
    const a = path[Math.max(0, i - 1)],
      b = path[Math.min(path.length - 1, i + 1)];
    const tangent = trunk?[0,1,0]:norm([b[0] - a[0], b[1] - a[1], b[2] - a[2]]);
    const v = norm(cross(tangent, frame));
    frame = cross(v, tangent);
    const ring = [];
    for (let k = 0; k < n; k++) {
      const angle = (k * tau) / n,
        station=trunk?y/18:i,
        f = angle * 5 + station * 0.56 + phase;
      const d = frame.map((c, j) => c * cos(angle) + v[j] * sin(angle));
      const w = r * (1 + 0.086 * sin(f) + 0.064 * cos(angle * 3 - station * 0.38));
      ring.push([x + w * d[0], y + w * d[1], z + w * d[2], d]);
    }
    if (last)
      for (let k = 0; k < n; k++) {
        const j = (k + 1) % n,
          p = last[k],
          q = last[j],
          u = ring[k],
          w = ring[j];
        const color = (p[3][1] + w[3][1]) * 0.5 > 0.5 + 0.19 * sin(k + i) ? moss : bark;
        const start = m.used;
        m.quad(p, q, w, u, color);
        if (m.used === start + 60) [p, q, w, p, w, u].forEach((a, j) => m.data.set(a[3], start + 10 * j + 3));
      }
    last = ring;
  });
}

// Whorls of drooping fronds, budding crowns and bioluminescent shelf colonies.
export function crown(m, x, y, z, r, paint, phase) {
  let left, lower;
  const start = m.used;
  for (let k = 0; k <= 8; k++) {
    const a = (k * tau) / 8 + phase,
      w = r * (1 + 0.18 * sin(3 * a + phase));
    const p = [x + w * cos(a), y + r * 0.2 * sin(3 * a), z + w * sin(a)];
    const b = [x + 0.71 * w * cos(a), y - r * (0.41 + 0.22 * cos(2 * a)), z + 0.71 * w * sin(a)];
    if (k) {
      m.tri([x + r * 0.12, y + r * 0.62, z], p, left, paint);
      m.quad(left, p, b, lower, paint);
      m.tri(lower, b, [x, y - r * 0.73, z], paint);
    }
    left = p;
    lower = b;
  }
  for (let i = start; i < m.used; i += 10) {
    const u = m.data[i] - x,
      v = 1.65 * (m.data[i + 1] - y),
      w = m.data[i + 2] - z;
    const d = Math.hypot(u, v, w) || 1;
    m.data[i + 3] = u / d;
    m.data[i + 4] = v / d;
    m.data[i + 5] = w / d;
  }
}
function hanging(m, x, y, z, length, r, rand) {
  let p = [x, y, z];
  for (let i = 1; i <= 7; i++) {
    const f = i / 7,
      width = r * (1 - 0.94 * f);
    const q = [
      x + length * 0.034 * sin(5 * f + z) * f,
      y - f * length,
      z + length * 0.033 * cos(5 * f + x) * f,
    ];
    if (Math.abs(q[0]) < 70 && q[1] < flightLevel(q[2]) + 62) break;
    const s = width + r * 0.135;
    m.quad(
      [p[0] - s, p[1], p[2]],
      [p[0] + s, p[1], p[2]],
      [q[0] + width, q[1], q[2]],
      [q[0] - width, q[1], q[2]],
      vine,
    );
    if (i > 1 && i % 2) {
      const a = i * 2.4 + z,
        h = width * 3 + 2;
      m.tri(p, [p[0] + h * cos(a), p[1] - h, p[2] + h * sin(a)], q, greens[i % 5]);
      if (rand() < 0.16)
        m.post(q[0], q[2], q[1], q[1] - width * 3, width * 0.8, rand() < 0.4 ? gold : blue, 4, 0.1);
    }
    p = q;
  }
}
function overlook(m) {
  const { y, z } = ledge;
  for (let i = 0; i < 35; i++)
    m.box(0, y - 0.19, z - 4.6 + i * 0.8, 8, 0.38, 0.77, i % 3 ? cedar : tint(0x89502f, 7));
  for (const s of [-1, 1]) {
    const x = 3.77 * s;
    m.rod([x, y - 0.45, z - 5], [x, y - 0.45, z + 23], 0.31, bark, 7);
    for (let i = 0; i < 6; i++) {
      const a = z - 4.5 + i * 5;
      m.post(x, a, y, y + 1.5, 0.15, cedar);
      m.post(x, a, y + 1.33, y + 1.54, 0.2, brass);
      m.post(x, a, y + 1.54, y + 2, 0.16, glow, 6, 0.13, true);
      m.post(x, a, y + 2, y + 2.2, 0.24, brass, 6, 0.03, true);
      if (i < 5) m.rod([x, y + 1, a], [x, y + 1, a + 5], 0.065, hemp);
    }
    m.rod([x, y - 0.42, z - 4], [0, y - 16, z + 23], 0.54, bark);
  }
}
export function archMesh(config, row, lod = 0) {
  const { rand: random } = forestField(config.seed);
  const group = boughs(config).groups[row],
    m = new Joinery(12288);
  let index = 202;
  const rand = () => random(row, ++index);
  if (row === 1) overlook(m);
  for (const [id, { kind, path }] of group.paths.entries()) {
    index = 50000 * (id + 1);
    if (kind === 'fork') {
      const start = m.used;
      sweep(m, path, rand() * tau, lod ? 7 : 14);
      for (let i = start; i < m.used; i += 10) m.data[i + 8] = 36;
      continue;
    }
    if (kind === 'root') {
      sweep(m, path, rand() * tau, [7,5,3][lod]);
      if (!lod)
        for (let k = 6; k < Math.min(path.length,28); k += 3) {
          const [x, y, z, r] = path[k];
          for (let j = 0; j < 4; j++)
            hanging(
              m,
              x + r * (rand() - 0.5),
              y,
              z + r * (rand() - 0.5),
              r * (0.8 + rand() * 4),
              0.8 + rand(),
              rand,
            );
        }
      continue;
    }
    const sparse = lod === 2 && kind !== 'launch';
    sweep(m, path, rand() * tau, [12, 9, 7][lod]);
    if (sparse) continue;
    for (let i = 1; i < path.length; i++) {
      const [x, y, z, r] = path[i];
      if (kind === 'launch' && i <= 2) continue;
      if (i % 2 && kind !== 'arch') continue;
      index = 202 + (id + 1) * 50000 + i * 1000;
      const arch = kind === 'arch',
        roof = kind === 'roof',
        a = rand() * tau;
      if (!roof && (!arch || rand() < 0.45)) {
        const w = r * (0.51 + 0.51 * rand()),
          h = y + r * 0.69;
        for (let j = 0; j < (lod ? 2 : 4); j++) {
          const t = j * 2.4 + a;
          const X = x + w * 0.55 * cos(t),
            Y = h + rand() * w * 0.29,
            Z = z + w * 0.55 * sin(t);
          const size = w * (0.48 + rand() * 0.43);
          const green = greens[Math.floor(rand() * 5)];
          if (Math.hypot(X, Y - flightLevel(Z) - 16) < size * 1.37 + 65) continue;
          crown(m, X, Y, Z, size, green, t);
          if (!lod && arch)
            for (let k = 0; k < 4; k++) {
              const phi = t + 1.62 * k;
              crown(
                m,
                X + 0.68 * size * cos(phi),
                Y + size * 0.21,
                Z + 0.68 * size * sin(phi),
                size * 0.45,
                greens[(j + k) % 5],
                phi,
              );
            }
        }
      }
      index += 500 - (index % 500);
      if ((roof || arch) && rand() < 0.73) {
        const len = 78 + rand() ** 2 * (roof ? 518 : 320);
        for (let j = 0; j < (lod ? 2 : 4); j++) {
          hanging(
            m,
            x + (rand() - 0.5) * r,
            y - r * 0.57,
            z + (rand() - 0.5) * r,
            len * (0.38 + rand() * 0.73),
            rand() * 4 + 1.1,
            rand,
          );
        }
      }
      index = (id + 1) * 50000 + i * 1000 + 850;
      if (arch && rand() < 0.43) {
        for (let j = 0; j < 3; j++) {
          const t = a + j * 0.39,
            X = x + r * cos(t) * 0.89,
            Z = z + r * sin(t) * 0.89;
          const h = y - j * r * 0.15,
            w = r * (0.12 + rand() * 0.23);
          m.post(X, Z, h - w * 0.19, h, w * 0.32, cap, 7, w);
          m.post(X, Z, h, h + w * 0.046, w, blue, 7, w * 0.97);
          m.post(X, Z, h + w * 0.046, h + w * 0.24, w * 0.97, cap, 7, w * 0.31, true);
        }
      }
    }
  }
  return m.finish();
}
