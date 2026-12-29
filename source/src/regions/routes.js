import {sea,basinFloor,repel} from '../living/ocean-floor.js';
import { deflect, limbFloor } from './caverns.js';
import { discovery, inhabited, joined } from './civilization.js';
import { barriers, blockFloor, quay } from './plots.js';
import { neighbors, nearestSite, siteAt } from './atlas.js';
import { Joinery, oak, cedar, ink, hemp, brass, iron, ember } from './village-mesh.js';
import { colonies, mushroomFloor, pavilionFloor } from './fungi.js';
import { growStand } from './growth.js';

// East and north spans belong to the first pier. Approaching from the
// other end reverses t and preserves the same support and sag.
export function span(a, b) {
  // Each bridge starts on the end of its actual street. Keep its centre
  // in the alley despite the independently offset host trees at either end.
  const x=b.x-a.x,z=b.z-a.z;
  const u=Math.abs(x)>Math.abs(z)?Math.sign(x):0, v=u?0:Math.sign(z);
  const start=quay(a,x,z),end=quay(b,-x,-z);
  const ax=start===13.8?start*x/Math.hypot(x,z):start*u;
  const az=start===13.8?start*z/Math.hypot(x,z):start*v;
  const dx=x-ax-end*(end===13.8?x/Math.hypot(x,z):u);
  const dz=z-az-end*(end===13.8?z/Math.hypot(x,z):v);
  const arc=Math.hypot(dx,dz),nx=dx/arc,nz=dz/arc;
  const drop = 1.5 + 1.4 * (a.gap + b.gap);
  function at(t) {
    return t <= 0 ? a.y : t >= 1 ? b.y : a.y + (b.y - a.y) * t - 4 * drop * t * (1 - t);
  }

  return {
    point(t, w = 0, h = 0) {
      const d = t * arc;
      return [ax+nx * d - nz * w, at(t) - a.y + h, az+nz * d + nx * w];
    },
    floor(x, z) {
      const t = ((x - a.x-ax) * nx + (z - a.z-az) * nz) / arc;
      if (t < 0 || t > 1 || Math.abs((x - a.x-ax) * nz - (z - a.z-az) * nx) > 2.07) return -Infinity;
      return at(t);
    },
  };
}
export function crossings(config, site, lod) {
  const mesh = new Joinery();
  for (const other of neighbors(config, site).slice(0, 2)) {
    if (!joined(site,other)) continue;
    const { point: q } = span(site, other);
    const count = [80, 20, 5][lod];
    for (let n = 0; n < count; n++) {
      const a = n / count,
        b = (n + (lod === 0 ? 0.979 : 1)) / count;
      const wood = lod === 0 ? [oak, cedar, oak, cedar, cedar][(n + site.seed) % 5] : oak;
      mesh.quad(q(a, 2), q(b, 2), q(b, -2), q(a, -2), wood);
      if (lod === 0) mesh.quad(q(a, -2), q(a, 2), q(a, 2, -0.15), q(a, -2, -0.15), ink);
      if (lod < 2)
        for (const w of [-1.97, 1.97]) {
          mesh.quad(q(a, w), q(b, w), q(b, w, -0.3), q(a, w, -0.3), ink);
          if (n % (lod === 0 ? 4 : 1)) continue;
          const tall = n % (lod === 0 ? 16 : 4) === 0;
          mesh.rod(q(a, w, -0.36), q(a, w, tall ? 1.72 : 1.15), 0.085, ink, 4);
          mesh.line(q(a, w, 1.1), q(a + 0.05, w, 1.1), 0.14, 0.041, hemp, lod === 0 ? 4 : 1);
          if(lod===0) {
            for(const y of [.14,1.04])mesh.rod(q(a,w,y),q(a,w,y+.075),.102,brass,6);
            mesh.rod(q(a,w,-.32),q(a+.04,w,-.05),.049,iron,4);
          }
          if (tall) mesh.rod(q(a, w, 1.46), q(a, w, 1.8), 0.13, ember, 5, 0.104, true);
        }
    }
  }
  // Paired suspension cables follow the neighbouring deck's actual offset.
  const below = siteAt(config, site.i, site.j - 1, site.k);
  if (joined(site,below)) for (const d of [-1.45, 1.45]) {
    const a = [7 + d, 1, 14],
      b = [below.x - site.x + 7 + d, below.y - site.y + 1, below.z - site.z + 14];
    mesh.rod(a, b, 0.061, iron, 3);
    mesh.rod([a[0], -0.35, 10], a, 0.14, brass, 4);
  }
  if (joined(site,below)) mesh.quad([5.4, 0.018, 10], [5.4, 0.018, 15.5], [8.6, 0.018, 15.5], [8.6, 0.018, 10], cedar);
  return mesh.finish();
}
export function cabin(p) {
  const q = new Joinery(),
    corner = (x, h, z) => [p.x + x, p.y + h, p.z + z];
  q.quad(corner(-1.5, 0, -1.5), corner(-1.5, 0, 1.5), corner(1.5, 0, 1.5), corner(1.5, 0, -1.5), oak);
  for (const x of [-1.4, 1.4])
    for (const z of [-1.4, 1.4]) {
      q.rod(corner(x, -0.12, z), corner(x, 1.2, z), 0.069, brass);
      q.rod(corner(x, 1.2, z), corner(x, 3, 0), 0.04, hemp);
      q.rod(corner(x, 1, z), corner(x, 1, 0), 0.055, ink);
    }
  return q.finish();
}
export function createTerrain(config) {
  const cache = new Map();
  function terrain(site, day) {
    const key = site.id + '@' + day;
    if (cache.has(key)) return cache.get(key);
    const stand = growStand(site, day),
      limbs = [],
      trunks = [];
    for (const tree of stand.trees) {
      for (const limb of [tree, ...tree.branches]) {
        const path = limb.path;
        for (let n = 1; n < path.length; n++) {
          const a = path[n - 1],
            b = path[n];
          if (Math.max(a[3], b[3]) < 0.32) continue;
          const dx = b[0] - a[0],
            dz = b[2] - a[2],
            l = dx * dx + dz * dz;
          if (l > 0.1 && Math.abs(b[1] - a[1]) < 1.3 * Math.sqrt(l)) limbs.push({ a, b, dx, dz, l });
          else if (limb === tree) trunks.push({ a, b });
        }
      }
    }
    const caps = colonies(site, stand);
    const houses = [];
    for (const cap of caps) {
      if (site.config?.cities) cap.houses = [];
      for (let i = 1; i < cap.path.length; i++) trunks.push({ a: cap.path[i - 1], b: cap.path[i] });
      houses.push(...cap.houses);
    }
    if (cache.size >= 64) cache.delete(cache.keys().next().value);
    const shape = {
      stand,
      caps,
      houses,
      limbs,
      trunks,
      bridges: neighbors(config, site)
        .slice(0, 4)
        .filter(b=>joined(site,b))
        .map((b) => span(site, b)),
    };
    cache.set(key, shape);
    return shape;
  }
  function floor(x,z,y,day=0) {
    const wood=(config.caverns||config.wilds)?limbFloor(config,x,z,y):-Infinity;
    const bed=config.living?basinFloor(sea(config.seed),x,y,z):-Infinity;
    return Math.max(wood,bed,standFloor(x,z,y,day));
  }
  function standFloor(x, z, y, day) {
    const site = nearestSite(config, x, y, z),
      dx = x - site.x,
      dz = z - site.z;
    if(site.empty)return -Infinity;
    const { limbs, bridges, caps, houses } = terrain(site, day);
    if (discovery(site) && Math.abs(dx)<=7 && Math.abs(dz)<=7 && y>=site.y) return site.y;
    let h = site.y + blockFloor(site,dx,dz,y-site.y);
    if (inhabited(site) && (Math.hypot(dx,dz)<=14 ||
      (Math.abs(dx-7)<1.6 && dz>10 && dz<15.5 && joined(site,siteAt(config,site.i,site.j-1,site.k)))))
      return site.y<=y ? Math.max(site.y,h) : h;
    for (const bridge of bridges) {
      const surface = bridge.floor(x, z);
      if (surface <= y && surface > h) h = surface;
    }
    if (Number.isFinite(h)) return h;
    if (caps.length)
      h =
        site.y + Math.max(mushroomFloor(caps, dx, dz, y - site.y), pavilionFloor(houses, dx, dz, y - site.y));
    for (const { a, b, dx: v, dz: w, l } of limbs) {
      const f = Math.max(0, Math.min(1, ((dx - a[0]) * v + (dz - a[2]) * w) / l));
      const r = a[3] + (b[3] - a[3]) * f,
        q = r * r - (dx - a[0] - v * f) ** 2 - (dz - a[2] - w * f) ** 2;
      if (q <= 0) continue;
      const top = site.y + a[1] + (b[1] - a[1]) * f + Math.sqrt(q);
      if (top <= y && top > h) h = top;
    }
    return h;
  }
  function resolve(p, site, day, buildings) {
    if(config.caverns||config.wilds)deflect(config,p);
    if(config.living)repel(sea(config.seed),p);
    if(site.empty)return;
    function keepOut(x, z, r) {
      const dx = p.x - x,
        dz = p.z - z,
        d = Math.hypot(dx, dz);
      if (d >= r + 0.28 || d === 0) return;
      const nx = dx / d,
        nz = dz / d,
        rush = Math.min(0, p.vx * nx + p.vz * nz);
      p.x = x + (r + 0.28) * nx;
      p.z = z + (r + 0.28) * nz;
      p.vx -= rush * nx;
      p.vz -= rush * nz;
    }
    if(config.cities)for(const [[x,z],[u,v]] of barriers(site,p.y-site.y)){
      const a=u-x,b=v-z;
      const f=Math.max(0,Math.min(1,((p.x-site.x-x)*a+(p.z-site.z-z)*b)/(a*a+b*b)));
      keepOut(site.x+x+a*f,site.z+z+b*f,.08);
    }
    const { trunks, houses } = terrain(site, day);
    // Resolve against the six closed facets so the open porch is usable.
    for (const { x, y, z, r, h, walls } of houses) {
      if (p.y < site.y + y - 0.85 || p.y >= site.y + y + h - 0.14) continue;
      if (Math.hypot(p.x - site.x - x, p.z - site.z - z) > r + 0.42) continue;
      for (let i = 1; i < walls.length; i++) {
        const [a, , b] = walls[i - 1],
          [u, , v] = walls[i];
        const dx = u - a,
          dz = v - b;
        const t = ((p.x - site.x - a) * dx + (p.z - site.z - b) * dz) / (dx * dx + dz * dz);
        const f = Math.max(0, Math.min(1, t));
        keepOut(site.x + a + dx * f, site.z + b + dz * f, 0.085);
      }
    }
    for (const { a, b } of trunks) {
      const f = (p.y + 1 - site.y - a[1]) / (b[1] - a[1]);
      if (f >= 0 && f <= 1)
        keepOut(
          site.x + a[0] + (b[0] - a[0]) * f,
          site.z + a[2] + (b[2] - a[2]) * f,
          0.94 * (a[3] + (b[3] - a[3]) * f),
        );
    }
    for (const { x, z, r, h } of buildings)
      if (p.y >= site.y - 1 && p.y < site.y + h) keepOut(site.x + x, site.z + z, r);
  }
  return { terrain, floor, resolve };
}
