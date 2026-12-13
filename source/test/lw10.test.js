import assert from 'node:assert/strict';
import test from 'node:test';
import { createExpedition } from '../src/world/expedition.js';
import { quests } from '../src/world/campaign.js';
import { sites } from '../src/world/sites.js';

const tick = 1 / 60;

function walkTo(game, destination, stopRadius = sites[destination].r - 4) {
  const target = sites[destination];
  let steps = 0;
  while (Math.hypot(game.read().p.x - target.x, game.read().p.z - target.z) > stopRadius) {
    const p = game.read().p;
    const dx = target.x - p.x;
    const dz = target.z - p.z;
    const length = Math.hypot(dx, dz);
    assert.ok(length > 0, `player did not reach ${target.name}`);
    game.step({ dx: dx / length, dz: dz / length, run: true }, tick);
    assert.ok(
      game.read().p.grounded,
      `bridge route to ${target.name} should remain walkable at ${JSON.stringify(game.read().p)} after ${steps} steps`,
    );
    assert.ok([game.read().p.x, game.read().p.y, game.read().p.z].every(Number.isFinite));
    assert.ok(++steps < 2000, `walking to ${target.name} exceeded the route budget`);
  }
  assert.ok(Math.abs(game.read().p.y - target.y) < 0.3, `player should arrive at ${target.name}'s deck`);
  assert.ok(game.read().seen.includes(destination), `${target.name} should be discovered on landing`);
}

function walkRoute(game, from, to) {
  // Start each bridge from its centerline; the spawn point is deliberately
  // five metres off-center, which is useful on a deck but outside a narrow span.
  walkTo(game, from, 1);
  const direction = Math.sign(to - from);
  for (let site = from + direction; site !== to + direction; site += direction) {
    walkTo(game, site, site === to ? sites[site].r - 4 : 1);
  }
}

function travelTo(game, destination) {
  const current = game.read().p.respawn;
  if (current === destination) return walkTo(game, destination);
  walkRoute(game, current, destination);
}

function action(game, verb, id, site, pattern) {
  assert.match(game.act(verb, id), pattern);
  if (site !== undefined) assert.equal(game.read().p.respawn, site);
}

function talkAndResolve(game, index, choice = 0) {
  const quest = quests[index];
  travelTo(game, quest.site);
  const greeting = game.act('talk', quest.npc);
  assert.ok(
    typeof greeting === 'string' && greeting.length > 0,
    `${quest.id} should have a local crew conversation`,
  );

  const before = game.read().pack;
  const beforeCounts = Object.fromEntries(
    Object.keys(quest.costs ?? {}).map((id) => [id, before.items[id].count]),
  );
  const message = game.act('quest', quest.id, choice);
  assert.ok(message.length > 0);
  assert.ok(game.read().campaign.done.includes(quest.id), `${quest.id} should resolve at its own settlement`);

  // Costs are committed exactly once, before the quest reward is granted.
  for (const [id, cost] of Object.entries(quest.costs ?? {})) {
    const reward = quest.reward?.items?.[id] ?? 0;
    assert.equal(
      game.read().pack.items[id].count,
      beforeCounts[id] - cost + reward,
      `${quest.id} should consume ${id} and then grant its reward`,
    );
  }
  return message;
}

function gather(game, id, site, amount = 1) {
  travelTo(game, site);
  for (let i = 0; i < amount; i += 1) action(game, 'gather', id, site, /Gathered/);
}

test('LW10 runs The Common Lift through real expedition actions, traversal, gear, saves, and both endings', () => {
  const game = createExpedition();
  assert.deepEqual(game.read().seen, [0]);
  assert.deepEqual(game.read().campaign.done, []);
  assert.equal(game.read().pack.coins, 24);

  // Stonewake conversations establish the first two records and award the rope.
  talkAndResolve(game, 0);
  talkAndResolve(game, 1);

  // Reach the looms over the actual bridge and weave the line from earned materials.
  walkRoute(game, 0, 1);
  talkAndResolve(game, 2);
  action(game, 'craft', 'cloth', 1, /Crafted/);
  talkAndResolve(game, 3);

  walkRoute(game, 1, 2);
  talkAndResolve(game, 4);

  // The public lift kit needs the real local inputs, crafted at their workshops.
  gather(game, 'wood', 0, 3);
  gather(game, 'stone', 0, 2);
  gather(game, 'fiber', 0, 6);
  walkRoute(game, 0, 1);
  action(game, 'craft', 'rope', 1, /Crafted/);
  action(game, 'craft', 'rope', 1, /Crafted/);
  walkRoute(game, 1, 2);
  action(game, 'craft', 'lift_kit', 2, /Crafted/);
  talkAndResolve(game, 5);

  // Gather vent resin and Brassmarket test materials at their real sources.
  gather(game, 'resin', 1);
  walkRoute(game, 1, 2);
  gather(game, 'gear', 2);
  gather(game, 'ore', 2);
  walkRoute(game, 2, 3);
  talkAndResolve(game, 6);
  talkAndResolve(game, 7);

  walkRoute(game, 3, 4);
  talkAndResolve(game, 8);

  // Save after the witnesses have assented, then restore the real expedition.
  talkAndResolve(game, 9);
  const checkpoint = game.save();
  assert.deepEqual(checkpoint, game.read());
  const resumed = createExpedition(checkpoint);
  assert.deepEqual(resumed.read(), checkpoint);
  assert.equal(resumed.read().campaign.ending, null);

  // The rewarded cloth, resin, and lens make actual wearable glide gear.
  walkRoute(resumed, 4, 3);
  action(resumed, 'craft', 'wind_charm', 3, /Crafted/);
  action(resumed, 'equip', 'wind_charm', 3, /Equipped/);
  assert.equal(resumed.read().pack.equipment.charm, 'wind_charm');

  const equippedSnapshot = resumed.save();
  const withoutCharmPayload = structuredClone(equippedSnapshot);
  withoutCharmPayload.pack.equipment = {};
  withoutCharmPayload.pack.items.wind_charm.count = 1;
  const withCharm = createExpedition(equippedSnapshot);
  const withoutCharm = createExpedition(withoutCharmPayload);
  for (const candidate of [withCharm, withoutCharm]) {
    candidate.step({ jump: true }, tick);
    for (let i = 0; i < 45; i += 1) candidate.step({ dx: 1, glide: true }, tick);
  }
  assert.ok(
    withCharm.read().p.x > withoutCharm.read().p.x + 0.5,
    'equipped charm should improve real gliding distance',
  );

  // Both final choices branch from the same saved hearing state and survive reload.
  for (const choice of [0, 1]) {
    const branch = createExpedition(checkpoint);
    const result = branch.act('quest', quests.at(-1).id, choice);
    assert.ok(result.length > 0);
    const expected = quests.at(-1).finalChoices[choice].ending;
    assert.equal(branch.read().campaign.ending, expected);
    assert.equal(branch.read().campaign.done.length, quests.length);
    assert.equal(
      branch.act('quest', quests.at(-1).id, choice),
      'This part of the hearing is already recorded.',
    );
    assert.deepEqual(
      branch.read().campaign.done,
      quests.map((quest) => quest.id),
    );
    assert.equal(branch.read().campaign.ending, expected);
    const savedEnding = branch.save();
    assert.deepEqual(createExpedition(savedEnding).read(), savedEnding);

    // Public stations remain usable after either charter outcome.
    assert.match(branch.act('ride', '0'), /Stonewake/);
    assert.equal(branch.read().p.respawn, 0);
  }
});
