import assert from 'node:assert/strict';
import {test} from 'node:test';
import {demand,mipSizes,policy,residencyPlan,rgbaMips} from '../src/forest/residency.js';
import {budget} from '../src/forest/finishes.js';
import {barkStream} from '../src/providers/texture-stream.js';

test('banking near either tier does not churn the coupled maps',()=>{
  assert.deepEqual([8,33,48,120,155,70,25].reduce((a,d)=>[...a,demand(d,a.at(-1))],[]),[2,2,1,1,0,1,2]);
  assert.equal(residencyPlan(false).peak<=budget.textureBytes,true);
  assert.ok(residencyPlan(true).peak<residencyPlan(false).peak);
  assert.equal(mipSizes(4096).length,13);
  assert.throws(()=>mipSizes(3));
  const a=rgbaMips(new Uint8Array([0,0,0,0,255,255,255,255,0,0,0,0,255,255,255,255]),2,true);
  assert.deepEqual([...a[1]],[180,180,180,128]);
});

for(const compressed of [true,false])test('complete mip tails, bounded transfers, eviction and stale replies '+compressed,()=>{
  const workers=[],bound=[null,null],released=[];
  let bytes=0;
  const gl={
    getExtension:n=>compressed&&n.startsWith('WEBGL')?{COMPRESSED_SRGB_S3TC_DXT1_EXT:7}:null,
    createTexture:()=>({}),deleteTexture:t=>released.push(t),getParameter:()=>8192,
    activeTexture(){},bindTexture(){},texStorage2D(){},texParameterf(){},
    compressedTexSubImage2D(...args){bytes+=args.at(-1).byteLength;},
    texSubImage2D(...args){bytes+=args.at(-1).byteLength;}
  };
  const stream=barkStream(gl,{selectPair:(k,pair)=>bound[k]=pair},()=>{
    const w={postMessage(opts){w.opts=opts;},terminate(){}};
    workers.push(w);return w;
  });
  const step=d=>{
    bytes=0;
    assert.equal(stream.tick(d),bytes);
    assert.ok(bytes<=budget.uploads);
    assert.ok(stream.state.estimatedBytes<=budget.textureBytes);
  };
  step(300);assert.equal(workers.length,0);
  step(4);assert.equal(workers.length,1);
  for(let kind=0;kind<=1;kind++){
    const w=workers[kind], {size,compress}=w.opts;
    const levels=bc=>mipSizes(size).map(n=>new Uint8Array(bc?Math.ceil(n/4)**2*8:n*n*4));
    w.onmessage({data:{color:levels(compress),relief:levels(false)}});
    for(let i=0;i<72;i++)step(4);
    assert.ok(bound[kind]);
  }
  assert.equal(stream.state.size,4096);assert.equal(stream.state.leaf,2048);
  assert.equal(stream.state.status,'resident');
  for(let i=0;i<24;i++)step(75);
  assert.equal(stream.state.size,2048);
  for(let i=0;i<policy.releaseFrames;i++)stream.tick(300,true);
  assert.equal(stream.state.size,1024);
  assert.equal(stream.state.available,4096);
  assert.equal(stream.state.status,'resident');
  step(3);
  assert.equal(stream.state.status,'resident');
  for(let i=0;i<policy.releaseFrames;i++)step(300);
  assert.deepEqual(bound,[null,null]);assert.equal(released.length,4);
  assert.equal(stream.state.size,1024);
  step(15);stream.dispose();
  workers.at(-1).onmessage({});
  step(1);assert.equal(workers.length,3);
});
