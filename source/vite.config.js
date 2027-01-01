import {readFileSync} from 'node:fs';
import {checks} from './src/forest/physical.js';
const renderConfig=Object.fromEntries(Object.entries(checks).map(([id,verify])=>{
  const options=JSON.parse(readFileSync(new URL('./production/'+id+'.nexus',import.meta.url),'utf8')).steps[0].config;
  verify(options);
  return [id,options];
}));
import { defineConfig } from 'vite';
import {buildId} from './build-id.mjs';
import { copyFile, mkdir, readFile } from 'node:fs/promises';
import { resolve } from 'node:path';

const wasmArtifacts = resolve('node_modules/nexusengine/kits/render/graphics-language-kit/runtime/artifacts');

function copyNexusGlRuntime() {
  let destination;
  return {
    configResolved({root,build}){
      destination=resolve(root,build.outDir,build.assetsDir,'artifacts');
    },
    name: 'across-copy-nexusgl-runtime',
    configureServer(server) {
      server.middlewares.use(async (request, response, next) => {
        const match = request.url?.match(/\/graphics-language-kit\/runtime\/(manifest\.json|nexusgl\.mjs|nexusgl\.wasm)(?:\?.*)?$/);
        if (!match) return next();
        try {
          const body = await readFile(resolve(wasmArtifacts, match[1]));
          response.setHeader('Content-Type', match[1].endsWith('.json') ? 'application/json' : match[1].endsWith('.mjs') ? 'text/javascript' : 'application/wasm');
          response.setHeader('Cache-Control', 'no-cache');
          response.end(body);
        } catch (error) {
          next(error);
        }
      });
    },
    async closeBundle() {
      await mkdir(destination, { recursive: true });
      for (const file of ['manifest.json', 'nexusgl.mjs', 'nexusgl.wasm']) {
        await copyFile(resolve(wasmArtifacts, file), resolve(destination, file));
      }
    },
    generateBundle(_, bundle) {
      for (const chunk of Object.values(bundle)) {
        if (chunk.type === 'chunk' && Object.keys(chunk.modules).some(id => /\/node_modules\/three\//.test(id))) {
          throw new Error('The NexusGL game bundle must not include Three.js.');
        }
      }
    }
  };
}

export default defineConfig({
  base: './',
  define: { __CANOPY_RENDER__:JSON.stringify(renderConfig), __ATC_BUILD__: JSON.stringify(buildId()) },
  worker: { format: 'es' },
  optimizeDeps: { exclude: ['nexusengine'] },
  build: { assetsDir: 'assets' },
  plugins: [copyNexusGlRuntime()]
});
