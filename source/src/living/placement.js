import {hash,noise3} from '../regions/spatial-noise.js'
import {unit} from './planet.js'
const abs=Math.abs
// The same limiting factors rank lot candidates in the census and the
// final root sockets within a streamed grove. Ties keep the older index.
export const suitability=(water,food,strength,heat)=>
  Math.cbrt(unit(water)*unit(food)*unit(strength))*(1-.63*abs(heat-.53))
const sites=new WeakMap()
export function position(site,index,x,z){
  if(!site.history||site.i===0&&site.k===0&&site.j===0)return {x,z}
  let cache=sites.get(site)
  if(!cache)sites.set(site,cache=new Map())
  if(cache.has(index))return cache.get(index)
  const h=site.history,seed=site.config.seed
  let best
  for(let n=0;n<7;n++){
    const a=n?Math.sign(x)*(21+14*hash(site.seed,index,n,29)):x
    const b=n?Math.sign(z)*(21+14*hash(site.seed,index,n,46)):z
    const mx=(a+site.x)/31,mz=(b+site.z)/31,y=site.y/76
    const v=noise3(seed,mx,y,mz),w=noise3(seed+16,mx,y,mz)
    const fit=suitability(h.water+.28*w,.51*h.nutrient+.49*site.moisture+.33*v,h.support+.19*w-.19*v,h.heat)
    if(!best||fit>best.fit)best={x:a,z:b,fit,original:best?.original??fit}
  }
  cache.set(index,best)
  return best
}
