// Keep a single draw per visible static mesh. Conservative boxes enclose
// contiguous groups of triangles plus the vertex shader's movement envelope.
export function clusterMesh(data, step=96) {
  const count=data.length/10, boxes=[];
  for(let start=0;start<count;start+=step){
    const end=Math.min(start+step,count);
    let x=Infinity,y=Infinity,z=Infinity,X=-Infinity,Y=-Infinity,Z=-Infinity;
    for(let v=start*10;v<end*10;v+=10){
      const m=data[v+8];
      // Feather growth, camera-facing leaf cards and wind-blown blades.
      const d=.03+(m===5?Math.abs(data[v+9])*2.6:m>=31&&m<=34 ? 2.2*data[v+7]:m===1 ? .11*data[v+7]**2:0);
      x=Math.min(x,data[v]-d);X=Math.max(X,data[v]+d);
      y=Math.min(y,data[v+1]-d);Y=Math.max(Y,data[v+1]+d);
      z=Math.min(z,data[v+2]-d);Z=Math.max(Z,data[v+2]+d);
    }
    boxes.push({start,end,x,y,z,X,Y,Z,active:false});
  }
  return {boxes,indices:new Uint32Array(count),count:0};
}
// Column-major clip coordinates after converting the depth range for WebGL.
export function visibleBox(box,vp,ox=0,oy=0,oz=0){
  for(let plane=0;plane<6;plane++){
      const sign=plane%2?1:-1,i=plane>>1;
      const a=vp[3]+sign*vp[i],b=vp[7]+sign*vp[4+i],c=vp[11]+sign*vp[8+i];
      const upper=a*(a>0?box.X:box.x)+b*(b>0?box.Y:box.y)+c*(c>0?box.Z:box.z);
      if(upper-a*ox-b*oy-c*oz+vp[15]+sign*vp[12+i]<-.001){return false;}
    }
  return true;
}
export function selectClusters(set,vp) {
  let changed=false;
  for(const box of set.boxes){
    const active=visibleBox(box,vp);
    if(active!==box.active){changed=true;box.active=active;}
  }
  if(changed){
    let at=0;
    for(const {active,start,end} of set.boxes){
      if(active)for(let v=start;v<end;v++)set.indices[at++]=v;
    }
    set.count=at;
  }
  return changed;
}
