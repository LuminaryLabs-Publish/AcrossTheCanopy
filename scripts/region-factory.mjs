import {readFileSync} from 'node:fs';
import {layouts, makeConfig, profiles} from '../source/src/regions/atlas.js';
import {worldFactory} from '../source/production/world.mjs';

const [file]=process.argv.slice(2);
const version=Number(process.env.CANOPY_VERSION||2);
const recipes=file?[JSON.parse(readFileSync(file,'utf8'))]:[
  ...layouts.map((_,layout)=>makeConfig(41731,{version,layout})),
  ...profiles.map((_,i)=>makeConfig(41731,{version,weights:profiles.map((_,n)=>+(i===n))}))
];
const factory=worldFactory(),results=[];
for(const recipe of recipes) {
  const addresses=[[0,0,0],[0,-1,0],[0,0,-1]];
  if(recipe.version===2)addresses.push([0,-7,0],[0,-14,0],[0,-44,0]);
  for(const address of addresses){
    const {world,receipt}=await factory.build({recipe,seed:recipe.seed,address,day:1,size:64});
    results.push({mode:'mesh',profile:world.region.profile,seed:recipe.seed,address,day:1,
      levels:world.stream.levels.map(l=>l.triangles),layout:recipe.layout,deterministicHash:receipt.output});
  }
}
console.log(JSON.stringify({runtime:'engine.n.sequence',results},null,2));
