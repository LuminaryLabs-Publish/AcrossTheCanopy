import {sillGarden} from './rimwood.js';
import {canopyRules} from '../regions/dense.js';
import spec from '../../data/expedition.json' with {type:'json'};
import {shaft} from '../regions/ecology.js';
import {nearestSite} from '../regions/atlas.js';
import {Joinery,tint,ink,oak,hemp,glow,ember,red,brass} from '../regions/village-mesh.js';

export const opening=spec.opening;
export function startFall(s, skip=false) {
  const w=shaft(s.config.seed,...opening.well);
  const from=[w.x,opening.launchHeight,w.z+260];
  s.fall={from,seconds:0,flight:skip,damage:0,cooldown:0};
  s.chronicle.flight='free';
  s.chronicle.field.escape=skip?'flying':'warning';
  Object.assign(s.p,{x:from[0],y:from[1],z:from[2],grounded:!skip,gliding:skip,
    wings:skip?1:0,vx:0,vy:0,vz:skip?-19:0,airspeed:skip?19:0,facing:0,bank:0,spaceFlight:false});
  s.yaw=0;s.pitch=-.22;
  s.site=nearestSite(s.config,...from);
}
export function fallingBeam(f,i){
  // Deterministic 3D trajectories shared by the renderer and the hit test.
  const t=(f.seconds+1.83*i)%5;
  return [f.from[0]+Math.sin(7*i)*17+1.6*t, f.from[1]+31-i*2.1-t*t*4.6, f.from[2]-22-i*11];
}
export function stepFall(s,dt) {
  const f=s.fall;
  f.seconds+=dt;
  if(!f.flight){
    if(f.seconds>=opening.introSeconds)startFall(s,true);
    return 'opening';
  }
  f.cooldown-=dt;
  if(f.cooldown<=0)for(let i=0;i<35;i++){
    const [x,y,z]=fallingBeam(f,i);
    if(Math.hypot(Math.max(0,Math.abs(x-s.p.x)-3),y-s.p.y,z-s.p.z)<1.7){
      f.cooldown=1.1;f.damage++;s.p.vy-=3;
      s.ttl=1;s.note='Spar hit · bank away from the embers';
      break;
    }
  }
  if(f.damage>=3||s.p.grounded||f.seconds>=opening.limitSeconds)return 'retry';
  if(f.from[1]-s.p.y>=opening.drop && s.p.gliding)return 'rescued';
  return 'flying';
}

export function fallCamera(camera,f,still) {
  if(f.flight)return;
  const t=still?7:f.seconds;
  const w=Math.min(1,Math.max(0,(t-1.6)/4));
  const zoom=w*w*(3-2*w);
  const r=Math.min(1,Math.max(0,(t-8)/4));
  const pan=zoom*(1-r*r*(3-2*r));
  const [x,y,z]=f.from;
  camera.position=[x+pan*15,y+1.6+pan*30,z+3.8+pan*40];
  camera.pitch=-.09-.41*pan;camera.yaw=.16*pan;camera.fov=72+11*pan;
}
// The live renderer consumes the stream synchronously. Offline callers
// without scratch storage still receive their own immutable snapshot.
export function fallGeometry(f,origin,scratch) {
  const m=scratch??new Joinery(3100);
  m.used=0;
  const [X,Y,Z]=f.from.map((n,i)=>n-origin[i]);
  const t=f.flight?f.seconds+opening.introSeconds:f.seconds;
  const tile=tint(0x176069);
  function fire(x,y,z,size,i){
    for(let j=0;j<3;j++){
      const smoke=j===2;
      if(smoke&&size<3)continue;
      const a=i+j*1.57,w=size*(smoke?1.23:.71);
      const u=w*Math.cos(a),v=w*Math.sin(a);
      const h=size*(smoke?2.92:1.35+.18*Math.sin(6*t+a));
      const drift=(smoke?.75:.17)*size;
      const low=y+(smoke?size*.68:0);
      const begin=m.used;
      m.quad([x-u,low,z-v],[x+u,low,z+v],[x+u+drift,low+h,z+v],[x-u+drift,low+h,z-v],[0,0,smoke?37:36,a]);
      for(let k=begin;k<m.used;k+=10){
        const n=(k-begin)/10;
        m.data[k+6]=Number(n===1||n===2||n===4);
        m.data[k+7]=Number(n===2||n>=4);
      }
    }
  }
  // The small room opens directly onto the launch planks.
  if(!f.flight){
    m.box(X,Y-.2,Z+1,6,.4,7,oak);
    for(const h of [-2.9,2.9]){
      m.box(X+h,Y+1.6,Z+.9,.14,3.2,6,oak);
      m.post(X+h,Z-2.4,Y,Y+3.8,.2,ink);
    }
    for(let i=-2;i<=2;i++){
      m.box(X+i*1.13,Y+.016,Z+1,1.1,.07,6.86,i%2?ink:oak);
      m.rod([X+i*1.13,Y+.03,Z-2.45],[X+i*1.13,Y-.4,Z-5.4],.07,oak,4);
    }
    for(const side of [-1,1]){
      sillGarden(m,X+2.51*side,Y,Z-2.34,side);
      for(let j=0;j<3;j++)m.post(X+2.73*side,Z+j*2-2,Y,Y+3.1,.125,ink);
      m.rod([X+2.66*side,Y+3,Z-2.4],[X+2.66*side,Y+.2,Z+.5],.08,ink);
    }
    m.box(X+2,Y+.42,Z,1.4,.84,2.6,hemp);
    m.box(X+2,Y+.92,Z-.84,1.2,.19,.68,tint(0xe4d3af));
    m.box(X+2,Y+.9,Z+.63,1.44,.12,1.4,tile);
    m.box(X+2,Y+.94,Z+.36,1.45,.08,.09,brass);
    for(let j=0;j<3;j++)m.rod([X-1.98,Y+1,Z-j*.2],[X-2.11,Y+.99,Z-1-j*.2],.09,oak,5);
    m.box(X-2,Y+.52,Z-1,1,.96,1.8,ink);
    fire(X-2.1,Y+1,Z-1,.7,1);
  }
  // Walkways sink into the shaft in a wave, preserving the central flight lane.
  for(let i=0;i<64;i++){
    const side=i%2===0?1:-1, row=Math.floor(i/2);
    const age=Math.max(0,t-canopyRules.fire.roofDelay-row*canopyRules.fire.spreadSeconds-(i%3));
    const x=X+side*(24+(row%3)*11+Math.sin(i)*6);
    const z=Z+8-row*12;
    const y=Y-4-row*2.7+(row%3)*5-Math.min(230,age*age*canopyRules.fire.fallAcceleration);
    if(y<Y-205)continue;
    m.box(x,y,z,16,1.1,11,oak);
    if(age<2){
      const brace=[X+side*(canopyRules.well.edge-4),y-14,z+5*Math.sin(i)];
      for(const edge of [-4,4])m.rod(brace,[x-side*5,y-.41,z+edge],1.6,ink,5,.57);
    }
    if(row%2===0&&age<2){
      const link=[x+side*18,y-6,z-22];
      for(const q of [-1.2,1.2])m.rod([x+q,y,z],link,.26,hemp,3);
    }
    m.rod([x,y,z],[x+side*40,y+50,z-12],.17,ink,4);
    for(const j of [-4,4]){
      const h=4+(i*3+j+5)%5;
      m.box(x+j,y+h*.5,z,6,h,6,i%3?hemp:oak);
      const roof=i%3?tile:red;
      const left=[x+j,y+h+2.2,z-3.6],right=[x+j,y+h+2.2,z+3.6];
      for(const sign of [-1,1]){
        const eave=x+j+sign*3.7;
        m.quad([eave,y+h,z-3.6],[eave,y+h,z+3.6],right,left,roof);
        m.tri([x+j-3,y+h,z+3*sign],[x+j+3,y+h,z+3*sign],[x+j,y+h+2.2,z+3*sign],ink);
        m.box(x+j+sign*2.79,y+h*.5,z+3,.25,h,.31,ink);
      }
      m.box(x+j,y+h-.25,z+3,6,.3,.4,ink);
      for(const a of [-1,1])m.box(x+j+a*1.4,y+2.5,z+3.04,1,1.6,.08,ember);
      if(i%3||age>0)fire(x+j,y+h+.4,z,5,i+j);
    }
    if(i%6===0 && !f.flight){
      const span=Math.abs(x-X);
      for(let n=-5;n<5;n++){
        const at=(k,dz)=>[X+span*k/5,y-4+.13*k*k,z+dz];
        const u=at(n,0),v=at(n+1,0);
        m.box((u[0]+v[0])*.5,u[1],z,span*.204,.4,2.7,oak);
        for(const dz of [-1.3,1.3]){
          const a=at(n,dz),b=at(n+1,dz);
          m.post(a[0],a[2],a[1],a[1]+1.65,.096,ink);
          a[1]+=1.53;b[1]+=1.53;
          m.rod(a,b,.073,hemp,3);
        }
      }
    }
  }
  // Nets and signal lanterns at the rescue altitude also read from a dive.
  const net=Y-opening.drop-3;
  for(let i=-9;i<=9;i++){
    const z=Z-98+i*4,x=X+i*4;
    m.rod([X-36,net,z],[X+36,net,z],.078,hemp,3);
    m.rod([x,net,Z-62],[x,net,Z-134],.078,hemp,3);
    if(i%3===0)for(const side of [-1,1]){
      m.post(X+side*36,z,net,net+4,.21,oak);
      m.box(X+side*36,net+4,z,.84,1.44,.84,glow);
    }
  }
  if(f.flight)for(let i=0;i<35;i++){
    const [x,y,z]=fallingBeam(f,i).map((v,j)=>v-origin[j]);
    m.rod([x-3,y-.3,z],[x+3,y+.3,z],.35,oak,5,.26,true);
    fire(x,y,z,1.8,i);
  }
  for(let i=0;i<128;i++){
    const a=3.74*i+t*.4, r=6+13*Math.sin(i*9)**2;
    const y=Y+((i*43+5*t)%168)-135;
    const x=X+r*Math.cos(a),z=Z-((i*71)%280)+r*Math.sin(a);
    m.tri([x,y,z],[x+.16,y,z],[x+.3,y+.56,z+.1],i%2?glow:brass);
  }
  return scratch?m.data.subarray(0,m.used):m.finish();
}
