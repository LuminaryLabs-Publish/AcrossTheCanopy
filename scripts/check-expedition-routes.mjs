import assert from 'node:assert/strict';
import {makeConfig} from '../source/src/regions/atlas.js';
import {journey} from '../source/src/regions/journey.js';
import {cityDesk} from '../source/src/regions/dispatch.js';
import {wardAt,planTown,siteFor} from '../source/src/regions/civilization.js';
import {currentRecipe} from '../source/src/living/foundations.js';
import {reachable} from '../source/src/living/field.js';
import {SAVE_SCHEMA} from '../source/src/game/content.js';
import {buildId} from '../source/build-id.mjs';
const config=makeConfig(41731,currentRecipe);
function run(ferry){
  const slots=new Map();
  const storage={getItem:key=>slots.get(key)??null,setItem:(key,v)=>slots.set(key,v)};
  const open=()=>journey(config,storage,{persistentCanopy:true,opening:true});
  let g=open();
  g.command('glide');
  for(let i=0;i<600;i++)g.step({dive:1},1/60);
  assert.ok(g.s.p.gliding&&g.s.p.y<0&&!g.docked());
  g.command('recall'); // This branch check begins at the market by explicit fast travel.
  assert.ok(g.docked());
  const docks=planTown(config,wardAt(g.s.home).town).list.map(a=>siteFor(config,a)).filter(x=>!x.empty&&wardAt(x));
  function find(item){
    g.command('recall');
    const [x,z]={timber:[-5,-3],cord:[3,2],resin:[-1.8,4.1],brass:[4,-6]}[item];
    for(let i=0;i<250&&reachable(g.s)?.item!==item;i++){
      const p=g.s.p,dx=g.s.site.x+x-p.x,dz=g.s.site.z+z-p.z;
      const d=Math.max(.01,Math.hypot(dx,dz));
      g.step({forward:-dz/d,right:dx/d,run:true},1/60);
    }
    assert.equal(reachable(g.s)?.item,item,JSON.stringify([g.s.site.id,item,g.s.p.x,g.s.p.z]));
    const old=g.s.book.civic.bag[item];
    g.log('gather');
    assert.equal(g.s.book.civic.bag[item],old+1);
    g.command('recall');
  }
  const decision=(id,option)=>{
    g.log(id);const result=g.log('resolve:'+option);
    assert.equal(g.s.chronicle.finished[id]?.choice,option,id+' '+result);
    const before=g.snapshot();
    g=open();assert.equal(g.snapshot(),before);
  };
  const home=g.s.home;
  find('resin');
  decision('rafts',ferry?'ferry':'bridge');
  for(const dock of docks.filter(x=>x.id!==home.id).slice(0,10)){
    g.passage(dock);
    assert.equal(g.s.site.id,dock.id);
    find('resin');find('cord');find('timber');find('brass');
    if(Object.keys(g.s.chronicle.masts).length<3)g.log('mast');
    else if(Object.keys(g.s.chronicle.gardens).length<2)g.log('garden');
  }
  g.passage(home);
  cityDesk(g).action('well-1');
  const w=g.s.target;
  let dive=false;
  for(let i=0;i<60*400&&!g.s.chronicle.field.notes.deep;i++){
    const p=g.s.p;
    dive||=Math.hypot(p.x-w.x,p.z-w.z)<360;
    g.step({glide:p.grounded,dive,climb:!dive&&p.y<w.y},1/60);
  }
  assert.ok(g.s.chronicle.field.notes.deep);
  g.command('recall');
  if(ferry)decision('sounding','cold');else decision('riggers','lamp');
  decision('bells',ferry?'flag':'messenger');
  decision('orchard','travel');
  cityDesk(g).action('make-lantern');
  decision('night',ferry?'lights':'rope');
  decision('crosswind','cable');
  // Use the two story controllers' existing return formats as explicit fixtures.
  assert.equal(g.log('lift').route,'?world=lift');
  storage.setItem('atc-lift-v1',JSON.stringify({version:1,campaign:{ending:ferry?'charter':'commons'}}));
  g=open();
  decision('witness',ferry?'watch':'market');
  assert.ok(g.log('signal').route);
  storage.setItem('across-the-canopy:greybox:autosave',JSON.stringify({schema:'atc.storage-envelope/1',
    payload:{schema:SAVE_SCHEMA,completed:true,choice:ferry?'answer_signal':'recover_cell'}}));
  g=open();
  decision('returns',ferry?'relay':'riders');
  if(!g.s.book.civic.bag.cloth)cityDesk(g).action('make-cloth');
  decision('homeward',ferry?'road':'harbour');
  const c=g.s.chronicle;
  return {gathered:c.field.gathered,landings:Object.keys(c.visits).length,receipts:c.finished};
}
console.log(JSON.stringify({build:buildId(),mode:'Controller journeys with two explicit external ending fixtures',routes:[run(false),run(true)]},null,2));
