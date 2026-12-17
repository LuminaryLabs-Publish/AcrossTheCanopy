import test from 'node:test';
import assert from 'node:assert/strict';
import {makeConfig,profiles,biomeAt,siteAt} from '../src/regions/atlas.js';
import {ecology} from '../src/regions/ecology.js';
import {worldKey} from '../src/regions/journey.js';
import {wardAt} from '../src/regions/civilization.js';
const seed=41731;
const old=makeConfig(seed,{version:2,cities:true,wilds:true});
const cfg=makeConfig(seed,{...old,volumetric:true});
const read=(x,y,z)=>ecology(seed,x,y,z,profiles);
test('legacy and volumetric recipes round trip separately',()=>{
  assert.notEqual(worldKey(old),worldKey(cfg));
  for(const c of [old,cfg])assert.deepEqual(makeConfig(seed,JSON.parse(JSON.stringify(c))),c);
  assert.equal(siteAt(old,45,-22,7).environment,undefined);
  assert.deepEqual(biomeAt(old,4000,-2200,55).ecology,ecology(seed,4000,-2200,55,profiles,false).weights);
});
test('all habitats and natural voids at each elevation',()=>{
  for(const y of [60,-1404,-7000]){
    const seen=new Set(); let empty=0;
    for(let i=-18;i<=18;i++)for(let k=-18;k<=18;k++){
      const e=read(i*770,y,k*770);
      seen.add(e.name);
      assert.ok(Math.abs(e.weights.reduce((a,b)=>a+b)-1)<1e-9);
      if(i%3===0&&k%3===0){
        const site=siteAt(cfg,i*7,Math.round((y-96)/72),k*7);
        if(site.naturalCavern){
          assert.ok(!wardAt(siteAt(cfg.foundation,site.i,site.j,site.k)));
          empty++;
        }
      }
    }
    console.log('elevation',y,'profiles',seen.size,'open groves',empty,'of 169');
    assert.equal(seen.size,36);assert.ok(empty>0&&empty<125);
  }
});
test('XYZ routes reproduce in reverse and vary by location',()=>{
  const paths=[];
  for(const axis of [0,2,1,1]){
    const points=Array.from({length:801},(_,i)=>{
      const p=[paths.length===3?8120:2220,-1404,4300];
      p[axis]+=i*(axis===1?-25:25);return p;
    });
    const route=points.map(p=>read(...p));
    const changes=route.filter((e,i)=>i&&route[i-1].index!==e.index).length;
    console.log('axis',axis,changes,'dominant changes per 20 km');
    assert.ok(changes>=5);
    for(let i=800;i>=0;i-=8)assert.deepEqual(read(...points[i]),route[i]);
    paths.push(route.map(e=>e.index));
  }
  assert.notDeepEqual(paths[2],paths[3]);
});
test('continuous weights across grove boundaries and deep Skywell light',()=>{
  for(let i=-20;i<=20;i++)for(let d=0;d<3;d++){
    const a=[112*i,-720,4032],b=a.slice();a[d]-=.0001;b[d]+=.0001;
    const l=biomeAt(cfg,...a),r=biomeAt(cfg,...b);
    assert.ok(l.ecology.every((v,k)=>Math.abs(v-r.ecology[k])<.0001));
    assert.ok(Math.abs(l.light-r.light)<.0001);
  }
  assert.ok(read(0,-1404,-2016).environment.sunlight>.8);
});

import {cavernStart,nearestSite} from '../src/regions/atlas.js';
import {journey} from '../src/regions/journey.js';
test('cavern shortcut uses flyable natural openings',()=>{
  const g=journey(cfg),s=g.s,p=s.p,start=cavernStart(cfg);
  assert.ok(start);
  Object.assign(p,start,{grounded:false,gliding:true,wings:1,vz:-21,airspeed:21});
  s.site=nearestSite(cfg,p.x,p.y,p.z);s.pitch=-.16;
  for(let i=0;i<600;i++)g.step({},1/60);
  console.log('cavern flight',start,'after 10 seconds',p.x,p.y,p.z);
  assert.ok(s.p===p&&p.gliding&&!p.grounded&&start.z-p.z>100);
});
