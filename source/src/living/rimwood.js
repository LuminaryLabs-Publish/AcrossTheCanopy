import {Joinery,tint} from '../regions/village-mesh.js';
import {canopyRules,tuft,pendant,spray} from '../regions/dense.js';

const {rows,spacing,edge,clearance}=canopyRules.well;
const {sin,cos}=Math;
const bark=tint(0x4a3025,7),silk=tint(0x73513a,7);

// The evacuation corridor stays open. Each rim tree is an unbroken taper,
// with secondary trunks starting at sockets on that tree's load-bearing arms.
// These are scenery, never new save IDs or invisible impact volumes.
export function rimForest(from,origin){
  const m=new Joinery(16384);
  const [X,Y,Z]=from.map((n,i)=>n-origin[i]);
  for(let i=0;i<rows;i++)for(const side of [-1,1]){
    const phase=side*4+i*3.77;
    const x=X+side*(edge+sin(phase)*7),y=Y-i*5.9,z=Z+8-i*spacing+side*3;
    const base=[x+side*11,y-335,z+5],crotch=[x,y-28,z],top=[x+side*6,y+86,z-17];
    m.rod(base,crotch,23,bark,10,12);
    m.rod(crotch,top,12,bark,9,6);
    for(let j=0;j<4;j++){
      const a=phase+j*2.39;
      const shoulder=[x+7*cos(a),y-31,z+7*sin(a)];
      m.rod([base[0]+cos(a)*24,base[1],base[2]+sin(a)*24],shoulder,4.1,silk,5,3);
      m.rod(shoulder,top,3,silk,5,.53);
      const reach=clearance+14+7*cos(a);
      const tip=[X+side*reach,y+33-j*43+18*sin(a),z+14*cos(a)];
      const root=[x,tip[1]-14-8*cos(a),z],fork=[(root[0]+tip[0])*.5,tip[1]-9+4*sin(a),tip[2]+7*sin(a*2)];
      m.rod(root,fork,5.4,bark,5,3.5);
      m.rod(fork,tip,3.6,silk,5,1.32);
      if(i<10){
        tuft(m,[fork[0],fork[1]+2,fork[2]],7.4,a,(i+j)%4,.8,6);
      }
      for(let k=0;k<2;k++){
        const p=k?fork:tip;
        const bud=[p[0]+side*(2+2*cos(a)),p[1]+11+7*sin(a+k),p[2]+8*sin(a)];
        const crook=[p[0]+side*2.6,p[1]+(bud[1]-p[1])*.42,p[2]+2*sin(a)];
        m.rod(p,crook,1.65,bark,4,.95);
        m.rod(crook,bud,1.04,bark,4,.45);
        const r=k?13:Math.min(10,(reach-clearance)*.61);
        for(let n=0;n<(i<9?3:2);n++){
          const phi=a+n*2.1;
          const q=[bud[0]+r*.58*cos(phi),bud[1]+4*sin(phi),bud[2]+r*.66*sin(phi)];
          m.rod(bud,q,.68,silk,4,.13);
          tuft(m,q,r*.8,phi,(i+j+n)%4,.79+.23*sin(phi),i<7?8:3);
        }
        if(i<8)pendant(m,p,a,7+4*cos(a),j%4);
      }
    }
  }
  return m.finish();
}

export function sillGarden(m,x,y,z,side){
  for(let i=0;i<14;i++){
    const a=side*1.47+i*2.39;
    spray(m,[x,y+.02,z+i*.143],a,.74+.3*sin(i),.7+.58*cos(i*4),.93,i%4,.91);
  }
  pendant(m,[x,y+3.25,z],side*1.42,1.04,2);
}
