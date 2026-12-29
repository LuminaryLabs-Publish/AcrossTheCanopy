import {createEngine,defineRuntimeKit} from 'nexusengine';
import planetSource from '../../production/Planet.nexus?raw';
import campaignSource from '../../production/Campaign.nexus?raw';
import skywellSource from '../../production/Skywell.nexus?raw';
import windSource from '../../production/Wind.nexus?raw';
import fireSource from '../../production/Fire.nexus?raw';
import {skywell,wind,fire} from './weatherfront.js';
import encounterSource from '../../production/Encounter.nexus?raw';
import stateSource from '../../production/GameState.nexus?raw';
import {encounter,gameState} from './expedition.js';
import {chartWorld,bindCampaign} from './foundations.js';
import {makeConfig} from '../regions/atlas.js';

// The interactive game executes the same opening recipes as WorldBuild.
// Mesh residency stays with the incremental streamer. No offline bake at boot.
export async function openWorld(recipe){
  const engine=createEngine();
  const op=(name,inputs,make)=>({id:'canopy.'+name,version:'1',revision:'1',
    inputs,outputs:{asset:'object'},execute:args=>({asset:make(args)})});
  engine.installKit(defineRuntimeKit({id:'canopy-chart',operations:[
    op('Planet',{job:'object'},chartWorld),op('Campaign',{job:'object',Planet:'object'},bindCampaign),
    op('Skywell',{job:'object',Planet:'object',PlanetHistory:'object'},skywell),
    op('Wind',{job:'object',Skywell:'object'},wind),
    op('Fire',{job:'object',Skywell:'object',Wind:'object'},fire),
    op('Encounter',{job:'object',Campaign:'object',Skywell:'object',Wind:'object',Fire:'object'},encounter),
    op('GameState',{job:'object',Campaign:'object',Encounter:'object'},gameState)
  ]}));
  async function execute(source,inputs){
    const doc=JSON.parse(source),seq=engine.n.sequence;
    const report=seq.lint(doc,{inputs});
    if(!report.ok)throw Error('Unresolved '+doc.id+' '+JSON.stringify(report.diagnostics));
    const outputs=await seq.run(doc,inputs,{lock:seq.prepare(doc).lock});
    return outputs.asset;
  }
  const job={seed:recipe.seed,recipe,day:1,address:[0,0,0]};
  const Planet=await execute(planetSource,{job});
  const Campaign=await execute(campaignSource,{job,Planet});
  if(Campaign.seed!==Planet.recipe.seed||Campaign.home!==Planet.site)throw Error('Campaign belongs to a different world');
  const Skywell=await execute(skywellSource,{job,Planet,PlanetHistory:{history:Planet.history}});
  const Wind=await execute(windSource,{job,Skywell});
  const Fire=await execute(fireSource,{job,Skywell,Wind});
  const Encounter=await execute(encounterSource,{job,Campaign,Skywell,Wind,Fire});
  const start=await execute(stateSource,{job,Campaign,Encounter});
  return {start,config:makeConfig(Planet.recipe.seed,Planet.recipe),origin:Planet.site,version:Campaign.definition.version};
}
