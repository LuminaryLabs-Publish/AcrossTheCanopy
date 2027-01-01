// Periodic material detail in metres. A common grain combines with linear
// palette colours and measured finish constants, including aged steel.
export function finishMaps(size){
  if(!Number.isInteger(size)||size<32||size>1024||(size&(size-1)))throw RangeError('finish tile');
  const n=size*size,height=new Float32Array(n);
  for(let p=4;p<=size;p*=2){
    const grid=new Float32Array(p*p);
    let seed=(0x4521^p)>>>0;
    for(let i=0;i<grid.length;i++){
      seed=(Math.imul(seed,1664525)+1013904223)>>>0;
      grid[i]=seed/4294967296-.5;
    }
    const f=p/size,a=.24*(4/p)**.17;
    for(let y=0,i=0;y<size;y++){
      const r=y*f|0,t=r*p,b=((r+1)%p)*p;
      let v=y*f-r; v=v*v*(3-2*v);
      for(let x=0;x<size;x++,i++){
        const l=x*f|0,h=(l+1)%p;
        let u=x*f-l;u=u*u*(3-2*u);
        height[i]+=a*((1-v)*((1-u)*grid[t+l]+u*grid[t+h])+v*((1-u)*grid[b+l]+u*grid[b+h]));
      }
    }
  }
  const normalAO=new Uint8Array(n*4),albedo=new Uint8Array(n*4);
  const byte=v=>Math.max(0,Math.min(255,Math.round(255*v)));
  for(let y=0,i=0;y<size;y++)for(let x=0;x<size;x++,i++){
    const h=height[i],k=i*4;
    const l=height[x?i-1:i+size-1],r=height[x===size-1?i-size+1:i+1];
    const u=height[(i+n-size)%n],d=height[(i+size)%n];
    const dx=5*(l-r),dy=5*(u-d),inv=.5/Math.sqrt(1+dx*dx+dy*dy);
    const pit=Math.max(0,(l+r+u+d)*.25-h);
    normalAO[k]=byte(.5+dx*inv);normalAO[k+1]=byte(.5+dy*inv);
    normalAO[k+2]=byte(.5+inv);normalAO[k+3]=byte(1-4*pit);
    albedo[k]=byte(.81+.78*h);albedo[k+1]=byte(.8+.76*h);
    albedo[k+2]=byte(.79+.63*h);albedo[k+3]=byte(.5-.84*h+pit);
  }
  return {albedo,normalAO};
}
