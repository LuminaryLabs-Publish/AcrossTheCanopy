import {placeCell} from '../src/regions/cell.js';
import {regionalPilot} from '../src/regions/flight-pose.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {planet,validatePlanet,succession,geosphere,skyState,rootingSoil} from '../src/living/planet.js';
import {chartWorld,currentRecipe,bindCampaign} from '../src/living/foundations.js';
import {placeSuffix,signalMast} from '../src/living/landmarks.js';
import {campaign,canStart,validateCampaign,recordWalk,validLog,passageSeconds} from '../src/living/chronicle.js';
import {bendWind} from '../src/living/air.js';
import {journey,unpack,worldKey} from '../src/regions/journey.js';
import {makeConfig,siteAt} from '../src/regions/atlas.js';
import {ancientPaths} from '../src/regions/growth.js';
import {wardAt} from '../src/regions/civilization.js';
import {resident} from '../src/regions/dispatch.js';
import {airAt} from '../src/regions/soar-air.js';
import {SAVE_SCHEMA} from '../src/game/content.js';

const config=makeConfig(41731,currentRecipe),home=siteAt(config,0,0,0);
const makeStore=()=>{const values=new Map();return {getItem:k=>values.get(k)??null,setItem:(k,x)=>values.set(k,x)};};
const load=store=>journey(config,store,{persistentCanopy:true});

test('atlas provenance, preserved addresses and opposed-hemisphere climate',()=>{
  const data=structuredClone(planet);
  data.skywells.anchors.push(data.skywells.anchors[0]);
  assert.throws(()=>validatePlanet(data));
  assert.equal(validatePlanet(),1);
  for(const seed of [41731,115202,779943])for(const layout of [0,1,2]){
    const job={seed,address:[0,0,0],recipe:{...currentRecipe,layout}};
    const chart=chartWorld({job});
    assert.deepEqual(chart,chartWorld({job}));
    assert.equal(chart.site,'0:0:0');
    assert.equal(bindCampaign({Planet:chart}).seed,seed);
    assert.equal(wardAt(siteAt(chart.recipe,0,0,0)).town.name,'Braidwood');
    assert.notDeepEqual(geosphere(seed,0,0),geosphere(seed,0,Math.PI*planet.radiusMetres/2));
  }
  assert.notEqual(worldKey(config),worldKey(makeConfig(41731,{...config,living:0})));
});

test('soil, deadwood and lost biomass reconcile after arbitrary absences',()=>{
  let windfalls=0;
  for(let n=0;n<24;n++){
    const site=siteAt(config,n-12,-n,2);
    for(let day=0;day<48;day++){
      const forest=succession(site,day);
      const {soil,lost,fallen,hardened,litter}=forest;
      assert.ok(Math.abs(fallen-hardened-soil-lost-litter)<1e-9);
      assert.equal(rootingSoil(1,forest,0),0);
      assert.deepEqual(forest,succession(site,day+48*1000));
      if(fallen)windfalls++;
      assert.ok(Object.values(skyState(site,day*120)).slice(0,5).every(Number.isFinite));
    }
  }
  assert.ok(windfalls>0);
});
test('the pilot and moving props retain finite positions before and after origin rebasing',()=>{
  const hero=regionalPilot(load(null).s.p,0,false,false),lamp=signalMast({x:1,z:1},0);
  const crew=placeCell([hero,lamp]);
  assert.ok(crew.every(Number.isFinite));
  assert.deepEqual(crew.subarray(0,hero.length),hero);
  assert.deepEqual(crew.subarray(hero.length),lamp);
  const moved=placeCell([crew],1024,-1024,1024);
  assert.equal(moved[1],Math.fround(hero[1]-1024));
  assert.equal(moved[3],hero[3]);
});

test('a real trunk deflects wind and its wake shelters the glider',()=>{
  const path=ancientPaths(home)[0];
  const [x,h,z,r]=path[Math.floor(path.length/2)];
  const sample=(u,v)=>bendWind(config,x+u,home.y+h,z+v,{x:0,y:0,z:5});
  assert.ok(sample(0,r*1.1).z<5);
  assert.notEqual(sample(.65*r,-r).x,0);
  assert.ok(Object.values(airAt(home,x,h+home.y,z,34)).every(Number.isFinite));
  assert.ok(signalMast(sample(0,r),1).every(Number.isFinite));
});
test('living town names and 8000 linked residents keep their identity between shifts',()=>{
  const town=wardAt(home).town;
  const people=new Set(),locations=new Set();
  for(let i=0;i<8000;i++){
    const p=resident(town,i,0);
    assert.equal(p.name,resident(town,i,1837).name);
    people.add(p.name);
    locations.add(placeSuffix(i%6,i-1000,-i,i%50));
  }
  assert.equal(people.size,8000);
  assert.equal(locations.size,8000);
});
test('play starts on foot, earns launch, constructs one mast and reopens its changed route',()=>{
  const store=makeStore(),g=load(store);
  g.step({glide:true,forward:0,right:0},1/60);
  assert.equal(g.s.p.gliding,false);
  g.log('fit');assert.equal(g.s.chronicle.flight,'walking');
  for(let i=0;i<120;i++)g.step({forward:1,right:0},1/60);
  assert.equal(g.s.chronicle.walked,campaign.walkMetres);
  g.command('recall');g.log('fit');
  assert.equal(g.s.chronicle.flight,'earned');
  const target={id:'9:-1:3'};
  assert.equal(passageSeconds(g.s,target,1000),40);
  g.log('mast');g.log('mast');
  assert.equal(g.s.book.civic.bag.timber,1);
  const back=load(store);
  assert.equal(back.s.chronicle.flight,'earned');
  assert.equal(back.s.book.civic.bag.brass,0);
  assert.equal(passageSeconds(back.s,target,1000),30);
  assert.ok(validLog(back.s.chronicle));
});
test('both story saves return an outcome, only on the selected world and only once',()=>{
  const store=makeStore(),game=load(store);
  game.log('free');game.log('pause');
  assert.equal(canStart(game.s.chronicle,campaign.chapters[0]),false);
  game.log('pause');
  store.setItem('atc-lift-v1',JSON.stringify({version:1,campaign:{ending:'charter'}}));
  assert.equal(load(store).s.book.credits,4);
  assert.ok(game.log('lift').route);
  const lift=load(store);
  assert.equal(lift.s.book.credits,7);
  assert.equal(load(store).s.book.credits,7);
  assert.ok(lift.log('signal').route);
  store.setItem('across-the-canopy:greybox:autosave',JSON.stringify({schema:'atc.storage-envelope/1',
    payload:{schema:SAVE_SCHEMA,choice:'recover_cell',completed:true}}));
  const signal=load(store);
  assert.equal(signal.s.book.civic.bag.brass,2);
  assert.equal(load(store).s.book.civic.bag.brass,2);
  assert.equal(Object.keys(signal.s.chronicle.finished).length,2);
});
test('malformed data, write interruption and a stale tab cannot overwrite the slot',()=>{
  const store=makeStore(),a=load(store);
  assert.ok(a.save());
  const b=load(store);
  a.log('mast');
  b.log('free');
  assert.equal(b.s.chronicle.flight,'walking');
  const c=load(store),before=c.snapshot();
  store.setItem=()=>{throw Error('quota');};
  c.log('free');
  assert.equal(c.snapshot(),before);
  assert.equal(load(store).snapshot(),before);
  const invalid=JSON.parse(before);
  invalid.chronicle.finished.signal={choice:'bogus',day:1};
  assert.throws(()=>unpack(config,JSON.stringify(invalid)));
  const future=JSON.parse(before);
  future.chronicle.masts[home.id]=future.book.day+1;
  assert.throws(()=>unpack(config,JSON.stringify(future)));
  const def=structuredClone(campaign);
  def.chapters[0].requires.push({id:'signal'});
  assert.throws(()=>validateCampaign(def));
  recordWalk(c.s.chronicle,Infinity);
  assert.equal(c.s.chronicle.walked,0);
});

import {districtState,harvest} from '../src/living/seasons.js';
import {hangingNursery,projectObstacles} from '../src/living/landmarks.js';
import {resolveScene,unmet} from '../src/living/adventures.js';
import {villageObstacles} from '../src/regions/village.js';
import {advance} from '../src/regions/trade.js';

test('the two deck projects clear every plot, pilot route and crossing',()=>{
  const g=load(makeStore());
  g.log('garden');g.log('mast');
  const obstacles=projectObstacles(g.s.chronicle,home.id);
  assert.equal(obstacles.length,5);
  for(const a of obstacles){
    assert.ok(Math.min(Math.abs(a.x),Math.abs(a.z))-a.r>2.07);
    for(const b of villageObstacles(home,{shelter:true}))assert.ok(Math.hypot(a.x-b.x,a.z-b.z)>a.r+b.r);
  }
  assert.ok(hangingNursery(6,{x:1,z:-3},75).every(Number.isFinite));
});
test('a nursery catches up, remembers donations and never pays twice',()=>{
  const store=makeStore(),a=load(store);
  a.log('garden');
  assert.equal(harvest(home,1,1e10),6);
  advance(a.s.book,600);
  const before=districtState(home,a.s.book,a.s.chronicle);
  assert.ok(before.supply>0);
  a.log('share');
  const b=load(store);
  assert.equal(districtState(home,b.s.book,b.s.chronicle).residentsHelped,before.supply);
  const stock=b.s.book.civic.bag.resin;
  b.log('harvest');
  assert.equal(b.s.book.civic.bag.resin,stock);
  advance(b.s.book,600);
  b.log('harvest');
  assert.ok(load(store).s.book.civic.bag.resin>stock);
});
test('authored decisions require facts and inventory, reward once and unlock only matching edges',()=>{
  const ch={id:'example',title:'Test scene',requires:[],outcomes:{give:{credits:2}},
    scene:{body:'Test',site:'0:0:0',options:{give:{label:'Contribute',cost:{timber:1},needs:{masts:1}}}}};
  const def=structuredClone(campaign);
  def.chapters.push(ch);
  assert.equal(validateCampaign(def),1);
  const game=load(null),s=game.s;
  s.chronicle.active=ch.id;
  assert.ok(unmet(s,ch,'give').length);
  assert.equal(resolveScene(s,ch,'give'),false);
  game.log('mast');
  assert.equal(resolveScene(s,ch,'give'),true);
  assert.equal(s.book.credits,6);
  assert.equal(s.book.civic.bag.timber,0);
  assert.equal(resolveScene(s,ch,'give'),false);
  assert.equal(canStart(s.chronicle,{id:'next',requires:[{id:ch.id,choice:'give'}]}),true);
  assert.equal(canStart(s.chronicle,{id:'next',requires:[{id:ch.id,choice:'keep'}]}),false);
});

import {cityDesk,locationName} from '../src/regions/dispatch.js';
import {shaft} from '../src/regions/ecology.js';
import {survey} from '../src/living/chronicle.js';
import {skylinePatch} from '../src/regions/long-view.js';

test('the atlas sets a real Skywell bearing and retains the deepest descent through reload',()=>{
  const store=makeStore(),g=load(store),desk=cityDesk(g);
  const [,atlas]=desk.page('atlas');
  for(const [i,a] of planet.skywells.anchors.entries()){
    const well=shaft(config.seed,a.i,a.k);
    assert.ok(atlas.includes(a.name));
    desk.action('well-'+i);
    assert.equal(locationName(g.s.target),a.name);
    assert.equal(g.s.target.z,well.z);
    const s=g.s;
    s.site={well};
    s.p={x:well.x,z:well.z,y:well.top-235};
    survey(s);
    assert.equal(s.target,null);
    s.p.y+=50;
    survey(s);
    assert.equal(s.chronicle.wells[well.id],235);
    g.command('recall');
  }
  assert.equal(g.save(),true);
  assert.deepEqual(load(store).s.chronicle.wells,g.s.chronicle.wells);
});
test('living horizon sockets extend into the lower forest through a change of rendering origin',()=>{
  const tile=offset=>skylinePatch(config.seed,240,0,0,offset,true,config);
  const a=tile([0,0,0]),offset=[1024,-1024,2048],b=tile(offset);
  let low=Infinity;
  assert.equal(a.length,b.length);
  for(let i=0;i<a.length;i+=10){
    low=Math.min(low,a[i+1]);
    for(let k=0;k<3;k++)assert.ok(Math.abs((a[i+k]-offset[k])-b[i+k])<.001);
  }
  assert.ok(low<-690);
});
