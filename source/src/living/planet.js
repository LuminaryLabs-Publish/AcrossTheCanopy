import {season,yearDays,DAY_SECONDS} from './seasons.js';
import planet from '../../data/planet.json' with {type:'json'};
import {noise3} from '../regions/spatial-noise.js';
export {planet};
export const unit = n => Math.max(0, Math.min(1, n));

// The tangent chart retains the signed addresses used by every saved world.
// Only the long-period weather and nutrient inputs wrap around the globe.
export function geosphere(seed,x,z) {
  const {radiusMetres:r,ocean,climate:{belt}}=planet;
  const lat=z/r, lon=x/r, w=r/belt;
  const dx=w*Math.cos(lat)*Math.sin(lon),dy=w*Math.sin(lat),dz=w*Math.cos(lat)*Math.cos(lon);
  const heat=unit(ocean.heat*(1-.64*Math.sin(lat)**2)+.23*noise3(seed+401,dx,dy,dz));
  const water=unit(.49+.32*noise3(seed+402,dx,dy,dz)+.12*heat);
  const nutrients=unit(ocean.nutrients*(.29+.71*heat)+.21*noise3(seed+403,dx,dy,dz));
  return {heat,water,nutrients};
}

export function validatePlanet(data=planet) {
  const keys=new Set(), names=new Set();
  if(data.version!==1||data.cellMetres.length!==3||!data.cellMetres.every(v=>Number.isFinite(v)&&v>0)||
     !Number.isFinite(data.radiusMetres)||data.radiusMetres<=0||!(data.skywells.spacing>0)) throw Error('Invalid planetary chart');
  for(const a of data.skywells.anchors) {
    const key=a.i+','+a.k;
    if(!Number.isSafeInteger(a.i)||!Number.isSafeInteger(a.k)||!a.name?.trim()||keys.has(key)||names.has(a.name)||
        !(a.diameter>0&&a.diameter<data.skywells.spacing-720)||!(a.depth>0)) throw Error('Invalid or repeated Skywell '+key);
    keys.add(key); names.add(a.name);
  }
  return data.version;
}

// Closed-form cohorts permit distant groves to catch up without simulating
// every missed day. A fallen unit of mass can bind, decay or leave a fork.
export function succession(site,day,retention=1) {
  const env=site.environment??{};
  const moisture=env.water??site.moisture, heat=env.temperature??.56;
  const stability=env.stability??(1-site.wind*.52);
  const fungi=env.fungi??site.moisture;
  const supply=unit((env.nutrients??.64)*(.4+.6*fungi)*(.65+.35*heat));
  const age=(day+site.seed%31)%yearDays;
  const demand=.16+.57*unit(age/22)*(.5+.5*site.light);
  const decline=unit((demand-supply)*3);
  const fallen=unit((age-23)/5)*decline;
  const {hardened,captured,soil,lost}=partitionFallen(fallen,stability,fungi,moisture,heat,retention,age-24);
  return {supply,demand,age,decline,fallen,hardened,soil,lost,litter:captured-soil,
    phase:hardened>0?'Bound deadwood':soil>.06?'Rooting bed':fallen>0?'Windfall':
      decline>.32?'Dieback':age<6?'Seedlings':'Growing',
    habit:heat<.37?'Spire':soil>.06?'Nurse':'Spreader',
    pollinators:Math.round(28*site.light*moisture*(1-decline*.72)),
    grazers:Math.floor(5*site.density*(1-decline)),
    decomposers:Math.round((fungi+captured)*12)};
}

// Partition observed fallen material or the site's seasonal estimate once.
export function partitionFallen(fallen,stability,fungi,moisture,heat,retention,elapsed){
  const binding=stability*fungi*(1-.32*moisture);
  const hardened=binding>=planet.nursery.binding?fallen:0;
  const captured=(fallen-hardened)*unit(retention)*stability;
  const soil=captured*unit(elapsed/planet.nursery.retentionDays)*unit(moisture+heat*.5);
  const lost=fallen-hardened-captured;
  return {hardened,captured,soil,lost,litter:captured-soil};
}

export function rootingSoil(base,forest,trap) {
  if(trap<=0)return 0;
  return unit((base*(.72+.43*forest.supply)+forest.soil*.68)*unit(trap));
}

export function skyState(site,seconds) {
  const env=site.environment??{}, now=seconds/planet.climate.stormSeconds;
  const n=noise3(site.config?.seed??site.seed,site.x/1660+now,site.y/610,site.z/1660-now*.38);
  const seasonal=site.config?.living?season(1+Math.floor(seconds/DAY_SECONDS)).rain:0;
  const humidity=unit(seasonal+.56*site.moisture+.44*(env.water??site.moisture)+.24*n);
  const cloud=unit((humidity-.36)*1.6+.13*n);
  const rain=unit((cloud-.62)*2.7);
  const density=unit(humidity*(.6+.38*site.density)+.17*rain-.36*(env.shaft??0));
  return {humidity,cloud,rain,density,visibility:Math.round(970-735*density),
    label:rain>.32?'Rain':cloud>.6?'Low cloud':density>.38?'Mist':'Clear air'};
}
