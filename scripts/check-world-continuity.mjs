// Headless journey through public player actions. Rest advances the calendar.
// This does not measure rendering time, endurance or authored campaign length.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {buildId} from '../source/build-id.mjs';
import {makeConfig,siteAt} from '../source/src/regions/atlas.js';
import {journey} from '../source/src/regions/journey.js';
import {wardAt,planTown,siteFor} from '../source/src/regions/civilization.js';
import {currentRecipe} from '../source/src/living/foundations.js';
import {visitor} from '../source/src/regions/trade.js';
import {community,DAY_SECONDS} from '../source/src/regions/trade-community.js';
import {districtState,yearDays} from '../source/src/living/seasons.js';

function play(seed,layout){
  const slots=new Map();
  const storage={getItem:key=>slots.get(key)??null,setItem:(key,value)=>slots.set(key,value)};
  const config=makeConfig(seed,{...currentRecipe,layout});
  const reload=()=>journey(config,storage,{persistentCanopy:true});
  let game=reload();
  const start=siteAt(config,0,0,0),town=wardAt(start).town;
  const docks=planTown(config,town).list.map(a=>siteFor(config,a)).filter(s=>!s.empty&&wardAt(s));
  const source=docks.find(a=>{
    const works=community(a);
    return works.salvageYield>=works.scrapCost;
  });
  assert.ok(source);
  const buyer=docks.find(a=>a.id!==source.id&&a.j<source.j&&
    visitor(game.s.book,a).people.some(person=>person.need==='metal'));
  assert.ok(buyer);
  for(let i=0;i<120;i++)game.step({forward:1,right:0},1/60);
  game.command('recall');
  for(const order of ['fit','mast','garden'])game.log(order);
  assert.equal(game.s.chronicle.flight,'earned');
  assert.ok(game.s.chronicle.masts[start.id]&&game.s.chronicle.gardens[start.id]);
  if(start.id!==source.id)game.passage(source);
  for(const action of ['tool','recover','forge','frame','metal'])game.command(action);
  assert.ok(game.s.book.cargo);
  const before=game.s.book.credits;
  game.passage(buyer);
  assert.equal(game.s.site.id,buyer.id);
  game.command('deliver');
  assert.equal(game.s.book.delivered,1);
  assert.ok(game.s.book.credits>before);
  game.command('reinforce');
  game.command('vent');
  assert.equal(game.s.book.sites[buyer.id].broken,true);
  for(const order of ['repair','decline','plan','build'])game.command(order);
  const inspect=()=>{
    const works=game.s.book.sites[buyer.id];
    assert.ok(works.shelter&&works.declined&&works.reinforced&&!works.broken);
    assert.equal(game.s.book.delivered,1);
  };
  inspect();
  const days=12*3600/DAY_SECONDS;
  assert.ok(Number.isInteger(days));
  const seasons=new Set();
  for(let i=0;i<days;i++){
    const day=game.s.book.day;
    game.command('rest');
    assert.equal(game.s.book.day,day+1);
    seasons.add(districtState(buyer,game.s.book,game.s.chronicle).season);
    if(i%yearDays===0){
      const beforeReload=game.snapshot();
      game=reload();
      assert.equal(game.snapshot(),beforeReload);
      inspect();
    }
  }
  assert.equal(seasons.size,4);
  game.passage(start);
  game=reload();
  assert.equal(game.s.site.id,start.id);
  const here=()=>districtState(game.s.site,game.s.book,game.s.chronicle);
  const supply=here().supply;
  assert.equal(supply,6);
  game.log('share');
  game.log('share');
  game=reload();
  assert.equal(here().supply,0);
  assert.equal(here().residentsHelped,supply);
  assert.ok(here().signal);
  game.passage(buyer);
  game=reload();
  inspect();
  const saved=game.snapshot();
  return {seed,layout,town:town.name,source:source.id,buyer:buyer.id,
    daysAdvanced:days,seasons:seasons.size,donated:supply,saveBytes:Buffer.byteLength(saved),
    digest:createHash('sha256').update(saved).digest('hex')};
}

const journeys=[];
for(const seed of [41731,115202,779943])for(const layout of [0,1,2]){
  const result=play(seed,layout);
  assert.deepEqual(play(seed,layout),result);
  journeys.push(result);
}
assert.equal(new Set(journeys.map(j=>j.digest)).size,journeys.length);
console.log(JSON.stringify({build:buildId(),mode:'player commands and rest, no rendering',replays:2,journeys},null,2));
