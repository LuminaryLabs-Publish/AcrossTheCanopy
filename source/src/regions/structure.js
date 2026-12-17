// A world address owns its structural axes. Renderers may thin faces but
// never move a socket or derive a new landmark from a render tile.
import {landmark,skylinePair} from './growth.js';
export function structure(site){
  if(site.empty)return [];
  const main=landmark(site);
  return [main.path,...skylinePair(site,1)].map((path,i)=>{
    const id=site.id+'/giant'+(i?i+1:0);
    const branches=i?[]:main.branches;
    const buds=[{parent:id,point:path.at(-1)},...branches.map(b=>({parent:b.id,point:b.path.at(-1)}))];
    return {id,path,buds,branches};
  });
}
export const ranges=[15,40,90,180,350,700,1500,3000,8000];
export function detailAt(metres,fov=78,diameter=112){
  const projected=metres*Math.tan(fov*Math.PI/360)/Math.tan(78*Math.PI/360)*112/diameter;
  const i=ranges.findIndex(edge=>projected<edge);
  return i<0?9:i;
}
