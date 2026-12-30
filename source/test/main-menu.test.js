import test from 'node:test';
import assert from 'node:assert/strict';
import {menuDocuments as docs} from '../production/menu/index.mjs';
import {menuSequence} from '../src/menu/sequence.js';

test('MainMenu replays registered world and menu operations without starting gameplay',async()=>{
  const scene=await menuSequence(docs())({record:true,width:3840,height:2160});
  assert.equal(scene.MenuInterface.place,'Rimwatch');
  assert.equal(scene.IsometricCamera.projection,'orthographic');
  assert.ok(Math.abs(scene.IsometricCamera.width-180)<1e-5);
  assert.equal(scene.MenuLandscape.world,41731);
  assert.equal(scene.MenuCivilization.decks.length,24);
  assert.equal(Object.keys(scene).length,7);
});
test('menu rejects missing providers, invalid geometry and broken links',async()=>{
  for(const change of [
    m=>m.delete('Wind'),
    m=>m.get('MenuCivilization').steps[0].config.landing=12,
    m=>m.get('LivingAnimation').steps[0].config.flock=.5,
    m=>m.get('MenuLandscape').steps[0].config.trees.splice(0),
    m=>m.get('IsometricCamera').steps[0].use='canopy.Missing',
    m=>m.get('MainMenu').steps[3].bind.Skywell='unknown.asset'
  ]){
    const m=docs();change(m);
    await assert.rejects(async()=>menuSequence(m)({}));
  }
});

import {mesh} from '../src/menu/mesh.js';
import {paintLandscape} from '../src/menu/landscape.js';
import {paintVillage} from '../src/menu/village.js';
import {animate} from '../src/menu/animation.js';
import {worldKey,prefix,journey} from '../src/regions/journey.js';
import {makeConfig} from '../src/regions/atlas.js';
import {openJourney,listJourneys} from '../src/menu/slots.js';

test('static and articulated illustration remain finite, deterministic and separate',async()=>{
  const scene=await menuSequence(docs())({width:390,height:844});
  const backing=mesh(),moving=mesh(),vapour=mesh();
  paintLandscape(scene,backing);
  const village=paintVillage(backing,scene);
  const fixed=backing.vertices();
  assert.ok(fixed.every(Number.isFinite)&&fixed.length%21===0);
  assert.ok(fixed.byteLength<24*1024**2);
  function frame(t){
    moving.reset();vapour.reset();animate(scene,village,t,moving,vapour);
    const a=moving.vertices(),b=vapour.vertices();
    assert.ok(a.every(Number.isFinite)&&b.every(Number.isFinite));
    assert.ok(a.length&&b.length&&(a.length+b.length)<6000*21);
    return a.slice();
  }
  const first=frame(0);
  assert.notDeepEqual(first,frame(3));
  for(let i=0;i<64;i++)frame(i*.61);
  assert.deepEqual(first,frame(0));
  assert.equal(backing.vertices().length,fixed.length);
});
function memory(){
  const data=new Map();
  return {get length(){return data.size},key:i=>[...data.keys()][i],
    getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v),removeItem:k=>data.delete(k)};
}
test('two campaign runs keep the real seed, separate payloads and correct last selection',()=>{
  const db=memory();
  const start=openJourney(db);
  assert.equal(start.config.seed,41731);
  assert.equal(db.length,0);
  const key=worldKey(start.config);
  const a=journey(start.config,start.storage,{persistentCanopy:true});
  assert.ok(a.save());
  const original=db.getItem(key);
  const alt=openJourney(db,null,()=>'second');
  const b=journey(alt.config,alt.storage,{persistentCanopy:true});
  b.s.book.credits+=19;
  assert.ok(b.save());
  alt.storage.setItem(prefix+'last',JSON.stringify(alt.config));
  const {slots}=listJourneys(db);
  assert.equal(slots.length,2);
  assert.deepEqual(slots.map(s=>s.journey),[2,1]);
  assert.equal(slots[0].id,prefix+'journey:2:second');
  assert.equal(db.getItem(key),original);
  const again=openJourney(db,slots[0]);
  assert.equal(journey(again.config,again.storage,{persistentCanopy:true}).s.book.credits,b.s.book.credits);
  start.storage.setItem(prefix+'last',JSON.stringify(start.config));
  assert.equal(listJourneys(db).slots[0].id,key);
  assert.ok(b.save());
  assert.equal(listJourneys(db).slots[0].id,key);
});
test('legacy, broken, stale and unavailable storage never become silent replacements',()=>{
  const db=memory();
  const classic=makeConfig(44103);
  assert.ok(journey(classic,db).save());
  const slot=listJourneys(db).slots[0];
  assert.deepEqual(openJourney(db,slot).config,classic);
  const pending=openJourney(db,slot);
  db.setItem(slot.id,'damaged');
  assert.throws(pending.verify,/another tab/);
  assert.throws(()=>openJourney(db,slot),/another tab/);
  const current=worldKey(openJourney(db).config);
  db.setItem(current,'corrupt');
  const shelf=listJourneys(db);
  assert.equal(shelf.damaged,2);assert.equal(shelf.slots.length,0);
  const safe=openJourney(db,null,()=>'protected');
  assert.ok(journey(safe.config,safe.storage,{persistentCanopy:true}).save());
  assert.equal(db.getItem(current),'corrupt');
  assert.equal(db.getItem(slot.id),'damaged');
  assert.ok(listJourneys().unavailable);
  assert.ok(listJourneys({getItem(){throw new Error()}}).unavailable);
  assert.equal(openJourney().storage,undefined);
});
