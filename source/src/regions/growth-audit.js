// Independent geometry and relationship checks for the regional census.
// Neither generator nor renderer imports this file.
const delta = (p, q) => [p[0] - q[0], p[1] - q[1], p[2] - q[2]];
const length = (v) => Math.sqrt(v[0] ** 2 + v[1] ** 2 + v[2] ** 2);
const dot = (p, q) => p[0] * q[0] + p[1] * q[1] + p[2] * q[2];

function station(path, point) {
  let at = 0,
    total = 0,
    best = Infinity;
  for (let i = 1; i < path.length; ++i) {
    const v = delta(path[i], path[i - 1]),
      w = delta(point, path[i - 1]);
    const size = length(v),
      t = Math.max(0, Math.min(1, dot(w, v) / (size * size)));
    const d = (w[0] - t * v[0]) ** 2 + (w[1] - t * v[1]) ** 2 + (w[2] - t * v[2]) ** 2;
    if (d < best) {
      at = total + t * size;
      best = d;
    }
    total += size;
  }
  return { distance: Math.sqrt(best), ratio: at / total };
}

export function auditGrowth({ trees, pockets }) {
  const errors = new Set(),
    owners = new Map(),
    hosts = new Map();
  const register = (obj) => {
    if (owners.has(obj.id)) errors.add('duplicate owner');
    owners.set(obj.id, obj);
    if (!(obj.load >= 0 && obj.load <= obj.capacity + 1e-8)) errors.add('overload');
  };
  for (const tree of trees) {
    register(tree);
    for (const b of tree.branches) register(b);
  }
  for (const p of pockets) {
    register(p);
    hosts.set(p.id, p);
    if (!owners.get(p.treeId)?.branches || !owners.get(p.branchId)?.path) errors.add('orphaned pocket');
  }
  for (const axis of owners.values()) {
    if (!axis.path) continue;
    const chain = new Set();
    let node = axis;
    while (node) {
      if (chain.has(node)) {
        errors.add('ancestry cycle');
        break;
      }
      chain.add(node);
      if (node.parentId === null) {
        if (node.role !== 'ancient' || !node.anchor) errors.add('detached root');
        break;
      }
      node = owners.get(node.parentId);
      if (!node?.path) {
        errors.add('orphaned host');
        break;
      }
    }
    const path = axis.path;
    if (path.length < 2) errors.add('short axis');
    for (let i = 0; i < path.length; i++) {
      const p = path[i],
        q = path[i - 1] ?? p;
      if (!p.every(Number.isFinite) || !(p[3] > 0) || (i && length(delta(p, q)) < 0.0001))
        errors.add('bad segment');
      const r = Math.max(p[3], q[3]);
      if (Math.max(p[1], q[1]) + r < -1 || Math.min(p[1], q[1]) - r > 13) continue;
      const x = p[0] * q[0] < 0 ? 0 : Math.min(Math.abs(p[0]), Math.abs(q[0]));
      const z = p[2] * q[2] < 0 ? 0 : Math.min(Math.abs(p[2]), Math.abs(q[2]));
      if (Math.min(x, z) < 6 + r || x * x + z * z < (15 + r) ** 2) errors.add('protected route intersection');
    }
    const from = owners.get(axis.hostId ?? axis.parentId);
    if (from?.path && station(from.path, path[0]).distance > 1e-6) errors.add('floating joint');
    if (axis.targetId) {
      const end = owners.get(axis.targetId);
      if (!end?.path || station(end.path, path.at(-1)).distance > 1e-6) errors.add('missed contact');
    }
    if (axis.role === 'sapling') {
      const pocket = hosts.get(axis.pocketId),
        parent = owners.get(axis.parentId);
      if (
        !from ||
        !pocket ||
        pocket.treeId !== axis.parentId ||
        pocket.branchId !== axis.hostId ||
        pocket.load < axis.mass ||
        length(delta(pocket.position, path[0])) > 1e-6 ||
        parent?.generation + 1 !== axis.generation ||
        parent.age <= axis.age
      )
        errors.add('unsupported child');
    }
  }
  return [...errors];
}

const bin = (n) => Math.round(n + 1e-8);
const heading = (angle, yaw) => (bin(((angle - yaw) * 12) / Math.PI) + 48) % 24;
const ageClass = (age) => (age < 3 ? 0 : age < 10 ? 1 : age < 160 ? 2 : age < 800 ? 3 : 4);
const axisLength = (path) => path.reduce((s, p, i) => (i ? s + length(delta(p, path[i - 1])) : 0), 0);

// Compare all axes in a common root frame. Attachments use true arc length,
// sibling order is discarded, and secondary contacts refer to geometry.
export function structuralForm(stand) {
  const roots = stand.trees.filter((t) => t.role === 'ancient');
  const children = new Map(),
    owners = new Map();
  for (const t of stand.trees) {
    for (const b of [t, ...t.branches]) {
      owners.set(b.id, b);
      const parent = b.hostId ?? b.parentId;
      if (!children.has(parent)) children.set(parent, []);
      children.get(parent).push(b);
    }
  }
  const trunks = roots.map((t) => [axisLength(t.path), t]).sort((a, b) => b[0] - a[0]);
  const [height, primary] = trunks[0];
  const origin = primary.path[0];
  const forward = delta(primary.path.at(-1), origin);
  const yaw = Math.atan2(forward[2], forward[0]);
  const vector = (v, scale) => {
    const horizontal = Math.sqrt(v[0] ** 2 + v[2] ** 2);
    return [
      bin((length(v) * 10) / scale),
      horizontal < 1e-8 ? 0 : heading(Math.atan2(v[2], v[0]), yaw),
      bin((Math.atan2(v[1], horizontal) * 12) / Math.PI),
    ];
  };
  function encode(b, parent, scale) {
    const path = b.path,
      size = axisLength(path);
    const subtrees = (children.get(b.id) || []).map((c) => encode(c, b, size)).sort();
    const angles = [];
    let prev;
    for (let i = 1; i < path.length; i++) {
      const v = delta(path[i], path[i - 1]);
      const a = prev ? Math.acos(Math.min(1, Math.max(-1, dot(prev, v) / (length(prev) * length(v))))) : 0;
      angles.push(...vector(v, size), bin((a * 12) / Math.PI));
      prev = v;
    }
    const attach = parent
      ? bin(10 * station(parent.path, path[0]).ratio)
      : vector(delta(path[0], origin), height);
    const to = b.targetId ? vector(delta(owners.get(b.targetId).path[0], origin), height) : [];
    return [
      b.role,
      b.joint,
      b.generation,
      b.order,
      b.age == null ? '' : ageClass(b.age),
      attach,
      bin((10 * size) / scale),
      to,
      subtrees.length,
      angles,
      '[' + subtrees.join('|') + ']',
    ].join(':');
  }
  return roots
    .map((t) => encode(t, null, height))
    .sort()
    .join('/');
}

// A separate, coarser travel measure ignores azimuth and individual bends.
// Count branch runs wide enough for footing and compare those with actual hosts.
export function routeForm({ trees, pockets }) {
  const occupied = new Set(pockets.filter((p) => p.load > 0).map((p) => p.branchId));
  const viable = new Set(
    pockets
      .filter((p) => p.water >= 0.18 && p.soil >= 0.3 && p.light >= 0.14 && p.area >= 0.21 && p.capacity >= 1)
      .map((p) => p.branchId),
  );
  let walk = 0,
    nursery = 0,
    grafts = 0,
    caught = 0,
    loaded = 0;
  for (const t of trees) {
    if (t.role === 'fallen') caught++;
    for (const b of t.branches) {
      if (b.role === 'root' || b.role === 'twig') continue;
      if (b.joint === 'graft') grafts++;
      let run = 0;
      for (let i = 1; i < b.path.length; ++i) {
        const d = delta(b.path[i], b.path[i - 1]);
        const span = Math.hypot(d[0], d[2]);
        if (b.path[i][3] < 0.75 || Math.abs(d[1]) > 0.55 * span) break;
        run += span;
      }
      if (run < 6) continue;
      walk++;
      if (viable.has(b.id)) nursery++;
      if (occupied.has(b.id)) loaded++;
    }
  }
  return {
    walk,
    nursery,
    loaded,
    grafts,
    caught,
    viable: viable.size,
    children: trees.filter((t) => t.generation === 1).length,
    grandchildren: trees.filter((t) => t.generation === 2).length,
  };
}
