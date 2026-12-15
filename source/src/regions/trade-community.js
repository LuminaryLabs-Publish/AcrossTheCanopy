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

export function community(site) {
  const wind = clamp(site.wind),
    water = clamp(site.moisture),
    light = clamp(site.light);
  const support = 0.2 + 0.4 * clamp(site.age) + 0.4 * clamp(site.density);
  const access = 1 - 0.65 * clamp(site.gap);
  const fungi = site.profile === 5 || (water > 0.55 && light < 0.45);
  const food = water * (fungi ? 1 - light : light);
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
    level: best + 1,
    scores: { support, water, food, access, work: Math.min(1, work[best]) },
    anchor: site.id + '/giant0',
    capacity: Math.floor(2 + support * 6),
  };
}

// Metres on the local deck. Separate paths avoid the crossings and lift.
export function roster(site, village, time) {
  const seed = site.seed >>> 0;
  const day = time % DAY_SECONDS,
    watch = DAY_SECONDS / 2;
  const jobs = [village.job, 'Windwright', village.fungi ? 'Cap grower' : 'Grower', 'Rigger'];
  const needs = [village.wants, 'drive belt', village.fungi ? 'shade' : 'water', 'cord'];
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
