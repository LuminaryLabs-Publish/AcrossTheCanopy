import {fire as ignite,rimWind,windPlan} from '../../source/src/living/weatherfront.js'
import {incident} from '../../source/src/living/fall.js'
import {aperture} from '../../source/src/living/rimwatch.js'
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b)
export function wind(d,c){
  const {well:w,plan}=d,values=[]
  for(const fraction of [.02,.5,.97])for(const t of c.sampleSeconds){
    const y=w.top-fraction*w.depth,x=w.x,z=w.z+aperture(w,y)
    const v=rimWind(w,x,y,z,t,d.deck,plan)
    values.push(v)
  }
  return {metrics:{samples:values.length,minLift:Math.min(...values.map(v=>v.y)),maxLift:Math.max(...values.map(v=>v.y))},
    checks:{history:same(plan,{...windPlan(w),city:d.transit})&&d.transit.seed===w.seed&&
      d.transit.id===w.id&&d.transit.history===d.history,finite:[...values,d.rim].every(v=>[v.x,v.y,v.z].every(Number.isFinite)),
      lift:values.some(v=>v.y>d.deck.y),variation:new Set(values.map(v=>v.y)).size>1}}
}
export function fire(d){
  const {fire:f,rooms,wind}=d
  const expected=ignite({Skywell:{well:d.profile,rooms},Wind:wind})
  const delayed=ignite({Skywell:{well:d.profile,rooms},Wind:{...wind,thermal:wind.thermal*.5}})
  const n=f.ignitions.length
  const times=[0,...f.ignitions.map(x=>x.start+f.fallTime+.001),Math.max(...f.ignitions.map(x=>x.start))+f.fallTime+f.evacuationSeconds+6].sort((a,b)=>a-b)
  const frames=times.map(t=>incident({fire:f},t)),end=frames.at(-1)
  return {metrics:{ignitions:n,lost:end.lost,evacuated:end.evacuated,seconds:times.at(-1)},
    checks:{fronts:f.fronts.length===2*wind.city.stems.length*wind.city.terraces&&same(expected.fronts,f.fronts),
      anchors:n>0&&n===rooms.decks.length&&f.seed===d.seed&&same(expected.ignitions,f.ignitions),
      thermalCoupling:delayed.ignitions.some((v,i)=>v.start>f.ignitions[i].start),
      monotonic:frames[0].lost===0&&frames.every((v,i)=>!i||v.lost>=frames[i-1].lost&&v.evacuated>=frames[i-1].evacuated),
      evacuated:end.lost===n&&end.evacuated===n&&!end.active}}
}
export function collapse({structure,decay,fall,growth,events,pieces,validation},c){
  const near=(a,b)=>Math.abs(a-b)<=c.tolerance*Math.max(1,Math.abs(a),Math.abs(b))
  return {metrics:{events,pieces,impacts:fall.impacts,stems:growth.stems,maxDrop:fall.maxDrop,residual:validation?.maxResidual??null},
    checks:{fractures:pieces===structure.logs+events&&fall.breaks===events&&fall.rounds>0,
      conserved:[decay,fall,growth].every(s=>s.sections===structure.sections)&&near(decay.dry,fall.dry)&&near(decay.loss,growth.returned),
      stable:[fall,growth].every(s=>s.unstable===0&&near(s.ground,s.weight)),
      renewal:growth.seedlings>=0&&growth.soil>=0&&near(growth.returned,growth.litter+growth.lost+growth.hardened+growth.soil+growth.seedlings),
      validation:validation===null||validation.passed&&validation.breaks===events&&validation.stems===growth.stems}}
}
