import test from 'node:test';
import assert from 'node:assert/strict';
import {shaft,rimSkeleton} from '../src/regions/ecology.js';
import {rimMesh} from '../src/regions/long-view.js';
import {canopyGarden} from '../src/regions/epiphytes.js';
const seed=41731;
test('Crown meshes retain lobe tips across detail levels and regenerate deterministically',()=>{
  const well=shaft(seed,-1,0);
  function tips(mesh){
    const result=new Set();
    for(let i=0;i<mesh.length;i+=10){
      if(mesh[i+8]===30&&mesh[i+4]>.99999)
        result.add([mesh[i],mesh[i+1],mesh[i+2]].join('/'));
    }
    return result;
  }
  const a=rimMesh(seed,well,0,0),b=rimMesh(seed,well,0,1),c=rimMesh(seed,well,0,2);
  assert.ok(a.length>b.length&&b.length>c.length);
  const near=tips(a),mid=tips(b),far=tips(c);
  assert.ok(far.size>=rimSkeleton(well).rows[0].foliage.length*5);
  for(const t of far)assert.ok(near.has(t)&&mid.has(t));
  assert.deepEqual(a,rimMesh(seed,well,0,0));
});
test('Rim meshes, normals and garden attachments remain finite and clear the well',()=>{
  for(const i of [-1,0,1]){
    const w=shaft(seed,i,0);
    const mesh=rimMesh(seed,w,0,0);
    const plants=canopyGarden(mesh,w.seed,20,0,true,w);
    assert.ok(mesh.every(Number.isFinite)&&plants.every(Number.isFinite));
    for(let j=0;j<mesh.length;j+=10){
      assert.ok(Math.abs(Math.hypot(mesh[j+3],mesh[j+4],mesh[j+5])-1)<.002);
    }
    for(let j=0;j<plants.length;j+=10){
      assert.ok(Math.hypot(plants[j]-w.x,plants[j+2]-w.z)>w.radius);
    }
  }
});
test('Reference rim vertex payload stays within Canopy Volume at all detail levels',()=>{
  const well=shaft(seed,0,0);
  for(const [lod,limit] of [46293120,24478080,15941760].entries()){
    const bytes=rimSkeleton(well).rows.reduce((sum,_,i)=>sum+rimMesh(seed,well,i,lod).byteLength,0);
    console.log('rim bytes',lod,bytes,'previous',limit);
    assert.ok(bytes<=limit);
  }
});
