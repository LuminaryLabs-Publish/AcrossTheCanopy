import {interp,sum,volume} from './wood-1.js'
import {matSurface} from './fungal-ocean.js'
import {floorAt} from './trunk.js'

// Each beam has two degrees of freedom, vertical offset and pitch across
// its projected span. A row requires beam height >= a bed or another beam.
// The dual reaction at each active row is the supported vertical load.
function dot(r,v){
  return v[r.i]+r.x*v[r.i+1]-(r.j<0?0:v[r.j]+r.u*v[r.j+1])
}
function swap(inverse,k,r){
  const v=inverse[k],pivot=dot(r,v)
  if(Math.abs(pivot)<1e-10)throw Error('Degenerate bearing')
  for(let j=0;j<v.length;j++)v[j]/=pivot
  for(const col of inverse){
    if(col===v)continue
    const scale=dot(r,col)
    if(scale)for(let j=0;j<v.length;j++)col[j]-=scale*v[j]
  }
}
export function envelope(rows,pos,i,at){
  // Drop weaker constraints at the same station for this initial pose.
  const highest=[]
  for(const r of rows){
    r.base=r.b-dot(r,pos)
    if(highest.at(-1)?.at===r.at){
      if(highest.at(-1).base<r.base)highest[highest.length-1]=r
    }else highest.push(r)
  }
  const hull=[]
  const slope=(a,b)=>(b.base-a.base)/(b.x-a.x)
  for(const r of highest){
    while(hull.length>1&&slope(hull.at(-2),hull.at(-1))<=slope(hull.at(-1),r))hull.pop()
    hull.push(r)
  }
  let k=1
  while(k<hull.length-1&&hull[k].at<at)k++
  const a=hull[k-1],b=hull[k]
  pos[i+1]=slope(a,b)
  pos[i]=a.base-pos[i+1]*a.x
  return [a,b]
}
export function settlePile(logs,ocean,cfg,cache){
  if(!logs.length)return
  const count=logs.length*2
  const pos=new Float64Array(count),weight=new Float64Array(count)
  const rows=[],active=[],index=new Map(),older=[]
  for(const [k,l] of logs.entries()){
    const i=2*k,p=l.points,n=l.sections.length
    index.set(l.id,i)
    const mass=sum(l.sections,v=>v.dry+v.water+(v.guest??0))
    const centre=sum(l.sections.map((v,j)=>(v.dry+v.water+(v.guest??0))*(j+.5)))/mass
    const rho=mass/p.slice(1).reduce((s,v,j)=>s+volume(p[j],v),0)
    weight[i]=mass*cfg.gravity/1e6
    weight[i+1]=weight[i]*centre/n
    const local=[],other=older.filter(v=>v.origin!==l.origin)
    for(let a=0;a<=n*8;a++){
      const at=a/8,[x,y,z,r]=interp(p,at)
      const key=x+','+z
      if(!cache.has(key))cache.set(key,matSurface(ocean,x,z))
      const mat=cache.get(key)
      const bed=mat??(ocean.datum-2*r*Math.min(1,rho/1000))
      local.push({i,at,x:at/n,j:-1,b:bed+r-y,on:mat===null?'water':'mat'})
      floorAt(ocean,x,z,r,other,mat,(on,target,h)=>{
        const j=index.get(on)
        local.push({i,at,x:at/n,j,u:target/logs[j/2].sections.length,b:h-y,on,target})
      })
    }
    active.push(...envelope(local,pos,i,centre))
    for(const r of local)rows.push(r)
    const low=j=>Math.min(...p.map(q=>q[j]-q[3])),high=j=>Math.max(...p.map(q=>q[j]+q[3]))
    l.bounds=[low(0),low(2),high(0),high(2)]
    older.push(l)
    l.contacts=[]
  }
  // Start from a feasible bottom-up stack. Release a tensile bearing,
  // move to the first new contact and repeat until all reactions push up.
  const inv=Array.from({length:count},(_,i)=>{const v=new Float64Array(count);v[i]=1;return v})
  for(const [i,r] of active.entries())swap(inv,i,r)
  const set=new Set(active)
  for(let step=0;;step++){
    if(step>count*10)throw Error('Unsettled pile')
    let leave=-1,min=-1e-7
    for(let i=0;i<count;i++){
      let f=0
      for(let j=0;j<count;j++)f+=weight[j]*inv[i][j]
      active[i].force=f
      if(f<min){min=f;leave=i}
    }
    if(leave<0)break
    const d=inv[leave]
    let distance=Infinity,hit
    for(const r of rows){
      const speed=dot(r,d)
      if(speed>=-1e-9||set.has(r))continue
      const travel=Math.max(0,dot(r,pos)-r.b)/-speed
      if(travel<distance){distance=travel;hit=r}
    }
    if(!hit)throw Error('No bearing in direction of fall')
    for(let j=0;j<count;j++)pos[j]+=distance*d[j]
    set.delete(active[leave]);set.add(hit);active[leave]=hit
    swap(inv,leave,hit)
  }
  for(const r of rows)if(dot(r,pos)<r.b-1e-5)throw Error('Penetration at '+r.at)
  for(const r of active){
    const {at,on,target}=r
    logs[r.i/2].contacts.push({at,on,force:Math.max(0,r.force),...(r.j<0?{}:{target})})
  }
  for(const [k,l] of logs.entries()){
    for(const [j,p] of l.points.entries())p[1]+=pos[2*k]+pos[2*k+1]*j/l.sections.length
  }
}
