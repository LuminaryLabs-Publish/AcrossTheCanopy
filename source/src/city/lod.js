import {profile} from '../forest/physical.js';
const policy=profile('LOD');
export const focalPixels=(height,fov)=>height/(2*Math.tan(fov*Math.PI/360));
export function projectedLevel(distance,focal,previous=-1,policyOverride=policy){
  // Geometric errors in metres for roof supports and secondary spans.
  const ppm=focal/Math.max(1,distance);
  for(let tier=0;tier<2;tier++){
    const threshold=policyOverride.maxErrorPx*(previous<0?1:
      previous<=tier?1-policyOverride.hysteresis:1+policyOverride.hysteresis);
    if(ppm*(tier===0?.64:1.38)>threshold)return tier;
  }
  return 2;
}
export function selectBand(w,c,j,eye,view,prior){
  const dy=w.top+c.offset-(j+.5)*w.height-eye[1];
  const radius=Math.hypot(eye[0]-w.x,eye[2]-w.z);
  const lateral=Math.max(0,w.radius*.59-radius,radius-w.maxReach);
  const range=Math.hypot(lateral,Math.max(0,Math.abs(dy)-.55*w.height));
  // The top section also owns the tall nursery above the rim.
  return !j&&eye[1]>=w.top?0:projectedLevel(range,
    focalPixels(view.height??2160,view.fov??70),prior);
}
export function sectionScale(height,zoom){
  return Math.min(1.65,Math.max(.52,zoom*height/2160*2.2/policy.maxErrorPx));
}
