// Only the existing production graph authors a world. Persist audit slices, never meshes.
import {createHash} from 'node:crypto'
import {worldFactory} from '../../source/production/world.mjs'
export const stages=['FungalOcean','Root','Trunk','WoodStructure','WoodDecay','WoodCollapse','WoodRenewal','WoodValidation','PlanetHistory','TreeBlueprint','Vegetation','TreeSection','WorldBuild']
const digest=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex')

function sample(a,result){
  const {Root,Trunk,WoodStructure,WoodDecay,WoodCollapse,WoodRenewal,WoodValidation,
    Geometry,Forest,Settlement,Skywell,Fire,Wind,Airflow,Cohort,Community,TreeBlueprint,
    FoliageCluster,TreeSection,TextureGeneration,Streaming,Validation,PBRMaterials,LOD}=a
  const slices={}
  if(Root&&Trunk)slices.ecology={
    seed:Root.seed,datum:Root.datum,roots:Root.trees.map(t=>({id:t.id,at:t.at,habitat:t.habitat})),
    trees:Trunk.trees.map(t=>({id:t.id,host:t.host,height:t.height,contacts:t.support.contacts,capacity:t.capacity})),
    ...(Forest?{hosts:Forest.hosts,treesInStand:Cohort.hosts}:{}),
  }
  if(WoodRenewal)slices.collapse={
    structure:WoodStructure.summary,decay:WoodDecay.summary,fall:WoodCollapse.summary,growth:WoodRenewal.summary,
    events:WoodCollapse.events.length,pieces:WoodCollapse.logs.length,validation:WoodValidation?.summary??null
  }
  if(!Geometry)return slices
  if(TreeBlueprint){
    const {structure,skeleton}=TreeBlueprint
    const {sockets,...counts}=structure
    const joins=a.TreeConnections
    slices.tree={site:Geometry.site,skeleton,growth:TreeBlueprint.growth,...counts,sections:TreeBlueprint.sections.length,
      sprays:FoliageCluster?.checks??null,
      contacts:joins?{collars:joins.collars,buds:joins.buds,rootPads:joins.rootPads}:null,
      appearance:a.Vegetation?digest(a.Vegetation):null,
      checks:{sockets:sockets.length===counts.axes,continuity:counts.seams+counts.axes===TreeBlueprint.sections.length,
        host:!a.Vegetation||a.Vegetation.skeleton===skeleton,
        cutouts:!a.Vegetation||FoliageCluster.checks.every(c=>!c.closed&&c.width<=1.561),
        joined:!joins||(joins.skeleton===skeleton&&joins.collars>=counts.branches&&
          joins.rootPads===counts.saplings&&joins.foliage===digest(a.Vegetation.canopy))}}
    if(!Object.values(slices.tree.checks).every(Boolean))throw Error('Tree handoff failed')
    if(!Settlement){
      slices.structure={tree:slices.tree}
      if(!a.Vegetation)return slices
      slices.foliage={attachments:FoliageCluster.attachments,meshes:FoliageCluster.meshes,orchard:FoliageCluster.orchard,
        sectionHash:TreeSection?.orchard??a.Vegetation.orchard.hash,levels:LOD.levels}
      const city=TextureGeneration.atlas.city
      const ok=m=>result.blobs?.has(m.sha256)
      slices.shading={city:{...city,verified:ok(city.albedo)&&ok(city.normal)},surfaces:PBRMaterials.library,
        size:TextureGeneration.size,tiles:TextureGeneration.tiles.map(t=>({name:t.albedo.id,albedo:t.albedo,normal:t.normalAO,
          verified:ok(t.albedo)&&ok(t.normalAO)}))}
      return slices
    }
  }
  const {well,rooms}=Skywell
  slices.capture={start:a.GameState}
  slices.structure={tree:slices.tree,well,decks:rooms.decks,market:Skywell.market,settlement:Settlement.well,
    forest:Forest.rim,history:Geometry.history,scale:Geometry.units,site:Geometry.site,hosts:Forest.hosts,
    sections:TreeBlueprint.sections.map(s=>[s.id,s.tree,s.radius])}
  slices.economy={town:Community.town,people:Community.people,landing:Community.landing,
    occupied:Settlement.platforms.occupied,crew:Community.crew.length,harvest:Community.harvest,
    supply:Cohort.supply,demand:Cohort.demand,season:Cohort.season}
  slices.wind={well,history:Skywell.history.hash,transit:a.Transit,plan:Wind,at:rooms.from,deck:Airflow.deck,rim:Airflow.rim}
  slices.fire={profile:well,world:well.world,well:well.id,seed:well.seed,rooms,wind:Wind,fire:Fire}
  const cityMaps=TextureGeneration.atlas.city
  slices.shading={city:{...cityMaps,verified:[cityMaps.albedo,cityMaps.normal].every(m=>Validation.hashes.includes(m.sha256)&&result.blobs.has(m.sha256))},surfaces:PBRMaterials.library,size:TextureGeneration.size,tiles:TextureGeneration.tiles.map(t=>({
    name:t.albedo.id,albedo:t.albedo,normal:t.normalAO,
    verified:[t.albedo,t.normalAO].every(x=>Validation.hashes.includes(x.sha256)&&result.blobs.has(x.sha256))
  }))}
  slices.foliage={attachments:FoliageCluster.attachments,meshes:FoliageCluster.meshes,
    orchard:FoliageCluster.orchard,sectionHash:TreeSection.orchard,levels:LOD.levels}
  slices.streaming={well,atlas:Streaming.atlas,levels:Streaming.levels,budget:Streaming.budget,bytes:Streaming.uniqueBytes,
    sections:Streaming.sections,count:TreeBlueprint.sections.length,aligned:Streaming.aligned,
    observed:Validation.verified,resources:result.blobs.size,wind:Airflow.rim}
  return slices
}

export async function generate({seed=41731,stage='WorldBuild',address=[0,0,0],day=1,scenario='warning'},build,engine){
  if(!stages.includes(stage)||!Number.isSafeInteger(seed)||seed<0||seed>0xffffffff||
    !Number.isSafeInteger(day)||day<0||day>1000000||!Array.isArray(address)||address.length!==3||
    !address.every(n=>Number.isSafeInteger(n)&&Math.abs(n)<=1000000)||
    !['warning','flying','landed','torn','nursery'].includes(scenario))throw Error('Invalid checkpoint recipe')
  const recipe={seed,address,day,scenario,size:64}
  const runner=worldFactory()
  const method={FungalOcean:'ocean',Root:'roots',Trunk:'trunks',WorldBuild:'build'}[stage]
  const r=method?await runner[method](recipe):['TreeBlueprint','Vegetation','TreeSection'].includes(stage)?
    await runner.tree(stage,recipe):await runner.wood(stage,recipe)
  const assets=r.world?.assets??r.assets??{FungalOcean:r.ocean,Root:r.roots,Trunk:r.trunks}
  const trace=r.stages??[...Object.keys(assets),'WorldBuild']
  const data=sample(assets,r)
  const descriptor={version:1,build,engine,stage,recipe,stages:trace,output:r.receipt.output,lock:digest(r.lock),
    history:assets.PlanetHistory?.history??null,resources:r.world?.validation.verified??r.blobs?.size??0,
    slices:Object.fromEntries(Object.entries(data).map(([k,v])=>[k,digest(v)]))}
  if(trace.at(-1)!==stage||!/^sha256:[a-f0-9]{64}$/.test(descriptor.output))throw Error('Invalid production stop')
  return {id:digest(descriptor),descriptor,data}
}
