// Clockwise from the lower harbour. Public walkways and vertical service routes
// deliberately coexist with the canopy's risky, faster free-flight routes.
export const sites = [
  ['Stonewake', 'Flint & cord', 'Tenants share a sling floor beneath the old toll houses.', 0, 56, '#ffbd80'],
  [
    'Reedbank',
    'Gardens & looms',
    'The weavers grow their roofs and trade cloth for shelter.',
    0,
    -8,
    '#c2ed88',
  ],
  [
    'Brassmarket',
    'Mills & freight',
    'Mill owners set the fare. Porters keep the wheels moving.',
    64,
    -8,
    '#ffc364',
  ],
  [
    'Ventworks',
    'Steam & updrafts',
    'Ventkeepers monitor the heat below every public ascent.',
    64,
    -72,
    '#89dedc',
  ],
  [
    'Crown Hall',
    'Optics & charters',
    'The houses hold the lenses and the right to close the line.',
    0,
    -72,
    '#ecdaab',
  ],
].map(([name, tech, detail, x, z, color], id) => ({
  id,
  name,
  tech,
  detail,
  x,
  z,
  color,
  r: 16,
  y: 38 + 22 * id,
}));
export const bridges = sites.slice(1).map((b, i) => ({ a: sites[i], b, width: 4 }));
export function nearest(p) {
  return sites.reduce((best, s) =>
    Math.hypot(s.x - p.x, s.z - p.z, s.y - p.y) < Math.hypot(best.x - p.x, best.z - p.z, best.y - p.y)
      ? s
      : best,
  );
}
export const onDeck = (p, s = nearest(p)) =>
  Math.hypot(p.x - s.x, p.z - s.z) <= s.r + 0.05 && Math.abs(p.y - s.y) < 0.3;
export const spots = [
  [-3, -3],
  [3, -3],
  [-7, 2],
  [7, 4],
  [0, -8],
];
