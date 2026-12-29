import {test} from 'node:test';
import assert from 'node:assert/strict';
import {rimTransfer} from '../src/regions/long-view.js';
import {budget} from '../src/forest/finishes.js';

test('a wood and frond row is staged by identity, never half drawn',()=>{
  const width=Math.floor(budget.rimBytes/120)*30;
  const data=new Float32Array(width*3+30), plants=new Float32Array(width*2);
  data[width+7]=38; plants[plants.length-1]=77;
  const origin=[1024,0,0], cache=new Map(),id='rim/test';
  const task=rimTransfer(id,{data,plants},origin);
  let prior=new Map(),bytes=0,count=0;
  for(;count<10;count++){
    const regions=new Map();
    const status=task.advance(regions,cache,budget.rimBytes);
    for(const [key,page]of prior)assert.equal(regions.get(key),page);
    bytes+=status.bytes;
    assert.ok(status.bytes<=budget.rimBytes);
    if(status.ready)break;
    assert.equal(cache.size,0);
    prior=regions;
  }
  assert.ok(count>=4&&count<10);
  assert.equal(cache.size,2);
  assert.equal(bytes,data.byteLength+plants.byteLength);
  for(const [key,record] of cache){
    let offset=0;
    for(const page of record.parts){
      assert.equal(page.origin,origin);
      assert.equal(page.data.byteOffset,offset);
      assert.equal(page.data.length%30,0);
      assert.equal(page.data.buffer,record.data.buffer);
      offset+=page.data.byteLength;
    }
    assert.equal(offset,record.data.byteLength,key);
  }
});
