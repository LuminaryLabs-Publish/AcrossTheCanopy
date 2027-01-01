import {lerp} from '../living/metro.js';
import {fallCamera} from '../living/fall.js';

function spline(points,t){
  const v=t*(points.length-1),index=Math.min(points.length-2,Math.floor(v)),s=v-index;
  const a=points[Math.max(0,index-1)],b=points[index],c=points[index+1],d=points[Math.min(points.length-1,index+2)];
  return b.map((p,i)=>p+.5*s*(c[i]-a[i]+s*(2*a[i]-5*p+4*c[i]-d[i]+s*(3*(p-c[i])+d[i]-a[i]))));
}

export function flight(scene,time,approach=0,still=false,portrait=false,turn=0){
  const {IsometricCamera:camera,MenuCivilization:city,LivingAnimation:motion}=scene;
  const t=still?1:Math.min(1,time/motion.flightSeconds);
  const phase=t<.8?t:(.8+.2*(1-(1-(t-.8)/.2)**2));
  const pos=spline(camera.track,phase);
  const aim=spline(camera.gaze,phase);
  const speed=still?0:camera.drift;
  pos[0]+=speed*(Math.sin(time*.21)+turn*.58);
  pos[1]+=speed*.42*Math.cos(time*.32);
  const [x,y,z]=pos.map((v,i)=>v-aim[i]);
  const u=approach*approach*(3-2*approach);
  const start={};
  fallCamera(start,{from:city.home,seconds:0},false);
  if(u===1)return {...start,near:.32,far:scene.MenuLandscape.far,stage:'home'};
  // Finish the rim crossing before descending if New Journey is
  // selected while still over the canopy. Ease into the saved home axis.
  const finish=t<.8?.56:0;
  const crossing=finish?spline(camera.track,phase+(.86-phase)*Math.min(1,u/finish)):pos;
  const homeU=Math.max(0,(u-finish)/(1-finish));
  return {position:lerp(crossing,start.position,homeU),
    pitch:(Math.atan2(-y,Math.hypot(x,z))+(portrait?-.08:0))*(1-u)+start.pitch*u,
    yaw:(Math.atan2(x,z)+(portrait?-.18:0))*(1-u)+start.yaw*u,
    fov:camera.fov+(start.fov-camera.fov)*u,near:.32,far:scene.MenuLandscape.far,
    stage:u>0?'home':t<.38?'forest':t<.8?'rim':t<1?'arrival':'rimwatch'};
}
