import {jump,stepFire,districtFloor,byFire} from '../living/fall.js';
import {passageState,validPassage,restoreRim} from '../living/passage.js';
import {freshField,observe} from '../living/field.js';
import {projectObstacles} from '../living/landmarks.js';
import {actOnLog,validLog,freshLog,collectOutcome,recordWalk,passageSeconds,survey} from '../living/chronicle.js';
import { ledge } from './caverns.js';
import { journal, validJournal } from './dispatch.js';
import { joined, inhabited, nameOf, wardAt, siteFor, metric } from './civilization.js';
import { makeConfig, nearestSite, siteAt } from './atlas.js';
import { act, advance, newBook, validBook, visitor } from './trade.js';
import { airAt, stepPilot } from './soar.js';
import { createTerrain } from './routes.js';
import { villageObstacles } from './village.js';

export const prefix = 'atc:regions:v1:';
export const worldKey = (config) => prefix + 'world:' + JSON.stringify(config);
const validAddress = (a) =>
  Array.isArray(a) &&
  a.length === 3 &&
  a[1] <= 0 &&
  a.every((n) => Number.isInteger(n) && Math.abs(n) < 1e11);
const address = (site) => [site.i, site.j, site.k];
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
function landing(site) {
  return {
    x: site.x,
    y: site.y,
    z: site.z + 5,
    vx: 0,
    vy: 0,
    vz: 0,
    facing: 0,
    bank: 0,
    tilt: 0,
    airspeed: 0,
    fov: 70,
    wings: 0,
    gliding: false,
    grounded: true,
    impact: 0,
  };
}
export function recipeFor(params, storage, { currentEdition = false } = {}) {
  if (params.has('seed') || params.has('layout') || params.has('generation')) {
    const seed = Number(params.get('seed') ?? 41731),
      layout = Number(params.get('layout') ?? 0);
    const config = makeConfig(seed, { version: Number(params.get('generation') ?? 2), layout });
    if (!params.has('generation')) {
      const old = makeConfig(seed, { layout });
      try {
        if (storage?.getItem(worldKey(old)) && !storage.getItem(worldKey(config))) return old;
      } catch {
        /* Private storage may be disabled. */
      }
    }
    return config;
  }
  try {
    const prev = JSON.parse(storage.getItem(prefix + 'last'));
    if (prev && (prev.version === 2 || !currentEdition)) return makeConfig(prev.seed, prev);
  } catch {
    /* Keep unusable saves intact. */
  }
  return makeConfig(41731, { version: 2 });
}
export function unpack(config, raw) {
  if (!raw) return null;
  const data = JSON.parse(raw);
  if (
    data?.version !== 1 ||
    !validAddress(data.home) ||
    !validPassage(data.passage,config,data.chronicle?.field?.escape) ||
    (config.living && !validLog(data.chronicle,data.book?.day)) ||
    (config.cities && (!validJournal(data.book?.civic) || !inhabited(siteAt(config,...data.home)))) ||
    !validBook(data.book, config.version === 2) ||
    JSON.stringify(makeConfig(data.config.seed, data.config)) !== JSON.stringify(config)
  )
    throw new Error('Save is incompatible');
  return data;
}
export function journey(config, storage, {persistentCanopy=false,opening=false,start:scenario}={}) {
  if(config.caverns||(config.wilds&&!persistentCanopy))storage=undefined;
  const key = worldKey(config);
  let original=null, saved,
    writable = true,
    note = '';
  try {
    original=storage?.getItem(key)??null;
    saved = unpack(config, original);
  } catch {
    writable = false;
    note = 'Unreadable slot protected. Choose another seed to save.';
  }
  const start = config.caverns ? nearestSite(config,ledge.x,ledge.y,ledge.z) : siteAt(config, ...(saved?.home ?? [0, 0, 0]));
  const terrain = createTerrain(config);
  const s = {
    config,
    terrain,
    book: saved?.book ?? newBook(),
    chronicle: config.living ? saved?.chronicle??freshLog(!persistentCanopy) : null,
    p: landing(start),
    home: start,
    site: start,
    air: { x: 0, y: 0, z: 0 },
    yaw: 0,
    pitch: -0.07,
    ride: null,
    phase: 0,
    elapsed: 0,
    note,
    ttl: note ? 6 : 0,
  };
  if(config.caverns)Object.assign(s.p,ledge);
  if(config.cities)s.book.civic??=journal();
  if(s.chronicle&&persistentCanopy){
    if(!saved&&opening&&writable&&scenario){
      if(scenario.version!==1||scenario.seed!==config.seed||scenario.home!==s.home.id)throw Error('Mismatched game state');
      const {field,flight,gardens}=structuredClone(scenario);
      Object.assign(s.chronicle,{field,flight,gardens});
      if(!validLog(s.chronicle,s.book.day))throw Error('Invalid initial game state');
    }
    s.chronicle.field??=freshField(!saved&&opening&&writable);
    restoreRim(s,scenario,saved?.passage);
  }
  const tell = (text) => {
    s.note = text;
    s.ttl = 3.6;
    return text;
  };
  const docked = () =>
    !s.ride && inhabited(s.site) &&
    s.p.grounded &&
    Math.abs(s.p.y - s.site.y) < 0.08 &&
    Math.hypot(s.p.x - s.site.x, s.p.z - s.site.z) < 14.1;
  function snapshot(){
    const payload=JSON.stringify({version:1,config,home:address(s.home),book:s.book,passage:passageState(s),
      ...(s.chronicle?{chronicle:s.chronicle}:{})});
    unpack(config,payload);
    return payload;
  }
  let lastWritten=original;
  function save() {
    if (!storage || !writable) return false;
    try {
      const payload=snapshot();
      if(config.living){
        const current=storage.getItem(key);
        if(current!==lastWritten&&current!==payload){
          writable=false;
          tell('This world changed in another tab. Export your copy before reloading.');
          return false;
        }
      }
      storage.setItem(key, payload);
      lastWritten=payload;
      // Selection is owned by the editor. Background saves must never switch slots.
      return true;
    } catch {
      tell('Save unavailable. Keep this tab open.');
      return false;
    }
  }
  function visit(){
    if(s.chronicle)s.chronicle.visits[s.home.id]??=s.book.day;
  }
  visit();
  function log(action){
    if(!s.chronicle||s.fall)return;
    const backup=structuredClone({chronicle:s.chronicle,credits:s.book.credits,bag:s.book.civic.bag});
    const result=action==='return'?collectOutcome(s,storage):actOnLog(s,action,docked());
    if(!result)return;
    if((storage||result.route)&&!save()){
      s.chronicle=backup.chronicle;
      s.book.credits=backup.credits;
      // Crafting and the city desk share this bag for the life of the session.
      Object.assign(s.book.civic.bag,backup.bag);
      return 'Progress could not be saved. Export this world before leaving.';
    }
    if(result.route)return result;
    return tell(action==='return'?'Outcome recorded in your journal.':result);
  }
  if(s.chronicle?.active)log('return');
  function command(action) {
    if(s.fall){
      if(action!=='glide'&&action!=='recall')return;
      jump(s);save();
      return tell('A / D bank · Shift dives · fly between the trees');
    }
    if (action === 'recall') {
      if(s.fire)s.chronicle.field.escape='landed';
      s.site = s.home;
      s.ride = null;
      s.p = landing(s.home);
      s.yaw = 0;
      s.pitch = -0.17;
      if(config.caverns){Object.assign(s.p,ledge);s.pitch=-.07;return tell('Back at the overlook');}
      return tell('Back at ' + nameOf(s.home));
    }
    if (!docked()) return tell('Land on a round deck first.');
    const { site, book } = s;
    if (action === 'down' || action === 'up') {
      const j = site.j + (action === 'up' ? 1 : -1);
      if (j > 0) return tell('Already at the crowns.');
      const powered = visitor(book, site).hoist;
      const dest = siteAt(config, site.i, j, site.k);
      if(!joined(site,dest))return tell('No lift on this level.');
      s.ride = { from: site, to: dest, time: 0, duration: powered ? 4 : 8 };
      s.p = landing(site);
      s.p.x += 7;
      s.p.z += 14;
      s.p.grounded = false;
      s.yaw = 0.3;
      s.pitch = -0.22;
      return tell((powered ? 'Lift to ' : 'Hand winch to ') + dest.name);
    }
    const result = act(book, site, action);
    save();
    return tell(result);
  }
  const floor = (x,z,y)=>Math.max(terrain.floor(x,z,y,s.book.day),districtFloor(s,x,z,y));
  function step(input, dt) {
    const { p, book, site, ride } = s;
    s.elapsed += dt;
    s.ttl = Math.max(0, s.ttl - dt);
    stepFire(s,dt);
    if(s.fall)return;
    s.yaw = wrap(s.yaw - ((input.turn || 0) * 1.75 + (p.gliding ? (input.right || 0) * 1.45 : 0)) * dt);
    s.pitch = Math.max(-1.37, Math.min(1.32, s.pitch + (input.look || 0) * dt));
    s.air = airAt(site,p.x,p.y,p.z,book.clock,s.rim,s.fire?.seconds);
    if(byFire(s)&&s.fire?.seconds<55){
      for(const {at:[x,y,z],start} of s.rim.fire.ignitions){
        const age=s.fire.seconds-start,h=p.y-y;
        if(age<=-12||age>=7||h<0||h>110)continue;
        const gain=(1-h/110)*Math.max(0,1-Math.hypot(p.x-x,p.z-z)/(16+h*.13));
        s.air.y+=s.rim.wind.thermal*gain;
      }
    }
    advance(book, dt, undefined, site);
    if (ride) {
      const f = Math.min(1, (ride.time += dt) / ride.duration),
        t = f * f * (3 - 2 * f);
      for (const axis of ['x', 'y', 'z']) p[axis] = ride.from[axis] + (ride.to[axis] - ride.from[axis]) * t;
      p.x += 7;
      p.z += 14;
      if (f === 1) {
        s.p = landing(ride.to);
        s.ride = null;
        tell('Docked · ' + nameOf(ride.to));
      }
    } else {
      const walking=s.chronicle?.flight==='walking';
      const canFly = !walking&&book.rig === 'glider';
      const startX=p.x,startZ=p.z,grounded=p.grounded;
      if (!canFly && (input.glide || (input.jump && !p.grounded)))
        tell(walking?'Open your journal to fit the glider.':'Freight frame fitted. Swap to glider at a deck.');
      const wear=(100-(s.chronicle?.field?.condition??100))*.003;
      const load = wear + (book.cargo ? 0.7 : book.rig === 'frame' ? 0.32 : 0) + (book.tool || book.pouch ? 0.1 : 0);
      if(config.cities){p.sail=!!book.civic.bag.sail;p.runner=!!book.civic.bag.harness;}
      stepPilot(
        p,
        {
          ...input,
          yaw: s.yaw,
          pitch: s.pitch,
          space: canFly && input.space,
          glide: canFly && input.glide,
          jump: input.jump && (canFly || p.grounded),
        },
        dt,
        s.air,
        floor,
        load,
      );
      const buildings = villageObstacles(site, book.sites[site.id]);
      if(s.chronicle)buildings.push(...projectObstacles(s.chronicle,site.id));
      terrain.resolve(p, site, book.day, buildings);
      observe(s,!grounded&&p.grounded);
      if(s.fire&&!grounded&&p.grounded&&s.chronicle.field.escape==='flying'){
        s.chronicle.field.escape='landed';
        tell('Safe footing · G to glide again · M for Bell Market');
      }
      if(walking&&grounded&&p.grounded&&(input.forward||input.right))
        recordWalk(s.chronicle,Math.min(10*dt,Math.hypot(startX-p.x,startZ-p.z)));
      if (p.grounded) s.phase += Math.hypot(p.vx, p.vz) * dt * 1.65;
      if (p.impact > 3)
        tell(
          p.impact > 10 ? 'Hard arrival · hold brake earlier' : 'Landed · ' + Math.round(p.impact) + ' m/s',
        );
    }
    s.site = nearestSite(config, s.p.x, s.p.y, s.p.z);
    if(s.chronicle)survey(s);
    if(s.fire&&!ride&&p.grounded&&p.impact>0)save();
    if (!config.caverns && docked() && s.home.id !== s.site.id) {
      s.home = s.site;
      visit();
      save();
      tell('Arrived · ' + nameOf(s.site));
    }
  }
  function passage(target) {
    if(!docked() || !wardAt(s.site) || !wardAt(target) || target.id===s.site.id)return;
    const seconds=passageSeconds(s,target,metric(target,s.site));
    advance(s.book,seconds,undefined,s.site);
    s.home=s.site=target;
    visit();
    s.p=landing(target);
    s.yaw=0;
    s.pitch=-.1;
    save();
    tell('Cable passage · '+nameOf(target)+' · '+seconds+' s');
  }
  return { s, step, command, docked, save, snapshot, passage, log };
}
