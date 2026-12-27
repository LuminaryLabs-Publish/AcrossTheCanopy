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
  const meshes=cellMeshes(config,site,terrain.terrain(site,day),lod);
  const vertices=placeCell(Object.values(meshes),0,0,0);
  self.postMessage({key,vertices,woodCount:meshes.wood.length/10},[vertices.buffer]);
};
