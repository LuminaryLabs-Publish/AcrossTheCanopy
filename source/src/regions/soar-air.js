import {sea,ventLift} from '../living/ocean-floor.js';
import {rimwatch,localProfile} from '../living/rimwatch.js';
import {rimWind} from '../living/weatherfront.js';
import {vent,convection} from '../living/thermals.js';
import {bendWind} from '../living/air.js';
import { forestField } from './caverns.js';
// Regional weather shapes Nexus wind samples. The field is independent of
// draw distance, streaming order, and which site owns the player's mesh.
import { wellInfluence } from './forest-patterns.js';
import { biomeAt, STEP, HEIGHT, TOP } from './atlas.js';
import { createEngine } from 'nexusengine';
import physics from 'nexusengine/domains/physics/contract';
import state from 'nexusengine/domains/physics/state-schema';
import commands from 'nexusengine/domains/physics/command-schema';
import events from 'nexusengine/domains/physics/event-schema';
import wind from 'nexusengine/domains/physics/world/wind-field';

const clamp = (a) => Math.min(1, Math.max(0, a));
const smooth = (a) => {
  const v = clamp(a);
  return v * v * (3 - 2 * v);
};
const N = 128;
const PERIOD = 6;

// Tabulate the two one-dimensional profiles once. The engine validates and
// copies a record per sample, too costly per leaf. Linear interpolation keeps
// the same continuous sample available to players, cloth and vegetation.
function profiles() {
  const engine = createEngine({
    kits: [physics(), state(), commands(), events(), wind()],
  });
  const fields = engine.n.physicsWindField;
  for (const field of [
    { id: 'trade', kind: 'uniform', velocity: [0, 0, -3.8] },
    {
      id: 'breeze',
      kind: 'gust',
      direction: [0, 0, -1],
      speed: 0,
      gustAmplitude: 1.2,
      gustFrequencyHz: 1 / PERIOD,
    },
    {
      id: 'rim',
      kind: 'corridor',
      points: [
        [0, -52, 0],
        [0, 52, 0],
      ],
      speed: 14,
      radius: 13,
      edgeWidth: 9,
    },
  ])
    fields.defineField({ operationId: 'canopy:' + field.id, field });
  const base = fields.sample('trade').velocity[2];
  const gust = [],
    rim = [];
  for (let i = 0; i <= N; i++) {
    gust.push(fields.sample('breeze', [0, 0, 0], (PERIOD * i) / N).velocity[2]);
    const column = fields.sample('rim', [(22 * i) / N, 0, 0]);
    rim.push(column.influence * column.velocity[1]);
  }
  return { base, gust, rim };
}
let curves;
function sample(values, f) {
  const i = Math.min(N - 1, Math.floor(f * N));
  return values[i] + (values[i + 1] - values[i]) * (f * N - i);
}

/**
 * Local air velocity in metres per second, Y up. Time is simulation seconds.
 * Bright exposed north rims feed the main convection column, smaller openings
 * lift on the other three routes. Living groves also convect above heated vents.
 */
export function airAt(site, x, y, z, t = 0, rim, seconds=0) {
  if (!site || ![x, y, z, t, site.x, site.y, site.z].every(Number.isFinite))
    throw new TypeError('airAt needs a site, world coordinates and simulation time.');
  if (![site.wind ?? 0.5, site.light ?? 0.5].every(Number.isFinite))
    throw new TypeError('airAt needs finite exposure and light.');
  curves ??= profiles();
  const dx = x - site.x,
    dz = z - site.z,
    dy = y - site.y;
  const distance = Math.hypot(dx, dz);
  // At shared cell faces and layer boundaries, return to the continuous
  // prevailing wind. Adjacent sites never switch the wind abruptly.
  const u = Number.isInteger(site.i) ? x - site.i * STEP : dx;
  const v = Number.isInteger(site.k) ? z - site.k * STEP : dz;
  const w = Number.isInteger(site.j) ? y - TOP - site.j * HEIGHT : dy;
  // Only deck effects are local. Wind and light cross the ownership
  // boundary with the same warped gradients used by the forest.
  const habitat = site.config ? biomeAt(site.config, x, y, z) : site;
  const local = site.config ? smooth((1 - Math.hypot(2*u/STEP, 2*v/STEP, 2*w/HEIGHT)) * 4) :
    smooth((STEP / 2 - Math.max(Math.abs(u), Math.abs(v))) / 14) * smooth((HEIGHT / 2 - Math.abs(w)) / 14);
  const exposure = clamp(habitat.wind ?? 0.5);
  const light = clamp(habitat.light ?? 0.5);
  const shelter = (1 - smooth((distance - 7) / 16)) * (1 - smooth(Math.abs(dy) / 15));
  const breeze = (0.24 + 1.24 * exposure) * smooth(8 * exposure);
  const gain = site.config ? breeze * (1 - local * 0.79 * shelter) : 1 + local * (breeze * (1 - 0.79 * shelter) - 1);
  const phase = t / PERIOD + (x + z) * 0.004 + y * 0.003;
  const speed =
    (curves.base +
      sample(curves.gust, phase - Math.floor(phase)) * (1 + (site.config ? 1 : local) * ((habitat.r8?.turbulence ?? 0.5) - 0.5))) *
    gain;
  const angle = (t * Math.PI) / 90;
  const column = sample(curves.rim, clamp(Math.hypot(dx, dz + 26) / 22));
  const fringe = sample(curves.rim, clamp(Math.abs(distance - 26) / 22));
  // Lee sink beyond the warm rim is strongest over dark, dense growth.
  const lee = smooth((distance - 29) / 10) * (1.7 - light) * exposure;
  const lift = (0.23 + 0.77 * light) * Math.max(column, fringe * 0.41);
  // An impermeable platform breaks up the current under the last metres
  // of an approach. The strong, unobstructed column begins outside the rim.
  const leeOfDeck =
    (0.12 + 0.88 * smooth(-dz / 7)) *
    (1 - smooth((distance - 12) / 8)) *
    (1 - smooth((Math.abs(dy) - 2) / 7));
  const rise = local * (lift * (1 - 0.98 * leeOfDeck) - lee);
  // A still, sunlit opening can convect without driving the horizontal rotor.
  const localWell=site.config?.living?localProfile(site.config.seed,x,y,z):null;
  const well = wellInfluence(localWell??(site.well?.profile?null:site.well),x,y,z);
  const draft = well ? 3.5 + 1.2*Math.sin(y*.023+t*.65) : 0;
  const drift = speed*(1-.94*well);
  const air={ x: Math.sin(angle)*drift+0, y: rise*(1-well)+well*draft+0, z: Math.cos(angle)*drift+0 };
  if(site.config?.caverns||site.config?.wilds){
    const {open,warp}=forestField(site.config.seed).sample(x,y,z);
    const f=smooth(open/210);
    air.x+=(.64*Math.sin(z/147+t*.05)-air.x)*f;
    air.y+=(-.48+Math.sin(z/196)*.39-air.y)*f;
    air.z+=(-8.7+.012*warp+.24*speed-air.z)*f;
  }
  if(!site.config?.living)return air;
  air.y+=ventLift(sea(site.config.seed),x,y,z);
  air.y+=local*convection(vent(site),x,y,z,t);
  const bent=bendWind(site.config,x,y,z,air);
  return rimWind(rim?.well??rimwatch(site.config.seed),x,y,z,t,bent,rim?.wind,seconds);
}
