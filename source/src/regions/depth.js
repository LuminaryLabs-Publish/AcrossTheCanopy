import { gyroid } from './gyroid.js';

// Six vertical control points per property. Only edits are serialized.
// Keep the order stable so existing world keys survive a round trip.
export const bands = [0, 100, 250, 500, 1000, 3000];
export const groups = {
  Climate: 'wind moisture light age density gap',
  Growth: 'weave graft brace succession decay torsion',
  Silhouette: 'fluting grainTwist collar crownSpread leafCurl leafSize drape',
  Mycology: 'stature breadth terraces tendrils lumen hue colony',
  Architecture: 'roofPitch mastHeight trussWeight gardenScale hoistDrop beaconPower',
  Society: 'technology wealth salvage foundry commerce',
  Atmosphere: 'mist cloudiness warmth shafts spores nightTint airglow coverage mycelium turbulence',
};
export const keys = Object.values(groups).flatMap((s) => s.split(' '));
export function readCurves(input = {}) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw RangeError('Invalid depth curves');
  const result = {};
  for (const address of Object.keys(input).sort()) {
    const [p, k, b] = address.split('/');
    if (
      !Number.isInteger(+p) ||
      +p < 1 ||
      +p > 16 ||
      !keys.includes(k) ||
      !bands.includes(+b) ||
      address !== [+p, k, +b].join('/')
    )
      throw RangeError('Unknown profile control');
    const value = input[address];
    if (!Number.isFinite(value) || value < 0 || value > 1) throw RangeError('Use values between 0 and 1');
    if (value !== 0.5) result[address] = value;
  }
  return Object.freeze(result);
}
export const ramp = (a, b, x) => {
  const u = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return u * u * (3 - 2 * u);
};
const clamp = (n) => Math.min(1, Math.max(0, n));
export function tuning(config, profile, depth) {
  const out = {};
  let n = 0;
  while (n < bands.length - 2 && depth > bands[n + 1]) n++;
  const a = bands[n],
    b = bands[n + 1],
    t = ramp(a, b, depth);
  for (const key of keys) {
    const stem = profile + '/' + key + '/';
    out[key] = (config.curves[stem + a] ?? 0.5) * (1 - t) + (config.curves[stem + b] ?? 0.5) * t;
  }
  return out;
}
export function shapeSite(cfg, site, top) {
  const depthM = Math.max(0, top - site.y),
    t = tuning(cfg, site.profile, depthM);
  const g = gyroid(site.x, site.y, site.z, cfg.seed);
  for (const k of groups.Climate.split(' ')) site[k] = clamp(site[k] + t[k] - 0.5);
  site.gap = clamp(site.gap + (0.34 - Math.abs(g)) * 0.38 * t.weave);
  site.density = clamp(site.density + 0.32 * g * t.weave);
  const e=site.environment;
  const blend=e?ramp(550,1350,Math.hypot(site.x,site.z,site.y-top)):0;
  const dark = ramp(30, 500, depthM)*(1-blend)+(e?blend*(1-e.sunlight):0);
  const exposure = clamp((site.gap * 0.85 + site.light * 0.28) * (1 - site.density * 0.32));
  let fungi = clamp(
    (0.08 + 0.55 * site.distribution[4] + 0.69 * ramp(230, 1250, depthM) + 0.19 * site.moisture + 0.13 * g) *
      2 *
      t.mycelium,
  );
  // Site exposure is used for ecology. Direct illumination is tested along the solar ray at render time.
  site.light = clamp(site.light * (1 - 0.94 * dark) + 0.24 * dark * ramp(0.64, 0.96, exposure));
  if(blend){
    fungi+=blend*(clamp((.83*e.fungi+.27*site.distribution[4])*2*t.mycelium)-fungi);
    site.light+=blend*.74*(e.sunlight-site.light);
    site.density=clamp(site.density-blend*.6*ramp(-.27,.06,e.chamber));
  }
  site.r8 = Object.freeze({ ...t, seed: cfg.seed, depthM, gyroid: g, dark, sun: exposure, fungi });
}
