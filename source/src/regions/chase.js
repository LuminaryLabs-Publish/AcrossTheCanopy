import {projectObstacles} from '../living/landmarks.js';
import { boughs } from './caverns.js';
import { barriers } from './plots.js';
import { siteAt, HEIGHT } from './atlas.js';
import { ancientPaths } from './growth.js';
import { villageObstacles } from './village.js';

const cache = new WeakMap();
function axes(site) {
  if (!cache.has(site)) cache.set(site, ancientPaths(site));
  return cache.get(site);
}

// Sweep the lens along the actual boom against a tapered stem in three
// dimensions. The broad phase excludes wood outside the boom's reach.
export function limitBoom(origin, ray, length, path, obstruction) {
  const [x,y,z] = origin;
  for (let i=1; i<path.length; i++) {
    const a=path[i-1], b=path[i], reach=length+Math.max(a[3],b[3])*1.12+.5;
    if (x<Math.min(a[0],b[0])-reach || x>Math.max(a[0],b[0])+reach ||
        z<Math.min(a[2],b[2])-reach || z>Math.max(a[2],b[2])+reach ||
        y<Math.min(a[1],b[1])-reach || y>Math.max(a[1],b[1])+reach) continue;
    const u=b[0]-a[0], v=b[1]-a[1], w=b[2]-a[2], l=u*u+v*v+w*w || 1;
    for(let t=0;t<=length+.15;t+=.15) {
      const X=x-a[0]+t*ray[0],Y=y-a[1]+t*ray[1],Z=z-a[2]+t*ray[2];
      const f=Math.max(0,Math.min(1,(X*u+Y*v+Z*w)/l));
      const r=(a[3]+f*(b[3]-a[3]))*1.12+.36;
      if ((X-u*f)**2+(Y-v*f)**2+(Z-w*f)**2 < r*r) {
        // If the shoulder is already inside bark, use the view cutaway.
        if(t>1.15) length=Math.min(length,t-.18);
        else if(obstruction) obstruction.near=true;
        break;
      }
    }
  }
  return length;
}

export function chase(s,aspect,first,still,memory={}) {
  const {p,site,yaw,book}=s;
  const dt=Math.min(.25,Math.max(0,s.elapsed-(memory.time??s.elapsed)));
  const reset=memory.p!==p || memory.first!==first || memory.still!==still;
  const follow=(key,target,rate)=>memory[key]=reset ? target :
    memory[key]+(target-memory[key])*(1-Math.exp(-dt*rate));
  Object.assign(memory,{p,first,still,time:s.elapsed});
  const live=!still && !first;
  const speed=live && !p.grounded ? Math.min(1,Math.max(0,(p.airspeed-12)/25)) : 0;
  const lift=live && p.gliding ? Math.min(1,Math.max(-1,s.air.y/12)) : 0;
  const tilt=follow('tilt',live ? .29*p.tilt*(.5+.5*p.wings)+.035*lift : 0,7);
  const pitch=Math.max(-1.44,Math.min(1.17,s.pitch+tilt));
  const roll=follow('roll',live ? p.bank*.135 : 0,6);
  const eye=p.y+(first?1.61:1.29);
  const ray=[Math.sin(yaw)*Math.cos(pitch),-Math.sin(pitch),Math.cos(yaw)*Math.cos(pitch)];
  const desired=first ? 0 : (4.15+(live?2.65*p.wings+speed*1.35:0))/Math.min(1,Math.sqrt(aspect));
  const obstruction={near:false};
  let back=desired;
  if(!first) {
    if(pitch>0) {
      const ground=s.terrain.floor(p.x,p.z,p.y+.1,book.day);
      if(Number.isFinite(ground)) back=Math.min(back,Math.max(.15,(eye-ground-.16)/Math.sin(pitch)));
    }
    if(s.config?.caverns||s.config?.wilds)for(const edge of boughs(s.config).nearby(p.x,p.z,p.y))
      back=limitBoom([p.x,eye,p.z],ray,back,edge,obstruction);
    const local=a=>[p.x-a.x,eye-a.y,p.z-a.z];
    const here=local(site);
    for(const [[x,z],[u,v],h] of barriers(site,p.y-site.y)) {
      const dx=u-x,dz=v-z;
      for(let t=0;t<back;t+=.12) {
        const X=here[0]-x+t*ray[0], Z=here[2]-z+t*ray[2];
        const f=Math.min(1,Math.max(0,(X*dx+Z*dz)/(dx*dx+dz*dz)));
        if(here[1]+ray[1]*t<h && (X-f*dx)**2+(Z-f*dz)**2<.04){back=Math.max(.12,t-.12);break;}
      }
    }
    for(const o of [...villageObstacles(site,book.sites[site.id]),...projectObstacles(s.chronicle,site.id)])
      back=limitBoom(here,ray,back,[[o.x,0,o.z,o.r],[o.x,o.h,o.z,o.r]]);
    for(const tree of s.terrain.terrain(site,book.day).stand.trees) {
      back=limitBoom(here,ray,back,tree.path,obstruction);
      for(const b of tree.branches) if(b.path[0][3]>.28) back=limitBoom(here,ray,back,b.path,obstruction);
    }
    for(const offset of [-1,1,2]) {
      if(site.j+offset>0 || Math.abs(here[1]-offset*HEIGHT)>135) continue;
      const other=siteAt(s.config,site.i,site.j+offset,site.k);
      const origin=local(other);
      for(const path of axes(other)) back=limitBoom(origin,ray,back,path,obstruction);
    }
  }
  // Retract immediately, ease outward only after line of sight returns.
  back=memory.back=Math.min(back,follow('back',back,7));
  return {position:[p.x+ray[0]*back,eye+ray[1]*back,p.z+ray[2]*back],
    yaw,roll,pitch,fov:still?74:p.fov,aspect,near:.055,far:510,back,cutaway:!first && obstruction.near};
}
