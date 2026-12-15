import {test} from 'node:test';
import assert from 'node:assert/strict';
import {sunPass} from "../src/providers/sun.js";
import {clusterMesh, selectClusters} from '../src/providers/forest-clusters.js';
const identity=[1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1];
function face(x,y,z,id=0){
  return [x,y,z,0,1,0,0,1,id,1,x,y+.1,z,0,1,0,0,1,id,1,x+.1,y,z,0,1,0,0,1,id,1];
}
test('static scenery skips six offscreen groups and reuses the index list',()=>{
 const data=[...face(0,0,0),...face(-4,0,0),...face(4,0,0),...face(0,4,0),...face(0,-4,0),...face(0,0,-4),...face(0,0,4),...face(-.5,.5,.2)];
 const s=clusterMesh(new Float32Array(data),3);
 assert.equal(selectClusters(s,identity),true);
 assert.deepEqual([...s.indices.slice(0,s.count)],[0,1,2,21,22,23]);
 assert.equal(selectClusters(s,identity),false);
 const m=identity.slice();m[12]=-4;
 assert.equal(selectClusters(s,m),true);
 assert.deepEqual([...s.indices.slice(0,s.count)],[6,7,8]);
 m[12]=-12;selectClusters(s,m);assert.equal(s.count,0);
 m[12]=4;selectClusters(s,m);assert.equal(s.count,3);
});
test('forest edge keeps moving foliage, partial triangles and the final short group',()=>{
 const s=clusterMesh(new Float32Array([...face(1.12,0,0,1),...face(2,0,0,5),...face(-1.05,0,0)]),6);
 selectClusters(s,identity);assert.equal(s.count,9);
});

test('static light depth is reused until movement or a changed caster, with live riders and an uncached fallback',()=>{
  for(const available of [true,false]){
    let checks=0, copies=0, released=0;
    const gl=new Proxy({
      FRAMEBUFFER_COMPLETE:1,
      checkFramebufferStatus:()=> ++checks===1||available ? 1 : 0,
      createFramebuffer:()=>({}), createRenderbuffer:()=>({}),createTexture:()=>({}),
      deleteRenderbuffer:()=>released++, blitFramebuffer:()=>copies++
    },{get:(context,key)=>context[key]??(()=>{})});
    const pass=sunPass(gl,()=>({}),{},true);
    const village={id:'oak'}, rider={id:'courier'}, replacement={id:'regrowth'};
    function frame(x,scenery){
      const drawn=[];
      pass.cast([x,38,61],[scenery],[rider],r=>drawn.push(r.id));
      return drawn;
    }
    assert.deepEqual(frame(0,village),['oak','courier']);
    assert.deepEqual(frame(.25,village),available?['courier']:['oak','courier']);
    assert.deepEqual(frame(6,village),['oak','courier']);
    assert.deepEqual(frame(6,replacement),['regrowth','courier']);
    assert.equal(copies,available?4:0);
    pass.dispose();
    assert.equal(released,1);
  }
});
