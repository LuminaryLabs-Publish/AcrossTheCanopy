import test from 'node:test';
import assert from 'node:assert/strict';
import {turnReserve} from '../src/regions/cell-stream.js';
import {marketPose} from '../src/regions/market-motion.js';
import {marketStream} from '../src/regions/market-stream.js';
import {currentRecipe} from '../src/living/foundations.js';
import {makeConfig,siteAt} from '../src/regions/atlas.js';
import {newBook} from '../src/regions/trade.js';
import {anchors,rimwatch} from '../src/living/rimwatch.js';
import {fire,wind} from '../src/living/weatherfront.js';
import {fallGeometry} from '../src/living/fall.js';
import {Joinery} from '../src/regions/village-mesh.js';
import {groveAtlas} from '../src/forest/grove-atlas.js';
import {sound} from '../src/world/controls.js';

const zero=[0,0,0];
const mesh=(lod,day=1)=>({lod,day,data:new Float32Array(30)});
const request=(id,lod)=>({site:{id},lod});

test('turning away and back recovers only the correct LOD, without retaining a hero deck',()=>{
  const cache=turnReserve(),active=new Map(),a=mesh(1),b=mesh(2),hero=mesh(0);
  cache.restore([],active,1,zero);
  active.set('a',a);active.set('b',hero);
  cache.retain(active,1);
  active.clear();active.set('a',b);
  assert.deepEqual([...cache.retain(active,1)],[a]);
  cache.restore([request('a',1),request('b',0)],active,1,[0,0,0]);
  assert.equal(active.get('a'),a);
  assert.equal(active.has('b'),false);
  assert.deepEqual([...cache.retain(active,1)],[b]);
  assert.deepEqual(cache.stats(),{hits:1,size:1,bytes:b.data.byteLength});
});

test('turn reserve eviction respects bytes, day and signed coordinate rebases',()=>{
  for(const [day,origin] of [[2,zero],[1,[-1024,0,0]]]){
    const cache=turnReserve(120),active=new Map();
    cache.restore([],active,1,zero);
    active.set('a',mesh(1));active.set('b',mesh(2));
    cache.retain(active,1);
    active.clear();
    assert.equal(cache.retain(active,1).size,1);
    cache.restore([request('a',1)],active,1,zero);
    assert.equal(active.size,0);
    cache.restore([request('b',2)],active,day,origin);
    assert.equal(active.size,0);
    assert.equal(cache.stats().bytes,0);
  }
});

test('reused fire stream matches fresh meshes through a jump, dive and return',()=>{
  const m=new Joinery(24000);
  const well=rimwatch(41731),Skywell={well,rooms:anchors(well)};
  const state={...Skywell,fire:fire({Skywell,Wind:wind({Skywell})})};
  for(const seconds of [0,.25,4.5,12,20,25,65,67,0,8,70,73]){
    const origin=[seconds>=70?1024:0,0,-1024];
    const expected=fallGeometry(state,seconds,origin);
    const actual=fallGeometry(state,seconds,origin,m);
    assert.equal(actual.buffer,m.data.buffer);
    assert.deepEqual(actual,expected);
  }
});

function makeAtlas(failAt){
  let bound=null,checks=0,attached=0;
  const textures=new Set(),targets=new Set();
  const gl=new Proxy({
    FRAMEBUFFER_COMPLETE:1, getExtension:()=>null, isContextLost:()=>false,
    createTexture(){const t={};textures.add(t);return t;},
    createFramebuffer(){const t={};targets.add(t);return t;},
    createRenderbuffer:()=>({}),
    deleteTexture(t){assert.ok(textures.delete(t));},
    deleteFramebuffer(t){assert.ok(targets.delete(t));},
    bindFramebuffer(_,t){bound=t;},
    framebufferTexture2D(){assert.ok(targets.has(bound));attached++;},
    checkFramebufferStatus(){return ++checks===failAt?0:1;}
  },{get:(o,k)=>o[k]??(()=>{})});
  const atlas=groveAtlas(gl,()=>({}));
  return {atlas,stats:()=>[checks,attached,targets.size,textures.size,bound]};
}
test('atlas target validation completes before play and does not recur on LRU replacement',()=>{
  const {atlas,stats}=makeAtlas();
  atlas.reserve();
  const n=atlas.stats().targets;
  assert.ok(n>=64);
  assert.deepEqual(stats(),[n,n,n,n,null]);
  const source=()=>({vertices:new Float32Array(30),bounds:{center:zero,radius:1}});
  for(let i=0;i<n*3;i++)assert.ok(atlas.prepare([{key:String(i),source}])>0);
  assert.deepEqual(stats(),[n,n,n,n,null]);
  assert.equal(atlas.stats().resident,n);
  atlas.dispose();
  assert.deepEqual(stats(),[n,n,0,0,null]);
});
test('incomplete preflight target releases all reserved slots and leaves geometry drawing available',()=>{
  const {atlas,stats}=makeAtlas(4);
  atlas.reserve();
  assert.ok(atlas.stats().failure);
  assert.deepEqual(stats(),[4,4,0,0,null]);
  assert.equal(atlas.prepare([{key:'never',source:()=>assert.fail()}]),0);
  atlas.dispose();
});

function fixture(t,blocked=false){
  let attempts=0,starts=0,resumes=0;
  const handlers={};
  const node={connect(next){return next;},gain:{},frequency:{},start(){starts++;}};
  class FakeContext{
    constructor(){
      attempts++;
      if(blocked&&attempts===1)throw Error('gesture required');
      this.state='suspended';
      this.sampleRate=64;
    }
    createBuffer(){return {getChannelData:()=>new Float32Array(192)};}
    createBufferSource(){return node;}
    createBiquadFilter(){return node;}
    createGain(){return node;}
    resume(){resumes++;this.state='running';return Promise.resolve();}
  }
  const old=[globalThis.window,globalThis.addEventListener];
  globalThis.window={AudioContext:FakeContext};
  globalThis.addEventListener=(k,f)=>{handlers[k]=f;};
  t.after(()=>{[globalThis.window,globalThis.addEventListener]=old;});
  return {handlers,player:sound({ambient:true,effects:true},{}),stats:()=>[attempts,starts,resumes]};
}
test('device preparation stays silent until the first gesture, including repeated keys',t=>{
  const {handlers,player,stats}=fixture(t);
  player.prepare();player.prepare();
  player.atmosphere({});player.cue('launch');
  assert.deepEqual(stats(),[1,0,0]);
  handlers.keydown();handlers.pointerdown();
  assert.deepEqual(stats(),[1,1,1]);
});
test('a gesture-only browser can retry a denied device at the first tap',t=>{
  const {player,handlers,stats}=fixture(t,true);
  player.prepare();
  assert.deepEqual(stats(),[1,0,0]);
  handlers.pointerdown();
  assert.deepEqual(stats(),[2,1,1]);
});
test('only retired crowd storage goes back to the worker, including on a short ward list',()=>{
  const config=makeConfig(41731,currentRecipe),home=siteAt(config,0,0,0);
  let packet;
  const worker={postMessage(data,transfer=[]){packet=structuredClone(data,{transfer});},terminate(){}};
  const stream=marketStream(config,()=>worker);
  const book=newBook(),places=[{site:home,simple:false}];
  const tick=()=>stream.update(places,book,{x:0,z:0},[0,99,9],zero);
  const answer=()=>{
    const spans=[];
    const vertices=marketPose(config,packet.pose,spans,packet.spare);
    assert.deepEqual(vertices,marketPose(config,packet.pose));
    assert.equal(spans.at(-1).end,vertices.length);
    worker.onmessage({data:{key:packet.key,vertices,spans}});
    return vertices;
  };
  assert.equal(tick(),null);
  const first=answer();
  assert.equal(tick(),first);
  assert.ok(first.length>0);
  const second=answer();
  places[0].simple=true;
  assert.equal(tick(),second);
  assert.equal(first.byteLength,0);
  assert.ok(second.length>0);
  const spare=packet.spare;
  const third=answer();
  assert.equal(third.buffer,spare);
  assert.ok(third.byteLength<third.buffer.byteLength);
  stream.dispose();
});
