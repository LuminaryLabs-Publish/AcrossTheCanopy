// Vertical occupancy from the actual distant crown triangles. No stems,
// shafts or near-field stands are included in this horizon-only sample.
import {skylinePatch} from '../source/src/regions/long-view.js';
const seed=41731, pitch=240, step=8, side=480;
const pixels=new Uint8Array(side*side);
for(let i=-3;i<3;i++)for(let k=-3;k<3;k++){
  const a=skylinePatch(seed,pitch,i,k,[0,0,0]);
  for(let n=0;n<a.length;n+=30){
    if(Math.abs(a[n+7]-.152)<.000001)continue;
    const x=a[n]/step+side/2,z=a[n+2]/step+side/2;
    const u=a[n+10]/step+side/2-x,v=a[n+12]/step+side/2-z;
    const w=a[n+20]/step+side/2-x,t=a[n+22]/step+side/2-z;
    const det=u*t-v*w;
    if(!det)continue;
    for(let p=Math.max(0,Math.ceil(x+Math.min(0,u,w)));p<side&&p<=x+Math.max(0,u,w);p++)
      for(let q=Math.max(0,Math.ceil(z+Math.min(0,v,t)));q<side&&q<=z+Math.max(0,v,t);q++){
        const b=((p-x)*t-(q-z)*w)/det,c=(u*(q-z)-v*(p-x))/det;
        if(b>=0&&c>=0&&b+c<=1)pixels[q*side+p]=1;
      }
  }
}
console.log({seed,pitch,step,side,covered:pixels.reduce((x,y)=>x+y,0)/pixels.length});
