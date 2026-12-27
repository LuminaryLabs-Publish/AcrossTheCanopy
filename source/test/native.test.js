import assert from 'node:assert/strict';
import test from 'node:test';
import {qualityMode, jitterProjection} from '../src/providers/native.js';
import {barkMips} from '../src/forest/bc1.js';
import {makeTextureData} from '../src/forest/surface.js';
import {cellStream} from '../src/regions/cell-stream.js';
import {makeConfig,siteAt} from '../src/regions/atlas.js';
import {createTerrain} from '../src/regions/routes.js';
import {cellMeshes,placeCell} from '../src/regions/cell.js';

test('native mode stays at UHD independent of window, device scaling and software smoke runs',()=>{
  for(const software of [true,false]){
    assert.deepEqual(qualityMode('4k',900,600,software),{name:'4k',width:3840,height:2160});
    assert.equal(qualityMode('low',3840,2160,software),null);
  }
  assert.equal(qualityMode(null,3840,2160,false).name,'4k');
  assert.equal(qualityMode(null,3840,2160,true),null);
  const points=new Set();
  for(let k=0;k<16;k++){
    const vp=[1,0,0,0,0,1,0,0,0,0,1,-1,0,0,0,1];
    const [x,y]=jitterProjection(vp,k,3840,2160);
    assert.ok(Math.abs(x)*3840<=1&&Math.abs(y)*2160<=1);
    assert.ok(vp[8]===-x && vp[9]===-y);
    points.add([x,y].join(','));
  }
  assert.equal(points.size,8);
});

test('opaque bark BC1 keeps complete block-aligned mips through 1x1',()=>{
  const {data}=makeTextureData(0,64);
  const mips=barkMips(data,64);
  assert.deepEqual(mips.map(b=>b.length),[2048,512,128,32,8,8,8]);
  assert.deepEqual(mips,barkMips(data,64));
});

test('worker cells use current origin and ignore late day or detail responses',()=>{
  const config=makeConfig(41731,{version:2}),terrain=createTerrain(config);
  const site=siteAt(config,0,0,0),visible=new Map([[site.id,{day:0,lod:1}]]);
  const messages=[],worker={postMessage:m=>messages.push(m),terminate(){}};
  const stream=cellStream(config,terrain,{software:false},()=>worker);
  const origin=[1024,0,-1024];
  const load=day=>stream.pump([{site,lod:1}],visible,day,origin,()=>{});
  load(1);
  assert.equal(visible.get(site.id).day,0);
  const parts=cellMeshes(config,site,terrain.terrain(site,2),1);
  const deliver=()=>worker.onmessage({data:{key:messages.at(-1).key,vertices:placeCell(Object.values(parts),0,0,0),woodCount:parts.wood.length/10}});
  deliver();
  load(2);
  assert.equal(visible.get(site.id).day,0);
  deliver();
  assert.equal(load(2).builds,1);
  assert.deepEqual(visible.get(site.id).data,placeCell(Object.values(parts),site.x-1024,site.y,site.z+1024));
  stream.dispose();
  assert.equal(stream.stats().ready,0);
});
