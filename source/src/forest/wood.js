const hashSeed = (seed) => {
  const s = String(seed ?? 'oak');
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
};
const rngFor = (seed) => {
  let a = hashSeed(seed);
  return () => (
    (a = (Math.imul(a ^ (a >>> 15), 1 | a) + 0x6d2b79f5) >>> 0),
    ((a ^ (a >>> 14)) >>> 0) / 4294967296
  );
};
const sub = (a, b) => a.map((v, i) => v - b[i]);
const norm = (v) => {
  const l = Math.hypot(...v) || 1;
  return v.map((n) => n / l);
};
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

function curve(a, b, c, d, count = 7) {
  const out = [];
  for (let i = 0; i <= count; i++) {
    const t = i / count,
      q = 1 - t;
    out.push(a.map((v, k) => q ** 3 * v + 3 * q * q * t * b[k] + 3 * q * t * t * c[k] + t ** 3 * d[k]));
  }
  return out;
}

function makeTemplate(seed) {
  const random = rngFor(seed),
    wood = [],
    leaves = [];
  const trunk = [];
  const lean = (random() - 0.5) * 0.09,
    sway = (random() - 0.5) * 0.07;
  for (let i = 0; i <= 12; i++) {
    const t = i / 12;
    trunk.push([
      lean * t + sway * Math.sin(t * Math.PI),
      t,
      0.018 * Math.sin(t * Math.PI * 1.4),
      0.105 * (1 - t) ** 1.35 + 0.008,
    ]);
  }
  wood.push({ id: 'trunk', parent: null, path: trunk });
  // Broad shallow roots run radially beneath the flare and enter the ground.
  for (let i = 0; i < 5; i++) {
    const ang = (i * Math.PI * 2) / 5 + random() * 0.35;
    const dir = [Math.cos(ang), 0, Math.sin(ang)];
    const path = [
      trunk[0],
      [dir[0] * 0.09, -0.015, dir[2] * 0.09, 0.054],
      [dir[0] * 0.19, -0.055, dir[2] * 0.19, 0.029],
      [dir[0] * 0.25, -0.09, dir[2] * 0.25, 0.008],
    ];
    wood.push({ id: `root-${i}`, parent: 'trunk', path });
  }
  let branchNo = 0;
  const tiers = 5;
  // Species range from high, spreading crowns to narrow stacks of whorls.
  const crownBase = 0.25 + 0.27 * random(),
    spread = 0.7 + 0.48 * random();
  for (let tier = 0; tier < tiers; tier++) {
    const y = crownBase + (tier * (0.8 - crownBase)) / 4 + random() * 0.035;
    const count = tier < 2 ? 4 : 5;
    for (let j = 0; j < count; j++) {
      const angle = (j / count) * Math.PI * 2 + tier * 2.15 + random() * 0.42;
      const start = [lean * y + sway * Math.sin(y * Math.PI), y, 0.018 * Math.sin(y * Math.PI * 1.4)];
      const len = (0.3 - tier * (0.035 - (crownBase - 0.25) * 0.08)) * spread * (0.78 + random() * 0.38);
      const end = [
        start[0] + Math.cos(angle) * len,
        y + 0.12 + random() * 0.08,
        start[2] + Math.sin(angle) * len,
      ];
      const side = [-Math.sin(angle), 0, Math.cos(angle)];
      const path = curve(
        [...start, 0.031 - tier * 0.003],
        [
          start[0] + Math.cos(angle) * len * 0.32,
          y + 0.035,
          start[2] + Math.sin(angle) * len * 0.32,
          0.023 - tier * 0.002,
        ],
        [end[0] - Math.cos(angle) * len * 0.24, end[1] - 0.045, end[2] - Math.sin(angle) * len * 0.24, 0.012],
        [...end, 0.004],
        6,
      );
      const id = `limb-${branchNo++}`;
      wood.push({ id, parent: 'trunk', path });
      // Two rising twigs create a fork, each with its own leafy terminal spray.
      for (let k = 0; k < 2; k++) {
        const t = 0.48 + k * 0.22,
          base = path[Math.round(t * 6)];
        const sign = k ? 1 : -1;
        const tip = [
          base[0] + Math.cos(angle + sign * 0.72) * 0.12,
          base[1] + 0.11 + random() * 0.035,
          base[2] + Math.sin(angle + sign * 0.72) * 0.12,
        ];
        const fork = curve(
          base,
          [base[0] + side[0] * sign * 0.04, base[1] + 0.04, base[2] + side[2] * sign * 0.04, 0.009],
          [tip[0], tip[1] - 0.035, tip[2], 0.004],
          [...tip, 0.0015],
          4,
        );
        const twigId = `${id}-fork-${k}`;
        wood.push({ id: twigId, parent: id, path: fork });
        leaves.push({
          id: `leaf-${twigId}`,
          tip,
          scale: [0.1 + random() * 0.035, 0.075 + random() * 0.025, 0.1 + random() * 0.035],
        });
      }
      leaves.push({ id: `leaf-${id}`, tip: end, scale: [0.11, 0.08, 0.11] });
    }
  }
  return { wood, leaves };
}

function rotateAround(v, axis, angle) {
  const c = Math.cos(angle),
    s = Math.sin(angle),
    axv = cross(axis, v),
    d = axis[0] * v[0] + axis[1] * v[1] + axis[2] * v[2];
  return v.map((n, i) => n * c + axv[i] * s + axis[i] * d * (1 - c));
}

// Emit a closed tapered tube with parallel-transported frames and smooth radial normals.
function tube(path, sides, material, out) {
  if (path.length < 2) return;
  const centers = path.map((p) => p.slice(0, 3));
  const tangents = centers.map((p, i) =>
    norm(sub(centers[Math.min(path.length - 1, i + 1)], centers[Math.max(0, i - 1)])),
  );
  const frames = [];
  let u = norm(cross(tangents[0], Math.abs(tangents[0][1]) < 0.92 ? [0, 1, 0] : [1, 0, 0]));
  frames.push(u);
  for (let i = 1; i < tangents.length; i++) {
    const axisRaw = cross(tangents[i - 1], tangents[i]);
    const axisLength = Math.hypot(...axisRaw);
    if (axisLength > 1e-7) {
      const axis = axisRaw.map((n) => n / axisLength);
      u = rotateAround(
        u,
        axis,
        Math.atan2(
          axisLength,
          tangents[i - 1].reduce((sum, n, k) => sum + n * tangents[i][k], 0),
        ),
      );
    }
    u = norm(
      sub(
        u,
        tangents[i].map((n) => n * (u[0] * tangents[i][0] + u[1] * tangents[i][1] + u[2] * tangents[i][2])),
      ),
    );
    frames.push(u);
  }
  let distanceAlong = 0;
  const distances = [0];
  for (let i = 1; i < centers.length; i++) {
    distanceAlong += Math.hypot(...sub(centers[i], centers[i - 1]));
    distances.push(distanceAlong);
  }
  const rings = path.map((p, i) => {
    const tangent = tangents[i],
      u = frames[i],
      v = norm(cross(tangent, u));
    return Array.from({ length: sides }, (_, j) => {
      const a = (j / sides) * Math.PI * 2;
      const normal = norm(u.map((n, k) => n * Math.cos(a) + v[k] * Math.sin(a)));
      const position = p.slice(0, 3).map((n, k) => n + p[3] * normal[k]);
      return { position, normal };
    });
  });
  for (let i = 0; i < rings.length - 1; i++)
    for (let j = 0; j < sides; j++) {
      const next = (j + 1) % sides,
        u0 = j / sides,
        u1 = (j + 1) / sides;
      const a = rings[i][j],
        b = rings[i][next],
        c = rings[i + 1][j],
        d = rings[i + 1][next];
      surfaceTriangle(
        a,
        c,
        b,
        [u0, distances[i] * 5],
        [u0, distances[i + 1] * 5],
        [u1, distances[i] * 5],
        material,
        0.88,
        out,
      );
      surfaceTriangle(
        b,
        c,
        d,
        [u1, distances[i] * 5],
        [u0, distances[i + 1] * 5],
        [u1, distances[i + 1] * 5],
        material,
        0.82,
        out,
      );
    }
  for (const [end, flip] of [
    [0, true],
    [rings.length - 1, false],
  ]) {
    const center = centers[end],
      tangent = tangents[end].map((n) => (flip ? -n : n)),
      ring = rings[end];
    for (let j = 0; j < sides; j++) {
      const next = (j + 1) % sides;
      const p0 = { position: center, normal: tangent };
      const a = ring[j],
        b = ring[next];
      if (flip)
        surfaceTriangle(
          p0,
          b,
          a,
          [0.5, 0.5],
          [b.normal[0] * 0.5 + 0.5, b.normal[2] * 0.5 + 0.5],
          [a.normal[0] * 0.5 + 0.5, a.normal[2] * 0.5 + 0.5],
          material,
          0.78,
          out,
        );
      else
        surfaceTriangle(
          p0,
          a,
          b,
          [0.5, 0.5],
          [a.normal[0] * 0.5 + 0.5, a.normal[2] * 0.5 + 0.5],
          [b.normal[0] * 0.5 + 0.5, b.normal[2] * 0.5 + 0.5],
          material,
          0.78,
          out,
        );
    }
  }
}
function surfaceTriangle(a, b, c, uvA, uvB, uvC, material, shade, out) {
  for (const [p, uv] of [
    [a, uvA],
    [b, uvB],
    [c, uvC],
  ])
    out.push(...p.position, ...p.normal, ...uv, material, shade);
}
function simplifyPath(path, stride) {
  if (stride <= 1 || path.length <= 2) return path;
  const result = path.filter((_, i) => i === 0 || i === path.length - 1 || i % stride === 0);
  return result.length >= 2 ? result : [path[0], path.at(-1)];
}

export function growWood(seed, lod, hero = null) {
  if (![0, 1, 2, 3].includes(lod)) throw new RangeError('LOD must be 0–3');
  const tree = hero
    ? {
        wood: hero.wood.map((b) => ({ ...b, path: b.path.map((p) => [...p]) })),
        leaves: hero.leaves.map((l) => ({ ...l, tip: [...l.tip], scale: [...l.scale] })),
      }
    : makeTemplate(seed);
  if (hero)
    for (const branch of tree.wood) {
      // Flare the cambium along the base of a fork, before transport of its ring normals.
      if(branch.id?.startsWith('crown-fork')||branch.id?.startsWith('deck-buttress')){
        const weights=[1.44,1.27,1.09,1.025];
        weights.forEach((v,i)=>{branch.path[i][3]*=v;});
      }
      const tip = branch.path.at(-1);
      if (/root/i.test(branch.id) && tip?.[1] > -0.09)
        branch.path.push([tip[0], -0.09, tip[2], Math.max(0.008, tip[3] * 0.35)]);
    }
  const vertices = [];
  let branches = tree.wood,
    sides = 8,
    stride = 1;
  if (lod === 1) {
    sides = 4;
    stride = hero ? 7 : 5;
  }
  if (lod === 2) {
    sides = 3;
    // Keep trunk, buttresses, and major limbs; fine twigs belong to closer LODs.
    branches = tree.wood.filter((b) => b.parent == null || (b.path[0]?.[3] ?? 0) >= (hero ? 0.35 : 0.028));
    if (hero) {
      const trunk = branches.find((b) => b.parent == null);
      const roots = branches.filter((b) => /root/i.test(b.id)).slice(0, 8);
      const limbs = branches.filter((b) => b !== trunk && !/root/i.test(b.id)).slice(0, 6);
      branches = [...(trunk ? [trunk] : []), ...roots, ...limbs];
    }
    stride = Number.MAX_SAFE_INTEGER;
  }
  if (lod === 3) {
    sides = 3;
    const trunk = tree.wood.find((b) => b.parent == null);
    const roots = tree.wood.filter((b) => b.parent === trunk?.id && /root/i.test(b.id)).slice(0, 1);
    branches = trunk ? [trunk, ...roots] : tree.wood.slice(0, 1);
    stride = Number.MAX_SAFE_INTEGER;
  }
  for (const branch of branches) tube(simplifyPath(branch.path, stride), sides, 0, vertices);
  return { vertices, wood: tree.wood, leaves: tree.leaves };
}
