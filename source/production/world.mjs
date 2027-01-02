import {inspectSkeleton,connectionPlan,inspectWhorls} from '../src/regions/tree-connections.js';
import {worldHorizon} from '../src/providers/world-horizon.js';
import {finishMaps} from '../src/city/finish-maps.js';
import {checks as renderChecks} from '../src/forest/physical.js';
import {cityPorts,cityChecks,cityFactories} from '../src/living/metro.js';
import {bands} from '../src/living/rimwatch.js';
import {crowns,growth,horizon} from '../src/living/orchard.js';
import {Joinery} from '../src/regions/village-mesh.js';
import {inspectWeave,growthFrame,connectedFrame,growthSlots} from '../src/regions/woven.js';
import {planCanopy,canopyMesh,canopyRules} from '../src/regions/dense.js';
import {mkdirSync, readFileSync, writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {NEXUS_COMMIT} from '../src/game/content.js';
import {policy,mipSizes,residencyPlan} from '../src/forest/residency.js';
import {finishes, levels, budget} from '../src/forest/finishes.js';
import {makeTextureData} from '../src/forest/surface.js';
import {makeConfig, siteAt} from '../src/regions/atlas.js';
import {auditGrowth} from '../src/regions/growth-audit.js';
import {createTerrain} from '../src/regions/routes.js';
import {timber} from '../src/regions/timber.js';
import {cellMeshes} from '../src/regions/cell.js';
import {villageObstacles} from '../src/regions/village.js';
import {blueprint,sectionMesh} from '../src/regions/sections.js';
import {resources} from '../src/living/field.js';
import {skywell,wind,fire} from '../src/living/weatherfront.js';
import {encounter,gameState} from '../src/living/expedition.js';
import {chartWorld,bindCampaign,currentRecipe} from '../src/living/foundations.js';
import {fungalOcean,oceanControls,checkNetwork} from '../src/living/fungal-ocean.js';
import {WoodStructure,checkWoodStructure} from '../src/living/wood-1.js';
import {WoodDecay,checkWoodDecay} from '../src/living/wood-2.js';
import {WoodCollapse,checkWoodCollapse} from '../src/living/wood-3.js';
import {WoodRenewal,checkWoodRenewal} from '../src/living/wood-4.js';
import {PlanetHistory,checkPlanetHistory} from '../src/living/planet-history.js';
import {WoodValidation,checkWoodValidation} from '../src/living/wood-5.js';
import {trunks,checkTrunk} from '../src/living/trunk.js';
import {rootNetwork,validateRoot} from '../src/living/root-network.js';
import {planet,succession,skyState} from '../src/living/planet.js';
import {season} from '../src/living/seasons.js';
import {signalMast,hangingNursery} from '../src/living/landmarks.js';
import {airAt} from '../src/regions/soar-air.js';
import {resident} from '../src/regions/dispatch.js';
import {DAY_SECONDS} from '../src/regions/trade-community.js';
import {inhabited,wardAt} from '../src/regions/civilization.js';
import {moths} from '../src/regions/pollinators.js';
import {regionalPilot} from '../src/regions/flight-pose.js';
import {lightTile} from '../src/regions/skyline.js';
import {digest, installFactories, loadDocuments, provider} from './runtime.mjs';

export function normalize(input={}) {
  const {seed=planet.homeSeed, recipe=currentRecipe, day=1, address=[0,0,0], size=256}=input;
  if (!Array.isArray(address)||address.length!==3||!address.every(Number.isSafeInteger)||
      !Number.isSafeInteger(day)||day<0||![64,256,1024,2048,4096].includes(size))
    throw RangeError('Expected three signed cell coordinates, an integer day and a supported map size.');
  const scenario=input.scenario??'warning';
  if(!['warning','flying','landed','torn','nursery'].includes(scenario))throw RangeError('Unknown scenario');
  return {...(input.history?{history:input.history}:{}),recipe:makeConfig(seed,recipe),seed,day,address,size,scenario,ocean:oceanControls(input.ocean)};
}

// The JS operations declare their own ports. Changing a recipe cannot
// silently change the registered signature, drop inputs, or swap assets
// merely because two dependencies happen to be typed as objects.
const operationVersion=id=>id==='FungalOcean'?'3':id==='Root'?'2':'1';
const ports={
  Planet:[],FungalOcean:['Planet'],Campaign:['Planet'],Skywell:['Planet','PlanetHistory'],...cityPorts,Wind:['Skywell','Transit'],Fire:['Skywell','Wind'],Geometry:['Planet','PlanetHistory'],Variation:['Geometry'],PBRMaterials:['Variation'],TextureGeneration:['PBRMaterials'],LOD:['Geometry'],
  Bark:['TextureGeneration'],Branch:['Variation','Skywell'],Root:['FungalOcean'],Trunk:['Root','FungalOcean'],PlanetHistory:["Planet","FungalOcean","Root","Trunk","WoodStructure","WoodDecay","WoodCollapse","WoodRenewal","WoodValidation"],WoodValidation:["Trunk","WoodStructure","WoodDecay","WoodCollapse","WoodRenewal"],WoodRenewal:["WoodCollapse","FungalOcean","Root"],WoodCollapse:["WoodDecay","FungalOcean"],WoodDecay:["WoodStructure","FungalOcean","Trunk"],WoodStructure:["Trunk"],Leaf:['TextureGeneration','Variation'],
  Moss:['Variation','PBRMaterials'],Fungi:['Variation','LOD'],Timber:['TextureGeneration'],
  Rope:['PBRMaterials'],Fabric:['PBRMaterials'],Metalwork:['PBRMaterials'],Fasteners:['Metalwork','Timber'],
  GiantTree:['Bark','Branch','Root','LOD','TreeBlueprint'],
  TreeConnections:['TreeBlueprint','Vegetation','GiantTree','CanopyVolume','LOD','Wind'],CanopyVolume:['Branch','Geometry','GiantTree','TreeBlueprint'],
  FoliageCluster:['CanopyVolume','LOD'],Vegetation:['Leaf','Moss','GiantTree','FoliageCluster','Fungi'],
  Buildings:['Timber','Metalwork','Fabric','Fasteners','LOD'],Bridges:['Timber','Fasteners','Rope','LOD'],
  Platforms:['Timber','Fasteners','LOD'],Characters:['Fabric','Metalwork'],Creatures:['Variation','PBRMaterials'],
  Glider:['Characters','Rope','Fabric','Fasteners'],Forest:['GiantTree','Vegetation','Fungi','Creatures','Skywell','TreeConnections'],
  Settlement:['Buildings','Bridges','Platforms','Characters','Glider','Skywell','Forest','Transit'],Biome:['Variation','Forest'],
  Cohort:['Forest','Biome'],Airflow:['Planet','Biome','Wind','Cohort'],Community:['Settlement','Campaign','Cohort'],
  Atmosphere:['Biome','PBRMaterials','Airflow','FungalOcean'],Region:['Atmosphere','Settlement','Forest','Biome','Cohort','Community','Campaign'],
  Optimization:['Region','LOD'],TreeBlueprint:['Branch','Geometry'],TreeSection:['TreeBlueprint','LOD','FoliageCluster','TreeConnections'],
  Entity:['TreeBlueprint','Community'],Encounter:['Campaign','Skywell','Wind','Fire'],GameState:['Campaign','Encounter'],
  WorldHorizon:['Skywell','Transit'],
  Streaming:['Optimization','TreeSection','Entity','GameState','Forest','TextureGeneration','WorldHorizon'],Validation:['Streaming','Region'],
  WorldBuild:['Validation','Streaming','Region']
};
function checkGraph(root,documents){
  if(root?.steps?.length!==Object.keys(ports).length || documents.size!==root.steps.length+1 ||
      root.steps[0].use!=='Planet' || root.steps.at(-1).use!=='WorldBuild'||root.publish?.world!=='WorldBuild.asset')
    throw Error('Expected the complete Planet to WorldBuild production graph');
  const seen=new Set();
  for(const step of root.steps){
    const id=step.use,doc=documents.get(id),make=doc?.steps?.[0];
    if(!doc||seen.has(id)||step.id!==id||!Object.hasOwn(ports,id))throw Error('Missing or duplicate factory '+id);
    if(doc.id!==id||doc.version!==operationVersion(id)||step.version!==doc.version||doc.steps.length!==1||
        make?.use!=='canopy.'+id||make.version!==doc.version||doc.publish?.asset!==make.id+'.asset')
      throw Error('Unexpected operation '+make?.use+' or version for '+id);
    const keys=['job',...ports[id]];
    if([doc.inputs,make.bind,step.bind].some(obj=>!obj||Object.keys(obj).length!==keys.length))
      throw Error('Invalid port count for '+id);
    for(const k of keys){
      if(doc.inputs[k]!=='object'||make.bind[k]!=='input.'+k||
          step.bind[k]!== (k==='job'?'input.job':k+'.asset') || (k!=='job'&&!seen.has(k)))
        throw Error('Unresolved input '+id+'.'+k);
    }
    seen.add(id);
  }
}

export function worldFactory(documents=loadDocuments()) {
  // The context lives for one execution only. Binary data stays out of
  // Sequence receipts. Reproduction regenerates the content from scratch.
  let state, blobs, active=false;
  function bytes(id,data) {
    if(!data?.byteLength) throw Error('Empty resource '+id);
    const view=Buffer.from(data.buffer,data.byteOffset,data.byteLength);
    const sha256=digest(view);
    blobs.set(sha256,view);
    return {id,sha256,bytes:view.length};
  }
  function mesh(id,data) {
    if(!(data instanceof Float32Array)||data.length%30||!data.every(Number.isFinite))
      throw Error('Invalid triangle data for '+id);
    return {...bytes(id,data),triangles:data.length/30};
  }
  function parts(lod) {
    const {config,site,terrain,cache}=state;
    return cache[lod]??=cellMeshes(config,site,terrain,lod,undefined,false);
  }
  const family=(part,lods)=>lods.flatMap(lod=>{
    const data=parts(lod)[part];
    return data?.length?[mesh(part+'-'+lod,data)]:[];
  });
  function pigment(material,library=finishes) {
    return {material,...library[material]};
  }
  const implementations={
    Planet({job}){
      blobs=new Map();
      state={assets:{},cache:[]};
      return chartWorld({job});
    },
    FungalOcean:fungalOcean,Campaign:bindCampaign,Skywell:skywell,...cityFactories,Wind:wind,Fire:fire,
    Geometry({job,Planet,PlanetHistory}) {
      if(PlanetHistory.history?.hash!==Planet.history.hash)throw Error('Mismatched substrate');
      const {address,recipe}=Planet,day=job.day;
      const config=makeConfig(recipe.seed,recipe),site=siteAt(config,...address);
      if(Planet.site!==site.id)throw Error('Site and planet disagree');
      if(site.empty)throw Error('Open air at '+site.id+' has no stand. Select a solid grove.');
      const terrain=createTerrain(config).terrain(site,day);
      const issues=auditGrowth(terrain.stand);
      if(issues.length)throw Error(site.id+' '+issues.join(', '));
      Object.assign(state,{config,site,terrain});
      return {history:PlanetHistory.history,substrate:site.history??null,address,origin:[site.x,site.y,site.z],stride:10,units:'metres',site:site.id};
    },
    Variation:({Geometry})=>({seed:state.site.seed,profile:state.site.name,at:Geometry.origin}),
    PBRMaterials:({Variation},lighting)=>({lighting,library:finishes,humidity:state.site.moisture,region:Variation.profile}),
    TextureGeneration({job,PBRMaterials},detail) {
      const size=job.size;
      if(size*size*16>budget.textureBytes)throw RangeError('Map budget exceeded');
      const resolution=Math.min(detail.detailSize,size);
      const maps=finishMaps(resolution);
      const peak=Math.ceil((detail.detailSize**2+detail.coarseSize**2)*8*4/3);
      const city={...detail,peak,resolution,albedo:bytes('city-srgb-rough',maps.albedo),
        normal:bytes('city-normal-ao',maps.normalAO)};
      return {size,atlas:{policy,city,bark:mipSizes(policy.bark),leaf:mipSizes(policy.leaf),
        rgba:residencyPlan(false),bc1:residencyPlan(true)},tiles:['bark','leaf'].map((id,k)=>{
        const {data,normal}=makeTextureData(k,size);
        return {finish:PBRMaterials.library[id],albedo:bytes(id+'-srgb',data),normalAO:bytes(id+'-normal-ao',normal)};
      })};
    },
    LOD:({Geometry},screen)=>({screen,stride:Geometry.stride,levels,impostor:'grove-atlas'}),
    Bark:({TextureGeneration})=>TextureGeneration.tiles[0],
    Branch:({Variation,Skywell})=>{
      const crown=state.config.living?bands(Skywell.well).rows[0]:null;
      state.orchard=crown?.trees??[];
      state.substrate={logs:crown?.nursery.logs.length??0,saplings:crown?.nursery.trees.length??0};
      state.outskirts=state.config.living?horizon(Skywell.well):[];
      return {nursery:state.substrate,orchard:{count:state.orchard.length,hash:digest(JSON.stringify(state.orchard)),growth},seed:Variation.seed,limbs:state.terrain.stand.trees.flatMap(t=>t.branches.map(b=>({id:b.id,role:b.role,path:b.path})))};
    },
    Root:rootNetwork,Trunk:trunks,PlanetHistory,WoodValidation,WoodRenewal,WoodCollapse,WoodDecay,WoodStructure,
    Leaf:({TextureGeneration,Variation})=>({...TextureGeneration.tiles[1],host:Variation.profile}),
    Moss:({PBRMaterials,Variation})=>({...pigment('moss'),coverage:PBRMaterials.humidity,host:Variation.profile}),
    Fungi:({LOD,Variation})=>({seed:Variation.seed,meshes:family('fungi',LOD.levels),caps:state.terrain.caps.length}),
    Timber:({TextureGeneration})=>({...pigment('timber'),grain:TextureGeneration.tiles[0].normalAO}),
    Rope:({PBRMaterials})=>({...pigment('hemp',PBRMaterials.library),diameter:.082}),
    Fabric:({PBRMaterials})=>pigment('fabric',PBRMaterials.library),
    Metalwork:({PBRMaterials:{library}})=>({...pigment('bronze',library),weathered:library.verdigris}),
    Fasteners:({Metalwork,Timber})=>({pin:Metalwork.material,socket:Timber.material,radius:.038}),
    GiantTree:({LOD,Root,Branch,Bark,TreeBlueprint})=>({skeleton:TreeBlueprint.skeleton,
      meshes:LOD.levels.map(l=>mesh('wood-'+l,timber(state.site,state.terrain.stand,l,true,'fidelity'))),rootCount:Root.paths.length,
      nursery:Branch.nursery,orchard:Branch.orchard,branchCount:Branch.limbs.length,finish:Bark,trees:state.terrain.stand.trees.map(t=>t.id)}),
    CanopyVolume({Branch,Geometry,GiantTree,TreeBlueprint}){
      if(GiantTree.skeleton!==TreeBlueprint.skeleton)throw Error('Missing crown parent');
      if(Branch.seed!==state.site.seed||Geometry.site!==state.site.id)throw Error('Mismatched host stand');
      return {...state.crown,orchard:GiantTree.orchard};
    },
    FoliageCluster({CanopyVolume,LOD}){
      const checks=[];
      const meshes=state.config.living?LOD.levels.flatMap(l=>{
        const data=canopyMesh(CanopyVolume,l);
        if(l<2)checks.push(inspectWhorls(data));
        const out=data.length?[mesh('canopy-'+l,data)]:[];
        if(CanopyVolume.orchard.count){
          const m=new Joinery(2048);
          crowns(m,state.orchard,l);
          crowns(m,state.outskirts,2);
          out.push(mesh('orchard-'+l,m.finish()));
        }
        return out;
      }):[];
      const slots=growthSlots(CanopyVolume.weave,false);
      return {meshes,checks,clusters:slots.length?bytes('growth-clusters',slots):null,
        instances:slots.length/7,orchard:CanopyVolume.orchard,attachments:CanopyVolume.roots.length};
    },
    Vegetation:({GiantTree,Leaf,Moss,FoliageCluster,Fungi})=>({
      fungalHosts:Fungi.caps,clusters:FoliageCluster.clusters,instances:FoliageCluster.instances,skeleton:GiantTree.skeleton,hosts:GiantTree.trees,foliage:Leaf,understory:Moss,orchard:FoliageCluster.orchard,canopy:FoliageCluster.meshes}),
    Buildings:({LOD,Timber,Metalwork,Fabric,Fasteners})=>({meshes:[...family('village',LOD.levels),...family('streets',LOD.levels)],
      palette:[Timber.material,Metalwork.material,Fabric.material],joint:Fasteners}),
    Bridges:({LOD,Rope,Fasteners,Timber})=>({deck:Timber.material,meshes:family('bridge',LOD.levels),handline:Rope,joint:Fasteners}),
    Platforms:({Timber,LOD,Fasteners})=>({pins:Fasteners,surface:Timber.material,levels:LOD.levels,occupied:inhabited(state.site),
      obstacles:inhabited(state.site)?villageObstacles(state.site):[]}),
    Characters:({Fabric,Metalwork})=>({buckles:Metalwork.material,cloth:Fabric,bind:mesh('pilot',regionalPilot({x:0,y:0,z:0,facing:0,vy:0},0,false,false))}),
    Creatures:({Variation,PBRMaterials})=>({seed:Variation.seed,humidity:PBRMaterials.humidity,bind:mesh('moths',moths(state.site,0))}),
    Glider:({Characters,Rope,Fasteners,Fabric})=>({wing:Fabric.material,pilot:Characters.bind.sha256,line:Rope.material,pin:Fasteners.radius,
      deployed:mesh('rig',regionalPilot({x:0,y:0,z:0,facing:0,vy:0,wings:1,gliding:true},0,true,false))}),
    Forest:({GiantTree,Vegetation,Fungi,Creatures,Skywell,TreeConnections})=>({
      nursery:GiantTree.nursery,orchard:Vegetation.orchard,rim:{well:Skywell.well.id,sections:Skywell.well.sections,stems:Skywell.well.stems},wood:TreeConnections.wood,hosts:Vegetation.hosts,
      growth:TreeConnections.growth,instances:TreeConnections.instances,
      understory:[...Fungi.meshes,...Vegetation.canopy,...TreeConnections.runners],pollinators:Creatures.bind}),
    Settlement:({Buildings,Platforms,Bridges,Characters,Glider,Skywell,Forest,Transit})=>({
      city:Transit,
      well:Forest.rim.well,rooms:Skywell.rooms,market:Skywell.market,geometry:[...Buildings.meshes,...Bridges.meshes],
      platforms:Platforms,actors:[Characters.bind,Glider.deployed]}),
    Biome:({Variation,Forest})=>({id:state.site.profile,name:Variation.profile,weight:state.site.distribution,trees:Forest.hosts.length}),
    Cohort({job,Forest,Biome}){
      const ecosystem=succession(state.site,job.day);
      return {...ecosystem,shelter:Forest.growth?.shelter??1,season:season(job.day).name,hosts:Forest.hosts.length,profile:Biome.id};
    },
    Airflow({Planet,Biome,job,Wind,Cohort}){
      const [x,y,z]=Planet.position,time=Math.max(0,job.day-1)*DAY_SECONDS;
      return {profile:Biome.id,shelter:Cohort.shelter,time,skywell:Wind,deck:airAt(state.site,x,y,z,time),
        rim:airAt(state.site,x,y,z-26,time),conditions:skyState(state.site,time)};
    },
    Community({Settlement,Campaign,Cohort,job}){
      const town=wardAt(state.site)?.town;
      const project=Campaign.definition.project;
      return {freight:Settlement.city.freight,town:town?.name??null,people:town?.population??0,landing:Settlement.platforms.occupied,
        crew:town?Array.from({length:Math.min(4,town.population)},(_,n)=>resident(town,n,(job.day-1)*DAY_SECONDS)):[],
        harvest:Cohort.supply,nursery:{...Campaign.definition.garden,geometry:mesh('nursery',hangingNursery(4,{x:0,z:1},0))},
        project:{...project,geometry:mesh('signal-mast',signalMast({x:0,z:1},0))}};
    },
    Atmosphere({Biome,PBRMaterials,Airflow,FungalOcean},exposure) {
      const tile=lightTile(state.config,state.site);
      return {exposure,profile:Biome.name,wind:Airflow,
        pools:{datum:FungalOcean.datum,tier:FungalOcean.network.tier,levels:FungalOcean.network.levels,
          fogDensity:FungalOcean.style.fogDensity,wet:PBRMaterials.library.mycelium.wet},
        moisture:PBRMaterials.humidity,mask:bytes('sun',tile.mask),width:tile.width,size:tile.size};
    },
    Region:({Forest,Settlement,Atmosphere,Biome,Cohort,Community,Campaign})=>({id:state.site.id,profile:Biome.name,sky:Atmosphere,
      life:Cohort,community:Community,campaign:Campaign,
      meshes:[...Forest.wood,...Forest.understory,...Settlement.geometry],dynamics:[Forest.pollinators,...Settlement.actors]}),
    Optimization:({Region,LOD},instancing)=>({instancing,screen:LOD.screen,levels:LOD.levels.map(lod=>{
      const visible=Region.meshes.filter(m=>m.id.endsWith('-'+lod));
      return {lod,triangles:visible.reduce((n,m)=>n+m.triangles,0),resources:visible.map(m=>m.sha256)};
    })}),
    TreeBlueprint({Geometry,Branch}){
      const plan=blueprint(state.site,state.terrain.stand);
      if(plan.site!==Geometry.site||Branch.seed!==state.site.seed||
        new Set(plan.sections.map(x=>x.id)).size!==plan.sections.length)throw Error('Ambiguous tree address');
      const structure=inspectSkeleton(state.terrain.stand,plan)
      const skeleton=digest(JSON.stringify([structure.sockets,plan.sections]))
      state.crown=planCanopy(state.site,state.terrain.stand)
      const weave=state.crown.weave
      const growth=weave?inspectWeave(state.site,state.terrain.stand,weave):null
      const lattice=growthFrame(weave,0,false)
      return {...plan,structure,skeleton,growth,
        supports:lattice.length?mesh('growth-sockets',lattice):null};
    },
    TreeConnections({TreeBlueprint,Vegetation,GiantTree,CanopyVolume,LOD,Wind}){
      if(TreeBlueprint.skeleton!==Vegetation.skeleton||GiantTree.skeleton!==TreeBlueprint.skeleton||
        Vegetation.hosts.length!==TreeBlueprint.structure.trees)throw Error('Tree lineage changed')
      const contacts=connectionPlan(state.terrain.stand,CanopyVolume)
      const wood=LOD.levels.map(l=>l?GiantTree.meshes[l]:
        mesh('wood-0',timber(state.site,state.terrain.stand,0,true,'connected')))
      const slots=growthSlots(CanopyVolume.weave)
      const runners=LOD.levels.flatMap(l=>{
        const data=connectedFrame(CanopyVolume.weave,l)
        return data.length?[mesh('runner-'+l,data)]:[]
      })
      if(slots.length/7<Vegetation.instances)throw Error('Dropped leaf anchors')
      return {...contacts,skeleton:TreeBlueprint.skeleton,wood,wind:Wind.well??null,
        instances:slots.length/7,growth:TreeBlueprint.growth,runners,
        clusters:slots.length?bytes('connected-clusters',slots):null,
        foliage:digest(JSON.stringify(Vegetation.canopy))}
    },
    TreeSection({TreeBlueprint,LOD,FoliageCluster,TreeConnections}){
      const first=TreeBlueprint.sections[0];
      return {orchard:FoliageCluster.orchard.hash,count:TreeBlueprint.sections.length,example:first?.id??null,
        clusters:TreeConnections.clusters,instances:TreeConnections.instances,
        skeleton:TreeConnections.skeleton,shells:TreeConnections.wood.map((m,i)=>({...m,id:'shell-'+i})),
        meshes:first?LOD.levels.map(l=>mesh('section-'+l,sectionMesh(first,l))):[]};
    },
    Entity({TreeBlueprint,Community}){
      return {site:TreeBlueprint.site,town:Community.town??null,nodes:resources(state.site,state.terrain.stand)};
    },
    Encounter:encounter,GameState:gameState,
    WorldHorizon:worldHorizon,
    Streaming:({WorldHorizon,Optimization,TreeSection,Entity,GameState,Forest,TextureGeneration},forecast)=>({horizon:{...WorldHorizon,canopy:Forest.orchard.hash,range:canopyRules.weave.distances.at(-1)},forecast,instancing:Optimization.instancing,screen:Optimization.screen,atlas:TextureGeneration.atlas,orchard:Forest.orchard,aligned:TreeSection.orchard===Forest.orchard.hash,budget,levels:Optimization.levels,
      instances:TreeSection.instances,growth:TreeSection.clusters,distances:canopyRules.weave.distances,
      sections:TreeSection.count,nodes:Entity.nodes.length,scenario:GameState.mode,uniqueBytes:[...blobs.values()].reduce((n,v)=>n+v.byteLength,0)}),
    Validation({Streaming,Region}) {
      if(Streaming.atlas.rgba.peak+Streaming.atlas.city.peak>budget.textureBytes)throw Error('Texture residency exceeds the game budget');
      if(!Streaming.aligned||Streaming.instances!==state.assets.Forest.instances||
        Streaming.horizon.canopy!==Streaming.orchard.hash)throw Error('Mismatched canopy sections');
      const {Skywell,Settlement,Fire,Forest}=state.assets;
      if(Settlement.city.history!==Skywell.history.hash||Settlement.city.layers!==Forest.rim.sections||
        Fire.fronts.length!==Settlement.city.stems.length*Settlement.city.terraces*2||
        Settlement.well!==Skywell.well.id||Fire.seed!==Skywell.well.seed||
        Settlement.rooms.decks.some((d,i)=>d.tree>=Forest.rim.stems||Fire.ignitions[i].id!==d.id))
        throw Error('Unbound Rimwatch supports');
      if (!Streaming.levels.every(l=>l.triangles>0) ||
          ![...Region.meshes,...Region.dynamics].every(m=>blobs.has(m.sha256))) throw Error('Incomplete geometry');
      for(const [sha,buf] of blobs)if(digest(buf)!==sha)throw Error('Resource changed after creation');
      return {verified:blobs.size,hashes:[...blobs.keys()].sort()};
    },
    WorldBuild:({Validation,Region,Streaming,job})=>({engine:NEXUS_COMMIT,job,region:Region,
      validation:Validation,stream:Streaming,assets:{...state.assets}})
  };
  const root=documents.get('AcrossTheCanopy');
  const validators={...renderChecks,...cityChecks,FungalOcean:checkNetwork,Root:validateRoot,Trunk:checkTrunk,PlanetHistory:checkPlanetHistory,WoodValidation:checkWoodValidation,WoodRenewal:checkWoodRenewal,WoodCollapse:checkWoodCollapse,WoodDecay:checkWoodDecay,WoodStructure:checkWoodStructure};
  const registered=Object.entries(implementations).map(([id,produce])=>{
    const doc=documents.get(id);
    if(!doc||!root.steps.some(s=>s.use===id))throw Error('Missing factory '+id);
    const inputs=Object.fromEntries(['job',...ports[id]].map(k=>[k,'object']));
    return {...provider('canopy.'+id,inputs,(args,run)=>{
      const asset=validators[id]?produce(args,run.config):produce(args);
      state.assets[id]=asset;
      return {asset};
    }),version:operationVersion(id),...(validators[id]?{validateConfig:validators[id]}:{})};
  });
  // A stop is a projection of the authored graph, not a second scheduler.
  const stop={...root,id:'OceanCheckpoint',steps:root.steps.slice(0,2),
    outputs:{asset:'object'},publish:{asset:'FungalOcean.asset'}};
  const rooted={...root,id:'RootCheckpoint',steps:root.steps.slice(0,3),
    outputs:{asset:'object'},publish:{asset:'Root.asset'}};
  const trunk={...root,id:'TrunkCheckpoint',steps:root.steps.slice(0,4),
    outputs:{asset:'object'},publish:{asset:'Trunk.asset'}};
  // Only the contiguous bare-timber producers between Trunk and Campaign.
  const wood=root.steps.slice(4,root.steps.findIndex(s=>s.id==='Campaign')).map(({id},i)=>({
    ...root,id:id+'Stop',steps:root.steps.slice(0,5+i),outputs:{asset:'object'},publish:{asset:id+'.asset'}
  }));
  // Project only the required producers, in the production document's order.
  const treeStops=['TreeBlueprint','Vegetation','TreeSection'].map(target=>{
    const needed=new Set([target])
    for(const {id} of [...root.steps].reverse())if(needed.has(id))
      for(const dep of ports[id])needed.add(dep)
    return {...root,id:target+'Stop',steps:root.steps.filter(s=>needed.has(s.id)),
      outputs:{asset:'object'},publish:{asset:target+'.asset'}}
  })
  const runner=installFactories(registered,new Map([...documents,...[stop,rooted,trunk,...wood,...treeStops].map(d=>[d.id,d])]));
  async function prefix(which,input) {
      if(active)throw Error('Use a separate factory instance for concurrent builds');
      checkGraph(root,documents);
      if(stop.steps[1]?.id!=='FungalOcean'||rooted.steps[2]?.id!=='Root'||trunk.steps[3]?.id!=='Trunk')
        throw Error('Expected Planet then FungalOcean then Root then Trunk');
      active=true;
      try {
        const result=await runner.produce(which.id,normalize(input),()=>{state=null;blobs=null;});
        return {ocean:state.assets.FungalOcean,...(which===stop?{}:{roots:state.assets.Root}),
          ...(which===trunk?{trunks:result.outputs.asset}:{}),
          ...(wood.includes(which)?{assets:state.assets,wood:result.outputs.asset}:{}),
          ...(treeStops.includes(which)?{assets:state.assets,blobs}:{}),stages:Object.keys(state.assets),receipt:result.receipt,lock:result.lock};
      } finally {active=false;state=null;blobs=null;}
  }
  return {
    preflight(input) {checkGraph(root,documents);return runner.preflight(root.id,normalize(input));},
    ocean:(input={})=>prefix(stop,input),
    roots:(input={})=>prefix(rooted,input),
    trunks:(input={})=>prefix(trunk,input),
    wood:(id,input={})=>{
      const target=wood.find(d=>d.id===id+'Stop');
      if(!target)throw Error('Unknown timber stop '+id);
      return prefix(target,input);
    },
    tree:(id,input={})=>{
      const target=treeStops.find(d=>d.id===id+'Stop')
      if(!target)throw Error('Unknown tree stop '+id)
      return prefix(target,input)
    },
    async build(input) {
      if(active)throw Error('Use a separate factory instance for concurrent builds');
      checkGraph(root,documents);
      active=true;
      try {
        const result=await runner.produce(root.id,normalize(input),()=>{state=null;blobs=null;});
        return {world:result.outputs.world,lock:result.lock,receipt:result.receipt,blobs};
      } finally {active=false;state=null;blobs=null;}
    }
  };
}

export function exportBuild(dir,build) {
  mkdirSync(dir,{recursive:true});
  for (const [sha,buffer] of build.blobs) {
    const path=resolve(dir,sha+'.bin');
    writeFileSync(path,buffer);
    if(digest(readFileSync(path))!==sha)throw Error('Readback failed for '+path);
  }
  for(const key of ['world','lock','receipt'])
  {
    const file=resolve(dir,key+'.json'),payload=JSON.stringify(build[key],null,2)+'\n';
    writeFileSync(file,payload);
    const actual=readFileSync(file,'utf8');
    if(actual!==payload)throw Error('Metadata readback failed for '+key);
    JSON.parse(actual);
  }
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const [, ,target,config]=process.argv, runner=worldFactory();
  const input=config?JSON.parse(readFileSync(config,'utf8')):{};
  if(!target||target==='--check') console.log('Resolved production lock',digest(JSON.stringify(runner.preflight(input))));
  else {
    const build=await runner.build(input);
    exportBuild(target,build);
    console.log(build.world.region.id,build.world.validation.verified,'resources written, replayed and reopened');
  }
}
