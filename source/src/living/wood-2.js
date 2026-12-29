import {bounds,unit,sum,solve} from './wood-1.js'
import {fungalBinding} from './bearing.js'
import {column,inspectOcean} from './fungal-ocean.js'
export const checkWoodDecay=c=>bounds(c,{years:[0,400],rate:[0,.08],binding:[0,3],rain:[0,1]})

// Decay removes dry matter. Water and a binding sheath affect loads separately.
// The effective solid radius represents the remaining section modulus.
export function condition(v,climate,cfg){
  const {heat,wet,air,cover,years,contact,wound}=climate
  const infection=years*cfg.rate*wet*air*unit(1-Math.abs(heat-.57)*1.48)*(.8+.45*wound)
  const rot=1-Math.exp(-infection)
  const dry=v.dry*(1-.72*rot)
  const water=dry*wet*(.18+.74*rot)
  const tied=fungalBinding(wet,1-contact,cover)
  const tie=tied?cfg.binding*cover*contact*(1-.6*rot):0
  return {dry,water,sound:v.sound*(1-.86*rot),loss:v.dry-dry,cover,rot,tie,wet,initial:v.ratio}
}
export function WoodDecay({WoodStructure:base,FungalOcean:o,Trunk},cfg){
  checkWoodDecay(cfg)
  const year=base.year+cfg.years
  const logs=base.logs.map((log,j)=>{
    const t=Trunk.trees[j]
    if(log.id!==t.id||base.seed!==o.seed)throw Error('Unrelated decay input')
    const sections=log.sections.map((v,i)=>{
      const [x,y,z,r]=log.points[i],c=column(o,x,z)
      const flooded=inspectOcean(o,x,y-r,z).material==='water'
      const contact=Math.exp(-Math.min(...log.contacts.map(a=>Math.abs(i+.5-a.at)))/3.2)
      const wound=unit(1-Math.min(i,log.sections.length-i-1)/5)
      const wet=flooded?1:unit(.08+cfg.rain*.53+.24*c.food+.35*contact+.12*wound-.00085*(y-o.datum))
      const years=Math.max(0,year-t.down-(t.arrival[i]+t.arrival[i+1])/2)
      const cover=unit(years/t.bloom)
      return condition(v,{wet,heat:c.heat,air:flooded?.16:1,cover,years,contact,wound},cfg)
    })
    return {...log,sections}
  })
  const balance=solve(logs,base.cfg)
  const all=logs.flatMap(l=>l.sections)
  const failed=logs.filter(l=>l.sections.some(v=>v.ratio>1))
  return {schema:'WoodDecay/1',seed:base.seed,cfg:base.cfg,year,logs,
    note:'Fungal contact and weakened wood  /  '+failed.length+' overloaded logs',
    summary:{...balance,logs:logs.length,sections:all.length,
      dry:sum(all,v=>v.dry),water:sum(all,v=>v.water),loss:sum(all,v=>v.loss),
      ties:all.filter(v=>v.tie>.05).length,overloaded:failed.length,
      newlyOverloaded:failed.filter(l=>l.sections.every(v=>v.initial<=1)).length}}
}
