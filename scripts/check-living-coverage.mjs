// Find real, solid wilderness groves by their generated palette name. A cell
// with an empty air passage is never a substitute for a flora test.
import assert from 'node:assert/strict';
import {buildId} from '../source/build-id.mjs';
import {worldFactory} from '../source/production/world.mjs';
import {currentRecipe} from '../source/src/living/foundations.js';
import {makeConfig,profiles,siteAt} from '../source/src/regions/atlas.js';
import {palette} from '../source/src/regions/ecology.js';
import {airAt} from '../source/src/regions/soar-air.js';
import {DAY_SECONDS,season} from '../source/src/living/seasons.js';
import {createTerrain} from '../source/src/regions/routes.js';
import {cellMeshes} from '../source/src/regions/cell.js';

const names=palette(profiles).map(([name],n)=>n?name:'Skywell Fringe');
assert.equal(new Set(names).size,names.length);
const seeds=[41731,115202,779943];
const seasonDays=[1,13,25,37];
const configs=seeds.flatMap(seed=>[0,1,2].map(layout=>makeConfig(seed,{...currentRecipe,layout})));
const sites=new Map();
let inspected=0;
for(let n=0;n<10000&&sites.size<names.length;n++){
  const recipe=configs[n%configs.length];
  const address=[(n*83)%601-300,-((n*23)%143),(n*173)%683-341];
  if(Math.hypot(address[0],address[2])<18)continue;
  const site=siteAt(recipe,...address);
  inspected++;
  if(!site.empty&&names.includes(site.name)&&!sites.has(site.name))sites.set(site.name,site);
}
assert.deepEqual(names.filter(n=>!sites.has(n)),[],'Missing solid habitat');
const results=[];
const factory=worldFactory();
async function check(site,day){
  const recipe=site.config,seed=recipe.seed,address=[site.i,site.j,site.k];
  const job={recipe,seed,address,day,size:64};
  const {world,blobs,receipt}=await factory.build(job);
  const {region,assets}=world;
  assert.equal(region.id,site.id);
  assert.equal(region.profile,site.name);
  assert.equal(region.life.season,season(day).name);
  assert.equal(region.life.hosts,assets.GiantTree.trees.length);
  assert.deepEqual(region.sky.wind.deck,airAt(site,site.x,site.y,site.z,(day-1)*DAY_SECONDS));
  if(site.id==='0:0:0'){
    assert.equal(region.community.town,'Braidwood');
    assert.equal(region.community.crew.length,4);
  }
  const record=createTerrain(recipe).terrain(site,day);
  let checked=0;
  for(const lod of [0,1,2]){
    const parts=cellMeshes(recipe,site,record,lod);
    for(const [id,part] of Object.entries(parts)){
      if(!part?.length)continue;
      const resource=region.meshes.find(m=>m.id===id+'-'+lod);
      assert.ok(resource,site.id+' '+id+'-'+lod);
      const bytes=Buffer.from(part.buffer,part.byteOffset,part.byteLength);
      assert.ok(bytes.equals(blobs.get(resource.sha256)),site.id+' '+resource.id);
      checked++;
    }
  }
  assert.equal(checked,region.meshes.length);
  return {seed,layout:recipe.layout,address,day,name:site.name,checked,output:receipt.output};
}
for(const config of configs)for(const day of seasonDays){
  results.push(await check(siteAt(config,0,0,0),day));
}
for(const [i,name] of names.entries()){
  results.push(await check(sites.get(name),seasonDays[i%seasonDays.length]));
}
assert.equal(new Set(results.map(r=>r.output)).size,results.length);
console.log(JSON.stringify({build:buildId(),inspected,habitats:names.length,
  seasonalOpenings:configs.length*seasonDays.length,meshes:results.reduce((count,r)=>count+r.checked,0),
  results},null,2));
