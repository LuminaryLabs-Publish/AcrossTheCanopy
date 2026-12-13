// Generate the same shapes as the browser and validate every recipe twice.
import { actor } from '../source/src/world/actors.js';
import { paths } from '../source/src/world/scene.js';
import { village } from '../source/src/world/village.js';
import { giantPass } from '../source/src/world/giant.js';
import { sites, bridges } from '../source/src/world/sites.js';
import { resident } from '../source/src/world/people.js';
import { validateRoutes } from '../source/src/world/cohesion.js';
import { createHash } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
const [factory, dir] = process.argv.slice(2);
const load = (key) => import(pathToFileURL(resolve(factory, 'kits/ProceduralKit/src', key + '.mjs')));
const { createProceduralKitRuntime } = await load('runtime');
const { GeneratorRegistry } = await load('generator-registry');
const { createObjectAlgorithmRegistry } = await load('algorithm-registry');
mkdirSync(dir, { recursive: true });
const registry = new GeneratorRegistry();
const runtime = createProceduralKitRuntime({
  generatorRegistry: registry,
  algorithmRegistry: createObjectAlgorithmRegistry(),
});
validateRoutes(sites, bridges);
const output = [];
async function recipe(profile, make) {
  registry.register({
    id: 'lift.' + profile,
    generate({ seed }) {
      const data = make(seed);
      if (!data.length || data.length % 30 || !data.every(Number.isFinite))
        throw Error('Invalid mesh ' + profile);
      const bytes = Buffer.from(data.buffer, data.byteOffset, data.byteLength);
      writeFileSync(resolve(dir, profile + '.bin'), bytes);
      return {
        mode: 'mesh',
        seed,
        profile,
        triangles: data.length / 30,
        deterministicHash: createHash('sha256').update(bytes).digest('hex'),
      };
    },
  });
  const req = { generator: 'lift.' + profile, seed: 73 };
  const a = await runtime.generate(req),
    b = await runtime.generate(req);
  if (a.deterministicHash !== b.deterministicHash) throw Error('Mismatch ' + profile);
  output.push(a);
}
for (const s of sites) {
  await recipe(s.name, () => village(s));
  await recipe('crew-' + s.id, (seed) => actor(resident(s.id, 0, seed).look, 0));
}
await recipe('bridges', paths);
await recipe('glider', () => actor(42, 0, true));
for (let i = 1; i <= 3; i++) await recipe('tree-' + i, () => giantPass(sites, i));
writeFileSync(
  resolve(dir, 'manifest.json'),
  JSON.stringify({ sites, output, snapshot: runtime.snapshot() }, null, 2) + '\n',
);
