// Deterministic, smooth crown and folded leaf foliage for the Across the Canopy tree template.
// Output is unindexed triangles: position, normal, uv, material, shade.
const fract = (x) => x - Math.floor(x);
const hash = (n) => fract(Math.sin(n * 127.1 + 311.7) * 43758.5453);
const add = (a, b) => a.map((v, i) => v + b[i]);
const sub = (a, b) => a.map((v, i) => v - b[i]);
const mul = (a, s) => a.map((v) => v * s);
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = (a) => {
  const d = Math.hypot(...a) || 1;
  return mul(a, 1 / d);
};

/** Grow leafy crowns, twig sprays, a little moss, and hanging vines.
 * `tree` uses canopy.js's {wood:[{id,parent,path}], leaves:[{id,tip,scale}]} shape.
 */
export function growFoliage(seed = 1, lod = 0, tree) {
  if (!tree || !Array.isArray(tree.leaves)) return [];
  const out = [];
  function tri(
    a,
    b,
    c,
    material,
    shade = 0.82,
    uv = [
      [0, 0],
      [1, 0],
      [0.5, 1],
    ],
  ) {
    const n = norm(cross(sub(b, a), sub(c, a)));
    for (let i = 0; i < 3; i++) out.push(...[a, b, c][i], ...n, ...uv[i], material, shade);
  }
  function leaf(center, direction, width, length, roll, material = 4, shade = 0.88) {
    const d = norm(direction);
    let side = norm(cross(d, [0, 1, 0]));
    if (Math.hypot(...side) < 0.1) side = [1, 0, 0];
    const up = norm(cross(side, d));
    const s = add(mul(side, Math.cos(roll)), mul(up, Math.sin(roll)));
    const mid = add(center, mul(d, length * 0.52));
    const left = add(mid, mul(s, width * 0.5)),
      right = sub(mid, mul(s, width * 0.5));
    const tip = add(center, mul(d, length));
    // Two facets give each blade a gentle raised midrib without a texture.
    const ridge = add(mid, mul(up, width * 0.11));
    tri(center, left, ridge, material, shade);
    tri(center, ridge, right, material, Math.min(1, shade + 0.035));
    tri(left, tip, ridge, material, Math.min(1, shade + 0.045));
    tri(ridge, tip, right, material, shade);
  }
  function twig(a, b, radius, material = 3, shade = 0.68) {
    const axis = norm(sub(b, a));
    let u = norm(cross(axis, [0, 1, 0]));
    if (Math.hypot(...u) < 0.1) u = [1, 0, 0];
    const v = norm(cross(axis, u));
    const sides = lod === 0 ? 4 : 3;
    const ringA = [],
      ringB = [];
    for (let i = 0; i < sides; i++) {
      const t = (Math.PI * 2 * i) / sides;
      const radial = add(mul(u, Math.cos(t)), mul(v, Math.sin(t)));
      ringA.push(add(a, mul(radial, radius)));
      ringB.push(add(b, mul(radial, radius * 0.62)));
    }
    for (let i = 0; i < sides; i++) {
      const j = (i + 1) % sides;
      tri(ringA[i], ringB[i], ringB[j], material, shade);
      tri(ringA[i], ringB[j], ringA[j], material, shade + 0.04);
    }
  }
  function crown(center, scale, detail, key) {
    const [rx, ry, rz] = scale;
    // A lopsided triangulated ellipsoid makes the overlapping crowns read as airy masses.
    const lon = detail,
      lat = Math.max(3, Math.floor(detail * 0.55));
    const point = (j, i) => {
      const v = -Math.PI / 2 + (Math.PI * j) / lat;
      const u = (Math.PI * 2 * i) / lon;
      const wobble =
        1 + 0.09 * Math.sin(3 * u + key) * Math.cos(2 * v + key * 0.7) + 0.045 * Math.sin(7 * u - 3 * v);
      return [
        center[0] + Math.cos(v) * Math.cos(u) * rx * wobble,
        center[1] + Math.sin(v) * ry * wobble,
        center[2] + Math.cos(v) * Math.sin(u) * rz * wobble,
      ];
    };
    const material = lod === 0 ? 1 : 5;
    for (let j = 0; j < lat; j++)
      for (let i = 0; i < lon; i++) {
        const a = point(j, i),
          b = point(j + 1, i),
          c = point(j + 1, i + 1),
          d = point(j, i + 1);
        const shade = 0.62 + 0.28 * hash(key + j * 19 + i * 7);
        const face = (a, b, c) => {
          for (const pt of [a, b, c]) {
            const radial = norm(sub(pt, center));
            out.push(
              ...pt,
              ...radial,
              0.5 + 0.5 * radial[0],
              0.5 + 0.5 * radial[1],
              material,
              0.7 + 0.18 * radial[1] + shade * 0.1,
            );
          }
        };
        if (j < lat - 1) face(a, b, c);
        if (j > 0) face(a, c, d);
      }
  }

  const leaves = tree.leaves;

  if (lod === 0) {
    // Dense but non-uniform individual leaflets, grouped in sprays on the mass surface.
    for (let k = 0; k < leaves.length; k++) {
      const p = leaves[k],
        key = Number(seed) * 101 + k * 17.31;
      const c = p.tip,
        [rx, ry, rz] = p.scale;
      crown(c, [rx, ry, rz], 12, key);
      for (let j = 0; j < 6; j++) {
        const angle = j * 2.4 + key,
          offset = [rx * Math.cos(angle), ry * (0.15 + hash(key + j) * 0.8), rz * Math.sin(angle)];
        const fork = add(c, offset);
        twig(c, fork, 0.095, 0, 0.84);
        crown(fork, [rx * 0.72, ry * 0.58, rz * 0.71], 7, key + j);
      }
      const sprays = 13 + Math.floor(hash(key) * 8);
      for (let i = 0; i < sprays; i++) {
        const u = hash(key + i * 3.1) * Math.PI * 2;
        const h = hash(key + i * 8.7) * 1.42 - 0.42;
        const radial = Math.sqrt(Math.max(0, 1 - h * h));
        const dir = [Math.cos(u) * radial, h, Math.sin(u) * radial];
        const start = [c[0] + dir[0] * rx * 0.68, c[1] + dir[1] * ry * 0.72, c[2] + dir[2] * rz * 0.68];
        const len = 0.34 + hash(key + i * 4.9) * 0.48;
        twig(start, add(start, mul(dir, len)), 0.016 + hash(key + i) * 0.013, 3, 0.65);
        for (let q = 0; q < 4; q++) {
          const t = 0.22 + q * 0.19;
          const along = add(start, mul(dir, len * t));
          const side = norm(cross(dir, [0.2, 1, 0.3]));
          const sign = q % 2 ? -1 : 1;
          const d = norm(add(mul(dir, 0.48), mul(side, sign * (0.42 + hash(key + i * 5 + q) * 0.2))));
          leaf(
            along,
            d,
            0.12 + hash(key + i + q * 11) * 0.09,
            0.32 + hash(key + i * 2 + q) * 0.24,
            u + q,
            4,
            0.78 + hash(key + q) * 0.18,
          );
        }
      }
      // A few epiphytic moss patches sit on the shaded undersides.
      for (let m = 0; m < 2; m++) {
        const x = (hash(key + 77 + m) * 1.3 - 0.65) * rx;
        const z = (hash(key + 91 + m) * 1.3 - 0.65) * rz;
        const y = c[1] - ry * (0.46 + hash(key + 98 + m) * 0.15);
        const w = 0.18 + rx * 0.06;
        const a = [c[0] + x - w, y, c[2] + z],
          b = [c[0] + x, y + 0.05, c[2] + z - w],
          d = [c[0] + x + w, y, c[2] + z],
          e = [c[0] + x, y + 0.035, c[2] + z + w];
        tri(a, b, d, 2, 0.65);
        tri(a, d, e, 2, 0.72);
      }
    }
    // Fine trailing lianas connect canopy clusters and end in small leaf fans.
    for (let k = 0; k < Math.min(16, leaves.length - 1); k += 2) {
      const a = leaves[k].tip,
        s = leaves[k].scale;
      const drop = 1.2 + hash(Number(seed) + k * 8) * 2.1;
      const b = [
        a[0] + (hash(k + 9) - 0.5) * s[0] * 0.55,
        a[1] - drop,
        a[2] + (hash(k + 4) - 0.5) * s[2] * 0.55,
      ];
      const mid = [(a[0] + b[0]) / 2 + (hash(k + 3) - 0.5) * 0.55, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];
      twig(a, mid, 0.022, 3, 0.7);
      twig(mid, b, 0.018, 3, 0.68);
      for (let q = 0; q < 3; q++)
        leaf(
          [b[0], b[1] + q * 0.11, b[2]],
          [hash(k + q) - 0.5, 0.55, hash(k + q + 20) - 0.5],
          0.14,
          0.32,
          q,
          4,
          0.84,
        );
    }
  } else {
    // Two triangles per cluster. The shader expands them around the tip in view space.
    const step = lod === 1 ? 1 : Math.ceil(leaves.length / (lod === 2 ? 30 : 8));
    for (let k = 0; k < leaves.length; k += step) {
      const { tip, scale } = leaves[k];
      const radius = scale[0] * (lod === 1 ? 0.49 : lod === 2 ? 0.78 : 1.12);
      for (const [u, v] of [
        [0, 0],
        [1, 0],
        [0, 1],
        [1, 0],
        [1, 1],
        [0, 1],
      ]) {
        out.push(...tip, 0, 1, 0, u, v, 5, radius);
      }
    }
  }
  // LOD 0 geometry stays within the 60k-triangle contract for the authored tree.
  return out;
}
