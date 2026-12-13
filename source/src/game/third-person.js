export const angleDelta = (from, to) => Math.atan2(Math.sin(to - from), Math.cos(to - from));

import { sweepQuery } from 'nexusengine/domains/physics/queries';
import { capsule, obstacles, surfaces } from './canopy.js';
import { AUTHORED_OBJECTS } from './content.js';

const cache = new WeakMap();
function solids(objects) {
  if (cache.has(objects)) return cache.get(objects);
  const world = objects === AUTHORED_OBJECTS;
  const result = world ? [...surfaces, ...obstacles] : [];
  for (const [i, obj] of objects.entries()) {
    const v = obj.visual ?? obj.metadata?.visual;
    const id = 'prop/' + i;
    if (v?.shape === 'route') {
      const path = v.path.map(([x, y, z]) => [x, y - 0.92, z]);
      for (let j = 1; j < path.length; j++)
        result.push(capsule(id + '/' + j, path[j - 1], path[j], Math.max(0.08, (v.width ?? 1) * 0.075)));
    } else if (
      v?.size &&
      [
        'box',
        'console',
        'board',
        'plate',
        ...(world ? [] : ['platform', 'market', 'zone', 'station', 'trunk']),
      ].includes(v.shape)
    ) {
      result.push({
        id,
        shape: { id, type: 'box', halfExtents: v.size.map((x) => x / 2) },
        pose: { position: obj.position ?? obj.transform.position },
      });
    }
  }
  if (world) cache.set(objects, result);
  return result;
}

export function cameraBoomFraction(origin, end, objects) {
  const length = Math.hypot(...end.map((x, i) => x - origin[i]));
  if (!length) return 1;
  const scene = solids(objects).filter(
    ({ reach, pose: { position: p } }) =>
      !reach || Math.hypot(p[0] - origin[0], p[1] - origin[1], p[2] - origin[2]) < reach + length + 0.2,
  );
  const exclude = [];
  for (;;) {
    const hit = sweepQuery(scene, {
      origin,
      end,
      shape: { id: 'boom', type: 'sphere', radius: 0.2 },
      filter: { exclude },
      surface: true,
    });
    if (!hit) return 1;
    if (!hit.initialContact) return Math.max(0, (hit.distance - 0.06) / length);
    // A pivot touching its support may move outward, never through the solid.
    if (hit.normal.reduce((v, n, i) => v + n * (end[i] - origin[i]), 0) < 0) return 0;
    exclude.push(hit.id);
  }
}

export function followCamera({ player, yaw, pitch, previous, delta, objects = [], snap = false }) {
  const cp = Math.cos(pitch),
    forward = [-Math.sin(yaw) * cp, Math.sin(pitch), -Math.cos(yaw) * cp];
  const right = [Math.cos(yaw), 0, -Math.sin(yaw)];
  const pivot = [player[0], player[1] + 0.35, player[2]];
  const desired = pivot.map((v, i) => v - forward[i] * 4.2 + right[i] * 0.65 + (i === 1 ? 1.05 : 0));
  const fraction = cameraBoomFraction(pivot, desired, objects);
  const collision = pivot.map((v, i) => v + (desired[i] - v) * fraction);
  // Snap inward to prevent wall penetration; ease outward / normal following.
  const blend = snap || fraction < 0.98 ? 1 : 1 - Math.exp(-Math.max(0, delta) * 16);
  const position = previous ? previous.map((v, i) => v + (collision[i] - v) * blend) : collision;
  // Recheck the smoothed segment: following cannot slide the camera into a wall.
  const safe = cameraBoomFraction(pivot, position, objects);
  return {
    position: pivot.map((v, i) => v + (position[i] - v) * safe),
    obstruction: 1 - fraction,
    distance: Math.hypot(...position.map((v, i) => v - pivot[i])),
  };
}
