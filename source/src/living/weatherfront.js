import {alarm,cityWind} from './metro.js';
import {rimwatch,anchors,axis} from './rimwatch.js';
import spec from '../../data/expedition.json' with {type:'json'};
import {makeConfig,siteAt} from '../regions/atlas.js';
import {structure} from '../regions/structure.js';
import {unit} from './planet.js';
import {boundary} from './rimwatch.js';

// Small, serializable outputs. WorldBuild and browser boot use these providers.
// Neither path bakes mesh data for unvisited bands.
export function skywell({Planet,PlanetHistory}){
  if(PlanetHistory&&(PlanetHistory.history?.hash!==Planet.history.hash||PlanetHistory.history.seed!==Planet.recipe.seed))throw Error('Mixed forest history');
  const {seed}=Planet.recipe,w=rimwatch(seed);
  const market=siteAt(makeConfig(seed,Planet.recipe),0,0,0);
  const host=structure(market)[0];
  if(!host||!Planet.wells.some(a=>a.i+','+a.k===w.id))throw Error('Missing Rimwatch or market host');
  const socket=host.path.reduce((a,b)=>Math.abs(b[1])<Math.abs(a[1])?b:a);
  return {history:Planet.history,well:w,rooms:anchors(w),market:{site:market.id,tree:host.id,
    pin:[market.x+socket[0],market.y+socket[1],market.z+socket[2]],at:[market.x,market.y,market.z+5]}};
}

const winds=new WeakMap();
export function windPlan(w){
  if(!winds.has(w))winds.set(w,Object.freeze({well:w.id,seed:w.seed,
    lift:2.2+2*w.support,eddy:.6+w.regrowth,throat:105,thermal:5+w.regrowth*3}));
  return winds.get(w);
}
export function wind({Skywell,Transit}){
  const base=windPlan(Skywell.well);
  if(!Transit)return base;
  if(Transit.seed!==base.seed||Transit.history!==Skywell.history.hash)throw Error('Wrong capital history');
  return {...base,city:Transit};
}
export function fire({Skywell,Wind}){
  const {well,rooms}=Skywell;
  if(well.seed!==Wind.seed)throw Error('Mismatched Skywell wind');
  return {id:'fire/'+well.world+'/'+well.id,seed:well.seed,from:rooms.from,
    ...spec.fire,...(Wind.city?{fronts:alarm(well,Wind.city)}:{}),ignitions:rooms.decks.map(({id,at},i)=>({id,at,
      start:spec.fire.ignition+i*spec.fire.interval+Math.abs(at[0]-rooms.from[0])/Wind.thermal}))};
}

// Continuous geometry-driven modifier for the existing Monarch wind sample.
// Work is bounded by the nearest two stem axes, independent of draw distance.
export function rimWind(w,x,y,z,t,air,plan=windPlan(w),seconds=0){
  const X=x-w.x,Z=z-w.z,r=Math.hypot(X,Z);
  if(r>w.maxReach||r<1||y<w.bottom-120||y>w.top+400)return air;
  const edge=boundary(w,x,y,z),gap=r-edge;
  const blend=unit((y-w.bottom+120)/120)*unit((w.top+400-y)/200)*unit(1-Math.abs(gap-45)/260);
  if(!blend)return air;
  const n=Math.atan2(X,Z)*w.stems/(2*Math.PI)+w.stems;
  let lee=0;
  for(const index of [Math.floor(n),Math.ceil(n)]){
    const [u,,v,size]=axis(w,index%w.stems,y);
    lee=Math.max(lee,unit(1-Math.hypot(x-u,z-v)/(size*3)));
  }
  const eddy=Math.sin(w.phase+y*.038+t*.82+X*.021)*plan.eddy;
  const plume=unit(1-Math.abs(gap)/plan.throat);
  const drift=blend*(.75+eddy)*(1-lee);
  const district=plan.city?cityWind(w,plan.city,x,y,z,seconds):null;
  const speed=(1-.54*blend*lee)*(1-.46*(district?.shelter??0));
  return {x:air.x*speed+drift*Z/r,z:air.z*speed-drift*X/r,
    y:air.y+(district?.heat??0)+blend*(plume*plan.lift+eddy-1.3*lee)};
}
