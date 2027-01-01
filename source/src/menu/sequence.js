import {worldHorizon} from '../providers/world-horizon.js';
import {checks} from '../forest/physical.js';
import {cityPorts,cityChecks,cityFactories} from '../living/metro.js';
import {createEngine,defineRuntimeKit} from 'nexusengine';
import {chartWorld,currentRecipe} from '../living/foundations.js';
import {skywell,wind} from '../living/weatherfront.js';

// Stable public document IDs for existing Kit routes. Camera and materials
// now describe a perspective shot of the same generated city as the game.
const limits={
  MenuLandscape:{far:[2400,6000]},MenuCivilization:{foundry:[0,23],landing:[0,23]},
  IsometricCamera:{fov:[42,84],drift:[0,20]},StorybookMaterials:{},
  LivingAnimation:{flightSeconds:[5,35]},GameplayTransition:{approachMs:[0,4000],dissolveMs:[0,1800]}
};
function check(id,c){
  for(const [k,[min,max]] of Object.entries(limits[id]??{}))
    if(!Number.isFinite(c[k])||c[k]<min||c[k]>max)throw RangeError(id+' invalid '+k);
  if(id==='IsometricCamera'){
    for(const path of [c.track,c.gaze])if(!Array.isArray(path)||path.length!==5||
      !path.every(p=>Array.isArray(p)&&p.length===3&&p.every(Number.isFinite)))throw Error('Invalid camera track');
  }
  if(id==='StorybookMaterials'&&!/^#[0-9a-f]{6}$/i.test(c.mist))throw Error('Invalid atmospheric colour');
  if(id==='MenuInterface'&&(!c.title||c.actions?.map(a=>a[0]).join('/')!=='continue/new/load/settings'||c.actions.some(a=>!a[1])))
    throw Error('Menu actions incomplete');
}

const producers={
  Planet:[[],chartWorld],
  Skywell:[['Planet','PlanetHistory'],skywell],
  ...Object.fromEntries(Object.entries(cityPorts).map(([id,deps])=>[id,[deps,cityFactories[id]]])),
  Wind:[['Skywell','Transit'],wind],
  WorldHorizon:[['Skywell','Transit'],worldHorizon],
  MenuLandscape:[['Skywell','Transit','WorldHorizon'],({Skywell:{well},Transit,WorldHorizon},c)=>
    ({...c,horizon:WorldHorizon,profile:well,city:Transit,seed:well.seed,world:well.world,well:well.name})],
  MenuCivilization:[['MenuLandscape','Skywell'],({MenuLandscape:a,Skywell:w},c)=>{
    if(c.landing!==w.rooms.tree||!a.city.stems.includes(c.foundry)||a.city.seed!==w.well.seed)
      throw Error('Invalid host trees');
    return {...c,decks:w.rooms.decks.map(d=>d.id),home:w.rooms.from,well:a.well};
  }],
  IsometricCamera:[['MenuLandscape'],({MenuLandscape:{profile:w}},c)=>{
    const toWorld=path=>path.map(([x,y,z])=>[x+w.x,y+w.top-96,z+w.z]);
    return {...c,track:toWorld(c.track),gaze:toWorld(c.gaze),projection:'perspective'};
  }],
  StorybookMaterials:[['MenuLandscape'],(_,c)=>c],
  LivingAnimation:[['Wind','MenuCivilization'],({Wind},c)=>({...c,lift:Wind.lift,eddy:Wind.eddy})],
  MenuInterface:[['MenuCivilization'],({MenuCivilization:m},c)=>({...c,place:m.well})],
  GameplayTransition:[['IsometricCamera','MenuInterface'],({MenuInterface:m},c)=>({...c,place:m.place})]
};

// A separate Sequence root shares world operations but has no Fire, Encounter,
// GameState, clock or storage. A receipt contains data only, never WebGL handles.
export function menuSequence(documents){
  const seqEngine=createEngine({sequence:{resolve:id=>documents.get(id)}});
  const operations=Object.entries(producers).map(([id,[deps,produce]])=>({
    id:'canopy.'+id,version:'1',revision:'1',
    inputs:Object.fromEntries(['job',...deps].map(k=>[k,'object'])),outputs:{asset:'object'},
    ...(checks[id]?{validateConfig:checks[id]}:{}),
    ...(cityChecks[id]?{validateConfig:cityChecks[id]}:{}),
    ...(id in limits||id==='MenuInterface'?{validateConfig:c=>check(id,c)}:{}),
    execute:(args,run)=>({asset:produce(args,run.config)})
  }));
  seqEngine.installKit(defineRuntimeKit({id:'canopy-frontispiece',operations}));
  const seq=seqEngine.n.sequence,root=documents.get('MainMenu');
  return async ({seed=41731,width=1920,height=1080,record=false}={})=>{
    const inputs={job:{seed,recipe:currentRecipe,day:1,address:[0,0,0],viewport:{width,height}}};
    const result=seq.lint(root,{inputs});
    if(!result.ok)throw Error('Menu preflight '+JSON.stringify(result.diagnostics));
    const out=await seq.run(root,inputs,{lock:seq.prepare(root).lock,record});
    if(record){
      const replay=await seq.reproduce(out.receipt);
      if(JSON.stringify(out.outputs)!==JSON.stringify(replay.outputs))throw Error('Menu replay differs');
    }
    return record?out.outputs:out;
  };
}
