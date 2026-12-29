import test from 'node:test';
import {displayClock} from '../src/game/display-clock.js';
import assert from 'node:assert/strict';
import {makeConfig,siteAt} from '../src/regions/atlas.js';
import {shaft} from '../src/regions/ecology.js';
import {cellStream} from '../src/regions/cell-stream.js';
import {sceneryStream} from '../src/regions/scenery-stream.js';
import {longView,rimPayload} from '../src/regions/long-view.js';
import {sunlight,lightTile,distantForest,distantBlock,admitBackdrop} from '../src/regions/skyline.js';
import {marketPose} from '../src/regions/market-motion.js';
import {marketStream} from '../src/regions/market-stream.js';
import {villageLife} from '../src/regions/village.js';
import {residents} from '../src/regions/quarters.js';
import {newBook,visitor} from '../src/regions/trade.js';
import {placeCell} from '../src/regions/cell.js';
import {airAt} from '../src/regions/soar.js';
import {currentRecipe} from '../src/living/foundations.js';

const config=makeConfig(41731,currentRecipe);
const home=siteAt(config,0,0,0);
const zero=[0,0,0];
function fake(){
  const calls=[];
  return {calls,postMessage:m=>calls.push(m),terminate(){},reply(data){this.onmessage({data});}};
}

test('one scenery job in flight, nearest wins, a changed origin rejects stale geometry',()=>{
  const worker=fake(),stream=sceneryStream(config,false,()=>worker);
  const task={id:'rim/0,0/0/1',origin:zero};
  stream.take({...task,id:'arch/0/2'},980);
  stream.take(task,95);
  stream.flush();
  assert.equal(worker.calls.at(-1).task.id,task.id);
  stream.take(task,80);
  stream.flush();
  assert.equal(worker.calls.length,2);
  const finish=()=>worker.reply({key:worker.calls.at(-1).key,result:{data:42}});
  finish();
  const next={...task,origin:[0,1024,0]};
  assert.equal(stream.take(next,42),null);
  stream.flush();
  finish();
  assert.deepEqual(stream.take(next,42),{data:42});
  worker.onerror();
  assert.equal(stream.take(next,42,()=>51),51);
  assert.equal(stream.stats().failed,true);
});

test('background forest drops stale blocks, matches local proxies and falls back after worker failure',()=>{
  const worker=fake(),stream=sceneryStream(config,false,()=>worker);
  const render=distantForest(config,stream),local=distantForest(config);
  const p={x:448,y:-512,z:-448},origin=[1024,0,0];
  assert.equal(render(p,zero,false).size,0);
  const stale=worker.calls.at(-1);
  assert.equal(stale.task.kind,'backdrop');
  worker.reply({key:stale.key,result:{data:[NaN]}});
  assert.equal(render(p,origin,false).size,0);
  const {key,task}=worker.calls.at(-1);
  assert.notEqual(key,stale.key);
  const result=distantBlock(config,task);
  assert.ok(result.data.length>0);
  worker.reply({key,result});
  assert.equal(render(p,origin,false,true).size,0);
  const first=render(p,origin,false);
  assert.equal(first.get(task.id),result);
  let control;
  for(let n=0;n<128&&!control;n++)control=local(p,origin,false).get(task.id);
  assert.ok(control);
  assert.deepEqual(result,control);
  worker.onerror();
  let frame=first;
  for(let n=0;n<128&&frame.size<2;n++)frame=render(p,origin,false);
  assert.ok(frame.size>=2);
  assert.equal(frame.get(task.id),result);
});

test('returning backdrop budgets count indices, keep old drawables and drain without a burst',()=>{
  const a={data:new Float32Array(100),indices:new Uint32Array(48)};
  const b={data:new Float32Array(80),indices:new Uint32Array(36)};
  const from=new Map([['a',a],['b',b]]);
  const empty=new Map();
  const held=admitBackdrop(from,empty,2048,true);
  assert.equal(held.ready.size,0);
  const head=admitBackdrop(from,held.ready,2048);
  assert.equal(head.bytes,592);
  assert.equal(head.ready.size,1);
  assert.equal(head.ready.get('a'),a);
  const pause=admitBackdrop(from,head.ready,400);
  assert.equal(pause.bytes,0);
  assert.equal(pause.ready.size,1);
  const full=admitBackdrop(from,pause.ready,2048);
  assert.equal(full.bytes,464);
  assert.deepEqual(full.ready,from);
  assert.equal(admitBackdrop(from,full.ready,0,true).bytes,0);
});

test('indexed backdrop rebases retain the original GPU binding and absolute coordinates',()=>{
  const worker=fake(),stream=sceneryStream(config,false,()=>worker);
  const render=distantForest(config,stream,true);
  const p={x:-440,y:-500,z:910};
  render(p,zero,false);
  const {key,task}=worker.calls.at(-1);
  const result=distantBlock(config,task);
  worker.reply({key,result});
  const mesh=render(p,zero,false).get(task.id);
  assert.ok(mesh.data.length);
  const first=mesh.data.slice(0,3);
  const shifted=[-1024,0,1024];
  assert.equal(render(p,shifted,false).get(task.id),mesh);
  for(let j=0;j<3;j++){
    assert.equal(mesh.data[j]+mesh.backdropOrigin[j]-shifted[j],first[j]-shifted[j]);
  }
  assert.equal(render(p,zero,false).get(task.id),mesh);
});

test('a descent reserves the deck once, never draws early or reuses an obsolete day',()=>{
  const worker=fake(),stream=cellStream(config,null,{},()=>worker);
  const visible=new Map(),pump=(day,near)=>stream.pump(near,visible,day,[0,0,-1024],()=>{});
  stream.prepare(home,1);
  stream.prepare(home,1);
  assert.equal(worker.calls.length,2);
  function finish(day){
    const msg=worker.calls.at(-1);
    assert.equal(msg.day,day);
    const vertices=new Float32Array(30);
    vertices[0]=day;
    worker.reply({key:msg.key,vertices,woodCount:3});
  }
  finish(1);
  assert.equal(pump(1,[]).bytes,0);
  stream.prepare(home,2);
  finish(2);
  assert.equal(pump(2,[]).builds,0);
  assert.equal(visible.size,0);
  const requests=[{site:home,lod:0}];
  assert.equal(pump(2,requests).builds,1);
  assert.deepEqual([...visible.get(home.id).data.slice(0,3)],[home.x+2,home.y,home.z+1024]);
  assert.equal(pump(2,requests).bytes,0);
  stream.dispose();
});

test('a turn and an origin shift keep the same wood and fronds without re-upload',()=>{
  const well=shaft(config.seed,0,0);
  const p={x:well.x,z:well.z,y:96};
  let visible=true,answer,task;
  const scene={take(req){
    if(!task)task=req;
    return req.id===task.id?answer:null;
  }};
  const draw=longView(config,null,scene);
  const frame=origin=>{
    const regions=new Map(),wood=[],plants=[];
    const bytes=draw(p,origin,{...p,visible:(x,y,z,r,h)=>visible&&h===465&&y===-100},
      regions,wood,plants);
    return {regions,wood,plants,bytes};
  };
  const first=frame(zero);
  assert.ok(first.wood.some(id=>id.endsWith('/outline')));
  answer=rimPayload(config,task);
  assert.ok(answer.data.byteLength+(answer.plants?.byteLength??0)<=32*1024*1024,'Top row exceeds the turn reserve');
  let ready=frame(zero);
  for(let frameNo=0;!ready.plants.length&&frameNo<60;frameNo++){
    assert.ok(ready.wood.some(id=>id.endsWith('/outline')));
    assert.ok(ready.bytes<=2097152);
    ready=frame(zero);
  }
  assert.ok(ready.plants.includes('fronds/'+task.id));
  const original=ready.regions.get(task.id);
  visible=false;
  const hidden=frame(zero);
  assert.equal(hidden.wood.length,0);
  assert.ok(hidden.regions.get(task.id)===original,'The last row must stay parked');
  visible=true;
  answer=null;
  assert.equal(frame(zero).bytes,0);
  const shifted=frame([1024,0,0]);
  assert.ok(shifted.regions.get(task.id)===original,'Rebase must preserve the same wood buffer');
  assert.ok(shifted.regions.get('fronds/'+task.id)===ready.regions.get('fronds/'+task.id),'Rebase must preserve the same foliage buffer');
  assert.equal(shifted.bytes,0);
});

test('a deep sunlight trace replaces its temporary mask with the exact world tile',()=>{
  const p={x:6160,y:-1404,z:2240};
  let ready;
  const shadow=sunlight(config,{take(task){assert.equal(task.kind,'sun');return ready;}});
  const first=shadow(p);
  ready=lightTile(config,p);
  assert.equal(first.j,ready.j);
  assert.equal(shadow(p),ready);
  assert.deepEqual(shadow(p),sunlight(config)(p));
});
test('market poses preserve the original workshop, machinery and villagers byte for byte',()=>{
  const worker=fake(),market=marketStream(config,()=>worker);
  const book=newBook(),camera=[0,99,20],player={x:0,z:5},places=[{site:home,simple:false}];
  const before=structuredClone(book);
  const update=base=>market.update(places,book,player,camera,base);
  assert.equal(update(zero),null);
  assert.equal(update(zero),null);
  assert.equal(worker.calls.length,2);
  const {key,pose}=worker.calls.at(-1);
  const vertices=marketPose(config,pose);
  const wind=airAt(home,home.x+7,home.y+9,home.z-7,book.clock);
  const original=placeCell([villageLife(home,visitor(book,home),wind,book.clock),
    residents(home,book.clock,book,player,camera)],home.x,home.y,home.z);
  assert.ok(vertices.length>0);
  assert.equal(vertices.length,original.length);
  assert.equal(Buffer.compare(Buffer.from(vertices.buffer),Buffer.from(original.buffer)),0);
  worker.reply({key,vertices,spans:[{id:home.id,start:0,end:vertices.length}]});
  assert.equal(update(zero),vertices);
  places.push({site:siteAt(config,1,0,0),simple:true});
  assert.equal(update(zero),vertices);
  places.shift();
  assert.equal(update(zero),null);
  places[0]={site:home,simple:false};
  assert.equal(update([1024,0,0]),null);
  worker.onerror();
  assert.equal(update(zero).length,vertices.length);
  assert.deepEqual(book,before);
  market.dispose();
});
test('Signal retains real fixed steps through jitter, slow frames and high refresh',()=>{
  for(const hz of [30,60,90,120,144]){
    const ticks=displayClock(1/60);
    assert.equal(ticks(100),0);
    let total=0;
    for(let n=1;n<=hz*5;n++){
      const amount=ticks(100+n*1000/hz+(n%2?.1:0));
      total+=amount;
      if(hz===60)assert.equal(amount,1);
    }
    assert.equal(total,300);
  }
  const ticks=displayClock(1/60);
  ticks(0);
  assert.equal(ticks(2000),15);
  assert.equal(ticks(2016.6),1);
  assert.equal(ticks(2050),2);
});

test('pre-uploaded decks hand off by identity at the destination origin',()=>{
  const worker=fake(),stream=cellStream(config,null,{},()=>worker);
  stream.prepare(home,1);
  const {key}=worker.calls.at(-1);
  worker.reply({key,vertices:new Float32Array(30),woodCount:3});
  const deck=stream.stage(home,1,zero);
  assert.equal(stream.stage(home,1,[0,0,0]),deck);
  const visible=new Map();
  const {bytes}=stream.pump([{site:home,lod:0}],visible,1,[0,0,0],()=>{});
  assert.equal(bytes,0);
  assert.equal(visible.get(home.id),deck);
  assert.equal(stream.stage(home,1,zero),null);
  stream.dispose();
});
test('a coarse horizon remains drawn until every visible child is ready',()=>{
  const eye={x:0,y:96,z:0};
  const frustum={...eye,zoom:1,visible:(x,y,z,r,h)=>h===1840&&x>15360&&z>0&&z<15360};
  let limit=1;
  const cells={horizon(requests){
    return new Map(requests.slice(0,limit).map(({id})=>[id,new Float32Array(30)]));
  }};
  const draw=longView(config,cells,{});
  function render(){
    const regions=new Map(),drawn=[];
    draw(eye,zero,frustum,regions,drawn,[],[]);
    for(const id of drawn)assert.ok(regions.has(id));
    return {drawn,regions};
  }
  const coarse=render();
  assert.deepEqual(coarse.drawn,['horizon/3840/1/0']);
  frustum.zoom=3;
  const partial=render();
  assert.deepEqual(partial.drawn,coarse.drawn);
  assert.ok(partial.regions.size>1);
  limit=16;
  const detail=render();
  assert.ok(detail.drawn.length>1);
  assert.ok(detail.drawn.every(id=>id.startsWith('horizon/960/')));
  frustum.zoom=1;
  assert.deepEqual(render().drawn,coarse.drawn);
});

test('a bank away from two large rows reuses both without growing the combined turn budget',()=>{
  const well=shaft(config.seed,0,0,config.living);
  const p={x:well.x,z:well.z,y:96};
  // Two independently addressed 18 MB synthetic rows. No horizons in view.
  const payload=new Float32Array(4500000),seen=new Set();
  const stream=longView(config,null,{take(req){
    if(req.kind!=='rim'||req.i||req.k||req.j>1)return null;
    seen.add(req.id);
    return {data:payload};
  }});
  function frame(visible){
    const regions=new Map(),wood=[];
    const bytes=stream(p,zero,{...p,visible:(x,y,z,r,h)=>visible&&h===465&&x===0&&z===0&&y+p.y>=well.top-well.height-100},regions,wood,[]);
    return {bytes,regions,wood};
  }
  for(let n=0;n<36;n++)frame(true);
  assert.equal(seen.size,2);
  const parked=frame(false);
  assert.equal(parked.wood.length,0);
  const held=[...parked.regions.values()].reduce((n,item)=>n+item.data.byteLength,0);
  assert.equal(held,2*payload.byteLength);
  const again=frame(true);
  for(const key of seen)assert.ok(again.regions.get(key)===parked.regions.get(key),'row identity changed on bank');
  assert.equal(again.bytes,0);
});
