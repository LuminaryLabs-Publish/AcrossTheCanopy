import {createEngine,defineRuntimeKit} from 'nexusengine';
import {calculateOrthographicCameraFit} from 'nexusengine/domains/camera/framing';
import {chartWorld,currentRecipe} from '../living/foundations.js';
import {skywell,wind} from '../living/weatherfront.js';

const limits={
  MenuLandscape:{farRows:[2,8],farDensity:[8,44],understory:[0,40],skywellOffset:[-30,30]},
  MenuCivilization:{village:[0,15],watch:[0,15],observatory:[0,15],landing:[0,15],bridgeSag:[1,12],beacons:[1,15]},
  IsometricCamera:{azimuth:[25,65],elevation:[22,50],width:[120,230],drift:[0,.1]},
  StorybookMaterials:{grain:[0,.095]},
  LivingAnimation:{sailSeconds:[4,90],glideSeconds:[12,120],flock:[0,32],leaves:[0,96],smoke:[0,24]},
  GameplayTransition:{approachMs:[0,3000],dissolveMs:[0,1800],zoom:[1,3]}
};
function check(id,c){
  for(const [k,[min,max]] of Object.entries(limits[id]??{})){
    if(!Number.isFinite(c[k])||c[k]<min||c[k]>max)throw RangeError(id+' invalid '+k);
  }
  if(id==='LivingAnimation'||id==='MenuLandscape'||id==='MenuCivilization'){
    for(const k of Object.keys(limits[id])){
      if(k!=='bridgeSag'&&k!=='skywellOffset'&&!Number.isInteger(c[k]))throw Error('Invalid count '+k);
    }
  }
  if(id==='MenuLandscape'&&(!Array.isArray(c.trees)||c.trees.length<4||c.trees.length>16||
    !c.trees.every(p=>Array.isArray(p)&&p.length===4&&p.every(Number.isFinite)&&p[3]>.1&&p[3]<=2)))
    throw Error('Invalid grove');
  if(id==='StorybookMaterials')for(const key of 'ink bark amber cedar pine canopy sunlit roof litRoof plaster mist paper'.split(' '))
    if(!/^#[0-9a-f]{6}$/i.test(c[key]))throw Error('Invalid ink '+key);
  if(id==='MenuInterface'&&(!c.title||c.actions?.map(a=>a[0]).join('/')!=='continue/new/load/settings'||c.actions.some(a=>!a[1])))
    throw Error('Menu actions incomplete');
}

const producers={
  Planet:[[],chartWorld],
  Skywell:[['Planet','PlanetHistory'],skywell],
  Wind:[['Skywell'],wind],
  MenuLandscape:[['Skywell'],({Skywell:{well}},c)=>({...c,seed:well.seed,world:well.world,well:well.name,radius:well.radius,regrowth:well.regrowth})],
  MenuCivilization:[['MenuLandscape','Skywell'],({MenuLandscape:a,Skywell:w},c)=>{
    const hosts=[c.village,c.watch,c.observatory,c.landing];
    if(hosts.some(i=>!a.trees[i])||new Set(hosts).size!==hosts.length)throw Error('Invalid host trees');
    return {...c,hosts:hosts.map(i=>a.trees[i]),decks:w.rooms.decks.map(d=>d.id),home:w.rooms.from,well:a.well};
  }],
  IsometricCamera:[['MenuLandscape'],({MenuLandscape:a,job},c)=>{
    const yaw=c.azimuth*Math.PI/180,pitch=c.elevation*Math.PI/180;
    const D=[Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),Math.cos(yaw)*Math.cos(pitch)];
    const side=c.width/(Math.sin(yaw)+Math.cos(yaw));
    const fit=calculateOrthographicCameraFit({bounds:{min:[-side/2,0,-side/2],max:[side/2,0,side/2]},
      viewport:job.viewport,padding:1,camera:{projection:'orthographic',preferredDirection:D}});
    return {...c,width:fit.projectedExtents.width*2,direction:fit.direction,projection:fit.projection,pitch,yaw,focus:a.skywellOffset};
  }],
  StorybookMaterials:[['MenuLandscape'],({MenuLandscape:a},c)=>({...c,season:a.regrowth})],
  LivingAnimation:[['Wind','MenuCivilization'],({Wind,MenuCivilization:m},c)=>({...c,lift:Wind.lift,eddy:Wind.eddy,mill:m.hosts[0]})],
  MenuInterface:[['MenuCivilization'],({MenuCivilization:m},c)=>({...c,place:m.well})],
  GameplayTransition:[['IsometricCamera','MenuInterface'],({IsometricCamera:a,MenuInterface:m},c)=>({...c,focus:a.focus,place:m.place})]
};

// A separate Sequence root shares world operations but has no Fire, Encounter,
// GameState, clock or storage. A receipt contains data only, never WebGL handles.
export function menuSequence(documents){
  const seqEngine=createEngine({sequence:{resolve:id=>documents.get(id)}});
  const operations=Object.entries(producers).map(([id,[deps,produce]])=>({
    id:'canopy.'+id,version:'1',revision:'1',
    inputs:Object.fromEntries(['job',...deps].map(k=>[k,'object'])),outputs:{asset:'object'},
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
