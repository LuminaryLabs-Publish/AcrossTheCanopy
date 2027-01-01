import {cityFloor} from './metro.js';
import {sillGarden} from './rimwood.js';
import spec from '../../data/expedition.json' with {type:'json'};
import {nearestSite} from '../regions/atlas.js';
import {stepPilot} from '../regions/soar.js';
import {Joinery,tint,ink,oak,hemp,glow,ember,red,brass} from '../regions/village-mesh.js';

export const opening=spec.opening;
export function startFall(s, skip=false) {
  const {from}=s.rim.rooms;
  s.fire={id:s.rim.fire.id,seconds:0,damage:0,cooldown:0};
  s.fall={from,seconds:0};
  s.chronicle.flight='free';
  s.chronicle.field.escape='warning';
  Object.assign(s.p,{x:from[0],y:from[1],z:from[2]-1.4});
  s.yaw=0;s.pitch=-.22;
  s.site=nearestSite(s.config,s.p.x,s.p.y,s.p.z);
  if(skip)jump(s);
}

// The camera releases the actual pilot. No authored velocity or destination.
export function jump(s){
  delete s.fall;
  s.chronicle.field.escape='flying';
  s.book.civic.log.arrival=1;
  s.fire.seconds=Math.max(s.fire.seconds,opening.introSeconds);
  stepPilot(s.p,{yaw:s.yaw,glide:true},1/60,s.air,
    (x,z,y)=>Math.max(s.terrain.floor(x,z,y,s.book.day),districtFloor(s,x,z,y)));
}

export function fallingBeam(rim,t,i){
  const {from,beamCount}=rim.fire;
  const age=t-8-i*32/beamCount;
  if(age<0||age>7)return null;
  return [from[0]+Math.sin(7*i+rim.well.phase)*21+1.6*age,
    from[1]+35-i*2.3-age*age*4.6,from[2]-19-i*10];
}
export function incident(rim,seconds){
  const {ignitions,fallTime,evacuationSeconds}=rim.fire;
  return {lost:ignitions.filter(d=>seconds>=d.start+fallTime).length,
    evacuated:ignitions.filter((d,i)=>seconds>=evacuationSeconds*(i+1)/ignitions.length).length,
    active:seconds<ignitions.at(-1).start+fallTime+5};
}
export function byFire(s){
  if(!s.rim)return false;
  const [x,y,z]=s.rim.rooms.from;
  return Math.abs(s.p.y-y)<560&&Math.hypot(s.p.x-x,s.p.z-z)<1024;
}
export function stepFire(s,dt){
  const f=s.fire;
  if(!f)return;
  f.seconds=Math.min(120,f.seconds+dt);
  if(s.fall){
    s.fall.seconds=f.seconds;
    return;
  }
  f.cooldown=Math.max(0,f.cooldown-dt);
  if(f.cooldown>0||f.seconds>48||!byFire(s))return;
  for(let i=0;i<s.rim.fire.beamCount;i++){
    const q=fallingBeam(s.rim,f.seconds,i);
    if(!q)continue;
    const [x,y,z]=q;
    if(Math.hypot(Math.max(0,Math.abs(x-s.p.x)-3),y-s.p.y,z-s.p.z)>=1.7)continue;
    f.cooldown=1.1;f.damage++;s.p.vy-=3;
    const field=s.chronicle.field;
    field.condition=Math.max(0,field.condition-7);
    s.ttl=1;s.note='Spar hit · bank away from the embers';
    break;
  }
}

// A lost floor stops supporting feet on the same tick its bolts give way.
export function districtFloor(s,x,z,y){
  if(!s.rim)return -Infinity;
  let h=cityFloor(s.rim,x,z,y,s.fire?.seconds??0);
  const {rooms,fire}=s.rim;
  const [X,Y,Z]=rooms.from;
  if(Math.abs(x-X)>160||z>Z+8||z<Z-200)return h;
  if(Math.abs(x-X)<=3&&Math.abs(z-Z-1)<=3.5&&y>=Y)h=Math.max(h,Y);
  const [u,v,w]=rooms.refuge.at;
  if(y>=v&&Math.abs(x-u)<=14&&Math.abs(z-w)<=14)h=Math.max(h,v);
  for(const {start,at:[a,b,c]} of fire.ignitions){
    if((s.fire?.seconds??0)>=start||Math.abs(x-a)>8||Math.abs(z-c)>5.5)continue;
    if(y>=b)h=Math.max(h,b);
  }
  return h;
}

export function fallCamera(camera,f,still) {
  const t=still?7:f.seconds;
  const w=Math.min(1,Math.max(0,(t-1.6)/4));
  const zoom=w*w*(3-2*w);
  const r=Math.min(1,Math.max(0,(t-8)/4));
  const pan=zoom*(1-r*r*(3-2*r));
  const [x,y,z]=f.from;
  camera.position=[x+pan*15,y+1.6+pan*30,z+3.8+pan*40];
  camera.pitch=-.09-.41*pan;camera.yaw=.16*pan;camera.fov=72+11*pan;
}
// The live renderer consumes the stream synchronously. Offline callers
// without scratch storage still receive their own immutable snapshot.
// Per-view static spans. The crew is appended to the same scratch buffer
// after each draw, so retain immutable copies, never views into that buffer.
const wardMeshes=new WeakMap();
function wardCache(scratch,rim,origin){
  if(!scratch)return null;
  let cache=wardMeshes.get(scratch);
  if(cache?.rim!==rim||!origin.every((x,i)=>x===cache.origin[i])){
    cache={rim,origin:[...origin],standing:[],stumps:[],houses:[]};
    wardMeshes.set(scratch,cache);
  }
  return cache;
}
function appendSpan(m,data){
  m.reserve(data.length);
  m.data.set(data,m.used);
  m.used+=data.length;
}

export function fallGeometry(rim,t,origin,scratch) {
  const m=scratch??new Joinery(3100);
  m.used=0;
  const [X,Y,Z]=rim.rooms.from.map((n,i)=>n-origin[i]);
  const tile=tint(0x176069);
  function fire(x,y,z,size,i){
    for(let j=0;j<3;j++){
      const smoke=j===2;
      if(smoke&&size<3)continue;
      const a=i+j*1.57,w=size*(smoke?1.23:.71);
      const u=w*Math.cos(a),v=w*Math.sin(a);
      const h=size*(smoke?2.92:1.35+.18*Math.sin(6*t+a));
      const drift=(smoke?.75:.17)*size;
      const low=y+(smoke?size*.68:0);
      const begin=m.used;
      m.quad([x-u,low,z-v],[x+u,low,z+v],[x+u+drift,low+h,z+v],[x-u+drift,low+h,z-v],[0,0,smoke?37:36,a]);
      for(let k=begin;k<m.used;k+=10){
        const n=(k-begin)/10;
        m.data[k+6]=Number(n===1||n===2||n===4);
        m.data[k+7]=Number(n===2||n>=4);
      }
    }
  }
  const cache=wardCache(scratch,rim,origin);
  // The small room opens directly onto the launch planks.
  if(cache?.home)appendSpan(m,cache.home);
  else{
    m.box(X,Y-.2,Z+1,6,.4,7,oak);
    for(const h of [-2.9,2.9]){
      m.box(X+h,Y+1.6,Z+.9,.14,3.2,6,oak);
      m.post(X+h,Z-2.4,Y,Y+3.8,.2,ink);
    }
    for(let i=-2;i<=2;i++){
      m.box(X+i*1.13,Y+.016,Z+1,1.1,.07,6.86,i%2?ink:oak);
      m.rod([X+i*1.13,Y+.03,Z-2.45],[X+i*1.13,Y-.4,Z-5.4],.07,oak,4);
    }
    for(const side of [-1,1]){
      sillGarden(m,X+2.51*side,Y,Z-2.34,side);
      for(let j=0;j<3;j++)m.post(X+2.73*side,Z+j*2-2,Y,Y+3.1,.125,ink);
      m.rod([X+2.66*side,Y+3,Z-2.4],[X+2.66*side,Y+.2,Z+.5],.08,ink);
    }
    m.box(X+2,Y+.42,Z,1.4,.84,2.6,hemp);
    m.box(X+2,Y+.92,Z-.84,1.2,.19,.68,tint(0xe4d3af));
    m.box(X+2,Y+.9,Z+.63,1.44,.12,1.4,tile);
    m.box(X+2,Y+.94,Z+.36,1.45,.08,.09,brass);
    for(let j=0;j<3;j++)m.rod([X-1.98,Y+1,Z-j*.2],[X-2.11,Y+.99,Z-1-j*.2],.09,oak,5);
    m.box(X-2,Y+.52,Z-1,1,.96,1.8,ink);
    if(cache)cache.home=m.data.slice(0,m.used);
  }
  if(t>0&&t<25)fire(X-2.1,Y+1,Z-1,.7,1);
  // Standing wood and scorched sockets survive leaving and revisiting the ward.
  const point=p=>p.map((v,j)=>v-origin[j]).slice(0,3);
  if(cache?.landing)appendSpan(m,cache.landing);
  else{
    const begin=m.used;
    const pin=point(rim.rooms.pin);
    m.rod(pin,[X,Y-1,Z+1],5.3,oak,8,1.1);
    const [u,v,w]=point(rim.rooms.refuge.at);
    const limb=point(rim.rooms.refuge.pin);
    m.rod(limb,[u,v-4,w],9,oak,9,3.2);
    m.box(u,v-.5,w,28,1,28,oak);
    for(const side of [-1,1]){
      m.post(u+12*side,w+12,v,v+7,.26,ink);
      m.box(u+12*side,v+7,w+12,1.25,1.6,1.25,glow);
      m.rod([u+12*side,v-.6,w-11],limb,.23,hemp,4);
      for(let j=-10;j<=10;j+=2)m.box(u+j,v-.09,w+side*6,1.92,.23,12,tile);
    }
    if(cache)cache.landing=m.data.slice(begin,m.used);
  }
  for(const [i,deck] of rim.rooms.decks.entries()){
    const age=t-rim.fire.ignitions[i].start;
    const depart=rim.fire.evacuationSeconds*(i+1)/rim.rooms.decks.length;
    // Until the first crew, fire, or bridge moves the deck is static.
    const still=age<=-12 && t<=depart-6 && (i<2||t<rim.fire.ignitions[i-2].start);
    const fixed=still?cache?.standing:age>=rim.fire.fallTime?cache?.stumps:null;
    if(fixed?.[i]){appendSpan(m,fixed[i]);continue;}
    const begin=m.used;
    const [x,base,z]=point(deck.at),root=point(deck.pin);
    const side=Math.sign(x-X);
    const joint=[x+side*6,base-2,z];
    const stump=root.map((a,j)=>a+.45*(joint[j]-a));
    m.rod(root,age>=0?stump:joint,4.8,age>=0?ink:oak,6,1.1);
    if(age>=0&&age<rim.fire.fallTime)fire(...stump,3.2,i);
    if(age>=rim.fire.fallTime){
      if(fixed)fixed[i]=m.data.slice(begin,m.used);
      continue;
    }
    const y=base-4.6*Math.max(age,0)**2;
    m.box(x,y-.55,z,16,1.1,11,age<0?oak:ink);
    if(age<0){
      m.rod([root[0],root[1]+8,root[2]],[x-side*7,y,z],.16,hemp,4);
      if(i>=2&&t<rim.fire.ignitions[i-2].start){
        const prev=point(rim.rooms.decks[i-2].at);
        for(const offset of [-1,1])m.rod([x+offset,y,z],[prev[0]+offset,prev[1],prev[2]],.24,hemp,4);
      }
      // Glider crews depart in waves along the surviving moorings.
      const progress=Math.min(1,Math.max(0,1+(t-depart)/6));
      if(progress<1){
        const px=x+side*progress*82,py=y+1-20*progress,pz=z-5-progress*44;
        m.post(px,pz,py-1,py+.34,.28,tile);
        m.box(px,py+.55,pz,.53,.51,.54,hemp);
        if(progress>0)m.tri([px-4,py+1,pz+1],[px,py+2,pz-2],[px+4,py+1,pz+1],glow);
      }
    }
    for(const j of [-4,4]){
      const h=4+(i*3+j+5)%5;
      // Standing houses do not move as the fire or crew changes. Falling
      // houses must still follow the deck's exact displacement every frame.
      const index=2*i+(j>0?1:0);
      const house=age<0&&cache?.houses[index];
      if(house)appendSpan(m,house);
      else{
        const first=m.used;
        m.box(x+j,y+h*.5,z,6,h,6,i%3?hemp:oak);
        const roof=i%3?tile:red;
        const left=[x+j,y+h+2.2,z-3.6],right=[x+j,y+h+2.2,z+3.6];
        for(const sign of [-1,1]){
          const eave=x+j+sign*3.7;
          m.quad([eave,y+h,z-3.6],[eave,y+h,z+3.6],right,left,roof);
          m.tri([x+j-3,y+h,z+3*sign],[x+j+3,y+h,z+3*sign],[x+j,y+h+2.2,z+3*sign],ink);
        }
        m.box(x+j,y+h-.25,z+3,6,.3,.4,ink);
        for(const a of [-1,1])m.box(x+j+a*1.4,y+2.5,z+3.04,1,1.6,.08,ember);
        if(cache&&age<0)cache.houses[index]=m.data.slice(first,m.used);
      }
      if(t>0&&age>-12)fire(x+j,y+h+.4,z,Math.min(7,2+(age+12)*.55),i+j);
    }
    if(fixed)fixed[i]=m.data.slice(begin,m.used);
  }
  for(let i=0;i<rim.fire.beamCount;i++){
    const b=fallingBeam(rim,t,i);
    if(!b)continue;
    const [x,y,z]=point(b);
    m.rod([x-3,y-.3,z],[x+3,y+.3,z],.35,oak,5,.26,true);
    fire(x,y,z,1.8,i);
  }
  if(t>0&&t<55)for(let i=0;i<128;i++){
    const a=3.74*i+t*.4, r=6+13*Math.sin(i*9)**2;
    const y=Y+((i*43+5*t)%168)-135;
    const x=X+r*Math.cos(a),z=Z-((i*71)%280)+r*Math.sin(a);
    m.tri([x,y,z],[x+.16,y,z],[x+.3,y+.56,z+.1],i%2?glow:brass);
  }
  return scratch?m.data.subarray(0,m.used):m.finish();
}
