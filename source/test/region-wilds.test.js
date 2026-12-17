import test from 'node:test';
import assert from 'node:assert/strict';
import { makeConfig, profiles, siteAt, nearestSite, biomeAt } from '../src/regions/atlas.js';
import { ecology, shaft, rimSkeleton } from '../src/regions/ecology.js';
import { boughs } from '../src/regions/caverns.js';
import { rimMesh, longView } from '../src/regions/long-view.js';
import { wardAt, planTown, siteFor } from '../src/regions/civilization.js';
import { task } from '../src/regions/dispatch.js';
import { journey, unpack } from '../src/regions/journey.js';
const seed=41731;
const old=makeConfig(seed,{version:2,cities:true});
const cfg=makeConfig(seed,{...old,wilds:true,volumetric:process.env.CANOPY_VOLUME==="1"});
test('All 36 biomes occur and blend continuously in three dimensions',()=>{
  const seen=new Set();
  for(let i=-10;i<=10;i++)for(let k=-10;k<=10;k++)for(let j=-6;j<=0;j++){
    const e=ecology(seed,i*680,96+j*390,k*680,profiles);
    seen.add(e.name);
    assert.ok(e.weights.every(w=>w>=0)&&Math.abs(e.weights.reduce((a,b)=>a+b)-1)<1e-10);
    assert.ok(e.climate.every(Number.isFinite));
  }
  assert.equal(seen.size,36);
  for(let i=-10;i<=10;i++)for(let axis=0;axis<3;axis++){
    const a=[(i+.5)*112,-660,2016],b=[...a];
    a[axis]-=.0001;b[axis]+=.0001;
    const l=biomeAt(cfg,...a),r=biomeAt(cfg,...b);
    assert.ok(l.ecology.every((v,k)=>Math.abs(v-r.ecology[k])<.00001));
    assert.ok(Math.abs(l.wind-r.wind)<.0001);
  }
});
test('Braidwood retains 75 homes and 115 mission routes, preview cannot write',()=>{
  const town=c=>wardAt(siteAt(c,0,0,0)).town;
  const wards=c=>planTown(c,town(c)).list;
  const a=wards(old),b=wards(cfg);
  const address=w=>[w.i,w.j,w.k];
  assert.equal(b.length,75);
  assert.deepEqual(a.map(address),b.map(address));
  const book=journey(old).s.book;
  for(const w of b){
    assert.ok(wardAt(siteFor(cfg,w)));
    assert.ok(unpack(old,JSON.stringify({version:1,home:address(w),book,config:old})));
  }
  for(let i=0;i<115;i++){
    const left=task(town(old),i),right=task(town(cfg),i);
    for(const k of ['start','target'])assert.deepEqual(address(a[left[k]]),address(b[right[k]]));
  }
  let writes=0;
  journey(cfg,{setItem(){writes++}}).save();
  assert.equal(writes,0);
});
test('Clear diameter holds across rim triangles, collision paths and all levels',()=>{
  for(let i=-24;i<=24;i++)for(let k=-24;k<=24;k++){
    const w=shaft(seed,i,k);assert.ok(w.radius>=25&&w.radius<=500);
  }
  for(const i of [-1,0,1]){
    const w=shaft(seed,i,0);
    assert.equal(2*w.radius,[50,1000,400][i+1]);
    for(const {paths} of boughs(cfg).groups)for(const {path} of paths)for(const [x,y,z,r] of path)
      assert.ok(y+1.2*r<w.bottom||Math.hypot(x-w.x,z-w.z)>w.radius+1.2*r);
    for(const [j,row] of rimSkeleton(w).rows.entries()){
      for(const path of row.paths)for(const [x,,z,r] of path)
        assert.ok(Math.hypot(x-w.x,z-w.z)>w.radius+r);
      for(let lod=0;lod<3;lod++){
        const a=rimMesh(seed,w,j,lod);
        // Closest point along each projected edge, including coarse chords.
        for(let k=0;k<a.length;k+=10){
          const m=k%30===20?k-20:k+10;
          const x=a[k]-w.x,z=a[k+2]-w.z,u=a[m]-a[k],v=a[m+2]-a[k+2];
          const t=Math.min(1,Math.max(0,-(x*u+z*v)/(u*u+v*v||1)));
          assert.ok((x+t*u)**2+(z+t*v)**2>=w.radius**2);
        }
      }
    }
  }
});
test('Pilot traverses all three reference openings in live journey physics',()=>{
  for(const i of [-1,0,1]){
    const w=shaft(seed,i,0),g=journey(cfg),s=g.s,p=s.p;
    Object.assign(p,{x:w.x,y:i===-1?124:196,z:w.z+w.radius,grounded:false,gliding:true,wings:1,vz:-21,airspeed:21});
    s.site=nearestSite(cfg,p.x,p.y,p.z);s.pitch=i===-1?-.27:-.16;
    for(let n=0;n<60*75&&p.z>w.z-w.radius;n++)g.step({},1/60);
    console.log('flight',w.radius*2,s.elapsed,p.x,p.y,p.z);
    assert.ok(s.p===p&&p.gliding&&p.z<=w.z-w.radius&&!p.grounded);
  }
});
test('Horizon spans all pitches, reuses buffers and covers signed addresses',()=>{
  const draw=longView(cfg),origin=[0,0,0],regions=new Map();
  const frame=()=>draw({x:0,y:160,z:0},origin,{x:0,y:160,z:0,visible:()=>true},regions,[],[]);
  assert.ok(frame()>0);
  assert.equal(frame(),0);
  for(const pitch of [240,960,3840])assert.ok([...regions.keys()].some(k=>k.startsWith('horizon/'+pitch+'/')));
  for(let x=-21000;x<=21000;x+=480)for(let z=-21000;z<=21000;z+=480){
    if(Math.hypot(x,z)>21000)continue;
    assert.equal([240,960,3840].filter(p=>regions.has('horizon/'+p+'/'+Math.floor(x/(4*p))+'/'+Math.floor(z/(4*p)))).length,1);
  }
});
test('All reference shafts allow an uninterrupted fall through the core',()=>{
  for(const i of [-1,0,1]){
    const w=shaft(seed,i,0),g=journey(cfg),p=g.s.p;
    Object.assign(p,{x:w.x,z:w.z,y:w.top-1,grounded:false,vy:-1});
    g.s.site=nearestSite(cfg,p.x,p.y,p.z);
    for(let n=0;n<3600&&p.y>w.bottom&&!p.grounded;n++)g.step({},1/60);
    assert.ok(g.s.p===p&&!p.grounded&&p.y<=w.bottom);
    assert.ok(Math.hypot(p.x-w.x,p.z-w.z)<1);
  }
});

import { ridgeAt, skylinePatch } from '../src/regions/long-view.js';
test('Retained horizon landmarks have identical geometry at all three pitches',()=>{
  for(const i of [-1,0,1])for(const k of [-1,0,1]){
    const meshes=[240,960,3840].map(p=>skylinePatch(seed,p,i*3840/p,k*3840/p,[0,0,0]));
    const anchor=ridgeAt(seed,i*15360,k*15360);
    if(!anchor){
      assert.ok(siteAt(makeConfig(seed,{...cfg,volumetric:true}),Math.round(i*15360/112),0,Math.round(k*15360/112)).empty);
      continue;
    }
    // Compare the complete landmark, including every surviving leader.
    const axes=[anchor.tree.path,...anchor.tree.branches.map(b=>b.path)];
    const floats=(axes.reduce((n,path)=>n+(path.length-1)*6,0)+anchor.tree.buds.length*10)*30;
    assert.ok(meshes.every(m=>m.length>=floats));
    for(const m of meshes.slice(1))assert.deepEqual(m.subarray(0,floats),meshes[0].subarray(0,floats));
  }
});
test('Signed ridges remain stable across render origin changes',()=>{
  const offset=[1024,-1024,2048];
  const a=skylinePatch(seed,240,-2,3,[0,0,0]),b=skylinePatch(seed,240,-2,3,offset);
  assert.equal(a.length,b.length);
  for(let i=0;i<a.length;i++)assert.ok(Math.abs(a[i]-b[i]-(offset[i%10]??0))<.001);
  const samples=Array.from({length:101},(_,i)=>ridgeAt(seed,(i-50)*240,0)).filter(Boolean);
  assert.ok(samples.length>40);
  for(const h of samples)assert.equal(h.height,h.site.y+h.tree.path.at(-1)[1]);
});

test('Canopy adventure saves separately from the old city and flight preview',()=>{
  const map=new Map(),storage={getItem:k=>map.get(k),setItem:(k,v)=>map.set(k,v)};
  const original=journey(old,storage);assert.ok(original.save());
  const first=[...map.entries()][0];
  const game=journey(cfg,storage,{persistentCanopy:true});
  game.s.book.credits=19;
  assert.ok(game.save());
  assert.equal(map.size,2);
  assert.equal(map.get(first[0]),first[1]);
  assert.equal(journey(cfg,storage,{persistentCanopy:true}).s.book.credits,19);
});
