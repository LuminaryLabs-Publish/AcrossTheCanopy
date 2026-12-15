import test from 'node:test';
import assert from 'node:assert/strict';
import { createExpedition, fresh, valid } from '../src/world/expedition.js';
import { sites, bridges } from '../src/world/sites.js';
import { offer } from '../src/world/exchange.js';
import { makeSkeleton } from '../src/world/giant.js';
import meshes from '../src/world/market-mesh.js';
import { spawn, fly } from '../src/world/flight.js';

test('market migration, atomic barter, rest, price change and persistence', () => {
  const old = fresh();
  delete old.orders;
  old.runs = 3;
  const game = createExpedition(old);
  const s = game.read();
  assert.equal(s.runs, 3);
  const before = game.save();
  game.act('exchange');
  assert.deepEqual(game.save(), before);
  for (let i = 1; i <= 3; i++) {
    const { cost, give, take } = offer(s, 0);
    for (let j = 0; j < cost; j++) game.act('gather', give);
    game.act('exchange');
    assert.equal(s.pack.items[take].count, 1);
    assert.equal(s.pack.items[give].count, 0);
    assert.equal(s.orders[0].total, i);
    const receipt = game.save();
    game.act('exchange');
    assert.deepEqual(game.save(), receipt);
    game.act('rest');
  }
  const saved = game.save();
  assert.deepEqual(createExpedition(saved).read().orders, s.orders);
  const standard = fresh();
  standard.day = s.day;
  assert.ok(offer(s, 0).cost < offer(standard, 0).cost);
  saved.orders[0].total = -3;
  assert.equal(valid(saved), false);
});

test('all decks admit a grounded launch, approach brake and safe recovery', () => {
  for (const site of sites) {
    const p = spawn(site);
    const tick = (p, controls, n) => {
      for (let j = 0; j < n; j++) fly(p, controls, 1 / 60, sites, bridges);
    };
    tick(p, { climb: true }, 5);
    assert.equal(p.y, site.y);
    p.x += 7.65;
    p.z = site.z - 8.35;
    tick(p, { climb: true }, 205);
    tick(p, {}, 3);
    assert.equal(p.y, site.y + 10);
    assert.equal(p.grounded, true);
    assert.equal(p.respawn, site.id);
    tick(p, { jump: true, glide: true, dz: -1 }, 1);
    tick(p, { glide: true, dz: -1 }, 60);
    assert.equal(p.gliding, true);
    const brake = { ...p };
    tick(brake, { glide: true, dz: -1, brake: true }, 60);
    tick(p, { glide: true, dz: -1 }, 60);
    assert.ok(Math.abs(brake.vz) < Math.abs(p.vz) && brake.y > p.y);
    p.y = -90;
    tick(p, {}, 1);
    assert.equal(p.y, site.y);
    assert.equal(p.respawn, site.id);
  }
});

test('market meshes stay finite and support roots track actual parent centre', () => {
  for (const mesh of Object.values(meshes)) {
    assert.ok(mesh.length > 0 && mesh.length % 30 === 0);
    assert.ok(mesh.every(Number.isFinite));
  }
  const { wood } = makeSkeleton(sites, 3);
  for (const b of wood.filter((b) => b.parent === 'main')) {
    const [x, y, z] = b.path[0];
    assert.ok(
      wood[0].path.some(([a, h, c]) => a === x && c === z && Math.abs(h - y) < 0.51),
      b.id,
    );
  }
});
