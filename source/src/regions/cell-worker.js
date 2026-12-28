import {skylinePatch} from './long-view.js';
import {sectionMesh} from './sections.js';
import {bounds} from '../forest/grove-atlas.js';
import {proxyWood} from './timber.js';
import {siteAt, makeConfig} from './atlas.js';
import {createTerrain} from './routes.js';
import {cellMeshes,streamMeshes, placeCell} from './cell.js';

let config,terrain;
self.onmessage=({data})=>{
  if(data.horizon){
    const {origin,requests}=data.horizon;
    const horizon=requests.map(({id,pitch,i,k})=>({id,
      vertices:skylinePatch(config.seed,pitch,i,k,origin,!!config.volumetric,config)}));
    self.postMessage({horizon,origin},horizon.map(({vertices})=>vertices.buffer));
    return;
  }
  if(data.details){
    const details=data.details.map(({key,section,level})=>({key,vertices:sectionMesh(section,level)}));
    self.postMessage({details},details.map(({vertices})=>vertices.buffer));
    return;
  }
  if(data.config){
    config=makeConfig(data.config.seed,data.config);
    terrain=createTerrain(config);
    return;
  }
  const {key,day,address,lod}=data;
  const site=siteAt(config,...address);
  const record=terrain.terrain(site,day);
  if(data.card){
    const wood=proxyWood(site,record.stand);
    let vertices=wood;
    if(data.card==='section'){
      const {fungi,village,bridge,streets,canopy}=cellMeshes(config,site,record,2,wood);
      vertices=placeCell([wood,fungi,canopy,...(village?[village,bridge,streets]:[])].filter(Boolean),0,0,0);
    }
    self.postMessage({key,card:data.card,vertices,bounds:bounds(vertices)},[vertices.buffer]);
    return;
  }
  const meshes=streamMeshes(config,site,record,lod);
  const vertices=placeCell(Object.values(meshes),0,0,0);
  self.postMessage({key,vertices,woodCount:meshes.wood.length/10},[vertices.buffer]);
};
