import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeConfig, siteAt, nearestSite } from '../src/regions/atlas.js';
import { createTerrain } from '../src/regions/routes.js';
import { airAt, stepPilot } from '../src/regions/soar.js';
import { courier, flyer } from '../src/world/courier.js';
import { fly, spawn, ventLift } from '../src/world/flight.js';
import { sites, service } from '../src/world/sites.js';

const config = makeConfig();
const start = siteAt(config, 0, 0, 0),
  north = siteAt(config, 0, 0, -1);
const still = { x: 0, y: 0, z: 0 };
const launch = () => ({ x: 0, y: 96, z: 5, grounded: true });
const voidBelow = () => -Infinity;
const h = 1 / 60;
const tick = (p, input, n, air = still) => {
  for (let j = 0; j < n; j++) stepPilot(p, input, h, air, voidBelow);
};

test('R04 air reverses in exposed lanes, rises at bright rims, and joins at cell boundaries', () => {
  const at = (t, site = start) => airAt(site, 0, 96, -26, t);
  const a = at(0),
    b = at(90);
  assert.ok(a.z < -1 && Math.abs(a.z + b.z) < 1e-9 && a.y > 8);
  assert.ok(at(0, { ...start, light: 0 }).y < a.y * 0.4);
  const calm = at(0, { ...start, wind: 0 });
  assert.ok(calm.y > 8 && Math.hypot(calm.x, calm.z) === 0);
  assert.ok(Math.abs(airAt(start, 0, 96, 0, 0).z) < Math.abs(a.z) * 0.4);
  assert.ok(airAt(start, 0, 96, -49, 0).y < 0);
  assert.deepEqual(airAt(start, 0, 96, -56, 4), airAt(north, 0, 96, -56, 4));
  assert.deepEqual(airAt(start, 0, 60, 0, 4), airAt(siteAt(config, 0, -1, 0), 0, 60, 0, 4));
  assert.throws(() => airAt(start, NaN, 1, 1, 1), TypeError);
});

test('R04 walk, run, jump and open wings once even on a long frame', () => {
  const p = launch(),
    support = () => 96;
  stepPilot(p, { forward: 1 }, 0.2, still, support);
  assert.ok(p.grounded && p.vz < -4);
  stepPilot(p, { forward: 1, run: true }, 0.2, still, support);
  assert.ok(p.vz < -9);
  stepPilot(p, { jump: true }, 0.1, still, support);
  assert.ok(!p.grounded && !p.gliding && p.vy > 0);
  stepPilot(p, { jump: true }, 0.1, still, support);
  assert.ok(p.gliding && p.wings > 0 && p.wings < 1);
  stepPilot(p, { glide: true }, 0.1, still, support);
  const speed = p.airspeed;
  stepPilot(p, { glide: true }, h, still, support);
  assert.ok(p.gliding && p.airspeed <= speed);
});

test('R04 dive and recovery trade altitude and airspeed without producing energy', () => {
  const p = launch();
  tick(p, { glide: true }, 1);
  tick(p, {}, 59);
  const energy = () => 16 * p.y + 0.5 * p.airspeed ** 2;
  let e = energy();
  for (let i = 0; i < 240; i++) {
    tick(p, { dive: i < 120, climb: i >= 120 }, 1);
    assert.ok(energy() < e);
    e = energy();
    if (i === 119) assert.ok(p.vy < -24 && p.airspeed > 32 && p.fov > 90);
  }
  assert.ok(p.vy > 6 && p.airspeed < 26 && p.y < 96);
});

test('R04 turns bank into the arc, and air-relative trajectories agree under uniform translation', () => {
  const p = launch();
  tick(p, { glide: true }, 1);
  const wind = { x: 3, y: 2, z: -1 };
  const q = { ...p, vx: p.vx + wind.x, vy: p.vy + wind.y, vz: p.vz + wind.z };
  for (const [pilot, air] of [
    [p, still],
    [q, wind],
  ])
    tick(pilot, { right: 1 }, 60, air);
  assert.ok(p.x > 6 && p.bank < 0 && p.facing < -0.9);
  for (const axis of ['x', 'y', 'z']) assert.ok(Math.abs(q[axis] - p[axis] - wind[axis]) < 1e-8);
  assert.ok(Math.abs(q.airspeed - p.airspeed) < 1e-8);
});

test('R04 repeatable north approach with two loadings over generated route and deck', () => {
  const { floor, resolve } = createTerrain(config);
  function attempt(load) {
    const p = launch();
    let top = 96;
    for (let i = 0; i < 540; i++) {
      const site = nearestSite(config, p.x, p.y, p.z);
      const wind = airAt(site, p.x, p.y, p.z, i * h);
      stepPilot(p, { glide: !i, yaw: -0.0256, forward: 1, brake: p.z < north.z + 21 }, h, wind, floor, load);
      resolve(p, site, 0, []);
      top = Math.max(top, p.y);
      if (p.grounded) break;
    }
    assert.ok(p.grounded && !p.gliding && p.y === north.y);
    assert.ok(Math.hypot(p.x - north.x, p.z - north.z) < 8);
    assert.ok(p.impact > 0 && p.impact < 3);
    return { p, top };
  }
  const empty = attempt(0),
    full = attempt(1);
  assert.ok(empty.top > full.top && empty.p.z < full.p.z);
  assert.deepEqual(empty, attempt(0));
});

test('R04 a missed platform stays overhead and the next lower deck catches a fast descent', () => {
  const p = { x: 0, y: 95, z: 0, grounded: false, vy: -47 };
  const floor = (x, z, ceiling) => (ceiling >= 96 ? 96 : ceiling >= 24 ? 24 : -Infinity);
  stepPilot(p, {}, 0.25, still, floor);
  assert.ok(!p.grounded && p.y < 85);
  for (let i = 0; i < 6; i++) stepPilot(p, {}, 0.25, still, floor);
  assert.ok(p.grounded && p.y === 24 && p.vy === 0);
});

test('R04 wing hinges spread smoothly and rotated model normals remain unit length', () => {
  let previous = 0;
  for (const wings of [0.03, 0.25, 0.5, 0.75, 1]) {
    const bind = courier(0, true, {}, wings);
    const posed = flyer({
      p: { x: 1, y: 50, z: 10, wings, gliding: true, facing: 1, tilt: -0.6, bank: 0.9 },
    });
    let span = 0;
    for (let i = 0; i < bind.length; i += 10) {
      span = Math.max(span, Math.abs(bind[i]));
      assert.ok(Math.abs(Math.hypot(posed[i + 3], posed[i + 4], posed[i + 5]) - 1) < 0.002);
    }
    assert.ok(span > previous);
    previous = span;
  }
});

test('Common Lift vent is a single field with feathered edges, and freight costs height', () => {
  const { ventX, ventZ } = service(sites[0]);
  const lift = (x) => ventLift(ventX + x, ventZ, sites);
  assert.ok(lift(0) > lift(4.5) && lift(4.5) > lift(5) && lift(6) === 0);
  const p = { ...spawn(sites[0]), y: 55, grounded: false, gliding: true },
    q = { ...p };
  for (let j = 0; j < 60; j++) {
    fly(p, { glide: true, dz: -1 }, h, sites);
    fly(q, { glide: true, dz: -1 }, h, sites, [], { load: 1 });
  }
  assert.ok(q.y < p.y - 0.3);
});
