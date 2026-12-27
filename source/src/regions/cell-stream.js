import {budget} from '../forest/finishes.js';
import {timber} from './timber.js';
import {cellMeshes,placeCell} from './cell.js';

// At most two outstanding cells. Re-evaluate priority from the latest
// frustum and flight path instead of appending to an unbounded FIFO.
export function cellStream(config,terrain,renderer,makeWorker=()=>new Worker(new URL('./cell-worker.js',import.meta.url),{type:'module'})){
  const pending=new Map(), ready=new Map();
  let worker,failed=false;
  const key=(a,day,lod)=>a.id+'@'+day+'/'+lod;
  const cancel=()=>{
    worker?.terminate();
    worker=null;
    ready.clear();pending.clear();
  };
  const fallback=()=>{failed=true;cancel();};
  if(makeWorker && (!renderer.software || renderer.mode)){
    try {
      worker=makeWorker();
      worker.onerror=fallback;
      worker.onmessageerror=fallback;
      worker.onmessage=({data})=>{
        const start=pending.get(data.key);
        pending.delete(data.key);
        if(start===undefined || !worker)return;
        ready.set(data.key,{...data,ms:performance.now()-start});
      };
      worker.postMessage({config});
    }catch {fallback();}
  }
  return {
    dispose:cancel,
    stats:()=>({worker:!!worker,failed,pending:pending.size,ready:ready.size}),
    pump(requests,visible,day,origin,observe){
      const start=performance.now();
      const keep=new Set(requests.map(({site,lod})=>key(site,day,lod)));
      for(const id of ready.keys())if(!keep.has(id))ready.delete(id);
      let builds=0, bytes=0;
      for(const {site,lod} of requests){
        const old=visible.get(site.id);
        if(old?.lod===lod && old.day===day)continue;
        const id=key(site,day,lod);
        if(pending.has(id))continue;
        const payload=ready.get(id);
        if(worker && !payload && visible.size){
          if(pending.size+ready.size<2){
            pending.set(id,performance.now());
            worker.postMessage({address:[site.i,site.j,site.k],lod,day,key:id});
          }
          continue;
        }
        // A single oversize near cell may enter alone. Retain its previous
        // representation until the replacement is fully available.
        if(builds && (bytes+(payload?.vertices.byteLength??0)>budget.uploads ||
            performance.now()-start>3.5))break;
        let data,woodCount;
        const dx=site.x-origin[0],dy=site.y-origin[1],dz=site.z-origin[2];
        if(payload){
          ready.delete(id);
          observe(payload.ms);
          data=payload.vertices;
          woodCount=payload.woodCount;
          for(let i=0;i<data.length;i+=10){data[i]+=dx;data[i+1]+=dy;data[i+2]+=dz;}
        }else{
          const parts=cellMeshes(config,site,terrain.terrain(site,day),lod);
          data=placeCell(Object.values(parts),dx,dy,dz);
          woodCount=parts.wood.length/10;
          observe(performance.now()-start);
        }
        visible.set(site.id,{data,woodCount,lod,day,
          source:config.wilds && lod===2 ? ()=>timber(site,terrain.terrain(site,day).stand,0) : null});
        builds++;
        bytes+=data.byteLength;
      }
      return {bytes,builds};
    }
  };
}
