import {createEngine, defineRuntimeKit} from 'nexusengine';
import {createHash} from 'node:crypto';
import {readFileSync, readdirSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {resolve} from 'node:path';
import {NEXUS_COMMIT} from '../src/game/content.js';

export const digest = bytes => createHash('sha256').update(bytes).digest('hex');
const base = fileURLToPath(new URL('../', import.meta.url));
const files = dir => readdirSync(resolve(base,dir), {recursive:true}).sort()
  .filter(p => /\.(?:js|mjs|nexus|json)$/.test(p)).map(p => dir+'/'+p.replaceAll('\\','/'));
const paths = [...files('src'), ...files('production'), ...files('data')];
const version = '1';
const revision = digest(JSON.stringify([NEXUS_COMMIT,...paths.map(p=>[p,digest(readFileSync(resolve(base,p)))])]));

export function loadDocuments() {
  return new Map(paths.filter(p=>p.endsWith('.nexus')&&!p.startsWith('production/menu/')).map(path=>{
    const doc=JSON.parse(readFileSync(resolve(base,path),'utf8'));
    if ('production/'+doc.id+'.nexus'!==path) throw Error('Incorrect factory identity in '+path);
    return [doc.id,doc];
  }));
}

export function installFactories(operations,documents=new Map()) {
  const engine=createEngine({sequence:{resolve:id=>documents.get(id)}});
  engine.installKit(defineRuntimeKit({id:'across-canopy-production',operations}));
  const seq=engine.n.sequence;
  return {
    preflight(id,job) {
      const report=seq.lint(documents.get(id),{inputs:{job}});
      if(!report.ok) throw Error(JSON.stringify(report.diagnostics));
      return seq.prepare(documents.get(id)).lock;
    },
    async produce(id,job,beforeReplay) {
      const lock=this.preflight(id,job);
      const run=await seq.run(documents.get(id),{job},{record:true,lock});
      beforeReplay?.();
      const replay=await seq.reproduce(run.receipt);
      if(digest(JSON.stringify(replay.outputs))!==digest(JSON.stringify(run.outputs)))
        throw Error('Factory replay diverged for '+id);
      return {outputs:run.outputs,lock,receipt:run.receipt};
    },
    operations:()=>seq.discoverOperations()
  };
}

export function provider(id,inputs,execute,stamp=revision) {
  return {id,inputs,outputs:{asset:'object'},version,revision:stamp,execute};
}

// Also route the existing stand-alone authoring commands through Sequence.
// They expose their old mesh manifests, with no external checkout or scheduler.
export function author(documentPath, generators) {
  const operations=[], documents=new Map();
  const stamp=digest(revision+readFileSync(documentPath,'utf8'));
  for(const [id,make] of Object.entries(generators)){
    const operation='canopy.export.'+id;
    operations.push(provider(operation,{job:'object'},({job})=>({asset:make(job)}),stamp));
    documents.set(id,{id,version,inputs:{job:'object'},outputs:{asset:'object'},
      steps:[{id:'make',version,use:operation,bind:{job:'input.job'}}],publish:{asset:'make.asset'}});
  }
  const runner=installFactories(operations,documents);
  return async(id,job)=>{
    const {outputs,receipt}=await runner.produce(id,job);
    return {...outputs.asset,receipt:digest(JSON.stringify(receipt))};
  };
}
