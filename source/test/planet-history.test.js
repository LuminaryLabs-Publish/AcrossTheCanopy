import {test} from 'node:test'
import assert from 'node:assert/strict'
import {worldFactory} from '../production/world.mjs'
import {loadDocuments} from '../production/runtime.mjs'
import {PlanetHistory,anatomy,unpack,targets,ages,sha} from '../src/living/planet-history.js'
const runner=worldFactory(),home={seed:41731,address:[0,0,-18]}
let cache
const get=()=>cache??=runner.wood('PlanetHistory',{...home,history:{step:1}})
const cfg=loadDocuments().get('PlanetHistory').steps[0].config
test('history is a bare stop and the control remains addressable',async()=>{
 const {wood,stages}=await get()
 assert.equal(stages.length,10)
 assert.deepEqual(stages.slice(-2),['WoodValidation','PlanetHistory'])
 assert.equal(wood.count,1)
 const [r]=unpack(wood)
 const a=anatomy(r,.2),b=anatomy(r,1)
 assert.ok(a.height<b.height&&a.heart<b.heart&&b.sapwood>0&&b.wet>b.dry&&b.stress>0)
 assert.throws(()=>unpack({...wood,seed:0}),/checksum/)
})

import {injury} from '../src/living/planet-history.js'
test('wounds weaken the same loaded tree without creating material',async()=>{
 const [r]=unpack((await get()).wood)
 const a=injury(r,.1),b=injury(r,1)
 assert.ok(b.hollow>a.hollow&&b.stress>a.stress&&b.bark>a.bark&&b.loss<r.mass)
})

const saved=new Map()
async function history(i){
 const {assets,wood}=await get()
 if(i===1)return wood
 if(!saved.has(i)){
   const previous=await history(i-1)
   saved.set(i,PlanetHistory({...assets,job:{history:{step:i,previous}}},cfg))
 }
 return saved.get(i)
}
import {groundFall} from '../src/living/planet-history.js'
test('rolling dissipates energy, dense logs sink and the balanced grove stays intact',async()=>{
 const state=await history(3),rows=unpack(state)
 assert.equal(rows.length,100)
 assert.ok(state.stats.localPieces>29&&state.stats.sinking>0)
 const [r]=rows
 assert.ok(groundFall(r,.2).run>=groundFall(r,0).run)
 assert.equal(groundFall({...r,water:0},0).sink,0)
 assert.ok(rows.every(v=>v.buried>=0&&v.buried<=2*v.radius&&v.drift>0))
 assert.equal((await get()).assets.WoodCollapse.summary.unstable,0)
 assert.equal(state.previous,(await history(2)).digest)
})

import {network} from '../src/living/planet-history.js'
test('wet beds connect across bin edges and partition deadwood once',async()=>{
 const state=await history(4),rows=unpack(state)
 const links=network(rows)
 assert.ok(state.stats.cavities>0&&state.stats.links>0)
 assert.ok(rows.every((r,i)=>r.compact>=0&&r.compact<=1&&r.retained<=r.loss&&r.food<=r.retained&&
   r.level>0&&r.void>=0&&r.void<=1&&links[i].every(j=>i!==j&&links[j].includes(i))))
 assert.equal(rows.reduce((n,r)=>n+r.links,0),2*state.stats.links)
})

test('a single viable host feeds each juvenile and the local pile still balances',async()=>{
 const state=await history(5),rows=unpack(state)
 assert.ok(state.stats.regrowing>0&&state.stats.regrowing<rows.length&&state.stats.blocked>0)
 assert.ok(rows.every((r,i)=>r.young>0?r.parent===i&&r.young<r.food&&r.links>0:r.parent===-1))
 const {WoodRenewal:near}= (await get()).assets
 assert.equal(near.summary.unstable,0)
 assert.equal(state.stats.localStems,near.stems.length)
 assert.ok(near.stems.every(t=>t.roots.length&&near.logs.some(l=>l.id===t.parent)))
 const {assets}=await get()
 assert.throws(()=>PlanetHistory({...assets,job:{history:{step:5,previous:state}}},cfg),/predecessor/)
})

test('three generations inherit site identity, seed bank and traits from a serialized predecessor',async()=>{
 const s=await history(6),prev=await history(5)
 const r=unpack(s),p=unpack(prev)
 assert.equal(s.epochs[0].living,prev.stats.regrowing)
 assert.equal(s.epochs[1].living,s.epochs[0].offspring)
 assert.ok(s.stats.regrowing>0&&r.every((q,i)=>q.x===p[i].x&&q.z===p[i].z&&q.generation===3))
 assert.ok(r.some((q,i)=>q.trait!==p[i].trait))
 const {assets}=await get()
 const restarted=PlanetHistory({...assets,job:{history:{step:6,previous:JSON.parse(JSON.stringify(prev))}}},cfg)
 assert.equal(s.digest,restarted.digest)
})

import {compete,total} from '../src/living/planet-history.js'
test('migration pays its donor, moves one edge in an epoch and retains diversity',async()=>{
 const rows=unpack(await history(6)),links=network(rows)
 const start=total(rows,r=>r.young)
 const {destinations,migrations}=compete(rows,links,4,41731)
 assert.ok(migrations>0&&Math.abs(total(rows,r=>r.young)-start)<1e-5)
 assert.ok(destinations.every((j,i)=>j<0||links[i].includes(j)&&destinations[j]<0))
 const file=await history(7),next=unpack(file)
 assert.ok(file.stats.scarce>0&&file.stats.scarce<rows.length&&file.stats.regrowing>200&&file.stats.migrations>0)
 assert.ok(new Set(next.map(r=>Math.floor(100*r.trait))).size>6)
 assert.ok(next.every(r=>r.water>=0&&r.water<=1&&r.parent<rows.length))
})

import {rimwatch,boundary} from '../src/living/rimwatch.js'
test('buried generations feed water channels and maintain the Rimwatch opening',async()=>{
 const s=await history(8),rows=unpack(s),w=rimwatch(s.seed)
 const o=(await get()).assets.FungalOcean
 assert.ok(s.stats.bedMetres>0&&s.stats.channels>0&&s.stats.open>0)
 assert.ok(rows.every(r=>r.aperture===0||r.aperture+.01>=boundary(w,r.x,o.datum+r.level,r.z)))
 assert.ok(rows.every(r=>r.aperture===0||Math.hypot(r.x-w.x,r.z-w.z)>r.aperture+r.radius-.001||!r.young))
 assert.equal(s.rimHosts.length,w.stems)
 assert.ok(s.rimHosts.every(i=>i>=0&&i<s.count))
 assert.equal(s.epochs.length,29)
 assert.ok(s.epochs[28].bedMetres>s.epochs[9].bedMetres)
})

import {weather,province,regionalTick,districts} from '../src/living/forest-climate.js'
test('downhill exchange balances before evaporation and fires respect their geographic reach',async()=>{
 const prev=await history(8),rows=unpack(prev),env={seed:prev.seed}
 const zones=districts(rows,env),t={}
 regionalTick(rows,env,zones,47,t)
 assert.ok(t.scorched>0&&t.runoff>0&&Math.abs(total(zones.list,d=>d.balance))<1e-7)
 const file=await history(9)
 assert.equal(file.epochs[45].event,'fire')
 assert.equal(file.epochs[81].event,'storm')
 assert.ok(file.regions.every(d=>d.water>=0&&d.water<=1&&Number.isFinite(d.wind)))
 const storm={lon:62,lat:-32,kind:'storm',radius:55,power:.55}
 const at=(lon,lat,e)=>weather(1,lon,lat,83,0,province(1,lon,lat),e)
 assert.deepEqual(at(0,0,storm),at(0,0))
 assert.ok(at(62,-32,storm).wind>at(62,-32).wind)
 assert.ok(file.stats.regrowing>0&&file.stats.fireLosses>0)
})

import {cell,width,height,readBands} from '../src/living/forest-globe.js'
import {forestWindow} from '../src/living/forest-window.js'
test('the equal-area chart wraps, resolves authoring events, and keeps 160 generations',async()=>{
 const s=await history(10)
 assert.equal(s.previous,(await history(9)).digest)
 assert.equal(cell(-180,0),cell(180,0))
 assert.equal(cell(0,-90),width/2)
 assert.ok(cell(179.99,90)<width*height)
 assert.throws(()=>cell(0,93))
 const {records,frames}=s.globe
 assert.deepEqual(records.filter(e=>e.event).map(e=>e.generation),[18,47,83,116])
 assert.equal(records.length,160)
 assert.ok(records.every(e=>e.runoff>0&&e.biomass>0&&e.rim.every(n=>n>=0&&n<=1)))
 assert.ok(frames.every(f=>readBands(f).length===4*width*height))
 assert.notDeepEqual(readBands(frames[0]),readBands(frames.at(-1)))
 assert.equal(s.epochs.length,159)
 assert.ok(s.stats.regrowing>0&&s.stats.regions>0)
})
test('predictive detail remains bounded and returns at identical endpoints after eviction',()=>{
 const rows=Array.from({length:60},(_,i)=>({id:i,phase:i,path:Array.from({length:13},(_,k)=>[100*i,k,0,3,0,0,0])}))
 const view=forestWindow(rows,[0,0,0],5)
 const a=view([0,0,0],[100,0,0])
 assert.ok(a.fine<=5&&a.forecast>0)
 assert.equal(a.trees.length,60)
 const b=view([1600,10,0],[-100,0,0])
 assert.ok(b.fine<=5&&b.trees[0].path.length<a.trees[0].path.length)
 const c=view([0,0,0],[100,0,0])
 assert.deepEqual(c.trees,a.trees)
 assert.ok(c.trees.every((r,i)=>r.path[0]===rows[i].path[0]&&r.path.at(-1)===rows[i].path.at(-1)))
})

test('angular culling restores the same fibres after a reverse turn',()=>{
 const bodies=[-1,1].map(z=>({id:z,phase:2,path:[[0,0,z*180,5],[0,10,z*180,5],[0,20,z*180,3]]}))
 const pick=forestWindow(bodies,[0,0,0])
 const select=z=>pick([0,0,0],[0,0,0],[0,0,z]).trees
 const a=select(1)
 assert.deepEqual(a.map(t=>t.id),[1])
 assert.deepEqual(select(-1).map(t=>t.id),[-1])
 assert.deepEqual(select(1),a)
})
