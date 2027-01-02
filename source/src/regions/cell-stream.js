import {budget} from '../forest/finishes.js';
import {proxyWood} from './timber.js';
import {streamMeshes,placeCell} from './cell.js';

// Origin rebases may overtake worker payloads. Never offset the same
// vertices twice, including a prefetch promoted to the warm reserve.
export function remainingShift(site,origin,prior=[0,0,0]){
  return [site.x-origin[0]-prior[0],site.y-origin[1]-prior[1],site.z-origin[2]-prior[2]];
}

// A turn can evict an entire ward before the camera looks back. Retain only
// non-hero meshes outside the active stream. Keys never cross a day or a
// coordinate rebase. The same record identity owns the GPU allocation.
export function turnReserve(capacity=80*1024*1024){
  const cache=new Map();
  const prior=new Map();
  let epoch,bytes=0,hits=0;
  const key=(id,lod)=>id+'/'+lod;
  function remove(k,entry){
    bytes-=entry.data.byteLength;
    cache.delete(k);
  }
  return {
    restore(requests,visible,day,origin){
      const next=day+'@'+origin.join(',');
      if(epoch!==next){
        epoch=next;
        prior.clear();cache.clear();bytes=0;
      }
      for(const {site,lod} of requests){
        if(!lod||visible.get(site.id)?.lod===lod)continue;
        const k=key(site.id,lod),entry=cache.get(k);
        if(!entry)continue;
        remove(k,entry);
        visible.set(site.id,entry);
        hits++;
      }
    },
    retain(visible,day){
      for(const [id,entry] of prior){
        if(entry===visible.get(id)||entry.day!==day||!entry.lod||entry.data.byteLength>capacity)continue;
        const k=key(id,entry.lod);
        if(cache.has(k))remove(k,cache.get(k));
        cache.set(k,entry);
        bytes+=entry.data.byteLength;
      }
      prior.clear();
      for(const [id,entry] of visible)prior.set(id,entry);
      while(bytes>capacity||cache.size>192){
        const k=cache.keys().next().value;
        remove(k,cache.get(k));
      }
      return new Set(cache.values());
    },
    stats:()=>({bytes,hits,size:cache.size})
  };
}

// At most two outstanding cells. Re-evaluate priority from the latest
// frustum and flight path instead of appending to an unbounded FIFO.
export function cellStream(config,terrain,renderer,makeWorker=()=>new Worker(new URL('./cell-worker.js',import.meta.url),{type:'module'})){
  const pending=new Map(), ready=new Map(), cards=new Map();
  let cardInFlight, batch, horizon;
  const detailed=new Map();
  let worker,failed=false,warm;
  const key=(a,day,lod)=>a.id+'@'+day+'/'+lod;
  const cancel=()=>{
    worker?.terminate();
    worker=null;warm=null;
    ready.clear();pending.clear();cards.clear();cardInFlight=null;batch=null;detailed.clear();horizon=null;
  };
  const fallback=()=>{failed=true;cancel();};
  if(makeWorker && (!renderer.software || renderer.mode || config.living)){
    try {
      worker=makeWorker();
      worker.onerror=fallback;
      worker.onmessageerror=fallback;
      worker.onmessage=({data})=>{
        if(data.horizon){
          if(worker && horizon)horizon.ready=data;
          return;
        }
        if(data.details){
          if(!worker||!batch)return;
          for(const {key,vertices} of data.details)if(batch.has(key))detailed.set(key,vertices);
          batch=null;
          return;
        }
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
    // Reserve the known destination during a descent. The normal day/LOD
    // key remains authoritative; nothing is drawn until the pilot arrives.
    prepare(site,day){
      if(!worker)return;
      const id=key(site,day,0);
      warm=id;
      if(ready.has(id)||pending.has(id)||pending.size>=2)return;
      pending.set(id,performance.now());
      try{worker.postMessage({address:[site.i,site.j,site.k],lod:0,day,key:id});}
      catch{fallback();}
    },
    // Only the exact reserved cell may be staged. Return a stable record so
    // the GPU upload is reused at handoff, without drawing it during flight.
    stage(site,day,origin){
      const id=key(site,day,0);
      const payload=id===warm&&ready.get(id);
      if(!payload)return null;
      if(!payload.staged||!origin.every((x,i)=>x===payload.base[i])){
        payload.base=origin;
        payload.staged={day,lod:0,source:null,woodCount:payload.woodCount,growth:payload.growth,growthBase:[site.x,site.y,site.z],
          data:placeCell([payload.vertices],...remainingShift(site,origin,payload.shift))};
      }
      return payload.staged;
    },
    // A single low-priority batch. Discard obsolete addresses or an obsolete
    // origin before returning any geometry to the renderer.
    horizon(requests,origin){
      if(!worker)return null;
      const tiles=new Map();
      if(horizon?.ready){
        const {ready}=horizon;
        if(ready.origin.every((x,i)=>origin[i]===x)){
          const keep=new Set(requests.map(t=>t.id));
          for(const {id,vertices} of ready.horizon)if(keep.has(id))tiles.set(id,vertices);
        }
        horizon=null;
      }
      if(!horizon && requests.length && pending.size<2){
        const fresh=requests.filter(t=>!tiles.has(t.id)).slice(0,4);
        if(fresh.length){
          horizon={};
          try{worker.postMessage({horizon:{origin,requests:fresh}});}
          catch{fallback();return null;}
        }
      }
      return tiles;
    },
    // At most one transferable section batch. Never queue obsolete camera
    // frames behind cell requests. Apply translations only when consuming.
    details(requests){
      if(!worker)return null;
      const available=new Map();
      for(const {key} of requests)if(detailed.has(key))available.set(key,detailed.get(key));
      detailed.clear();
      if(!batch && !available.size && requests.length){
        batch=new Set(requests.map(({key})=>key));
        try{worker.postMessage({details:requests});}catch{fallback();return null;}
      }
      return available;
    },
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
    pump(requests,visible,day,origin,observe,hold=false){
      const start=performance.now();
      const keep=new Set(requests.map(({site,lod})=>key(site,day,lod)));
      for(const id of ready.keys())if(id!==warm&&!keep.has(id))ready.delete(id);
      let builds=0, bytes=0;
      for(const {site,lod} of requests){
        const old=visible.get(site.id);
        const id=key(site,day,lod);
        if(old?.lod===lod && old.day===day){
          // A reserve hit may have overtaken an outstanding worker reply.
          if(id!==warm)ready.delete(id);
          continue;
        }
        if(pending.has(id))continue;
        const payload=ready.get(id);
        if(worker && !payload && (visible.size||lod>0)){
          if(pending.size+ready.size-Number(ready.has(warm))<2){
            pending.set(id,performance.now());
            worker.postMessage({address:[site.i,site.j,site.k],lod,day,key:id,
              shift:[site.x-origin[0],site.y-origin[1],site.z-origin[2]]});
          }
          continue;
        }
        // Keep a completed upgrade queued for one frame when its older
        // representation can still draw. Never delay the first playable cell.
        if(hold&&payload&&(old||lod>0))continue;
        // A single oversize near cell may enter alone. Retain its previous
        // representation until the replacement is fully available.
        if(builds && (bytes+(payload?.vertices.byteLength??0)>Math.min(budget.uploads/2,1024*1024) ||
            performance.now()-start>3.5))break;
        let data,woodCount,growth;
        const dx=site.x-origin[0],dy=site.y-origin[1],dz=site.z-origin[2];
        if(payload){
          ready.delete(id);
          if(id===warm)warm=null;
          observe(payload.ms);
          if(payload.staged&&origin.every((x,i)=>x===payload.base[i])){
            visible.set(site.id,payload.staged);
            continue;
          }
          data=payload.vertices;growth=payload.growth;
          woodCount=payload.woodCount;
          const [x,y,z]=remainingShift(site,origin,payload.shift);
          if(x||y||z)for(let i=0;i<data.length;i+=10){data[i]+=x;data[i+1]+=y;data[i+2]+=z;}
        }else{
          const parts=streamMeshes(config,site,terrain.terrain(site,day),lod,g=>growth=g);
          data=placeCell(Object.values(parts),dx,dy,dz);
          woodCount=parts.wood.length/10;
          observe(performance.now()-start);
        }
        visible.set(site.id,{data,woodCount,lod,day,growth,growthBase:[site.x,site.y,site.z],
          source:config.wilds && lod===2 ? ()=>proxyWood(site,terrain.terrain(site,day).stand) : null});
        builds++;
        bytes+=data.byteLength;
      }
      return {bytes,builds};
    }
  };
}
