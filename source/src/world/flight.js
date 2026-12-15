import {footing} from './survey.js';
import { service, repairWalk } from './sites.js';
const GRAVITY = 18;
const WALK_SPEED = 4.2;
const GLIDE_SPEED = 10.6;
const THERMAL_RADIUS = 4.5;
const THERMAL_LIFT = 8.2;
const FALL_MARGIN = 32;

const finite = (value, fallback = 0) => (Number.isFinite(Number(value)) ? Number(value) : fallback);
const clamp = (value, low, high) => Math.max(low, Math.min(high, value));
const siteHeight = (site) => finite(site?.y, 0);
const siteRadius = (site) => Math.max(0, finite(site?.r, 16));
const planarDistance = (x1, z1, x2, z2) => Math.hypot(x1 - x2, z1 - z2);

function siteIndex(site, sites) {
  if (Number.isInteger(site)) return site;
  return sites.indexOf(site);
}

function pointOnSite(x, z, site) {
  return planarDistance(x, z, finite(site?.x), finite(site?.z)) <= siteRadius(site);
}

function bridgeSupport(x, z, bridge, sites) {
  const a = sites[siteIndex(bridge?.a, sites)];
  const b = sites[siteIndex(bridge?.b, sites)];
  if (!a || !b) return null;
  const ax = finite(a.x),
    az = finite(a.z),
    bx = finite(b.x),
    bz = finite(b.z);
  const dx = bx - ax,
    dz = bz - az;
  const lengthSquared = dx * dx + dz * dz;
  if (lengthSquared < 1e-8) return null;
  const t = clamp(((x - ax) * dx + (z - az) * dz) / lengthSquared, 0, 1);
  const nearestX = ax + dx * t,
    nearestZ = az + dz * t;
  const halfWidth = Math.max(0.5, finite(bridge.width, 4) / 2);
  if (planarDistance(x, z, nearestX, nearestZ) > halfWidth) return null;

  // The ramp meets each circular site deck at its center elevation. This
  // keeps the last r-1 metres of each approach level with the landing deck.
  const length = Math.sqrt(lengthSquared);
  const endInset = Math.min(1, Math.max(0, (siteRadius(a) - 1) / length));
  const startInset = Math.min(1, Math.max(0, (siteRadius(b) - 1) / length));
  const rampT = t <= endInset ? 0 : t >= 1 - startInset ? 1 : (t - endInset) / (1 - endInset - startInset);
  return siteHeight(a) + (siteHeight(b) - siteHeight(a)) * rampT;
}

function supportAt(x, z, sites, bridges, feet) {
  let height = -Infinity;
  let kind = null;
  for (const site of sites) {
    const deck=repairWalk(site,x,z);
    if(deck!==null && deck>height) { height=deck;kind='walk'; }
    const rail=service(site);
    // One-way launch boards never replace the safe deck beneath them.
    if (
      feet >= rail.top - .12 &&
      Math.abs(x - rail.x) <= 1.56 &&
      z - rail.z >= -2.47 &&
      z - rail.z <= .29 &&
      rail.top > height
    ) {
      height = rail.top;
      kind = 'perch';
    }
    if (pointOnSite(x, z, site) && siteHeight(site) > height) {
      height = siteHeight(site);
      kind = 'site';
    }
  }
  for (const bridge of bridges) {
    const ramp = bridgeSupport(x, z, bridge, sites);
    if (ramp !== null && ramp > height) {
      height = ramp;
      kind = 'bridge';
    }
  }
  const stop=footing(x,z,feet);
  if(stop!==null&&stop>height)return {y:stop,kind:'survey'};
  return kind ? { y: height, kind } : null;
}

function closestSite(x, z, sites) {
  let index = -1,
    best = Infinity;
  for (let i = 0; i < sites.length; i += 1) {
    const d = planarDistance(x, z, finite(sites[i]?.x), finite(sites[i]?.z));
    if (d < best) {
      best = d;
      index = i;
    }
  }
  return index;
}

export function spawn(site) {
  return {
    x: finite(site?.x),
    y: siteHeight(site),
    z: finite(site?.z) + 5,
    vx: 0,
    vy: 0,
    vz: 0,
    grounded: true,
    gliding: false,
    respawn: Number.isInteger(site?.id) ? site.id : 0,
    _jumpDown: false,
  };
}

// Authored service vents are the sole source of vertical wind on this route.
// The smooth outer band prevents a hard switch at the edge of a column.
export function ventLift(x, z, sites) {
  let nearest = Infinity;
  for (const site of sites) {
    const { ventX, ventZ } = service(site);
    nearest = Math.min(nearest, planarDistance(x, z, ventX, ventZ));
  }
  const f = clamp((THERMAL_RADIUS + .65 - nearest) / 1.8, 0, 1);
  return THERMAL_LIFT * f * f * (3 - 2 * f);
}

const ease = (from, to, rate, step) => from + (to - from) * (1 - Math.exp(-rate * step));

function steerWing(p, dx, dz, step, boost, braking, up) {
  const gear = Math.max(.25, finite(boost.glide, 1));
  const load = clamp(finite(boost.load), 0, 1);
  const speed = Math.hypot(p.vx, p.vz);
  const request = Math.hypot(dx, dz);
  const aim = Math.atan2(-dx, -dz);
  const yaw = speed > .1 ? Math.atan2(-p.vx, -p.vz) : aim;
  const delta = request ? Math.atan2(Math.sin(aim - yaw), Math.cos(aim - yaw)) : 0;
  const limit = (braking ? 4.8 : 3.4) * (1 - .15 * load);
  const turn = clamp(6 * delta, -limit, limit);
  const course = yaw + turn * step;
  const trim = GLIDE_SPEED * gear * Math.max(.25, finite(boost.speed, 1));
  // A neutral stick coasts, so releasing the stick to look around doesn't
  // stop flight. Launching in a vent without moving stays in the column.
  const desired = request ? trim * request : Math.min(trim, speed);
  const along = ease(speed, desired * (braking ? .35 : 1), braking ? 4.1 : request ? 3.1 : .24, step);
  p.vx = -Math.sin(course) * along;
  p.vz = -Math.cos(course) * along;
  p.bank = ease(finite(p.bank), turn / limit * .76, 7, step);

  const loading = .48 * load + 1.45 * p.bank ** 2;
  const flare = braking ? clamp((speed - .35 * trim) / trim, 0, 1) : 0;
  const sink = ((braking ? 1.48 : 2.03) + loading - 1.8 * flare) / gear;
  const relative = p.vy - up;
  // Keep the jump arc, then let the wing settle into the local air.
  p.vy = up + (relative > .2 ? Math.max(0, relative - GRAVITY * .78 * step)
    : ease(relative, -sink, 6.5, step));
  p.tilt = ease(finite(p.tilt), braking ? .18 : clamp(Math.atan2(p.vy, along + 2) * .6, -.4, .35), 6, step);
}

/** Advance a player in world space. Controls are held values; jump is edge-triggered. */
export function fly(p, controls = {}, dt = 1 / 60, sites = [], bridges = [], boost = {}) {
  if (!p || typeof p !== 'object') throw new TypeError('fly requires a mutable player state.');
  const step = clamp(finite(dt), 0, 1 / 60);
  if (step === 0 || !sites.length) return p;
  const positionIsFinite = [p.x, p.y, p.z].every((value) => Number.isFinite(Number(value)));
  if (!positionIsFinite) {
    const safeIndex = clamp(Number.isInteger(p.respawn) ? p.respawn : 0, 0, sites.length - 1);
    Object.assign(p, spawn(sites[safeIndex]));
    p.respawn = safeIndex;
    p.bank = p.tilt = p.wings = p.airspeed = p.impact = 0;
    return p;
  }

  p.impact = 0;
  p.vx = finite(p.vx);
  p.vy = finite(p.vy);
  p.vz = finite(p.vz);
  const currentSupport = supportAt(p.x, p.z, sites, bridges, p.y);
  if (
    (!p.climbing || p.grounded) &&
    currentSupport &&
    p.y >= currentSupport.y - 0.12 &&
    p.y <= currentSupport.y + 0.08 &&
    p.vy <= 0
  ) {
    p.y = currentSupport.y;
    p.vy = 0;
    p.grounded = true;
    p.gliding = false;
    const safeSite = closestSite(p.x, p.z, sites);
    if (currentSupport.kind === 'site' && safeSite >= 0 && pointOnSite(p.x, p.z, sites[safeSite]))
      p.respawn = safeSite;
  } else if (p.grounded) p.grounded = false;

  // The rail is offset from both the bridge and the thermal. Hold to stay
  // attached at the top. Releasing into a glide preserves launch height.
  const rail = sites.find(
    (s) => p.y >= s.y - 0.08 && p.y <= service(s).top + .1 && Math.hypot(p.x - service(s).x, p.z - service(s).z) < 1.25,
  );
  p.climbing = Boolean(rail && controls.climb && !controls.glide);
  if (p.climbing) {
    p.x = service(rail).x;
    p.z = service(rail).z;
    p.y = Math.min(service(rail).top, p.y + step * (controls.run ? 4.8 : 3.1));
    p.grounded = p.y >= service(rail).top;
    p.gliding = p._jumpDown = false;
    p.vx = p.vz = p.vy = 0;
    p.bank = p.tilt = p.wings = p.airspeed = 0;
    return p;
  }
  const jumpDown = controls.jump === true;
  if (p.grounded && jumpDown && !p._jumpDown) {
    p.vy = 7.2 * Math.max(0.5, finite(boost.jump, 1));
    p.grounded = false;
  }
  p._jumpDown = jumpDown;
  p.gliding = !p.grounded && controls.glide === true;

  let dx = finite(controls.dx),
    dz = finite(controls.dz);
  const inputLength = Math.hypot(dx, dz);
  if (inputLength > 1) {
    dx /= inputLength;
    dz /= inputLength;
  }
  const up = p.grounded ? 0 : ventLift(p.x, p.z, sites);
  p.wings = ease(finite(p.wings), p.gliding ? 1 : 0, p.gliding ? 9 : 8, step);
  if (p.gliding) {
    steerWing(p, dx, dz, step, boost, controls.brake, up);
  } else {
    const speed = WALK_SPEED * Math.max(.25, finite(boost.speed, 1)) * (p.grounded ? 1 : .35);
    p.vx = ease(p.vx, dx * speed, p.grounded ? 14 : 1.1, step);
    p.vz = ease(p.vz, dz * speed, p.grounded ? 14 : 1.1, step);
    p.bank = ease(finite(p.bank), 0, 10, step);
    p.tilt = ease(finite(p.tilt), 0, 10, step);
    if (!p.grounded) p.vy = clamp(p.vy + (3.2 * up - GRAVITY) * step, -18, Math.max(7.2, p.vy));
  }
  p.airspeed = Math.hypot(p.vx, p.vy - up, p.vz);
  const oldY = p.y;
  p.x += p.vx * step;
  p.z += p.vz * step;
  if (!p.grounded) p.y += p.vy * step;

  const landing = supportAt(p.x, p.z, sites, bridges, oldY);
  if (p.grounded && landing) p.y = landing.y;
  if (landing && oldY >= landing.y - 0.12 && p.y <= landing.y && p.vy <= 0) {
    if (!p.grounded) p.impact = -p.vy;
    p.y = landing.y;
    p.vy = 0;
    p.grounded = true;
    p.gliding = false;
    if (landing.kind === 'site') {
      const landedAt = closestSite(p.x, p.z, sites);
      if (landedAt >= 0 && pointOnSite(p.x, p.z, sites[landedAt])) p.respawn = landedAt;
    }
  }

  // Avoid tunnelling through a deck during unusually large caller deltas.
  if (!p.grounded && oldY > p.y && landing && oldY >= landing.y && p.y < landing.y) {
    p.y = landing.y;
    p.vy = 0;
    p.grounded = true;
    p.gliding = false;
  }

  const lowest = Math.min(...sites.map(siteHeight));
  if (p.y < (p.x<-25?-132:lowest) - FALL_MARGIN || !Number.isFinite(p.y + p.x + p.z)) {
    const safeIndex = clamp(Number.isInteger(p.respawn) ? p.respawn : 0, 0, sites.length - 1);
    Object.assign(p, spawn(sites[safeIndex]));
    p.respawn = safeIndex;
    p.bank = p.tilt = p.wings = p.airspeed = p.impact = 0;
  }
  // Preserve a stable numeric state even if a caller supplied partial velocity.
  p.vx = finite(p.vx);
  p.vy = finite(p.vy);
  p.vz = finite(p.vz);
  return p;
}
