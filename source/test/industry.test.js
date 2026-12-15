import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createExpedition, fresh, valid} from '../src/world/expedition.js';
import {millReport, advanceIndustry, validSociety, newSociety} from '../src/world/society.js';
import {crewIndex} from '../src/world/commons.js';
import {shiftRole} from '../src/world/people.js';

test('v1 pack migrates and a purchase travels between physical markets', () => {
  const old = fresh();
  delete old.society;
  const game = createExpedition(old), s = game.read();
  assert.deepEqual(s.society, newSociety());
  const price = millReport(s, 0).ask, balance = s.pack.coins;
  game.act('wholesale');
  assert.equal(s.pack.items.wood.count, 1);
  assert.equal(s.pack.coins, balance - price);
  game.act('ride', 1);
  const start = s.pack.coins, bid = millReport(s, 1).bid;
  game.act('supply');
  assert.equal(s.pack.items.wood.count, 0);
  assert.equal(s.pack.coins, start + bid);
  assert.ok(millReport(s, 1).bid < bid);
  game.act('supply');
  assert.equal(s.pack.coins, start + bid);
  assert.deepEqual(createExpedition(game.save()).read().society, s.society);
  const bad=game.save();
  bad.society.mills[1].bins=-1;
  assert.equal(valid(bad), false);
});
test('day workers rotate; help once a shift and keep a crew reference', () => {
  const game = createExpedition(), s = game.read();
  game.act('gather','wood'); game.act('gather','wood');
  game.act('sponsor',5);
  assert.equal(s.pack.items.wood.count,2);
  for (let shift=1;shift<=2;shift++) {
    const id=crewIndex(0,5,s.day);
    game.act('talk',id);
    game.act('sponsor',id); game.act('sponsor',id);
    assert.equal(millReport(s,0).bond,shift);
    assert.equal(s.pack.items.wood.count,2-shift);
    assert.equal(millReport(s,0).ally,id);
    game.act('rest');
  }
  assert.equal(shiftRole(0,5,s.day),'');
  assert.equal(millReport(s,0).priority,0);
  assert.equal(millReport(s,3).made,0);
  assert.equal(millReport(s,3).waiting,1);
});
test('finite stock, simultaneous shipments, cold shift, restart and long-run bounds', () => {
  const s=fresh();
  for(const m of s.society.mills){m.bins=0;m.feed=0;}
  s.society.mills[0].bins=1;
  s.day++;advanceIndustry(s);
  assert.equal(s.society.mills[1].made,2);
  assert.equal(s.society.mills[2].made,0);
  for(let i=0;i<1000;i++){
    s.day++;advanceIndustry(s);
    assert.ok(validSociety(s.society,s.day));
  }
});
