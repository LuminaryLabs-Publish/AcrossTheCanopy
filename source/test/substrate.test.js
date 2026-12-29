import {test} from 'node:test'
import assert from 'node:assert/strict'
import {makeConfig,siteAt} from '../src/regions/atlas.js'
import {historyKey,substrate} from '../src/living/substrate.js'
import {currentRecipe,chartWorld} from '../src/living/foundations.js'
import {worldFactory} from '../production/world.mjs'
import {skywell} from '../src/living/weatherfront.js'
const seed=41731,config=makeConfig(seed,currentRecipe),home=[0,0,0]
test('Planet, Skywell and WorldBuild resolve the same regional history',async()=>{
 const {world:{assets}}=await worldFactory().build({size:64})
 const p=chartWorld({job:{seed,recipe:currentRecipe,address:home}})
 assert.deepEqual(assets.Planet.history,p.history)
 assert.equal(assets.Skywell.history.generation,160)
 assert.equal(assets.PlanetHistory.history.hash,p.history.hash)
 assert.equal(assets.Geometry.history.hash,p.history.hash)
 assert.throws(()=>skywell({Planet:p,PlanetHistory:{history:historyKey(8)}}),/history/)
})
test('history is continuous in metres, with no leakage into custom seeds',()=>{
 const site=siteAt(config,...home)
 assert.equal(site.history.weight,1)
 assert.equal(substrate(8,0,-2016).weight,0)
 assert.equal(substrate(seed,9e5,-2016).weight,0)
 for(const x of [-624,-208,208,624]){
   const a=substrate(seed,x-.0001,-2016),b=substrate(seed,x+.0001,-2016)
   assert.ok(Object.keys(a).every(k=>Math.abs(a[k]-b[k])<1e-5))
 }
})

import {position} from '../src/living/placement.js'
test('habitat ranking improves the occupied sites without disturbing deck IDs',()=>{
 let wins=0
 for(let i=2;i<202;i++){
   const site=siteAt(config,i%16,-2,Math.floor(i/16)-17)
   const a=position(site,0,-21,-19)
   assert.equal(a,position(site,0,-21,-19))
   assert.ok(a.x<=-21&&a.z<=-19&&a.fit>=a.original)
   if(a.fit>a.original)wins++
 }
 assert.ok(wins>60)
 console.log('Improved placements',wins,'/ 200')
})

test('the habitat census replenishes enough sites to avoid artificial starvation',async()=>{
 const h=await worldFactory().wood('PlanetHistory',{seed,address:[0,0,-18],history:{step:10,fromSeed:true,placement:'habitat'}})
 const {project}=await import('../../scripts/survey-foundations.mjs')
 assert.deepEqual(bearings(h.assets),records)
 assert.deepEqual(falls(h.wood),archive)
 assert.equal(h.wood.placement,'habitat')
 assert.equal(h.wood.digest,historyKey(seed).hash)
 assert.ok(h.wood.stats.regrowing>500)
 assert.deepEqual(project(h.wood),JSON.parse((await import('node:fs')).readFileSync(new URL('../data/substrate.json',import.meta.url))))
})

import {sea,repel,pore,ventLift,basinFloor} from '../src/living/ocean-floor.js'
import {oceanPayload} from '../src/regions/ocean-mesh.js'
import {hydrology} from '../src/living/fungal-ocean.js'
test('thermal network, gallery floors and continuously joined ocean collider',async()=>{
 const o=sea(seed),fs=await import('node:fs')
 const cfg=JSON.parse(fs.readFileSync(new URL('../production/FungalOcean.nexus',import.meta.url))).steps[0].config
 assert.deepEqual(cfg,JSON.parse(fs.readFileSync(new URL('../data/ocean.json',import.meta.url))))
 let vents=0,contacts=0,water=0
 const rim=()=>new Set()
 const edges=[]
 for(const i of [-1,0]){
   const {data}=oceanPayload(config,{i,j:0,k:-8,origin:[0,0,0]})
   const edge=rim()
   for(let n=0;n<data.length;n+=10){
     const [x,y,z]=data.subarray(n,n+3)
     if(data[n+8]===41){water++;continue}
     if(x===0)edge.add(y+','+z)
     assert.ok(Math.abs(pore(o,x,y,z).space)<.006)
     if(data[n+4]>.87&&n%90===0&&Math.abs(basinFloor(o,x,y+.2,z)-y)<.01){
       const p={x,y:y-1,z,vx:0,vy:-10,vz:0}
       repel(o,p)
       assert.ok(p.y>y-1)
       contacts++
     }
   }
   edges.push(edge)
 }
 assert.deepEqual(edges[0],edges[1])
 for(let a=0;a<=o.network.levels;a++){
   const h=-a*o.network.tier
   const {sx,sz}=hydrology(o,h)
   assert.ok(pore(o,sx,h+o.datum,sz).space>12)
   for(let i=0;i<80;i++)if(ventLift(o,sx+66+i*4,h+o.datum+2,sz)>0)vents++
 }
 assert.ok(water>0&&contacts>0&&vents>0&&edges[0].size>0)
 console.log('Bed contacts, steam samples, water triangles, seam vertices',contacts,vents,water/3,edges[0].size)
})

import {rimwatch,bands,axis} from '../src/living/rimwatch.js'
import records from '../data/bearings.json' with {type:'json'}
import {bearings} from '../../scripts/survey-bearings.mjs'
test('buttresses take real loads and spend each host water budget once',()=>{
 const w=rimwatch(seed),r=bands(w).rows[w.sections-1],budget=new Map()
 for(const b of w.bases)if(b.host)budget.set(b.host,(budget.get(b.host)??0)+b.food)
 for(const {host,uptake} of records.rows)assert.ok((budget.get(host)??0)<=uptake+.00001)
 const stems=new Set()
 for(const {path,stem} of r.roots){
   assert.deepEqual(path[0].slice(0,3),r.paths[stem*3][0].slice(0,3))
   const [x,y,z]=path.at(-1)
   assert.ok(pore(sea(seed),x,y,z).space<=-4)
   assert.ok(r.near(x,z).some(([,q])=>q===path.at(-1)))
   stems.add(stem)
 }
 assert.equal(stems.size,w.stems)
 assert.ok(budget.size>4&&budget.size<w.stems)
 console.log('Root contacts, stems, hosts',r.roots.length,stems.size,budget.size)
})

test('stem radii, deep collars and contacts stay continuous over mixed-detail joints',()=>{
 const w=rimwatch(seed),{rows}=bands(w)
 let joins=0,low=100,high=0,variation=0
 for(let n=0;n<w.stems;n++){
   const radii=[]
   for(let j=0;j<=w.sections;j++){
     const y=w.top-j*w.height
     const [x,h,z,r]=axis(w,n,y)
     assert.ok([x,h,z,r].every(Number.isFinite)&&r>0&&r<=39)
     radii.push(r)
     high=Math.max(high,r);low=Math.min(low,r)
   }
   if(Math.max(...radii)-Math.min(...radii)>6)variation++
 }
 for(let i=1;i<w.sections;i++)for(let n=0;n<w.stems;n++){
   assert.deepEqual(rows[i].paths[n*3].at(-1),rows[i-1].paths[n*3][0])
   joins++
 }
 assert.equal(variation,w.stems)
 console.log('Joins, varying stems and radius range (m)',joins,variation,low.toFixed(2),high.toFixed(2))
})

import {falls} from '../../scripts/survey-falls.mjs'
import archive from '../data/fallen.json' with {type:'json'}
test('no duplicate timber or unfunded growth when replaying the lowest bands',()=>{
 const w=rimwatch(seed),rows=bands(w).rows,seen=new Set()
 let sprouts=0,trace=''
 for(let j=w.sections-1;j>=w.sections-3;j--){
   const row=rows[j]
   for(const {id,path,seat:[n,next,q],child} of row.falls){
     assert.ok(!seen.has(id))
     seen.add(id)
     for(const [i,p] of [[n,path[0]],[next,path.at(-1)]]){
       const pin=row.paths[i*3][q]
       assert.ok(Math.hypot(...p.slice(0,3).map((v,d)=>pin[d]-v))<.001)
     }
     if(child){
       assert.ok(child.height*.55*Math.PI*child.base**2<=child.reserve+.001)
       assert.ok(path.some(p=>p.slice(0,3).every((v,d)=>v===child.axis[0][d])))
       assert.ok(row.near(child.axis[0][0],child.axis[0][2]).some(([p])=>p===child.axis[0]))
       if(!trace)trace=[n,w.top-path[5][1]].join('/')
       sprouts++
     }
   }
 }
 assert.ok(seen.size>30&&sprouts>0)
 assert.equal(bands(rimwatch(99)).rows[w.sections-1].falls.length,0)
 console.log('Supported falls, successors, first seat',seen.size,sprouts,trace)
})

import {boundary} from '../src/living/rimwatch.js'
import {shaft,localShaft} from '../src/regions/ecology.js'
test('support reshapes the throat, preserves named wells and exposes lateral ports',()=>{
 const w=rimwatch(seed),base={...w,faults:null}
 const differences=[]
 for(let y=w.bottom;y<w.top;y+=110)for(let n=0;n<12;n++){
   const a=n*.52,x=w.x+Math.sin(a),z=w.z+Math.cos(a)
   differences.push(boundary(w,x,y,z)-boundary(base,x,y,z))
 }
 assert.ok(Math.min(...differences)<-8&&Math.max(...differences)>8)
 assert.equal(w.faults.outlets.length,4)
 const wild=shaft(seed,-2,2,true)
 assert.deepEqual(localShaft(seed,wild.x,wild.z,42,true),wild)
 assert.notEqual(wild.depth,shaft(seed,-2,2,false).depth)
 assert.equal(boundary(w,w.x,w.top,w.z),boundary(base,w.x,w.top,w.z))
 console.log('Outlet bands, inward and outward shift',w.faults.outlets.map(o=>o.band),Math.min(...differences).toFixed(1),Math.max(...differences).toFixed(1))
})

import {tracks,windowFor} from '../src/regions/flight-window.js'
import {basinTiles} from '../src/regions/ocean-mesh.js'
test('lead handles banks, reversals and fast vertical crossings even at the bed',()=>{
 const w=rimwatch(seed),o=sea(seed),origin=[0,0,0]
 const f={visible:()=>true,x:0,y:o.datum,z:w.z}
 let runs=0,maxRows=0,maxTiles=0
 for(const vy of [-78,78])for(let j=0;j<=72;j++)for(const bank of [-.75,.75]){
   const p={x:249,z:w.z,y:w.top-j*w.height,gliding:true,vx:42,vy,vz:8,bank}
   const path=tracks(p,580,{x:9,y:-5,z:0})
   assert.equal(path.length,3)
   const {bands,first,end}=windowFor(w,path)
   assert.ok(bands.every(v=>v>=first&&v<end))
   maxRows=Math.max(maxRows,end-first)
   const tiles=basinTiles(config,p,origin,f,path)
   maxTiles=Math.max(maxTiles,tiles.length)
   assert.equal(new Set(tiles.map(t=>t.id)).size,tiles.length)
   if(j===72&&vy<0){
     assert.ok(tiles.some(t=>t.i===1&&t.j===-1))
     assert.equal(tiles[0].origin,origin)
   }
   runs++
 }
 assert.ok(maxRows<=11&&maxTiles>0&&maxTiles<=40)
 console.log('Predictive paths, max bands, max bed tiles',runs,maxRows,maxTiles)
})
test('water and solid vertices agree across adjacent cave tiers and shifted origins',()=>{
 const surface=(j,origin)=>{
   const {data}=oceanPayload(config,{i:0,j,k:-8,origin})
   const out=new Set()
   for(let n=0;n<data.length;n+=10){
     const y=data[n+1]+origin[1]
     if(y===sea(seed).datum-64)out.add((data[n]+origin[0]).toFixed(2)+','+(data[n+2]+origin[2]).toFixed(2))
   }
   return out
 }
 const a=surface(0,[0,0,0]),b=surface(-1,[0,-20480,0])
 assert.ok(a.size>12)
 assert.deepEqual(a,b)
 console.log('Gallery seam positions',a.size)
})

import {outline} from '../src/regions/long-view.js'
import {rimSkeleton} from '../src/regions/ecology.js'
test('worker fallback reaches each root or log tip and preserves both survey versions',()=>{
 for(const count of [2,5,7,8,11,17]){
   const path=Array.from({length:count},(_,i)=>[0,i,0,.5])
   const a=outline({paths:[path]},[0,0,0])
   let end=-1
   for(let n=0;n<a.length;n+=10){end=Math.max(end,a[n+1]);assert.equal(a[n+8],25)}
   assert.equal(end,count-1)
 }
 const a=shaft(seed,-2,2,true)
 assert.equal(a,shaft(seed,-2,2,true))
 assert.notEqual(rimSkeleton(a),rimSkeleton(shaft(seed,-2,2,false)))
})
