import {groundCover} from './environment.js';
// Secondary growth samples the finished surface in world coordinates. It never
// advances the parent seed stream or enters the navigation/collision mesh.
import { Joinery, sin, cos, tau } from './village-mesh.js';
import { forestField, flightLevel, ledge } from './caverns.js';

export const sprite = { fern: 31, vine: 32, willow: 33, moss: 34, leaf: 35, petal: 37 };
const { fern, vine, willow, moss, leaf, petal } = sprite;

// Each broad leaflet has a central crease. Larger sprays use two bent
// segments with the stem fixed to the attachment point, never camera-facing.
function sprig(m, kind, x, y, z, size, spread, heading, lean, pigment) {
  const sx = cos(heading),
    sz = sin(heading),
    width = spread * 0.5;
  const folded = kind === leaf || kind === petal;
  const steps = folded ? 4 : size > 0 && size < 4 ? 2 : 1;
  let prior;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const bend = size * lean * t * (0.58 + 0.42 * t);
    const center = [x - sz * bend, y + size * t * (folded ? 1.85 - 1.08 * t : 1), z + sx * bend];
    const side = width * (folded ? 0.015 + sin(t * Math.PI) ** 0.74 : 1);
    const ring = [
      [center[0] - sx * side, center[1], center[2] - sz * side],
      [center[0] + sx * side, center[1], center[2] + sz * side],
    ];
    if (folded) ring.splice(1, 0, [center[0], center[1] + side * 0.34, center[2]]);
    if (prior)
      for (let j = 1; j < ring.length; j++) {
        const u = (j - 1) / (ring.length - 1),
          v = j / (ring.length - 1);
        const at = m.used;
        m.quad(prior[j - 1], prior[j], ring[j], ring[j - 1], [0, 0, kind, pigment]);
        if (m.used !== at + 60) continue;
        for (let k = 0; k < 6; k++) {
          const start = at + k * 10;
          m.data[start + 6] = k === 0 || k === 3 || k === 5 ? u : v;
          m.data[start + 7] = k === 0 || k === 1 || k === 3 ? t - 1 / steps : t;
        }
      }
    prior = ring;
  }
}

function rosette(m, x, y, z, h, rand) {
  const angle = rand() * tau;
  for (let j = 0; j < 9; j++) {
    const size = h * (0.6 + rand() * 0.44);
    sprig(
      m,
      leaf,
      x,
      y,
      z,
      size,
      size * (0.22 + 0.12 * rand()),
      angle + j * 2.4,
      0.24 + j * 0.081,
      0.65 + rand() * 0.43,
    );
  }
}

function bloom(m, x, y, z, size, rand) {
  const direction = rand() * tau;
  for (let i = 0; i < 6; i++)
    sprig(
      m,
      petal,
      x,
      y,
      z,
      size * (0.67 + rand() * 0.31),
      size * 0.37,
      direction + (i * tau) / 6,
      0.86,
      0.87 + rand() * 0.24,
    );
}
function overlookGrowth(m, rand) {
  for (const side of [-1, 1]) {
    // Plants collect in the damp seams along the outside of the planking.
    for (let i = 0; i < 138; i++) {
      const z = ledge.z - 4.84 + rand() * 27.4;
      const x = side * (3.21 + rand() * 0.74);
      const y = ledge.y - 0.035;
      const s = 0.18 + 0.82 * (0.5 + 0.5 * sin(z * 1.62 + side));
      sprig(m, moss, x, y, z, 0.12 + 0.32 * s, 0.7 + rand() * 0.72, rand() * tau, 0.21, 0.76 + 0.4 * rand());
      if (i % 3 === 0)
        sprig(
          m,
          fern,
          x,
          y,
          z,
          0.43 + s * (0.52 + rand() * 0.68),
          0.95 + rand() * 0.91,
          rand() * 2.9,
          0.25,
          0.88 + 0.34 * rand(),
        );
      if (i % 9 === 0) {
        rosette(m, x, y, z, 0.49 + rand() * 0.66, rand);
        bloom(m, x, y + 0.19, z, 0.23 + rand() * 0.22, rand);
      }
    }
    for (let k = 0; k < 6; k++) {
      const x = 3.77 * side,
        z = ledge.z - 4.5 + k * 5;
      for (let j = 0; j < 4; j++) {
        const angle = rand() * tau;
        sprig(
          m,
          willow,
          x + 0.13 * cos(angle),
          ledge.y + 0.14 + rand() * 0.83,
          z + 0.13 * sin(angle),
          0.48 + rand() * 0.65,
          0.92,
          angle,
          0.29,
          0.81 + rand() * 0.3,
        );
      }
      if (k === 5) continue;
      for (let j = 0; j < 9; j++) {
        const a = z + rand() * 4.95;
        sprig(
          m,
          vine,
          x,
          ledge.y + 1.02,
          a,
          -(0.45 + rand() * 1.75),
          0.84,
          1.2 + rand() * 0.65,
          0.046,
          0.84 + rand() * 0.33,
        );
        sprig(m, moss, x, ledge.y + 0.96, a, 0.1 + rand() * 0.23, 0.86, 1.4 + rand() * 0.38, 0.32, 0.87);
      }
    }
  }
}

export function canopyGarden(data, seed, row, lod, volume=false, well=null, growth=null) {
  const m = new Joinery(2048);
  if (lod >= 2) return m.finish();
  const { rand: hash } = forestField(seed);
  let seq = 0;
  const rand = () => hash(7301 + row, ++seq);
  if (row === 1 && lod === 0) overlookGrowth(m, rand);
  // Bend the leafy ends of new rim trees with the same frond shader as
  // understorey growth. Keep the attachment points independent of LOD.
  for(const [x,y,z,r,a,tile] of growth??[]){
    for(let k=0;k<16;k++){
      const dir=a+k*2.4;
      const length=r*(.64+.22*sin(dir));
      sprig(m,31+tile,x+.8*r*cos(dir),y+.1*r*sin(3*dir),z+.8*r*sin(dir),
        length,.82*length,dir,.32+.41*cos(2*dir),.83+.12*cos(dir));
        if(k%3===0)sprig(m,vine,x+.36*r*cos(dir),y-.27*r,z+.45*r*sin(dir),
          -length*1.88,.54*length,dir,.16,.74);
    }
  }
  for (let i = 0; i < data.length; i += 30) {
    const material = data[i + 8];
    const fork = material === 36;
    if (!fork && material !== 25 && material !== 26 && material !== 30 && material !== 27) continue;
    // Ignore the tiny triangles on the lamps, mushrooms and hanging tips.
    const ab = data[i + 10] - data[i],
      ac = data[i + 20] - data[i],
      db = data[i + 11] - data[i + 1],
      dc = data[i + 21] - data[i + 1],
      eb = data[i + 12] - data[i + 2],
      ec = data[i + 22] - data[i + 2];
    const area = Math.hypot(db * ec - dc * eb, eb * ac - ec * ab, ab * dc - ac * db) * 0.5;
    if (area < (fork ? 0.03 : 8)) continue;
    seq = 100000 + (i / 30) * 300;
    const stem = material === 27;
    const up = (data[i + 4] + data[i + 14] + data[i + 24]) / 3;
    const count = fork
      ? lod
        ? 0
        : Math.min(3, Math.floor(2.8 * area + rand()))
      : Math.min(lod ? 1 : 3, Math.floor(area / (lod ? 18800 : 5500) + rand()));
    for (let j = 0; j < count; j++) {
      const u = Math.sqrt(rand()),
        a = u * rand(),
        b = u - a;
      const x = data[i] + a * ab + b * ac,
        y = data[i + 1] + a * db + b * dc,
        z = data[i + 2] + a * eb + b * ec;
      if (fork) {
        if (Math.abs(x) < 3.17 || y < ledge.y - 10) continue;
        const angle = rand() * tau;
        if (up > 0.12) {
          const size = (0.48 + rand() * 0.92)*(volume?.64+.72*groundCover(seed,x,y,z):1);
          sprig(m, moss, x, y, z, size * 0.38, size * 1.48, angle, 0.24, 0.81);
          if (rand() < 0.55) sprig(m, fern, x, y, z, size, 1.48 * size, angle + 0.94, 0.22, 0.88);
          if (rand() < 0.27) sprig(m, willow, x, y, z, size * 1.59, 1.7 * size, angle, 0.24, 0.88);
          if (rand() < 0.034) {
            rosette(m, x, y, z, size * 0.84, rand);
            bloom(m, x, y + 0.13 * size, z, size * 0.36, rand);
          }
        } else if (up > -0.54 && rand() < 0.49) {
          sprig(m, vine, x, y, z, -1.6 - rand() * 3.6, 2.3, angle, 0.085, 0.88);
        }
        continue;
      }
      const height = y - flightLevel(z) - 16;
      const wet = volume?groundCover(seed,x,y,z):0.5 + 0.26 * sin(x * 0.034 + sin(z * 0.073)) + 0.24 * cos(y * 0.051 + z * 0.016);
      const h = (well ? (material===30 ? 3.8 : 7) : lod ? 24 : 12) * (1 + rand() * 1.18) * (0.7 + wet * 0.7);
      if (Math.hypot(x, height) < h * 2.7 + 51) continue;
      if (well && Math.hypot(x-well.x,z-well.z)<well.radius+2*h+3) continue;
      const tone = 0.67 + 0.4 * rand() + 0.16 * wet;
      if (stem || up < 0.17) {
        if (wet < 0.38 || up < -0.75 || rand() > 0.4) continue;
        sprig(
          m,
          vine,
          x,
          y,
          z,
          -h * (1.4 + rand() * 1.6),
          h * (0.58 + rand() * 0.79),
          rand() * Math.PI,
          0.075,
          tone * 0.78,
        );
        if (!lod && wet > 0.64) sprig(m, willow, x, y, z, h * 0.6, h * 1.24, rand() * tau, 0.43, tone * 0.73);
      } else {
        if (wet < 0.24 && material !== 30) continue;
        const angle = rand() * tau;
        const kind = material === 30 ? willow : wet > 0.68 ? fern : moss;
        sprig(m, kind, x, y, z, h, h * 1.82, angle, 0.24, tone);
        if (!lod) sprig(m, kind, x, y, z, h * 0.84, h * 1.64, angle + 1.52, -0.29, tone * 0.92);
      }
    }
  }
  return m.finish();
}
