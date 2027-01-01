import {pack} from './sections.js';

// One generation request at a time. Transfer only the instance rows.
// No shared live simulation state or WebGL handles cross the boundary.
self.onmessage=({data:{well,city,j,lod,key}})=>{
  try{
    const groups=pack(well,city,j,lod,false);
    self.postMessage({groups,key},groups.map(([,a])=>a.buffer));
  }catch(error){self.postMessage({key,error:error.message})}
};
