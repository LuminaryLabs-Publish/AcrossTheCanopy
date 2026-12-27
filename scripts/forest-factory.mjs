import {author} from '../source/production/runtime.mjs';
import { tree } from '../source/src/game/canopy.js';
import { generateTree } from '../source/src/forest/generator.js';
import { createHabitat } from '../source/src/forest/habitat.js';
import { makeTextureData } from '../source/src/forest/surface.js';
import { writeFileSync, mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
const [output,option]=process.argv.slice(2);
if (!output) throw Error('Supply a destination directory');
let hero;
const hash = (data) => createHash('sha256').update(data).digest('hex');
const write = (path, data) => writeFileSync(resolve(output, path), data);
mkdirSync(output, { recursive: true });
const run=author(new URL(import.meta.url),{
  Tree({seed,profile}) {
    const {mesh}=generateTree(seed,profile==='hero'?0:1,profile==='hero'?tree:null);
    if (!mesh.length||!mesh.every(Number.isFinite)||mesh.length%30) throw Error('Invalid tree');
    if(profile==='hero')hero=mesh;
    return {mode:'mesh',profile,seed,triangles:mesh.length/30,deterministicHash:hash(mesh)};
  },
  Habitat({seed}) {
    const cells=createHabitat(seed).update([0,86,56]);
    return {mode:'cells',profile:'perch',seed,trees:cells.reduce((n,c)=>n+c.trees.length,0),deterministicHash:hash(JSON.stringify(cells))};
  }
});
const results=[await run('Habitat',{seed:73}),await run('Tree',{seed:73,profile:'hero'})];
write('hero.bin',hero);
for(let i=0;i<8;i++)results.push(await run('Tree',{profile:'variant',seed:701+i*137}));
write('factory.json',JSON.stringify({results,snapshot:'engine.n.sequence'},null,2)+'\n');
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
