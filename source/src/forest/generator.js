import { growWood } from './wood.js';
import { growFoliage } from './foliage.js';

// Shared by the browser, the Blender export and the NexusFactory runner.
export function generateTree(seed, lod, skeleton = null) {
  if (skeleton) {
    const [bole, ...branches] = skeleton.wood;
    skeleton = {
      ...skeleton,
      wood: [{ ...bole, path: [[-29, -310, -30, 20], [-17, -76, -26, 11], ...bole.path] }, ...branches],
    };
  }
  const { vertices, wood, leaves } = growWood(seed, lod, skeleton);
  const greenery = growFoliage(seed, lod, { wood, leaves });
  const mesh = new Float32Array(vertices.length + greenery.length);
  mesh.set(vertices);
  mesh.set(greenery, vertices.length);
  return { mesh, wood, leaves };
}
