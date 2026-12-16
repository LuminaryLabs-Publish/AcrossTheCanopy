// The atlas owns support positions. Derive residents from the site seed and
// address, never from mesh instances, visit count or the order of generation.
export const DAY_SECONDS = 120;
const trades = [
  // Local work, export, import, specialist and site condition
  ['Rope yard', 'cord', 'cloth', 'Rope maker', 'caught timber'],
  ['Garden looms', 'cloth', 'cord', 'Weaver', 'wet forks'],
  ['Windmill', 'gears', 'cord', 'Millwright', 'open wind'],
  ['Vent house', 'salt', 'gears', 'Vent tender', 'warm shafts'],
  ['Signal house', 'lenses', 'salt', 'Lens grinder', 'clear sightlines'],
];
const tradesByProfile = [2, 1, 2, 3, 1, 0, 0, 2, 1, 4, 1, 0, 0, 2, 4, 4];
const first = [
  'Ava',
  'Brin',
  'Cato',
  'Dena',
  'Esta',
  'Fen',
  'Gale',
  'Hali',
  'Ivo',
  'Jun',
  'Kit',
  'Lio',
  'Mara',
  'Nim',
  'Oren',
  'Paz',
  'Rae',
  'Soli',
  'Tal',
  'Uma',
  'Vale',
  'Wren',
  'Yara',
  'Zed',
];
const last = [
  'Sedge',
  'Briar',
  'Pike',
  'Reed',
  'Burr',
  'Alder',
  'Rowan',
  'Thorn',
  'Ash',
  'Wick',
  'Stone',
  'Vale',
];
const clamp = (x) => Math.max(0, Math.min(1, Number.isFinite(x) ? x : 0.5));

const technologies = ['Subsistence', 'Craft', 'Mechanical', 'Industrial', 'Advanced'];
const classes = ['merchant', 'worker', 'artisan', 'steward'];

// Regional traditions, catch nets, foundries and freight access, in atlas order.
// The neutral depth curve preserves these baselines. The endpoints always
// reach zero and one, even on a strongly specialized profile.
const industries = [
  [0.67, 0.52, 0.76, 0.94], // Skywells
  [0.12, 0.17, 0.11, 0.24], // Dense Canopy
  [0.5, 0.62, 0.56, 0.51], // Braidwood
  [0.74, 0.84, 0.94, 0.75], // Hollow Giants
  [0.27, 0.26, 0.21, 0.27], // Fungal Canopy
  [0.46, 0.99, 0.45, 0.34], // Fallen Canopy
  [0.08, 0.15, 0.13, 0.23], // Hanging Forest
  [0.94, 0.91, 0.98, 0.96], // Windlands
  [0.25, 0.24, 0.19, 0.64], // Basin Boughs
  [0.62, 0.53, 0.82, 0.76], // Fog Basins
  [0.15, 0.09, 0.15, 0.26], // Nursery Forest
  [0.37, 0.18, 0.32, 0.42], // Veilwood
  [0.68, 0.92, 0.69, 0.58], // Shatterwood
  [0.45, 0.44, 0.61, 0.72], // Amber Groves
  [0.91, 0.72, 0.98, 0.94], // Lightning Crown
  [0.77, 0.46, 0.82, 0.81], // Sunscar
];
function tune(value, baseline) {
  const u = clamp(value);
  return u < 0.5 ? 2 * u * baseline : baseline + (2 * u - 1) * (1 - baseline);
}

// Age and exposure shape local technical traditions. Household means and
// social position use separate seed lanes, independent of those traditions.
function civilization(site, { support, access, food }) {
  const { r8, seed } = site;
  const [tradition, nets, works, freight] = industries[site.profile - 1] ?? industries[2];
  const local = 0.14 * (support - 0.65) + 0.14 * (clamp(site.wind) - 0.5) + 0.32 * ((seed & 255) / 255 - 0.5);
  const level = 1 + Math.min(4, Math.floor(5 * tune(r8.technology, clamp(tradition + local))));
  const wealth = clamp(0.68 * clamp(r8.wealth) + 0.14 * food + (0.18 * ((seed >>> 8) & 255)) / 255);
  const className = classes[(seed >>> 16) & 3];

  // Discarded fittings catch in dense old forks. Vented works reclaim
  // those fittings, while accessible decks also have established imports.
  const salvage = tune(r8.salvage, nets) * (0.65 + 0.35 * support);
  const foundry = tune(r8.foundry, works) * (0.8 + 0.2 * clamp(site.wind));
  const routes = tune(r8.commerce, freight) * (0.5 + 0.5 * access);
  const metalAccess = 0.55 * Math.sqrt(salvage * foundry) + 0.45 * routes;
  const material = metalAccess < 0.29 ? 'wood' : metalAccess < 0.57 ? 'hybrid' : 'metal';
  return {
    level,
    techName: technologies[level - 1],
    wealth,
    className,
    material,
    metalAccess,
    salvage,
    foundry,
    routes,
    salvageYield: foundry ? Math.floor(3.5 * salvage + 0.45) : 0,
    scrapCost: foundry >= 0.55 ? 1 : foundry >= 0.22 ? 2 : 3,
    metalTarget: 1 + Number(material !== 'wood') + Number(level >= 4),
    shipments: 1 + Number(routes > 0.57 && level >= 3),
  };
}

export function community(site) {
  const wind = clamp(site.wind),
    water = clamp(site.moisture),
    light = site.r8 ? clamp(site.r8.sun) * clamp(site.light) : clamp(site.light);
  const support = 0.2 + 0.4 * clamp(site.age) + 0.4 * clamp(site.density);
  const access = site.r8
    ? clamp(0.5 * support + 0.3 * clamp(site.gap) + 0.2 * (1 - Math.abs(site.r8.gyroid ?? 0)))
    : 1 - 0.65 * clamp(site.gap);
  const fungi = site.r8 ? clamp(site.r8.fungi) >= 0.5 : site.profile === 5 || (water > 0.55 && light < 0.45);
  const food = water * (fungi ? clamp(site.r8?.fungi ?? 1 - light) : light);
  const work = [0.32 + (1 - support) * 0.68, water, wind, (1 - light + water) / 2, light * access];
  // A regional craft has a head start, but local conditions can displace it.
  const usual = tradesByProfile[site.profile - 1];
  if (usual != null) work[usual] += 0.55;
  const best = work.indexOf(Math.max(...work));
  const [trade, goods, wants, job, reason] = trades[best];
  const source = fungi ? 'shelf caps' : 'grain';
  return {
    trade,
    goods,
    wants,
    job,
    reason,
    source,
    fungi,
    ...(site.r8 ? civilization(site, { support, access, food }) : { level: best + 1 }),
    scores: { support, water, food, access, work: Math.min(1, work[best]) },
    anchor: site.id + '/giant0',
    capacity: Math.floor(2 + support * 6),
  };
}

// Metres on the local deck. Separate paths avoid the crossings and lift.
export function roster(site, village, time, workshop) {
  const seed = site.seed >>> 0;
  const day = time % DAY_SECONDS,
    watch = DAY_SECONDS / 2;
  const jobs = [village.job, 'Windwright', village.fungi ? 'Cap grower' : 'Grower', 'Rigger'];
  const needs = [village.wants, 'drive belt', village.fungi ? 'shade' : 'water', 'cord'];
  if (site.r8 && workshop && workshop.metal + workshop.reserve < village.metalTarget) needs[3] = 'metal';
  return jobs.map((job, i) => {
    const x = i % 2 ? 1 : -1,
      z = i < 2 ? -1 : 1;
    const work = [x * 7, z * 4.35],
      home = [x * 4.35, z * 7];
    const early = i === 1 || i === 2;
    const onDuty = day < watch === early;
    const sinceBell = day % watch;
    const fraction = Math.min(1, sinceBell / 3);
    const u = onDuty ? fraction : 1 - fraction;
    const name = first[(seed + i * 7) % first.length] + ' ' + last[((seed >>> 9) + (i >> 1)) % last.length];
    // Walk around the inward corner instead of cutting across the stall.
    const dir = onDuty ? 1 : -1;
    const stride = u < 0.5 ? (z * dir > 0 ? 0 : Math.PI) : (-x * dir * Math.PI) / 2;
    return {
      id: site.id + '/person/' + i,
      name,
      job,
      ...(site.r8 ? household(seed, i, village.wealth) : {}),
      need: needs[i],
      sibling: site.id + '/person/' + (i ^ 1),
      shift: early ? 'Dawn' : 'Dusk',
      onDuty,
      home,
      work,
      x: x * (4.35 + 2.65 * Math.max(0, 2 * u - 1)),
      z: z * (4.35 + 2.65 * Math.max(0, 1 - 2 * u)),
      walking: fraction < 1,
      yaw: fraction < 1 ? stride : onDuty ? (z > 0 ? Math.PI : 0) : (-x * Math.PI) / 2,
    };
  });
}

function household(seed, index, villageWealth) {
  const className = classes[(seed >>> (16 + index * 2)) & 3];
  const wealth = clamp(villageWealth + 0.8 * (((seed >>> (24 + index * 2)) & 3) / 3 - 0.5));
  const wealthBand = wealth < 0.33 ? 'poor' : wealth < 0.67 ? 'comfortable' : 'wealthy';
  return { className, wealth, wealthBand };
}
