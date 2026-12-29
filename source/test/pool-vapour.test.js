import test from 'node:test';
import assert from 'node:assert/strict';
import {poolVapour} from '../src/regions/pool-vapour.js';
import {sea} from '../src/living/ocean-floor.js';
import {inspectOcean} from '../src/living/fungal-ocean.js';

test('steam comes from hot water, follows absolute coordinates and fades above pools',()=>{
  const o=sea(41731),field=poolVapour(41731),zero=[0,0,0];
  const p={x:-50,y:-22725,z:-2057},a=field(p,zero);
  const [x,y,z,w]=a.tile;
  assert.equal(y,o.datum-8*o.network.tier);
  assert.ok(a.heat.some(h=>h>.1));
  assert.ok(a.heat.some(h=>h===0));
  for(const [i,k] of a.heat.entries()){
    const X=x+i%8*w,Z=z+Math.floor(i/8)*w;
    if(k)assert.equal(inspectOcean(o,X,y-.2,Z).material,'water');
  }
  const shifted=field(p,[1024,-22528,-2048]);
  assert.equal(a.heat,shifted.heat);
  assert.deepEqual(shifted.tile,[x-1024,y+22528,z+2048,w]);
  const next=field({...p,x:p.x+w},zero);
  for(let i=0;i<8;i++)assert.deepEqual(a.heat.slice(8*i+1,8*i+8),next.heat.slice(i*8,i*8+7));
  assert.equal(field({...p,y:100},zero),null);
  assert.equal(field({...p,y:y+111},zero),null);
});
