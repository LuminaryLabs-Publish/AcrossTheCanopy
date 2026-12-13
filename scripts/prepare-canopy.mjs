// Extract the reviewed swept rings once, without importing a glTF runtime.
import { readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
const source = new URL(
  '../source/assets/world/authoring/giant-tree/prepared/giant-tree/asset-74a744c4652f5b3ed119bab6da0a81fc23bf3e185f69eb43f9890e84955499e5/scene.glb',
  import.meta.url,
);
const b = readFileSync(source),
  hash = createHash('sha256').update(b).digest('hex');
if (hash !== '1fbb768459bd557e5a467174059c45628b2e4b1ecb49b5100679d7e435033907')
  throw Error('Review ring topology before changing the specimen');
const end = 20 + b.readUInt32LE(12),
  g = JSON.parse(b.subarray(20, end));
const wood = [],
  leaves = [];
for (const i of g.nodes[0].children) {
  const n = g.nodes[i],
    id = n.extras.sourceNodeId;
  if (i > 107) continue;
  if (i >= 60) {
    leaves.push({ id, tip: n.translation, scale: n.scale });
    continue;
  }
  const mesh = g.meshes[g.nodes[n.children[0]].mesh];
  const acc = g.accessors[mesh.primitives[0].attributes.POSITION],
    view = g.bufferViews[acc.bufferView];
  const sides = i === 1 ? 20 : n.name.startsWith('secondary') ? 8 : 10;
  const spans = Math.floor(acc.count / (6 * sides)) - (i === 1 ? 1 : 0);
  const rings = [];
  for (let j = 0; j <= spans; j++) {
    const pts = Array.from({ length: sides }, (_, k) => {
      const index = (Math.min(j, spans - 1) * sides + k) * 6 + (j === spans ? (i === 1 ? 1 : 2) : 0);
      return [0, 1, 2].map((a) => b.readFloatLE(end + 8 + view.byteOffset + 12 * index + 4 * a));
    });
    const center = [0, 1, 2].map((a) => pts.reduce((v, p) => v + p[a], 0) / sides);
    const radius = Math.hypot(...center.map((v, k) => v - pts[0][k]));
    if (!(radius >= 0 && radius < 12)) throw Error([id, j, radius, center, view.byteOffset].join(','));
    rings.push([...center, Math.max(0.01, radius)]);
  }
  const parent =
    i === 1 ? null : i < 12 ? wood[0].id : wood[(i - 12) % 3 ? 11 + 3 * Math.floor((i - 12) / 3) : 0].id;
  wood.push({ id, parent, rings });
}
if (new Set(wood.map((x) => x.id)).size !== 59 || leaves.length !== 48) throw Error('Incomplete tree');
writeFileSync(
  new URL('../source/src/game/specimen.json', import.meta.url),
  JSON.stringify({ hash, wood, leaves }, (_, v) => (typeof v === 'number' ? +v.toFixed(4) : v)) + '\n',
);
