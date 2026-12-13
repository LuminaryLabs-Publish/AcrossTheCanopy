const LOD_TRIANGLES = [0, 2700, 300, 56, 2];
const LIMIT_TRIANGLES = 120_000;
const finite = (value, fallback = 0) => (Number.isFinite(Number(value)) ? Number(value) : fallback);
const clamp = (value, low, high) => Math.max(low, Math.min(high, value));

function basis(camera) {
  const yaw = finite(camera?.yaw),
    pitch = finite(camera?.pitch);
  const cp = Math.cos(pitch);
  const forward = [-Math.sin(yaw) * cp, Math.sin(pitch), -Math.cos(yaw) * cp];
  const right = [Math.cos(yaw), 0, -Math.sin(yaw)];
  const up = [
    right[1] * forward[2] - right[2] * forward[1],
    right[2] * forward[0] - right[0] * forward[2],
    right[0] * forward[1] - right[1] * forward[0],
  ];
  return { forward, right, up };
}

function tintValue(tint) {
  if (Number.isFinite(Number(tint))) return Number(tint);
  if (typeof tint === 'string') {
    const hex = tint.trim().replace(/^#/, '');
    if (/^[\da-f]{6}$/i.test(hex)) return (parseInt(hex, 16) & 0xffffff) / 0xffffff;
  }
  return 1;
}

function preferredLod(distance, previous) {
  if (previous === 1) return distance < 55 ? 1 : distance < 110 ? 2 : distance < 175 ? 3 : 4;
  if (previous === 2) return distance < 42 ? 1 : distance < 110 ? 2 : distance < 175 ? 3 : 4;
  if (previous === 3) return distance < 42 ? 1 : distance < 88 ? 2 : distance < 175 ? 3 : 4;
  if (previous === 4) return distance < 42 ? 1 : distance < 88 ? 2 : distance < 150 ? 3 : 4;
  if (distance < 50) return 1;
  if (distance < 100) return 2;
  if (distance < 165) return 3;
  return 4;
}

/**
 * Builds a per-camera forest selector. Cell bounds and transition state are
 * cached by the stable LF3 cell/tree object identities across frames.
 */
export function createVisibility({ maxTriangles = LIMIT_TRIANGLES } = {}) {
  const cellCache = new WeakMap();
  const treeCache = new WeakMap();
  const treeLods = new WeakMap();
  const cap = Math.max(0, finite(maxTriangles, LIMIT_TRIANGLES));
  let previousCells = null,
    previousResult = null,
    previousCamera = null;

  return function select(cells = [], camera = {}, aspect = 16 / 9) {
    const position = Array.isArray(camera.position) ? camera.position : [0, 0, 0];
    const cx = finite(position[0]),
      cy = finite(position[1]),
      cz = finite(position[2]);
    const signature = [
      cx,
      cy,
      cz,
      finite(camera.yaw),
      finite(camera.pitch),
      finite(camera.fov, 78),
      finite(camera.far, 700),
      finite(aspect, 16 / 9),
    ];
    const sameView = previousCamera && signature.every((value, index) => value === previousCamera[index]);
    if (
      sameView &&
      previousCells?.length === cells.length &&
      cells.every((cell, index) => cell === previousCells[index])
    )
      return previousResult;
    const { forward, right, up } = basis(camera);
    const fov = (clamp(finite(camera.fov, 78), 1, 179) * Math.PI) / 360;
    const tanV = Math.tan(fov),
      tanH = tanV * Math.max(0.01, finite(aspect, 16 / 9));
    const far = Math.max(0.1, finite(camera.far, 700));
    const candidates = [];
    let visibleCells = 0,
      culledCells = 0,
      totalTrees = 0;

    for (const cell of cells) {
      if (!cell || typeof cell !== 'object') continue;
      const trees = Array.isArray(cell.trees) ? cell.trees : [];
      totalTrees += trees.length;
      let bounds = cellCache.get(cell);
      if (!bounds) {
        bounds = {
          x: finite(cell.x),
          z: finite(cell.z),
          radius: Math.hypot(Math.max(0, finite(cell.radius)), 87.5),
        };
        cellCache.set(cell, bounds);
      }
      const dx = bounds.x - cx,
        dz = bounds.z - cz;
      const r = bounds.radius;
      const rel = [dx, 37.5 - cy, dz];
      const dot = (axis) => rel[0] * axis[0] + rel[1] * axis[1] + rel[2] * axis[2];
      const depth = dot(forward);
      const inFrustum =
        depth + r > 0.08 &&
        depth - r < far &&
        Math.abs(dot(right)) <= Math.max(0, depth) * tanH + r * Math.sqrt(1 + tanH * tanH) &&
        Math.abs(dot(up)) <= Math.max(0, depth) * tanV + r * Math.sqrt(1 + tanV * tanV);
      if (!inFrustum) {
        culledCells++;
        continue;
      }
      visibleCells++;

      for (const tree of trees) {
        if (!tree || typeof tree !== 'object') continue;
        let instance = treeCache.get(tree);
        if (!instance) {
          instance = {
            x: finite(tree.x),
            y: finite(tree.y),
            z: finite(tree.z),
            height: Math.max(0, finite(tree.height, 1)),
            yaw: finite(tree.yaw),
            tint: tintValue(tree.tint),
            variant: String(tree.variant ?? 'default'),
          };
          treeCache.set(tree, instance);
        }
        const { x, y, z, height } = instance;
        const tx = x - cx,
          ty = y - cy,
          tz = z - cz;
        const nearestY = clamp(cy, y, y + height);
        const treeDist = Math.hypot(tx, cy - nearestY, tz);
        const crownCenterY = y + height * 0.5;
        const crownHalfHeight = height * 0.5;
        const treeRadius = Math.max(0.5, Math.hypot(height * 0.38, crownHalfHeight));
        const centerTy = crownCenterY - cy;
        const treeDepth = tx * forward[0] + centerTy * forward[1] + tz * forward[2];
        const treeRight = tx * right[0] + centerTy * right[1] + tz * right[2];
        const treeUp = tx * up[0] + centerTy * up[1] + tz * up[2];
        if (
          treeDepth + treeRadius <= 0.08 ||
          treeDepth - treeRadius >= far ||
          Math.abs(treeRight) > Math.max(0, treeDepth) * tanH + treeRadius * Math.sqrt(1 + tanH * tanH) ||
          Math.abs(treeUp) > Math.max(0, treeDepth) * tanV + treeRadius * Math.sqrt(1 + tanV * tanV)
        )
          continue;
        const prior = treeLods.get(tree) ?? 0;
        const lod = preferredLod(treeDist, prior);
        treeLods.set(tree, lod);
        candidates.push({ tree, instance, lod, distanceSq: treeDist * treeDist });
      }
    }

    let triangles = candidates.reduce((sum, item) => sum + LOD_TRIANGLES[item.lod], 0);
    let budgetDowngrades = 0;
    if (triangles > cap) {
      candidates.sort((a, b) => b.distanceSq - a.distanceSq);
      let progress = true;
      while (triangles > cap && progress) {
        progress = false;
        for (const item of candidates) {
          if (triangles <= cap) break;
          if (item.lod < 4) {
            triangles -= LOD_TRIANGLES[item.lod] - LOD_TRIANGLES[item.lod + 1];
            item.lod++;
            treeLods.set(item.tree, item.lod);
            budgetDowngrades++;
            progress = true;
          }
        }
      }
    }

    const grouped = new Map();
    for (const { instance, lod } of candidates) {
      const variant = lod === 4 ? 'billboard' : instance.variant;
      const key = `${lod}\u0000${variant}`;
      let group = grouped.get(key);
      if (!group) grouped.set(key, (group = { lod, variant, values: [] }));
      group.values.push(instance.x, instance.y, instance.z, instance.height, instance.yaw, instance.tint);
    }

    const batches = [...grouped.values()].map(({ lod, variant, values }) => ({
      lod,
      variant,
      data: Float32Array.from(values),
    }));
    const result = {
      batches,
      stats: {
        totalTrees,
        visibleTrees: candidates.length,
        visibleCells,
        culledCells,
        triangles,
        triangleLimit: cap,
        budgetDowngrades,
        lodCounts: candidates.reduce((counts, item) => (counts[item.lod]++, counts), [0, 0, 0, 0, 0]),
      },
    };
    previousCells = cells.slice();
    previousCamera = signature;
    previousResult = result;
    return result;
  };
}
