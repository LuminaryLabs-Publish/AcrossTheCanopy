// Signed world metres. A section is a view of the same seeded tree axes at
// every LOD. It owns its lower branches, never its neighbour's caps.
import {succession} from './succession.js';
import {failureMap,weathering} from './faults.js';
import {fallenBeds} from './legacy-wood.js';
import {bearingsFor,propRoots} from './bearings.js';
import {orchard} from './orchard.js';
import {planet} from './planet.js';
import spec from '../../data/expedition.json' with {type:'json'};
import {hash,hash32} from '../regions/spatial-noise.js';

const {sin,cos,PI,abs,hypot}=Math;
const plans=new Map();
const preset=spec.rimwatch;
const {i,k,diameter,name}=planet.skywells.anchors.find(a=>a.i===spec.opening.well[0]&&a.k===spec.opening.well[1]);
export function rimwatch(seed){
  if(plans.has(seed))return plans.get(seed);
  const key=hash32(seed,i,921,k);
  const support=.3+.65*hash(key,8,4,1),age=80+Math.floor(650*hash(key,2,0,1));
  const top=planet.crownMetres,depth=preset.sections*preset.height;
  const w={id:i+','+k,name,x:i*planet.skywells.spacing,z:k*planet.skywells.spacing+planet.skywells.offset,
    top,depth,bottom:top-depth,seed:key,world:seed,radius:diameter/2,profile:1,...preset,
    collapse:hash(key,3,5,1)<.5?'windthrow':'failed fork',support,age,regrowth:age/900*support,
    phase:hash(key,1,2,3)*2*PI};
  w.bases=bearingsFor(w,n=>axis(w,n,w.bottom));
  w.faults=failureMap(w);
  Object.freeze(w);
  if(plans.size>=16)plans.delete(plans.keys().next().value);
  plans.set(seed,w);
  return w;
}

// The chart records mouth diameter. Lower cross sections widen at old
// fractures and constrict where younger crowns have grown back.
export function aperture(w,y,a=0){
  if(!w.profile)return w.radius;
  const d=Math.max(0,w.top-y),t=Math.min(1,d/1800);
  const fault=w.collapse==='windthrow'?2:3;
  const span=683+150*(1-w.support)-120*w.regrowth+
    324*sin(d/1840+w.phase)+91*sin(d/728-w.phase);
  const lobe=32*sin(a*fault+d/814+w.phase)+19*cos(5*a-d/520);
  return Math.max(185,w.radius+(span-w.radius)*t+lobe+weathering(w,d,a));
}
export function boundary(w,x,y,z){
  return aperture(w,y,Math.atan2(x-w.x,z-w.z));
}
export function localProfile(seed,x,y,z){
  const w=rimwatch(seed);
  if(y<w.bottom-260||hypot(x-w.x,z-w.z)>w.maxReach)return null;
  const radius=boundary(w,x,y,z);
  return y>w.top+115||hypot(x-w.x,z-w.z)<=radius+370?{...w,radius}:null;
}

export function axis(w,n,y){
  const h=w.top-y,theta=n*2*PI/w.stems;
  const angle=theta+.018*sin(h/158+n*11+w.phase);
  const r=aperture(w,y,angle)+72+17*cos(h/123+n*7)+18*hash(w.seed,n,0,41);
  let size=(16+14*hash(w.seed,n,5,17))*(1-.54*Math.min(1,Math.max(0,-h/220)));
  let x=w.x+sin(angle)*r,z=w.z+cos(angle)*r;
  if(w.bases){
    const f=w.bases[n]
    const depth=Math.max(0,Math.min(1,h/w.depth)),fade=Math.max(0,Math.min(1,(h-190)/355))
    // Both the crown deck and the buttress anchor are fixed in metres.
    // Between those joints the shared water budget limits the cambium.
    const sag=fade*Math.min(1,Math.max(0,(y-w.bottom)/570))
    const drift=(.36+f.h.wind)*sin(h/469+f.weak)*sag*18
    x+=drift*cos(f.weak)
    z+=drift*sin(f.weak)
    const swell=.105*sin(h/83+n*3+f.weak)+.047*cos(h/31+f.h.trait*9)
    const collar=.29*Math.exp(-Math.max(y-w.bottom,0)/136)
    const taper=.80+.34*depth+.54*(f.strength-.45)+swell+collar
    size+=fade*(Math.max(11,Math.min(39,size*taper))-size)
  }
  // Two broken seams in the weave. Keep the elbow and its full capsule
  // clear of the crosswind channels even at the narrowest waist.
  const side=n<w.stems/4||n>=3*w.stems/4?1:-1;
  const offset=Math.max(80,w.bases?50+1.17*size:0,abs(z-w.z));
  return [x,y,w.z+side*offset,size];
}
export function anchors(w){
  const y=spec.opening.launchHeight;
  const root=axis(w,0,y);
  const from=[root[0],y,root[2]-115];
  const decks=[];
  for(let j=0;j<12;j++)for(const side of [-1,1]){
    const n=side>0?1:w.stems-1;
    const height=y-12-j*12+(side>0?3:0);
    const pin=axis(w,n,height);
    const at=[from[0]+side*(39+12*sin(3*j+side)),height,from[2]-16-j*13];
    decks.push({id:'rim/'+n+'/'+j,tree:n,pin,at});
  }
  const refuge={id:'menders-rest',tree:1,pin:axis(w,1,y-122),at:[from[0]+68,y-122,from[2]-132]};
  return {tree:0,pin:root,from,decks,refuge};
}
export function growBand(w,j){
  if(!Number.isInteger(j)||j<0||j>=w.sections)throw RangeError('Outside Rimwatch');
  const top=w.top-j*w.height,low=top-w.height;
  const paths=[],foliage=[],sprigs=[],shoots=[],grid=new Map();
  const add=(path,instanced=false)=>{
    if(!instanced)paths.push(path);
    for(let q=1;q<path.length;q++){
      const a=path[q-1],b=path[q],pad=Math.max(a[3],b[3])*1.17+18;
      const edge=[a,b];
      for(let x=Math.floor((Math.min(a[0],b[0])-pad)/128);x<=Math.floor((Math.max(a[0],b[0])+pad)/128);x++)
        for(let z=Math.floor((Math.min(a[2],b[2])-pad)/128);z<=Math.floor((Math.max(a[2],b[2])+pad)/128);z++){
          const key=x+':'+z;
          if(!grid.has(key))grid.set(key,[]);
          grid.get(key).push(edge);
        }
    }
  };
  for(let n=0;n<w.stems;n++){
    const high=j?top:top+248+hash(w.seed,n,4,6)*110;
    const trunk=Array.from({length:17},(_,q)=>axis(w,n,low+(high-low)*q/16));
    add(trunk);
    const tip=trunk.at(-1);
    if(!j)foliage.push([...tip.slice(0,3),44+16*hash(w.seed,n,4,2),n]);
    const next=(n+1)%w.stems;
    const across=next===w.stems/4||next===3*w.stems/4;
    const p=trunk[5+Math.floor(hash(w.seed,n,j,1)*6)];
    const goal=axis(w,next,p[1]+(hash(w.seed,n,j,2)-.5)*102);
    const failure=w.faults?.outlets.find(g=>g.sector===n&&g.band===j);
    const q=failure?axis(w,n,p[1]+51):across?[p[0]+Math.sign(p[0]-w.x)*106,p[1]+32,p[2]]:goal;
    const bend=failure?11:21+28*w.regrowth+14*hash(w.seed,n,j,3);
    const arm=Array.from({length:9},(_,u)=>{
      const f=u/8,arch=sin(PI*f);
      const a=n*2*PI/w.stems;
      const z=p[2]+f*(q[2]-p[2])-cos(a)*arch*bend;
      return [p[0]+f*(q[0]-p[0])-sin(a)*arch*bend,p[1]+(q[1]-p[1])*f-arch*22,
        w.z+Math.sign(p[2]-w.z)*Math.max(68,abs(z-w.z)),6+(1-arch)*4];
    });
    add(arm);
    const b=arm[4],bud=[b[0]+7,b[1]+37+25*hash(w.seed,n,j,7),b[2],2];
    add([[...b.slice(0,3),5],bud]);
    foliage.push([...bud.slice(0,3),32+19*hash(w.seed,n,j,12),n+w.stems]);
    const fork=trunk[1+Math.floor(4*hash(w.seed,n,j,13))];
    if(j||n!==0)foliage.push([...fork.slice(0,3),29+17*hash(w.seed,n,j,14),n+2*w.stems]);

    // Secondary trees grow up from the crooks. Keep wood in the same
    // spatial index as the parent, even when its leaves are far impostors.
    const count=(j?3:6)+Math.floor(3*hash(w.seed,n,j,21));
    for(let k=0;k<count;k++){
      const noise=offset=>hash(w.seed,n,j,40+8*k+offset);
      const [x,y,z]=trunk[1+Math.floor((k+noise(0))*14/count)];
      const a=2.4*k+2*PI*noise(1),length=38+70*noise(2);
      const rise=18+49*noise(3),side=Math.sign(z-w.z);
      const path=[[x,y,z,5]];
      for(let h=1;h<=4;h++){
        const u=h/4,r=length*sin(u*PI*.5),angle=a+.29*u;
        const lateral=z+r*cos(angle);
        path.push([x+r*sin(angle),y+rise*u*u,
          w.z+side*Math.max(65,side*(lateral-w.z)),5-3.9*u]);
      }
      shoots.push(path);
      const tip=path.at(-1);
      const size=Math.min(40+36*noise(4),.64*(abs(tip[2]-w.z)-22));
      sprigs.push([...tip.slice(0,3),size,a,(n+k)%4]);
    }
  }
  for(const path of shoots)add(path);
  const trees=j?[]:orchard(w,paths,boundary,add);
  const roots=j===w.sections-1&&w.bases?propRoots(w,w.bases,paths):[];
  for(const root of roots)add(root.path);
  const falls=fallenBeds(w,low,top,paths,add);
  // Instanced timber shares the contact grid without duplicating the
  // worker triangle sweep or exceeding the turn reserve.
  const nursery=succession(w,j,axis,path=>add(path,true));
  return {top,falls,nursery,roots,paths,foliage,sprigs,trees,near:(x,z)=>grid.get(Math.floor(x/128)+':'+Math.floor(z/128))??[]};
}
const resident=new WeakMap();
export function bands(w){
  const plan=rimwatch(w.world);
  if(resident.has(plan))return resident.get(plan);
  const cache=new Map();
  const rows=Array(w.sections);
  for(let j=0;j<w.sections;j++)Object.defineProperty(rows,j,{get(){
    if(!cache.has(j)){
      if(cache.size>=14)cache.delete(cache.keys().next().value);
      cache.set(j,growBand(plan,j));
    }
    return cache.get(j);
  }});
  const out={rows,count:()=>cache.size,near(x,z,y){
    const j=Math.max(0,Math.floor((w.top-y)/w.height));
    const edges=[];
    for(let k=Math.max(j-1,0);k<=Math.min(w.sections-1,j+1);k++)edges.push(...rows[k].near(x,z));
    return edges;
  }};
  resident.set(plan,out);
  return out;
}
