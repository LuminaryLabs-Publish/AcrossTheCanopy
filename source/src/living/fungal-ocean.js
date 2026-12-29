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

export function sampleOcean(ocean,x,z){
  if(!Number.isFinite(x)||!Number.isFinite(z))throw RangeError('Expected ocean coordinates')
  const {seed,supply,maturity,datum}=ocean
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
  const height=datum+mat*(3.5+12*mat)
  return {vx,vz,food,mat,height}
}

export function fungalOcean({Planet,job}){
  const {recipe,address}=Planet
  if(recipe.seed!==job.seed||Planet.version!==planet.version)throw Error('Incompatible ocean chart')
  const {sections,height}=spec.rimwatch
  // Keep even mature mats below the last open flight band.
  const ocean={schema:'FungalOcean/1',seed:recipe.seed,
    datum:planet.crownMetres-sections*height-planet.cellMetres[1],
    ...oceanControls(job.ocean)}
  const [i,,k]=address,x=i*planet.cellMetres[0],z=k*planet.cellMetres[2]
  return {...ocean,centre:[x,z],sample:sampleOcean(ocean,x,z)}
}

// One stable fruiting site per 36 m square. Neighbouring patches evaluate
// the same centre and tangent even if only one side is currently inspected.
export function fruitingSite(ocean,i,k){
  const rand=n=>hash(ocean.seed,i,n+660,k)
  const x=(i+.12+.76*rand(0))*36,z=(k+.12+.76*rand(1))*36
  const s=sampleOcean(ocean,x,z)
  if(s.mat<.08+rand(2)*.84)return null
  const vigour=Math.sqrt(s.mat)*(.41+rand(3)*.79)
  return {id:i+'/'+k,x,z,at:s.height,span:3+13*vigour,rise:6+29*vigour,
    heading:Math.atan2(s.vz,s.vx),hue:rand(4),phase:rand(5)}
}
