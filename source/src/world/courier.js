// Local-space Blender bind mesh. The game owns the gait phase, facing, gliding
// flag and equipped gear. The mesh has no second clock or gameplay state.
import bind from './courier.json' with {type:'json'};

const parts=Object.entries(bind.parts).map(([name,[points,indices]])=>{
  const data=new Float32Array(indices.length*10);
  for(let i=0;i<indices.length;i++){
    const a=indices[i]*7,b=i*10;
    for(let k=0;k<6;k++) data[b+k]=points[a+k]/1000;
    const [r,g,m,blue]=bind.palette[points[a+6]];
    data[b+6]=r/255;data[b+7]=g/255;data[b+8]=m;data[b+9]=blue/255;
  }
  return {data,name,side:name.endsWith('L')?-1:1};
});
const {sin,cos}=Math;
function build(phase,fly,boots,charm){
  // The hinge for each shin follows the transformed knee of its thigh.
  const step=fly?0:sin(phase),swing=fly?0:cos(phase);
  const bob=fly?-.02:(1-cos(2*phase))*.018,tip=fly?-.31:-.045*step**2;
  const enabled=parts.filter(({name:n})=>n==='wings'?fly:n.startsWith('boots')?boots:n==='charm'?charm:true);
  const out=new Float32Array(enabled.reduce((a,b)=>a+b.data.length,0));
  let cursor=0,sole=Infinity;
  for(const {name:n,data:d,side} of enabled){
    let angle=tip,roll=0,dy=bob,dz=0,cy=.97,cx=0;
    if(n==='head'){angle=tip*.36;dz=tip*.31;roll=-.04*step;}
    if(n==='scarf'){angle=fly?-.94:-.18*step**2;cy=1.44;roll=.16*step;}
    if(n.startsWith('arm')){
      cy=1.34;cx=side*.243;angle=fly?.36:-side*step*.53;roll=side*(fly?1.11:.012);dz=tip*.39;
    }
    if(/^(thigh|leg|boots)/.test(n)){
      cy=.88;
      angle=fly?-.43+side*.09:side*step*.52;
      if(!n.startsWith('thigh')){
        cy=.47;
        dy+=.41*(1-cos(angle));dz=-.41*sin(angle);
        angle-=fly?.44:Math.max(0,side*swing)*Math.abs(step)*.65;
      }
    }
    const c=cos(angle),s=sin(angle),cr=cos(roll),sr=sin(roll);
    const foot=n.startsWith("leg");
    for(let i=0;i<d.length;i+=10){
      const x=d[i]-cx,y=d[i+1]-cy,z=d[i+2];
      const fy=c*y-s*z;
      out[cursor]=cx+cr*x-sr*fy;
      out[cursor+1]=cy+dy+sr*x+cr*fy;
      if(foot)sole=Math.min(sole,out[cursor+1]);
      out[cursor+2]=dz+s*y+c*z;
      const ny=c*d[i+4]-s*d[i+5];
      out[cursor+3]=cr*d[i+3]-sr*ny;
      out[cursor+4]=sr*d[i+3]+cr*ny;
      out[cursor+5]=s*d[i+4]+c*d[i+5];
      out[cursor+6]=d[i+6];out[cursor+7]=d[i+7];out[cursor+8]=d[i+8];out[cursor+9]=d[i+9];
      cursor+=10;
    }
  }
  // Place the supporting boot on the deck without moving the physics capsule.
  if(!fly && Number.isFinite(sole)){
    for(let k=1;k<out.length;k+=10)out[k]+=.006-sole;
  }
  return out;
}
let last=null;
export function courier(phase,fly,equipment){
  const boots=!!equipment?.boots,charm=!!equipment?.charm;
  const tick=fly||!Number.isFinite(phase)?0:phase;
  if(!last||last.tick!==tick||last.fly!==fly||last.boots!==boots||last.charm!==charm){
    last={tick,fly,boots,charm,data:build(tick,fly,boots,charm)};
  }
  return last.data;
}
