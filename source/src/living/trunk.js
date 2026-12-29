import {hash} from '../regions/spatial-noise.js'
import {matSurface,inspectOcean} from './fungal-ocean.js'
import {trunkLine} from './trunk-time.js'

const {min,max,hypot,cos,sin,abs,PI,round,sqrt}=Math
const unit=v=>max(0,min(1,v))
const m=x=>round(x*1000)/1000
const TAU=PI*2

export function checkTrunk({heightLimit,maturity,life,spread,...extra}){
  const range=(x,a,b)=>Number.isFinite(x)&&x>=a&&x<=b
  if(Object.keys(extra).length||!range(heightLimit,150,960)||!range(maturity,20,175)||
     !range(life,120,920)||!range(spread,1,24))throw RangeError('Invalid trunk life cycle settings')
}

// Evaluate actual attachment areas, reach and access to flooded pores. A
// missing hydraulic connection or unsupported shoulder cannot carry a trunk.
function measure(tree,paths,ocean,cfg){
  const tap=paths.find(p=>p.kind==='tap')
  if(!tap)return null
  const [x,y,z]=tap.points[0],H=tree.habitat
  let area=0,bx=0,bz=0,wetArea=0,contacts=0,depth=0
  for(const p of paths){
    const [X,Y,Z,W]=p.points.at(-1)
    if(p.kind==='buttress'){
      const reach=hypot(X-x,Z-z)
      const load=p.points[0][3]**2*unit(reach/88)
      area+=load
      bx+=load*(X-x)/max(reach,1);bz+=load*(Z-z)/max(reach,1)
    }
    if(p.kind==='feeder'||p.kind==='uptake'){
      const v=inspectOcean(ocean,X,Y,Z)
      if(v.material!=='water')continue
      wetArea+=W*W*(1-.43*abs(v.thermal-.55))
      depth=max(depth,v.layer/ocean.network.levels)
      contacts++
    }
  }
  if(!(area>0&&H.support>0&&contacts&&H.food>0))return null
  const balance=unit(1-hypot(bx,bz)/area)
  const strength=unit((.33+.67*balance)*sqrt(area/660)*H.support)
  const uptake=unit(.48*unit(wetArea/5)+.28*depth+.24*H.water)
  const energy=unit((H.food*.65+H.mat*.35)*(.86+.14*(1-abs(H.heat-.56))))
  const capacity=unit(Math.cbrt(strength*uptake*energy)*(.64+.36*tree.vigour))
  if(capacity<.01)return null
  const radius=m(tree.radius*(.62+.41*capacity))
  const height=m(min(cfg.heightLimit*capacity,32*radius))
  const socket=[x,y-.43*radius,z]
  return {socket,height,radius,capacity:m(capacity),weak:Math.atan2(-bz,-bx),
    support:{buttressArea:m(area),balance:m(balance),strength:m(strength),contacts,uptake:m(uptake),energy:m(energy)}}
}

function build(tree,paths,o,cfg){
  const measured=measure(tree,paths,o,cfg)
  if(!measured)return null
  const {socket,height,radius,capacity,weak}=measured
  const rnd=k=>hash(o.seed+851,round(socket[0]*10),k,round(socket[2]*10))
  const phase=TAU*rnd(1),bias=(rnd(2)-.5)*.085
  const sprout=m(1+15*rnd(3))
  const mature=m(sprout+cfg.maturity*(1.25-.49*capacity))
  const death=m(mature+cfg.life*(.16+.86*capacity)*(.65+.56*rnd(5)))
  const fall=m(death+5+16*rnd(6)*capacity)
  const axis=[]
  const count=Math.ceil(height/6)
  for(let i=0;i<=count;i++){
    const t=i/count,h=t*height
    const flex=min(1,h/(radius*4))
    const side=(.48*sin(phase+6*t)+.25*sin(phase*2+15*t)+.082*sin(h*.084+phase))*radius*flex
    const lean=h*bias+radius*(.27*sin(10*t+phase)+.16*sin(19*t-phase))*flex
    const thickness=(1-.43*t-.29*t*t+.32*Math.exp(-h/(1.65*radius)))*(.99+.043*sin(24*t+phase))
    axis.push([m(h),m(side),m(lean),m(radius*thickness)])
  }
  return {id:tree.id+'/trunk',host:tree.id,...measured,phase:m(phase),sprout,mature,death,fall,axis,
    direction:weak,rest:{angle:PI/2,height:socket[1]},arrival:[],bloom:m(12+17*(1-tree.habitat.water)),
    speed:m(cfg.spread*(.52+.3*tree.habitat.water+.48*tree.habitat.food))}
}

// Choose an unoccupied fall corridor. Root imbalance and one prevailing
// disturbance bias the heading. Do not aim the log at a future standing stem.
function heading(t,standing,storm,o){
  const [x,,z]=t.socket
  let best=-Infinity,result=t.weak
  for(let i=0;i<40;i++){
    const a=t.weak+TAU*i/40,dx=cos(a),dz=sin(a)
    let score=.63*cos(a-t.weak)+.51*cos(a-storm)
    const centre=o.centre
    const edge=max(abs(x+t.height*dx-centre[0]),abs(z+t.height*dz-centre[1]))
    score-=max(0,edge-674)/72
    for(const other of standing){
      const X=other.socket[0]-x,Z=other.socket[2]-z
      const along=max(0,min(t.height,dx*X+dz*Z))
      const distance=hypot(X-along*dx,Z-along*dz)
      score-=max(0,(other.radius+t.radius)*2.25-distance)*.23
    }
    if(score>best){best=score;result=a}
  }
  return result
}

const down={drop:1,growth:1,age:0}
// Upper envelope of all earlier logs. Interpolate between neighbouring
// centreline samples to avoid missing oblique crossings.
export function floorAt(o,x,z,r,logs,mat=matSurface(o,x,z),visit){
  let base=(mat??o.datum)+r,source=mat===null?'water':'mat'
  for(const {id,points,bounds} of logs){
    if(x<bounds[0]-r||z<bounds[1]-r||x>bounds[2]+r||z>bounds[3]+r)continue
    for(let i=1;i<points.length;i++){
      const a=points[i-1],b=points[i],dx=b[0]-a[0],dz=b[2]-a[2]
      const u=unit(((x-a[0])*dx+(z-a[2])*dz)/max(.0001,dx*dx+dz*dz))
      const D=(x-a[0]-u*dx)**2+(z-a[2]-u*dz)**2
      const R=r+a[3]+u*(b[3]-a[3])
      if(D>R*R)continue
      const y=a[1]+u*(b[1]-a[1])+sqrt(R*R-D)
      visit?.(id,i-1+u,y)
      if(y>base){base=y;source=id}
    }
  }
  return {base,source}
}

export function obstacle(t){
  const points=trunkLine(t,down)
  const low=i=>min(...points.map(p=>p[i]-p[3])),high=i=>max(...points.map(p=>p[i]+p[3]))
  return {id:t.id,points,bounds:[low(0),low(2),high(0),high(2)]}
}

// Settle a rigid, tapered stem at the lowest centre of mass allowed by the
// sampled surface and older timber. Re-evaluate XZ after changing pitch.
function settle(t,o,logs){
  const weight=t.axis.reduce((sum,p)=>sum+p[3]**2,0)
  const centre=t.axis.reduce((sum,p)=>sum+p[0]*p[3]**2,0)/weight
  let constraints
  const fine=[]
  for(let i=0;i<t.axis.length;i++)for(let k=0;k<(i===0?1:8);k++){
    const at=i-k/8
    fine.push({at,rise:t.axis[i][0]*(1-k/8)+t.axis[max(0,i-1)][0]*k/8,
      lean:t.axis[i][2]*(1-k/8)+t.axis[max(0,i-1)][2]*k/8})
  }
  function sample(dense){
    const line=trunkLine(t,down)
    return (dense?fine:fine.filter(p=>Number.isInteger(p.at))).map(p=>{
      const i=Math.ceil(p.at),f=i-p.at
      const value=j=>line[i][j]+(f?line[i-1][j]-line[i][j]:0)*f
      return {...p,...floorAt(o,value(0),value(2),value(3),logs)}
    })
  }
  function minimum(slope){
    const c=sqrt(1-slope*slope)
    let h=-Infinity
    for(const p of constraints)h=max(h,p.base-p.rise*slope+p.lean*c)
    return h
  }
  for(let pass=0;pass<7;pass++){
    constraints=sample(pass>=4)
    let lo=-.47,hi=.47
    for(let k=0;k<25;k++){
      const a=(2*lo+hi)/3,b=(lo+2*hi)/3
      if(minimum(a)+a*centre<minimum(b)+b*centre)hi=b
      else lo=a
    }
    t.rest.angle=Math.acos((lo+hi)*.5)
  }
  constraints=sample(true)
  const slope=cos(t.rest.angle)
  t.rest.height=minimum(slope)
  t.contacts=[]
  for(const p of constraints){
    const gap=t.rest.height+p.rise*slope-p.lean*sin(t.rest.angle)-p.base
    if(gap<.05)t.contacts.push({node:round(p.at),at:p.at,on:p.source,gap:m(gap)})
  }
  if(!t.contacts.length)throw Error('Unsupported trunk '+t.id)
  // Damp break, actual substrate contacts and colonised log crossings
  // seed an advancing growth front. Time after landing is in model years.
  const settled=trunkLine(t,down)
  const sources=[{h:0,start:2}]
  for(const {node,on} of t.contacts){
    const h=t.axis[node][0]
    const support=logs.find(l=>l.id===on)
    if(!support)sources.push({h,start:on==='water'?2:0})
    else{
      const p=settled[node],log=support.tree
      let k=0
      for(let j=1;j<support.points.length;j++){
        const distance=i=>hypot(support.points[i][0]-p[0],support.points[i][2]-p[2])
        if(distance(j)<distance(k))k=j
      }
      sources.push({h,start:max(0,log.down+log.arrival[k]+log.bloom*.33-t.down)})
    }
  }
  t.arrival=t.axis.map(p=>m(min(...sources.map(s=>s.start+abs(s.h-p[0])/t.speed))))
  t.reclaim=m(max(...t.arrival)+t.bloom)
}

export function trunks({Root,FungalOcean:o,job},cfg){
  checkTrunk(cfg)
  if(Root.schema!=='Root/2'||o.schema!=='FungalOcean/3'||Root.seed!==job.seed||Root.seed!==o.seed||
    Root.datum!==o.datum||Root.centre.some((x,i)=>x!==o.centre[i]))throw Error('Inconsistent trunk habitat')
  const groups=new Map(Root.trees.map(t=>[t.id,[]]))
  for(const p of Root.paths)groups.get(p.host).push(p)
  const trees=Root.trees.map(t=>build(t,groups.get(t.id),o,cfg)).filter(Boolean)
  trees.sort((a,b)=>a.fall-b.fall||(a.id<b.id?-1:1))
  const logs=[],storm=hash(o.seed,19,71,1977)*TAU
  let last=0
  for(let i=0;i<trees.length;i++){
    const t=trees[i]
    t.fall=m(max(t.fall,last+.15))
    // Slow down each short impact in the time-lapse so the fall is visible.
    t.down=m(t.fall+2.4)
    last=t.down
    t.direction=heading(t,trees.slice(i+1),storm,o)
    const heading0=t.direction
    for(let j=0;j<5;j++){
      // A narrow pivot is unstable. Let the stem yaw onto a wider support.
      t.direction=heading0+[0,.056,-.056,.13,-.13][j]
      settle(t,o,logs)
      const nodes=t.contacts.map(v=>v.at)
      if(max(...nodes)-min(...nodes)>t.axis.length*.12)break
    }
    logs.push({...obstacle(t),tree:t})
  }
  const mature=Math.ceil(max(0,...trees.map(t=>t.mature)))
  const closest=trees.slice().sort((a,b)=>hypot(a.socket[0]-o.centre[0],a.socket[2]-o.centre[1])-
    hypot(b.socket[0]-o.centre[0],b.socket[2]-o.centre[1]))[0]
  const collapse=closest?closest.fall+1.66:0
  const crossing=trees.find(t=>t.contacts.some(c=>c.on===closest.id))
  const pile=m((crossing??trees.at(-1))?.down+1||0)
  const end=Math.ceil(max(mature,...trees.map(t=>t.down+t.reclaim)))+2
  return {schema:'Trunk/1',seed:Root.seed,centre:Root.centre,datum:Root.datum,trees,
    years:{start:0,mature,collapse:m(collapse),pile,fallen:Math.ceil(last),end}}
}
