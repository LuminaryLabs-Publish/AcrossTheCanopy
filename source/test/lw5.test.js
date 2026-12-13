import test from 'node:test';
import assert from 'node:assert/strict';
import { fly, spawn } from '../src/world/flight.js';

const sites = [
  { id: 0, name: 'Stonewake', x: 0, y: 38, z: 0, r: 16 },
  { id: 1, name: 'Reedbank', x: 40, y: 60, z: 0, r: 16 },
  { id: 2, name: 'Brassmarket', x: 80, y: 82, z: 0, r: 16 },
  { id: 3, name: 'Ventworks', x: 120, y: 104, z: 0, r: 16 },
  { id: 4, name: 'Crown Hall', x: 160, y: 126, z: 0, r: 16 },
];
const bridges = sites.slice(0, -1).map((site, i) => ({ a: i, b: i + 1, width: 4 }));
const tick = (p, controls = {}, count = 1, boost = {}) => {
  for (let i = 0; i < count; i += 1) fly(p, controls, 1 / 60, sites, bridges, boost);
  return p;
};

test('LW5 spawn begins five metres along positive z on the site deck', () => {
  assert.deepEqual(spawn(sites[0]), {
    x: 0,
    y: 38,
    z: 5,
    vx: 0,
    vy: 0,
    vz: 0,
    grounded: true,
    gliding: false,
    respawn: 0,
    _jumpDown: false,
  });
});

test('LW5 walking follows normalized world direction and stays grounded on a deck', () => {
  const p = spawn(sites[0]);
  tick(p, { dx: 4, dz: 0 }, 30);
  assert.ok(p.x > 1.5 && p.x < 2.4, `unexpected walk distance ${p.x}`);
  assert.equal(p.y, 38);
  assert.equal(p.grounded, true);
});

test('LW5 jump is edge-triggered and held glide steers while descending', () => {
  const p = spawn(sites[0]);
  p.x = 14;
  tick(p, { jump: true }, 1);
  const initialLift = p.y;
  tick(p, { jump: true, dx: 1 }, 20);
  assert.ok(p.y > initialLift + 1);
  tick(p, { jump: false, glide: true, dx: 1 }, 45);
  assert.equal(p.gliding, true);
  assert.ok(p.x > 1);
  assert.ok(p.vy >= -2.25);
});

test('LW5 thermals lift gliders at the documented site offset', () => {
  const p = spawn(sites[0]);
  p.x = 6;
  p.z = 0;
  p.y = 44;
  p.vy = -1;
  p.grounded = false;
  p.gliding = true;
  tick(p, { glide: true }, 60);
  assert.ok(p.y > 44, `thermal failed to lift player: ${p.y}`);
  assert.ok(p.vy > 0);
});

test('LW5 bridges support walking and permit landing from above', () => {
  const p = { x: 20, y: 54, z: 0, vx: 0, vy: -5, vz: 0, grounded: false, gliding: false, respawn: 0 };
  tick(p, {}, 40);
  assert.equal(p.grounded, true);
  assert.ok(Math.abs(p.y - 49) < 0.01);
  tick(p, { dx: 1 }, 15);
  assert.ok(p.x > 20);
  assert.equal(p.grounded, true);
});

test('LW5 records safe site landings and recovers a deep fall there', () => {
  const p = { x: 42, y: 60, z: 2, vx: 0, vy: 0, vz: 0, grounded: true, gliding: false, respawn: 0 };
  tick(p);
  assert.equal(p.respawn, 1);
  p.y = -100;
  p.vy = -50;
  p.grounded = false;
  tick(p);
  assert.equal(p.x, 40);
  assert.equal(p.y, 60);
  assert.equal(p.z, 5);
  assert.equal(p.grounded, true);
});

test('LW5 accepts skill bonuses and recovers corrupt coordinates safely', () => {
  const p = spawn(sites[0]);
  tick(p, { jump: true }, 1, { jump: 1.5, speed: 1.2 });
  assert.ok(p.vy > 7.2);
  p.x = NaN;
  tick(p);
  assert.deepEqual([p.x, p.y, p.z], [0, 38, 5]);
});
