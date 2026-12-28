import {budget} from '../forest/finishes.js';
import {proxyWood} from './timber.js';
import {streamMeshes,placeCell} from './cell.js';

// At most two outstanding cells. Re-evaluate priority from the latest
// frustum and flight path instead of appending to an unbounded FIFO.
export function cellStream(config,terrain,renderer,makeWorker=()=>new Worker(new URL('./cell-worker.js',import.meta.url),{type:'module'})){
  const pending=new Map(), ready=new Map(), cards=new Map();
  let cardInFlight;
  let worker,failed=false;
  const key=(a,day,lod)=>a.id+'@'+day+'/'+lod;
  const cancel=()=>{
    worker?.terminate();
    worker=null;
    ready.clear();pending.clear();cards.clear();cardInFlight=null;
  };
  const fallback=()=>{failed=true;cancel();};
  if(makeWorker && (!renderer.software || renderer.mode || config.living)){
    try {
      worker=makeWorker();
      worker.onerror=fallback;
      worker.onmessageerror=fallback;
      worker.onmessage=({data})=>{
        if(data.card){
          if(!worker||data.key!==cardInFlight)return;
          cardInFlight=null;
          // Keep no more than two unconsumed transfers during rapid turns.
          if(cards.size>=2)cards.delete(cards.keys().next().value);
          cards.set(data.key,data);
          return;
        }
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
    // Keep the coarse representation live until a full ten-view bake can
    // use its local-space payload. The key includes the day and recipe kind.
    card(a,day,kind,fallback){
      if(!worker)return fallback();
      const id=kind+'/'+a.id+'/'+day;
      const hit=cards.get(id);
      if(hit){cards.delete(id);return hit;}
      if(!cardInFlight && pending.size<2){
        cardInFlight=id;
        worker.postMessage({address:[a.i,a.j,a.k],key:id,day,card:kind});
      }
      return null;
    },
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
          const parts=streamMeshes(config,site,terrain.terrain(site,day),lod);
          data=placeCell(Object.values(parts),dx,dy,dz);
          woodCount=parts.wood.length/10;
          observe(performance.now()-start);
        }
        visible.set(site.id,{data,woodCount,lod,day,
          source:config.wilds && lod===2 ? ()=>proxyWood(site,terrain.terrain(site,day).stand) : null});
        builds++;
        bytes+=data.byteLength;
      }
      return {bytes,builds};
    }
  };
}
