import {tau,sin,cos} from './village-mesh.js';

// Shared lobe centres at every distance. Only the sampling of the shell
// and the small sprays change. Construct in tangent/radial space so a
// broad crown does not stretch its satellites or the hanging vegetation.
function shell(m,x,y,z,r,h,phase,paint,sides,bands){
  const start=m.used;
  let last;
  for(let j=0;j<=bands;j++){
    const lat=Math.PI*(j/bands-.5), ring=[];
    for(let i=0;i<sides;i++){
      const a=phase+i*tau/sides;
      const l=cos(lat), f=1+.14*sin(3*a+phase+lat)+.09*cos(5*a-lat*2);
      const point=[x+r*l*f*cos(a),y+h*(sin(lat)+l*.19*sin(3*a+phase)),z+r*l*f*sin(a)];
      ring.push(!j||j===bands?[x,y+(j?h:-h),z]:point);
    }
    if(last)for(let i=0;i<sides;i++){
      const k=(i+1)%sides;
      if(j>1)m.tri(last[i],ring[i],last[k],paint);
      if(j<bands)m.tri(last[k],ring[i],ring[k],paint);
    }
    last=ring;
  }
  const a=m.data;
  for(let i=start;i<m.used;i+=10){
    const dx=(a[i]-x)/r,dy=(a[i+1]-y)*r/(h*h),dz=(a[i+2]-z)/r;
    const length=Math.hypot(dx,dy,dz)||1;
    a[i+3]=dx/length;a[i+4]=dy/length;a[i+5]=dz/length;
  }
}

const bark=[.34,.23,25,.14];
const moss=[.19,.32,27,.095];
export function growCrown(m,well,point,e,level,lod){
  const [x,y,z,r,index]=point;
  const d=Math.hypot(x-well.x,z-well.z),nx=(x-well.x)/d,nz=(z-well.z)/d;
  const w=Math.min(r,(d-well.radius-2)*.69);
  if(w<=0)return;
  const phase=2.4*index+level, start=m.used;
  const leaf=g=>[e.color[0]*g*.84,e.color[1]*g,30,e.color[2]*g*.68];
  const detail=level?Math.max(1,lod):lod;
  shell(m,x,y,z,w,w*.82,phase,leaf(.76),[13,9,6][detail],[6,4,3][detail]);
  const span=level?.67:1.25+.5*e.climate[4];
  const count=level?5:8;
  for(let j=0;j<count;j++){
    const a=phase+j*2.39996,t=span*cos(a),b=.74*sin(a)+.28;
    const u=x+w*(nx*b-nz*t),v=z+w*(nz*b+nx*t);
    const h=y+w*(.24+.36*sin(2.7*a)),size=w*(.61+.13*sin(4*a));
    const gain=.94+.17*cos(j*4+index);
    shell(m,u,h,v,size,size*.81,a,leaf(gain),[8,6,5][detail],[4,3,2][detail]);
    if(!level){
      // Tapered forks connect the peripheral foliage to the original leader.
      const elbow=[(x+u)*.5,y-.44*w,(z+v)*.5];
      m.rod([x,y-.72*w,z],elbow,w*.102,bark,lod===2?3:4,w*.067);
      m.rod(elbow,[u,h,v],w*.067,bark,3,w*.023);
    }
    if(!detail){
      for(let k=0;k<3;k++){
        const f=a+k*2.4,px=u+size*.82*cos(f),pz=v+size*.82*sin(f);
        const py=h+size*(.29+.32*sin(f*3));
        shell(m,px,py,pz,size*.39,size*.34,f,leaf(gain+.16),5,2);
        // Folded sprays at the silhouette, in the same draw as the crown.
        const paint=leaf(gain+.24);
        for(let s=0;s<4;s++){
          const angle=f+s*1.7,dx=cos(angle),dz=sin(angle);
          const l=size*(.19+.06*sin(angle*3)),base=[px+size*.26*dx,py+size*.2,pz+size*.26*dz];
          const tip=[base[0]+l*dx,base[1]+l*.45,base[2]+l*dz];
          for(const sign of [-1,1])m.tri(base,[base[0]+l*(.52*dx-sign*.26*dz),base[1]+l*.42,base[2]+l*(.52*dz+sign*.26*dx)],tip,paint);
        }
      }
    }
    if(lod<2&&j%2===0){
      let prev=[u,h,v];
      const len=w*(1.18+.47*sin(a)+.84*e.climate[1]);
      for(let k=1;k<=4;k++){
        const next=[u+w*.1*sin(k+a),h-len*k/4,v+w*.085*cos(k+a)];
        m.rod(prev,next,w*.008*(5-k),moss,3,w*.008*(4.1-k));
        if(!lod&&k>1)shell(m,...next,w*.074,w*.16,k+a,leaf(.93),5,2);
        prev=next;
      }
    }
  }
  // All vertices of every face are outside the same tangent plane.
  const a=m.data;
  for(let i=start;i<m.used;i+=10){
    const gap=(a[i]-well.x)*nx+(a[i+2]-well.z)*nz-well.radius;
    if(gap<2){a[i]+=(2-gap)*nx;a[i+2]+=(2-gap)*nz;}
  }
}
