// The same parent-first colony owns visible anatomy, obstacles and one-way
// landing surfaces. No camera distance or frame counter participates in growth.
import { ancientPaths, growStand } from './growth.js';
import { siteAt } from './atlas.js';
import { Joinery, tau, circle, cos, sin, mix, tint, ink, brass, cedar, glow } from './village-mesh.js';

const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
function fraction(seed, slot) {
  let x = seed ^ Math.imul(slot + 1, 0x9e3779b9);
  x = Math.imul(x ^ (x >>> 16), 0x7feb352d);
  x = Math.imul(x ^ (x >>> 15), 0x846ca68b);
  return ((x ^ (x >>> 16)) >>> 0) / 4294967296;
}

function at(path, y) {
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1],
      b = path[i];
    if (y <= b[1]) return mix(a, b, clamp((y - a[1]) / (b[1] - a[1]), 0, 1));
  }
  return path.at(-1).slice(0, 3);
}

// The upper site's roots run through this layer. Bring their axes into
// site coordinates before choosing landings, regardless of stream order.
function obstacles(site, trees) {
  const paths = trees.filter((t) => t.role === 'ancient').map((t) => t.path);
  if (site.j < 0 && site.config) {
    const above = siteAt(site.config, site.i, site.j + 1, site.k);
    const dx = above.x - site.x,
      dy = above.y - site.y,
      dz = above.z - site.z;
    for (const path of ancientPaths(above))
      paths.push(path.map(([x, y, z, r]) => [x + dx, y + dy, z + dz, r]));
  }
  return paths;
}

// Bound each tapered segment across the whole height of the proposed
// structure. Include the eaves and summit, even on a leaning trunk.
function clearance(paths, x, z, low, high) {
  let free = Infinity;
  for (const path of paths) {
    for (let i = 1; i < path.length; i++) {
      const a = path[i - 1],
        b = path[i];
      if (a[1] > high) break;
      if (b[1] < low) continue;
      const dx = b[0] - a[0],
        dy = b[1] - a[1],
        dz = b[2] - a[2];
      const lo = Math.max(0, (low - a[1]) / dy),
        hi = Math.min(1, (high - a[1]) / dy);
      const t = clamp(((x - a[0]) * dx + (z - a[2]) * dz) / (dx * dx + dz * dz || 1), lo, hi);
      const r = a[3] + (b[3] - a[3]) * (b[3] > a[3] ? hi : lo);
      free = Math.min(free, Math.hypot(x - a[0] - t * dx, z - a[2] - t * dz) - r);
    }
  }
  return free;
}

function clearing(host, y, r, seed, paths) {
  const [x, , z] = at(host.path, y);
  const pad = 1.08 * r;
  let best = -Infinity,
    center;
  for (let i = 0; i < 4; i++) {
    const dx = Math.sign(x) * ((i & 1 ? 48 - pad : 12 + pad) + (fraction(seed, i) - 0.5));
    const dz = Math.sign(z) * ((i & 2 ? 48 - pad : 12 + pad) + (fraction(seed, i + 4) - 0.5));
    const distance = clearance(paths, dx, dz, y - 1, y + 3) + fraction(seed, i + 8) * 3;
    if (distance > best) {
      best = distance;
      center = [dx, y, dz];
    }
  }
  return center;
}

function fruit(id, parentId, root, center, r, seed, shelf) {
  const [x, y, z] = center;
  const depth = r * (shelf ? 0.105 : 0.21 + fraction(seed, 25) * 0.15);
  const neck = [x, y - depth - 0.14 * r, z];
  const bend = mix(root, neck, 0.75);
  bend[1] = root[1] + (neck[1] - root[1]) * 0.31;
  const path = [
    [...root, 0.28 * r],
    [...bend, 0.175 * r],
    [x, 0.55 * neck[1] + 0.45 * root[1], z, 0.12 * r],
    [x, 0.89 * neck[1] + 0.11 * root[1], z, 0.16 * r],
    [...neck, 0.28 * r],
  ];
  return { id, parentId, path, x, y, z, r, depth, shelf, seed, houses: [], phase: fraction(seed, 18) * tau };
}

export function colonies(site, stand) {
  if(site.empty)return [];
  const cfg = site.r8;
  if (!cfg || cfg.fungi < 0.16) return [];
  const { fungi: density, breadth = 0.5, stature = 0.5, terraces = 0.5 } = cfg;
  const out = [];
  let count = 0;
  const trees = (stand ?? growStand(site)).trees;
  const paths = obstacles(site, trees);
  for (const host of trees) {
    if (host.role !== 'ancient') continue;
    if (count >= 1 + Math.floor(2.2 * density)) break;
    const seed = host.seed ^ 0x1e9ba83;
    if (!count && density < 0.42 && fraction(seed, 13) > (density - 0.16) * 3.85) continue;
    const y = -4 + 20 * stature + 8 * fraction(seed, 14) - count * 6;
    const r = (4 + 4.6 * breadth + 4.5 * density) * (1 - 0.155 * count);
    const root = at(host.path, -28);
    const main = fruit(
      host.id + '/cathedral',
      host.id,
      root,
      clearing(host, y, r, seed, paths),
      r,
      seed,
      false,
    );
    if (site.well && Math.hypot(main.x+site.x-site.well.x,main.z+site.z-site.well.z) < site.well.radius+1.5*r+3) continue;
    if (clearance(paths, main.x, main.z, y - 1, y + 3) < 2) continue;
    main.houses = pavilions(main, cfg, paths);
    out.push(main);
    const tiers = Math.floor(1 + 2 * terraces * density);
    for (let k = 0; k < tiers; k++) {
      const h = main.path.at(-1)[1] - 5 - 5 * k;
      if (h < -21) break;
      const origin = at(main.path, h - 4.5);
      const size = r * (0.33 + 0.13 * fraction(seed, 28 + k));
      // Rotate the shelf around its parent if a braided trunk occupies
      // the landing. Use the first clear sector, keeping the seeded spiral.
      let center;
      for (let trial = 0; trial < 8; trial++) {
        const angle = main.phase + k * 2.4 + (trial * tau) / 8;
        const [x, , z] = circle(0.71 * r, h, angle, main.x, main.z);
        if ([x, z].some((u) => Math.abs(u) < 12 + 1.08 * size || Math.abs(u) > 48 - 1.08 * size)) continue;
        const [a, , b] = at(main.path, h + 1);
        if (Math.hypot(x - a, z - b) < size + 0.2 * r) continue;
        if (site.well && Math.hypot(x+site.x-site.well.x,z+site.z-site.well.z) < site.well.radius+1.5*size+3) continue;
        if (clearance(paths, x, z, h - 1, h + 3) < size + 0.5) continue;
        center = [x, h, z];
        break;
      }
      if (!center) continue;
      out.push(fruit(main.id + '/shelf' + k, main.id, origin, center, size, seed ^ (3573 + k), true));
    }
    count++;
  }
  return out;
}

// Radius and drop. Concentric loops are homothetic, so the height is linear
// across both triangles of each wedge. Use the exact near mesh, including lobes.
const crown = [
  [0, 0],
  [0.41, 0.08],
  [0.74, 0.34],
  [0.93, 0.72],
  [1, 1],
];
const sides = (cap, lod) => (cap.shelf ? [12, 8, 5] : [24, 12, 7])[lod];
function radius(cap, a) {
  return cap.r * (1 + 0.045 * sin(3 * a + cap.phase) + 0.022 * cos(5 * a - cap.phase));
}

export function mushroomFloor(caps, x, z, ceiling) {
  let floor = -Infinity;
  for (const cap of caps) {
    const dx = x - cap.x,
      dz = z - cap.z;
    if (dx * dx + dz * dz > (1.08 * cap.r) ** 2 || cap.y - cap.depth > ceiling) continue;
    const step = tau / sides(cap, 0);
    const a = Math.floor(Math.atan2(dx, dz) / step) * step;
    const b = a + step;
    const u = (dz * sin(b) - dx * cos(b)) / radius(cap, a);
    const v = (dx * cos(a) - dz * sin(a)) / radius(cap, b);
    const t = (u + v) / sin(step);
    if (t > 1 + 1e-9) continue;
    for (let j = 1; j < crown.length; j++) {
      const [r, y] = crown[j],
        [p, h] = crown[j - 1];
      if (t > r && r < 1) continue;
      const top = cap.y - cap.depth * (h + ((y - h) * (t - p)) / (r - p));
      if (top <= ceiling && top > floor) floor = top;
      break;
    }
  }
  return floor;
}

function palette(cfg) {
  const { hue = 0.5, lumen = 0.5, dark = 0 } = cfg;
  const phase = tau * (0.34 + 0.64 * hue);
  const lit = (0.46 + 0.54 * lumen) * (0.7 + 0.3 * dark);
  const channel = (shift) => lit * (0.63 + 0.37 * cos(phase - (shift * tau) / 3));
  return [channel(0), channel(1), 11, channel(2)];
}

// Copy per-vertex UV and gill blend into the existing mushroom shader layout.
function skin(mesh, start, cap) {
  for (let i = start; i < mesh.used; i += 10) {
    mesh.data[i + 6] = (mesh.data[i] - cap.x) / cap.r;
    mesh.data[i + 7] = (mesh.data[i + 2] - cap.z) / cap.r;
    mesh.data[i + 9] = (mesh.data[i + 1] - cap.y + cap.depth) / cap.depth;
  }
}
function body(mesh, cap, lod, light) {
  const { path, x, y, z, r, depth } = cap;
  if(lod===2){
    // Keep all shelf hosts and all four parent segments. A closed double
    // fan replaces the pleats within the original 240-triangle budget.
    const count=cap.shelf?4:6;
    const edge=i=>circle(radius(cap,i*tau/count),y-depth,i*tau/count,x,z);
    const start=mesh.used;
    for(let i=0;i<count;i++){
      mesh.tri([x,y,z],edge(i),edge(i+1),tint(0,13));
      // skin writes polar UVs. Unlit material 11 interpreted them as RGB.
      mesh.tri(path.at(-1),edge(i+1),edge(i),tint(0,13));
    }
    skin(mesh,start,cap);
    for(let i=cap.shelf?4:1;i<=4;i++){
      const p=path[cap.shelf?0:i-1],q=path[i];
      mesh.rod(p,q,p[3],tint(0x65432e,14),3,q[3]);
    }
    return;
  }
  const n = sides(cap, lod),
    pitch = tau / n;
  const edge = y - depth;
  const rings = lod ? [crown[0], crown[2], crown[4]] : crown;
  const stem = lod ? [path[0], path[2], path[4]] : path;
  const shell = tint(0, 13);
  const point = (a, t, drop) => circle(radius(cap, a) * t, y - depth * drop, a, x, z);
  const underside = (a) => circle(radius(cap, a) * 0.98, edge - 0.063 * r, a, x, z);
  for (let i = 0; i < n; i++) {
    const a = i * pitch,
      b = (i + 1) * pitch;
    const start = mesh.used;
    let left = [x, y, z],
      right = left;
    for (let k = 1; k < rings.length; k++) {
      const l = point(a, ...rings[k]),
        m = point(b, ...rings[k]);
      if (k === 1) mesh.tri(left, l, m, shell);
      else mesh.quad(left, l, m, right, shell);
      left = l;
      right = m;
    }
    skin(mesh, start, cap);
    const u = underside(a),
      v = underside(b);
    mesh.quad(left, u, v, right, light);
    const from = mesh.used;
    const foot = (theta) => circle(0.28 * r, path.at(-1)[1], theta, x, z);
    if (!lod && !cap.shelf) {
      // Four facets per pleat share the neck and rim loops. The pleat
      // replaces the flat underside so a rising pilot sees no inner shell.
      const tip = circle(0.66 * r, edge - 0.235 * r, a + 0.5 * pitch, x, z);
      mesh.tri(foot(a), foot(b), tip, shell);
      mesh.tri(foot(b), v, tip, shell);
      mesh.tri(v, u, tip, shell);
      mesh.tri(u, foot(a), tip, shell);
      skin(mesh, from, cap);

      // Seed blisters on the outer slopes. Each is inset in one planar
      // wedge, with the six feet exactly on its biological host.
      if (i % 2 === 0) {
        const t = 0.79 + 0.09 * fraction(cap.seed, i + 122);
        const size = 0.017 + 0.026 * fraction(cap.seed, i + 181);
        const spot = (s, f) => {
          const drop = 0.34 + 2 * (s - 0.74);
          return mix(point(a, s, drop), point(b, s, drop), f);
        };
        const apex = spot(t, 0.5);
        apex[1] += size * r * 0.36;
        const bead = (angle) => spot(t + size * cos(angle), 0.5 + size * 4 * sin(angle));
        for (let j = 0; j < 6; j++)
          mesh.tri(apex, bead((j * tau) / 6), bead(((j + 1) * tau) / 6), i % 6 ? light : glow);
      }
    } else {
      mesh.quad(u, foot(a), foot(b), v, shell);
      skin(mesh, from, cap);
    }
    for (let j = 1; j < stem.length; j++) {
      const p = stem[j - 1],
        q = stem[j];
      const turn = (k, t) => circle(k[3], k[1], t, k[0], k[2]);
      const first = mesh.used;
      mesh.quad(turn(p, a), turn(p, b), turn(q, b), turn(q, a), [a, 0, 14, 1]);
      for (let t = first; t < mesh.used; t += 10) {
        const axis = Math.abs(mesh.data[t + 1] - p[1]) < 0.001 ? p : q;
        const dx = mesh.data[t] - axis[0],
          dz = mesh.data[t + 2] - axis[2];
        mesh.data[t + 6] = dx * sin(a) + dz * cos(a) > dx * sin(b) + dz * cos(b) ? a : b;
        mesh.data[t + 7] = (mesh.data[t + 1] - path[0][1]) / (path.at(-1)[1] - path[0][1]);
      }
    }
  }
}

// The colony's outer crescent carries open-fronted lantern houses. Keep a
// clear launch fan towards the regional deck and a central touchdown area.
function pavilions(cap, cfg, paths) {
  if (cap.shelf || cap.r < 7) return [];
  const count = Math.floor((cfg.colony ?? 0.5) * 3.9);
  const houses = [];
  const r = Math.min(1.82, cap.r * 0.19);
  for (let i = 0; i < count; i++) {
    const h = 2.4 + fraction(cap.seed, i + 37);
    const bearing = Math.atan2(cap.x, cap.z) + (i - (count - 1) / 2) * 0.99;
    // Try nearby sockets on either side, then omit a blocked pavilion.
    for (const offset of [0, 0.32, -0.32, 0.64, -0.64, 0.96, -0.96]) {
      const a = bearing + offset;
      const [x, , z] = circle(0.58 * cap.r, 0, a, cap.x, cap.z);
      const y = mushroomFloor([cap], x, z, Infinity);
      if (houses.some((p) => Math.hypot(p.x - x, p.z - z) < 2.8 * r)) continue;
      if (clearance(paths, x, z, y - 1, y + h + r + 0.6) < 1.38 * r + 0.4) continue;
      const walls = Array.from({ length: 7 }, (_, j) => circle(r, y, a + ((j - 3) * tau) / 8, x, z));
      houses.push({ x, y, z, a, r, walls, h });
      break;
    }
  }
  return houses;
}

// Eight identical roof wedges, with the same pitch and overhang as the mesh.
export function pavilionFloor(houses, x, z, ceiling) {
  let floor = -Infinity;
  for (const house of houses) {
    const dx = x - house.x,
      dz = z - house.z;
    if (Math.hypot(dx, dz) > 1.38 * house.r) continue;
    const half = tau / 16;
    const a = house.a + half + 2 * half * Math.floor((Math.atan2(dx, dz) - house.a) / (2 * half));
    const t = (dx * sin(a) + dz * cos(a)) / (1.38 * house.r * cos(half));
    const y = house.y + house.h + house.r - t * (house.r + 0.13);
    if (t <= 1 && y <= ceiling && y > floor) floor = y;
  }
  return floor;
}

function lanternHouse(mesh, house, light) {
  const { x, y, z, a, r, h } = house;
  const point = (angle, scale, height) => circle(r * scale, y + height, a + angle, x, z);
  const tip = [x, y + h + r, z];
  const roof = tint(0x265868);
  for (let i = -4; i < 4; i++) {
    const l = (i * tau) / 8,
      b = l + tau / 8;
    const p = point(l, 1, h),
      q = point(b, 1, h);
    const sill = point(l, 1, 0.42),
      other = point(b, 1, 0.42);
    const eave = point(l, 1.38, h - 0.13),
      end = point(b, 1.38, h - 0.13);
    mesh.tri(eave, end, tip, i % 2 ? roof : cedar);
    mesh.quad(p, q, end, eave, ink);
    if (i >= -3 && i < 3) {
      mesh.quad(point(l, 1, -0.98), point(b, 1, -0.98), other, sill, ink);
      mesh.quad(sill, other, q, p, i % 2 ? glow : light);
    }
    mesh.rod(point(l, 1, -0.98), p, 0.1, ink, 4);
    mesh.rod(eave, end, 0.065, brass, 3);
    if (i >= -3 && i < 3) mesh.rod(sill, q, 0.065, cedar, 3);
  }
  mesh.post(x, z, tip[1] - 0.25, tip[1] + 0.58, 0.16, glow, 5, 0.018, true);
}

function filaments(mesh, cap, cfg, lod, light) {
  const { r, x, y, z, seed, path } = cap;
  const tendrils = cfg.tendrils ?? 0.5;
  // Cord bundles bind the swollen foot to the heartwood. Ends are inside
  // both bodies. The long central cord survives the middle distance.
  for (let i = -1; i <= 1; i++) {
    if (lod && i) continue;
    const elbow = circle(r * 0.16, path[2][1], cap.phase + 2 * i, x, z);
    mesh.line(path[0], elbow, 1 + 0.19 * r, i ? 0.061 : 0.13, i ? light : cedar, lod ? 3 : 6);
    mesh.rod(elbow, path[3], 0.09, light, 3);
  }
  const count = Math.round(4 + tendrils * 16);
  const fringe = tint(0x4a6777);
  let last = null;
  for (let i = 0; i < count; i += lod ? 3 : 1) {
    const a = cap.phase + (i * tau) / count;
    const length = r * (0.18 + 0.92 * tendrils) * (0.3 + 0.7 * fraction(seed, 50 + i));
    const root = circle(0.83 * radius(cap, a), y - cap.depth, a, x, z);
    const mid = circle(0.84 * r, root[1] - length * 0.62, a + 0.036, x, z);
    const end = circle(0.82 * r, root[1] - length, a + 0.047 * cos(a * 3), x, z);
    if (last && !lod && i % 3) mesh.line(last, mid, 0.48, 0.03, light, 3);
    last = mid;
    if (lod) {
      mesh.rod(root, end, 0.074, light, 3, 0.043);
      continue;
    }
    mesh.rod(root, mid, 0.1, fringe, 3, 0.048);
    mesh.rod(mid, end, 0.048, light, 3, 0.037);
    const bulb = r * (0.011 + 0.012 * fraction(seed, i + 79));
    mesh.post(end[0], end[2], end[1] - 1.6 * bulb, end[1], bulb, light, 4, 0.03);
    mesh.post(end[0], end[2], end[1] - 3 * bulb, end[1] - 1.6 * bulb, 0.014, glow, 4, bulb);
  }
}

export function fungi(site, lod, stand, caps = colonies(site, stand)) {
  if (!caps.length) return new Float32Array(0);
  const mesh = new Joinery([2400, 720, 170][lod]);
  const light = palette(site.r8);
  for (const cap of caps) {
    body(mesh, cap, lod, light);
    if (lod === 2 || cap.shelf) continue;
    filaments(mesh, cap, site.r8, lod, light);
    for (const house of cap.houses) {
      if (lod) {
        const { x, y, z, r, h } = house;
        mesh.post(x, z, y - 0.75, y + h, r, glow, 5);
        mesh.post(x, z, y + h, y + h + r, r * 1.38, ink, 5, 0.04);
      } else lanternHouse(mesh, house, light);
    }
  }
  return mesh.finish();
}
