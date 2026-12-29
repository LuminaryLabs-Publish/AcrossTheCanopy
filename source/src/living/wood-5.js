import {bounds,sum} from './wood-1.js'
export const checkWoodValidation=c=>bounds(c,{tolerance:[1e-9,1e-4]})
const require=(test,why)=>{if(!test)throw Error('Timber validation: '+why)}
// Read-only audit. Reconstruct force flow from the saved bearings, rather
// than trusting the solver's own balance totals or its cached parent loads.
export function WoodValidation({Trunk:t,WoodStructure:s,WoodDecay:d,WoodCollapse:c,WoodRenewal:r},cfg){
  checkWoodValidation(cfg)
  const near=(a,b)=>Math.abs(a-b)<=cfg.tolerance*Math.max(1,Math.abs(a),Math.abs(b))
  require([s,d,c,r].every(v=>v.seed===t.seed),'different seeds')
  const ids=new Map(t.trees.map(v=>[v.id,v.axis.length-1]))
  const count=sum([...ids.values()])
  require(ids.size===t.trees.length&&s.logs.length===ids.size&&d.logs.length===ids.size,'lost host')
  require(c.events.every(e=>e.peak>1&&ids.has(e.origin))&&c.logs.length===ids.size+c.events.length,'fracture history')
  const original=sum(s.logs,l=>sum(l.sections,v=>v.dry))
  const lost=sum(d.logs,l=>sum(l.sections,v=>v.loss))
  const pins=[]
  let maxResidual=0
  for(const pass of [c,r]){
    const logs=new Map(),seen=new Set(),above=new Map()
    let bed=0,weight=0,dry=0
    for(const l of pass.logs){
      require(!logs.has(l.id)&&ids.has(l.origin),'invalid piece')
      require(l.points.length===l.sections.length+1&&l.points.every(p=>p.every(Number.isFinite)&&p[3]>0),'invalid geometry')
      for(const [i,v] of l.sections.entries()){
        const at=i+l.first,key=l.origin+'/'+at
        require(Number.isInteger(at)&&at>=0&&at<ids.get(l.origin)&&!seen.has(key),'duplicate or invalid section')
        require(v.dry>0&&v.water>=0&&Number.isFinite(v.ratio)&&(v.ratio<=1+cfg.tolerance||l.debris),'overloaded span')
        seen.add(key);dry+=v.dry
      }
      for(const b of l.seats){
        require(b.at>=0&&b.at<=l.sections.length&&b.force>=0,'invalid bearing')
        if(b.on==='mat'||b.on==='water')bed+=b.force
        else{
          require(logs.has(b.on)&&b.target>=0&&b.target<=logs.get(b.on).sections.length,'missing support')
          above.get(b.on).push({at:b.target,force:b.force})
        }
        if(pass===r&&b.force>.001)pins.push({id:l.id,at:b.at,force:b.force,on:b.on})
      }
      above.set(l.id,[]);logs.set(l.id,l)
    }
    for(const l of pass.logs){
      const loads=l.sections.map((v,i)=>({at:i+.5,force:(v.dry+v.water+(v.guest??0))*s.cfg.gravity/1e6}))
      weight+=sum(loads,v=>v.force)
      loads.push(...above.get(l.id))
      const force=x=>sum(x,v=>v.force),turn=x=>sum(x,v=>v.force*v.at)
      require(near(force(loads),force(l.seats))&&near(turn(loads),turn(l.seats)),'bearing imbalance')
      maxResidual=Math.max(maxResidual,Math.abs(force(loads)-force(l.seats)))
    }
    require(near(weight,bed)&&near(dry+lost,original)&&seen.size===count,'missing material or load')
  }
  const stems=new Map(r.stems.map(v=>[v.parent,v]))
  require(stems.size===r.stems.length&&new Set(r.stems.map(v=>v.id)).size===stems.size,'duplicate stem')
  require(r.beds.length===r.logs.length&&new Set(r.beds.map(b=>b.id)).size===r.logs.length,'duplicate bed')
  for(const b of r.beds){
    const stem=stems.get(b.id),log=r.logs.find(l=>l.id===b.id)
    require(log&&near(sum(log.sections,v=>v.loss),b.returned),'bed identity')
    const {litter,hardened,soil,lost:away}=b.stock
    require([litter,hardened,soil,away].every(x=>x>=-1e-6)&&near(b.returned,litter+hardened+soil+away)&&b.spent<=soil,'double counting')
    require(near(b.spent,stem?.mass??0)&&near(b.spent,sum(log.sections,v=>v.guest??0)),'unaccounted stem')
    if(stem)require(!b.reason&&!stem.branches&&!stem.leaves&&stem.roots.length>0&&stem.station===b.i+.5,'invalid sprout')
  }
  require(sum(r.beds,b=>Number(b.spent>0))===stems.size,'unmatched seedling')
  return {schema:'WoodValidation/1',seed:t.seed,pins,year:r.year,summary:{
    passed:true,logs:t.trees.length,sections:count,pieces:c.logs.length,
    breaks:c.events.length,stems:stems.size,bearings:pins.length,maxResidual}}
}
