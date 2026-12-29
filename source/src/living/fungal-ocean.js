// Absolute XZ metres on the same tangent chart as the forest. No tile-local RNG.
import {geosphere,planet,unit} from './planet.js'
import {noise3,hash} from '../regions/spatial-noise.js'
import spec from '../../data/expedition.json' with {type:'json'}

export function oceanControls(options={}){
  if(!options||typeof options!=='object'||Array.isArray(options))throw TypeError('Expected ocean settings')
  const {supply=1,maturity=1,...extra}=options
  if(Object.keys(extra).length||![supply,maturity].every(Number.isFinite)||
     supply<0||supply>2||maturity<0||maturity>1)throw RangeError('Expected ocean supply 0..2, maturity 0..1')
  return {supply,maturity}
}

// Curl of a smooth potential. Current direction and speed are independent of
// camera position, inspection resolution and how much food is available.
function current(seed,x,z){
  const psi=(u,v)=>230*noise3(seed+613,u/620,v/620,0)+47*noise3(seed+614,u/162,v/162,1)
  const dx=.28+(psi(x,z+2)-psi(x,z-2))*.25
  const dz=-.13+(psi(x-2,z)-psi(x+2,z))*.25
  return [dx,dz]
}

export function resources(ocean,x,z){
  if(!Number.isFinite(x)||!Number.isFinite(z))throw RangeError('Expected ocean coordinates')
  const {seed,supply,maturity}=ocean
  const {heat,water,nutrients:base}=geosphere(seed,x,z)
  const [vx,vz]=current(seed,x,z)
  // Backtrace food to its source; faster water scours the centre of a channel.
  const u=x-86*vx,v=z-86*vz
  const bank=noise3(seed+615,u/241,v/241,0)+.39*noise3(seed+616,u/68,v/68,2)
  const speed=Math.hypot(vx,vz)
  const food=unit(base*supply*Math.max(0,.55+.65*bank+.17*water))
  const retained=unit(food*(.71+.45*heat+.36*water)-.24*speed)
  const f=unit((retained-.49)*1.82)
  const mat=maturity*f*f*(3-2*f)
  return {vx,vz,food,mat}
}

export function sampleOcean(ocean,x,z){
  const surface=matSurface(ocean,x,z)
  return {...resources(ocean,x,z),height:surface??ocean.datum,solid:surface!==null}
}

export function checkNetwork(config){
  const {levels,tier,pitch,substrate,fogDensity,...extra}=config
  if(!Array.isArray(substrate)||substrate.length!==3||substrate.some(v=>!Number.isFinite(v)||v<0||v>1)||
     !Number.isFinite(fogDensity)||fogDensity<0||fogDensity>5)throw RangeError('Invalid mycelium surface')
  if(Object.keys(extra).length||![levels,tier,pitch].every(Number.isInteger)||
      levels<1||levels>12||tier<256||tier>384||tier%8||pitch<320||pitch>512||pitch%8)
    throw RangeError('Invalid mycelium levels, tier or pitch')
}

export function fungalOcean({Planet,job},config){
  checkNetwork(config)
  const {pitch,levels,tier,substrate,fogDensity}=config
  const {recipe,address}=Planet
  if(recipe.seed!==job.seed||Planet.version!==planet.version)throw Error('Incompatible ocean chart')
  const {sections,height}=spec.rimwatch
  // Keep even mature mats below the last open flight band.
  const ocean={schema:'FungalOcean/3',seed:recipe.seed,style:{substrate,fogDensity},
    network:{levels,tier,pitch,offset:planet.skywells.offset,phase:hash(recipe.seed,8,4,12)*Math.PI*2},
    datum:planet.crownMetres-sections*height-planet.cellMetres[1],
    ...oceanControls(job.ocean)}
  const [i,,k]=address,x=i*planet.cellMetres[0],z=k*planet.cellMetres[2]
  const station=hydrology(ocean,0)
  const mouth=[station.sx+pitch*round((x-station.sx)/pitch),station.sz+pitch*round((z-station.sz)/pitch)]
  return {...ocean,centre:[x,z],sample:sampleOcean(ocean,x,z),mouth}
}

// One stable colony per 36 m square. Neighbouring patches evaluate
// the same centre and tangent even if only one side is currently inspected.
export function colonySite(ocean,i,k){
  const rand=n=>hash(ocean.seed,i,n+660,k)
  const x=(i+.12+.76*rand(0))*36,z=(k+.12+.76*rand(1))*36
  const s=resources(ocean,x,z)
  if(s.mat<.13+rand(2)*.8||rand(6)>.3)return null
  const at=matSurface(ocean,x,z)
  if(at===null)return null
  return {id:i+'/'+k,x,z,at,food:s.food,mat:s.mat}
}

// Signed pore space in metres. Positive is open. Stations share a warped
// vertical bore and orthogonal galleries. No chunk-local random decisions.
const {abs,min,max,hypot,round,sin,cos}=Math
const smoothMax=(a,b,w)=>max(a,b)+Math.max(0,w-abs(a-b))**2/(4*w)
function fold(d,period){return d-round(d/period)*period}

export function hydrology(ocean,y){
  const {tier,levels,pitch,offset,phase}=ocean.network
  const layer=max(0,min(levels,round(-y/tier)))
  const h=y+layer*tier
  const sx=24*sin(y*.009+phase)+11*cos(y*.021-phase)
  const sz=offset+29*cos(y*.008+phase)+9*sin(y*.017)
  return {layer,h,sx,sz,pitch}
}

// Local height is relative to the sea datum. A column can be evaluated
// once for surface heat and supply, then sampled at any absolute Y.
export function column(ocean,x,z){
  const s=resources(ocean,x,z),seed=ocean.seed
  const life=ocean.maturity*min(1,ocean.supply)
  const wx=42*noise3(seed+32,x/177,4,z/177)
  const wz=39*noise3(seed+33,x/147,7,z/147)
  const a=x+wx,b=z+wz
  const lumps=noise3(seed+34,a/87,8,b/87)+.47*noise3(seed+36,a/34,8,b/34)
  const crown=Math.min(51,life*(10+30*s.mat+17*lumps+12*(s.food-.5))-3-(1-life)*78)
  const heat=unit(.54+.44*noise3(seed+418,a/109,2,b/109)+.08*s.food)
  return {x,z,wx,wz,crown,heat,life,food:s.food}
}

export function clearance(ocean,c,y,section=hydrology(ocean,y)){
  const {layer,h,sx,sz,pitch}=section
  const {x,z,wx,wz,crown,life}=c
  if(!life)return 100
  const seed=ocean.seed
  const u=fold(x-sx,pitch),v=fold(z-sz,pitch)
  const n=noise3(seed+718,(x+wx)/69,y/53,(z+wz)/69)
  const q=noise3(seed+719,x/23,y/21,z/23)
  const burl=n*15+q*6
  const d=hypot(u,v)
  // A raised collar between each hot basin and the drainage throat
  // separates the descending air channel from the local water table.
  const throat=39-d+burl*.56
  const collar=max(0,1-abs(d-55)/21)
  const rim=18+8*n-abs(h+4)+(collar-1)*40
  let space
  if(layer===0){
    space=y-crown+burl*.49
  }else{
    const U=abs(fold(u+wx*.91,pitch)),V=abs(fold(v+wz*.91,pitch))
    const dome=1-hypot(U,V)/190
    const arch=83+40*max(-.4,dome)-hypot(U,V)*.52
    const gallery=54-min(U,V)*.66
    const radius=smoothMax(arch,gallery,30)
    const vault=radius-abs(h-19)*.99+burl
    const floor=h+27+13*n+7*q+9*c.food
    space=min(vault,floor)
    // Preserve a connected airway along each gallery amid the clumps.
    const aisle=23-hypot(min(abs(u),abs(v))*.76,h-33)
    space=min(117-h,smoothMax(space,aisle,15))
  }
  space=min(space,-rim)
  return min(smoothMax(space,throat,12),y+ocean.network.levels*ocean.network.tier+38)
}

export function inspectOcean(ocean,x,y,z){
  if(![x,y,z].every(Number.isFinite))throw RangeError('Expected world metres')
  const local=y-ocean.datum,c=column(ocean,x,z)
  const sec=hydrology(ocean,local),space=clearance(ocean,c,local,sec)
  const {layer,sx,sz,h,pitch}=sec
  const drain=hypot(fold(x-sx,pitch),fold(z-sz,pitch))<55
  const water=space>0&&(c.life?h<0&&!drain:local<0)
  const thermal=unit(c.heat+.034*layer)*c.life
  const steam=space>0&&!drain&&h>=0&&h<60&&clearance(ocean,c,local-h)>0?
    unit((thermal-.49)*2.6)*Math.exp(-h/22):0
  return {layer,space,material:space<=0?'mycelium':water?'water':'air',thermal,steam}
}
// Highest real substrate on an absolute column. Never put fruit in open pores.
export function matSurface(ocean,x,z){
  const c=column(ocean,x,z)
  if(!c.life)return null
  for(let h=80;h>=0;h-=2){
    if(clearance(ocean,c,h)>0)continue
    let lo=h,hi=h+2
    for(let j=0;j<12;j++){
      const m=(lo+hi)*.5
      if(clearance(ocean,c,m)>0)hi=m
      else lo=m
    }
    return ocean.datum+lo
  }
  return null
}
