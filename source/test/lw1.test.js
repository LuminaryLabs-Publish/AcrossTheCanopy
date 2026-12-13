import test from 'node:test';
import assert from 'node:assert/strict';
import {
  bonuses,
  capacity,
  carriedWeight,
  grant,
  items,
  newPack,
  progression,
  recipes,
  skills,
  stock,
  transact,
} from '../src/world/pack.js';

test('new pack provides complete catalog with empty stacks and starting funds', () => {
  const pack = newPack();
  for (const id of ['fiber', 'stone', 'fruit', 'resin', 'ore', 'cloth', 'gear', 'lens', 'wood', 'rope']) {
    assert.equal(pack.items[id].count, 0);
    assert.equal(typeof pack.items[id].name, 'string');
  }
  assert.equal(pack.coins, 24);
  assert.equal(pack.level, 1);
});

test('buy, sell, and gather enforce local technology and never partially charge', () => {
  const pack = newPack();
  assert.equal(transact(pack, 'buy', 'fiber', 0).ok, true);
  assert.equal(pack.items.fiber.count, 1);
  assert.equal(pack.coins, 22);
  assert.equal(transact(pack, 'buy', 'ore', 0).ok, false);
  assert.equal(pack.coins, 22);
  assert.equal(transact(pack, 'sell', 'fiber', 0).ok, true);
  assert.equal(pack.items.fiber.count, 0);
  assert.equal(pack.coins, 23);
  assert.equal(transact(pack, 'gather', 'ore', 2).ok, true);
  assert.equal(pack.items.ore.count, 1);
  assert.equal(transact(pack, 'sell', 'ore', 0).ok, false);
  assert.deepEqual(stock(2), ['ore', 'gear']);
});

test('crafting consumes exact inputs, checks workshop, and awards XP', () => {
  const pack = newPack();
  grant(pack, { items: { wood: 3, stone: 2, rope: 2, gear: 1 } });
  assert.equal(transact(pack, 'craft', 'lift_kit', 0).ok, false);
  const beforeXp = pack.xp;
  assert.equal(transact(pack, 'craft', 'lift_kit', 2).ok, true);
  assert.equal(pack.items.lift_kit.count, 1);
  assert.equal(pack.items.wood.count, 0);
  assert.equal(pack.items.gear.count, 0);
  assert.equal(pack.xp, beforeXp + recipes.lift_kit.xp);
});

test('use/equip/unequip/drop apply inventory changes and movement bonuses', () => {
  const pack = newPack();
  grant(pack, { items: { fruit: 1, canopy_boots: 1, wind_charm: 1, fiber: 2 } });
  pack.health = 70;
  assert.equal(transact(pack, 'use', 'fruit').ok, true);
  assert.equal(pack.health, 88);
  assert.equal(transact(pack, 'equip', 'canopy_boots').ok, true);
  assert.equal(transact(pack, 'equip', 'wind_charm').ok, true);
  assert.deepEqual(bonuses(pack), { speed: 1.12, glide: 1.18, jump: 1.08 });
  assert.equal(transact(pack, 'unequip', 'boots').ok, true);
  assert.equal(transact(pack, 'drop', 'fiber', 0, 2).ok, true);
  assert.equal(pack.items.fiber.count, 0);
});

test('XP rolls across level thresholds, awards points, and skills are learnable once', () => {
  const pack = newPack();
  grant(pack, { xp: 350 });
  assert.deepEqual([pack.level, pack.xp, pack.points], [3, 50, 2]);
  assert.equal(transact(pack, 'learn', 'master_rigger').ok, false);
  assert.equal(transact(pack, 'learn', 'sure_footing').ok, true);
  assert.equal(transact(pack, 'learn', 'thermal_reading').ok, true);
  assert.equal(transact(pack, 'learn', 'master_rigger').ok, false);
  grant(pack, { xp: progression.xpForNextLevel(pack.level) * 3 });
  assert.equal(transact(pack, 'learn', 'master_rigger').ok, true);
  assert.equal(transact(pack, 'learn', 'master_rigger').ok, false);
  assert.ok(bonuses(pack).speed > 1);
  assert.ok(Object.keys(items).length >= 10);
  assert.ok(Object.keys(skills).length >= 5);
});

test('pack mule expands capacity and quest grants always succeed', () => {
  const pack = newPack();
  assert.equal(capacity(pack), 30);
  grant(pack, { xp: 100 });
  assert.equal(transact(pack, 'learn', 'pack_mule').ok, true);
  assert.equal(capacity(pack), 42);
  grant(pack, { xp: 25, coins: 12, items: { lens: 1, unknown: 4 } });
  assert.equal(pack.coins, 36);
  assert.equal(pack.items.lens.count, 1);
  assert.equal(pack.xp, 25);
  assert.ok(carriedWeight(pack) <= capacity(pack));
});
