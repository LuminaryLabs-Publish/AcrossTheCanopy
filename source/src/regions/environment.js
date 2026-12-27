import {geosphere} from '../living/planet.js';
import {noise3,hash32} from './spatial-noise.js';
import {ramp} from './depth.js';
const unit=x=>Math.max(0,Math.min(1,x));

export function groundCover(seed,x,y,z){
  return .5+.32*noise3(seed+810,x/27,y/22,z/29)+.18*noise3(seed+811,x/2,y/1.3,z/2);
}

// Bound displacements in metres so local changes of frequency never
// stretch with distance from the world origin.
export function environmentAt(seed,x,y,z,well,living=0){
  const macro=living?geosphere(seed,x,z):null;
  const n=(id,s)=>noise3(seed+id,x/s,y/s,z/s);
  const rhythm=ramp(-.26,.24,n(600,4300)+.35*n(601,17200));
  const warp=id=>245*n(id,940)+rhythm*45*n(id+10,184);
  const X=x+warp(610),Y=y+warp(611),Z=z+warp(612);
  const f=(id,s,h=s,d=s)=>noise3(seed+id,X/s,Y/h,Z/d);
  const climate=id=>unit(.5+.25*n(id,19500)+.39*f(id+30,1850)+
    (.13+.35*rhythm)*f(id+60,490)+.21*rhythm*f(id+90,137));
  const depth=1-Math.exp(-Math.max(0,96-y)/1700);
  const shaft=well?ramp(well.bottom-150,well.bottom+90,y)*
    (1-ramp(well.radius*.77,well.radius+300,Math.hypot(x-well.x,z-well.z))):0;
  const cover=groundCover(seed,x,y,z);
  const moisture=unit((macro?.water??.5)*.34-.17+climate(630)+.19*(cover-.5));
  const disturbance=climate(631),age=climate(632);
  const stability=unit(.45+.58*climate(633)-.42*disturbance-.18*age);
  const temperature=unit((macro?.heat??.5)*.4-.2+climate(634)-.12*depth);
  const nutrients=unit((macro?.nutrients??.5)*.51-.255+.62*climate(635)+.23*age+.15*cover);
  const water=unit(moisture*.8+.4*climate(636)-.18);
  const density=unit(climate(637)+.22*stability-.12-.65*shaft);
  const sunlight=unit(.24+.73*climate(638)-.32*depth-.32*density+.92*shaft);
  const airflow=unit(climate(639)+.34*shaft-.17*density+.08*depth);
  const fungi=unit(.32*climate(640)+.56*moisture+.35*nutrients-.51*sunlight+.09*depth);
  const civilization=unit(.6*climate(641)+.26*stability+.14*water);
  const a=X/138,b=Y/151,c=Z/127;
  const g=Math.sin(a)*Math.cos(b)+Math.sin(b)*Math.cos(c)+Math.sin(c)*Math.cos(a);
  const chamber=Math.max(f(771,580,355,640)-.40,
    .24-Math.abs(g)*.36-Math.abs(f(772,490)),f(773,185,1250,203)-.65,
    f(774,103,410,685)-.72)+.32*(.5-density)+.17*(.5-stability);
  return {X,Y,Z,rhythm,cover,moisture,disturbance,age,stability,temperature,nutrients,
    water,density,sunlight,airflow,fungi,civilization,chamber,shaft};
}

export function habitats(seed,e,list){
  const weights=Array(list.length).fill(0);
  function layer(id,size,gain){
    const x=e.X/size,y=e.Y/size,z=e.Z/size;
    const i=Math.floor(x),j=Math.floor(y),k=Math.floor(z);
    const u=ramp(0,1,x-i),v=ramp(0,1,y-j),w=ramp(0,1,z-k);
    for(let n=0;n<8;n++){
      const index=hash32(seed+id,i+(n&1),j+((n>>1)&1),k+(n>>2))%list.length;
      weights[index]+=gain*(n&1?u:1-u)*(n&2?v:1-v)*(n&4?w:1-w);
    }
  }
  layer(820,2200,.95-.93*e.rhythm);
  layer(821,1050,.05+.91*e.rhythm);
  layer(822,191,.04*e.rhythm);
  const target=[e.airflow,e.moisture,e.sunlight,e.age,e.density,unit(.45+e.chamber)];
  let sum=0;
  for(let i=0;i<weights.length;i++){
    if(!weights[i])continue;
    let diff=0;
    for(let j=0;j<6;j++)diff+=(list[i][j+2]-target[j])**2;
    sum+=weights[i]*=Math.exp(-.65*diff+ (list[i][1]===5?.9*(e.fungi-.5):0));
  }
  return weights.map(t=>t/sum);
}
