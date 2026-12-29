import {bounds,sum,solve,interp} from './wood-1.js'
import {settlePile} from './pile.js'
export const checkWoodCollapse=c=>bounds(c,{impact:[0,2],crack:[0,.44],erode:[0,.7],shock:[0,4]})
const {abs,max,min,sqrt}=Math
const mass=v=>v.dry+v.water
const centre=s=>s.reduce((a,v,i)=>a+mass(v)*(i+.5),0)/sum(s,mass)
function part(l,start,end,cfg){
  const points=l.points.slice(start,end+1).map(p=>p.slice()),sections=l.sections.slice(start,end)
  const first=l.first+start
  if(start)points[0]=interp(points,cfg.crack)
  if(end<l.sections.length)points[points.length-1]=interp(points,points.length-1-cfg.crack)
  return {id:l.origin+'/piece/'+first+'-'+(first+sections.length),origin:l.origin,host:l.host,first,down:l.down,
    phase:l.phase,direction:l.direction,points,sections,centre:centre(sections),contacts:[]}
}
export function WoodCollapse({WoodDecay:base,FungalOcean:o},cfg){
  checkWoodCollapse(cfg)
  const cache=new Map(),events=[],history=[]
  let logs=base.logs.map(l=>({...l,origin:l.id,first:0,sections:l.sections.map(v=>({...v})),
    points:l.points.map((p,i)=>p.map((v,k)=>k===3?v*(1-cfg.erode*l.sections[min(i,l.sections.length-1)].rot):v))}))
  const original=new Map(base.logs.map(l=>[l.id,l]))
  let balance,round=0
  for(;;){
    const pieces=[]
    for(const l of logs){
      const n=l.sections.length
      let index=-1,peak=1
      for(let i=0;i<n;i++){
        const s=l.sections[i]
        const shock=round===0?cfg.shock:(s.impact??0)
        const ratio=s.ratio*(1+shock)
        if(ratio>peak){peak=ratio;index=i}
        delete s.impact
      }
      if(index<0||n<4){
        if(index>=0)l.debris=true
        pieces.push(l)
        continue
      }
      const cut=min(n-2,max(2,index+(index<n/2?1:0)))
      const a=part(l,0,cut,cfg),b=part(l,cut,n,cfg)
      events.push({round,origin:l.origin,at:l.first+cut,from:l.id,into:[a.id,b.id],
        peak,station:l.first+index,reason:l.sections[index].ratio>1?'overload':'impact'})
      pieces.push(a,b)
    }
    const oldHeight=new Map(pieces.map(l=>[l.id,l.points.map(p=>p[1])]))
    logs=pieces
    settlePile(logs,o,base.cfg,cache)
    balance=solve(logs,base.cfg)
    const unstable=logs.filter(l=>l.unbalanced>1e-5).length
    if(unstable)throw Error('Unbalanced fragments '+unstable)
    // Only a fresh drop can deliver an impact to a newly loaded support.
    const map=new Map(logs.map(l=>[l.id,l]))
    for(const l of logs){
      const from=oldHeight.get(l.id)
      const drop=max(0,...l.points.map((p,i)=>from[i]-p[1]))
      const speed=sqrt(2*base.cfg.gravity*drop)
      if(drop>.25)for(const b of l.seats){
        const support=map.get(b.on)
        if(!support||!b.force)continue
        const v=support.sections[min(support.sections.length-1,Math.floor(b.target))]
        v.impact=max(v.impact??0,cfg.impact*min(2,speed/21)*b.force/(support.weight+support.carried))
      }
    }
    // Endpoint displacement is affine along the beam. Save two numbers
    // per pose instead of geometry for every animation frame.
    const poses=logs.map(l=>{
      const before=oldHeight.get(l.id)
      return [l.origin,l.first,before.length-1,before[0],before.at(-1),l.points[0][1],l.points.at(-1)[1]]
    })
    history.push({round,pieces:logs.length,unstable,poses,breaks:events.filter(e=>e.round===round).length})
    if(!logs.some(l=>l.sections.length>=4&&l.sections.some(s=>s.ratio*(1+(s.impact??0))>1)))break
    if(++round>64)throw Error('Unbounded fracture cascade')
  }
  const travel=l=>original.get(l.origin).points[l.first][1]-l.points[0][1]
  for(const l of logs){
    l.drop=travel(l)
    if(l.sections.length<4&&l.sections.some(v=>v.ratio>1))l.debris=true
    for(const s of l.sections)delete s.impact
  }
  return {schema:'WoodCollapse/1',erosion:cfg.erode,seed:base.seed,year:base.year,cfg:base.cfg,logs,history,events,
    note:events.length+' fractures  /  '+logs.length+' pieces  /  '+history.length+' load checks',
    summary:{...balance,logs:logs.length,sections:sum(logs,l=>l.sections.length),breaks:events.length,
      split:new Set(events.map(e=>e.origin)).size,impacts:events.filter(e=>e.reason==='impact').length,
      rounds:history.length,unstable:history.at(-1).unstable,debris:logs.filter(l=>l.debris).length,
      dry:sum(logs,l=>sum(l.sections,s=>s.dry)),maxDrop:max(0,...logs.map(travel))}}
}
