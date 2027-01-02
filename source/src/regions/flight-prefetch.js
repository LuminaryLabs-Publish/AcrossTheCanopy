import { warmWind } from '../living/air.js';
import { planet } from '../living/planet.js';
import { nearestSite,STEP,HEIGHT,TOP } from './atlas.js';
import { rimSkeleton,shaft,spacing } from './ecology.js';

// Cold air obstacles and contact grids can cost a whole frame at a new
// location. Populate the same deterministic caches used by flight, never
// advance simulation, draw meshes or change the player's position here.
function* prepare(config,p){
  const {x,y,z}=p;
  const well=shaft(config.seed,Math.round(x/spacing),
    Math.round((z-planet.skywells.offset)/spacing),config.living);
  if(y>=well.bottom-540 && Math.hypot(x-well.x,z-well.z)<well.radius+360){
    rimSkeleton(well);
    yield;
  }
  const site=nearestSite(config,x,y,z);
  yield;
  yield* warmWind(config,x,y,z);
  // Thermal markers also sample wind at the site's main vent.
  if(!site.empty)yield* warmWind(config,site.x,site.y,site.z-26);
}

// Leave submission time for the visible frame when the browser starts a
// frame late or simulation has consumed its headroom. Never hold two frames
// in a row, even on a slow display. Collision queries are always synchronous.
// Once a primary cell has arrived, don't pair it with a second large
// backdrop transfer. Reconsider the optional work on the very next draw.
export function secondaryWindow(){
  let delayed=false;
  return (held,elapsed,bytes)=>{
    const busy=elapsed>4||bytes>=768*1024;
    delayed=held||(!delayed&&busy);
    return delayed;
  };
}
export function uploadWindow(){
  let held=false,previous;
  return (frameStart,now)=>{
    // A skipped refresh may still have a fresh rAF timestamp. Use both
    // elapsed wall time and the age of the latest callback.
    const gap=now-previous;
    previous=now;
    held=!held && Number.isFinite(frameStart) && (now-frameStart>4.5||gap>20);
    return held;
  };
}

const address=({x,y,z})=>[Math.round(x/STEP),Math.min(1,Math.round((y-TOP)/HEIGHT)),Math.round(z/STEP)].join('/');

// At most one current prediction plus a bounded set of travel destinations.
// Consume at most one cold site per idle callback. Do no speculative work
// on hosts without an idle scheduler or while the foreground is busy.
export function flightPrefetch(config,host=globalThis){
  if(!config.living||!host.requestIdleCallback)return null;
  const stops=new Map();
  let token=null,last='',prediction,travel,disposed=false;
  function schedule(){
    if(!disposed&&token===null)token=host.requestIdleCallback(step);
  }
  function step(deadline){
    token=null;
    if(disposed)return;
    if(deadline.timeRemaining()>=3){
      if(!travel&&stops.size){
        const [key,p]=stops.entries().next().value;
        stops.delete(key);
        travel=prepare(config,p);
      }
      if(prediction){
        if(prediction.next().done)prediction=null;
      }else if(travel?.next().done)travel=null;
    }
    if(prediction||travel||stops.size)schedule();
  }
  return {
    reserve(p){
      if(disposed||!p||!Number.isFinite(p.x+p.y+p.z)||stops.size>=12)return;
      stops.set(address(p),{x:p.x,y:p.y,z:p.z});
      schedule();
    },
    predict(p){
      if(disposed||!p.gliding)return;
      const x=p.x+2*p.vx,y=p.y+2*p.vy,z=p.z+2*p.vz;
      if(!Number.isFinite(x+y+z))return;
      const key=address({x,y,z});
      if(key===last)return;
      last=key;
      prediction=prepare(config,{x,y,z});
      schedule();
    },
    dispose(){
      disposed=true;
      if(token!==null)host.cancelIdleCallback(token);
      stops.clear();
      prediction=travel=null;
    }
  };
}
