// Regional cartography owns addresses. This planner assigns independent,
// irregular, connected towns to suitable groves without changing forest seeds.
import { siteAt, STEP, HEIGHT } from './atlas.js';
import { gyroid } from './gyroid.js';

// Class, horizontal pitch, vertical pitch, maximum reach, maximum descent,
// building range, census range, local type range. Lengths here are grove counts.
export const classes = [
  ['Homestead',3,4,0,1,2,8,3,20,2,6],
  ['Outpost',15,19,1,1,8,25,15,80,5,15],
  ['Hamlet',28,37,2,2,25,80,80,300,12,35],
  ['Village',48,70,3,4,80,250,300,1200,30,75],
  ['Town',84,134,4,7,250,800,1200,5000,60,150],
  ['City',214,320,7,11,800,3000,5000,25000,120,250],
  ['Metropolis',347,495,14,17,3000,12000,25000,100000,200,400],
  ['Capital',584,868,23,23,12000,30000,100000,220000,300,500],
];
export const districts = [
  'Bell Market','Sailwrights','The Hanging Rows','Archivists’ Walk','Sun Gardens',
  'Brass Exchange','South Freight','Spindle Court','The Glassworks','Lantern Mile',
  'Cable Yards','Rain Cisterns','Spore Terraces','Old Anchorage',
];
// Economic specialty, land use and civic history affect different systems.
// A city may be technically sophisticated at any level of wealth.
const trades=['Orchard','Sailmaking','Freight','Seed','Timber','Foundry','Clockwork','Silk','Hospitality','Storage',
  'Garden','Fungal','Windpower','Water','Cable','Flight','Signal','Medicine','Scholar','Survey'];
const forms=['Spine','Terraces','Crossing','Arcades','Hanging courts'];
const eras=['Chartered','Resettled','Restored','Ancestral','Frontier'];
export const cultures=eras.flatMap((era,age)=>forms.flatMap((form,shape)=>trades.map((trade,craft)=>({
  name:[era,trade,form].join(' '),age,shape,craft,
}))));
export const discoveries = [
  ['Abandoned village','Read the evacuation list','The last family left by cargo sling. Their names are etched under the railing.','cord'],
  ['Broken freight line','Salvage a pulley','Fresh wear on the sheave points to a bypass above the break.','hinge'],
  ['Hollow elder','Search the inner bark','Three generations carved their return routes into the cambium.','timber'],
  ['Traveling trader','Exchange route notes','A traveling weaver shows you a sail stitch that holds in rain.','cloth'],
  ['Survey camp','Open the field journal','The surveyor circled a warm current beside an uncharted grove.','resin'],
  ['Fallen capital','Recover the bell register','The same names appear on the brass rolls above and below the fall.','brass'],
  ['Hidden monastery','Learn a binding','The keeper braids one strand backward to keep a loaded knot from slipping.','cord'],
  ['Wing migration','Trace the flock','The birds spiral under the light, following the lift along the rim.','cloth'],
  ['Fungal vault','Collect luminous sap','A film of cold light clings to the bottle.','resin'],
  ['Forgotten gearworks','Study the ratchet','A tiny spring beneath each tooth kept the hoist from reversing.','hinge'],
  ['Watch lantern','Align the mirror','A line of distant beacons answers your flash.','brass'],
  ['Storm refuge','Secure the shutters','You find a cache of split beams above the storm line.','timber'],
];

export function hash(...values) {
  let n = 0x679ac32d;
  for (const v of values) {
    n = Math.imul(n ^ v, 0x7feb352d);
    n = Math.imul(n ^ (n >>> 15), 0x846ca68b);
  }
  return (n ^ (n >>> 16)) >>> 0;
}
const memo = new WeakMap();
function cached(map,key,make,limit=2048) {
  if (map.has(key)) return map.get(key);
  const value = make();
  if (map.size >= limit) map.delete(map.keys().next().value);
  map.set(key,value);
  return value;
}
function state(cfg) {
  if (!memo.has(cfg)) memo.set(cfg,{seeds:new Map(), plans:new Map(), wards:new Map()});
  return memo.get(cfg);
}
import {placeSuffix} from '../living/landmarks.js';
const starts = 'Ember Reed Willow Ash High Silver Alder Bell Rose Wren Bracken Horn Rain Night Violet Dawn'.split(' ');
const ends = 'reach bank fall wing hollow haven mere wick gate vale weir wood crest watch court ridge'.split(' ');

// One prospective founding per catchment. Jitter and extent stay inside
// the catchment, so a local query needs just one lookup per scale.
function candidate(owner,rank,i,j,k,query=false) {
  const cfg=owner.foundation??owner;
  const [kind,pitch,layers,radius,depth,min,max,lo,hi,few,many] = classes[rank];
  const ox = rank === 5 ? 0 : Math.floor(pitch*.36);
  const oz = rank === 5 ? 0 : Math.floor(pitch*.24);
  const b = Math.floor(-j/layers);
  const shift = rank === 0 ? b % 2 : 0;
  const a = Math.round((i-ox+shift)/pitch), c = Math.round((k-oz-shift)/pitch);
  if(query){
    const bound=radius+2*Math.floor(pitch*.085);
    if(Math.abs(i-a*pitch-ox+shift)>bound||Math.abs(k-c*pitch-oz-shift)>bound||-j-b*layers>depth+Math.floor((layers-depth)*.32))return null;
  }
  const key = [rank,a,b,c].join('/');
  return cached(state(owner).seeds,key,()=>{
    const seed=hash(cfg.seed,cfg.layout,rank,a,b,c);
    const capital = rank===5 && !a && !b && !c;
    let x=a*pitch+ox-shift, z=c*pitch+oz+shift, y=-b*layers;
    if(!capital) {
      // Large stretches of old growth have no transport catchment.
      const field=gyroid(x*1.5,y*.85,z*1.5,cfg.seed);
      if(field < -.30 && rank<5) return null;
      const scatter=Math.floor(pitch*.085);
      x+=seed%(2*scatter+1)-scatter;
      z+=(seed>>>11)%(2*scatter+1)-scatter;
      y-=hash(seed,7)%Math.max(1,Math.floor((layers-depth)*.32));
      // Prefer a sound fork with water, shelter or a clear wind corridor.
      if(scatter) {
        let best=-Infinity, bx=x,bz=z;
        for(let t=0;t<4;t++){
          const u=x+(hash(seed,t,2)%(2*scatter+1)-scatter);
          const v=z+(hash(seed,t,3)%(2*scatter+1)-scatter);
          const host=siteAt(cfg,u,y,v);
          const value=host.age+host.moisture*.45+host.wind*.36+host.gap*.25;
          if(value>best){best=value;bx=u;bz=v;}
        }
        x=bx;z=bz;
      }
    }
    const buildings=capital?1200:min+hash(seed,5)%(max-min+1);
    const population=capital?8000:lo+hash(seed,4)%(hi-lo+1);
    const types=capital?180:Math.min(buildings,few+hash(seed,3)%(many-few+1));
    const name=capital?'Braidwood':starts[seed%16]+ends[(seed>>>8)%16]+(owner.living?' '+placeSuffix(rank,a,b,c):'');
    // Larger homesteads split living quarters and work between two forks.
    const capacity=rank===0 && buildings>=4?Math.ceil(buildings/2):16;
    const blocks=Math.ceil(buildings/capacity);
    const culture=cultures[capital ? 40 : hash(seed,8)%cultures.length];
    return {capacity,culture,...(owner.living?{lineage:true}:{}),id:'town/'+key,seed,rank,kind,name,i:x,j:y,k:z,radius,depth,buildings,population,types,
      capital,age:20+seed%857,districts:Math.min(14,blocks),blocks};
  },8192);
}
function eligible(cfg,town) {
  if(!town) return false;
  if(town.capital) return true;
  for(let r=town.rank+1;r<classes.length;r++) {
    const big=candidate(cfg,r,town.i,town.j,town.k);
    if(!big) continue;
    if(Math.abs(big.i-town.i)<=big.radius+town.radius+1 && Math.abs(big.k-town.k)<=big.radius+town.radius+1 &&
      town.j>=big.j-big.depth-1 && big.j>=town.j-town.depth-1) return false;
  }
  return true;
}

// Anchor an inhabited vertical trunk and horizontal arterial route. Grow
// additional wards from occupied edges in order of local suitability.
export function planTown(owner,town) {
  const cfg=owner.foundation??owner;
  return cached(state(owner).plans,town.id,()=>{
    const cells=new Map(), fringe=new Map(), list=[];
    const address=(x,y,z)=>[town.i+x,town.j+y,town.k+z].join(':');
    function put(x,y,z){
      const id=address(x,y,z);
      if(cells.has(id)||list.length>=town.blocks)return;
      const index=list.length;
      const district=index===0?0:Math.min(town.districts-1,Math.floor(
        Math.min(1,(-y+.22+Math.abs(x-z)*.12)/(town.depth+1))*town.districts));
      const ward={id,index,district,town,offset:index*town.capacity,count:Math.min(town.capacity,town.buildings-index*town.capacity),
        i:town.i+x,j:town.j+y,k:town.k+z};
      list.push(ward); cells.set(id,ward);fringe.delete(id);
      for(const [u,v,w] of [[x-1,y,z],[x+1,y,z],[x,y,z-1],[x,y,z+1],[x,y-1,z],[x,y+1,z]]){
        if(Math.max(Math.abs(u),Math.abs(w))>town.radius||v>0||v< -town.depth)continue;
        const key=address(u,v,w);
        if(cells.has(key)||fringe.has(key))continue;
        const s=siteAt(cfg,town.i+u,town.j+v,town.k+w);
        const {craft,shape}=town.culture;
        const siteBias=[s.age,s.wind,s.gap,s.moisture][craft%4];
        const planBias=[-Math.abs(w),v,-Math.min(Math.abs(u),Math.abs(w)),-Math.abs(u),-v][shape];
        const score=(town.capital?0:.12*siteBias+.083*planBias)+s.age+s.density*.47+s.gap*.36+s.moisture*.23-
          .21*Math.hypot(u,w)+.38*s.r8.gyroid-.38*Number(!!s.well);
        fringe.set(key,{u,v,w,score});
      }
    }
    put(0,0,0);
    for(let d=1;d<=town.depth;d++)put(0,-d,0);
    for(let d=1;d<=town.radius;d++){put(d,0,0);put(-d,0,0);}
    if(town.rank>=3) {put(0,0,-1);put(0,0,1);}
    while(list.length<town.blocks && fringe.size){
      let best;
      for(const item of fringe.values()) if(!best||item.score>best.score)best=item;
      put(best.u,best.v,best.w);
    }
    // Each trade district gets a real location, including the smaller cities.
    const order=[...list].sort((a,b)=>b.j-a.j||a.index-b.index);
    order.forEach((ward,n)=>ward.district=Math.floor(n*town.districts/list.length));
    return {cells,list};
  },48);
}
export function wardAt(site) {
  if(!site?.config?.cities || site.empty)return null;
  const {config:cfg,i,j,k}=site;
  return cached(state(cfg).wards,site.id,()=>{
    for(let r=classes.length-1;r>=0;r--){
      const t=candidate(cfg,r,i,j,k,true);
      if(!t || Math.max(Math.abs(i-t.i),Math.abs(k-t.k))>t.radius || j>t.j || j<t.j-t.depth || !eligible(cfg,t))continue;
      const ward=planTown(cfg,t).cells.get(site.id);
      if(ward)return ward;
    }
    return null;
  });
}
export const inhabited = s => !s.config?.cities || !!wardAt(s);
export function joined(a,b) {
  if(!a.config?.cities)return true;
  const town=wardAt(a)?.town;
  return !!town && wardAt(b)?.town.id===town.id;
}
export function discovery(site) {
  return !site.empty && site.config?.cities && !wardAt(site) && site.seed%79===0 ? discoveries[(site.seed>>>9)%discoveries.length] : null;
}
export const nameOf=s=>wardAt(s)?.town.name ?? discovery(s)?.[0] ?? s.name;
export const metric=(s,p)=>Math.hypot(s.x-p.x,s.y-p.y,s.z-p.z);
export const siteFor=(cfg,t)=>siteAt(cfg,t.i,t.j,t.k);

// Nearest charted ports, with no need to construct distant city meshes.
export function ports(cfg,site) {
  const ports=[];
  for(let r=0;r<classes.length;r++){
    const [,pitch]=classes[r];
    let closest,range=Infinity;
    const steps=r===0 && wardAt(site)?.town.capital ? 4 : 1;
    for(let dx=-steps;dx<=steps;dx++)for(let dz=-steps;dz<=steps;dz++) {
      const t=candidate(cfg,r,site.i+pitch*dx,site.j,site.k+pitch*dz);
      if(!t||!eligible(cfg,t)||t.id===wardAt(site)?.town.id)continue;
      const d=Math.hypot((t.i-site.i)*STEP,(t.k-site.k)*STEP,(t.j-site.j)*HEIGHT);
      if(d<range){closest=t;range=d;}
    }
    if(closest)ports.push(closest);
  }
  return ports.sort((a,b)=>metric(siteFor(cfg,a),site)-metric(siteFor(cfg,b),site));
}
