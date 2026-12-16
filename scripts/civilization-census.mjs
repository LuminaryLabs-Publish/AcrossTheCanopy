// node scripts/civilization-census.mjs [seed] [samples]
// Count equal-volume streaming cells. This statistic excludes ordinary
// woodland discoveries and does not describe the gap on any particular path.
import { makeConfig, siteAt } from '../source/src/regions/atlas.js';
import { hash, cultures, wardAt, siteFor, planTown, ports, metric } from '../source/src/regions/civilization.js';
import { catalogue, lots } from '../source/src/regions/plots.js';
import { task } from '../source/src/regions/dispatch.js';

const samples=Number(process.argv[3]??30000);
if(!Number.isSafeInteger(samples)||samples<=0)throw new RangeError('Use a positive integer sample count');
const config=makeConfig(Number(process.argv[2]??41731),{version:2,cities:true});
const start=siteAt(config,0,0,0),town=wardAt(start).town;
const sites=planTown(config,town).list.map(w=>siteFor(config,w));
const addresses=sites.flatMap(lots);
const range=k=>Math.max(...sites.map(s=>s[k]))-Math.min(...sites.map(s=>s[k]));
const tasks=Array.from({length:115},(_,i)=>task(town,i));
const destinations=ports(config,start).map(t=>({
  kind:t.kind,name:t.name,buildings:t.buildings,residents:t.population,
  types:t.types,metresFromMarket:Math.round(metric(start,siteFor(config,t))),
}));
let occupied=0;
for(let n=0;n<samples;n++){
  const i=hash(n,0)%2000-1000,j=-(hash(n,1)%200),k=hash(n,2)%2000-1000;
  if(wardAt({i,j,k,config,id:[i,j,k].join(':')}))occupied++;
}
console.log(JSON.stringify({
  seed:config.seed,layout:config.layout,
  wilderness:{samples,occupied,fraction:1-occupied/samples},
  catalogue:{buildingUses:new Set(catalogue).size,cultures:new Set(cultures.map(c=>c.name)).size},
  braidwood:{
    metresBetweenExtremeLandings:{eastWest:range('x'),height:range('y'),northSouth:range('z')},
    landings:sites.length,districts:new Set(sites.map(s=>wardAt(s).district)).size,
    plots:addresses.length,uses:new Set(addresses.map(l=>l.spec)).size,
    doors:addresses.filter(l=>l.enter).length,shops:addresses.filter(l=>l.shop).length,
    workshops:addresses.filter(l=>l.workshop).length,census:town.population,
    namedGivers:new Set(tasks.map(q=>q.giver.name)).size,regional:tasks.filter(q=>q.region).length,
    personal:tasks.filter(q=>!q.region).length,
  },
  destinations,
},null,2));
