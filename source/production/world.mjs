import {mkdirSync, readFileSync, writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {NEXUS_COMMIT} from '../src/game/content.js';
import {finishes, levels, budget} from '../src/forest/finishes.js';
import {makeTextureData} from '../src/forest/surface.js';
import {makeConfig, siteAt} from '../src/regions/atlas.js';
import {auditGrowth} from '../src/regions/growth-audit.js';
import {createTerrain} from '../src/regions/routes.js';
import {cellMeshes} from '../src/regions/cell.js';
import {villageObstacles} from '../src/regions/village.js';
import {inhabited} from '../src/regions/civilization.js';
import {moths} from '../src/regions/pollinators.js';
import {regionalPilot} from '../src/regions/flight-pose.js';
import {lightTile} from '../src/regions/skyline.js';
import {digest, installFactories, loadDocuments, provider} from './runtime.mjs';

export function normalize(input={}) {
  const {seed=41731, recipe={version:2,cities:true}, day=1, address=[0,0,0], size=256}=input;
  if (!Array.isArray(address)||address.length!==3||!address.every(Number.isSafeInteger)||
      !Number.isSafeInteger(day)||day<0||![64,256,1024,2048,4096].includes(size))
    throw RangeError('Expected three signed cell coordinates, an integer day and a supported map size.');
  return {recipe:makeConfig(seed,recipe),seed,day,address,size};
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
    return cache[lod]??=cellMeshes(config,site,terrain,lod);
  }
  const family=(part,lods)=>lods.flatMap(lod=>{
    const data=parts(lod)[part];
    return data?.length?[mesh(part+'-'+lod,data)]:[];
  });
  function pigment(material) {
    return {material,...finishes[material]};
  }
  const implementations={
    Geometry({job}) {
      const {seed,recipe,address,day}=normalize(job);
      const config=makeConfig(seed,recipe),site=siteAt(config,...address);
      if(site.empty)throw Error('Open air at '+site.id+' has no stand. Select a solid grove.');
      const terrain=createTerrain(config).terrain(site,day);
      const issues=auditGrowth(terrain.stand);
      if(issues.length)throw Error(site.id+' '+issues.join(', '));
      blobs=new Map();
      state={config,site,terrain,cache:[],assets:{}};
      return {address,origin:[site.x,site.y,site.z],stride:10,units:'metres',site:site.id};
    },
    Variation:({Geometry})=>({seed:state.site.seed,profile:state.site.name,at:Geometry.origin}),
    PBRMaterials:({Variation})=>({library:finishes,humidity:state.site.moisture,region:Variation.profile}),
    TextureGeneration({job,PBRMaterials}) {
      const size=job.size;
      if(size*size*16>budget.textureBytes)throw RangeError('Map budget exceeded');
      return {size,tiles:['bark','leaf'].map((id,k)=>{
        const {data,normal}=makeTextureData(k,size);
        return {finish:PBRMaterials.library[id],albedo:bytes(id+'-srgb',data),normalAO:bytes(id+'-normal-ao',normal)};
      })};
    },
    LOD:({Geometry})=>({stride:Geometry.stride,levels,impostor:'grove-atlas'}),
    Bark:({TextureGeneration})=>TextureGeneration.tiles[0],
    Branch:()=>({limbs:state.terrain.stand.trees.flatMap(t=>t.branches.map(b=>({id:b.id,role:b.role,path:b.path})))}),
    Root:({Branch})=>({paths:Branch.limbs.filter(b=>b.role==='root').map(b=>b.path)}),
    Leaf:({TextureGeneration})=>TextureGeneration.tiles[1],
    Moss:({PBRMaterials})=>({...pigment('moss'),coverage:PBRMaterials.humidity}),
    Fungi:({LOD})=>({meshes:family('fungi',LOD.levels),caps:state.terrain.caps.length}),
    Timber:({TextureGeneration})=>({...pigment('timber'),grain:TextureGeneration.tiles[0].normalAO}),
    Rope:()=>({...pigment('hemp'),diameter:.082}),
    Fabric:()=>pigment('fabric'),
    Metalwork:()=>({...pigment('bronze'),weathered:finishes.verdigris}),
    Fasteners:({Metalwork,Timber})=>({pin:Metalwork.material,socket:Timber.material,radius:.038}),
    GiantTree:({LOD,Root,Branch,Bark})=>({meshes:family('wood',LOD.levels),rootCount:Root.paths.length,
      branchCount:Branch.limbs.length,finish:Bark,trees:state.terrain.stand.trees.map(t=>t.id)}),
    Vegetation:({GiantTree,Leaf,Moss})=>({hosts:GiantTree.trees,foliage:Leaf,understory:Moss}),
    Buildings:({LOD,Timber,Metalwork,Fabric,Fasteners})=>({meshes:[...family('village',LOD.levels),...family('streets',LOD.levels)],
      palette:[Timber.material,Metalwork.material,Fabric.material],joint:Fasteners}),
    Bridges:({LOD,Rope,Fasteners})=>({meshes:family('bridge',LOD.levels),handline:Rope,joint:Fasteners}),
    Platforms:({Timber,LOD})=>({surface:Timber.material,levels:LOD.levels,occupied:inhabited(state.site),
      obstacles:inhabited(state.site)?villageObstacles(state.site):[]}),
    Characters:({Fabric})=>({cloth:Fabric,bind:mesh('pilot',regionalPilot({x:0,y:0,z:0,facing:0,vy:0},0,false,false))}),
    Creatures:()=>({bind:mesh('moths',moths(state.site,0))}),
    Glider:({Characters,Rope,Fasteners})=>({pilot:Characters.bind.sha256,line:Rope.material,pin:Fasteners.radius,
      deployed:mesh('rig',regionalPilot({x:0,y:0,z:0,facing:0,vy:0,wings:1,gliding:true},0,true,false))}),
    Forest:({GiantTree,Vegetation,Fungi,Creatures})=>({wood:GiantTree.meshes,hosts:Vegetation.hosts,
      understory:Fungi.meshes,pollinators:Creatures.bind}),
    Settlement:({Buildings,Platforms,Bridges,Characters,Glider})=>({geometry:[...Buildings.meshes,...Bridges.meshes],
      platforms:Platforms,actors:[Characters.bind,Glider.deployed]}),
    Biome:({Variation,Forest})=>({id:state.site.profile,name:Variation.profile,weight:state.site.distribution,trees:Forest.hosts.length}),
    Atmosphere({Biome,PBRMaterials}) {
      const tile=lightTile(state.config,state.site);
      return {profile:Biome.name,moisture:PBRMaterials.humidity,mask:bytes('sun',tile.mask),width:tile.width,size:tile.size};
    },
    Region:({Forest,Settlement,Atmosphere,Biome})=>({id:state.site.id,profile:Biome.name,sky:Atmosphere,
      meshes:[...Forest.wood,...Forest.understory,...Settlement.geometry],dynamics:[Forest.pollinators,...Settlement.actors]}),
    Optimization:({Region,LOD})=>({levels:LOD.levels.map(lod=>{
      const visible=Region.meshes.filter(m=>m.id.endsWith('-'+lod));
      return {lod,triangles:visible.reduce((n,m)=>n+m.triangles,0),resources:visible.map(m=>m.sha256)};
    })}),
    Streaming:({Optimization})=>({budget,levels:Optimization.levels,uniqueBytes:[...blobs.values()].reduce((n,v)=>n+v.byteLength,0)}),
    Validation({Streaming,Region}) {
      if (!Streaming.levels.every(l=>l.triangles>0) ||
          ![...Region.meshes,...Region.dynamics].every(m=>blobs.has(m.sha256))) throw Error('Incomplete geometry');
      for(const [sha,buf] of blobs)if(digest(buf)!==sha)throw Error('Resource changed after creation');
      return {verified:blobs.size,hashes:[...blobs.keys()].sort()};
    },
    WorldBuild:({Validation,Region,Streaming,job})=>({engine:NEXUS_COMMIT,job,region:Region,
      validation:Validation,stream:Streaming,assets:{...state.assets}})
  };
  const root=documents.get('AcrossTheCanopy');
  const registered=Object.entries(implementations).map(([id,produce])=>{
    const doc=documents.get(id);
    if(!doc||!root.steps.some(s=>s.use===id))throw Error('Missing factory '+id);
    return provider('canopy.'+id,doc.inputs,args=>{
      const asset=produce(args);
      state.assets[id]=asset;
      return {asset};
    });
  });
  const runner=installFactories(registered,documents);
  return {
    preflight(input) {return runner.preflight(root.id,normalize(input));},
    async build(input) {
      if(active)throw Error('Use a separate factory instance for concurrent builds');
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
    writeFileSync(resolve(dir,key+'.json'),JSON.stringify(build[key],null,2)+'\n');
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
