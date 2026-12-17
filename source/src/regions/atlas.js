import {wardAt} from './civilization.js';
import { blendStand, ecology, localShaft } from './ecology.js';
import { forestField } from './caverns.js';
import { gyroid } from './gyroid.js';
import { growthPattern, wellColumn } from './forest-patterns.js';
import { ramp, readCurves, shapeSite } from './depth.js';
// Each lattice cell owns one grove. Signed coordinates are identities, never LOD keys.
export const STEP = 112,
  HEIGHT = 72,
  TOP = 96;
export const profiles = [
  // exposure, moisture, light, age, density, open space
  ['Skywells', 0.82, 0.34, 0.92, 0.77, 0.29, 0.95],
  ['Dense Canopy', 0.26, 0.72, 0.52, 0.83, 0.99, 0.21],
  ['Braidwood', 0.46, 0.58, 0.71, 0.92, 0.79, 0.36],
  ['Hollow Giants', 0.21, 0.7, 0.32, 0.98, 0.55, 0.53],
  ['Fungal Canopy', 0.22, 0.96, 0.24, 0.88, 0.81, 0.32],
  ['Fallen Canopy', 0.36, 0.77, 0.44, 0.96, 0.69, 0.42],
  ['Hanging Forest', 0.32, 0.81, 0.46, 0.66, 0.75, 0.46],
  ['Windlands', 0.98, 0.25, 0.96, 0.53, 0.35, 0.82],
  ['Basin Boughs', 0.31, 0.89, 0.61, 0.67, 0.84, 0.33],
  ['Fog Basins', 0.16, 0.99, 0.32, 0.78, 0.65, 0.47],
  ['Nursery Forest', 0.48, 0.65, 0.83, 0.22, 0.88, 0.51],
  ['Veilwood', 0.27, 0.91, 0.47, 0.76, 0.82, 0.37],
  ['Shatterwood', 0.77, 0.33, 0.73, 0.93, 0.49, 0.63],
  ['Amber Groves', 0.51, 0.38, 0.72, 0.86, 0.55, 0.44],
  ['Lightning Crown', 0.96, 0.47, 0.93, 0.97, 0.38, 0.71],
  ['Sunscar', 0.73, 0.09, 0.99, 0.67, 0.36, 0.89],
];
export const controls = {
  gap: ['Opening', -0.4, 0.4],
  wind: ['Wind', -0.4, 0.4],
  moisture: ['Moisture', -0.4, 0.4],
  density: ['Density', -0.4, 0.4],
  age: ['Maturity', -0.4, 0.4],
  disturbance: ['Storms', 0, 1],
  blend: ['Edge falloff', 0.1, 1],
  orientation: ['Bearing °', 0, 360],
  depth: ['Depth bias', 0, 1],
  shape: ['Region span (cells)', 1, 6],
};
export const defaults = {
  gap: 0,
  wind: 0,
  moisture: 0,
  density: 0,
  age: 0,
  disturbance: 0.25,
  blend: 0.55,
  orientation: 0,
  depth: 0.45,
  shape: 2,
};
export const layouts = [
  ['Confluence', 3, 1, 8, 5, 6, 7],
  ['Deadwood', 6, 5, 4, 7, 2, 3],
  ['High sails', 8, 7, 1, 4, 6, 5],
];
export function makeConfig(seed = 41731, changes = {}) {
  const recipe = { version: changes.version ?? 1, seed: Number(seed), layout: changes.layout ?? 0 };
  if (
    !Number.isSafeInteger(recipe.seed) ||
    recipe.seed < 0 ||
    recipe.seed > 0xffffffff ||
    !Number.isInteger(recipe.layout) ||
    !layouts[recipe.layout] ||
    ![1, 2].includes(recipe.version)
  )
    throw new RangeError('Use a whole seed from 0 to 4294967295 and a known layout.');
  for (const [key, [label, min, max]] of Object.entries(controls)) {
    const value = changes[key] ?? defaults[key];
    if (!Number.isFinite(value) || value < min || value > max) throw new RangeError(label + ' outside range');
    recipe[key] = value;
  }
  const weights = changes.weights ?? profiles.map((_, i) => +(i < 8));
  if (
    !Array.isArray(weights) ||
    weights.length !== profiles.length ||
    !weights.some((v) => v > 0) ||
    [...weights].some((v) => !Number.isFinite(v) || v < 0 || v > 4)
  )
    throw new RangeError('Choose at least one region. Weights must be between 0 and 4.');
  if (recipe.version === 2) recipe.curves = readCurves(changes.curves);
  if (recipe.version === 2 && changes.cities === true) recipe.cities = true;
  if (recipe.cities && changes.caverns === true) recipe.caverns = true;
  const out={ ...recipe, weights: Object.freeze([...weights]) };
  if(recipe.cities && !recipe.caverns && changes.wilds===true){
    // Civic planning must see exactly the old recipe, including depth edits.
    Object.defineProperty(out,'foundation',{value:Object.freeze({...out})});
    out.wilds=true;
    if(changes.volumetric===true)out.volumetric=true;
  }
  return Object.freeze(out);
}

function mix(v) {
  v = Math.imul(v ^ (v >>> 16), 0x7feb352d);
  v = Math.imul(v ^ (v >>> 15), 0x846ca68b);
  return (v ^ (v >>> 16)) >>> 0;
}
function hash(seed, i, j, k) {
  return mix(
    mix(mix(seed ^ mix(i) ^ Math.trunc(i / 4294967296)) ^ mix(j + 379) ^ Math.trunc(j / 4294967296)) ^
      mix(k + 829) ^
      Math.trunc(k / 4294967296),
  );
}
const unit = (n) => mix(n) / 4294967296;
const clip = (n) => Math.min(1, Math.max(0, n));
const floor = Math.floor;
// Smooth seeded fields make the same boundary available from either side.
function field(seed, x, y, z) {
  let v = 0;
  for (let a = floor(x); a <= floor(x) + 1; a++)
    for (let b = floor(y); b <= floor(y) + 1; b++)
      for (let c = floor(z); c <= floor(z) + 1; c++) {
        v +=
          (1 - Math.abs(x - a)) * (1 - Math.abs(y - b)) * (1 - Math.abs(z - c)) * unit(hash(seed, a, b, c));
      }
  return v;
}
const memo = new WeakMap();
export function siteAt(config, i, j, k) {
  if (![i, j, k].every(Number.isSafeInteger) || j > 0) throw new RangeError('Invalid grove coordinates');
  i += 0;
  j += 0;
  k += 0;
  const id = i + ':' + j + ':' + k;
  let cache = memo.get(config);
  if (!cache) memo.set(config, (cache = new Map()));
  if (cache.has(id)) return cache.get(id);
  const cfg = config.weights ? config : makeConfig(config.seed),
    seed = hash(cfg.seed, i, j, k);
  const angle = (cfg.orientation * Math.PI) / 180,
    cs = Math.cos(angle),
    sn = Math.sin(angle);
  const u = i * cs - k * sn,
    v = k * cs + i * sn;
  const scores = [],
    layout = layouts[cfg.layout];
  // Profile control points are blended into the same infinite noise field.
  const pins = [
    [0, 0, 0],
    [0, 0, -1],
    [1, 0, 0],
    [0, -1, 0],
    [0, -1, -1],
    [1, -1, 0],
  ];
  let total = 0,
    best = 0;
  for (let n = 0; n < profiles.length; n++) {
    let s = field(cfg.seed + n * 737, u / cfg.shape + 0.41, j / cfg.shape + 0.23, v / cfg.shape + 0.68);
    s += 0.23 * unit(seed + n * 7919);
    s += 0.3 * cfg.depth * (j === 0 ? 1 : -1) * (profiles[n][3] - 0.55);
    for (let t = 0; t < pins.length; t++)
      if (layout[t + 1] === n + 1) {
        const [a, b, c] = pins[t];
        s += 1.7 * Math.exp(-((u - a) ** 2 + (j - b) ** 2 + (v - c) ** 2) / (0.22 + cfg.blend * 0.37));
      }
    const weight = cfg.weights[n] * Math.exp((s - 0.5) * (11 - 6 * cfg.blend));
    total += weight;
    scores.push(weight);
    if (weight > scores[best]) best = n;
  }
  const distribution = scores.map((w) => w / total);
  const site = {
    id,
    i,
    j,
    k,
    seed,
    profile: best + 1,
    name: profiles[best][0],
    climate: profiles[best][0],
    distribution: Object.freeze(distribution),
    aperture: cfg.gap,
    orientation: cfg.orientation,
    disturbance: cfg.disturbance,
  };
  for (const [idx, key] of ['wind', 'moisture', 'light', 'age', 'density', 'gap'].entries()) {
    const average = distribution.reduce((s, w, n) => s + w * profiles[n][idx + 1], 0);
    site[key] = clip(
      0.64 * profiles[best][idx + 1] +
        0.36 * average +
        (cfg[key] ?? 0) +
        0.12 * (unit(seed + idx + 89) - 0.5) -
        (key === 'light' ? cfg.depth * 0.65 * (1 - Math.exp(j / 5)) : 0),
    );
  }
  const origin = i === 0 && j === 0 && k === 0;
  site.x = i * STEP + (origin ? 0 : 12 * unit(seed + 27) - 6);
  site.y = TOP + j * HEIGHT + (origin ? 0 : 10 * unit(seed + 39) - 5);
  site.z = k * STEP + (origin ? 0 : 12 * unit(seed + 55) - 6);
  if (cfg.version === 2) {
    Object.defineProperty(site, 'config', { value: cfg });
    if(cfg.wilds)blendStand(site,profiles,cfg.seed);
    shapeSite(cfg, site, TOP);
    if(cfg.caverns) {
      const spatial=forestField(cfg.seed).sample(site.x,site.y,site.z);
      site.spatial=Object.freeze(spatial);
      site.empty=spatial.open > -145;
      site.density=clip(site.density*.45+.55*spatial.density);
    }
    site.pattern = growthPattern(site);
    if(cfg.wilds){
      const w=localShaft(cfg.seed,site.x,site.z);
      const spatial=forestField(cfg.seed).sample(site.x,site.y,site.z);
      site.spatial=Object.freeze(spatial);
      site.well=w&&site.y>w.bottom-190?w:null;
      site.empty=spatial.open > -145 || !!(site.well &&
        Math.hypot(site.x-w.x,site.z-w.z)<w.radius+103);
      if(cfg.volumetric&&!site.empty&&site.environment.chamber>.035&&
          Math.hypot(site.x,site.y-TOP,site.z)>850&&!wardAt(siteAt(cfg.foundation,i,j,k))){
        site.empty=true;
        site.naturalCavern=true;
      }
    }else site.well = site.empty ? null : wellColumn(j === 0 ? site : siteAt(cfg,i,0,k), j, STEP, HEIGHT);
  }
  if (cache.size >= 1024) cache.delete(cache.keys().next().value);
  cache.set(id, Object.freeze(site));
  return site;
}
export function nearestSite(config, x, y, z) {
  return siteAt(
    config,
    Math.round(x / STEP),
    Math.min(0, Math.round((y - TOP) / HEIGHT)),
    Math.round(z / STEP),
  );
}
export function neighbors(config, { i, j, k }) {
  const out = [
    [0, 0, -1],
    [1, 0, 0],
    [0, 0, 1],
    [-1, 0, 0],
    [0, -1, 0],
    [0, 1, 0],
  ];
  return out.filter(([, b]) => b + j <= 0).map(([a, b, c]) => siteAt(config, i + a, j + b, k + c));
}

// Ownership, saves and route addresses stay on the lattice. Ecology is
// sampled in world metres. Warp the interpolation coordinates continuously
// in three axes, relaxing the warp near deck centres to keep named harbours.
export function biomeAt(config, x, y, z) {
  if (config.version !== 2) return nearestSite(config,x,y,z);
  const X=x/STEP, Y=(y-TOP)/HEIGHT, Z=z/STEP;
  const d=Math.hypot(X-Math.round(X),Y-Math.round(Y),Z-Math.round(Z));
  const amount=ramp(.09,.44,d)*(.33+.28*config.blend);
  const a=X+amount*gyroid(x,y,z,config.seed^0x1742);
  const b=Math.min(0,Y+amount*gyroid(z,x,y,config.seed^0x7bb3));
  const c=Z+amount*gyroid(y,z,x,config.seed^0xac59);
  const i=floor(a), j=floor(b), k=floor(c);
  const u=ramp(0,1,a-i),v=ramp(0,1,b-j),w=ramp(0,1,c-k);
  const distribution=Array(profiles.length).fill(0);
  const climate={light:0, moisture:0, density:0, gap:0, wind:0};
  const r8={mist:0,warmth:0,shafts:0,cloudiness:0,nightTint:0,airglow:0, sun:0, turbulence:0};
  for(let corner=0;corner<8;corner++){
    const weight=(corner&1?u:1-u)*(corner&2?v:1-v)*(corner&4?w:1-w);
    if(!weight) continue;
    const site=siteAt(config,i+(corner&1),j+((corner>>1)&1),k+(corner>>2));
    for(let n=0;n<profiles.length;n++) distribution[n]+=weight*site.distribution[n];
    for(const key in climate) climate[key]+=weight*site[key];
    for(const key in r8) r8[key]+=weight*site.r8[key];
  }
  const best=distribution.indexOf(Math.max(...distribution));
  if(config.wilds){
    const env=ecology(config.seed,x,y,z,profiles,!!config.volumetric);
    const t=ramp(550,1350,Math.hypot(x,z,y-TOP));
    const well=localShaft(config.seed,x,z);
    const inside=well && y>well.bottom && Math.hypot(x-well.x,z-well.z)<well.radius;
    const open=forestField(config.seed).sample(x,y,z).open;
    const name=inside?'Skywells':open>0?'The Underbough':t>.5?env.name:profiles[best][0];
    const environment=env.environment;
    if(environment){
      climate.light+=(environment.sunlight-climate.light)*t*.58;
      r8.mist+=(environment.water-r8.mist)*t*.42;
      r8.warmth+=(environment.temperature-r8.warmth)*t*.45;
      r8.airglow+=(environment.fungi-r8.airglow)*t*.48;
    }
    return {environment,...climate,r8,distribution,profile:best+1,name:!inside&&name==='Skywells'?'Skywell Fringe':name,ecology:env.weights,foliage:[...env.color,t*.72]};
  }
  return {...climate,r8,distribution,profile:best+1,name:profiles[best][0]};
}

// Preview only. Find open air in the generated world without carving a route.
export function cavernStart(config){
  for(let i=54;i<74;i++)for(let k=9;k<35;k++){
    const x=i*STEP,y=TOP-1500,z=k*STEP;
    if([0,1,2,3].every(n=>nearestSite(config,x,y,z-n*STEP).naturalCavern))
      return {x,y,z};
  }
  return null;
}
