import {oceanPage} from './ocean-view.mjs'
import {oceanPatch,bakeVolume} from './ocean.mjs'
import {trunkLine,trunkAt} from '../source/src/living/trunk-time.js'
import {names,unpack,anatomy} from '../source/src/living/planet-history.js'
import {frame} from './wood.mjs'
export function renderHistory(saved,assets){
 const {FungalOcean:ocean,Trunk:stand,Root:roots}=assets
 const rows=unpack(saved),step=saved.step
 const [x,z]=ocean.centre
 const selected=stand.trees.slice().sort((a,b)=>Math.hypot(a.socket[0]-x,a.socket[2]-z)-Math.hypot(b.socket[0]-x,b.socket[2]-z)).slice(0,saved.count)
 const ids=new Set(selected.map(t=>t.host))
 const local={...roots,trees:roots.trees.filter(t=>ids.has(t.id)),paths:roots.paths.filter(t=>ids.has(t.host))}
 const make=(label,year,trees,note)=>({label,year,trees,note})
 const form=(t,i,age)=>{
   const r=rows[i],section=anatomy(r,age)
   const state=trunkAt(t,t.mature)
   state.growth=section.height/r.height
   const path=trunkLine(t,state).map(([x,y,z,w],j)=>[x,y,z,w,0,0,section.stress*(1-j/t.axis.length)])
   return {id:t.id,phase:t.phase,direction:t.direction,height:section.height,path}
 }
 const first=selected[0],r=rows[0]
 const living=make('Mature',Math.round(first.mature),selected.map((t,i)=>form(t,i,1)),
   Math.round(r.height)+' m tall  /  '+anatomy(r,1).heart.toFixed(1)+' m heartwood radius')
 const frames=[make('Young',12,selected.map((t,i)=>form(t,i,.086)),'Early growth'),living]
 const down=frame(assets.WoodDecay,'Rot')
 down.trees=down.trees.filter(t=>selected.some(s=>s.id===t.id))
 down.note='Moisture and mycelium'
 const after=frame(assets.WoodRenewal,'Renewal')
 after.trees=after.trees.filter(t=>selected.some(s=>t.id===s.id||t.id.startsWith(s.id+'/')))
 after.note='Retained material supports new bare growth'
 frames.push(down,after)
 let camera=[r.x-x+254,178,r.z-z+482,-.485,.212],start=1
 if(step>=2){
   const trees=selected.flatMap((t,i)=>{
     const row=rows[i],whole=form(t,i,1)
     const h=whole.height*(.36+.42*(1-row.disease))
     const path=whole.path.slice(0,Math.max(4,Math.round(whole.path.length*h/whole.height))).map((p,j,a)=>{
       const opening=Math.max(.04,1-Math.abs(j/a.length-.31)*2.6)
       return [...p.slice(0,4),row.rot*(.8+.2*Math.sin(j*.7)),2+row.bark*(.35+.8*opening),row.stress]
     })
     const shell={...whole,path,height:h}
     const core={...shell,path:path.map(p=>[...p.slice(0,3),p[3]*row.hollow,0,4+row.rot,0])}
     return [shell,core]
   })
   frames.splice(2,0,make('Hollows',280,trees,'Hollow cores  /  infected bark and exposed fibres'))
   camera=[r.x-x+49,125,r.z-z+115,-.36,.04]
   start=2
 }
 if(step>=3){
   const c=frame(assets.WoodCollapse,'Collapse')
   const bodies=new Map(down.trees.map(t=>[t.id,t]))
   const erosion=assets.WoodCollapse.erosion
   c.motion=assets.WoodCollapse.history.map(h=>h.poses.map(([id,start,n,a,b,y,z])=>{
     const t=bodies.get(id),src=t.path.slice(start,start+n+1)
     const path=src.map((p,i)=>{
       const curve=p[1]-src[0][1]*(1-i/n)-src[n][1]*i/n
       return [p[0],curve+a+(b-a)*i/n,p[2],p[3]*(1-erosion*p[5]),...p.slice(4),curve+y+(z-y)*i/n]
     })
     return {...t,path,height:t.height*n/(t.path.length-1)}
   }))
   frames.splice(frames.length-1,0,c)
   start=frames.indexOf(c)
   camera=[235,246,-176,.82,-.43]
 }
 if(step>=4){
   const mat=weave(assets,rows)
   frames.splice(frames.length-1,0,make('Biomass',assets.WoodRenewal.year,mat,
      'Compressed deadwood  /  fungal bridges and hollows'))
   start=frames.length-2
   camera=[280,127,-234,.87,-.26]
 }
 if(step>=5){
   const young=frame(assets.WoodRenewal,'Recruitment').trees.filter(t=>t.root)
   const stems=assets.WoodRenewal.stems
   const strongest=stems.slice().sort((a,b)=>b.height-a.height)[0]
   const [a,b,c]=strongest.path[0]
   const h=strongest.height
   const focus=make('Recruitment',assets.WoodRenewal.year,frames.at(-2).trees.concat(young),
      stems.length+' bare stems  /  roots secured to fallen timber')
   focus.grow=true
   frames[frames.length-1]=focus
   camera=[a-x+1.24*h,b-ocean.datum+h*.81,c-z+1.77*h,-.61,-.201]
   start=frames.length-1
 }
 if(step>=6){
   const cohort=descendants(assets,rows,saved.generations)
   const mat=frames.find(f=>f.label==='Biomass').trees
   frames.push(make('Inheritance',saved.stats.years,mat.concat(cohort),'Inherited growth on the original host beds'))
   start=frames.length-1
   camera=[171,119,-132,.79,.018]
 }
 if(step>=7){
   const grove=frames.at(-1)
   const held=grove.trees.filter(t=>t.id.includes('/generation/'))
   const buttresses=held.flatMap(t=>Array.from({length:5},(_,k)=>{
      const [a,b,c,w]=t.path[0],phase=t.phase+k*1.256637
      const path=Array.from({length:10},(_,j)=>{
        const u=j/9,d=w*(.28+u*1.25)
        return [a+d*Math.cos(phase+u*.34),b+w*(2.36*(1-u)**2-.34*u),c+d*Math.sin(phase+u*.34),
          w*(.42-.28*u),.21+u*.44,-1,0]
      })
      return {id:t.id+'/anchor/'+k,path,root:true,height:3*w,direction:phase,phase}
   }))
   frames.push(make('Competition',saved.stats.years,grove.trees.concat(buttresses),
      saved.stats.migrations+' seed transfers  /  '+saved.stats.regrowing+' successor sites'))
   start=frames.length-1
   camera=[320,102,-238,.75,.092]
 }
 // Further stops extend this same field view.
 const patch=oceanPatch(ocean)
 const volume=bakeVolume(ocean,patch.half)
 const book={frames,camera,start,source:saved.digest}
 const html=oceanPage({trunks:{...stand,book},parent:{roots:local,parent:{ocean}}},{...patch,volume})
 return html.replace('The fallen grove',names[step-1]).replace('03 &nbsp; / &nbsp; ACROSS THE CANOPY',String(step).padStart(2,'0')+' &nbsp; / &nbsp; ACROSS THE CANOPY')
    .replace('Trunks | Across the Canopy','Planetary forest | Across the Canopy').replace('>Crossing<','>Field<')
}

// Suspend fungal bundles between the nearest viable deadwood beds. Each
// endpoint is sampled from a real surface in the settled pile.
function weave(assets,rows){
 const hosts=assets.Trunk.trees.slice().sort((a,b)=>{
   const [x,z]=assets.FungalOcean.centre
   const d=p=>Math.hypot(p.socket[0]-x,p.socket[2]-z)
   return d(a)-d(b)
 })
 const logs=frame(assets.WoodRenewal,'Mat').trees.filter(t=>!t.root)
 const beds=new Map(assets.WoodRenewal.beds.map(b=>[b.id,b]))
 const bodies=new Map(assets.WoodRenewal.logs.map(l=>[l.id,l]))
 const fibres=[]
 logs.forEach((t,i)=>{
   const b=beds.get(t.id)
   const r=rows[Math.max(0,hosts.findIndex(h=>h.id===bodies.get(t.id).origin))]
   for(const p of t.path){p[4]=Math.min(1,p[4]+.47+.35*r.compact)}
   const a=b.p
   let best=54,tip
   for(const u of logs){
     if(u===t)continue
     const q=beds.get(u.id).p
     const d=Math.hypot(a[0]-q[0],a[1]-q[1],a[2]-q[2])
     if(d>8&&d<best){best=d;tip=q}
   }
   if(!tip||r.links===0) return
   for(let k=0;k<3;k++){
     const path=Array.from({length:10},(_,j)=>{
       const u=j/9,w=Math.sin(Math.PI*u)
       const [x,y,z]=[0,1,2].map(m=>a[m]+u*(tip[m]-a[m]))
       return [x+w*3*Math.cos(i+k),y-w*best*(.14+.06*k)-.5,z+w*3*Math.sin(i+k),
         (.64+r.compact)*(1.7-.92*w)*(1-.18*k),1,.44,.01]
     })
     fibres.push({path,start:path[0],phase:i+k,id:t.id+'/cord/'+k,root:true,height:best,direction:i})
   }
 })
 return logs.concat(fibres)
}

// Rebuild close detail at a host socket. Far history never stores vertices.
function descendants(assets,rows,g){
 const [cx,cz]=assets.FungalOcean.centre
 const sorted=assets.Trunk.trees.slice().sort((a,b)=>{
   const d=p=>Math.hypot(p.socket[0]-cx,p.socket[2]-cz)
   return d(a)-d(b)
 })
 const logs=assets.WoodRenewal.logs
 return rows.slice(0,sorted.length).flatMap((r,i)=>{
   const hosts=logs.filter(l=>l.origin===sorted[i].id).sort((a,b)=>b.sections.length-a.sections.length)
   if(!hosts.length)return []
   const log=hosts[0]
   const [x,y,z,w]=log.points[Math.floor(log.points.length*.55)]
   const phase=log.phase+g*.107
   const h=Math.max(13,r.height*(r.young ? .92 : .53))
   const a=Math.min(w*.81,Math.max(.8,r.radius*.78))
   const path=Array.from({length:21},(_,j)=>{
      const t=j/20,d=t*(h*.053+r.wind*13)
      return [x+d*Math.cos(phase)+Math.sin(7*t)*t*a,y+.72*w+t*h,z+d*Math.sin(phase),a*(1-.82*t+.51*Math.exp(-18*t)),
        r.rot*.34*(1-t),r.young?0:.65,r.stress]
   })
   return [{id:log.id+'/generation/'+g,root:true,path,phase,direction:phase,height:h}]
 })
}
