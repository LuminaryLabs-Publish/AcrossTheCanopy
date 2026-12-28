import {placeCell} from './cell.js';
import {marketPose} from './market-motion.js';

// One in-flight pose and one completed pose. Motion can never hold up the
// pilot, and a late frame cannot put people in a different town or origin.
export function marketStream(config,create=()=>new Worker(new URL('./scenery-worker.js',import.meta.url),{type:'module'})){
  let worker,pending,latest,spare,failed=false;
  const dispose=()=>{
    worker?.terminate();
    worker=pending=latest=spare=null;
  };
  const fail=()=>{failed=true;dispose();};
  if(config.living)try{
    worker=create();
    worker.onmessage=({data})=>{
      if(!worker||pending!==data.key)return;
      spare=latest?.vertices.buffer;
      latest=data;
      pending=null;
    };
    worker.onerror=worker.onmessageerror=fail;
    worker.postMessage({config});
  }catch{fail();}
  return {
    dispose,
    stats:()=>({worker:!!worker,failed}),
    update(places,book,p,camera,origin){
      if(!places.length){latest=null;return null;}
      const key=[origin,book.day].join('/');
      if(!pending){
        const wards=places.map(({site:a,simple})=>({address:[a.i,a.j,a.k],simple,
          beacon:!!book.civic?.log['beacon/'+a.id],works:book.sites[a.id]}));
        const pose={wards,clock:book.clock,day:book.day,origin,player:{x:p.x,z:p.z},camera};
        if(worker)try{
          pending=key;
          worker.postMessage({key,pose,spare},spare?[spare]:[]);
          spare=null;
        }catch{fail();}
        if(!worker)return marketPose(config,pose);
      }
      if(latest?.key!==key)return null;
      // An adjacent ward entering/leaving the frustum must not blink out
      // every other character. Keep only the intersection until the next pose.
      const keep=latest.spans.filter(({id})=>places.some(({site})=>site.id===id));
      if(!keep.length)return null;
      if(keep.length===latest.spans.length)return latest.vertices;
      const pieces=keep.map(({start,end})=>latest.vertices.subarray(start,end));
      return pieces.length===1?pieces[0]:placeCell(pieces);
    }
  };
}
