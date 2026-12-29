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
 // Further stops extend this same field view.
 const patch=oceanPatch(ocean)
 const volume=bakeVolume(ocean,patch.half)
 const book={frames,camera,start,source:saved.digest}
 const html=oceanPage({trunks:{...stand,book},parent:{roots:local,parent:{ocean}}},{...patch,volume})
 return html.replace('The fallen grove',names[step-1]).replace('03 &nbsp; / &nbsp; ACROSS THE CANOPY',String(step).padStart(2,'0')+' &nbsp; / &nbsp; ACROSS THE CANOPY')
    .replace('Trunks | Across the Canopy','Planetary forest | Across the Canopy').replace('>Crossing<','>Field<')
}
