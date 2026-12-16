// Offline NexusFactory adapter. Authoring and the playable world share the
// same recipe normalizer, stand, village, deck and crossing factories.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { layouts, makeConfig, profiles, siteAt } from '../source/src/regions/atlas.js';
import { growStand } from '../source/src/regions/growth.js';
import { auditGrowth } from '../source/src/regions/growth-audit.js';
import { fungi } from '../source/src/regions/fungi.js';
import { timber } from '../source/src/regions/timber.js';
import { settlement } from '../source/src/regions/village.js';
import { crossings } from '../source/src/regions/routes.js';

const [root, file] = process.argv.slice(2);
if (!root)
  throw new Error('Supply a read-only NexusFactory checkout and optionally an exported Regions JSON file.');
const load = (name) => import(pathToFileURL(resolve(root, 'kits/ProceduralKit/src', name + '.mjs')));
const { createProceduralKitRuntime } = await load('runtime');
const { GeneratorRegistry } = await load('generator-registry');
const { createObjectAlgorithmRegistry } = await load('algorithm-registry');
const generatorRegistry = new GeneratorRegistry();
const runtime = createProceduralKitRuntime({
  generatorRegistry,
  algorithmRegistry: createObjectAlgorithmRegistry(),
});

generatorRegistry.register({
  id: 'across.region',
  generate({ seed, recipe, address, day }) {
    const config = makeConfig(seed, recipe);
    const site = siteAt(config, ...address);
    const stand = growStand(site, day);
    const issues = auditGrowth(stand);
    if (issues.length) throw new Error(site.id + ' ' + issues.join(', '));
    const hash = createHash('sha256');
    const levels = [0, 1, 2].map((lod) => {
      let triangles = 0;
      for (const mesh of [timber(site, stand, lod), settlement(site, lod), crossings(config, site, lod), ...(site.r8?[fungi(site,lod,stand)].filter(m=>m.length):[])]) {
        if (mesh.length % 30 || !mesh.length || !mesh.every(Number.isFinite))
          throw new Error('Invalid mesh ' + site.id);
        triangles += mesh.length / 30;
        hash.update(mesh);
      }
      return triangles;
    });
    return {
      mode: 'mesh',
      profile: site.name,
      seed,
      address,
      day,
      levels,
      deterministicHash: hash.digest('hex'),
    };
  },
});

const version=Number(process.env.CANOPY_VERSION||1);
const recipes = file
  ? [JSON.parse(readFileSync(resolve(file), 'utf8'))]
  : [
      ...layouts.map((_, layout) => makeConfig(41731, { version,layout })),
      ...profiles.map((_, i) => makeConfig(41731, { version,weights: profiles.map((_, n) => +(i === n)) })),
    ];
const results = [];
for (const recipe of recipes) {
  for (const address of [
    [0, 0, 0],
    [0, -1, 0],
    [0, 0, -1],
    ...(recipe.version===2?[[0,-7,0],[0,-14,0],[0,-44,0]]:[]),
  ]) {
    const request = { generator: 'across.region', recipe, seed: recipe.seed, day: 1, address };
    const first = await runtime.generate(request);
    const again = await runtime.generate(request);
    if (first.deterministicHash !== again.deterministicHash) throw new Error('Replay mismatch');
    results.push({ ...first, layout: recipe.layout });
  }
}
console.log(JSON.stringify({ runtime: runtime.snapshot(), results }, null, 2));
