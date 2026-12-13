// Run against a pinned NexusFactory checkout without vendoring its runtime.
import { tree } from '../source/src/game/canopy.js';
import { generateTree } from '../source/src/forest/generator.js';
import { createHabitat } from '../source/src/forest/habitat.js';
import { makeTextureData } from '../source/src/forest/surface.js';
import { writeFileSync, mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
const [factory, output, option] = process.argv.slice(2);
const api = (file) => import(pathToFileURL(resolve(factory, 'kits/ProceduralKit/src', file + '.mjs')));
const { createProceduralKitRuntime } = await api('runtime');
const { GeneratorRegistry } = await api('generator-registry');
const { createObjectAlgorithmRegistry } = await api('algorithm-registry');
const generatorRegistry = new GeneratorRegistry();
const hash = (data) => createHash('sha256').update(data).digest('hex');
const write = (path, data) => writeFileSync(resolve(output, path), data);
mkdirSync(output, { recursive: true });
generatorRegistry.register({
  id: 'atc.tree',
  generate({ seed, profile }) {
    const { mesh } = generateTree(seed, profile === 'hero' ? 0 : 1, profile === 'hero' ? tree : null);
    if (!mesh.every(Number.isFinite) || mesh.length % 30) throw Error('Invalid tree');
    if (profile === 'hero') write('hero.bin', mesh);
    return { mode: 'mesh', profile, seed, triangles: mesh.length / 30, deterministicHash: hash(mesh) };
  },
});
generatorRegistry.register({
  id: 'atc.world',
  generate({ seed }) {
    const cells = createHabitat(seed).update([0, 86, 56]);
    return {
      mode: 'cells',
      profile: 'perch',
      seed,
      trees: cells.reduce((n, c) => n + c.trees.length, 0),
      deterministicHash: hash(JSON.stringify(cells)),
    };
  },
});
const runtime = createProceduralKitRuntime({
  generatorRegistry,
  algorithmRegistry: createObjectAlgorithmRegistry(),
});
const results = [];
for (const req of [
  { generator: 'atc.world', seed: 73 },
  { generator: 'atc.tree', profile: 'hero', seed: 73 },
  ...Array.from({ length: 8 }, (_, i) => ({
    generator: 'atc.tree',
    profile: 'variant',
    seed: 701 + i * 137,
  })),
]) {
  const a = await runtime.generate(req),
    b = await runtime.generate(req);
  if (a.deterministicHash !== b.deterministicHash) throw Error('Seed mismatch');
  results.push(a);
}
write('factory.json', JSON.stringify({ results, snapshot: runtime.snapshot() }, null, 2) + '\n');
if (option === '--4k')
  for (const [kind, name] of ['bark', 'leaf'].entries()) {
    const { data, normal } = makeTextureData(kind, 4096);
    for (const [suffix, input] of [
      ['', data],
      ['-normal', normal],
    ]) {
      const p = spawnSync(
        'convert',
        [
          '-size',
          '4096x4096',
          '-depth',
          '8',
          'rgba:-',
          '-strip',
          '-define',
          'png:compression-level=2',
          'PNG24:' + resolve(output, name + suffix + '.png'),
        ],
        { input },
      );
      if (p.status !== 0) throw Error(p.stderr);
    }
  }
