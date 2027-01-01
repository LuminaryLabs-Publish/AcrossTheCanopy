// Shared by production validation, the live forest and the Rimwatch flight.
// Vite inlines the same checked .nexus controls in the worker and page.
export const controls=typeof __CANOPY_RENDER__==='undefined'?{}:__CANOPY_RENDER__;
export const settings={
  PBRMaterials:{sunStrength:2.7,indirect:0.78,normalGain:0.64},
  TextureGeneration:{detailSize:1024,coarseSize:128,repeatMetres:4},
  LOD:{maxErrorPx:2.2,hysteresis:0.18,fadeSeconds:0.34},
  Optimization:{clusterMetres:160,minInstances:24},
  Streaming:{lookahead:2.6,maxPending:2,uploadBytes:4194304},
  WorldHorizon:{near:1000,blend:240,faceSize:512,recenter:144},
  Atmosphere:{exteriorEV:0.12,interiorEV:0.67,adaptSeconds:1.35}
};
export function validate(id,c){
  const ranges={
    PBRMaterials:[[.1,8],[.1,2],[0,2]],
    TextureGeneration:[[512,1024],[64,256],[.5,16]],
    LOD:[[.5,6],[.05,.4],[.1,1]],
    Optimization:[[48,480],[4,256]],
    Streaming:[[.4,5],[1,3],[262144,4194304]],
    WorldHorizon:[[700,1500],[80,450],[128,1024],[40,300]],
    Atmosphere:[[-2,2],[-2,3],[.2,6]]
  };
  Object.keys(settings[id]).forEach((key,i)=>{
    const x=c?.[key],[a,b]=ranges[id][i];
    if(!Number.isFinite(x)||x<a||x>b||
        (key.endsWith('Size')&&(!Number.isInteger(x)||(x&(x-1))))||
        (['minInstances','maxPending','uploadBytes'].includes(key)&&!Number.isInteger(x)))
      throw Error(id+' invalid '+key);
  });
}
export function profile(id){
  const value=controls[id]??settings[id];
  validate(id,value);
  return value;
}
export const checks=Object.fromEntries(Object.keys(settings).map(id=>[id,c=>validate(id,c)]));
