import {pendant,spray} from '../regions/dense.js';

const {sin,cos}=Math;
export function sillGarden(m,x,y,z,side){
  for(let i=0;i<14;i++){
    const a=side*1.47+i*2.39;
    spray(m,[x,y+.02,z+i*.143],a,.74+.3*sin(i),.7+.58*cos(i*4),.93,i%4,.91);
  }
  pendant(m,[x,y+3.25,z],side*1.42,1.04,2);
}
