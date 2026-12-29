// Stage 02. Positions are absolute metres, including the ocean's vertical datum.
// Candidate identities belong to signed cells, independent of the inspection patch.
import {hash} from '../regions/spatial-noise.js'
import {column,hydrology,inspectOcean,matSurface,resources} from './fungal-ocean.js'
import {unit} from './planet.js'
const {abs,sin,cos,hypot,floor,round,min,max,PI}=Math
const tau=2*PI
const cm=x=>round(x*100)/100
const point=(x,y,z,r)=>[cm(x),cm(y),cm(z),cm(r)]
const distance=(a,b)=>hypot(a.x-b.x,a.z-b.z)

export function validateRoot(config){
  const {cell,spacing,reach,minScore,preferredHeat,...extra}=config
  if(Object.keys(extra).length||![cell,spacing,reach].every(Number.isInteger)||
    cell<150||cell>320||spacing<90||spacing>cell||reach<70||reach>180||
    ![minScore,preferredHeat].every(x=>Number.isFinite(x)&&x>=0&&x<=1))
    throw RangeError('Invalid root ecology settings')
}

function habitat(o,x,z,ideal){
  const c=column(o,x,z),r=resources(o,x,z)
  const heat=c.heat,fit=unit(1-abs(heat-ideal)*2.3)
  return {food:c.food,mat:r.mat,heat,fit}
}

// Room for the continuous open shaft, even below a dry bank.
export function drainDistance(o,x,y,z){
  const {sx,sz,pitch}=hydrology(o,y-o.datum)
  const wrap=v=>v-pitch*round(v/pitch)
  return hypot(wrap(x-sx),wrap(z-sz))
}

function site(o,config,i,k){
  const {cell,minScore,preferredHeat,reach}=config
  const rand=n=>hash(o.seed+2001,i,n,k)
  const id='base/'+o.seed+'/'+i+'/'+k
  let best
  for(let j=0;j<6;j++){
    const x=cm((i+.09+.82*rand(2*j))*cell),z=cm((k+.09+.82*rand(2*j+1))*cell)
    const s=habitat(o,x,z,preferredHeat)
    if(s.mat<.09||s.fit<.12)continue
    const y=matSurface(o,x,z)
    if(y===null||y<o.datum+4||drainDistance(o,x,y,z)<80)continue
    let stable=0,water=0,bearing=0
    for(let h=0;h<12;h++){
      const a=tau*h/12+rand(j+20)
      const at=(r,dy)=>inspectOcean(o,x+r*cos(a),y+dy,z+r*sin(a))
      if(at(14,-15).space<-2)stable++
      for(const r of [30,55,82,reach]){
        const v=at(r,o.datum-y-1)
        if(v.material!=='water')continue
        const w=(1-.5*r/reach)*(.42+.58*unit(1-abs(v.thermal-preferredHeat)*2))
        if(w>water){water=w;bearing=a}
        break
      }
    }
    if(stable<7||water===0)continue
    const support=stable/12
    const score=o.maturity*(.22*s.food+.23*s.mat+.17*s.fit+.22*water+.16*support)
    if(score<minScore||best&&best.score>=score)continue
    best={id,i,k,x,y:cm(y),z,score,bearing,water,support,...s}
  }
  return best
}

// Limit movement near air shafts and preserve a margin for smooth interpolation.
function safe(o,a,b){
  const n=Math.ceil(hypot(b[0]-a[0],b[1]-a[1],b[2]-a[2])/7)
  for(let j=0;j<=n;j++){
    const t=j/max(1,n),value=i=>a[i]+(b[i]-a[i])*t
    if(drainDistance(o,value(0),value(1),value(2))<44+value(3))return false
  }
  return true
}

function grow(o,c,s,roots){
  const rand=n=>hash(o.seed+2027,s.i,n,s.k)
  const radius=cm((8+12*s.score)*(.88+.22*rand(45)))
  const {datum,network:{tier,levels}}=o
  const profile=s.heat>c.preferredHeat+.11?'warm':s.heat<c.preferredHeat-.11?'cool':'temperate'
  const plant={id:s.id,at:[s.x,s.y,s.z],radius,profile,vigour:cm(s.score),
    habitat:{water:cm(s.water),food:cm(s.food),heat:cm(s.heat),support:cm(s.support),mat:cm(s.mat)}}
  const write=(kind,points,parent=null,join=0)=>{
    const index=roots.paths.length
    roots.paths.push({host:s.id,kind,parent,join,points})
    return index
  }
  // Exposed shoulder and downward taproot. No trunk or canopy is drawn.
  const a=s.bearing+1.3
  const top=s.y+radius*(1.07+.62*rand(201))
  const tap=[point(s.x+radius*.36*cos(a),top,s.z+radius*.36*sin(a),radius*.89),
    point(s.x+radius*.18*cos(a),s.y+.67*radius,s.z+radius*.18*sin(a),radius),
    point(s.x,s.y,s.z,radius*1.45),point(s.x,s.y-17,s.z,radius*.87)]
  if(!tap.slice(1).every((p,i)=>safe(o,tap[i],p)))return
  roots.trees.push(plant)
  const main=write('tap',tap)
  // Each buttress starts at the shoulder, then steers from local samples.
  const count=5+floor(s.score*3+rand(105)*3)
  for(let arm=0;arm<count;arm++){
    const n=300+arm*200
    let heading=s.bearing+tau*arm/count+.68*(rand(n)-.5)
    const initial=heading,join=rand(n+12)>.63?0:1
    const r=radius*(.40+.33*rand(n+1)),span=c.reach*(.61+.75*rand(n+2))
    const pts=[[...tap[join].slice(0,3),cm(r)]]
    let x=s.x,z=s.z,ended=false
    for(let j=1;j<=10;j++){
      const t=j/10
      let target
      for(let k=-2;k<=2;k++){
        const angle=heading+.34*k+.11*sin(arm*4+j)+.27*(rand(n+5*j+k+3)-.5)
        if(abs(angle-initial)>1.18)continue
        const X=x+cos(angle)*span*.1,Z=z+sin(angle)*span*.1
        const h=habitat(o,X,Z,c.preferredHeat)
        const pool=inspectOcean(o,X,datum-1,Z).material==='water'
        const substrate=matSurface(o,X,Z)
        if(!pool&&substrate===null)continue
        const pull=.38*h.food+.17*h.mat+.25*h.fit+(pool?.52*t:0)
        const merit=pull-.028*k*k-.15*abs(angle-initial)+.093*rand(n+72+6*j+k)
        const up=radius*(.07+.64*rand(n+61)**2)*sin(PI*min(1,t*1.83))**2
        const start=tap[join][1],slope=min(1,t*(1.42+.81*rand(n+59)))
        const bank=substrate??datum
        const anchor=(j===10||pool&&j>=5)
        const y=anchor?bank-9:bank+(start-bank)*(1-slope)**1.55+up+2.3*sin(j*1.7+arm)+.24*r*(1-t)
        const p=point(X,y,Z,r*(1-.92*t)*(.99+.12*sin(arm*7+j)))
        if((!target||merit>target.merit)&&safe(o,pts.at(-1),p))
          target={p,angle,merit,anchor}
      }
      if(!target)break
      pts.push(target.p)
      x=target.p[0];z=target.p[2];heading=target.angle
      if(target.anchor){ended=true;break}
    }
    if(!ended&&pts.length>3){
      const end=point(x,datum-9,z,.44)
      if(safe(o,pts.at(-1),end))pts.push(end)
      else continue
    }
    if(pts.length<5)continue
    const parent=write('buttress',pts,main,join)
    // Fork into finer bank roots. Fork origins are exact nodes on the parent.
    for(let j=2;j<pts.length-1;j++){
      const [u,v,w,width]=pts[j],p=pts[j-1]
      const dir=Math.atan2(w-p[2],u-p[0])+(rand(n+j+150)>.5?1:-1)*(.61+rand(n+j+162))
      const r=width*(.22+.36*rand(n+j+171))
      const child=[point(u,v,w,r)]
      for(let b=1;b<=5;b++){
        const t=b/5,angle=dir+.41*sin(j+b*1.58),d=(16+38*rand(n+j+182))*t
        const X=u+cos(angle)*d,Z=w+sin(angle)*d
        const ground=matSurface(o,X,Z)??datum
        const Y=v*(1-t)+ground*t+sin(t*PI)*(2+7*sin(arm+j))-t*t*5
        const next=point(X,Y,Z,max(.13,r*(1-t*.95)))
        if(!safe(o,child.at(-1),next))break
        child.push(next)
      }
      if(child.length===6)write('lateral',child,parent,j)
    }
  }

  // Search the actual flooded chambers. The same tap branches into the
  // best reachable pool at each depth. A poor, hot or dry tier can be skipped.
  const deep=min(levels,1+floor(s.score*levels*1.34))
  for(let layer=1;layer<=deep;layer++){
    const base=datum-tier*layer
    const last=tap.at(-1),n=4000+layer*70
    const width=radius*(.62-.31*layer/levels)
    let best
    const poolSites=[]
    for(let k=0;k<36;k++){
      const theta=k*2.39996+rand(n)*tau
      const length=26+rand(n+1+k)*119
      const x=s.x+cos(theta)*length,z=s.z+sin(theta)*length
      const p=inspectOcean(o,x,base-3,z)
      if(p.material!=='water'||p.space<4)continue
      const fit=unit(1-abs(c.preferredHeat-p.thermal)*2)
      const food=resources(o,x,z).food
      const merit=.49*fit+.35*food+.16*min(1,p.space/24)-hypot(x-last[0],z-last[2])*.0014
      poolSites.push({x,z,merit})
      if(best&&merit<=best.merit)continue
      const startX=.52*last[0]+.34*s.x+.14*x,startZ=.52*last[2]+.34*s.z+.14*z
      const path=[point(startX,base+165,startZ,width*1.11),
        point(.78*startX+.22*x,base+96,.78*startZ+.22*z,width),
        point(.5*startX+.5*x,base+58,.5*startZ+.5*z,width*.9),
        point(.7*startX+.3*x,base+20,.7*startZ+.3*z,width*.82),
        point(startX,base-23,startZ,width*.78)]
      const water=point(x,base-3,z,.7),branch=[point(...path[1].slice(0,3),width*.91)]
      for(let j=1;j<6;j++){
        const u=j/6,a=theta+1.4,curve=sin(u*PI)*(16+10*sin(u*7.))
        branch.push(point(path[1][0]*(1-u)+u*x+cos(a)*curve,base+96*(1-u)+6*sin(7*u),
          path[1][2]*(1-u)+u*z+sin(a)*curve,max(.54,width*.91*(1-u*.79))))
      }
      branch.push(water)
      if(path.every((p,i)=>safe(o,i?path[i-1]:last,p))&&branch.slice(1).every((p,i)=>safe(o,branch[i],p)))
        best={path,merit,branch}
    }
    if(!best)break
    const join=tap.length+1
    tap.push(...best.path)
    const stem=write('feeder',best.branch,main,join)
    // Smaller uptake forks split toward separate wet pockets on the same level.
    const [X,,Z]=best.branch.at(-1)
    let forks=0
    for(const pool of poolSites.sort((a,b)=>b.merit-a.merit)){
      const distance=hypot(X-pool.x,Z-pool.z)
      if(distance<11||distance>66)continue
      const node=2+forks
      const [u,v,w,r]=best.branch[node]
      const fork=[point(u,v,w,r*.61)]
      for(let i=1;i<=5;i++){
        const t=i/5,d=sin(t*PI)
        const p=point(u+(pool.x-u)*t+d*8*cos(i+layer),v+(base-3-v)*t+d*6*sin(layer+i*.6),
          w+(pool.z-w)*t+d*8*sin(i+layer),.26+r*.52*(1-t))
        if(!safe(o,fork.at(-1),p))break
        fork.push(p)
      }
      if(fork.length!==6)continue
      write('uptake',fork,stem,node)
      if(++forks===3)break
    }
  }
  // Bury the tip in the layer below the last pool.
  const p=tap.at(-1),end=point(p[0],p[1]-51,p[2],.28)
  if(safe(o,p,end))tap.push(end)
}

export function rootNetwork({FungalOcean:o,job},config){
  validateRoot(config)
  if(o?.schema!=='FungalOcean/3'||o.seed!==job.seed)throw Error('Root requires the matching FungalOcean/3 field')
  const roots={schema:'Root/2',seed:o.seed,centre:o.centre,datum:o.datum,trees:[],paths:[]}
  if(o.maturity===0||o.supply===0)return roots
  const {cell,spacing}=config
  const [x,z]=o.centre,half=768
  const sites=new Map()
  function get(i,k){
    const key=i+'/'+k
    if(!sites.has(key))sites.set(key,site(o,config,i,k))
    return sites.get(key)
  }
  // Sample neighbours outside this patch too, so no seam can change a winner.
  for(let i=floor((x-half)/cell);i<=floor((x+half)/cell);i++)
  for(let k=floor((z-half)/cell);k<=floor((z+half)/cell);k++){
    const candidate=get(i,k)
    if(!candidate||candidate.x<x-half||candidate.x>=x+half||candidate.z<z-half||candidate.z>=z+half)continue
    let wins=true
    for(let u=i-1;u<=i+1;u++)for(let v=k-1;v<=k+1;v++){
      const rival=get(u,v)
      if(!rival||rival===candidate||distance(rival,candidate)>=spacing)continue
      if(rival.score>candidate.score||rival.score===candidate.score&&rival.id<candidate.id)wins=false
    }
    if(wins)grow(o,config,candidate,roots)
  }
  return roots
}
