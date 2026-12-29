import {makeConfig,cavernStart,siteAt} from './atlas.js';
import {oceanPayload} from './ocean-mesh.js';
import {rimPayload} from './long-view.js';
import {archPayload} from './arch-payload.js';
import {marketPose} from './market-motion.js';
import {lightTile,distantBlock} from './skyline.js';
import {portMesh,chartPorts} from './quarters.js';

let config;
self.onmessage=({data})=>{
  if(data.config){
    config=makeConfig(data.config.seed,data.config);
    if(data.preview)self.postMessage({cave:cavernStart(config)});
    return;
  }
  const {key,task}=data;
  if(data.pose){
    const spans=[];
    const vertices=marketPose(config,data.pose,spans,data.spare);
    self.postMessage({key,vertices,spans},[vertices.buffer]);
    return;
  }
  if(task.kind==='chart'){
    self.postMessage({key,result:chartPorts(config,siteAt(config,...task.address))});
    return;
  }
  if(task.kind==='backdrop'){
    const result=distantBlock(config,task);
    self.postMessage({key,result},[result.data.buffer,result.indices.buffer]);
    return;
  }
  if(task.kind==='sun'){
    const result=lightTile(config,task.p);
    self.postMessage({key,result},[result.mask.buffer]);
    return;
  }
  const result=task.kind==='basin'?oceanPayload(config,task):
    task.kind==='port'?portMesh(config,task):
    task.kind==='arch'?archPayload(config,task):rimPayload(config,task);
  self.postMessage({key,result},[result.data.buffer,...(result.plants?[result.plants.buffer]:[])]);
};
