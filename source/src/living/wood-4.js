import {bounds,unit,sum,solve,interp} from './wood-1.js'
import {settlePile} from './pile.js'
import {planet,partitionFallen,rootingSoil} from './planet.js'
import {drainDistance} from './root-network.js'
import {column,resources} from './fungal-ocean.js'
import {hash} from '../regions/spatial-noise.js'

export const checkWoodRenewal=c=>bounds(c,{years:[0,150],retention:[0,1],spacing:[20,200],height:[10,160]})
const {min,max,sin,cos,PI,hypot}=Math

// Check against surviving stems above the pocket. Competing seedlings cannot
// draw on a second copy of either the light or the retained substrate.
function sky(p,logs,owner){
  let light=1
  for(const l of logs)if(l!==owner)for(const [x,y,z,r] of l.points){
    if(y+r<=p[1]+2)continue
    light=min(light,unit((hypot(x-p[0],z-p[2])-r-4)/32))
  }
  return light
}
function bed(l,o,host,logs,cfg){
  let best=null
  const returned=sum(l.sections,v=>v.loss)
  for(let i=0;i<l.sections.length;i++){
    const p=interp(l.points,i+.5),[x,y,z,r]=p
    p[1]+=r
    const s=l.sections[i],c=column(o,x,z),flow=resources(o,x,z)
    const stability=unit(.98-.5*s.ratio+.1*s.tie)
    const trap=unit(.38+.46*s.rot+.25*s.wet-.21*hypot(flow.vx,flow.vz))
    const cover=unit(.5*s.cover+.5*s.tie)
    const stock=partitionFallen(returned,stability,cover,s.wet,c.heat,cfg.retention*trap,cfg.years)
    const nutrient=unit(.52*flow.food+.48*host.habitat.food)
    const supply=unit((.26+nutrient)*min(1,stock.soil/(.1*returned||1)))
    const soil=rootingSoil(.74*s.wet,{supply,soil:stock.soil/(returned||1)},trap)
    const light=sky(p,logs,l)
    const score=stability*soil*supply*light*(.78+.22*unit(r/10))
    if(!best||best.score<score)best={id:l.id,returned,stock,score,supply,soil,wet:s.wet,light,stability,p,i}
  }
  return best
}

// A seedling draws from a single patch of retained matter. Downward holdfasts
// wrap the host. No crown, branches or leaves are part of this inspection.
function seedling(l,b,cfg,o){
  const origin=interp(l.points,b.i+.5)
  const [x,y,z,r]=origin
  const phase=hash(o.seed,Math.round(x),b.i,Math.round(z))*2*PI
  const vigour=unit(Math.sqrt(b.score)*1.9)
  const age=unit((cfg.years-3)/30)
  let h=cfg.height*(.48+.52*vigour)*age*(.8+.2*cos(phase))
  let radius=min(h*.055,r*.39)
  const cost=()=>PI*radius**2*h*245
  const limit=min(b.stock.soil*.38,sum(l.sections,v=>v.dry)*.045)
  const scale=min(1,Math.cbrt(limit/(cost()||1)))
  h*=scale;radius*=scale
  if(h<3)return null
  const path=[]
  for(let k=0;k<=14;k++){
    const t=k/14,wobble=sin(phase+5*t)*t*radius
    path.push([x+wobble+cos(phase)*t*h*.094,y+.72*r+h*t,z+sin(phase)*t*h*.075,
      radius*(1-.87*t+.37*Math.exp(-t*13))])
  }
  const roots=[]
  for(let j=0;j<6;j++){
    const a=phase+j*PI/3
    const root=[]
    for(let k=0;k<=7;k++){
      const t=k/7,d=.5+radius*1.6*t
      root.push([x+cos(a)*d,y+r*(1.13-.54*t*t)+radius*(1-t)*1.4,z+sin(a)*d,radius*(.47-.39*t)])
    }
    roots.push(root)
  }
  return {id:l.id+'/seed/'+b.i,parent:l.id,origin:l.origin,station:b.i+.5,phase,path,roots,mass:cost(),height:h}
}
export function WoodRenewal({WoodCollapse:base,FungalOcean:o,Root},cfg){
  checkWoodRenewal(cfg)
  const hosts=new Map(Root.trees.map(t=>[t.id,t]))
  const logs=structuredClone(base.logs)
  const byId=new Map(logs.map(l=>[l.id,l]))
  const beds=logs.map(l=>bed(l,o,hosts.get(l.host),logs,cfg)).sort((a,b)=>b.score-a.score||(a.id<b.id?-1:a.id>b.id?1:0))
  const taken=[]
  for(const b of beds){
    const l=byId.get(b.id)
    b.spent=0
    b.reason=l.debris||l.sections.length<5?'debris':
      b.supply<planet.nursery.rootSupply||b.soil<planet.nursery.minimumSoil?'nutrients':
      b.wet<.18?'dry':b.light<.14?'shade':b.stability<.38?'unstable':
      drainDistance(o,...b.p.slice(0,3))<80?'shaft':
      taken.some(v=>hypot(v.p[0]-b.p[0],v.p[2]-b.p[2])<cfg.spacing)?'competition':''
    if(b.reason)continue
    const tree=seedling(l,b,cfg,o)
    if(!tree){b.reason='small';continue}
    b.spent=tree.mass
    l.sections[b.i].guest=tree.mass
    taken.push(b)
  }
  // Resolve new bearing loads. If a host or a lower support fails under
  // added load, reject only its dependents and solve again without them.
  const cache=new Map()
  let balance
  for(;;){
    settlePile(logs,o,base.cfg,cache)
    balance=solve(logs,base.cfg)
    const weak=new Set()
    for(const l of logs)if(l.sections.some(v=>v.ratio>1)||l.seats.some(v=>weak.has(v.on)))weak.add(l.id)
    const failed=taken.filter(b=>!b.reason&&weak.has(b.id))
    if(!failed.length)break
    for(const b of failed){b.reason='overload';b.spent=0;byId.get(b.id).sections[b.i].guest=0}
  }
  const stems=taken.filter(b=>!b.reason).map(b=>seedling(byId.get(b.id),b,cfg,o))
  const account={returned:sum(beds,b=>b.returned),seedlings:sum(stems,t=>t.mass)}
  for(const key of ['hardened','soil','lost','litter'])account[key]=sum(beds,b=>b.stock[key])
  account.soil-=account.seedlings
  const error=account.returned-account.hardened-account.soil-account.lost-account.litter-account.seedlings
  if(account.soil<0||Math.abs(error)>1e-5*max(1,account.returned))throw Error('Deadwood material drift')
  return {schema:'WoodRenewal/1',seed:base.seed,year:base.year+cfg.years,logs,beds,stems,
    note:stems.length+' new stems  /  '+beds.length+' pockets examined',
    summary:{...balance,...account,stems:stems.length,beds:beds.length,sections:base.summary.sections,
      unstable:logs.filter(l=>l.unbalanced>1e-5).length}}
}
