import {siteAt} from './atlas.js';
import {airAt} from './soar.js';
import {Joinery} from './village-mesh.js';
import {workshopState} from './trade.js';
import {villageLife} from './village.js';
import {residents} from './quarters.js';

// Send the visible wards and their changed workshop records, never the
// player's journal, full trading history, or mutable simulation objects.
export function marketPose(config,{clock,day,wards,origin,player,camera},spans=[],spare){
  // Only the retired frame is writable. Keep the current pose on screen
  // while the worker writes directly into the other buffer.
  const mesh=new Joinery(0);
  if(spare?.byteLength)mesh.data=new Float32Array(spare);
  for(const {address,simple,beacon,works} of wards){
    const site=siteAt(config,...address);
    const book={clock,day,sites:{[site.id]:works},civic:{log:{['beacon/'+site.id]:beacon}}};
    const start=mesh.used;
    if(!simple){
      const {v,s,people,mill,hoist,angle,brake}=workshopState(book,site);
      const wind=airAt(site,site.x+7,site.y+9,site.z-7,clock);
      const worksMesh=villageLife(site,{...v,...s,people,mill,hoist,angle,brake},wind,clock);
      mesh.reserve(worksMesh.length);
      mesh.data.set(worksMesh,start);
      mesh.used+=worksMesh.length;
    }
    if(config.cities)residents(site,clock,book,player,camera,simple,mesh);
    const dx=site.x-origin[0],dy=site.y-origin[1],dz=site.z-origin[2];
    if(dx||dy||dz)for(let i=start;i<mesh.used;i+=10){
      mesh.data[i]+=dx;mesh.data[i+1]+=dy;mesh.data[i+2]+=dz;
    }
    spans.push({id:site.id,start,end:mesh.used});
  }
  return spare?mesh.data.subarray(0,mesh.used):mesh.finish();
}
