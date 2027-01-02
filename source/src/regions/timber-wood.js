// Site-local sweeps. A fork removes a connected patch of bark and inherits
// its perimeter. Contacts (including rooted saplings) remain separate solids.
const tau = 2 * Math.PI;
const up = [0, 1, 0];
export const difference = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const offset = (p, d, t) => [p[0] + d[0] * t, p[1] + d[1] * t, p[2] + d[2] * t];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const distance = (p, q) => Math.sqrt((p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2 + (p[2] - q[2]) ** 2);
export const cross = (a, b) => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
export function unit(d) {
  const n = Math.sqrt(dot(d, d)) || 1;
  return [d[0] / n, d[1] / n, d[2] / n];
}
const clamp = (v, min, max) => Math.min(max, Math.max(min, v));
export const between = (p, q, t) => [...offset(p, difference(q, p), t), p[3] + (q[3] - p[3]) * t];

// Spend extra loops on long spans and at bends. Keep every control point.
function refine(path, step) {
  const out = [path[0]];
  for (let i = 1; i < path.length; i++) {
    const b = path[i - 1],
      c = path[i],
      a = path[i - 2] || b,
      d = path[i + 1] || c;
    const length = distance(b, c);
    const bend = 1 - dot(unit(difference(c, a)), unit(difference(d, b)));
    const n = clamp(Math.ceil(length / step + bend * 1.5), 1, 4);
    const m0 = length / (length + distance(a, b)),
      m1 = length / (length + distance(c, d));
    for (let j = 1; j < n; j++) {
      const t = j / n,
        s = 1 - t;
      out.push(
        b.map(
          (v, k) =>
            v + (c[k] - v) * t * t * (3 - 2 * t) + t * s * (s * m0 * (c[k] - a[k]) - t * m1 * (d[k] - v)),
        ),
      );
    }
    out.push(c);
  }
  return out;
}

// Project on the host's axis, accounting for changes of radius and lean.
function project(path, p) {
  let best = Infinity,
    station = 0,
    radius = 0,
    rx = 0,
    ry = 0,
    rz = 0;
  // Called for every bisection probe. Defer allocation to the winner.
  for (let i = 0; i < path.length - 1; i++) {
    const a = path[i],
      b = path[i + 1],
      dx = b[0] - a[0],
      dy = b[1] - a[1],
      dz = b[2] - a[2];
    const x = p[0] - a[0],
      y = p[1] - a[1],
      z = p[2] - a[2];
    const t = clamp((x * dx + y * dy + z * dz) / (dx * dx + dy * dy + dz * dz), 0, 1);
    const qx = x - dx * t,
      qy = y - dy * t,
      qz = z - dz * t,
      r2 = qx * qx + qy * qy + qz * qz;
    if (r2 < best) {
      best = r2;
      station = i + t;
      radius = a[3] + (b[3] - a[3]) * t;
      rx = qx;
      ry = qy;
      rz = qz;
    }
  }
  return { station, radius, radial: unit([rx, ry, rz]), depth: Math.sqrt(best) - radius };
}

// Trim the entire buried portion. Find both the crossing and the clearance
// station, so that a thick limb has room for a gradually tightening collar.
function emergence(host, path) {
  let crossing;
  for (let i = 1; i < path.length; i++) {
    const p = path[i - 1],
      q = path[i],
      last = i === path.length - 1;
    const end = project(host, q);
    if (end.depth < 0 && !last) continue;
    function bisect(margin) {
      let lo = 0,
        hi = 1;
      for (let n = 0; n < 9; n++) {
        const t = (lo + hi) / 2,
          x = between(p, q, t);
        if (project(host, x).depth < margin * x[3]) lo = t;
        else hi = t;
      }
      return between(p, q, hi);
    }
    crossing ||= project(host, bisect(0));
    if (end.depth < q[3] * 0.95 && !last) continue;
    let start = bisect(0.95);
    if (last && distance(start, q) < q[3] * 0.6) start = between(p, q, 0.65);
    const skip = !last && distance(start, q) < q[3] * 0.42 ? 1 : 0;
    return { crossing, path: [start, ...path.slice(i + skip)] };
  }
}

// Choose disjoint rectangular openings in the unrolled bark. A patch can
// straddle the UV seam. Only boundary vertices enter the collar.
function cut(host, { station, radial, radius }, r) {
  const { rings, path, holes } = host,
    n = rings[0].length;
  const row = clamp(Math.floor(station), 0, rings.length - 2);
  let best = -Infinity,
    side = 0;
  for (let j = 0; j < n; j++) {
    const score = dot(radial, unit(difference(rings[row][j], path[row])));
    if (score > best) {
      best = score;
      side = j;
    }
  }
  const index = (i, j) => i * n + ((j + n) % n);
  const at = (i, j) => rings[i][(j + n) % n];
  const width = clamp(Math.round((n * 2.6 * r) / (tau * radius)), 1, Math.floor(n * 0.32));
  const height = clamp(
    Math.round((2.45 * r) / distance(path[row], path[row + 1])),
    1,
    Math.min(3, path.length - 1),
  );
  for (let trial = 0; trial <= 1; trial++) {
    for (let di = -trial; di <= trial; di++)
      for (let dj = -trial; dj <= trial; dj++) {
        for (let h = height; h >= 1; h--)
          for (let w = width; w >= 1; w--) {
            const i = clamp(Math.round(station - h * 0.5) + di, 0, path.length - 1 - h);
            const j = side - Math.floor(w / 2) + dj;
            let free = true;
            for (let y = 0; y < h; y++)
              for (let x = 0; x < w; x++) if (holes.has(index(i + y, j + x))) free = false;
            if (!free) continue;
            for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) holes.add(index(i + y, j + x));
            const rim = [];
            for (let x = 0; x < w; x++) rim.push(at(i, j + x));
            for (let y = 0; y < h; y++) rim.push(at(i + y, j + w));
            for (let x = w; x > 0; x--) rim.push(at(i + h, j + x));
            for (let y = h; y > 0; y--) rim.push(at(i + y, j));
            return rim;
          }
      }
  }
  throw new RangeError('overcrowded timber junction');
}

function sweep(path, n, phase, material, fluting, rim, relief) {
  let u,
    v = 0;
  const rings = [],
    turns = Math.max(1, Math.round((tau * path[0][3]) / 12));
  const twist = relief ? (relief.grainTwist ?? 0.5) * 1.8 - 0.9 : 0;
  const knots = relief && n >= 12;
  const phaseShift = knots ? Math.sin(phase) : 0;
  if (relief) fluting *= 0.54 + 0.72 * (relief.fluting ?? 0.5);
  for (let i = 0; i < path.length; i++) {
    const p = path[i],
      t = i / (path.length - 1);
    const axis = unit(difference(path[i + 1] || p, path[i - 1] || p));
    // Transport the normal frame instead of resetting on steep segments.
    u ||= Math.abs(axis[1]) < 0.95 ? unit(cross(up, axis)) : [1, 0, 0];
    if (i === 0 && rim) u = unit(difference(rim[0], p));
    const b = unit(cross(axis, u));
    u = cross(b, axis);
    if (i) v += distance(path[i - 1], p) / 10;
    // Bark furrows spiral around the transported axis. At each old bud
    // the grain bends around a recessed centre and a raised callus.
    const grain = twist ? twist * (t + 0.07 * Math.sin(7 * t + phase)) : 0;
    const node = Math.round((v + phaseShift) / 3.6);
    const dy = v + phaseShift - node * 3.6;
    const bud = knots && Math.abs(dy) < 0.87;
    const ring = [];
    for (let j = 0; j < n; j++) {
      const a = (tau * j) / n,
        angle = a + phase + t * 0.86 + grain;
      const ridge =
        0.56 * Math.sin(angle * 5) + 0.33 * Math.cos(3 * angle + t * 5) + 0.3 * Math.sin(9 * a + v);
      let scar = 0,
        warp = 0;
      if (bud) {
        const arc = angle - 2.4 * node;
        const d = 9 * (1 - Math.cos(arc)) + dy * dy * 5;
        const mask = Math.max(0, 1 - d / 3);
        scar = mask * mask * (d * 2.9 - 0.75);
        warp = Math.sin(arc) * mask * 0.44;
      }
      // Root flares taper to the existing socket. Keep the end rings fixed.
      const buttress=knots && material===0 && !rim
        ? .046*Math.sin(Math.PI*Math.min(1,t*4))*Math.max(0,Math.cos(4*angle+.37*v))**3 : 0;
      const r=p[3]*(1+buttress+fluting*(ridge*(1.35-t*.75)+scar));
      const point = offset(offset(p, u, r * Math.cos(a)), b, r * Math.sin(a));
      const texU = (j * turns) / n + (grain * turns) / tau + warp;
      const shade = 0.83 + ridge * 0.14 + scar * 0.21;
      ring.push([...point, 0, 0, 0, texU, v, material, relief ? clamp(shade, 0.3, 1) : shade]);
    }
    rings.push(ring);
  }
  return { rings, path, holes: new Set(), turns };
}

function join(a, b, tri) {
  // Triangulate loops with independent sample counts without T-junctions.
  const n = a.length,
    m = b.length;
  let i = 0,
    j = 0;
  while (i < n || j < m) {
    if ((i + 1) * m <= (j + 1) * n) {
      tri(a[i % n], a[(i + 1) % n], b[j % m]);
      i++;
    } else {
      tri(a[i % n], b[(j + 1) % m], b[j % m]);
      j++;
    }
  }
}

// Round the transition from a rectangular bark opening to a circular limb.
// The intermediate ring follows the limb's winding. Its centreline contracts
// toward the host, so the lip leaves the trunk at a shallower angle. Reuse
// the actual boundary vertices on both sides, including the reverse graft.
function collar(rim, end, center, tri, relief, reverse = false) {
  const bridge = reverse ? (a, b) => join(b, a, tri) : (a, b) => join(a, b, tri);
  if (!relief || end.length < 7) return bridge(rim, end);
  const strength = relief.collar ?? 0.5;
  // A long or sharply bent limb can pull its collar away from the host.
  // Interpolate both UV boundaries in one tile instead of extending the
  // branch texture by the physical gap across the opening.
  const tile = reverse ? Math.round(end[0][7]-rim.reduce((v,q)=>v+q[7],0)/rim.length) : 0;
  const lip = end.map((q, i) => {
    const t = (i * rim.length) / end.length,
      j = Math.floor(t);
    const edge = between(rim[j], rim[(j + 1) % rim.length], t - j);
    const p = offset(edge, difference(q, edge), 0.45);
    // Limit curvature on very short joints to avoid crossing either loop.
    const radius = Math.min(distance(edge, q), center[3]);
    const bend = (0.035 + 0.14 * strength) * radius;
    const normal = unit(difference(q, center));
    const edgeV = rim[j][7] + (rim[(j+1)%rim.length][7]-rim[j][7])*(t-j);
    const v = .45*q[7] + .55*(edgeV+tile);
    return [...offset(p, normal, -bend), 0, 0, 0, q[6], v, q[8], q[9] * (0.94 - strength * 0.14)];
  });
  bridge(rim, lip);
  bridge(lip, end);
}

function seal(surface, tri, hollow) {
  const { rings, path, holes } = surface,
    n = rings[0].length;
  for (let i = 1; i < rings.length; i++) {
    const a = rings[i - 1],
      b = rings[i];
    for (let j = 0; j < n; j++) {
      if (holes.has((i - 1) * n + j)) continue;
      const k = (j + 1) % n;
      tri(a[j], a[k], b[j]);
      tri(a[k], b[k], b[j]);
    }
  }
  if (hollow) {
    const inner = rings.map((ring, i) =>
      ring.map((q) => [...offset(path[i], difference(q, path[i]), 0.68), 0, 0, 0, q[6], q[7], q[8], 0.27]),
    );
    join(inner[0], rings[0], tri);
    join(rings.at(-1), inner.at(-1), tri);
    for (let i = 1; i < inner.length; i++) join(inner[i], inner[i - 1], tri);
    return;
  }
  for (const i of [0, rings.length - 1]) {
    if (i ? surface.grafted : surface.attached) continue;
    const ring = rings[i],
      p = path[i];
    const center = [p[0], p[1], p[2], 0, 0, 0, 0.5, ring[0][7] + 0.08, ring[0][8], 0.66];
    for (let j = 0; j < n; j++) {
      const k = (j + 1) % n;
      if (i) tri(ring[j], ring[k], center);
      else tri(ring[k], ring[j], center);
    }
  }
}

// Emit after all adjoining faces have contributed to the shared normals.
// Each circumferential repeat is an integer so the cut wraps seamlessly.
function emit(faces, out, wraps) {
  for (const p of faces) {
    const lengthSquared = p[3] * p[3] + p[4] * p[4] + p[5] * p[5];
    if (Math.abs(lengthSquared - 1) < 1e-12) continue;
    const l = Math.sqrt(lengthSquared) || 1;
    p[3] /= l;
    p[4] /= l;
    p[5] /= l;
  }
  // Unwrap only after shared normals are complete. Each receiving rim
  // uses one constant integer offset, so the host retains its own UVs.
  if (wraps) {
    for (const [index, turns] of wraps) {
      const corner = faces[index].slice();
      corner[7] += turns;
      faces[index] = corner;
    }
  }
  for (let i = 0; i < faces.length; i += 3) {
    const a = faces[i],
      b = faces[i + 1],
      c = faces[i + 2];
    const seam = Math.max(a[6], b[6], c[6]) - Math.min(a[6], b[6], c[6]) > 0.72;
    for (let j = i; j < i + 3; j++) {
      const q = faces[j];
      const u = seam ? q[6] + Math.round(a[6] - q[6]) : q[6];
      out.vertex(q, q[3], q[4], q[5], u, q[7], q[8], q[9]);
    }
  }
}

function collectFaces(faces) {
  return (a, b, c) => {
    const abx = b[0] - a[0],
      aby = b[1] - a[1],
      abz = b[2] - a[2];
    const acx = c[0] - a[0],
      acy = c[1] - a[1],
      acz = c[2] - a[2];
    const nx = aby * acz - abz * acy,
      ny = abz * acx - abx * acz,
      nz = abx * acy - aby * acx;
    a[3] += nx;
    a[4] += ny;
    a[5] += nz;
    b[3] += nx;
    b[4] += ny;
    b[5] += nz;
    c[3] += nx;
    c[4] += ny;
    c[5] += nz;
    faces.push(a, b, c);
  };
}

/** Hero wood, closed in position space. Branch IDs resolve within a tree. */
export function joinedWood(trees, out, dense = false, relief, streamed = false) {
  const faces = [],
    surfaces = new Map(),
    wraps = [];
  const tri = collectFaces(faces);
  for (const tree of trees) {
    const small = tree.role === 'sapling';
    const trunk = sweep(
      streamed ? tree.path : refine(tree.path, small ? 4 : dense ? 7 : 4.5),
      streamed ? (small ? 6 : 14) : small ? 7 : dense ? 14 : 22,
      (tree.seed >>> 0) * 0.001,
      0,
      small ? 0.055 : 0.115,
      null,
      relief,
    );
    trunk.hollow = tree.role === 'fallen' && tree.hollow;
    surfaces.set(tree.id, trunk);
  }
  for (const tree of trees)
    for (const branch of tree.branches) {
      const phase = (tree.seed >>> 0) * 0.001;
      const host = surfaces.get(branch.parentId);
      if (!host) throw new TypeError('missing timber parent ' + branch.parentId);
      let { crossing, path } = emergence(host.path, branch.path);
      let socket;
      if (branch.joint === 'graft') {
        const other = surfaces.get(branch.targetId);
        const exit = emergence(other.path, path.slice().reverse());
        socket = cut(other, exit.crossing, exit.path[0][3]).reverse();
        path = exit.path.reverse();
      }
      const rim = cut(host, crossing, path[0][3]);
      const root = branch.role === 'root';
      const sides = clamp(Math.round(5 + path[0][3] * 2.4), 5, dense ? 8 : 12);
      const child = sweep(
        streamed ? path : refine(path, dense ? 5.5 : 3.3),
        sides,
        phase + surfaces.size,
        0,
        root ? 0.17 : 0.065,
        rim,
        relief,
      );
      // Start the collar at the same bark height as the opening. Give
      // the lip a small amount of longitudinal texture space.
      const v = rim.reduce((sum, q) => sum + q[7], 0) / rim.length + 0.12;
      for (const ring of child.rings) for (const q of ring) q[7] += v;
      if (socket) {
        const end = child.rings.at(-1);
        let closest = 0;
        for (let j = 1; j < socket.length; j++)
          if (distance(end[0], socket[j]) < distance(end[0], socket[closest])) closest = j;
        const exitRim = socket.slice(closest).concat(socket.slice(0, closest));
        const first = faces.length;
        collar(exitRim, end, path.at(-1), tri, relief, true);
        if (relief) {
          // A graft can traverse several whole bark repeats. Pull the
          // receiving socket into the same tile as the approaching limb.
          const turns = Math.round(end[0][7] - socket.reduce((s, q) => s + q[7], 0) / socket.length);
          for (let i = first; i < faces.length; i++)
            if (socket.includes(faces[i])) wraps.push([i, turns]);
        }
        child.grafted = true;
      }
      child.attached = true;
      collar(rim, child.rings[0], path[0], tri, relief);
      surfaces.set(branch.id, child);
    }
  for (const s of surfaces.values()) seal(s, tri, s.hollow);
  emit(faces, out, wraps);
}

// Secondary silhouettes use the same growth axes, without machining joints.
export function simpleWood(path, n, out, material = 0, closed = false) {
  const s = sweep(path, n, 0, material, 0.04);
  // A distant bough overlaps its parent instead of cutting a socket. Close
  // each axis so the camera cannot see through its tip while approaching.
  if (closed) {
    const triangles = [];
    seal(s, collectFaces(triangles), false);
    emit(triangles, out);
    return;
  }
  for (let i = 0; i < path.length; i++)
    for (const p of s.rings[i]) {
      const d = unit(difference(p, path[i]));
      p[3] = d[0];
      p[4] = d[1];
      p[5] = d[2];
    }
  const faces = [];
  for (let i = 1; i < path.length; i++) join(s.rings[i - 1], s.rings[i], (a, b, c) => faces.push(a, b, c));
  emit(faces, out);
}
