// Both Sequence and the live stream build the same local-space meshes.
import {growthSlots,connectedFrame} from './woven.js';
import {planCanopy,canopyMesh} from './dense.js';
import { timber } from './timber.js';
import { settlement } from './village.js';
import { crossings } from './routes.js';
import { streetscape } from './quarters.js';
import { inhabited } from './civilization.js';
import { fungi } from './fungi.js';

// Runtime cells cut joined sockets nearby and keep capped paths at distance.
// The sectional stream supplies close relief, twigs and cutout foliage.
export function streamMeshes(config,site,record,lod,onGrowth){
  return cellMeshes(config,site,record,lod,config.living?timber(site,record.stand,lod,true):undefined,true,onGrowth);
}
export function cellMeshes(config, site, record, lod, wood, withCrowns=true, onGrowth) {
  const {stand, caps} = record;
  const parts = { wood: wood ?? timber(site, stand, lod) };
  if(config.living&&withCrowns){
    const crown=planCanopy(site,stand,lod<2);
    parts.canopy=canopyMesh(crown,lod);
    if(lod<2){
      parts.runners=connectedFrame(crown.weave,lod);
      if(onGrowth)onGrowth(growthSlots(crown.weave));
    }
  }
  if (inhabited(site)) {
    parts.village = settlement(site, lod);
    parts.bridge = crossings(config, site, lod);
  }
  if (config.cities) parts.streets = streetscape(site, lod);
  if (config.version === 2) parts.fungi = fungi(site, lod, stand, caps);
  return parts;
}

export function placeCell(parts, x=0, y=0, z=0) {
  const data = new Float32Array(parts.reduce((sum, part) => sum + part.length, 0));
  let offset = 0;
  for (const part of parts) {
    data.set(part, offset);
    offset += part.length;
  }
  if(x===0&&y===0&&z===0)return data;
  for (let i = 0; i < data.length; i += 10) {
    data[i] += x;
    data[i+1] += y;
    data[i+2] += z;
  }
  return data;
}
