import {archMesh} from './cavern-mesh.js';
import {canopyGarden} from './epiphytes.js';
import {placeCell} from './cell.js';

export function archPayload(config,{i,lod,origin}){
  const source=archMesh(config,i,lod), offset=origin.map(x=>-x);
  const plants=canopyGarden(source,config.seed,i,lod,config.volumetric);
  return {data:placeCell([source],...offset),plants:plants.length?placeCell([plants],...offset):null};
}
