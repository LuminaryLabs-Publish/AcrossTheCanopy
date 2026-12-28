import {siteAt} from './atlas.js';
import {airAt} from './soar.js';
import {placeCell} from './cell.js';
import {workshopState} from './trade.js';
import {villageLife} from './village.js';
import {residents} from './quarters.js';

// Send the visible wards and their changed workshop records, never the
// player's journal, full trading history, or mutable simulation objects.
export function marketPose(config,{clock,day,wards,origin,player,camera},spans=[]){
  const parts=[];
  let offset=0;
  for(const {address,simple,beacon,works} of wards){
    const site=siteAt(config,...address);
    const book={clock,day,sites:{[site.id]:works},civic:{log:{['beacon/'+site.id]:beacon}}};
    const pieces=[];
    if(!simple){
      const {v,s,people,mill,hoist,angle,brake}=workshopState(book,site);
      const wind=airAt(site,site.x+7,site.y+9,site.z-7,clock);
      pieces.push(villageLife(site,{...v,...s,people,mill,hoist,angle,brake},wind,clock));
    }
    if(config.cities)pieces.push(residents(site,clock,book,player,camera,simple));
    const part=placeCell(pieces,site.x-origin[0],site.y-origin[1],site.z-origin[2]);
    spans.push({id:site.id,start:offset,end:offset+part.length});
    parts.push(part);
    offset+=part.length;
  }
  return parts.length===1?parts[0]:placeCell(parts);
}
