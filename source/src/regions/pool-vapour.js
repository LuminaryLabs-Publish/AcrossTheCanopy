import {sea} from '../living/ocean-floor.js';
import {hydrology,inspectOcean} from '../living/fungal-ocean.js';

// Sample the real pool at the source, then integrate upwards on the GPU.
// Absolute lattice keys keep adjacent caches and camera rebases continuous.
export function poolVapour(seed){
  const ocean=sea(seed),spacing=32,width=8;
  let field;
  return (p,origin)=>{
    const y=p.y-ocean.datum;
    if(y>105||y< -ocean.network.tier*ocean.network.levels-42)return null;
    const {layer,h}=hydrology(ocean,y);
    if(h>105||h< -42)return null;
    const plane=ocean.datum-layer*ocean.network.tier;
    const x=(Math.floor(p.x/spacing)-3)*spacing;
    const z=(Math.floor(p.z/spacing)-3)*spacing;
    if(!field||field.plane!==plane||field.x!==x||field.z!==z){
      const heat=new Float32Array(width*width);
      for(let j=0;j<width;j++)for(let i=0;i<width;i++){
        const px=x+i*spacing,pz=z+j*spacing;
        const wet=inspectOcean(ocean,px,plane-.2,pz);
        if(wet.material==='water'){
          heat[j*width+i]=inspectOcean(ocean,px,plane+.2,pz).steam;
        }
      }
      field={plane,x,z,heat};
    }
    const fade=Math.min(1,(105-h)/32,(42+h)/32);
    return {tile:[x-origin[0],plane-origin[1],z-origin[2],spacing],
      density:fade*ocean.style.fogDensity,heat:field.heat};
  };
}
