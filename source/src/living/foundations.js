import {historyKey} from './substrate.js';
import {planet,validatePlanet,geosphere} from './planet.js';
import {campaign,validateCampaign} from './chronicle.js';
import {makeConfig,siteAt} from '../regions/atlas.js';

export const currentRecipe={version:2,cities:true,wilds:true,volumetric:true,living:1};

// Shared providers run in the authoring process and in the browser. A job
// owns a serializable recipe. Memoization and terrain handles never cross ports.
export function chartWorld({job}){
  const version=validatePlanet();
  const recipe=makeConfig(job.seed,job.recipe);
  const site=siteAt(recipe,...job.address);
  return {version,history:historyKey(recipe.seed),recipe,address:job.address,site:site.id,radius:planet.radiusMetres,
    position:[site.x,site.y,site.z],source:geosphere(recipe.seed,site.x,site.z),
    wells:planet.skywells.anchors,well:site.well?.name??null};
}
export function bindCampaign({Planet}){
  validateCampaign();
  return {home:Planet.site,seed:Planet.recipe.seed,definition:campaign};
}
