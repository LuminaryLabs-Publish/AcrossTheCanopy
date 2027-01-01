import {bands} from '../living/rimwatch.js';
import {horizon} from '../living/orchard.js';
import {hash} from '../regions/spatial-noise.js';

const {sin,cos,abs,hypot}=Math;
const palette=[0x69752a,0x5a7028,0x7b882b,0x4f6c28,0x425b2a,0x799038,0x366038,0x818732,0x538440,0x87862c,0xada334,0xc27821,0x88742e,0x3c662c,0x4d7731,0x628138];

export function grove(g,w,j,menu,lod){
  const row=bands(w).rows[j],{box,rod}=g;
  const trunk=(path,bark=0x674729,scale=1,shape='stem')=>{
    for(let i=1;i<path.length;i++){
      const a=path[i-1],b=path[i];
      rod(a,b,a[3]*scale,bark,1,b[3]*scale,shape);
    }
  };
  function crown([x,y,z],r,a,count){
    const seed=Math.floor(x*3+y+z*2);
    const v=hash(w.seed,seed,5,16);
    const color=palette[Math.floor(v*palette.length)];
    const cluster=(x,y,z,r,shape,color)=>box([x,y,z],r*1.95,r*1.38,r*1.89,a,color,2,shape);
    cluster(x,y,z,r,count>3?'crown':'bud',color);
    for(let k=0;k<count;k++){
      const b=a+k*2.4,h=hash(w.seed,seed,k,33);
      const d=(.46+.44*h)*r;
      const X=x+d*cos(b),Z=z+d*sin(b),Y=y+(.17+.31*cos(4*b))*r;
      const size=r*(.4+.23*h);
      cluster(X,Y,Z,size,'bud',color);
      // Silhouette shoots attach to the outer crown, never to the camera.
      // Reuse a single cutout template for the whole canopy.
      if(!j&&count>=4&&r>15&&(!lod||menu)&&abs(X-w.x)<890&&Z>w.z-320){
        for(let f=0;f<5;f++){
          const phi=b+f*2.4,dy=.42+.24*cos(f);
          const width=size*(.65+.26*h);
          const p=[X+cos(phi)*size*.75,Y+dy*size*.72,Z+sin(phi)*size*.75];
          box(p,width,width*.86,width,phi,color,13,'vapor',phi);
        }
      }
      if(count>=8)for(let u=0;u<4;u++){
        const m=u*2.5+k;
        cluster(X+cos(m)*size*.79,Y+sin(m+k)*size*.47,Z+sin(m)*size*.79,size*.53,'bud',
          u===3?palette[(Math.floor(v*16)+k+1)%16]:color);
      }
    }
  }
  const {logs,trees,elders}=row.nursery;
  // A deep setback of secondary growth replaces exposed sky between
  // terraces. The same open crosswind channels remain clear of timber.
  if(menu||lod===0)for(let n=0;n<w.stems;n++){
    const path=row.paths[n*3];
    for(let h=0;h<3;h++){
      const a=n*Math.PI/12,b=path[2+h*(j?5:3)],r=60+hash(w.seed,n,j,h)*51;
      const x=b[0]+sin(a)*r*.79,z=b[2]+cos(a)*r*.79;
      crown([x,b[1],z],r,a+h,lod?1:4);
      if(menu)crown([x+sin(a)*150,b[1]+21,z+cos(a)*150],r*1.66,a,2);
    }
  }
  if(menu){
    // Use the same band paths, host order, child trees and fall sockets
    // as the long-view provider. Gameplay already renders this solid wood.
    for(let n=0;n<w.stems;n++){
      trunk(row.paths[3*n]);trunk(row.paths[3*n+1]);
    }

    if(!j)for(const {parent,tip} of row.trees)rod(parent,tip,parent[3],0x654326,1,tip[3],'twig');
    for(const [x,y,z,r,a] of [...row.sprigs,...row.foliage])crown([x,y,z],r,a,lod?1:4);
  }
  for(const d of logs)trunk(d.spine,0x694524);
  for(const {path} of elders)trunk(path);
  for(const {stem} of trees)trunk(stem,0x5f4427,1,'twig');
  if(!j){
    // Fractured bark flutes, moss and long hanging epiphytes break up
    // the silhouette of the oldest boles. Shared across menu and play.
    for(const {path,top} of elders){
      const length=top?14:5;
      for(let n=0;n<length;n++){
        const angle=n*6.283/length;
        const detail=path.map(([x,y,z,r],k)=>{
          const t=angle+k*.13+sin(k*2.4+n)*.08;
          return [x+r*.97*cos(t),y,z+r*.97*sin(t),r*(.13+.09*cos(k*.69+n))];
        });
        trunk(detail,n%4?0x604129:0x7c7131,1,'twig');
      }
      if(!top)for(let i=2;i<path.length;i++){
        const [x,y,z,r]=path[i],len=29+30*(1+sin(x+z));
        rod([x,y,z],[x+7,y-len,z-4],1.8,0x525c22,1,.18,'twig');
        crown([x,y+r,z],r*1.43,z,2);
      }
    }
    for(const {tip,r,a,overhang} of row.trees){
      const distance=hypot(tip[0]-w.x,tip[2]-w.z);
      if(!menu&&distance>1080)continue;
      crown([tip[0],tip[1],tip[2]+(overhang??0)],r*(menu?1:.8),a,distance<975&&menu&&tip[2]>w.z+310?8:distance<970?5:2);
    }
    if(menu)for(const {tip,r,a} of horizon(w)){
      if(abs(tip[0]-w.x)<2700&&tip[2]<w.z+1700&&tip[2]>w.z-2850)crown(tip,r*1.25,a,1);
    }
  }
  for(const {stem,radius} of trees){
    const tip=stem.at(-1);
    crown(tip,radius,tip[0],j?2:menu&&tip[1]>510?9:4);
  }
  for(const {spine,decay} of logs)for(let k=1;k<8;k+=2){
    const [x,y,z,r]=spine[k];
    crown([x,y+r,z],r*(.56+decay),x,1);
  }
}
