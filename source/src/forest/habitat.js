const CELL_SIZE = 96;
const CELL_RADIUS = 9;
const ROWS = 17;
const COLUMNS = 8;

const KEEP_RADIUS = CELL_RADIUS + 1;
const TAU = Math.PI * 2;

// Gameplay anchors and route centerlines are protected with local buffers,
// leaving forest detail visible just beyond each branch and platform.
const SAFE_ZONES = [
  [-20, -29, 55],
  [60, -78, 40],
  [0, 48, 40],
  [6, 8, 17],
  [8, -24, 22],
  [28, -60, 20],
  [50, -105, 18],
];
const ROUTES = [
  [
    [0, 56],
    [0, 42],
    [0, 32],
  ],
  [
    [0, 32],
    [8, 22],
    [16, 10],
    [13, -2],
    [8, -12],
  ],
  [
    [-5, 9],
    [-8, -2],
    [-8, -14],
  ],
  [
    [8, -12],
    [8, -20],
    [10, -28],
    [16, -36],
    [19, -43],
    [22, -50],
    [28, -56],
  ],
  [
    [4, -40],
    [8, -46],
    [14, -52],
  ],
  [
    [38, -76],
    [42, -84],
    [46, -91],
    [46, -96],
  ],
  [
    [44, -94],
    [32, -66],
    [6, -18],
  ],
];
const ROUTE_CLEARANCE = 34;

const fract = (value) => value - Math.floor(value);
const mix = (a, b, t) => a + (b - a) * t;
const smooth = (t) => t * t * (3 - 2 * t);

function hash2(x, z, seed) {
  let h = (Math.imul(x | 0, 0x45d9f3b) ^ Math.imul(z | 0, 0x119de1f3) ^ Math.imul(seed | 0, 0x3449)) | 0;
  h = Math.imul(h ^ (h >>> 16), 0x45d9f3b);
  h = Math.imul(h ^ (h >>> 16), 0x45d9f3b);
  return (h ^ (h >>> 16)) >>> 0;
}

function randomAt(x, z, seed, salt = 0) {
  return hash2(x + salt * 97, z - salt * 193, seed) / 0x100000000;
}

function valueNoise(x, z, seed, step) {
  const gx = Math.floor(x / step);
  const gz = Math.floor(z / step);
  const tx = smooth(fract(x / step));
  const tz = smooth(fract(z / step));
  const a = randomAt(gx, gz, seed, step);
  const b = randomAt(gx + 1, gz, seed, step);
  const c = randomAt(gx, gz + 1, seed, step);
  const d = randomAt(gx + 1, gz + 1, seed, step);
  return mix(mix(a, b, tx), mix(c, d, tx), tz) * 2 - 1;
}

function terrainHeight(x, z, seed) {
  // Broad, quiet relief gives the concealed terrain a natural profile while
  // keeping every sample safely below the authored lower boundary at Y=18.
  return (
    -43 +
    valueNoise(x, z, seed ^ 0x2a91, 720) * 6.2 +
    valueNoise(x, z, seed ^ 0x5e17, 260) * 2.1 +
    Math.sin((x + seed * 0.013) * 0.004) * Math.cos((z - seed * 0.009) * 0.003) * 2.4
  );
}

function excluded(x, z) {
  if (x < -120 || x > 150 || z < -185 || z > 110) return false;
  for (const [cx, cz, radius] of SAFE_ZONES) {
    if (Math.hypot(x - cx, z - cz) < radius) return true;
  }
  for (const path of ROUTES) {
    for (let i = 1; i < path.length; i += 1) {
      const [ax, az] = path[i - 1];
      const [bx, bz] = path[i];
      const dx = bx - ax;
      const dz = bz - az;
      const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
      if (Math.hypot(x - ax - dx * t, z - az - dz * t) < ROUTE_CLEARANCE) return true;
    }
  }
  return false;
}

function makeCell(ix, iz, seed, clearance) {
  const trees = [];
  const originX = ix * CELL_SIZE;
  const originZ = iz * CELL_SIZE;
  for (let row = 0; row < ROWS; row += 1) {
    for (let column = 0; column < COLUMNS; column += 1) {
      const id = row * COLUMNS + column;
      const rx = randomAt(ix * COLUMNS + column, iz * ROWS + row, seed, 1);
      const rz = randomAt(ix * COLUMNS + column, iz * ROWS + row, seed, 2);
      const x = originX + (column + 0.5 + (rx - 0.5) * 0.72) * (CELL_SIZE / COLUMNS);
      const z = originZ + (row + 0.5 + (rz - 0.5) * 0.72) * (CELL_SIZE / ROWS);
      if (clearance ? clearance(x,z) : excluded(x, z)) continue;
      // Clearings surround the authored route. Vary density along the outer ridges.
      if (Math.hypot(x, z + 30) < 250 && randomAt(ix, iz, seed, id + 803) > 0.125) continue;

      const ecosystem = hash2(ix, iz, seed ^ 0x51e7) % 5;
      const variantRoll = randomAt(ix, iz, seed, id + 3);
      const heightRoll = randomAt(ix * COLUMNS + column, iz * ROWS + row, seed, 5);
      // High, deep-rooted canopy trees place living foliage through the
      // player's Y=35..86 band while their bases remain below the fog line.
      const height = 72 + Math.pow(heightRoll, 1.65) * 86;
      const ecosystemVariant = [0, 2, 4, 6, 1][ecosystem];
      trees.push({
        x,
        y: terrainHeight(x, z, seed),
        z,
        height,
        yaw: randomAt(ix * COLUMNS + column, iz * ROWS + row, seed, 7) * TAU,
        variant: (ecosystemVariant + Math.floor(variantRoll * 2)) % 8,
        tint: Math.max(
          0,
          Math.min(
            1,
            0.18 + ecosystem * 0.13 + randomAt(ix * COLUMNS + column, iz * ROWS + row, seed, 11) * 0.24,
          ),
        ),
      });
    }
  }

  return {
    x: originX + CELL_SIZE / 2,
    z: originZ + CELL_SIZE / 2,
    radius: CELL_SIZE * Math.SQRT1_2 + 12,
    trees,
  };
}

/** Deterministic, bounded-memory streamed forest ecology. */
export function createHabitat(seed = 73, clearance) {
  if (!Number.isFinite(seed)) throw new TypeError('Habitat seed must be finite.');
  const worldSeed = seed | 0;
  const cells = new Map();
  const heightAt = (x, z) => {
    if (!Number.isFinite(x) || !Number.isFinite(z))
      throw new TypeError('Terrain coordinates must be finite.');
    return terrainHeight(x, z, worldSeed);
  };

  let previous;
  function update(position) {
    if (!Array.isArray(position) || position.length < 3 || !position.slice(0, 3).every(Number.isFinite)) {
      throw new TypeError('Habitat position must be an [x, y, z] array.');
    }
    const cellX = Math.floor(position[0] / CELL_SIZE);
    const cellZ = Math.floor(position[2] / CELL_SIZE);
    if (previous?.cellX === cellX && previous.cellZ === cellZ) return previous.active;
    const active = [];
    for (let dz = -CELL_RADIUS; dz <= CELL_RADIUS; dz += 1) {
      for (let dx = -CELL_RADIUS; dx <= CELL_RADIUS; dx += 1) {
        const ix = cellX + dx;
        const iz = cellZ + dz;
        const key = `${ix},${iz}`;
        let cell = cells.get(key);
        if (!cell) {
          cell = makeCell(ix, iz, worldSeed, clearance);
          cells.set(key, cell);
        }
        active.push(cell);
      }
    }

    for (const key of cells.keys()) {
      const [ix, iz] = key.split(',').map(Number);
      if (Math.abs(ix - cellX) > KEEP_RADIUS || Math.abs(iz - cellZ) > KEEP_RADIUS) cells.delete(key);
    }
    previous = { cellX, cellZ, active };
    return active;
  }

  return { update, heightAt };
}

export const habitatCellSize = CELL_SIZE;
