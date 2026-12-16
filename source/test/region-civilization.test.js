import test from 'node:test';
import assert from 'node:assert/strict';
import {makeConfig,siteAt,neighbors} from '../src/regions/atlas.js';
import {wardAt,siteFor,ports,classes,discovery,inhabited,planTown,joined,hash} from '../src/regions/civilization.js';
import {journey,unpack,worldKey} from '../src/regions/journey.js';
import {lots,propertyAt,blockFloor,catalogue} from '../src/regions/plots.js';
import {streetscape,residents} from '../src/regions/quarters.js';
import {cityDesk,task,resident} from '../src/regions/dispatch.js';
import {createTerrain,span,crossings} from '../src/regions/routes.js';

const cfg=makeConfig(41731,{version:2,cities:true});
const start=siteAt(cfg,0,0,0);
const town=wardAt(start).town;
const {list}=planTown(cfg,town);
const cells=list.map(w=>siteFor(cfg,w));
const plots=cells.flatMap(lots);

test('Braidwood census, services, extents and story roster are generated from owned plots',()=>{
  assert.equal(list.length,75);
  assert.equal(new Set(list.map(w=>w.district)).size,14);
  assert.equal(new Set(plots.map(l=>l.id)).size,1200);
  assert.equal(new Set(plots.map(l=>l.spec)).size,180);
  assert.equal(new Set(plots.map(l=>l.label)).size,180);
  assert.equal(new Set(catalogue).size,500);
  assert.equal(plots.filter(l=>l.shop).length,120);
  assert.equal(plots.filter(l=>l.workshop).length,100);
  assert.ok(plots.filter(l=>l.enter).length>=400);
  const extent=k=>Math.max(...cells.map(c=>c[k]))-Math.min(...cells.map(c=>c[k]));
  assert.ok(extent('x')>1500&&extent('y')>780);
  assert.equal(town.population,8000);
  assert.equal(new Set(Array.from({length:8000},(_,i)=>resident(town,i,0).id)).size,8000);
  const missions=Array.from({length:115},(_,i)=>task(town,i));
  assert.equal(new Set(missions.map(q=>q.giver.name)).size,75);
  assert.equal(missions.filter(q=>q.region).length,15);
  assert.equal(new Set(missions.map(q=>q.title)).size,115);
  for(const q of missions)assert.ok(list[q.start]&&list[q.target]&&q.start!==q.target);
});
test('All wards reachable, physical bridge profiles reversible, every open threshold traversable',()=>{
  const reached=new Set([start.id]),queue=[start],terrain=createTerrain(cfg);
  let spans=0,doors=0;
  for(const site of queue){
    for(const other of neighbors(cfg,site)){
      if(!joined(site,other))continue;
      if(!reached.has(other.id)){queue.push(other);reached.add(other.id);}
      if(other.j!==site.j)continue;
      const a=span(site,other),b=span(other,site);spans++;
      for(let n=0;n<=100;n++){
        const [u,h,v]=a.point(n/100),[U,H,V]=b.point(1-n/100);
        const x=site.x+u,z=site.z+v,y=site.y+h;
        assert.ok(Math.hypot(x-other.x-U,z-other.z-V,y-other.y-H)<1e-6);
        const floor=terrain.floor(x,z,y+.48);
        assert.ok(Math.abs(floor-y)<.4,site.id+' to '+other.id+' at '+n+'% '+(floor-y));
      }
    }
    for(const l of lots(site))if(l.enter){
      for(let b=-5;b<1;b+=.25){
        const p={x:site.x+l.x-b*l.v*l.side,y:site.y,z:site.z+l.z+b*l.u*l.side,grounded:true,vx:0,vz:0};
        const {x,z}=p;
        assert.equal(blockFloor(site,x-site.x,z-site.z,.38),0);
        terrain.resolve(p,site,0,[]);
        assert.ok(Math.hypot(x-p.x,z-p.z)<.1,l.id+' blocked at '+b);
        if(b===0)assert.equal(propertyAt(site,p)?.id,l.id);
      }
      doors++;
    }
  }
  assert.equal(reached.size,75);assert.ok(spans>0&&doors>=400);
  console.log({spans,doors});
});
test('A charted example of each class has consistent materialized bounds and a usable destination',()=>{
  const destinations=ports(cfg,start);
  assert.equal(new Set(destinations.map(t=>t.rank)).size,8);
  for(const t of destinations){
    const [,,,,,min,max,lo,hi,few,many]=classes[t.rank];
    assert.ok(t.population>=lo&&t.population<=hi);
    assert.ok(t.buildings>=min&&t.buildings<=max);
    assert.ok(t.types>=few&&t.types<=many);
    assert.equal(wardAt(siteFor(cfg,t)).town.id,t.id);
    const {list}=planTown(cfg,t);
    assert.equal(list.reduce((a,w)=>a+w.count,0),t.buildings);
    assert.ok(list.every(w=>wardAt(siteFor(cfg,w))?.town.id===t.id));
  }
});
test('No phantom streets in the wild and twelve physically represented discoveries',()=>{
  const types=new Set();
  for(let i=12;i<7000&&types.size<12;i++){
    const s=siteAt(cfg,i,-2,6);
    if(inhabited(s))continue;
    assert.equal(crossings(cfg,s,1).length,0);
    assert.equal(lots(s).length,0);
    if(discovery(s)){
      types.add(discovery(s)[0]);
      const mesh=streetscape(s,0);
      assert.ok(mesh.length&&mesh.every(Number.isFinite));
    }
  }
  assert.equal(types.size,12);
  for(const site of cells.slice(0,8)){
    for(let i=0;i<3;i++)assert.ok(streetscape(site,i).every(Number.isFinite));
    assert.ok(residents(site,42).every(Number.isFinite));
  }
});

test('Legacy slots stay intact through a shift, commerce, gear unlock, crossing and reload',()=>{
  const legacy=makeConfig(41731,{version:2});
  const map=new Map(),storage={getItem:k=>map.get(k),setItem:(k,v)=>map.set(k,v)};
  const old=journey(legacy,storage);
  assert.ok(old.save());
  const original=map.get(worldKey(legacy));
  const game=journey(cfg,storage),desk=cityDesk(game),{s}=game;
  const stand=l=>Object.assign(s.p,{x:start.x+l.x,z:start.z+l.z});
  stand(plots[1]);
  assert.match(desk.action('work'),/Shift complete/);
  assert.equal(desk.action('work'),'Unavailable');
  stand(plots[0]);
  assert.match(desk.action('buy-resin'),/Bought/);
  assert.equal(desk.action('make-sail'),'Unavailable');
  assert.match(desk.action('make-hinge'),/Crafted/);
  assert.match(desk.action('make-sail'),/Crafted/);
  game.command('recall');
  assert.match(desk.action('take-0'),/accepted/);
  assert.equal(desk.action('finish'),'Unavailable');
  assert.ok(game.save());
  const load=journey(cfg,storage);
  assert.equal(load.s.book.civic.active,0);
  assert.equal(load.s.book.civic.bag.sail,1);
  const second=cityDesk(load);
  assert.match(second.page('atlas')[1],/Commission/);
  second.action('local-1');
  assert.equal(load.s.home.id,cells[1].id);
  assert.match(second.action('finish'),/window|flame/);
  assert.equal(second.action('finish'),'Unavailable');
  assert.ok(load.save());
  const saved=unpack(cfg,map.get(worldKey(cfg)));
  assert.equal(saved.book.civic.log.story0,1);
  assert.equal(saved.book.civic.active,null);
  assert.equal(map.get(worldKey(legacy)),original);
  assert.equal(wardAt(old.s.site),null);
  const damaged=structuredClone(saved);
  damaged.book.civic.bag.brass=-1;
  map.set(worldKey(cfg),JSON.stringify(damaged));
  assert.equal(journey(cfg,storage).save(),false);
  assert.equal(map.get(worldKey(cfg)),JSON.stringify(damaged));
});
test('A seeded sample leaves a large wilderness and does not depend on query order',()=>{
  const other=makeConfig(41731,{version:2,cities:true});
  const count=1600, readings=[];
  for(let n=0;n<count;n++){
    const i=hash(n,0)%2000-1000,j=-(hash(n,1)%200),k=hash(n,2)%2000-1000;
    const address={i,j,k,id:[i,j,k].join(':')};
    readings.push([address,wardAt({...address,config:cfg})?.town.id]);
  }
  const fraction=readings.filter(([,id])=>!id).length/count;
  assert.ok(fraction>.90&&fraction<.98);
  for(const [row,id] of readings.reverse())assert.equal(wardAt({...row,config:other})?.town.id,id);
});
