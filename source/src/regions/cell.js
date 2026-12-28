// Both Sequence and the live stream build the same local-space meshes.
import {planCanopy,canopyMesh} from './dense.js';
import { timber } from './timber.js';
import { settlement } from './village.js';
import { crossings } from './routes.js';
import { streetscape } from './quarters.js';
import { inhabited } from './civilization.js';
import { fungi } from './fungi.js';

// Runtime cells keep capped, full-path trunks and light crowns at every range.
// The sectional stream supplies close relief, twigs and cutout foliage.
export function streamMeshes(config,site,record,lod){
  return cellMeshes(config,site,record,lod,config.living?timber(site,record.stand,lod,true):undefined);
}
export function cellMeshes(config, site, record, lod, wood, withCrowns=true) {
  const {stand, caps} = record;
  const parts = { wood: wood ?? timber(site, stand, lod) };
  if (config.living && withCrowns) parts.canopy=canopyMesh(planCanopy(site,stand),lod);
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
