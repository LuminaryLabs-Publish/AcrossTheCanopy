import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {menuDocuments} from '../production/menu/index.mjs';
import {menuSequence} from '../src/menu/sequence.js';
import {settings,validate} from '../src/forest/physical.js';
import {finishMaps} from '../src/city/finish-maps.js';
import {instancedGroups} from '../src/city/instance-groups.js';
import {focalPixels,projectedLevel,sectionScale} from '../src/city/lod.js';
import {schedule} from '../src/city/stream.js';
import {farInstances,fitHorizon,worldHorizon} from '../src/providers/world-horizon.js';
import {adaptExposure} from '../src/providers/native.js';
import {visibleBox} from '../src/providers/forest-clusters.js';
import {budget} from '../src/forest/finishes.js';
import {residencyPlan} from '../src/forest/residency.js';

test('all render provider defaults match their checked production recipes',()=>{
  for(const [id,expected] of Object.entries(settings)){
    const recipe=JSON.parse(readFileSync(new URL('../production/'+id+'.nexus',import.meta.url)));
    const params=recipe.steps[0].config;
    assert.deepEqual(params,expected);
    validate(id,params);
    for(const field of Object.keys(params)){
      assert.throws(()=>validate(id,{...params,[field]:NaN}),new RegExp(id));
    }
  }
  assert.throws(()=>validate('WorldHorizon',{...settings.WorldHorizon,faceSize:383}));
});

test('the normal and roughness fields have independent, repeatable channel data',()=>{
  const maps=finishMaps(128);
  assert.deepEqual(maps,finishMaps(128));
  assert.notDeepEqual(maps.normalAO,maps.albedo);
  assert.throws(()=>finishMaps(65));
  for(const data of Object.values(maps)){
    assert.equal(data.length,128*128*4);
    for(let i=0;i<4;i++)assert.ok(new Set(data.filter((_,k)=>k%4===i)).size>10);
  }
  for(let i=0;i<maps.normalAO.length;i+=4){
    const [x,y,z]=maps.normalAO.subarray(i,i+3);
    assert.ok(Math.abs(Math.hypot(x-127.5,y-127.5,z-127.5)/127.5-1)<.008);
  }
});

test('screen error has a reversible hysteresis interval and bounded zoom',()=>{
  assert.deepEqual([50,600,1500].map(r=>projectedLevel(r,1600)),[0,1,2]);
  assert.equal(projectedLevel(460,1600,0),0);
  assert.equal(projectedLevel(460,1600,1),1);
  assert.ok(focalPixels(2160,55)>focalPixels(2160,75));
  assert.ok(sectionScale(2160,1)>sectionScale(1080,1));
  assert.equal(sectionScale(2160,8),1.65);
});
test('moving instance groups enclose cable travel, falling assemblies and translated clip coordinates',()=>{
  const rows=[];
  for(let i=0;i<500;i++)rows.push(i*11,5,0,10,1,0,0,1,0,1,0,1,0,0,1,1,1,-30,40,18);
  const groups=instancedGroups('block',rows);
  assert.ok(groups.length>1&&groups.length<=40);
  assert.equal(groups.reduce((n,[,a])=>n+a.length,0),rows.length);
  for(const [,parts,b] of groups)for(let i=0;i<parts.length;i+=20){
    assert.ok(b.x<=parts[i]-30&&b.X>=parts[i]+27&&b.y<=-393&&b.Y>=45&&b.Z>=18);
  }
  const m=[1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1];
  const b={x:999,X:1002,y:-1,Y:1,z:-1,Z:1};
  assert.equal(visibleBox(b,m),false);
  assert.equal(visibleBox(b,m,1000,0,0),true);
});

test('menu replay binds seeded world proxies and anticipates vertical reversal',async()=>{
  const run=menuSequence(menuDocuments());
  const {MenuLandscape:{profile:w,city:c,horizon:r}}=await run({record:true});
  assert.equal(r.well,w.id);assert.equal(r.buildings,c.buildings);
  assert.throws(()=>worldHorizon({Skywell:{well:w},Transit:{...c,seed:-1}},settings.WorldHorizon));
  const rows=farInstances(w,c);
  assert.ok(rows.length%7===0&&rows.length>7*c.addresses);
  assert.ok(rows.every(Number.isFinite));
  assert.deepEqual(rows,farInstances(w,c));
  for(let j=0;j<c.layers;j++)for(const vy of [-110,0,110]){
    const eye=[w.x,w.top+c.offset-(j+.5)*w.height,w.z];
    const bands=schedule(w,c,eye,vy,false);
    assert.ok(bands.length<=8&&bands.some(r=>r.j===j));
    assert.ok(bands.every(x=>x.lod>=0&&x.lod<=2));
  }
  const eye=[w.x,w.top+c.offset-12.5*w.height,w.z];
  const at=(v,j)=>schedule(w,c,eye,v,false).find(r=>r.j===j).lod;
  // At 110 m/s the 2.6 s lead crosses one band, moving the
  // detail thresholds without rebuilding the entire view.
  assert.deepEqual([-110,0,110].map(v=>[10,14,15,16].map(j=>at(v,j))),
    [[1,0,1,1],[1,1,1,2],[0,1,1,2]]);
});
test('compressed and RGBA texture allocations include both cube buffers',()=>{
  for(const compressed of [false,true]){
    const width=fitHorizon(512,compressed);
    const {coarseSize,detailSize}=settings.TextureGeneration;
    const bytes=Math.ceil((coarseSize**2+detailSize**2)*8*4/3);
    assert.ok(residencyPlan(compressed).peak+bytes+width*width*48<=budget.textureBytes);
    assert.equal(width,compressed?512:256);
  }
});
test('depth and weather adaptation is bounded and independent of frame rate',()=>{
  const a=adaptExposure(null,0,{daylight:1}),b=adaptExposure(null,0,{daylight:0});
  assert.ok(a<b);
  const at=fps=>{
    let v=a;
    for(let i=0;i<fps;i++)v=adaptExposure(v,1/fps,{daylight:0});
    return v;
  };
  assert.ok(Math.abs(at(30)-at(120))<1e-6);
  assert.ok(a<at(60)&&at(60)<b);
  assert.equal(adaptExposure(a,1,{daylight:0}),b);
});
