// Exercise frustum, bank and prediction on actual procedural sites. This is
// a workload and correctness test. It does not estimate display frame times.
import assert from 'node:assert/strict';
import {makeConfig,siteAt,nearestSite} from '../source/src/regions/atlas.js';
import {createTerrain} from '../source/src/regions/routes.js';
import {currentRecipe} from '../source/src/living/foundations.js';
import {sectionStream} from '../source/src/regions/sections.js';
import {createStream} from '../source/src/regions/stream.js';
import {airAt} from '../source/src/regions/soar-air.js';
import {groveAtlas} from '../source/src/forest/grove-atlas.js';
import {buildId} from '../source/build-id.mjs';
import {budget} from '../source/src/forest/finishes.js';
import {digest} from '../source/production/runtime.mjs';

function failedCapture(){
  let status=1,bound,deletes=0,sources=0;
  const api={FRAMEBUFFER_COMPLETE:1,isContextLost:()=>false,
    createTexture:()=>({}),createFramebuffer:()=>({}),getExtension:()=>null,
    checkFramebufferStatus:()=>status,deleteTexture:()=>deletes++,bindFramebuffer:(_,f)=>{bound=f;}};
  const gl=new Proxy(api,{get:(target,key)=>target[key]??(()=>{})});
  const cache=groveAtlas(gl,()=>({}));
  const item={key:'first',source:()=>{sources++;return {vertices:new Float32Array(30),bounds:{center:[0,0,0],radius:1}};}};
  assert.ok(cache.prepare([item])>0);
  status=0;
  assert.equal(cache.prepare([{...item,key:'bad'}]),0);
  assert.equal(bound,null);
  assert.equal(deletes,2);
  assert.equal(cache.stats().resident,0);
  assert.equal(cache.render([item]).size,0);
  assert.equal(cache.prepare([item]),0);
  assert.equal(sources,2);
  cache.dispose();
  return {fallback:true,disposed:deletes};
}
function fly(seed,layout){
  const config=makeConfig(seed,{...currentRecipe,layout});
  const stream=createStream(config,siteAt),sections=sectionStream(),terrain=createTerrain(config);
  const samples=[];
  let origin=[0,0,0],peak=0,peakBytes=0,transitions=0,prior;
  for(let frame=0;frame<240;frame++){
    const t=frame/10,u=t<12?t:24-t,sign=t<12?1:-1;
    const p={x:u*86,y:96-65*Math.sin(u*.24),z:49*Math.sin(u),gliding:true,
      vx:86*sign,vy:-15.6*Math.cos(u*.24)*sign,vz:49*sign*Math.cos(u),bank:Math.sin(t*3)};
    const wind=(x,y,z,dt)=>airAt(nearestSite(config,x,y,z),x,y,z,t+dt);
    const now=wind(p.x,p.y,p.z,0),future=wind(p.x+p.vx,p.y+p.vy,p.z+p.vz,1);
    const near=stream.update(p,{yaw:Math.atan2(-p.vx,-p.vz),pitch:-.13,fov:82,aspect:1.6},
      {x:future.x-now.x,y:future.y-now.y,z:future.z-now.z});
    assert.equal(near[0].site.id,nearestSite(config,p.x,p.y,p.z).id);
    assert.ok(near.length<=42);
    if(prior&&prior!==near[0].site.id)transitions++;
    prior=near[0].site.id;
    if(Math.abs(p.x-origin[0])>768)origin=[1024*Math.round(p.x/1024),0,0];
    const solid=near.filter(a=>!a.site.empty);
    const map=new Map(solid.map(a=>[a.site.id,{}])),ids=[];
    const allowance=frame%11===0?0:Math.min(budget.uploads,frame%3===0?65536:327680);
    const result=sections.update(solid,terrain,1,origin,p,1,map,ids,allowance);
    stream.observeLoad(frame%15===0?1600:75);
    assert.equal(new Set(ids).size,ids.length);
    assert.ok(result.resident<=54&&result.builds<=5&&result.bytes<=allowance);
    peak=Math.max(peak,result.resident);
    peakBytes=Math.max(peakBytes,result.bytes);
    const v=map.get(ids[0])?.data;
    if(v)assert.ok(v.every(Number.isFinite));
    samples.push([prior,ids,result.builds,result.bytes,v?.[0]]);
  }
  assert.ok(transitions>12&&peak>0&&peakBytes>0);
  return {seed,layout,transitions,peak,peakBytes,samples:samples.length,trace:digest(JSON.stringify(samples))};
}
const fallback=failedCapture();
const flights=[41731,115202,779943].map((seed,layout)=>{
  const a=fly(seed,layout);
  assert.deepEqual(a,fly(seed,layout));
  return a;
});
console.log(JSON.stringify({build:buildId(),simulatedAtlasFault:fallback,replays:2,flights},null,2));
