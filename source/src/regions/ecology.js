import {erosion} from '../living/faults.js';
import {rimwatch,bands,localProfile} from '../living/rimwatch.js';
import {planet} from '../living/planet.js';
import newHabitats from '../../data/habitats.json' with {type:'json'};
import {environmentAt,habitats} from './environment.js';
// The ecological palette is separate from the 16 serialized ancestry weights.
// A descendant inherits a growth habit and its six editable depth bands.
import { noise3, hash32 as hash } from './spatial-noise.js';
import { ramp } from './depth.js';

// name, ancestry, wind, moisture, light, age, density, gap, leaf pigment
export {newHabitats};
const pigments=[0x8dbc62,0x43833e,0x659642,0x347861,0x488ca6,0x759637,0x599d52,0xaabf6b,
  0x62a76c,0x539284,0x97c347,0x4a9a76,0x987d4a,0xdba439,0x9cc969,0xc2a15a];
const channels=['wind','moisture','light','age','density','gap'];
const palettes=new WeakMap();
export function palette(profiles){
  if(!palettes.has(profiles))palettes.set(profiles,[
    ...profiles.map(([name,...values],i)=>[name,i+1,...values,pigments[i]]),...newHabitats
  ]);
  return palettes.get(profiles);
}
const top=[0,1,2,7,10,11,12,13,14,15,16,17,18,19,20,21,22,23,24];
const mid=[1,2,3,5,6,7,8,9,10,11,12,13,20,23,24,25,26,27,28,29,30,31];
const deep=[3,4,5,6,8,9,11,26,27,28,29,30,31,32,33,34,35];
// Warp before interpolation. A point on either side of an ownership seam
// samples the same eight ecological sources with continuous derivatives.
export function ecology(seed,x,y,z,profiles,volume=true,living=0){
  const list=palette(profiles);
  const environment=volume?environmentAt(seed,x,y,z,localShaft(seed,x,z,y,living),living):null;
  const weights=volume?habitats(seed,environment,list):Array(list.length).fill(0);
  if(!volume){
  const a=x/680,b=(y-96)/390,c=z/680;
  const warp=(n)=>.54*noise3(seed+n,a*.89,b*.7,c*.89)+.11*noise3(seed+n+57,a*3,b*2,c*3);
  const X=a+warp(1),Y=b+warp(2),Z=c+warp(3);
  const i=Math.floor(X),j=Math.floor(Y),k=Math.floor(Z);
  const u=ramp(0,1,X-i),v=ramp(0,1,Y-j),w=ramp(0,1,Z-k);

  for(let n=0;n<8;n++){
    const layer=j+((n>>1)&1);
    const pool=layer>=0?top:layer>=-2?mid:deep;
    const t=hash(seed,i+(n&1),layer,k+(n>>2));
    weights[pool[t%pool.length]]+=(n&1?u:1-u)*(n&2?v:1-v)*(n&4?w:1-w);
  }
  }
  const winner=weights.indexOf(Math.max(...weights));
  const climate=Array(6).fill(0),ancestry=Array(profiles.length).fill(0),color=[0,0,0];
  for(let n=0;n<list.length;n++){
    const q=weights[n]; if(!q)continue;
    const row=list[n];
    ancestry[row[1]-1]+=q;
    for(let s=0;s<6;s++)climate[s]+=q*row[s+2];
    for(let s=0;s<3;s++)color[s]+=q*((row[8]>>(16-s*8))&255)/255;
  }
  if(environment){
    const e=environment;
    const conditions=[e.airflow,e.moisture,e.sunlight,e.age,e.density,ramp(-.42,.19,e.chamber)];
    for(let j=0;j<6;j++)climate[j]=.56*climate[j]+.44*conditions[j];
    color[0]*=.82+.32*e.temperature;
    color[1]*=.76+.42*e.nutrients;
    color[2]*=.85+.36*e.water;
  }
  return {environment,name:list[winner][0],index:winner,weights,climate,ancestry,color};
}

export function blendStand(site,profiles,seed){
  const e=ecology(seed,site.x,site.y,site.z,profiles,!!site.config.volumetric,site.config.living);
  if(e.environment)site.environment=Object.freeze(e.environment);
  const t=.87*ramp(550,1350,Math.hypot(site.x,site.z,site.y-96));
  if(!t)return;
  site.distribution=Object.freeze(site.distribution.map((a,i)=>a+(e.ancestry[i]-a)*t));
  site.profile=site.distribution.indexOf(Math.max(...site.distribution))+1;
  if(t>.43)site.name=site.climate=e.index===0?'Skywell Fringe':e.name;
  for(let n=0;n<6;n++){
    const key=channels[n];site[key]+=t*(e.climate[n]-site[key]);
  }
}

// The three reference shafts use the same rim builder as wilderness wells.
// The measured dimension is the clear flyable diameter, in metres.
export const spacing=planet.skywells.spacing;
const surveyed=new Map();
export function shaft(seed,i,k,living=false){
  if(living&&rimwatch(seed).id===i+','+k)return rimwatch(seed);
  const key=living?seed+'/'+i+'/'+k:null;
  if(key&&surveyed.has(key))return surveyed.get(key);
  const home=planet.skywells.anchors.find(a=>a.i===i&&a.k===k);
  const t=hash(seed,i,921,k);
  const width=home?home.diameter:50+Math.round(950*((t%65536)/65535)**2);
  const x=i*spacing+(home?0:(t%1201)-600);
  const z=k*spacing+planet.skywells.offset+(home?0:((t>>>12)%1201)-600);
  const scar=living&&!home?erosion(seed,x,z,width):null;
  const depth=home?home.depth:scar?.depth??(1440+72*(t%17));
  const well={x,z,top:planet.crownMetres,radius:(scar?.width??width)/2,depth,bottom:planet.crownMetres-depth,
    ...(home?{name:home.name}:{}),id:i+','+k,seed:t};
  if(key){
    if(surveyed.size>=64)surveyed.delete(surveyed.keys().next().value);
    surveyed.set(key,Object.freeze(well));
  }
  return well;
}
export function localShaft(seed,x,z,y,living=false){
  if(living&&Number.isFinite(y)){
    const local=localProfile(seed,x,y,z);
    if(local)return local;
  }
  const w=shaft(seed,Math.round(x/spacing),Math.round((z-planet.skywells.offset)/spacing),living);
  if(living&&w.id===rimwatch(seed).id)return null;
  return Math.hypot(x-w.x,z-w.z)<w.radius+360?w:null;
}

// World-space rim skeleton. Width is a minimum clearance, including the
// angular chord between points. The same paths drive contacts and every LOD.
// Row bounds are inexpensive. Visibility can be resolved before allocating
// hundreds of collision paths for a distant, completely hidden Skywell.
const rise=288;
export const rimRowCount=well=>Math.ceil(well.depth/rise)+1;
export const rimRowTop=level=>96-level*rise;
const rims=new Map();
export function rimSkeleton(well){
  if(well.profile)return bands(well);
  const id=well.seed+'/'+well.id+'/'+well.radius+'/'+well.depth;
  if(rims.has(id))return rims.get(id);
  const {sin,cos,PI}=Math, radius=well.radius;
  const N=10+Math.ceil(radius/18),angle=2*PI/N;
  const scale=Math.min(1,.28+radius/220);
  const rows=[], grid=new Map();
  const position=(a,h,r,w)=>[well.x+r*sin(a),h,well.z+r*cos(a),w];
  const rand=(i,j)=>hash(well.seed,i,j,77)/4294967296;
  const trees=[];
  const add=(row,path)=>{
    row.paths.push(path);
    for(let j=1;j<path.length;j++){
      const a=path[j-1],b=path[j],r=Math.max(a[3],b[3])*1.16+14;
      const edge=[a,b];
      for(let x=Math.floor((Math.min(a[0],b[0])-r)/128);x<=Math.floor((Math.max(a[0],b[0])+r)/128);x++)
        for(let z=Math.floor((Math.min(a[2],b[2])-r)/128);z<=Math.floor((Math.max(a[2],b[2])+r)/128);z++){
          const key=x+':'+z;if(!grid.has(key))grid.set(key,[]);
          grid.get(key).push(edge);
        }
    }
  };
  for(let i=0;i<N;i++){
    const phase=rand(i,1)*6.28,base=i*angle;
    const height=135+scale*(22+rand(i,2)**2*152+42*sin(i*angle*3));
    const width=scale*(14+rand(i,3)*26);
    trees.push(h=>{
      const bend=sin(.009*h+phase)+.38*cos(.026*h+phase);
      const a=base+angle*(.48*bend+.29*sin(.005*h));
      const r=radius+scale*(56+35*rand(i,4)+19*cos(.017*h+phase))+8;
      return position(a,h,r,width*(.27+.73*ramp(0,220,height-h)));
    });
    trees[i].height=height;
  }
  for(let level=0;level<rimRowCount(well);level++){
    const top=rimRowTop(level), row={top,paths:[],foliage:[]};
    rows.push(row);
    for(let i=0;i<N;i++){
      const tree=trees[i],high=level?top:tree.height;
      const start=top-rise;
      add(row,Array.from({length:17},(_,j)=>tree(start+(high-start)*j/16)));
      const h=level?top-30-142*rand(i,level+70):high-45;
      const target=trees[(i+1)%N];
      const p=tree(h),q=target(Math.min(target.height-10,h+scale*(rand(i,level+46)-.3)*105));
      const a=Math.atan2(p[0]-well.x,p[2]-well.z);
      let delta=Math.atan2(q[0]-well.x,q[2]-well.z)-a;
      delta-=Math.round(delta/(2*PI))*2*PI;
      const r0=Math.hypot(p[0]-well.x,p[2]-well.z), r1=Math.hypot(q[0]-well.x,q[2]-well.z);
      const bridge=Array.from({length:13},(_,j)=>{
        const f=j/12, arch=sin(PI*f);
        const r=r0+(r1-r0)*f-arch*scale*(r0*.03+19);
        return position(a+delta*f,p[1]+(q[1]-p[1])*f+(rand(i,9)-.46)*85*arch*scale,
          Math.max(radius+19*scale+4,r),scale*(7+8*(1-arch)+4*rand(i,5)));
      });
      add(row,bridge);
      if(!level)row.foliage.push([...tree(high).slice(0,3),scale*(35+rand(i,29)*28),i]);
      const b=bridge[6];
      row.foliage.push([b[0],b[1]+scale*5,b[2],scale*(12+rand(i,13)*23),i+N]);
    }
  }
  const result={rows,near:(x,z)=>grid.get(Math.floor(x/128)+':'+Math.floor(z/128))??[]};
  if(rims.size>=8)rims.delete(rims.keys().next().value);
  rims.set(id,result);return result;
}
