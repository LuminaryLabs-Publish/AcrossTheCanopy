import {bounds} from '../forest/grove-atlas.js';
import {timber} from './timber.js';
import {siteAt, makeConfig} from './atlas.js';
import {createTerrain} from './routes.js';
import {cellMeshes, placeCell} from './cell.js';

let config,terrain;
self.onmessage=({data})=>{
  if(data.config){
    config=makeConfig(data.config.seed,data.config);
    terrain=createTerrain(config);
    return;
  }
  const {key,day,address,lod}=data;
  const site=siteAt(config,...address);
  const record=terrain.terrain(site,day);
  if(data.card){
    const wood=timber(site,record.stand,0);
    let vertices=wood;
    if(data.card==='section'){
      const {fungi,village,bridge,streets}=cellMeshes(config,site,record,1);
      vertices=placeCell([wood,fungi,...(village?[village,bridge,streets]:[])].filter(Boolean),0,0,0);
    }
    self.postMessage({key,card:data.card,vertices,bounds:bounds(vertices)},[vertices.buffer]);
    return;
  }
  const meshes=cellMeshes(config,site,record,lod);
  const vertices=placeCell(Object.values(meshes),0,0,0);
  self.postMessage({key,vertices,woodCount:meshes.wood.length/10},[vertices.buffer]);
};
