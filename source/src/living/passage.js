import {chartWorld} from './foundations.js';
import {skywell,wind,fire} from './weatherfront.js';
import {nearestSite} from '../regions/atlas.js';
import {startFall} from './fall.js';

const floats=['x','y','z','vx','vy','vz','facing','bank','tilt','airspeed','fov','wings','impact','brace','harness','holdTime'];
const flags=['grounded','gliding','spaceFlight','spring','sail','runner'];
const allowed=[...floats,...flags];
export function passageState(s){
  if(!s.fire)return;
  const pilot=Object.fromEntries(allowed.filter(k=>s.p[k]!==undefined).map(k=>[k,s.p[k]]));
  return {version:1,fire:s.fire,pilot,yaw:s.yaw,pitch:s.pitch};
}
export function validPassage(slot,config,phase){
  if(slot===undefined)return true; // pre-integration saves
  if(!slot||!config.living||!phase||slot.version!==1)return false;
  const {pilot:p,fire:f,yaw,pitch}=slot;
  return !!(p&&f&&f.id==='fire/'+config.seed+'/0,0'&&
    [f.seconds,f.cooldown,yaw,pitch].every(Number.isFinite)&&
    f.seconds>=0&&f.seconds<=120&&f.cooldown>=0&&f.cooldown<=1.1&&
    Number.isSafeInteger(f.damage)&&f.damage>=0&&Math.abs(pitch)<1.5&&Math.abs(yaw)<=Math.PI&&
    Object.keys(p).every(k=>allowed.includes(k))&&
    floats.slice(0,12).every(k=>Number.isFinite(p[k]))&&
    floats.every(k=>!(k in p)||Number.isFinite(p[k])&&Math.abs(p[k])<(k.length===1?7e12:1e4))&&
    flags.every(k=>!(k in p)||typeof p[k]==='boolean')&&
    typeof p.grounded==='boolean'&&typeof p.gliding==='boolean'&&!(p.grounded&&p.gliding));
}
export function restoreRim(s,scenario,slot){
  // Worker/direct simulations use the identical providers as Sequence boot.
  let rim=scenario?.rim;
  if(!rim){
    const Planet=chartWorld({job:{recipe:s.config,seed:s.config.seed,address:[0,0,0]}});
    const Skywell=skywell({Planet}),Wind=wind({Skywell});
    rim={...Skywell,wind:Wind,fire:fire({Skywell,Wind})};
  }
  if(rim.well.world!==s.config.seed||rim.fire.seed!==rim.well.seed)throw Error('Wrong Rimwatch chart');
  s.rim=rim;
  const phase=s.chronicle.field.escape;
  if(!slot){
    if(phase!=='landed')startFall(s,phase==='flying');
    return;
  }
  s.fire=slot.fire;
  if(phase==='warning')s.fall={from:rim.rooms.from,seconds:slot.fire.seconds};
  Object.assign(s.p,slot.pilot);
  s.yaw=slot.yaw;s.pitch=slot.pitch;
  s.site=nearestSite(s.config,s.p.x,s.p.y,s.p.z);
}
