import {budget} from '../forest/finishes.js';
import {residencyPlan} from '../forest/residency.js';
import {profile} from '../forest/physical.js';
import {horizon} from '../living/orchard.js';
import {bands} from '../living/rimwatch.js';
import {district} from '../living/metro.js';
import {validate} from '../forest/physical.js';

export function worldHorizon({Skywell:{well},Transit:city},options){
  validate('WorldHorizon',options);
  if(well.seed!==city.seed||well.id!==city.id)throw Error('Horizon world mismatch');
  return {...options,seed:well.seed,well:well.id,layers:city.layers,
    buildings:city.buildings,anchor:[well.x,well.top,well.z],history:city.history};
}

// Proxies are sampled from the very same canopy tips and deck addresses.
// No game objects, collision, navigation, or traversal state in the cube.
export function farInstances(w,city){
  const rows=[];
  function crown({tip:[x,y,z],r,a,overhang=0}){
    rows.push(x,y,z+overhang,r,0,a,0);
  }
  for(const tree of horizon(w))crown(tree);
  for(const tree of bands(w).rows[0].trees)crown(tree);
  for(let j=0;j<city.layers;j++){
    for(const d of district(w,city,j).decks){
      const [x,y,z]=d.at;
      rows.push(x,y+16*d.scale,z,d.width*.56,1,d.variant,d.ignition||0);
      const b=d.pin;
      rows.push(b[0],b[1],b[2],Math.max(d.width*.4,42),2,d.variant,0);
    }
  }
  return new Float32Array(rows);
}

// Six faces, double buffered, four bytes per pixel. Keep uncompressed
// machines within the same residency ceiling as those with BC1 bark.
export function fitHorizon(w,compressed,detail=profile('TextureGeneration')){
  const peak=residencyPlan(compressed).peak+Math.ceil((detail.detailSize**2+detail.coarseSize**2)*8*4/3);
  while(peak+w*w*48>budget.textureBytes&&w>128)w/=2;
  if(peak+w*w*48>budget.textureBytes)throw Error('Horizon exceeds texture budget');
  return w;
}
