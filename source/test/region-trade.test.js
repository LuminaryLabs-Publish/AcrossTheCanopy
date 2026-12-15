import test from 'node:test';
import assert from 'node:assert/strict';
import { makeConfig, siteAt } from '../src/regions/atlas.js';
import { act, advance, newBook, validBook, visitor } from '../src/regions/trade.js';
import { growStand } from '../src/regions/growth.js';

const config = makeConfig(41731);
const home = siteAt(config, 0, 0, 0),
  rim = siteAt(config, 1, 0, 0),
  lower = siteAt(config, 0, -1, 0);
const reload = (value) => JSON.parse(JSON.stringify(value));
function perform(book, site, ...steps) {
  for (const verb of steps) {
    const choice = visitor(book, site).actions.find((o) => o.verb === verb);
    assert.ok(choice && !choice.disabled, verb + ' unavailable ' + choice?.reason);
    const before = reload(book);
    const message = act(book, site, verb);
    assert.notDeepEqual(book, before, message);
    assert.ok(validBook(reload(book)), message);
  }
}

function rejected(book, site, verb) {
  const before = reload(book);
  assert.equal(typeof act(book, site, verb), 'string');
  assert.deepEqual(book, before);
}

test('four stable residents per address, rotating jobs, home and family survive regeneration', () => {
  const b = newBook();
  const ids = new Set(),
    levels = new Set();
  for (let i = 0; i < 16; i++) {
    const world = makeConfig(41731, { weights: Array.from({ length: 16 }, (_, k) => Number(i === k)) });
    const site = siteAt(world, i, 0, 0);
    const v = visitor(b, site);
    levels.add(v.level);
    assert.equal(v.people.length, 4);
    for (const person of v.people) {
      assert.ok(!ids.has(person.id));
      ids.add(person.id);
      assert.equal(v.people.find((p) => p.id === person.sibling).sibling, person.id);
    }
  }
  assert.equal(levels.size, 5);
  advance(b, 4, null, rim);
  const worker = visitor(b, rim).people[1];
  assert.equal(worker.job, 'Windwright');
  assert.deepEqual([worker.x, worker.z], worker.work);
  assert.equal(visitor(b, lower).people[2].job, 'Cap grower');
  advance(b, 57, null, home);
  assert.ok(visitor(b, rim).people[1].walking);
  advance(b, 3, null, lower);
  const returned = visitor(reload(b), siteAt(makeConfig(41731), 1, 0, 0)).people[1];
  assert.deepEqual([returned.x, returned.z], worker.home);
  assert.equal(returned.id, worker.id);
  assert.equal(returned.name, worker.name);
  assert.deepEqual(b.sites, {});
});

test('tool transfers between hand and belt pouch without duplicating or changing its source', () => {
  let b = newBook();
  perform(b, home, 'tool');
  const id = b.tool;
  perform(b, home, 'stow');
  b = reload(b);
  assert.equal(b.pouch, id);
  assert.equal(b.tool, null);
  rejected(b, rim, 'tool');
  perform(b, rim, 'equip');
  assert.equal(b.tool, id);
  assert.equal(b.pouch, null);
  rejected(b, rim, 'rack');
  assert.equal(validBook({ ...b, pouch: id }), false);
  perform(b, home, 'rack', 'tool');
  assert.equal(b.tool, id);
});

test('the belt stops the hoist, a staffed mill spends stock and pauses at dusk', () => {
  let b = newBook();
  const initial = visitor(b, home);
  assert.equal(initial.hoist, true);
  perform(b, home, 'mill');
  assert.equal(visitor(b, home).hoist, false);
  assert.equal(visitor(b, home).brake, true);
  advance(b, 3, {}, home);
  b = reload(b);
  advance(b, 3, {}, home);
  const batch = visitor(b, home);
  assert.equal(batch.food, initial.food - 1);
  assert.equal(batch.meal, 1);
  perform(b, home, 'hoist');
  advance(b, 60, {}, home);
  perform(b, home, 'mill');
  advance(b, 10, { x: 3 }, home);
  assert.equal(visitor(b, home).meal, 1);
  perform(b, home, 'rest');
  assert.equal(b.day, 2);
  advance(b, 45, {}, home);
  const empty = visitor(b, home);
  assert.equal(empty.food, 0);
  assert.equal(empty.mill, false);
  assert.ok(empty.made > 1);
});

test('horizontal and vertical hand deliveries pay once, reject replay and lock the glider while loaded', () => {
  for (const receiver of [rim, lower]) {
    let b = newBook();
    const original = visitor(b, home).stock;
    rejected(b, home, 'load');
    perform(b, home, 'frame', 'load');
    assert.equal(visitor(b, home).stock, original - 1);
    rejected(b, home, 'glider');
    rejected(b, home, 'deliver');
    rejected(b, receiver, 'return');
    const cancelled = b.cargo;
    perform(b, home, 'return');
    assert.equal(validBook({ ...b, cargo: cancelled }), false);
    assert.equal(visitor(b, home).stock, original);
    perform(b, home, 'load');
    b = reload(b);
    const cargo = b.cargo,
      initial = b.credits;
    perform(b, receiver, 'deliver');
    assert.equal(b.credits, initial + b.receipt.pay);
    assert.equal(b.receipt.to, receiver.id);
    assert.equal(b.delivered, 1);
    rejected(b, receiver, 'deliver');
    const stale = { ...reload(b), cargo };
    assert.equal(validBook(stale), false);
    rejected(stale, receiver, 'deliver');
    perform(b, receiver, 'glider');
    assert.equal(b.rig, 'glider');
  }
});

test('a fungal relief load changes food demand and the second offer', () => {
  const b = newBook();
  perform(b, lower, 'mill', 'frame', 'load');
  assert.equal(b.cargo.goods, 'shelf caps');
  const prior = visitor(b, rim).demand;
  perform(b, rim, 'deliver');
  const first = b.receipt.pay;
  assert.notEqual(visitor(b, rim).demand, prior);
  assert.equal(visitor(b, rim).meal, 1);
  perform(b, lower, 'load');
  perform(b, rim, 'deliver');
  assert.ok(b.receipt.pay < first);
});

test('a weak anchor consumes nothing until braced. A shelter persists and makes rest free', () => {
  let b = newBook();
  const site = { ...home, age: 0, density: 0 };
  perform(b, site, 'plan');
  const v = visitor(b, site);
  assert.equal(v.anchor, growStand(site, b.day).trees[0].id);
  rejected(b, site, 'build');
  perform(b, site, 'cancel');
  assert.equal(visitor(b, site).beams, v.beams);
  perform(b, site, 'tool', 'plan');
  rejected(b, site, 'build');
  perform(b, site, 'brace', 'build');
  b = reload(b);
  assert.equal(visitor(b, site).shelter, true);
  assert.equal(visitor(b, site).beams, v.beams - 3);
  rejected(b, site, 'build');
  const marks = b.credits;
  perform(b, site, 'rest');
  assert.equal(b.credits, marks);
});

test('vent failure transfers weight to cables and stops the drive until a paid repair', () => {
  const b = newBook();
  const initial = visitor(b, home);
  advance(b, 1, { ventFailed: true }, home);
  const failed = visitor(b, home);
  assert.ok(failed.load > initial.load);
  assert.equal(failed.brake, true);
  rejected(b, home, 'mill');
  rejected(b, home, 'repair');
  perform(b, home, 'tool', 'repair');
  const repaired = visitor(b, home);
  assert.equal(repaired.load, initial.load);
  assert.equal(repaired.beams, initial.beams - 1);
  assert.equal(repaired.hoist, true);
  rejected(b, home, 'repair');
});

test('an optional roll call can stay open, be declined elsewhere or be answered once', () => {
  let b = newBook();
  perform(b, home, 'decline', 'frame', 'load');
  assert.equal(visitor(b, home).hoist, true);
  perform(b, rim, 'deliver', 'accept');
  rejected(b, rim, 'reply');
  perform(b, lower, 'mill', 'rest');
  b = reload(b);
  assert.equal(b.lead.from, rim.id);
  perform(b, lower, 'reply');
  rejected(b, lower, 'finish');
  perform(b, rim, 'finish');
  assert.ok(visitor(b, rim).answered);
  assert.equal(b.lead, null);
  rejected(b, rim, 'finish');
  rejected(b, home, 'accept');
});

test('clock and state stay consistent on a single rest, small steps and away visits', () => {
  const a = newBook();
  perform(a, home, 'mill');
  const b = reload(a);
  advance(a, 120, null, home);
  for (let i = 0; i < 480; i++) advance(b, 0.25, {}, home);
  assert.deepEqual(a, b);
  advance(a, 360, null, rim);
  const snapshot = reload(a);
  assert.deepEqual(visitor(a, home), visitor(reload(a), home));
  assert.deepEqual(a, snapshot);
  advance(a, NaN, {}, home);
  advance(a, -1, {}, home);
  assert.deepEqual(a, snapshot);
  assert.equal(validBook({ ...a, day: 17 }), false);
  assert.equal(validBook({ ...a, sites: { [home.id]: { ...a.sites[home.id], stock: -1 } } }), false);
});
