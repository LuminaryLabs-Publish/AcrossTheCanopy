// Frequencies are in radians per world metre. The three waves share a warped
// frame, so neither cell boundaries nor a change in LOD can fracture a contour.
const { sin, cos } = Math;
function wave(x, y, z) {
  // The unscaled gyroid reaches +/-1.5.
  return (sin(x) * cos(y) + sin(y) * cos(z) + sin(z) * cos(x)) / 1.5;
}

export function gyroid(x, y, z, seed = 0) {
  const a = Math.imul(seed ^ (seed >>> 16), 0x7feb352d);
  const b = Math.imul(a ^ (a >>> 15), 0x846ca68b);
  const u = x + (b & 1023) + 31 * sin(0.009 * z + (a & 255));
  const v = y + ((b >>> 10) & 1023) + 24 * sin(0.013 * x + (a >>> 24));
  const w = z + (b >>> 20) + 36 * sin(0.011 * y + ((a >>> 8) & 255));
  return (
    0.58 * wave(0.009 * u, 0.011 * v, 0.009 * w) +
    0.31 * wave(0.036 * w, 0.029 * u, 0.031 * v) +
    0.11 * wave(0.079 * v, 0.084 * w, 0.089 * u)
  );
}

// Sample a metre-wide central difference, including derivatives of the warp.
export function gyroidGradient(x, y, z, seed = 0) {
  return [
    gyroid(x + 0.5, y, z, seed) - gyroid(x - 0.5, y, z, seed),
    gyroid(x, y + 0.5, z, seed) - gyroid(x, y - 0.5, z, seed),
    gyroid(x, y, z + 0.5, seed) - gyroid(x, y, z - 0.5, seed),
  ];
}
