// Shared signed lattice for growth, climate and distant canopy groups.
const {floor,imul}=Math;
const ease=t=>t*t*t*(10+t*(6*t-15));
const mix=(a,b,t)=>a+(b-a)*t;
export function hash32(seed, x, y, z) {
  let a = seed ^ imul(x, 73856093) ^ imul(y, 19349663) ^ imul(z, 83492791);
  a = imul(a ^ (a >>> 16), 0x7feb352d);
  a = imul(a ^ (a >>> 15), 0x846ca68b);
  return (a ^ (a >>> 16)) >>> 0;
}
export const hash=(seed,x,y,z)=>hash32(seed,x,y,z)/4294967296;
export function noise3(seed, x, y, z) {
  const i = floor(x),
    j = floor(y),
    k = floor(z),
    u = ease(x - i),
    v = ease(y - j);
  const row = (b, c) => mix(hash(seed, i, b, c), hash(seed, i + 1, b, c), u);
  const plane = (c) => mix(row(j, c), row(j + 1, c), v);
  return 2 * mix(plane(k), plane(k + 1), ease(z - k)) - 1;
}
