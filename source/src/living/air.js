import {ancientPaths} from '../regions/growth.js';
import {unit,planet} from './planet.js';
import {siteAt,STEP,HEIGHT,TOP} from '../regions/atlas.js';

const axes=new WeakMap();
function paths(site) {
  if(!axes.has(site))axes.set(site,ancientPaths(site));
  return axes.get(site);
}

// Use the exact same axes as the physics query. Yield after each site so
// an obsolete forecast can be abandoned without blocking the render loop.
export function* warmWind(config,x,y,z){
  const ix=Math.round(x/STEP),iz=Math.round(z/STEP),iy=Math.round((y-TOP)/HEIGHT);
  if(iy>1)return;
  for(let j=Math.min(0,iy-1);j<=Math.min(0,iy+1);j++){
    if(Math.abs(y-TOP-j*HEIGHT)>=HEIGHT)continue;
    for(let i=ix-1;i<=ix+1;i++)for(let k=iz-1;k<=iz+1;k++){
      if((x-i*STEP)**2+(z-k*STEP)**2>158*158)continue;
      const site=siteAt(config,i,j,k);
      if(!site.empty)paths(site);
      yield;
    }
  }
}

// Sample an obstacle cross-section at the actual height of the glider. Wind
// bends tangentially at the windward face. The wake decays downwind. Evaluate
// adjacent cells in absolute order even when neither cell is being rendered.
export function bendWind(config,x,y,z,air) {
  const v=Math.hypot(air.x,air.z);
  if(v<.001)return air;
  const u=air.x/v,w=air.z/v;
  const F=planet.flight;
  let side=0, shade=0, lift=0, narrow=0;
  const ix=Math.round(x/STEP),iz=Math.round(z/STEP),iy=Math.round((y-TOP)/HEIGHT);
  if(iy>1)return air;
  for(let j=Math.min(0,iy-1);j<=Math.min(0,iy+1);j++){
    const vertical=unit(1-Math.abs(y-TOP-j*HEIGHT)/HEIGHT);
    if(!vertical)continue;
    for(let i=ix-1;i<=ix+1;i++)for(let k=iz-1;k<=iz+1;k++){
      const dx=x-i*STEP,dz=z-k*STEP;
      const blend=vertical*unit((STEP*1.5-Math.max(Math.abs(dx),Math.abs(dz)))/32);
      if(!blend||dx*dx+dz*dz>158*158)continue;
      const site=siteAt(config,i,j,k);
      if(site.empty)continue;
      const h=y-site.y;
      for(const path of paths(site)){
        let a=path[0];
        for(let t=1;t<path.length;t++){
          const b=path[t];
          if(a[1]<=h&&b[1]>h){
            const f=(h-a[1])/(b[1]-a[1]);
            const X=x-site.x-a[0]-(b[0]-a[0])*f,Z=z-site.z-a[2]-(b[2]-a[2])*f;
            const r=Math.max(.2,a[3]+(b[3]-a[3])*f);
            const d=Math.hypot(X,Z),flow=u*X+w*Z,across=u*Z-w*X;
            const near=blend*unit(1-(d-r)/(1.8*r+3))**2;
            const wake=blend*unit(flow/r)*unit(1-flow/(5*r+4))*unit(1-Math.abs(across)/(r+.22*flow+2))**2;
            const face=unit(-flow/r+.5);
            side+=near*Math.tanh(across/r)*face;
            narrow+=near*(1-face)*unit(Math.abs(across)/r);
            shade=Math.max(shade,near*face*F.shelter+wake*F.lee);
            lift+=near*face*.12;
            break;
          }
          a=b;
        }
      }
    }
  }
  const speed=v*(1-unit(shade)+F.corridorGain*unit(narrow));
  const turn=v*Math.tanh(side)*F.deflection;
  return {x:u*speed-w*turn,y:air.y+v*unit(lift),z:w*speed+u*turn};
}
