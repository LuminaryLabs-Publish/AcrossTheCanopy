import test from 'node:test';
import assert from 'node:assert/strict';
import { makeConfig, siteAt } from '../src/regions/atlas.js';
import { journey, unpack, worldKey } from '../src/regions/journey.js';
import { act, advance, newBook, validBook, visitor } from '../src/regions/trade.js';
import { community, roster } from '../src/regions/trade-community.js';

const config = makeConfig(41731, { version: 2 });
const origin = siteAt(config, 0, 0, 0);
const lower = siteAt(config, 0, -1, 0);
const withControls = (site, changes) => ({ ...site, r8: { ...site.r8, ...changes } });

function perform(book, site, ...steps) {
  for (const verb of steps) {
    const before = structuredClone(book);
    const message = act(book, site, verb);
    assert.notDeepEqual(book, before, verb + ' failed: ' + message);
    assert.ok(validBook(JSON.parse(JSON.stringify(book)), true));
  }
}
function reject(book, site, ...steps) {
  const before = structuredClone(book);
  for (const verb of steps) {
    act(book, site, verb);
    assert.deepEqual(book, before, verb);
  }
}

test('five technologies and three materials coexist with independent household means and class', () => {
  const levels = new Set(),
    materials = new Set();
  let merchant = false,
    worker = false;
  for (let i = -10; i < 10; i++) {
    for (let j = 0; j > -8; j--) {
      for (let k = -3; k < 3; k++) {
        const site = siteAt(config, i, j, k);
        const v = community(site);
        levels.add(v.level);
        materials.add(v.material);
        for (const p of roster(site, v, 0)) {
          if (v.material === 'wood' && p.className === 'merchant' && p.wealthBand === 'wealthy')
            merchant = true;
          if (v.level === 5 && p.className === 'worker' && p.wealthBand === 'poor') worker = true;
        }
      }
    }
  }
  assert.deepEqual(levels, new Set([1, 2, 3, 4, 5]));
  assert.deepEqual(materials, new Set(['wood', 'metal', 'hybrid']));
  assert.ok(merchant && worker);
  const low = community(withControls(origin, { technology: 0 }));
  const high = community(withControls(origin, { technology: 1 }));
  assert.deepEqual([low.level, high.level], [1, 5]);
  assert.equal(low.wealth, high.wealth);
  assert.equal(low.className, high.className);
  assert.equal(low.material, high.material);
  assert.ok(community(withControls(origin, { wealth: 1 })).wealth > high.wealth);
});

test('resources, freight and local ecology govern architecture, processing and harvest', () => {
  const remote = withControls(origin, { salvage: 0, foundry: 0, commerce: 0 });
  const port = withControls(remote, { commerce: 1 });
  const works = withControls(port, { salvage: 1, foundry: 1 });
  assert.deepEqual(
    [remote, port, works].map((s) => community(s).material),
    ['wood', 'hybrid', 'metal'],
  );
  assert.equal(community(remote).salvageYield, 0);
  assert.ok(community(works).salvageYield > 0);
  assert.ok(community(works).scrapCost < community(remote).scrapCost);
  assert.ok(visitor(newBook(), port).reserve > visitor(newBook(), remote).reserve);
  const dark = withControls(lower, { sun: 0, fungi: 0 });
  const caps = withControls(dark, { fungi: 1 });
  assert.equal(community(dark).scores.food, 0);
  assert.ok(community(caps).scores.food > 0);
  const b = newBook();
  perform(b, caps, 'frame', 'load');
  assert.equal(b.cargo.goods, 'shelf caps');
});

test('net recovery is daily, forge consumes scrap, metal returns and vent work conserve inventory', () => {
  const b = newBook();
  reject(b, origin, 'recover', 'forge', 'metal');
  perform(b, origin, 'tool', 'mill');
  reject(b, origin, 'recover');
  perform(b, origin, 'hoist', 'recover');
  reject(b, origin, 'recover');
  const net = visitor(b, origin);
  perform(b, origin, 'vent');
  reject(b, origin, 'forge', 'refit');
  perform(b, origin, 'repair', 'forge');
  assert.equal(visitor(b, origin).scrap, net.scrap - net.scrapCost);
  perform(b, origin, 'frame', 'metal');
  const ticket = b.cargo;
  reject(b, origin, 'deliver', 'glider');
  perform(b, origin, 'return');
  assert.equal(validBook({ ...b, cargo: ticket }), false);
  assert.equal(visitor(b, origin).metal, 1);
  perform(b, origin, 'vent', 'refit');
  assert.equal(visitor(b, origin).metal, 0);
  advance(b, 120, undefined, lower);
  perform(b, origin, 'recover');
  assert.equal(visitor(b, origin).scrap, 2 * net.salvageYield - net.scrapCost);
});

test('metal rides a saved lift shipment, fulfills a real shortage and reinforces the receiver once', () => {
  const saves = new Map();
  const storage = { getItem: (k) => saves.get(k), setItem: (k, v) => saves.set(k, v) };
  let game = journey(config, storage);
  for (const verb of ['tool', 'recover', 'forge', 'frame', 'metal']) game.command(verb);
  const ticket = game.s.book.cargo;
  assert.equal(validBook({ ...game.s.book, sites: {} }), false);
  assert.equal(ticket.goods, 'metal');
  const damaged = JSON.parse(saves.get(worldKey(config)));
  damaged.book.sites[origin.id].scrap = -1;
  assert.throws(() => unpack(config, JSON.stringify(damaged)));
  damaged.book.sites[origin.id].scrap = 0;
  damaged.book.cargo.bin = 'stock';
  assert.throws(() => unpack(config, JSON.stringify(damaged)));
  game = journey(config, storage);
  assert.deepEqual(game.s.book.cargo, ticket);
  game.command('down');
  for (let i = 0; i < 510 && game.s.ride; i++) game.step({}, 1 / 60);
  assert.equal(game.s.home.id, lower.id);
  const before = visitor(game.s.book, lower);
  assert.equal(before.people[3].need, 'metal');
  game.command('deliver');
  const b = game.s.book;
  assert.equal(b.receipt.goods, 'metal');
  assert.equal(b.delivered, 1);
  assert.equal(validBook({ ...b, cargo: ticket }), false);
  assert.equal(validBook(b, false), false);
  assert.doesNotMatch(visitor(b, lower).demand, /metal/);
  reject(b, lower, 'deliver', 'metal');
  game.command('reinforce');
  const resumed = journey(config, storage).s.book;
  assert.equal(visitor(resumed, lower).rating, before.rating + 2);
  assert.equal(visitor(resumed, lower).reserve, before.reserve);
  reject(resumed, lower, 'reinforce');
  assert.equal(saves.size, 1);
});

test('the premium for a missing delivery ends when reserves fill and returns after repairs', () => {
  const b = newBook();
  const source = withControls(origin, { foundry: 1, salvage: 1 });
  perform(b, source, 'tool', 'recover', 'frame', 'forge', 'metal');
  perform(b, lower, 'deliver');
  const premium = b.receipt.pay;
  perform(b, source, 'forge', 'metal');
  perform(b, lower, 'deliver');
  assert.equal(b.receipt.pay, premium - 4);
  perform(b, lower, 'vent', 'refit', 'reinforce');
  assert.match(visitor(b, lower).demand, /metal/);
  perform(b, source, 'rest', 'recover', 'forge', 'metal');
  perform(b, lower, 'deliver');
  assert.equal(b.receipt.pay, premium);
});

test('each economy curve changes its own output and keeps the legacy slot isolated', () => {
  const outputs = {
    technology: 'level',
    wealth: 'wealth',
    salvage: 'salvageYield',
    foundry: 'scrapCost',
    commerce: 'reserve',
  };
  for (const [control, field] of Object.entries(outputs)) {
    const changed = [0, 1].map((value) => {
      const curves = { [origin.profile + '/' + control + '/0']: value };
      const cfg = makeConfig(config.seed, { version: 2, curves });
      assert.notEqual(worldKey(cfg), worldKey(config));
      return visitor(newBook(), siteAt(cfg, 0, 0, 0))[field];
    });
    assert.notEqual(changed[0], changed[1], control);
  }
  const previous = makeConfig(config.seed, { version: 1 });
  assert.notEqual(worldKey(previous), worldKey(config));
  const oldSite = siteAt(previous, 0, 0, 0);
  const old = newBook();
  act(old, oldSite, 'tool');
  reject(old, oldSite, 'recover', 'forge', 'metal', 'reinforce');
  assert.equal(validBook(old, false), true);
  assert.equal(validBook(old, true), false);
});
