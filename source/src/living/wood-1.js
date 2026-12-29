import {trunkAt,trunkLine} from './trunk-time.js'
import {bearingShare} from './bearing.js'

export const unit=x=>Math.max(0,Math.min(1,x))
export const sum=(xs,f=x=>x)=>xs.reduce((a,x)=>a+f(x),0)
export function bounds(config,limits){
  if(!config||Object.keys(config).length!==Object.keys(limits).length)throw Error('Invalid wood controls')
  for(const [key,[min,max]] of Object.entries(limits)){
    const v=config[key]
    if(!Number.isFinite(v)||v<min||v>max)throw RangeError('Invalid wood '+key)
  }
}
export const checkWoodStructure=c=>bounds(c,{density:[100,1400],bending:[5,300],shear:[1,60],gravity:[1,20]})
export const dist=(a,b)=>Math.hypot(...a.slice(0,3).map((x,i)=>x-b[i]))
export const volume=(a,b)=>Math.PI*dist(a,b)*(a[3]**2+a[3]*b[3]+b[3]**2)/3
export function interp(points,f){
  const i=Math.floor(f),a=points[i],b=points[i+1]??a
  return a.map((x,k)=>x+(b[k]-x)*(f-i))
}
// Project a crossing onto the supporting piece. Return a fractional station.
function station(p,line){
  let best=Infinity,at=0
  for(let i=1;i<line.length;i++){
    const a=line[i-1],b=line[i]
    const dx=b[0]-a[0],dz=b[2]-a[2]
    const u=unit(((p[0]-a[0])*dx+(p[2]-a[2])*dz)/(dx*dx+dz*dz||1))
    const d=(p[0]-a[0]-u*dx)**2+(p[2]-a[2]-u*dz)**2
    if(d<best){best=d;at=i-1+u}
  }
  return at
}
// Group neighbouring samples on a single bearing. Retain two ends of wide seats.
function bearings(contacts){
  const out=[]
  for(const {at,on} of contacts.slice().sort((a,b)=>a.at-b.at)){
    const last=out.at(-1)
    if(last&&last.on===on&&at-last.start<=.65){last.at=(last.start+at)/2;continue}
    out.push({start:at,at,on})
  }
  return out.map(({at,on})=>({at,on,force:0}))
}
// Vertical beam approximation. Loads in MN, longitudinal lever arms in metres.
// Share span loads as in the regional nursery. Redistribute overhang torque
// between bearings without allowing a passive contact to pull downwards.
export function reactions(loads,seats){
  const total=sum(loads,p=>p.force)
  const centre=sum(loads,p=>p.at*p.force)/(total||1)
  for(const p of loads){
    const right=seats.findIndex(s=>s.at>=p.at)
    if(right<=0){seats[right<0?seats.length-1:0].force+=p.force;continue}
    const a=seats[right-1],b=seats[right]
    const f=(p.at-a.at)/(b.at-a.at)
    a.force+=p.force*bearingShare(f,false)
    b.force+=p.force*bearingShare(f,true)
  }
  let error=centre*total-sum(seats,s=>s.at*s.force)
  const order=error>0?seats:seats.slice().reverse(),end=order.at(-1)
  for(const b of order){
    const d=end.at-b.at
    if(!d||Math.abs(error)<1e-9)break
    const shift=Math.min(b.force,Math.max(0,error/d))
    b.force-=shift;end.force+=shift;error-=shift*d
  }
  return {total,centre,error}
}
export function solve(logs,cfg){
  const map=new Map(logs.map(l=>[l.id,l]))
  const pending=new Map(logs.map(l=>[l.id,[]]))
  let ground=0,weight=0
  for(const l of logs.slice().reverse()){
    const {points:p,sections:s}=l
    const incoming=pending.get(l.id)
    const loads=s.map((v,i)=>({at:i+.5,force:(v.dry+v.water+(v.guest??0))*cfg.gravity/1e6}))
    l.weight=sum(loads,v=>v.force)
    weight+=l.weight
    loads.push(...incoming)
    const resolved=l.contacts[0]?.force!==undefined
    const seats=resolved?l.contacts.map(c=>({...c})):bearings(l.contacts)
    if(!seats.length)throw Error('No contact '+l.id)
    const {total,centre,error}=resolved?{
      total:sum(loads,p=>p.force),
      centre:sum(loads,p=>p.at*p.force)/sum(loads,p=>p.force),
      error:sum(loads,p=>p.at*p.force)-sum(seats,b=>b.at*b.force)
    }:reactions(loads,seats)
    if(Math.abs(total-sum(seats,b=>b.force))>1e-5)throw Error('Broken load path')
    l.carried=total-l.weight;l.centre=centre;l.unbalanced=Math.abs(error)/Math.max(1,total)
    l.seats=seats
    pending.delete(l.id)
    for(const b of seats){
      if(b.on==='mat'||b.on==='water'){ground+=b.force;continue}
      if(!pending.has(b.on))throw Error('Missing or cyclic bearing '+b.on)
      const at=b.target??station(interp(p,b.at),map.get(b.on).points)
      pending.get(b.on).push({at,force:b.force})
      b.target=at
    }
    const forces=loads.concat(seats.map(b=>({at:b.at,force:-b.force}))).sort((a,b)=>a.at-b.at)
    let shear=0,moment=0,at=0,j=0
    const step=dist(p[0],p.at(-1))/s.length
    // The residual couple accelerates a tipping log. Isolate it at the
    // pivot so it does not become a fictitious load at the free end.
    const pivot=error>0?seats.at(-1).at:seats[0].at
    l.torque=error*step
    let applied=false
    for(let i=0;i<s.length;i++){
      const v=s[i],r=v.sound,arm=step
      let maxShear=Math.abs(shear),maxMoment=Math.abs(moment)
      while(j<forces.length&&forces[j].at<=i+1){
        const q=forces[j++]
        moment+=shear*(q.at-at)*arm
        at=q.at;shear+=q.force
        if(!applied&&q.at===pivot){moment+=l.torque;applied=true}
        maxMoment=Math.max(maxMoment,Math.abs(moment))
        maxShear=Math.max(maxShear,Math.abs(shear))
      }
      moment+=shear*(i+1-at)*arm;at=i+1
      v.moment=Math.max(maxMoment,Math.abs(moment))
      v.shear=maxShear
      const bending=cfg.bending*Math.PI*r**3/4
      const cutting=cfg.shear*.75*Math.PI*r*r
      v.limit=bending
      v.ratio=Math.max(v.moment/bending,maxShear/cutting)/(1+(v.tie||0))
    }
  }
  if(Math.abs(weight-ground)>1e-7*Math.max(weight,1))throw Error('Lost reaction force')
  return {weight,ground}
}
export function WoodStructure({Trunk:t},cfg){
  checkWoodStructure(cfg)
  const logs=t.trees.map(tree=>{
    const points=trunkLine(tree,trunkAt(tree,tree.down))
    const sections=points.slice(1).map((b,i)=>{
      const a=points[i],dry=volume(a,b)*cfg.density
      return {dry,water:0,sound:(a[3]+b[3])*.5}
    })
    return {id:tree.id,host:tree.host,down:tree.down,phase:tree.phase,direction:tree.direction,
      points,sections,contacts:tree.contacts.map(({at,on})=>({at,on}))}
  })
  const balance=solve(logs,cfg)
  return {schema:'WoodStructure/1',seed:t.seed,year:t.years.fallen,cfg,logs,
    summary:{logs:logs.length,sections:sum(logs,l=>l.sections.length),...balance,
      tipping:logs.filter(l=>l.unbalanced>.01).length,
      onWood:logs.filter(l=>l.seats.every(b=>!['mat','water'].includes(b.on))).length}}
}
