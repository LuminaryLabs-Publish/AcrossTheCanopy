import test from 'node:test';
import assert from 'node:assert/strict';
import {storyActor,storyStatic,storyPilot} from '../src/forest/story-art.js';
import {eye,decks} from '../src/game/canopy.js';
import {AUTHORED_OBJECTS} from '../src/game/content.js';
import {fragment} from '../src/forest/surface.js';

test('Signal decks, inhabitants and courier share authored positions and eye height',()=>{
  const built=storyStatic();
  assert.equal(built.size,decks.length);
  const finite=m=>assert.ok(m.length>300 && m.length%30===0 && m.every(Number.isFinite));
  for(const [key,[x,y,z],width,depth] of decks){
    const id=AUTHORED_OBJECTS.find(o=>o.id.endsWith('/'+key))?.id;
    const model=built.get(id);
    assert.ok(model,id);
    finite(model);
    let support=0;
    for(let i=0;i<model.length;i+=10){
      assert.ok(Math.abs(model[i]-x)<width/2+.02 && Math.abs(model[i+2]-z)<depth/2+.02);
      if(Math.abs(model[i+1]-(y-eye))<.001 && model[i+4]>.95) support++;
    }
    assert.ok(support>100,'walking boards must meet '+key);
  }
  const player={position:[0,86,56],yaw:0,speed:0,stridePhase:1.2};
  const a=storyPilot(player),b=storyPilot({...player,speed:3});
  finite(a);finite(b);
  assert.ok(a.some((x,i)=>x!==b[i]));
  const low=mesh=>mesh.reduce((l,v,i)=>i%10===1?Math.min(l,v):l,Infinity);
  assert.ok(Math.abs(low(a)-(86-eye))<.02);
  const citizen=storyActor({transform:{position:[-4,85,45]}});
  finite(citizen);
  assert.ok(Math.abs(low(citizen)-(86-eye))<.1);
});

test('stone and rope reach the surface branch, only lanterns are emissive',()=>{
  assert.ok(fragment.includes('if(id==11.)'));
  assert.ok(fragment.includes('if(id==10.)'));
  assert.ok(!fragment.includes('if(id>10.5)'));
  assert.match(fragment,/if\(id==16\.\)\s*\{/);
  assert.match(fragment,/if\(id==17\.\)\s*\{/);
});
