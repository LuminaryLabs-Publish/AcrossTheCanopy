import test from 'node:test';
import assert from 'node:assert/strict';
import {simplify,crownLimits} from '../src/regions/silhouette.js';
import {axes,bounds} from '../src/forest/grove-atlas.js';
import {siteAt,makeConfig} from '../src/regions/atlas.js';
import {growStand} from '../src/regions/growth.js';
import {timber} from '../src/regions/timber.js';
test('A chord retains a bent elbow and both attachment points',()=>{
 const path=Array.from({length:14},(_,i)=>[i,i===5?12:0,0,1]);
 assert.deepEqual(simplify(path,3),[path[0],path[5],path.at(-1)]);
});
test('Adjacent crown leaders share space by size independent of iteration order',()=>{
 const trees=[0,24].map((x,i)=>({role:'ancient',path:[[x,0,0,2+i]]}));
 const a=crownLimits(trees);
 assert.deepEqual(a,crownLimits([...trees].reverse()));
 assert.ok(Math.abs([...a.values()].reduce((s,v)=>s+v)-23.2)<1e-6);
});
test('Actual forest captures fit every orthographic view and preserve the source',()=>{
 const config=makeConfig(41731,{version:2,cities:true,wilds:true});
 assert.equal(axes.length,10);
 for(const i of [-6,0,6]){
  const site=siteAt(config,i,0,0),stand=growStand(site,1),source=timber(site,stand,0);
  const {radius,center}=bounds(source);
  assert.ok(Number.isFinite(radius)&&radius>0);
  for(let k=0;k<source.length;k+=10)
   assert.ok(Math.hypot(...center.map((x,j)=>source[k+j]-x))<radius);
  for(const lod of [1,2]){
   const mesh=timber(site,stand,lod);
   assert.ok(mesh.every(Number.isFinite)&&mesh.length<source.length);
  }
  assert.deepEqual(timber(site,stand,0),source);
 }
});
