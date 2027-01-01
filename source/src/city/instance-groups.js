import {profile} from '../forest/physical.js';
const grouping=profile('Optimization');
// One immutable template per shape. Split large batches into cells only
// where off-camera geometry would dominate the instance buffer.
export function instancedGroups(shape,data,settings=grouping){
  const count=data.length/20;
  if(!Number.isInteger(count))throw Error('Bad instance stride');
  if(!count)return [];
  const groups=new Map(),size=settings.clusterMetres;
  const split=count>=settings.minInstances*16;
  for(let i=0;i<data.length;i+=20){
    const x=data[i],y=data[i+1],z=data[i+2],kind=data[i+3];
    const key=split?Math.floor(x/size)+','+Math.floor(z/size):'all';
    let g=groups.get(key);
    if(!g){
      g={rows:[],x:Infinity,y:Infinity,z:Infinity,X:-Infinity,Y:-Infinity,Z:-Infinity};
      groups.set(key,g);
    }
    g.rows.push(i);
    const travel=kind===9||kind===10||kind===12;
    const arcs=data[i+16]>0;
    // Enclose oriented extents, tapered logs, billboards, wind, cable
    // travel and the complete nine seconds of a falling section.
    const tip=kind<9?Math.max(1,data[i+17]):1;
    const pad=kind===11?28:1;
    const sizeOf=k=>Math.hypot(data[i+k],data[i+k+1],data[i+k+2]);
    const r=pad+tip*(sizeOf(4)+sizeOf(12))+sizeOf(8);
    const end=k=>travel?data[i+17+k]:0;
    g.x=Math.min(g.x,x-r+Math.min(0,end(0)));g.X=Math.max(g.X,x+r+Math.max(0,end(0))+(arcs?27:0));
    g.y=Math.min(g.y,y-r+Math.min(0,end(1))-(arcs?398:0));g.Y=Math.max(g.Y,y+r+Math.max(0,end(1)));
    g.z=Math.min(g.z,z-r+Math.min(0,end(2)));g.Z=Math.max(g.Z,z+r+Math.max(0,end(2)));
  }
  // Coalesce adjacent sparse cells and cap draw fragmentation.
  const target=Math.max(settings.minInstances,Math.ceil(count/40)),out=[];
  let rows=[],bounds;
  function flush(){
    if(!rows.length)return;
    const arr=new Float32Array(rows.length*20);
    for(let i=0;i<rows.length;i++)for(let k=0;k<20;k++)arr[i*20+k]=data[rows[i]+k];
    out.push([shape,arr,bounds]);rows=[];bounds=null;
  }
  for(const {rows:list,...box} of [...groups.values()].sort((a,b)=>a.x-b.x||a.z-b.z)){
    if(!bounds)bounds=box;
    else for(const k of ['x','y','z']){
      const K=k.toUpperCase();
      bounds[k]=Math.min(bounds[k],box[k]);bounds[K]=Math.max(bounds[K],box[K]);
    }
    for(const i of list)rows.push(i);
    if(rows.length>=target)flush();
  }
  flush();return out;
}
