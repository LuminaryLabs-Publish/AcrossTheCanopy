// Positions seed isolated scenarios only. After placement, journey.step
// receives ordinary controller inputs, including the entire return turn.
import assert from 'node:assert/strict';
import {buildId} from '../source/build-id.mjs';
import {makeConfig,nearestSite} from '../source/src/regions/atlas.js';
import {journey,worldKey} from '../source/src/regions/journey.js';
import {currentRecipe} from '../source/src/living/foundations.js';
import {boundary,bands} from '../source/src/living/rimwatch.js';
import {worldFactory} from '../source/production/world.mjs';
import {mkdirSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
const dir=resolve(process.argv[2]??'evidence/sky/crossings');
mkdirSync(dir,{recursive:true});
const config=makeConfig(41731,currentRecipe);
const {world}=await worldFactory().build({size:64,scenario:'warning'});
const start=world.assets.GameState;
const db=new Map(),storage={setItem:(k,v)=>db.set(k,v),getItem:k=>db.get(k)??null};
const boot=()=>journey(config,storage,{persistentCanopy:true,opening:true,start});
const g=boot(),s=g.s,w=s.rim.well,p=s.p;
const report={build:buildId(),seed:config.seed,depth:w.depth,bandMetres:w.height,
  cases:[],direct:[],minClearance:Infinity};
const save=(g,name)=>{
  assert.ok(g.save());
  const saved=db.get(worldKey(config)),resumed=boot();
  assert.equal(resumed.snapshot(),saved);
  assert.equal(resumed.s.site.id,g.s.site.id);
  assert.deepEqual(resumed.s.p,g.s.p);
  writeFileSync(resolve(dir,name+'.json'),JSON.stringify({key:worldKey(config),saved}));
};
function until(g,x,z,max,ctrl={}){
 const {s}=g,p=s.p;
 for(let i=0;i<max;i++){
  const d=Math.hypot(x-p.x,z-p.z);
  if(d<9)return i;
  const want=Math.atan2((p.x-x)*17/d+s.air.x,(p.z-z)*17/d+s.air.z);
  const error=Math.atan2(Math.sin(s.yaw-want),Math.cos(s.yaw-want));
  g.step({...ctrl,dive:p.y>-35,turn:Math.max(-1,Math.min(1,error*8))},1/60);
  if(p.grounded)return -i;
 }
 return 0;
}
g.command('glide');
for(let i=0;i<900&&p.y>0&&p.gliding;i++)g.step({dive:true},1/60);
assert.ok(p.y<=0&&p.gliding);
for(const x of [340,720,860,977,1095,1220,390]){
  const frames=until(g,x,w.z,3400);
  assert.ok(frames>0&&p.gliding&&p.y<w.top);
  const gap=Math.hypot(p.x-w.x,p.z-w.z)-boundary(w,p.x,p.y,p.z);
  assert.ok(x>=720?gap>135:gap<-40);
  if(x>=977)assert.ok(!s.site.empty&&!s.site.well);
  report.direct.push({x:p.x,y:p.y,z:p.z,gap,frames,site:s.site.id,empty:s.site.empty});
  save(g,'flight-'+x);
}
const mesh=bands(w);
for(let i=0;i<w.sections;i++){
  const row=mesh.rows[i],below=mesh.rows[i+1];
  for(let n=0;n<w.stems;n++){
    if(below)assert.deepEqual(row.paths[n*3][0],below.paths[n*3].at(-1));
  }
  // Every point of each segment is on the same side of the broken
  // weave as both endpoints. Bound its maximum bark lobe too.
  for(const path of row.paths)for(let n=1;n<path.length;n++){
    const a=path[n-1],b=path[n];
    assert.ok((a[2]-w.z)*(b[2]-w.z)>0);
    const clearance=Math.min(Math.abs(a[2]-w.z),Math.abs(b[2]-w.z))-1.16*Math.max(a[3],b[3]);
    report.minClearance=Math.min(clearance,report.minClearance);
    assert.ok(clearance>40);
  }
}
assert.ok(mesh.count()<=14);
for(let depth=0;depth<=w.depth;depth++){
  const y=w.top-depth;
  for(const side of [-1,1]){
    const r=boundary(w,side,y,w.z);
    const x=side*(r+138),site=nearestSite(config,x,y,w.z);
    assert.ok(site.empty,'Occupied seam '+[side,y,site.id]);
    const h=s.terrain.floor(x,w.z,y+.33,1);
    assert.ok(h<y-1,'Obstructed at '+[side,y,h]);
  }
}
report.metreSamples=2*(w.depth+1);
function pass(y,side,offset,dip){
  db.clear();
  const g=boot();
  g.command('glide');
  const {s}=g,p=s.p,w=s.rim.well;
  const r=boundary(w,w.x+side,y,w.z);
  Object.assign(p,{x:w.x+side*(r-70),y,z:w.z,vx:side*18,vz:0,vy:0,grounded:false,gliding:true,bank:0,wings:1,facing:-side*Math.PI/2});
  s.yaw=p.facing;s.pitch=0;
  s.site=nearestSite(s.config,p.x,y,p.z);
  let out=false,maxZ=0,peak=0;
  for(let i=0;i<6600;i++){
    const dx=(out?-1:1)*side;
    const steer=offset*Math.max(0,Math.min(1,(Math.abs(p.x-w.x)-r-140)/125));
    const desired=Math.atan2(-(dx*15-s.air.x),-(Math.max(-7,Math.min(7,(w.z+steer-p.z)*.72))-s.air.z));
    const err=Math.atan2(Math.sin(s.yaw-desired),Math.cos(s.yaw-desired));
    g.step({turn:Math.max(-1,Math.min(1,err*8)),climb:p.y<y-4-dip,dive:dip>0&&p.y>y+1-dip},1/60);
    const gap=Math.abs(p.x-w.x)-boundary(w,p.x,p.y,p.z);
    maxZ=Math.max(maxZ,Math.abs(p.z-w.z));
    peak=Math.max(peak,gap);
    if(!p.gliding||maxZ>66)break;
    if(!out&&gap>410){
      out=true;
      if(side===1&&[w.top,w.top-w.depth/2,w.bottom].includes(y))save(g,'depth-'+(w.top-y));
    }
    if(out&&gap<-45)return {ok:true,peak,maxZ,i,dy:p.y-y,offset,dip};
  }
  return {ok:false,peak,maxZ,y,side,dy:p.y-y,ground:p.grounded};
}
for(const y of [...Array.from({length:w.sections},(_,i)=>w.top-i*w.height),w.bottom]){
  for(const side of [-1,1]){
    // A straight line can meet a real deck or limb in the outer forest.
    // Each attempt starts at the section entrance and must fly both legs.
    let result;
    for(const [offset,dip] of [[0,0],[24,0],[-24,0],[0,10],[20,12],[-20,12]]){
      result=pass(y,side,offset,dip);
      if(result.ok)break;
    }
    assert.ok(result.ok,JSON.stringify(result));
    report.cases.push({y,side,...result});
  }
}

// Replay the weathered radial windows using pilot controls on both legs.
function sidePass(port,offset){
  db.clear()
  const g=boot()
  g.command('glide')
  const {s}=g,p=s.p,w=s.rim.well,{dx,dz}=port
  const y=w.top-w.height*(port.band+.5)+offset
  const r=boundary(w,w.x+dx,y,w.z+dz)
  Object.assign(p,{x:w.x+dx*(r-80),y,z:w.z+dz*(r-80),vx:18*dx,vz:18*dz,vy:0,grounded:false,gliding:true,bank:0,wings:1,facing:Math.atan2(-dx,-dz)})
  s.yaw=p.facing;s.pitch=0
  s.site=nearestSite(s.config,p.x,y,p.z)
  let out=false,peak=0,saved=false
  for(let f=0;f<5100;f++){
    const x=p.x-w.x,z=p.z-w.z,d=x*dx+z*dz,t=x*dz-z*dx
    const speed=out?-15:15,keep=Math.max(-8,Math.min(8,-t*.62))
    const desired=Math.atan2(s.air.x-speed*dx-keep*dz,s.air.z-speed*dz+keep*dx)
    const a=s.yaw-desired
    g.step({turn:Math.max(-1,Math.min(1,Math.atan2(Math.sin(a),Math.cos(a))*8)),climb:p.y<y-3,dive:p.y>y+6},1/60)
    const gap=d-boundary(w,p.x,p.y,p.z)
    peak=Math.max(peak,gap)
    if(!p.gliding||Math.abs(t)>100||Math.abs(p.y-y)>100)return null
    if(!saved&&gap>-42){save(g,'outlet-'+port.band);saved=true}
    if(gap>300)out=true
    if(out&&gap<-30)return {band:port.band,sector:port.sector,offset,frames:f+1,peak}
  }
  return null
}
report.outlets=w.faults.outlets.map(port=>{
  for(const offset of [0,52,-52,91,-91,26,-26]){
    const trip=sidePass(port,offset)
    if(trip)return trip
  }
  throw Error('No round trip at outlet '+JSON.stringify(port))
})

function descend(g){
 const {s}=g,{p,rim:{well:w}}=s;
 const rows=new Set();
 let steps=0;
 g.command('glide');
 while(p.y>w.bottom && steps<48000 && p.gliding){
    const dx=p.x-w.x,dz=p.z-w.z;
    const yaw=Math.atan2(dx+s.air.x*3,dz+s.air.z*3);
    const err=s.yaw-yaw;
    g.step({turn:Math.max(-1,Math.min(1,Math.atan2(Math.sin(err),Math.cos(err))*4)),dive:true},1/60);
    if(p.y<=w.top&&p.y>w.bottom)rows.add(Math.floor((w.top-p.y)/w.height));
    steps++;
 }
 return {steps,sections:rows.size,x:p.x,y:p.y,z:p.z,gliding:p.gliding,well:s.chronicle.wells?.[w.id]};
}
db.clear();
const bottom=boot();
report.descent=descend(bottom);
assert.equal(report.descent.sections,w.sections);
assert.ok(report.descent.gliding&&report.descent.y<=w.bottom);
assert.ok(report.descent.well>=w.depth-2);
save(bottom,'descent-bottom');
report.total=report.cases.length;
report.steered=report.cases.filter(c=>c.offset!==0||c.dip!==0).length;
writeFileSync(resolve(dir,'report.json'),JSON.stringify(report,null,2));
console.log(JSON.stringify({...report,cases:undefined}));
