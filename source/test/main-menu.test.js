import test from 'node:test';
import assert from 'node:assert/strict';
import {menuDocuments as docs} from '../production/menu/index.mjs';
import {menuSequence} from '../src/menu/sequence.js';

test('MainMenu replays registered world and menu operations without starting gameplay',async()=>{
  const scene=await menuSequence(docs())({record:true,width:3840,height:2160});
  assert.equal(scene.MenuInterface.place,'Rimwatch');
  assert.equal(scene.IsometricCamera.projection,'perspective');
  assert.equal(scene.IsometricCamera.track.length,5);
  assert.equal(scene.MenuLandscape.world,41731);
  assert.equal(scene.MenuCivilization.decks.length,24);
  assert.equal(Object.keys(scene).length,7);
});
test('menu rejects missing providers, invalid geometry and broken links',async()=>{
  for(const change of [
    m=>m.delete('Wind'),
    m=>m.get('CityLayout').steps[0].config.layers=71,
    m=>m.get('Industry').steps[0].config.stacks=-1,
    m=>m.get('Transit').steps[0].config.sag=500,
    m=>m.get('MenuCivilization').steps[0].config.landing=12,
    m=>m.get('LivingAnimation').steps[0].config.flightSeconds=.5,
    m=>m.get('MenuLandscape').steps[0].config.far=0,
    m=>m.get('IsometricCamera').steps[0].use='canopy.Missing',
    m=>m.get('MainMenu').steps[2].bind.Skywell='unknown.asset'
  ]){
    const m=docs();change(m);
    await assert.rejects(async()=>menuSequence(m)({}));
  }
});

import {worldKey,prefix,journey} from '../src/regions/journey.js';
import {makeConfig} from '../src/regions/atlas.js';
import {openJourney,listJourneys} from '../src/menu/slots.js';

import {cityBatch,schedule} from '../src/city/stream.js';
import {template} from '../src/city/templates.js';
import {flight} from '../src/menu/flight.js';
import {district,cityFloor,houses,cityWind,alarm,civicState} from '../src/living/metro.js';
import {bands,axis} from '../src/living/rimwatch.js';
import {fallCamera} from '../src/living/fall.js';

test('title sightlines and handoff use the real opening camera, including reduced motion',async()=>{
  const s=await menuSequence(docs())({});
  for(let k=0;k<=120;k++){
    const shot=flight(s,s.LivingAnimation.flightSeconds*k/120);
    assert.ok(shot.position.every(Number.isFinite)&&shot.yaw<Math.PI/2&&shot.yaw>-Math.PI/2);
    assert.ok(shot.pitch<0);
  }
  assert.equal(flight(s,0).stage,'forest');
  assert.equal(flight(s,0,0,true).stage,'rimwatch');
  const start={};fallCamera(start,{from:s.MenuCivilization.home,seconds:0},false);
  const landing=flight(s,5,1);
  for(const key of ['yaw','pitch','fov','position'])assert.deepEqual(landing[key],start[key]);
});

test('shared 72-layer city maintains connected supports, clear airflow lanes and reachable decks',async()=>{
  const {MenuLandscape:{city:c,profile:w}}=await menuSequence(docs())({});
  const ids=new Set(),rim={well:w,wind:{city:c},fire:{fronts:alarm(w,c)}};
  let min=Infinity;
  for(let j=0;j<c.layers;j++){
    const row=district(w,c,j);
    const sockets=new Set(row.decks.map(d=>d.id));
    for(const span of row.spans)assert.ok(span.hosts.every(id=>sockets.has(id)));
    for(const d of row.decks){
      assert.deepEqual(d.pin,axis(w,d.n,d.pin[1]));
      const [x,y,z]=d.at;
      assert.equal(cityFloor(rim,x,z,y,0),y);
      for(const b of houses(c,d)){
        ids.add(b.id);min=Math.min(min,Math.abs(b.p[2]-w.z)-Math.hypot(b.w,b.l)/2);
      }
    }
    if(j>0){
      const prev=district(w,c,j-1);
      for(let i=0;i<row.lifts.length;i++)assert.deepEqual(row.lifts[i].a,prev.lifts[i].b);
    }
    const {nursery,near}=bands(w).rows[j];
    for(const t of nursery.trees){
      const p=t.stem[0];assert.ok(near(p[0],p[2]).some(edge=>edge[0]===p));
    }
    assert.equal(cityFloor(rim,w.x,w.z,w.top-j*w.height,0),-Infinity);
  }
  assert.ok(min>45);assert.equal(ids.size,c.buildings);
  assert.equal(c.layers,72);
  for(const f of c.freight)assert.equal(c.industry.works.find(d=>d.n===f.from).trade,f.load);
  const mill=district(w,c,0).decks.find(d=>d.mill);
  const [x,y,z]=mill.at;
  assert.ok(cityWind(w,c,x,y+150,z).heat>0);
  assert.equal(cityWind(w,c,x,y+150,z,120).heat,0);
  assert.equal(cityFloor(rim,x,z,y,mill.ignition-1),y);
  assert.ok(cityFloor(rim,x,z,y,mill.ignition)<y);
  assert.equal(civicState(rim,0).openFreight,c.freight.length);
  assert.ok(civicState(rim,20).departing.length);
  assert.equal(civicState(rim,120).openFreight,0);
});

test('Rimwatch residence stays bounded, finite and deterministic through reversal and deep descent',async()=>{
  const {MenuLandscape:{city:c,profile:w}}=await menuSequence(docs())({});
  for(let i=0;i<w.sections;i++){
    const eye=[0,w.top-i*w.height-42,w.z];
    for(const v of [80,-80]){
      const rows=schedule(w,c,eye,v,false);
      assert.ok(rows.length<=8&&rows.some(r=>r.j===i));
    }
  }
  const first=cityBatch(w,c,0,0,true);
  assert.deepEqual(first,cityBatch(w,c,0,0,true));
  for(const [name,data]of first){
    assert.equal(data.length%20,0);assert.ok(data.every(Number.isFinite));
    assert.ok(template(name).every(Number.isFinite));
  }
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
