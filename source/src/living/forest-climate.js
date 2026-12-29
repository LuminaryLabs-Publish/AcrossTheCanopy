import {unit,planet,geosphere} from './planet.js'
import atlas from '../../data/forest-atlas.json' with {type:'json'}
import {hash} from '../regions/spatial-noise.js'
const rad=Math.PI/180
export function influence(lon,lat,area){
  const s=Math.sin(lat*rad)*Math.sin(area.lat*rad)+Math.cos(lat*rad)*Math.cos(area.lat*rad)*Math.cos((lon-area.lon)*rad)
  return unit(1-Math.acos(Math.max(-1,Math.min(1,s)))/(area.radius*rad))
}
export function province(seed,lon,lat){
  const g=geosphere(seed,lon*rad*planet.radiusMetres,lat*rad*planet.radiusMetres)
  let rock=.32+g.nutrients*.31,drain=.28
  for(const zone of atlas.geology){
    const w=influence(lon,lat,zone)
    rock+=w*zone.relief*.49
    drain+=w*zone.drainage
  }
  const temp=atlas.climate.equator+(atlas.climate.polar-atlas.climate.equator)*Math.sin(lat*rad)**2
  const heat=unit(temp*.66+.34*g.heat-.15*rock)
  const wet=unit(.43*atlas.climate.wetness+.62*g.water-.23*drain)
  return {rock:unit(rock),drain:unit(drain),heat,wet}
}
export function weather(seed,lon,lat,g,id,site,storm){
  const cycle=.5+.5*Math.sin(g*.191+lat*rad+1.5*Math.sin(lon*rad))
  const shift=hash(seed,id,349,g)
  let rain=unit(site.wet+.23*(cycle-.5)+.25*(shift-.5)),wind=.24+.33*(1-site.rock)+.29*shift
  let fire=0
  if(storm){
    const force=influence(lon,lat,storm)*storm.power
    if(storm.kind==='drought')rain=unit(rain-force)
    if(storm.kind==='fire')fire=force
    if(storm.kind==='storm'){wind=unit(wind+force);rain=unit(rain+force)}
  }
  return {rain,wind,fire}
}

// Each region exports runoff only once; lower neighbours receive it on
// this tick. A hot downwind fire samples the previous front, never itself.
export function districts(rows,env){
 const byKey=new Map(),map=[]
 rows.forEach((r,i)=>{
   const x=Math.floor(r.x/896),z=Math.floor(r.z/896)
   const key=x+','+z
   if(!byKey.has(key)){
     const lon=(x+.5)*896/planet.radiusMetres/rad
     const lat=(z+.5)*896/planet.radiusMetres/rad
     const site=province(env.seed,lon,lat)
     byKey.set(key,{key,x,z,lon,lat,site,cover:0,burn:0,rain:0,water:0,trees:0})
   }
   const d=byKey.get(key)
   d.trees++;d.water+=r.water;d.burn+=r.fire;d.cover+=r.level/800
   map[i]=d
 })
 const list=Array.from(byKey.values())
 for(const d of list){
   d.water/=d.trees;d.burn/=d.trees;d.cover/=d.trees
   d.next=byKey.get((d.x+1)+','+d.z)
   d.down=[[1,0],[-1,0],[0,1],[0,-1]].map(([x,z])=>byKey.get((x+d.x)+','+(z+d.z)))
     .filter(j=>j&&j.site.rock<d.site.rock).sort((a,b)=>a.site.rock-b.site.rock)[0]
 }
 return {map,list}
}
export function regionalTick(rows,env,zones,g,tally){
 const {map,list}=zones
 const storm=atlas.events.find(e=>e.generation===g)
 let routed=0,scorched=0
 for(const [i,d] of list.entries()){
   const w=weather(env.seed,d.lon,d.lat,g,i,d.site,storm)
   d.wind=unit(w.wind*(1-.56*d.cover))
   d.rain=w.rain
   d.lightning=hash(env.seed,i,g,171)>.976&&w.rain<.52 ? .53 : 0
   d.front=Math.max(w.fire,d.lightning,d.next?.burn*d.wind*.9||0)
   d.balance=0
 }
 for(const d of list)if(d.down){
   const out=d.water*(.055+.1*d.site.drain)
   d.balance-=out;d.down.balance+=out;routed+=out
 }
 for(const d of list){
   d.water=unit(.65*(d.water+d.balance)+.35*d.rain)
   d.burn=unit(Math.max(d.front*(1-.57*d.water),d.burn*.68))
   d.cover=0
 }
 rows.forEach((r,i)=>{
   const d=map[i]
   d.cover+=r.level/(800*d.trees)
   const heat=d.site.heat
   const shelter=unit(.7*r.compact+.3*r.support)
   r.wind=unit(d.wind*(1-.48*shelter)+.13*r.void)
   r.water=unit(.72*r.water+.28*d.water)
   r.heat=unit(.85*r.heat+.15*heat)
   r.fire=unit(Math.max(.955*r.fire,d.burn*(.65+.35*r.void)))
   r.support=unit(r.support*(1-.2*d.burn-.08*Math.max(0,r.wind-.56)))
   r.young*=1-d.burn
   if(d.burn>.23&&hash(env.seed,i,g,97)<d.burn){scorched++;r.young=0}
 })
 tally.scorched=scorched
 tally.runoff=Math.round(routed*1e3)/1e3
 if(storm)tally.event=storm.kind
}

export function restoreWeather(rows,env,previous){
 const zones=districts(rows,env)
 if(previous.regions){
   zones.list.forEach((d,i)=>{
     const saved=previous.regions[i]
     if(saved.key!==d.key)throw Error('Regional chart mismatch')
     Object.assign(d,saved)
   })
 }else{
   // Warm the coarse water stores from the authored past. Do not modify
   // trees or replay local timber events from earlier checkpoints.
   for(let g=1;g<=previous.generations;g++)regionalTick([],env,zones,g,{})
 }
 return zones
}
export const saveWeather=zones=>zones.list.map(({key,water,burn,cover,wind,rain})=>({key,water,burn,cover,wind,rain}))
