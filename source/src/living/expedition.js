import spec from '../../data/expedition.json' with {type:'json'};
import {freshField} from './field.js';
import {shaft} from '../regions/ecology.js';

export function encounter({Campaign}){
  const o=spec.opening;
  const well=shaft(Campaign.seed,...o.well);
  if(!(o.drop>0&&o.introSeconds>0&&o.limitSeconds>0&&o.beats.length&&o.beats[0].at===0&&
      o.beats.every((v,i)=>v.caption&&v.at<o.introSeconds&&(!i||v.at>o.beats[i-1].at))))throw Error('Invalid opening beats');
  return {version:spec.version,site:Campaign.home,seed:Campaign.seed,well:well.id,opening:o,
    routes:Campaign.definition.chapters.map(({id,requires,outcomes})=>({id,requires,choices:Object.keys(outcomes)}))};
}

// A recipe yields a portable start record. Installation only applies to a fresh slot.
// Existing game saves keep their own chronology, inventory, address and pilot mode.
export function gameState({job,Campaign,Encounter}){
  if(job.seed!==Encounter.seed||Campaign.home!==Encounter.site||Campaign.seed!==job.seed)throw Error('Encounter world mismatch');
  const mode=job.scenario??'warning';
  if(!['warning','flying','landed','torn','nursery'].includes(mode))throw Error('Unknown expedition scenario');
  const field=freshField();
  if(mode==='warning'||mode==='flying')field.escape=mode;
  if(mode==='torn')field.condition=28;
  return {version:1,mode,seed:job.seed,home:Campaign.home,field,flight:'free',
    gardens:mode==='nursery'?{[Campaign.home]:{day:1,last:1,donated:0}}:{},well:Encounter.well};
}
