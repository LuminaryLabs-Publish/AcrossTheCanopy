import {environmentAt,habitats} from './environment.js';
// The ecological palette is separate from the 16 serialized ancestry weights.
// A descendant inherits a growth habit and its six editable depth bands.
import { noise3, hash32 as hash } from './spatial-noise.js';
import { ramp } from './depth.js';

// name, ancestry, wind, moisture, light, age, density, gap, leaf pigment
export const newHabitats = [
  ['Pearl Crowns',15,.72,.41,.96,.59,.70,.42,0xbad969],
  ['Silverleaf Heights',8,.91,.38,.88,.73,.55,.60,0x8cc8a2],
  ['Sunfruit Orchards',11,.37,.63,.82,.41,.71,.39,0xce9731],
  ['Copperwood',14,.51,.33,.81,.98,.57,.48,0xc16c36],
  ['Rainstep Terraces',9,.49,.89,.64,.81,.85,.31,0x599d44],
  ['Stormbreak Pines',13,.99,.48,.72,.86,.66,.54,0x2a7958],
  ['Wind Harps',8,.96,.36,.89,.52,.34,.79,0xc5c264],
  ['Glass Ferns',12,.46,.94,.67,.37,.79,.39,0x6bceb0],
  ['Orchid Veils',7,.34,.91,.56,.61,.85,.28,0xb46893],
  ['Knotwood',3,.42,.61,.64,.98,.96,.19,0x5d903c],
  ['Mossback Ridges',6,.22,.92,.52,.95,.91,.31,0x91ad32],
  ['Cloud Cisterns',10,.31,.98,.51,.69,.63,.59,0x4f9295],
  ['Strangler Groves',3,.20,.85,.37,.94,.99,.13,0x427533],
  ['Hanging Reedbeds',7,.65,.78,.53,.51,.72,.48,0xb69953],
  ['Resin Hollows',4,.25,.55,.44,.99,.78,.27,0xc58938],
  ['Ashen Arches',13,.62,.16,.55,.87,.41,.70,0x837165],
  ['Lantern Gills',5,.17,.95,.31,.91,.83,.37,0x34beb2],
  ['Spore Reefs',5,.48,.91,.22,.68,.68,.55,0x9971c4],
  ['Blue Root Vaults',4,.18,.77,.23,.99,.76,.45,0x416ab1],
  ['Ember Mycelium',5,.33,.84,.25,.82,.88,.34,0xe05e37],
];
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
export function ecology(seed,x,y,z,profiles,volume=true){
  const list=palette(profiles);
  const environment=volume?environmentAt(seed,x,y,z,localShaft(seed,x,z)):null;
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
  const e=ecology(seed,site.x,site.y,site.z,profiles,!!site.config.volumetric);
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
export const spacing=4032;
export function shaft(seed,i,k){
  const home=k===0&&Math.abs(i)<=1;
  const t=hash(seed,i,921,k);
  const width=home?[50,1000,400][i+1]:50+Math.round(950*((t%65536)/65535)**2);
  const x=i*spacing+(home?0:(t%1201)-600);
  const z=k*spacing-2016+(home?0:((t>>>12)%1201)-600);
  const depth=home?1728:1440+72*(t%17);
  return {x,z,top:96,radius:width/2,depth,bottom:96-depth,id:i+','+k,seed:t};
}
export function localShaft(seed,x,z){
  const w=shaft(seed,Math.round(x/spacing),Math.round((z+2016)/spacing));
  return Math.hypot(x-w.x,z-w.z)<w.radius+360?w:null;
}

// World-space rim skeleton. Width is a minimum clearance, including the
// angular chord between points. The same paths drive contacts and every LOD.
const rims=new Map();
export function rimSkeleton(well){
  const id=well.seed+'/'+well.id;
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
  for(let level=0;level<=Math.ceil(well.depth/288);level++){
    const top=96-level*288, row={top,paths:[],foliage:[]};
    rows.push(row);
    for(let i=0;i<N;i++){
      const tree=trees[i],high=level?top:tree.height;
      const start=top-288;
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
