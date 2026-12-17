import {siteAt,makeConfig} from '../src/regions/atlas.js';
import {growStand} from '../src/regions/growth.js';
import {timber} from '../src/regions/timber.js';
const c=makeConfig(41731,{version:2,cities:true,wilds:true,volumetric:true});
function mask(mesh,d){
 const size=128,out=new Uint8Array(size*size);
 const x=i=>64+mesh[i+d]*.54,y=i=>76-mesh[i+1]*.54;
 for(let i=0;i<mesh.length;i+=30){
  const a=x(i),b=y(i),u=x(i+10)-a,v=y(i+10)-b,w=x(i+20)-a,t=y(i+20)-b,D=u*t-v*w;
  if(Math.abs(D)<1e-10)continue;
  for(let r=Math.max(0,Math.ceil(b+Math.min(0,v,t)));r<=Math.min(size-1,b+Math.max(0,v,t));r++)
   for(let s=Math.max(0,Math.ceil(a+Math.min(0,u,w)));s<=Math.min(size-1,a+Math.max(0,u,w));s++){
    const l=((s-a)*t-(r-b)*w)/D,k=((r-b)*u-(s-a)*v)/D;
    if(l>=0&&k>=0&&l+k<=1)out[r*size+s]=1;
   }
 }
 return out;
}
import test from 'node:test';
import assert from 'node:assert/strict';
import {structure,detailAt} from '../src/regions/structure.js';
import {proxy} from '../src/regions/skyline.js';
import {neighbors} from '../src/regions/atlas.js';
import {planTown,wardAt,siteFor,joined} from '../src/regions/civilization.js';
import {span} from '../src/regions/routes.js';
import {skylineTowns} from '../src/regions/quarters.js';

test('Grove occupancy masks overlap by at least 95% from both horizontal axes',()=>{
 for(const i of [-6,0,6]){
  const site=siteAt(c,i,0,0),stand=growStand(site,1);
  const a=timber(site,stand,0);
  for(const lod of [1,2]){
   const b=timber(site,stand,lod);
   for(const d of [0,2]){
    const A=mask(a,d),B=mask(b,d);
    const iou=A.reduce((s,x,n)=>s+(x&B[n]),0)/A.reduce((s,x,n)=>s+(x|B[n]),0);
    console.log('mask',i,lod,d,iou);
    assert.ok(iou>=.95);
   }
  }
 }
});

test('Distant stations, leader parents and signed grove addresses agree with near growth',()=>{
 let count=0,links=0,max=0;
 for(let i=-10;i<=10;i++)for(let k=-10;k<=10;k++){
  const a=siteAt(c,i,0,k);
  if(a.empty)continue;
  count++;
  const data=[],indices=[];
  proxy(data,indices,a,[a.x,a.y,a.z]);
  assert.ok(indices.length>0&&indices.every(n=>n>=0&&n<data.length/10));
  const trees=growStand(a,1).trees;
  const shape=structure(a);
  for(const t of shape){
   const parent=trees.find(x=>x.id===t.id);
   assert.ok(parent);
   assert.deepEqual(t.path,parent.path);
   for(const b of t.branches){
    assert.equal(b.parentId,t.id);
    assert.deepEqual(b.path,parent.branches.find(x=>x.id===b.id)?.path);
    links++;
   }
  }
  for(const n of [13,17]){
   for(let j=0;j<3;j++){
    const center=[0,1,2].reduce((s,v)=>s+Math.fround(data[(3*n+v)*10+j])/3,0);
    max=Math.max(max,Math.abs(center-shape[0].path[n][j]));
   }
  }
 }
 console.log('groves',count,'attachments',count*2,'leader links',links,'max axis error (m)',max);
 assert.equal(count,361);assert.ok(max<.00001&&links>0);
});

test('Distant Braidwood ward supports and real bridge endpoints share addresses',()=>{
 const home=siteAt(c,0,0,0),town=wardAt(home).town;
 const wards=planTown(c,town).list;
 const data=skylineTowns(c)(home,home,[0,0,0]).get('port/'+town.id).data;
 assert.ok(data.every(Number.isFinite));
 let links=0;
 for(const w of wards){
  const a=siteFor(c,w);
  assert.ok(structure(a).length);
  for(const b of neighbors(c,a).slice(0,2)){
   if(!joined(a,b))continue;
   const p=span(a,b).point(1),q=span(b,a).point(0);
   assert.ok(Math.hypot(...['x','y','z'].map((key,j)=>a[key]+p[j]-b[key]-q[j]))<.00001);
   links++;
  }
 }
 console.log('wards',wards.length,'spans',links);
 assert.equal(wards.length,75);assert.ok(links>0);
});

test('Projected detail changes with field of view and object size',()=>{
 assert.deepEqual([1,20,50,120,250,450,1200,2000,5000,15000].map(d=>detailAt(d)),[0,1,2,3,4,5,6,7,8,9]);
 assert.ok(detailAt(900,45)<detailAt(900,90));
 assert.ok(detailAt(900,78,240)<detailAt(900));
});
