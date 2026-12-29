import {createHash} from 'node:crypto'
import {deflateRawSync,inflateRawSync} from 'node:zlib'
import atlas from '../../data/forest-atlas.json' with {type:'json'}
import {unit,planet,geosphere} from './planet.js'
import {column,resources} from './fungal-ocean.js'
import {hash} from '../regions/spatial-noise.js'

// One row per representative tree. Regional history stores no mesh data.
// All growth and nutrient pools use dry mass equivalents, in tonnes.
export const fields='x z water heat nutrient support trait height radius mass stress disease hollow rot bark loss retained drift compact void links food young parent level buried aperture generation fire wind shade vitality'.split(' ')
const stride=fields.length
export const sha=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex')
export const names=['Living structure','Death and decay','Physical collapse','Biomass','Regeneration','Inheritance','Competition','Vertical forest','Connected regions','Planetary history']
export const targets=[1,10,100,1000,10000,10000,10000,10000,10000,10000]
export const ages=[1,1,1,1,1,3,10,30,100,160]
export const checkPlanetHistory=c=>{
  if(!Number.isInteger(c?.stop)||c.stop<1||c.stop>10)throw Error('Unknown history pass')
}
export function unpack(file){
  const {digest,...plain}=file
  if(sha(plain)!==digest||plain.schema!=='canopy.history/1'||targets[file.step-1]!==file.count)throw Error('History checksum mismatch')
  const bytes=inflateRawSync(Buffer.from(file.cells,'base64'),{maxOutputLength:file.count*stride*4})
  if(bytes.length!==file.count*stride*4)throw Error('Short forest history')
  const array=new Float32Array(bytes.buffer,bytes.byteOffset,file.count*stride)
  return Array.from({length:file.count},(_,i)=>Object.fromEntries(fields.map((f,k)=>[f,array[i*stride+k]])))
}
function pack(rows){
  const data=new Float32Array(rows.length*stride)
  rows.forEach((r,i)=>fields.forEach((f,k)=>{
    const v=Math.fround(r[f]??0)
    if(!Number.isFinite(v))throw Error('Nonfinite '+f+' at '+i)
    data[i*stride+k]=v
  }))
  return deflateRawSync(Buffer.from(data.buffer),{level:3}).toString('base64')
}
export function anatomy(r,age){
  const maturity=unit(age)
  const growth=(1-Math.exp(-3.4*maturity))/(1-Math.exp(-3.4))
  const radius=r.radius*Math.sqrt(growth)
  const heart=radius*unit(.15+.62*maturity-.12*r.water)
  const dry=Math.PI*radius**2*.43*r.height*growth*.525
  const wet=dry*(1+.62*r.water)
  const axial=wet*.00981/(Math.PI*radius**2||1)
  const bending=.00061*(r.wind*28)**2*radius*(growth*r.height)**2/1e3
  const stress=(axial/38+bending/(Math.PI*radius**3*.25*86||1))/Math.max(.15,r.support)
  return {height:r.height*growth,radius,heart,sapwood:radius-heart,dry,wet,stress}
}
export function habitat(i,env){
  const {ocean,trees,seed}=env,t=trees[i]
  if(t){
    const [x,,z]=t.socket,c=column(ocean,x,z)
    return {x,z,water:t.support.uptake,heat:c.heat,nutrient:t.support.energy,support:t.support.strength,
      height:t.height,radius:t.radius,wind:.42+.38*hash(seed,i,23,1),trait:t.capacity}
  }
  // Only the archived 41731 study uses the historical spiral.
  const a=i*2.39996323,d=atlas.standSpacing*Math.sqrt(i/Math.PI)+625
  const {x,z}=env.placement==='habitat'?pickHabitat(i,env):{x:ocean.centre[0]+Math.cos(a)*d,z:ocean.centre[1]+Math.sin(a)*d}
  const c=column(ocean,x,z),v=resources(ocean,x,z),g=geosphere(seed,x,z)
  const water=unit(.08+.57*g.water+.41*v.food)
  const support=unit(.16+.64*v.mat+.24*hash(seed,i,23,2))
  const trait=unit(.15+.64*Math.cbrt(water*support*(.05+v.food))+.21*hash(seed,i,23,3))
  return {x,z,water,heat:c.heat,nutrient:v.food,support,trait,height:620*trait,radius:4+17*trait,wind:.2+.7*hash(seed,i,23,1)}
}
export function life(r,i,env){
  const living=anatomy(r,1)
  r.mass=living.dry
  r.stress=living.stress
  r.vitality=unit(.5*r.water+.5*r.nutrient)
  r.loss=r.mass*unit(.42+.23*r.water)
  r.retained=r.loss*.64
  r.food=r.retained*.55
  r.young=Math.min(r.food*.08,r.mass*.015)*r.support
  r.generation=1
}
export const total=(rows,f)=>rows.reduce((a,r)=>a+f(r),0)
export function checkRows(rows){
  if(rows.some(r=>r.mass<=0||r.loss>r.mass||r.retained>r.loss||r.young>r.food||r.food>r.retained||r.young<0))throw Error('Invalid forest budget')
}
export function PlanetHistory(input,cfg){
  checkPlanetHistory(cfg)
  const {Trunk,Root,Planet,FungalOcean:ocean,WoodValidation,WoodRenewal,job}=input
  const opts=job.history
  if(!opts)return {schema:'canopy.history/1',status:'on demand',history:Planet.history}
  const step=opts.step
  if(!Number.isInteger(step)||step<1||step>cfg.stop||!WoodValidation.summary.passed||!Trunk.trees.length)throw Error('Invalid historical stop')
  if(opts.fromSeed){
    if(opts.previous)throw Error('Ambiguous history source')
    let previous
    for(let i=1;i<=step;i++){
      const history={step:i,placement:opts.placement,previous}
      previous=PlanetHistory({...input,job:{...job,history}},cfg)
    }
    return previous
  }
  const seed=Trunk.seed,previous=opts.previous
  if((step>1)!==!!previous||previous&&(previous.seed!==seed||previous.step+1!==step))throw Error('Missing immediate predecessor')
  const [x,z]=ocean.centre
  const trees=Trunk.trees.slice().sort((a,b)=>Math.hypot(a.socket[0]-x,a.socket[2]-z)-Math.hypot(b.socket[0]-x,b.socket[2]-z))
  const anchor=sha([Planet.position,Root.trees,Trunk,WoodValidation,WoodRenewal.summary,atlas])
  if(previous&&anchor!==previous.anchor)throw Error('Control or atlas drift')
  const count=targets[step-1],generations=ages[step-1]
  const placement=opts.placement??(previous?previous.placement??'archive':cfg.placement??'habitat')
  if(!['archive','habitat'].includes(placement)||previous&&(previous.placement??'archive')!==placement)throw Error('Incompatible placement')
  const env={...input,step,ocean,trees,seed,generations,placement}
  const rows=previous?unpack(previous):[]
  const start=rows.length
  for(let i=start;i<count;i++)rows.push(habitat(i,env))
  if(step<=5){
    for(let i=0;i<count;i++)life(rows[i],i,env)
    if(step>=2)infect(rows,env)
  }
  const extra=placement==='habitat'?{placement}:{}
  if(step>=2)extra.health={hollows:rows.filter(r=>r.hollow>.4).length,meanRot:total(rows,r=>r.rot)/count}
  if(step>=3&&step<=5)extra.metrics=collapse(rows,env)
  if(step>=4&&step<=5)Object.assign(extra.metrics,deposit(rows,network(rows),env))
  if(step===5)Object.assign(extra.metrics,recruit(rows,env,network(rows)))
  if(step===10){
    const census=new Map(previous.epochs.map(e=>[e.generation,e.living/count]))
    extra.globe=rollPlanet(seed,generations,census)
    env.weather=extra.globe.records
  }
  if(step>=6){
    // Preserve the original health snapshot as input evidence.
    Object.assign(extra,advance(rows,env,previous))
  }
  if(step>=8)extra.rimHosts=rimHosts(rows,seed)
  if(step===10)Object.assign(extra.metrics,{planetCells:extra.globe.width*extra.globe.height,maps:extra.globe.frames.length})
  checkRows(rows)
  const stats={trees:count,generations,meanHeight:Math.round(total(rows,r=>r.height)/count),
    massTonnes:Math.round(total(rows,r=>r.mass)),regrowing:rows.filter(r=>r.young>0).length,...(extra.metrics??{})}
  const plain={schema:'canopy.history/1',seed,step,count,generations,anchor,previous:previous?.digest??null,
    inherited:start,reference:trees[0].id,stats,cells:pack(rows),...extra}
  return {...plain,digest:sha(plain)}
}

import {condition} from './wood-2.js'
// A live wound can kill sapwood before the tree is felled. The remaining
// bending stiffness of a tubular section scales with R^4 - r^4.
export function injury(r,susceptibility){
  const disease=unit(susceptibility*(.22+.54*r.water+.44*r.heat+.18*r.stress))
  const v=condition({dry:r.mass,sound:r.radius,ratio:r.stress},
    {heat:r.heat,wet:r.water,air:.9,cover:disease,years:35+96*disease,contact:.28,wound:disease},
    {rate:.021,binding:.65})
  const penetration=unit(.13+.95*v.rot)
  const hollow=Math.min(.86,penetration*(.52+.51*disease))
  const bark=unit(disease*.55+v.rot*.53)
  const stress=r.stress/Math.max(.04,(1-hollow**4)*(1-.72*v.rot))
  const loss=v.loss
  return {disease,hollow,bark,stress,loss,rot:v.rot,retained:loss*.64,food:loss*.35,young:loss*.011*r.support}
}
function infect(rows,env){
  for(const [i,r] of rows.entries())Object.assign(r,injury(r,.28+.76*hash(env.seed,i,15,9)))
}

// Regional contact is a reduced body model. The close grove retains the
// balanced beam fragments and impact sequence from WoodCollapse.
export function groundFall(r,slope,kick=0){
  const wetDensity=.525*(1-r.rot*.31)+r.water*(.39+.32*r.rot)
  const sink=2*r.radius*unit((wetDensity-.78)*2.35)*(1-r.support*.4)
  const friction=.19+.25*r.support
  const drop=.42*r.height*(1-r.hollow*.32)
  const kinetic=9.81*drop*(1-r.rot*.7)+kick
  const spin=kinetic*(.009+.045*unit(slope*3))
  const run=Math.min(r.height*.22,spin/(9.81*Math.max(.06,friction-slope)))
  return {run,sink,turn:run/r.radius,impact:(kinetic-spin)*r.mass*(1-r.rot*.41)}
}
function collapse(rows,env){
  const occupied=new Map()
  let contacts=0,sinking=0,kilojoules=0
  for(const [i,r] of rows.entries()){
    const c=column(env.ocean,r.x,r.z).crown
    const dx=c-column(env.ocean,r.x+18,r.z).crown
    const dz=c-column(env.ocean,r.x,r.z+18).crown
    const slope=Math.hypot(dx,dz)/18
    const angle=slope?Math.atan2(dz,dx):hash(env.seed,i,16,4)*6.283
    const key=(x,z)=>Math.floor(x/126)+','+Math.floor(z/126)
    const hit=occupied.get(key(r.x,r.z))??0
    const m=groundFall(r,slope,hit/r.mass*.04)
    const reach=m.run+.36*r.height
    occupied.set(key(r.x+reach*Math.cos(angle),r.z+reach*Math.sin(angle)),m.impact)
    if(hit){contacts++;r.stress+=hit/(r.mass*9500)}
    r.drift=m.run
    r.buried=m.sink
    if(m.sink>0)sinking++
    kilojoules+=m.impact
  }
  const local=env.WoodCollapse.summary
  return {contacts,sinking,impactKJ:Math.round(kilojoules),localBreaks:local.breaks,
    localPieces:local.logs,meanRoll:Math.round(total(rows,r=>r.drift)/rows.length*10)/10}
}

import {partitionFallen,rootingSoil} from './planet.js'
// Symmetric neighbourhoods with stable membership even at the chart edge.
export function network(rows,reach=166){
  const bins=new Map(),links=rows.map(()=>[])
  for(const [i,r] of rows.entries()){
    const a=Math.floor(r.x/reach),b=Math.floor(r.z/reach)
    for(let u=a-1;u<=a+1;u++)for(let v=b-1;v<=b+1;v++){
      for(const j of bins.get(u+','+v)??[]){
        if((r.x-rows[j].x)**2+(r.z-rows[j].z)**2<=reach**2){
          links[i].push(j);links[j].push(i)
        }
      }
    }
    const key=a+','+b
    if(!bins.has(key))bins.set(key,[])
    bins.get(key).push(i)
  }
  return links
}
function deposit(rows,links,env){
  let bonds=0,cavities=0
  rows.forEach((r,i)=>{
    const pressure=(r.mass-r.loss)/Math.max(1,r.radius*r.height)+r.buried
    r.compact=unit(pressure/(pressure+7.8))
    r.void=unit(r.hollow*(1-.73*r.compact)+r.drift/(r.height*2))
    r.links=links[i].filter(j=>rows[j].water+r.water>.85).length
    const stable=unit(.25+.55*r.support+.23*r.compact)
    const fungi=unit(.18+.51*r.disease+.23*r.heat+.035*r.links)
    const pool=partitionFallen(r.loss,stable,fungi,r.water,r.heat,.91,atlas.epochYears)
    const retained=pool.hardened+pool.captured
    // Even a well-bound host sheds a wet, decomposable outer layer.
    // Debit its released nutrients from the load-bearing core exactly once.
    if(env.placement==='habitat'&&pool.hardened){
      const shed=pool.hardened*(.08+.21*r.water)*(.48+.52*r.heat)
      pool.hardened-=shed
      pool.captured+=shed
      pool.soil+=shed
    }
    r.retained=retained
    r.food=pool.soil
    r.young=Math.min(r.young,r.food*.1)
    r.level=(r.mass-r.loss+pool.hardened+pool.litter)/(atlas.standSpacing**2*(.19+.31*r.compact)*(1-r.void*.62))
    if(r.void>.3)cavities++
    bonds+=r.links
  })
  return {links:bonds/2,cavities,retainedTonnes:Math.round(total(rows,r=>r.retained))}
}

import {drainDistance} from './root-network.js'
export function recruit(rows,env,links){
  const contenders=rows.map((r,i)=>{
    const light=1-Math.min(.78,total(links[i],j=>Math.max(0,rows[j].height-r.height)*.00049))
    const substrate=rootingSoil(r.water,{soil:r.food/Math.max(1,r.loss),supply:r.nutrient},.71+.29*r.compact)
    const energy=r.food*Math.sqrt(r.support)*light
    r.shade=1-light
    r.young=0
    r.parent=-1
    const d=drainDistance(env.ocean,r.x,env.ocean.datum+r.level,r.z)
    const viable=r.support>=.27&&substrate>=planet.nursery.minimumSoil&&
      energy>35&&d>80&&r.links>0
    return {i,score:viable?substrate*energy:0}
  }).sort((a,b)=>b.score-a.score||a.i-b.i)
  let blocked=0
  for(const {i,score} of contenders){
    if(!score)break
    const r=rows[i]
    const crowded=links[i].some(j=>rows[j].young>0&&Math.hypot(rows[j].x-r.x,rows[j].z-r.z)<105)
    if(crowded){blocked++;continue}
    r.parent=i
    r.young=Math.min(score*.22,r.mass*.036,r.food*.34)
    r.vitality=unit(r.vitality+.1*r.compact-.29*r.shade)
  }
  return {blocked,seedlingTonnes:Math.round(total(rows,r=>r.young)),localStems:env.WoodRenewal.stems.length}
}

// One tick is a complete cohort. A host may spend its food once and
// contribute to the next bed. New dry growth has an external carbon source.
function advance(rows,env,previous){
  const epochs=previous.epochs?.slice()??[]
  const links=network(rows)
  const zones=env.step>=9?restoreWeather(rows,env,previous):null
  const active=new Uint8Array(rows.length)
  for(let g=previous.generations+1;g<=env.generations;g++){
    const tally={generation:g,living:0,offspring:0,returned:0}
    const prior=g>=11?rows.map(r=>r.level):null
    if(env.weather){
      const [rain,wood,fire]=env.weather[g-1].rim
      for(const d of zones.list){
        d.water=.9*d.water+.1*rain
        d.cover=.92*d.cover+.08*wood
        d.burn=Math.max(d.burn,fire*.5)
      }
    }
    if(zones)regionalTick(rows,env,zones,g,tally)
    const inflow=g>=4?compete(rows,links,g,env.seed):null
    if(inflow){tally.migrations=inflow.migrations;tally.scarce=inflow.scarce}
    // Update neighbours simultaneously before drawing on a site.
    for(let i=0;i<rows.length;i++){
      const r=rows[i]
      active[i]=r.young>0
      const carry=Math.max(0,r.food-r.young)
      const climate=unit(.36*r.water+.25*r.heat+.22*r.nutrient+.17*r.support)
      const inherited=unit(.81*r.trait+.19*climate+.026*(hash(env.seed,i,g,114)-.5))
      r.trait=inherited
      r.nutrient=unit(.72*r.nutrient+.16*climate+.12*unit(carry/(r.mass*.12)))
      r.support=unit(.73*r.support+.14*r.compact+.13*(1-r.void))
      if(active[i]){
        tally.living++
        const size=(.34+.66*inherited)*(.6+.4*r.support)*(.75+.25*r.water)
        r.height=650*size
        r.radius=3+17*size
        life(r,i,env)
        Object.assign(r,injury(r,.31+.67*hash(env.seed,i,g,219)))
        const motion=groundFall(r,.04+.26*r.wind)
        r.drift=motion.run
        r.buried=motion.sink
      }else{
        // Residual snag. Only wood left at the last tick may decay again.
        r.mass=Math.max(.001,r.mass-r.loss+r.retained-r.food)
        r.height*=.87
        r.radius*=.89
        r.loss=r.mass*unit(.18+.56*r.water)
        r.rot=unit(r.rot+.12)
        r.vitality*=.68
      }
      r.generation=g
    }
    deposit(rows,links,env)
    recruit(rows,env,links)
    if(prior)stack(rows,env,prior,tally)
    for(let i=0;i<rows.length;i++){
      const r=rows[i]
      if(!active[i]){r.parent=-1;r.young=0}
      if(inflow&&inflow.destinations[i]>=0)r.parent=inflow.destinations[i]
      if(r.young>0)tally.offspring++
      tally.returned+=r.food-r.young
    }
    if(prior)tally.biomass= Math.round(total(rows,r=>r.retained))
    tally.returned=Math.round(tally.returned)
    epochs.push(tally)
  }
  return {epochs,...(zones?{regions:saveWeather(zones)}:{}),metrics:{
    ...(zones?{regions:zones.list.length,fireLosses:total(epochs,e=>e.scorched??0)}:{}),
    occupied:epochs.at(-1).living,years:env.generations*atlas.epochYears,
    ...(env.step>=8?{open:epochs.at(-1).open,channels:epochs.at(-1).channels,bedMetres:epochs.at(-1).bedMetres}:{}),
    juvenileTonnes:Math.round(total(rows,r=>r.young)),...(env.step>=7?{migrations:total(epochs,e=>e.migrations??0),scarce:epochs.at(-1).scarce}:{})}}
}

// Withhold seed at source until the target accepts. Migration uses the
// preceding epoch on both ends, so an arrival cannot relay in one tick.
export function compete(rows,links,g,seed){
  const destinations=new Int32Array(rows.length).fill(-1)
  const rain=new Float64Array(rows.length)
  const donors=new Uint8Array(rows.length)
  let migrations=0,scarce=0
  for(let i=0;i<rows.length;i++){
    const r=rows[i]
    const neighbours=links[i]
    const demand=total(neighbours,j=>rows[j].young>0?rows[j].height/370:0)
    const pressure=unit((.7+demand)*.116)
    rain[i]=unit(.78*r.water+.22*(neighbours.length?total(neighbours,j=>rows[j].water)/neighbours.length:r.water)-.065*pressure+.038*r.heat+.022*(r.support-.5))
    if(r.water+r.nutrient<.93)scarce++
    if(r.young>0||r.support<.24||r.water<.32)continue
    let high=.27
    for(const j of neighbours){
      const src=rows[j]
      if(donors[j]||src.young<10)continue
      const wind=unit(.5+.5*(r.x-src.x)/166)
      const fit=(1-Math.abs(src.trait-r.water))*(.75+.25*wind)
      const score=fit*hash(seed+i,j,g,53)*(1-.54*pressure)
      if(score>high){high=score;destinations[i]=j}
    }
    if(destinations[i]>=0)donors[destinations[i]]=1
  }
  rows.forEach((r,i)=>{
    const j=destinations[i]
    r.water=rain[i]
    r.nutrient=unit(r.nutrient*(1-.052*total(links[i],k=>donors[k]))+.007*r.links)
    if(j<0)return
    const src=rows[j],debit=src.young*.12
    src.young-=debit
    r.young+=debit
    r.trait=.76*src.trait+.24*r.trait
    migrations++
  })
  return {destinations,migrations,scarce}
}

import {rimwatch,boundary,axis} from './rimwatch.js'
import {hydrology} from './fungal-ocean.js'
// A buried stratum keeps a compacted fraction of its thickness. A breach
// widens after a fall and contracts with recovery, outside the flight core.
export function stack(rows,env,base,tally){
  const w=rimwatch(env.seed)
  let open=0,buried=0,channels=0
  rows.forEach((r,i)=>{
    const previous=base[i]
    const d=Math.hypot(r.x-w.x,r.z-w.z)
    const offset=previous*.991+r.level*(1-r.compact*.17)
    r.buried+=Math.max(0,previous-offset+r.level)
    r.level=Math.min(800,offset)
    const y=env.ocean.datum+r.level
    const tunnel=hydrology(env.ocean,-r.buried)
    const gap=drainDistance(env.ocean,r.x,y-r.buried,r.z)
    if(gap<tunnel.pitch*.19){channels++;r.water=unit(r.water+.026);r.void=unit(r.void+.16)}
    const minimum=boundary(w,r.x,y,r.z)
    const width=minimum+18+53*(1-r.support)+r.fire*33-16*r.vitality
    r.aperture=d<w.maxReach?Math.max(minimum,width):0
    if(d<=r.aperture+r.radius&&r.aperture>0){
      r.young=0;r.parent=-1;open++
      r.level=Math.min(r.level,30)
    }
    buried+=r.level
  })
  Object.assign(tally,{open,channels,bedMetres:Math.round(buried/rows.length)})
}

// Bind the authored Rimwatch axes to the nearest regional record. This
// closes the scale transition between the timber study and the outer grid.
export function rimHosts(rows,seed){
  // Bind the census to original sockets, before history affects living geometry.
  const w={...rimwatch(seed),bases:null,faults:null}
  return Array.from({length:w.stems},(_,n)=>{
    const [x,,z]=axis(w,n,w.bottom)
    let best=Infinity,host=-1
    for(let i=0;i<rows.length;i++){
      const r=rows[i],d=(x-r.x)**2+(z-r.z)**2
      if(d<best){host=i;best=d}
    }
    return host
  })
}

import {restoreWeather,regionalTick,saveWeather} from './forest-climate.js'

import {rollPlanet} from './forest-globe.js'

import {suitability} from './placement.js'
const chart=new WeakMap()
function censusPositions(env){
 const {ocean,trees,seed}=env
 if(chart.has(ocean))return chart.get(ocean)
 const cells=[],pitch=atlas.standSpacing
 for(let x=-61;x<61;x++)for(let z=-61;z<61;z++){
   const u=ocean.centre[0]+pitch*(x+.5),v=ocean.centre[1]+pitch*(z+.5)
   if(trees.some(t=>Math.hypot(u-t.socket[0],v-t.socket[2])<pitch*.88))continue
   const rank=(x+.5)**2+(z+.5)**2+hash(seed,x,z,147)*9
   cells.push({x,z,u,v,rank})
 }
 cells.sort((a,b)=>a.rank-b.rank||a.x-b.x||a.z-b.z)
 chart.set(ocean,cells)
 return cells
}
export function pickHabitat(i,env){
 const {seed,ocean}=env,c=censusPositions(env)[i-env.trees.length]
 let best
 for(let n=0;n<6;n++){
   const x=c.u+atlas.standSpacing*(hash(seed,c.x,c.z,78+n)-.5)*.69
   const z=c.v+atlas.standSpacing*(hash(seed,c.x,c.z,99+n)-.5)*.69
   const v=resources(ocean,x,z),col=column(ocean,x,z)
   const value=suitability(geosphere(seed,x,z).water,.1+.9*v.food,.22+.78*v.mat,col.heat)
   if(!best||value>best.value)best={x,z,value,baseline:best?.baseline??value}
 }
 return best
}
