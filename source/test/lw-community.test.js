import test from 'node:test';
import assert from 'node:assert/strict';
import { createExpedition } from '../src/world/expedition.js';
import { projects, crewIndex } from '../src/world/commons.js';
import { newPack, grant, transact } from '../src/world/pack.js';

test('A crew relationship and contributed materials permanently change every deck', () => {
  const game = createExpedition(),
    s = game.read();
  for (let i = 0; i < 5; i++) {
    if (i) game.act('ride', i);
    assert.match(game.act('build'), /Meet/);
    game.act('talk', 0);
    assert.match(game.act('build'), /Gather/);
    grant(s.pack, { items: projects[i].items });
    assert.equal(game.act('build'), projects[i].benefit);
    assert.match(game.act('build'), /finished/);
  }
  assert.deepEqual(createExpedition(game.save()).read().works, [0, 1, 2, 3, 4]);
  assert.notEqual(crewIndex(0, 4, 1), crewIndex(0, 4, 2));
  assert.equal(crewIndex(0, 3, 1), crewIndex(0, 3, 3));
});
test('Failed duplicate gear crafting preserves all materials', () => {
  const p = newPack();
  grant(p, { items: { canopy_boots: 1, resin: 1, rope: 1, cloth: 2 } });
  const copy = structuredClone(p);
  assert.equal(transact(p, 'craft', 'canopy_boots', 1).ok, false);
  assert.deepEqual(p, copy);
});
test('Cargo delivery requires a physical good and pays once on arrival', () => {
  const g = createExpedition();
  g.act('cargo');
  const job = g.read().job;
  g.act('gather', job.item);
  g.act('ride', job.dest);
  assert.match(g.act('cargo'), /delivered/);
  assert.equal(g.read().runs, 1);
  assert.equal(g.read().job, null);
  assert.equal(g.read().pack.items[job.item].count, 0);
});
