const GRAVITY = 18;
const WALK_SPEED = 4.2;
const GLIDE_SPEED = 7.2;
const THERMAL_RADIUS = 4.5;
const THERMAL_LIFT = 8;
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

function supportAt(x, z, sites, bridges) {
  let height = -Infinity;
  let kind = null;
  for (const site of sites) {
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
    return p;
  }

  const currentSupport = supportAt(p.x, p.z, sites, bridges);
  if (currentSupport && p.y >= currentSupport.y - 0.12 && p.y <= currentSupport.y + 0.08 && p.vy <= 0) {
    p.y = currentSupport.y;
    p.vy = 0;
    p.grounded = true;
    p.gliding = false;
    const safeSite = closestSite(p.x, p.z, sites);
    if (safeSite >= 0 && pointOnSite(p.x, p.z, sites[safeSite])) p.respawn = safeSite;
  } else if (p.grounded) p.grounded = false;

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
  const glideBonus = Math.max(0.25, finite(boost.glide, 1));
  const speed = (p.gliding ? GLIDE_SPEED * glideBonus : WALK_SPEED) * Math.max(0.25, finite(boost.speed, 1));
  const airSteer = p.gliding ? 1 : p.grounded ? 1 : 0.35;
  const targetVx = dx * speed * airSteer;
  const targetVz = dz * speed * airSteer;
  const response = p.grounded ? 14 : p.gliding ? 2.8 : 1.1;
  const blend = 1 - Math.exp(-response * step);
  p.vx = finite(p.vx) + (targetVx - finite(p.vx)) * blend;
  p.vz = finite(p.vz) + (targetVz - finite(p.vz)) * blend;

  const oldY = p.y;
  const oldX = p.x,
    oldZ = p.z;
  p.x += p.vx * step;
  p.z += p.vz * step;

  const thermalCenter = sites.map((site) => ({ x: finite(site.x) + 6, z: finite(site.z) }));
  const inThermal = thermalCenter.some(
    (thermal) => planarDistance(p.x, p.z, thermal.x, thermal.z) <= THERMAL_RADIUS,
  );
  if (!p.grounded) {
    if (inThermal) p.vy = Math.min(6, finite(p.vy) + THERMAL_LIFT * step);
    else p.vy = Math.max(p.gliding ? -2.25 / glideBonus : -18, finite(p.vy) - GRAVITY * step);
    if (p.gliding && inThermal) p.vy = Math.max(p.vy, 1.25);
    p.y += p.vy * step;
  }

  const landing = supportAt(p.x, p.z, sites, bridges);
  if (p.grounded && landing) p.y = landing.y;
  if (landing && oldY >= landing.y - 0.12 && p.y <= landing.y && p.vy <= 0) {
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
  if (p.y < lowest - FALL_MARGIN || !Number.isFinite(p.y + p.x + p.z)) {
    const safeIndex = clamp(Number.isInteger(p.respawn) ? p.respawn : 0, 0, sites.length - 1);
    Object.assign(p, spawn(sites[safeIndex]));
    p.respawn = safeIndex;
  }
  // Preserve a stable numeric state even if a caller supplied partial velocity.
  p.vx = finite(p.vx);
  p.vy = finite(p.vy);
  p.vz = finite(p.vz);
  return p;
}
