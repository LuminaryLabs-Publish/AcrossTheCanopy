import atlas from '../../data/substrate.json' with {type:'json'}
import {geosphere,unit} from './planet.js'

const {width,pitch,z0,keys}=atlas
const stride=keys.length+1
const bands=Uint8Array.from(atob(atlas.data),c=>c.charCodeAt(0))
if(atlas.version!==1||bands.length!==width*width*stride)throw Error('Unrecognized forest survey')
export function historyKey(seed){
 return seed===atlas.seed?{seed,hash:atlas.hash,generation:atlas.generation,years:atlas.years}:
   {seed,hash:null,generation:0,years:0}
}
// Continuous world metres. Empty survey cells fade to the seeded climate.
// Custom seeds do not inherit another world's burn history.
export function substrate(seed,x,z){
 const g=geosphere(seed,x,z)
 const base={water:g.water,heat:g.heat,nutrient:g.nutrients,support:.5,trait:.5,level:0,buried:0,fire:0,compact:.5,void:.3,wind:.4,vitality:g.water}
 const a=x/pitch+width/2-.5,b=(z-z0)/pitch+width/2-.5
 const i=Math.floor(a),j=Math.floor(b)
 let weight=0
 const v=new Array(keys.length).fill(0)
 if(seed===atlas.seed)for(let k=0;k<4;k++){
   const u=i+(k&1),w=j+(k>>1)
   if(u<0||u>=width||w<0||w>=width)continue
   const at=(w*width+u)*stride
   if(!bands[at])continue
   const f=(1-Math.abs(a-u))*(1-Math.abs(b-w))
   weight+=f
   for(let n=0;n<keys.length;n++)v[n]+=bands[at+1+n]*f/255
 }
 keys.forEach((key,n)=>{base[key]=unit(base[key]*(1-weight)+v[n])})
 return {...base,weight:unit(weight)}
}
export function inherit(site,cfg){
 const h=substrate(cfg.seed,site.x,site.z)
 site.history=Object.freeze(h)
 const t=.26*h.weight
 site.moisture=unit(site.moisture*(1-t)+h.water*t)
 site.density=unit(site.density*(1-t)+h.vitality*t)
 site.age=unit(site.age*(1-t)+t*(h.trait*.66+h.compact*.34))
}
