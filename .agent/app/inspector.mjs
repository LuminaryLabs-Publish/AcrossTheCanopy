import {axis} from '../../source/src/living/rimwatch.js'
import {makeConfig,siteAt} from '../../source/src/regions/atlas.js'
import {currentRecipe} from '../../source/src/living/foundations.js'
import {newBook,validBook,workshopState,visitor} from '../../source/src/regions/trade.js'
const unique=list=>new Set(list).size===list.length
const point=v=>v.length===3&&v.every(Number.isFinite)
export function structure(d,c,checkpoint){
  if(d.tree&&!d.well){
    if(!['TreeBlueprint','Vegetation','TreeSection'].includes(checkpoint.stage))throw Error('Incomplete world evidence')
    const {checks,...metrics}=d.tree
    return {metrics,checks:{...checks,site:d.tree.site===checkpoint.recipe.address.join(':'),coverage:d.tree.axes>0}}
  }
  const {well:w,sections,decks,market,hosts}=d
  const bad=decks.filter(({tree,pin,at})=>!(Number.isInteger(tree)&&tree>=0&&tree<w.stems&&point(at)&&
    pin.length===4&&axis(w,tree,at[1]).every((v,i)=>Math.abs(v-pin[i])<1e-5)))
  return {metrics:{site:d.site,sections:sections.length,decks:decks.length,broken:bad.slice(0,3).map(x=>x.id)},
    checks:{...d.tree?.checks,history:w.world===checkpoint.recipe.seed&&d.history.hash===checkpoint.history?.hash,
      units:d.scale==='metres'&&w.top-w.bottom===w.sections*w.height,
      well:d.forest.well===d.settlement&&d.settlement===w.id&&d.forest.stems===w.stems,
      market:!!market.tree&&point(market.pin)&&point(market.at),
      supports:!bad.length&&decks.length>=c.minDecks&&unique(decks.map(x=>x.id)),
      sections:sections.length>0&&unique(sections.map(x=>x[0]))&&sections.every(([,owner,r])=>hosts.includes(owner)&&r>0)}}
}
export function ecology(d,c,checkpoint){
  const roots=new Set(d.roots.map(t=>t.id))
  const unsupported=d.trees.filter(t=>!roots.has(t.host)||!(t.contacts>0&&t.capacity>0&&t.height>0))
  return {metrics:{roots:roots.size,trunks:d.trees.length,unsupported:unsupported.slice(0,3).map(t=>t.id)},
    checks:{lineage:d.seed===checkpoint.recipe.seed&&d.trees.length>=c.minTrees&&!unsupported.length,
      identities:roots.size===d.roots.length&&unique(d.trees.map(t=>t.id)),
      habitat:d.roots.every(t=>point(t.at)&&['food','water','heat','support'].every(k=>Number.isFinite(t.habitat[k])&&t.habitat[k]>=0)),
      population:!d.hosts||unique(d.hosts)&&d.hosts.length===d.treesInStand}}
}
export function economy(d,c,{recipe:r}){
  const site=siteAt(makeConfig(r.seed,currentRecipe),...r.address)
  const book=newBook(), {v}=workshopState(book,site)
  const actions=visitor(book,site).actions.map(a=>a.verb)
  return {metrics:{town:d.town,people:d.people,harvest:d.harvest,demand:d.demand,goods:v.goods,wants:v.wants,actions:actions.length},
    checks:{population:Number.isInteger(d.people)&&d.people>=0&&d.landing===d.occupied&&
      (!d.town||d.people>0&&d.crew===Math.min(4,d.people)),
      seasonalSupply:!!d.season&&d.harvest===d.supply&&Number.isFinite(d.supply)&&d.supply>=0&&d.demand>=0,
      trade:!!v.goods&&!!v.wants&&actions.length>0&&unique(actions),
      persistence:validBook(JSON.parse(JSON.stringify(book)))===true}}
}
