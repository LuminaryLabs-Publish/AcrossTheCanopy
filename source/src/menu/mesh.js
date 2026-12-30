// The painter works in horizontal, up, depth coordinates. Village floor
// plans turn through the camera azimuth. The GPU depth-tests real surfaces.
export const {sin,cos,sqrt,PI}=Math, turn=2*PI;
export const offset=([x,y,z],a=0,b=0,c=0)=>[x+a,y+b,z+c];
export const lerp=(a,b,t)=>a.map((n,i)=>n+t*(b[i]-n));
export const color=n=>typeof n==='string'?color(parseInt(n.slice(1),16)):
  typeof n==='number'?[(n>>16)/255,((n>>8)&255)/255,(n&255)/255]:n;
export const mix=(a,b,t)=>lerp(color(a),color(b),t);
export const shade=(a,t)=>color(a).map(x=>x*t);
export function dice(seed){
  let state=seed>>>0;
  return ()=>((state=(Math.imul(state,1664525)+1013904223)>>>0)/4294967296);
}
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const unit=p=>{const n=Math.hypot(...p)||1;return p.map(x=>x/n)};
export function mesh(size=16384){
  let data=new Float32Array(size*7),cursor=0;
  function vertex(p,c,e){
    data[cursor++]=p[0];data[cursor++]=p[1];data[cursor++]=p[2];
    data[cursor++]=c[0];data[cursor++]=c[1];data[cursor++]=c[2];data[cursor++]=e;
  }
  function tri(a,b,c,paint,e=0){
    if(cursor+21>data.length){
      const next=new Float32Array(data.length*2);
      next.set(data);data=next;
    }
    const ink=color(paint);
    vertex(a,ink,e);vertex(b,ink,e);vertex(c,ink,e);
  }
  function quad(a,b,c,d,paint,e=0){
    tri(a,b,c,paint,e);tri(a,c,d,paint,e);
  }
  function taper(a,b,r,s,paint,n=6,e=0){
    const axis=b.map((x,i)=>x-a[i]);
    if(Math.hypot(...axis)<.00001)return;
    const u=unit(cross(axis,Math.abs(axis[1])>Math.abs(axis[2])?[0,0,1]:[0,1,0]));
    const v=unit(cross(u,axis));
    let p,q;
    for(let j=0;j<=n;j++){
      const t=turn*j/n,co=cos(t),si=sin(t);
      const x=u[0]*co+v[0]*si,y=u[1]*co+v[1]*si,z=u[2]*co+v[2]*si;
      const l=offset(a,x*r,y*r,z*r),h=offset(b,x*s,y*s,z*s);
      if(j){
        const ink=shade(paint,.88-.16*x+.065*y+.02*z);
        if(s)quad(p,l,h,q,ink,e);else tri(p,l,b,ink,e);
      }
      p=l;q=h;
    }
  }
  function rod(a,b,r,paint,n=4,e=0){taper(a,b,r,r,paint,n,e)}
  function disc(p,r,paint,n=18){
    for(let i=0;i<n;i++){
      const a=i*turn/n,b=(i+1)*turn/n;
      tri(p,offset(p,r*cos(a),0,r*sin(a)),offset(p,r*cos(b),0,r*sin(b)),paint);
    }
  }
  function drum(p,r,h,ink,n=18){
    taper(offset(p,0,-h),p,r,r,ink,n);disc(p,r,ink,n);
  }
  // Low-poly lobes carry two flat stencil tones and hand-cut irregular edges.
  function lobe(p,w,h,d,paint,seed,n=7,e=1){
    const crown=offset(p,-.17*w,.86*h,0),under=offset(p,.08*w,-h*.74,0);
    const light=shade(paint,1.09),mid=shade(paint,.94),dark=shade(paint,.69);
    let prev;
    for(let i=0;i<=n;i++){
      const j=i%n,t=turn*j/n+seed,k=1+.15*sin(45*j+seed);
      const pt=offset(p,cos(t)*k*w,.15*sin(17*j+seed)*h,sin(t)*k*d);
      if(prev){
        tri(prev,pt,crown,cos(t-turn/(2*n))<-.14?light:mid,e);
        tri(prev,under,pt,dark,e);
      }
      prev=pt;
    }
  }
  return {tri,quad,taper,rod,disc,drum,lobe,reset(){cursor=0},vertices:()=>data.subarray(0,cursor)};
}
export function layout(camera){
  const {pitch}=camera,cp=cos(pitch),sp=sin(pitch);
  return (x,v,z)=>[x,(v+sp*z)/cp,z];
}
