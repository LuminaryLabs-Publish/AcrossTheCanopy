// The deck remains at the atlas landing. The trunk, water supply, wind and
// available metal determine the load path, silhouette and work on its rim.
import { giantAnchor } from './growth.js';
import { community } from './trade-community.js';
import {
  Joinery,
  brass,
  bronze,
  cedar,
  circle,
  ember,
  glow,
  hemp,
  ink,
  iron,
  mix,
  oak,
  tau,
  tint,
} from './village-mesh.js';

export const steel = tint(0x7597a5, 9);
const enamel = tint(0x256275, 9);
const copper = tint(0xc06637, 9);
const phosphor = tint(0x66ffe3, 11);
const sides = [-1, 1];

// The common deck and drive include metal fittings at legacy sites. At
// timber-only settlements carve pins and use rope lashings instead.
class CarvedJoinery extends Joinery {
  tri(a, b, c, paint) {
    super.tri(a, b, c, paint === brass ? hemp : paint === bronze ? cedar : paint === iron ? ink : paint);
  }
}

export function joinery(p, capacity) {
  return p.site && !p.reinforced ? new CarvedJoinery(capacity) : new Joinery(capacity);
}

export function foundation(site, town = community(site)) {
  // Spread the saddle over more trunk in exposed gaps and heavy works.
  const spread = 7 + 3 * site.gap + 2 * site.wind + 0.6 * town.level;
  const lower = giantAnchor(site, -spread);
  const upper = giantAnchor(site, spread + 2 * site.age);
  return { anchor: town.anchor, lower, upper, material: town.material, level: town.level };
}

export function architecture(site, town) {
  const r = site.r8;
  const metal = town.material === 'metal',
    reinforced = town.material !== 'wood';
  const level = town.level;
  const lamp = level === 5 || town.fungi ? phosphor : level >= 3 ? glow : ember;
  return {
    site,
    town,
    metal,
    reinforced,
    level,
    lamp,
    frame: metal ? iron : oak,
    facing: metal ? steel : cedar,
    band: reinforced ? brass : hemp,
    radius: 2.32 + 0.7 * site.wind,
    height: 5.97 + 1.64 * r.mastHeight + 0.69 * level + site.wind,
    vanes: metal ? (level === 5 ? 3 : 8) : level === 1 ? 3 : level === 2 ? 4 : 6,
    pitch: 0.75 + 0.6 * r.roofPitch,
    beacon: 0.16 + 0.48 * r.beaconPower + 0.14 * r.dark,
    crop: 0.68 + 0.52 * r.gardenScale + 0.18 * site.moisture,
    drop: 3.4 + 4.8 * r.hoistDrop,
    worksHeight: 3.3 + 0.8 * level + 1.8 * r.roofPitch,
  };
}

export function cantilever(m, p, lod) {
  const { lower, upper } = foundation(p.site, p.town);
  const weight = 0.67 + 0.52 * (p.site.r8.trussWeight ?? 0.5);
  const core = p.reinforced ? iron : ink;
  const rail = p.metal ? steel : oak;
  const spread = 4 + p.site.wind * 2;
  for (const s of sides) {
    const knee = [-6 + s * spread, lower[1] * 0.39, -6 - s * spread];
    const toe = [6 + s * 5, -0.68, 6 - s * 5];
    m.rod(lower, knee, 1.34 * weight, core, lod === 2 ? 3 : 7, weight);
    m.rod(knee, toe, weight, rail, lod === 2 ? 3 : 6, 0.51 * weight);
    if (lod === 2) continue;
    const joint = [s * 8, -0.44, -s * 8];
    m.rod(knee, joint, 0.75 * weight, core, 5, 0.38);
    m.rod(upper, s > 0 ? [-4.45, -0.26, -12.97] : [-12.97, -0.26, -4.45], 0.114 * weight, rail, 4);
    if (lod) continue;
    for (let i = 1; i < 5; i++) {
      const u = i / 5;
      m.rod(mix(knee, toe, u), mix(knee, toe, u + 0.032), weight * (1.06 - 0.49 * u), p.band, 6);
      const w = 2.56 * s * i,
        d = Math.sqrt(188 - w * w);
      m.rod([w, -0.61, -d], [w, -0.61, d], 0.27, core, 4);
      if (p.reinforced) m.rod(mix(knee, toe, u), [w, -0.5, w * 0.52], 0.14, steel, 4);
    }
  }
  // An inhabited balcony projects from the trunk toward the deck. Its
  // other end is braced back into the same tree, below the belt.
  const d = Math.hypot(upper[0], upper[2]);
  const offset = (upper[3] + 2.48) / d;
  const x = upper[0] * (1 - offset),
    z = upper[2] * (1 - offset),
    y = upper[1];
  const h = 2.34 + p.level * 0.43;
  if (lod === 2) {
    m.rod(upper, [x, y, z], 0.94, core, 3, 0.72);
    m.post(x, z, y - 0.31, y + h, 2.41, p.frame, 5, 2.67);
    m.post(x, z, y + h, y + h + p.pitch * (p.metal ? 0.45 : 2.23), 3.32, p.metal ? copper : p.dye, 5, 0);
    return;
  }
  m.rod(upper, [x, y, z], 0.94, core, 5, 0.72);
  m.rod(lower, [x, y, z], 0.75, rail, 5, 0.34);
  const n = lod ? 5 : 12;
  m.post(x, z, y - 0.35, y + 0.2, 2.4, rail, n, 3.48, true);
  m.post(x, z, y + 0.2, y + h, 2.32, p.frame, n, 2.67);
  m.post(x, z, y + h - 0.86 - p.beacon, y + h - 0.54, 2.65, p.lamp, n, 2.7);
  m.post(
    x,
    z,
    y + h,
    y + h + p.pitch * (p.metal ? 0.45 : 2.23),
    3.32,
    p.metal ? copper : p.dye,
    n,
    0.64,
    true,
  );
  if (lod) return;
  for (let j = 0; j < n; j++) {
    const a = (tau * j) / n;
    m.rod(circle(2.29, y + 0.19, a, x, z), circle(2.85, y + h + 0.04, a, x, z), 0.13, core, 4);
    m.rod(circle(2.85, y + h, a, x, z), circle(3.34, y + h, a + tau / n, x, z), 0.095, p.band, 4);
  }
  if (p.reinforced) {
    for (const s of sides) {
      const a = [x + s, y + h, z];
      m.rod(a, [x + s, y + h + 2.5, z], 0.42, steel, 7);
      m.post(x + s, z, y + h + 2.27, y + h + 2.62, 0.56, copper, 7, 0.52, true);
    }
  }
}

// Riveted boiler hall and pressure stacks, with an extra distribution
// lantern on the tallest works. The export sign is shared with the timber stall.
export function foundry(m, p, lod) {
  const h = p.worksHeight,
    n = [12, 7, 4][lod];
  m.post(-7, -7, 0, h, 2.35, enamel, n, 2.18);
  m.post(-7, -7, h, h + 0.77, 2.63, steel, n, 1.43, true);
  for (const s of sides) {
    const x = -7 + 1.18 * s,
      top = h + (s > 0 ? 2.2 : 3.8);
    m.post(x, -7.45, h + 0.08, top, 0.77, iron, lod === 2 ? 3 : 7, 0.52);
    if (lod === 2) continue;
    m.post(x, -7.45, top - 0.36, top + 0.05, 0.64, copper, 7, 0.72, true);
    m.post(x, -7.45, top + 0.05, top + 0.09, 0.52, p.level === 5 ? phosphor : iron, 7, 0.51, true);
    const duct = -7 + 2.27 * s;
    m.post(duct, -7, 0, h - 0.6, 0.46, copper, 7);
    m.rod([duct, h - 0.7, -7], [-7, h - 0.7, -7], 0.46, copper, 7);
    if (!lod)
      for (let k = 0; k < 4; k++) {
        const y = 0.31 + (k * (h - 1)) / 4;
        m.post(duct, -7, y, y + 0.14, 0.54, brass, 8);
      }
  }
  if (lod === 2) {
    if (p.level === 5) m.post(-7, -7, h + 0.63, h + 6.21, 0.58, phosphor, 3, 0.07);
    return;
  }
  m.box(-7, 1.34, -4.94, 2.74, 2.68, 0.66, iron);
  m.box(-7, 0.48, -4.95, 3.14, 0.96, 0.92, copper);
  m.box(-7, 1, -4.93, 3.21, 0.13, 1.09, steel);
  for (const f of [0.43, 0.84]) {
    const y = h * f;
    m.post(-7, -7, y - 0.47, y + p.beacon * 0.42, 2.39, p.lamp, n);
    m.post(-7, -7, y - 0.67, y - 0.47, 2.47, bronze, n);
    if (lod) continue;
    for (let i = 0; i < n; i++) {
      const a = (i * tau) / n;
      m.rod(circle(2.38, y - 0.67, a, -7, -7), circle(2.36, y + 0.48, a, -7, -7), 0.09, iron, 4);
      m.rod(
        circle(2.39, y - 0.56, a, -7, -7),
        circle(2.53, y - 0.56, a, -7, -7),
        0.073,
        brass,
        5,
        0.06,
        true,
      );
    }
  }
  if (p.level === 5) {
    m.post(-7, -7, h + 0.76, h + 5.31, 0.23, steel, 6);
    m.post(-7, -7, h + 4, h + 5.34, 0.88, phosphor, 8, 0.42, true);
    m.post(-7, -7, h + 5.34, h + 6.21, 0.56, brass, 8, 0.02, true);
  }
}

// Counterweight and service cage hang off the western quarter, outside
// the deck radius and opposite the passenger lift. No extra walkable floor.
export function freight(m, p, v) {
  const offset = (v.hoist ? 0.5 - 0.5 * Math.cos(v.angle ?? 0) : 0) * (p.drop - 1.6);
  const y = -p.drop + offset,
    z = 10.92;
  const wire = p.reinforced ? steel : hemp;
  m.rod([-8, -0.32, 8], [-12.4, -0.32, z], 0.29, p.frame, 6, 0.24, true);
  m.rod([-12.4, -0.32, z], [-10.7, -0.32, z], 0.21, p.frame, 5);
  m.rod([-9, -0.34, 7], [-12, -0.34, z], 0.23, p.frame, 5);
  for (const s of sides) {
    const x = -11.56 + s * 0.55;
    m.rod([x, -0.37, z], [x, y, z], 0.042, wire, 4);
    m.box(-11.56, y + 0.51 + s * 0.42, z, 1.49, 0.14, 1.48, p.frame);
    m.box(x, y + 0.5, z, 0.09, 1, 1.46, p.band);
  }
  m.box(-11.56, y + 0.49, z, 1.31, 0.81, 1.28, p.facing);
  const weightY = -1.08 - offset;
  m.rod([-10.33, -0.34, 9.54], [-10.33, weightY, 9.54], 0.053, wire, 4);
  m.post(-10.33, 9.54, weightY - 1.08, weightY, 0.34, p.reinforced ? iron : oak, 6, 0.21, true);
}

// A brass retrofit around an older canvas mill. Mount the hoop behind
// the turning sail plane and carry the thrust back to the fixed axle.
export function flywheel(m, p, lod) {
  const n = lod === 2 ? 8 : lod ? 12 : 24;
  const point = (i, r) => [7 + r * Math.cos((i * tau) / n), p.height + r * Math.sin((i * tau) / n), -5.89];
  const r = p.radius + 0.31;
  for (let i = 0; i < n; i++) {
    if (lod === 2) {
      m.quad(point(i, r), point(i + 1, r), point(i + 1, r - 0.29), point(i, r - 0.29), brass);
    } else {
      m.rod(point(i, r), point(i + 1, r), 0.15, i % 3 ? brass : bronze, 4);
    }
    if (!(i % (n / 4))) {
      if (lod === 2) m.tri(point(0, 0), point(i, r), point(i + 0.12, r), iron);
      else m.rod(point(0, 0), point(i, r), 0.1, iron, 4);
    }
  }
}

// A folded rain collector drains into a cistern behind the greenhouse.
// Suspend the herb and mushroom baskets from the garden floor joists.
export function greenhouse(m, p, lod) {
  const y = 1.35 + 0.85 * p.site.moisture;
  m.post(-7.85, 7, 0, y, 0.48, p.facing, 6, 0.52, true);
  m.post(-7.85, 7, y, y + 0.41, 0.17, p.band, 6, 0.61);
  if (lod) return;
  m.rod([-9.7, 3.13, 7], [-7.85, y + 0.4, 7], 0.081, p.band, 5);
  m.post(-7.85, 7, y + 0.28, y + 0.31, 0.46, tint(0x4da09c), 7, 0.48, true);
  for (const s of sides) {
    const x = -7 + 1.46 * s,
      z = 7.5,
      base = -1.6 - 1.49 * p.crop;
    for (const t of sides) m.rod([x, -0.42, z + t * 0.65], [x, base, z + t * 0.44], 0.034, p.band, 4);
    m.post(x, z, base - 0.54, base, 0.39, p.frame, 7, 0.75, true);
    for (let i = 0; i < 7; i++) {
      const a = (i * tau) / 7;
      const tip = circle(1.11, base - 0.88 - p.crop * (i % 3) * 0.39, a, x, z);
      m.quad(
        circle(0.23, base, a, x, z),
        circle(0.87, base + 0.31, a - 0.24, x, z),
        tip,
        circle(0.87, base + 0.31, a + 0.24, x, z),
        p.town.fungi ? p.lamp : tint(i % 2 ? 0x75af4e : 0x3f8755),
      );
    }
  }
}
