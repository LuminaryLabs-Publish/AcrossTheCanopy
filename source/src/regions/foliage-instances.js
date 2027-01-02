// Nine immutable GPU meshes. Instance packets are shared by the specimen
// camera and regional renderer. No private generation or camera-specific seeds.
import {Joinery} from './village-mesh.js';
import {spray,canopyRules} from './dense.js';

const {distances,maxInstances}=canopyRules.weave;
const {cos,sin}=Math;
export function foliageTemplate(type,level){
  const out=new Joinery(128);
  const trail=type===1;
  const count=(trail?[23,12,5]:[34,18,7])[level];
  for(let i=0;i<count;i++){
    // Stagger the lateral leaflets instead of forming identical spoke outlines.
    const phase=i*2.39996323+type*1.61+.21*sin(i*4.71+type);
    const u=.5+.5*sin(phase*1.342+3);
    const r=.53+.44*u;
    const tilt=type===2?-.24:.04;
    const reach=trail?.19+.29*u:r;
    const rise=trail?-.50-.62*(.5+.5*cos(phase*1.82)):
      tilt+.61*sin(phase*2.32)+(i%4===0?.29:0);
    const roll=1.29*sin(phase*.78+.41);
    // The finest blades are at most 1.56 m even on the widest 4.2 m host.
    const width=(level===2?.63:level===1?.46:.37)*(.8+.2*cos(phase)**2);
    spray(out,[0,0,0],phase,reach,rise,width,(type+3*i)%4,
      .94+rise*.17+.13*u,roll);
  }
  return out.finish();
}

export function createFoliageBatches(){
  const groups=Array.from({length:9},(_,index)=>({
    key:'woven-growth/'+index,type:index%3,level:Math.floor(index/3),
    data:new Float32Array(6*maxInstances),used:0
  }));
  const counts=new Uint16Array(3);
  const limits=[Math.floor(.16*maxInstances),Math.floor(.50*maxInstances),Math.floor(.34*maxInstances)];
  // Retain priority for near foliage even if background cells arrive first.
  return function collect(packet,forward){
    counts.fill(0);
    for(const g of groups)g.used=0;
    const eye=packet.camera.position, origin=packet.sunlight.origin;
    const [fX,fY,fZ]=forward;
    const field=Math.tan(packet.camera.fov*Math.PI/360);
    const bound=1+field*field*(1+(packet.camera.aspect||16/9)**2);
    for(const id of packet.visible){
      const entry=packet.regions.get(id);
      const slots=entry?.growth;
      if(!slots?.length)continue;
      const site=entry.growthBase;
      const x=site[0]-origin[0],y=site[1]-origin[1],z=site[2]-origin[2];
      for(let i=0;i<slots.length;i+=7){
        const X=x+slots[i],Y=y+slots[i+1],Z=z+slots[i+2],size=slots[i+3];
        const dx=X-eye[0],dy=Y-eye[1],dz=Z-eye[2],sq=dx*dx+dy*dy+dz*dz;
        const depth=dx*fX+dy*fY+dz*fZ+size*2.3;
        if(sq>distances[2]**2||depth<0||sq>depth*depth*bound)continue;
        const level=sq<distances[0]**2?0:sq<distances[1]**2?1:2;
        if(counts[level]>=limits[level])continue;
        const fade=Math.min(1,(distances[2]-Math.sqrt(sq))/18);
        if(size*fade<.08)continue;
        const g=groups[level*3+slots[i+6]],buf=g.data,j=g.used;
        buf[j]=X;buf[j+1]=Y;buf[j+2]=Z;buf[j+3]=-size*fade;
        buf[j+4]=slots[i+4];buf[j+5]=slots[i+5];
        g.used+=6;counts[level]++;
      }
    }
    return groups;
  };
}
