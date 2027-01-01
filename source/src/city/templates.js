// Unit meshes, shared across sections and seeds. Per vertex position,
// outward normal and face coordinates. No world-space vertex copies.
export function template(name){
  const out=[];
  const vertex=(p,n,u,v)=>out.push(...p,...n,u,v);
  function quad(a,b,c,d,n){
    vertex(a,n,0,0);vertex(b,n,1,0);vertex(c,n,1,1);
    vertex(c,n,1,1);vertex(d,n,0,1);vertex(a,n,0,0);
  }
  if(name==='block'||name==='girder'){
    const r=name==='block'?.5:1;
    for(const s of [-1,1]){
      const z=s*r,y=.5*s;
      quad([-r,-.5,z],[r,-.5,z],[r,.5,z],[-r,.5,z],[0,0,s]);
      quad([z,-.5,r],[z,-.5,-r],[z,.5,-r],[z,.5,r],[s,0,0]);
      quad([-r,y,r],[r,y,r],[r,y,-r],[-r,y,-r],[0,s,0]);
    }
  }else if(name==='roof'||name==='vault'){
    const steps=name==='roof'?2:10;
    const arc=i=>[.5*Math.cos(i*Math.PI/steps),Math.sin(i*Math.PI/steps)];
    for(let i=0;i<steps;i++){
      const [x,y]=arc(i),[a,b]=arc(i+1);
      quad([x,y,-.5],[x,y,.5],[a,b,.5],[a,b,-.5],[b-y,x-a,0]);
      for(const z of [-.5,.5]){
        const n=[0,0,2*z];
        vertex([x,y,z],n,x+.5,y);vertex([a,b,z],n,a+.5,b);vertex([0,0,z],n,.5,0);
      }
    }
  }else if(name==='vapor'){
    quad([-.5,0,0],[.5,0,0],[.5,1,0],[-.5,1,0],[0,0,1]);
  }else if(name==='crown'||name==='bud'){
    const steps=name==='crown'?10:6,rings=steps/2;
    const point=(i,j)=>{
      const t=j*Math.PI/rings,p=(i%steps+.37*j)*2*Math.PI/steps;
      const n=[Math.sin(t)*Math.cos(p),Math.cos(t),Math.sin(t)*Math.sin(p)];
      const r=.49+.054*Math.sin(17*(i%steps)+16*j)*Math.sin(t);
      return [n.map(x=>x*r),n,i/steps,j/rings];
    };
    for(let j=0;j<rings;j++)for(let i=0;i<steps;i++){
      const a=point(i,j),b=point(i+1,j),c=point(i+1,j+1),d=point(i,j+1);
      if(j){vertex(...a);vertex(...b);vertex(...c)}
      if(j<rings-1){vertex(...a);vertex(...c);vertex(...d)}
    }
  }else if(name==='stem'||name==='twig'){
    const m=name==='stem'?9:4;
    for(let i=0;i<m;i++){
      const point=(j,h)=>{
        const a=j*Math.PI*2/m,x=Math.cos(a),z=Math.sin(a);
        return [[x,h-.5,z],[x,0,z],j/m,h];
      };
      const a=point(i,0),b=point(i+1,0),c=point(i+1,1),d=point(i,1);
      vertex(...a);vertex(...b);vertex(...c);vertex(...c);vertex(...d);vertex(...a);
      for(const h of [0,1]){
        const n=[0,h*2-1,0];
        vertex(point(i,h)[0],n,0,0);vertex(point(i+1,h)[0],n,1,0);vertex([0,h-.5,0],n,.5,.5);
      }
    }
  }else throw Error('Unknown city template '+name);
  return new Float32Array(out);
}
