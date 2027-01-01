import {instancedGroups} from './instance-groups.js';
import {district} from '../living/metro.js';
import {batch,blocks,machines} from './terraces.js';
import {grove} from './grove.js';

export function cityBatch(w,c,j,lod,menu){
  const g=batch(),row=district(w,c,j);
  blocks(g,c,row,lod);
  machines(g,c,row,lod);
  if(!j||lod<2||menu)grove(g,w,j,menu,lod);
  return g.groups;
}

export function pack(w,c,j,lod,menu){
  return Array.from(cityBatch(w,c,j,lod,menu),([shape,data])=>instancedGroups(shape,data)).flat();
}
