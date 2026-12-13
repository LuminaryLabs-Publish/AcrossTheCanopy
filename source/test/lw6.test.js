import assert from 'node:assert/strict';
import test from 'node:test';
import { available, newCampaign, quests, resolve } from '../src/world/campaign.js';
import { grant, newPack, transact } from '../src/world/pack.js';
import { resident } from '../src/world/people.js';

function stockForNextGate(campaign, pack, quest) {
  if (quest.id === 'common-lift-04') {
    // q2 and q3 provide the rope and fiber. Craft at Reedbank.
    assert.equal(transact(pack, 'craft', 'cloth', 1).ok, true);
  }
  if (quest.id === 'common-lift-06') {
    // Gather Stonewake materials, weave one more rope at Reedbank, then craft in Brassmarket.
    assert.equal(transact(pack, 'gather', 'wood', 0, 3).ok, true);
    assert.equal(transact(pack, 'gather', 'stone', 0, 2).ok, true);
    assert.equal(transact(pack, 'gather', 'fiber', 0, 6).ok, true);
    assert.equal(transact(pack, 'craft', 'rope', 1).ok, true);
    assert.equal(transact(pack, 'craft', 'rope', 1).ok, true);
    assert.equal(transact(pack, 'craft', 'lift_kit', 2).ok, true);
  }
  if (quest.id === 'common-lift-07') assert.equal(transact(pack, 'gather', 'resin', 1).ok, true);
  if (quest.id === 'common-lift-08') {
    assert.equal(transact(pack, 'gather', 'gear', 2).ok, true);
    assert.equal(transact(pack, 'gather', 'ore', 2).ok, true);
  }
}

const finishBeforeFinal = (campaign, pack) => {
  for (const quest of quests.slice(0, -1)) {
    assert.equal(available(campaign)[0]?.id, quest.id);
    stockForNextGate(campaign, pack, quest);
    assert.equal(resolve(campaign, pack, quest.id).ok, true);
  }
};

test('campaign has a coherent, sequential route across all five settlements', () => {
  assert.ok(quests.length >= 10);
  assert.deepEqual([...new Set(quests.map((q) => q.site))].sort(), [0, 1, 2, 3, 4]);
  assert.ok(quests.every((q) => Number.isInteger(q.npc) && q.npc >= 0 && q.npc < 5));
  assert.ok(quests.every((q) => q.title && q.text && q.goal && q.hint));
  assert.ok(quests.every((q) => q.speaker === resident(q.site, q.npc).name));
  const campaign = newCampaign();
  const pack = newPack();
  assert.deepEqual(
    available(campaign).map((q) => q.id),
    [quests[0].id],
  );
  for (const quest of quests.slice(0, -1)) {
    assert.equal(resolve(campaign, pack, quests.at(-1).id).ok, false);
    stockForNextGate(campaign, pack, quest);
    assert.equal(resolve(campaign, pack, quest.id).ok, true);
    assert.deepEqual(
      available(campaign).map((q) => q.id),
      [quests[quests.indexOf(quest) + 1]?.id].filter(Boolean),
    );
  }
  assert.equal(available(campaign)[0].id, quests.at(-1).id);
});

test('resolve grants actual pack rewards and rejects unknown, locked, and duplicate quests', () => {
  const campaign = newCampaign();
  const pack = newPack();
  assert.equal(resolve(campaign, pack, 'missing').ok, false);
  assert.equal(resolve(campaign, pack, quests[1].id).ok, false);
  const result = resolve(campaign, pack, quests[0].id);
  assert.equal(result.ok, true);
  assert.equal(pack.coins, 27);
  assert.equal(pack.xp, 12);
  assert.equal(resolve(campaign, pack, quests[0].id).ok, false);
  assert.equal(pack.coins, 27);
  grant(pack, { items: { rope: 1 } });
  assert.equal(pack.items.rope.count, 1);
});

test('materials gates explain a recoverable path instead of softlocking the player', () => {
  const campaign = newCampaign();
  const pack = newPack();
  for (const q of quests.slice(0, 3)) assert.equal(resolve(campaign, pack, q.id).ok, true);
  const result = resolve(campaign, pack, quests[3].id);
  assert.equal(result.ok, false);
  assert.match(result.message, /cloth/);
  assert.match(quests[3].hint, /craft 1 cloth/);
});

test('final choice records two distinct, replay-stable endings', () => {
  for (const choice of [0, 1]) {
    const campaign = newCampaign();
    const pack = newPack();
    finishBeforeFinal(campaign, pack);
    const finalQuest = quests.at(-1);
    const invalid = resolve(campaign, pack, finalQuest.id, 9);
    assert.equal(invalid.ok, false);
    assert.equal(campaign.ending, null);
    const outcome = resolve(campaign, pack, finalQuest.id, choice);
    assert.equal(outcome.ok, true);
    assert.equal(campaign.ending, finalQuest.finalChoices[choice].ending);
    assert.equal(available(campaign).length, 0);
    assert.equal(resolve(campaign, pack, finalQuest.id, choice).ok, false);
  }
  assert.notEqual(quests.at(-1).finalChoices[0].ending, quests.at(-1).finalChoices[1].ending);
});
