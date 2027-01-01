import {finishMaps} from './finish-maps.js';
self.onmessage=({data})=>{
  const maps=finishMaps(data);
  self.postMessage(maps,[maps.albedo.buffer,maps.normalAO.buffer]);
};
