import test from 'node:test';
import assert from 'node:assert/strict';
import {cellStream} from '../src/regions/cell-stream.js';
import {renderBitmapUi} from '../src/providers/bitmap-texture.js';
import {makeConfig,siteAt} from '../src/regions/atlas.js';

test('a stale depth-card response cannot replace a later day or a different capture type',()=>{
  const config=makeConfig(41731,{version:2,cities:true,wilds:true});
  const site=siteAt(config,0,0,0);
  const messages=[],worker={postMessage:m=>messages.push(m),terminate(){}};
  const cells=cellStream(config,null,{software:false},()=>worker);
  const fallback=()=>{throw Error('Should leave coarse geometry in place');};
  const ask=(day,kind='section')=>cells.card(site,day,kind,fallback);
  assert.equal(ask(1),null);
  const first=messages.at(-1);
  assert.equal(ask(1),null);
  assert.equal(ask(2),null);
  assert.equal(messages.at(-1),first);
  worker.onmessage({data:{...first,vertices:Float32Array.of(1)}});
  assert.equal(ask(2),null);
  const second=messages.at(-1);
  assert.notEqual(first.key,second.key);
  worker.onmessage({data:{...second,vertices:Float32Array.of(2)}});
  assert.equal(ask(2,'grove'),null);
  assert.equal(ask(2).vertices[0],2);
  cells.dispose();
  assert.equal(cells.card(site,1,'section',()=>42),42);
});

test('direct HUD renders the original bitmap layout without a full-frame pixel copy',()=>{
  const records=[];
  const context={clearRect:(...a)=>records.push(['clear',...a]),fillRect:(...a)=>records.push(['fill',...a])};
  const descriptor={width:3840,height:2160,border:false,background:'#00000000',
    layers:[{type:'text',value:'SIGNAL',x:80,y:70,scale:4,color:'#ffaa66'}]};
  const hud=renderBitmapUi(descriptor,{context});
  assert.equal(hud.data,undefined);
  assert.deepEqual(records.shift(),['clear',0,0,3840,2160]);
  assert.ok(records.length>20);
  assert.ok(records.every(([,x,y,w,h])=>x>=80&&y>=70&&w<=4&&h<=4));
  assert.equal(context.fillStyle,'rgba(255,170,102,1)');
  const raw=renderBitmapUi({...descriptor,width:360,height:128});
  assert.equal(raw.data.byteLength,360*128*4);
  assert.ok(raw.data.includes(255));
});

import {storyBatchCache,storyActor} from '../src/forest/story-art.js';
import {isAnimatedProp} from '../src/providers/nexusgl-provider.js';

test('story props retain static vertices until relocation, visibility or material changes',()=>{
  const actor={id:'atc:npc/sela-oren',transform:{position:[-8,40,4]},metadata:{visual:{shape:'character'}}};
  const entry={object:actor,color:'#abcdef',material:8};
  const batch=storyBatchCache();
  let calls=0;
  function write(out,{object}){
    calls++;
    for(const value of storyActor(object))out.push(value);
  }
  const original=batch([entry],write);
  assert.ok(original.length>30);
  assert.equal(batch([structuredClone(entry)],write),original);
  assert.equal(calls,1);
  actor.transform.position[0]+=43;
  const moved=batch([entry],write);
  assert.notEqual(moved,original);
  assert.ok(Math.abs(moved[0]-original[0])>40);
  entry.material=7;
  assert.notEqual(batch([entry],write),moved);
  assert.equal(batch([],write).length,0);
  assert.deepEqual(batch([entry],write),moved);
  assert.equal(calls,4);
  assert.equal(isAnimatedProp(actor.id),false);
  for(const id of ['atc:story/echo-spindle','atc:choice/answer-beacon','atc:choice/recover-cell'])
    assert.equal(isAnimatedProp(id),true);
});

