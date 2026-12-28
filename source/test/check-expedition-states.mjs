// Disposable game states, no modifications to any browser profile.
// The branch matrix tests decisions with explicitly prepared conditions.
// Physical journey tests in check-living-flight and check-expedition run separately.
import assert from 'node:assert/strict';
import {readFileSync,mkdirSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {createEngine,defineRuntimeKit} from 'nexusengine';
import {buildId} from '../build-id.mjs';
import {digest,loadDocuments,provider} from '../production/runtime.mjs';
import {makeConfig} from '../src/regions/atlas.js';
import {chartWorld,bindCampaign,currentRecipe} from '../src/living/foundations.js';
import {skywell,wind,fire} from '../src/living/weatherfront.js';
import {encounter,gameState} from '../src/living/expedition.js';
import {journey,unpack,worldKey} from '../src/regions/journey.js';
import {campaign,canStart,validLog} from '../src/living/chronicle.js';
import {resolveScene} from '../src/living/adventures.js';

const folder=resolve(process.argv[2]??'../evidence/states');
mkdirSync(folder,{recursive:true});
const documents=loadDocuments(),engine=createEngine();
const ops={Planet:chartWorld,Campaign:bindCampaign,Skywell:skywell,Wind:wind,Fire:fire,Encounter:encounter,GameState:gameState};
engine.installKit(defineRuntimeKit({id:'canopy-state-check',operations:Object.entries(ops).map(([name,fn])=>
  provider('canopy.'+name,documents.get(name).inputs,input=>({asset:fn(input)})))}));
async function produce(id,inputs){
  const doc=documents.get(id),seq=engine.n.sequence;
  assert.ok(seq.lint(doc,{inputs}).ok);
  const {outputs,receipt}=await seq.run(doc,inputs,{record:true,lock:seq.prepare(doc).lock});
  assert.deepEqual((await seq.reproduce(receipt)).outputs,outputs);
  return outputs.asset;
}
const states=[],seeds=[41731,115202,779943,...Array.from({length:37},(_,i)=>21709+i*913)];
for(const [i,seed] of seeds.entries()){
  const config=makeConfig(seed,{...currentRecipe,layout:i%3});
  const job={seed,recipe:config,day:1,address:[0,0,0]};
  const Planet=await produce('Planet',{job});
  const Campaign=await produce('Campaign',{job,Planet});
  const Skywell=await produce('Skywell',{job,Planet});
  const Wind=await produce('Wind',{job,Skywell});
  const Fire=await produce('Fire',{job,Skywell,Wind});
  const Encounter=await produce('Encounter',{job,Campaign,Skywell,Wind,Fire});
  for(const scenario of ['warning','flying','landed','torn','nursery']){
    const start=await produce('GameState',{job:{...job,scenario},Campaign,Encounter});
    const db=new Map(),key=worldKey(config),storage={getItem:k=>db.get(k)??null,setItem:(k,v)=>db.set(k,v)};
    const game=journey(config,storage,{persistentCanopy:true,opening:true,start});
    assert.ok(game.save());
    const path=resolve(folder,seed+'-'+scenario+'.json');
    writeFileSync(path,db.get(key));
    const bytes=readFileSync(path,'utf8');
    const raw=unpack(config,bytes);
    assert.deepEqual(raw.chronicle.field,start.field);
    db.set(key,bytes);
    const restored=journey(config,storage,{persistentCanopy:true,opening:true});
    assert.equal(restored.snapshot(),bytes);
    if(scenario==='flying'||scenario==='warning'){
      assert.equal(restored.s.p.gliding,scenario==='flying');
      if(scenario==='warning')restored.command('glide');
      for(let i=0;i<540;i++)restored.step({dive:1},1/60);
      assert.ok(restored.s.p.gliding&&restored.s.p.y<0);
      restored.command('recall');
      assert.ok(restored.docked()&&!restored.s.fall);
    }
    if(scenario==='nursery')assert.ok(restored.s.chronicle.gardens[start.home]);
    if(scenario==='torn'){
      restored.log('mend');assert.equal(restored.s.chronicle.field.condition,100);
    }
    states.push({seed,scenario,save:digest(bytes)});
  }
}
assert.equal(new Set(states.map(s=>s.save)).size,200);
const config=makeConfig(41731,currentRecipe);
const base=journey(config,null,{persistentCanopy:true}).s;
// Exercise every reachable response with sufficient inventory and completed routes.
// No elapsed-play or travel claim follows from these synthetic prerequisites.
const c=base.chronicle;
c.flight='free';c.field.gathered=4;c.field.notes={lift:true,deep:true};
for(let i=0;i<10;i++){
  const id=i+':0:0';c.visits[id]=1;c.masts[id]=1;c.gardens[id]={day:1,last:1,donated:1};
}
for(const k in base.book.civic.bag)base.book.civic.bag[k]=10;
base.book.credits=20;
const seen=new Set(),terminal=new Set();
const scenes=campaign.chapters.filter(ch=>ch.scene);
function branch(i,s){
  if(i===scenes.length){
    assert.ok(s.chronicle.finished.homeward);
    assert.ok(validLog(s.chronicle,s.book.day));
    terminal.add(digest(JSON.stringify(s.chronicle.finished)));
    return;
  }
  const scene=scenes[i];
  if(!canStart(s.chronicle,scene))return branch(i+1,s);
  for(const key in scene.outcomes){
    const child=structuredClone(s);
    child.chronicle.active=scene.id;
    assert.ok(resolveScene(child,scene,key),scene.id+' '+key);
    const snapshot=JSON.stringify(child);
    assert.equal(resolveScene(child,scene,key),false);
    assert.equal(JSON.stringify(child),snapshot);
    seen.add(scene.id+'/'+key);
    branch(i+1,child);
  }
}
for(const lift in campaign.chapters[0].outcomes)for(const signal in campaign.chapters[1].outcomes){
  const s={book:base.book,chronicle:structuredClone(c),site:{id:'0:0:0'}};
  s.chronicle.finished={lift:{choice:lift,day:1},signal:{choice:signal,day:1}};
  branch(0,s);
}
assert.equal(terminal.size,2048);
assert.equal(seen.size,20);
const report={build:buildId(),seeds:seeds.length,exported:states.length,restored:states.length,
  syntheticBranchCombinations:terminal.size,verifiedChoices:[...seen].sort(),states};
writeFileSync(resolve(folder,'report.json'),JSON.stringify(report,null,2));
console.log(report.build,report.restored,'states restored,',report.syntheticBranchCombinations,'decision combinations');
