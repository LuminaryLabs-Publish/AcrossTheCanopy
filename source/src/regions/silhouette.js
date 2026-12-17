// Split the largest projected chord error first. Never remove endpoints.
// Radius participates so a thick collar survives even on a straight axis.
export function simplify(path,limit){
  if(path.length<=limit)return path;
  const keys=[0,path.length-1];
  while(keys.length<limit){
    let at,index,best=-1;
    for(let k=1;k<keys.length;k++){
      const i=keys[k-1],j=keys[k],a=path[i],b=path[j];
      for(let n=i+1;n<j;n++){
        const t=(n-i)/(j-i);
        let error=0;
        for(let q=0;q<4;q++)error+=((path[n][q]??0)-((a[q]??0)*(1-t)+(b[q]??0)*t))**2;
        if(error>best){best=error;at=k;index=n;}
      }
    }
    keys.splice(at,0,index);
  }
  return keys.map(i=>path[i]);
}

// Split available space proportionally between neighboring crown buds.
export function crownLimits(trees){
  const buds=trees.filter(t=>t.role==='ancient').map(t=>t.path.at(-1));
  const limits=new Map();
  for(const a of buds){
    let limit=Infinity;
    for(const b of buds){
      if(a===b||Math.abs(a[1]-b[1])>18)continue;
      const ratio=(a[3]+1)/(a[3]+b[3]+2);
      limit=Math.min(limit,Math.max(5,(Math.hypot(a[0]-b[0],a[2]-b[2])-.8)*ratio));
    }
    limits.set(a,limit);
  }
  return limits;
}
