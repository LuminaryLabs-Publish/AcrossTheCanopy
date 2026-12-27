import {author} from '../source/production/runtime.mjs';
import assets from '../source/src/world/market-mesh.js';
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
const args=process.argv.slice(2);
const dir=args[0]==='--verify'?args[1]:args[0];
if(!dir)throw Error('Supply a destination directory');
mkdirSync(dir,{recursive:true});
validateRoutes(sites, bridges);
const output = [],producers=new Map();
function recipe(id,make){producers.set(id,make);}
for(const [profile,vertices] of Object.entries(assets))
  recipe('market-'+profile,()=>new Float32Array(vertices));
for (const s of sites) {
  recipe(s.name, () => village(s));
  recipe('crew-' + s.id, (seed) => actor(resident(s.id, 0, seed).look, 0));
}
recipe('bridges', paths);
recipe('glider', () => actor(42, 0, true));
for (let i = 1; i <= 3; i++) recipe('tree-' + i, () => giantPass(sites, i));
let bytes;
const run=author(new URL(import.meta.url),{
  Lift({profile,seed}) {
    const data=producers.get(profile)(seed);
    if(!data.length || data.length%30 || !data.every(Number.isFinite)) throw Error('Invalid mesh '+profile);
    bytes=Buffer.from(data.buffer,data.byteOffset,data.byteLength);
    return {mode:'mesh',seed,profile,triangles:data.length/30,deterministicHash:createHash('sha256').update(bytes).digest('hex')};
  }
});
for(const profile of producers.keys())for(const seed of [73,191]){
  output.push(await run('Lift',{profile,seed}));
  writeFileSync(resolve(dir,profile+'-'+seed+'.bin'),bytes);
}
writeFileSync(resolve(dir,'manifest.json'), JSON.stringify({sites,output,snapshot:'engine.n.sequence'},null,2)+'\n');
