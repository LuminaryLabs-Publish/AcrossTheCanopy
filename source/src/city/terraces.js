import {lerp,move,houses} from '../living/metro.js';

const {cos,sin,PI,hypot}=Math;
export const material={bark:1,leaf:2,house:3,tile:4,iron:5,glass:6,planks:7,cable:8,lift:9,tram:10,steam:11};
const iron=0x423c31,copper=0xbe682c,timber=0x714024,light=0xffc967,sill=0x442e23;
const tiles=[0x97442a,0xa45736,0xb44d22,0x734432,0x964224,0x56756b,0xb97743];
const walls=[0xd0a169,0xaa7244,0x9e5f30,0xc2a87e,0xc38956,0x9e6932];
const plus=(p,x,y=0,z=0)=>[p[0]+x,p[1]+y,p[2]+z];

export function batch(){
  const groups=new Map();
  let start=0;
  function emit(shape,p,x,y,z,color,m,a=0,b=0,c=0){
    let rows=groups.get(shape);
    if(!rows)groups.set(shape,rows=[]);
    rows.push(p[0],p[1],p[2],m,...x,(color>>16)/255,...y,((color>>8)&255)/255,...z,(color&255)/255,start,a,b,c);
  }
  function box(p,w,h,l,t,color,m=0,shape='block',a=0,b=0,c=0){
    const co=cos(t),si=sin(t);
    emit(shape,p,[w*co,0,-w*si],[0,h,0],[l*si,0,l*co],color,m,a,b,c);
  }
  function rod(p,q,r,color,m=0,end=r,shape='stem'){
    const x=q[0]-p[0],y=q[1]-p[1],z=q[2]-p[2];
    const len=hypot(x,y,z),f=hypot(x,z);
    if(len<.001)return;
    const u=f<.001?1:z/f,v=f<.001?0:-x/f;
    emit(shape,lerp(p,q,.5),[u*r,0,v*r],[x,y,z],[-v*y*r/len,(v*x-u*z)*r/len,u*y*r/len],
      color,m,end/r);
  }
  return {groups,box,rod,collapse:t=>{start=t??0}};
}

export function blocks(g,c,row,lod){
  const {box,rod,collapse}=g;
  const timings=new Map();
  for(const d of row.decks){
    const {at,pin,width:w,depth:l,scale:s,t,variant:v}=d;
    timings.set(d.id,d.ignition);
    collapse(d.ignition);
    const local=(a,h=0,x=0)=>move(at,t,a*l,h*s,x*w);
    // Steel trusses clamp onto this very tree, even at the coarsest LOD.
    box(local(0,-2),w,4*s,l,t,timber,7);
    rod(pin,local(0,-3),4*s,sill,5);
    if(lod===0){
      for(const sign of [-1,1]){
        const q=local(.42,-3,.43*sign);
        rod(plus(pin,0,-8*s),q,1.8*s,iron,5);
        rod(plus(pin,0,26*s),q,.53*s,iron,8);
      }
      box(local(.49,-3),w,4*s,s,t,copper,5);
      box(local(.49,1.4),w,.35*s,.5*s,t,light,5);
    }
    for(const h of houses(c,d)){
      const {p,t:wake,w:dx,h:dy,l:dz,v}=h;
      box(plus(p,0,dy/2),dx,dy,dz,wake,walls[Math.floor(v*walls.length)],3);
      box(plus(p,0,dy-.4*s),dx+3*s,(6+v*6)*s,dz+3*s,wake,tiles[Math.floor(v*tiles.length)],4,'roof');
      if(!lod&&v>.42){
        const stack=move(p,wake,-.22*dz,dy+4*s,.27*dx);
        box(stack,2*s,12*s,2*s,wake,sill,5);
        box(plus(stack,0,6*s),2.6*s,s,2.6*s,wake,copper);
        box(move(p,wake,.51*dz,dy*.57),dx+1,1.1*s,3*s,wake,timber,7);
      }
    }
    // Stepped foundations interrupt the roof line. Old cantilevers
    // extend out of the forest under the mills and between the houses.
    if(!lod){
      const pier=local(.47,-4,.37);
      const root=plus(pin,0,-32*s);
      rod(root,pier,5*s,0x604424,1,2.5*s);
      rod(plus(pin,0,-29*s),local(.42,-4,-.36),4*s,0x563620,1,2*s);
      for(let k=0;k<6;k++){
        const u=(k-2.5)*.174;
        rod(local(.48,-2,u),local(.48,1.45,u),s*.24,iron,8);
        if(k%3===0){
          box(local(.48,2,u),1.35*s,2.4*s,1.35*s,t,light,6);
          box(local(.48,3.4,u),2*s,.35*s,2*s,t,iron);
        }
      }
      if(v>.25){
        const p=local(.19,-5,-.42);
        for(let k=0;k<9;k++){
          const b=2.4*k,r=s*(6+4*sin(k*3.58+d.n));
          const q=plus(p,cos(b)*9*s,6*s*sin(b*4),sin(b)*8*s);
          box(q,2.6*r,1.84*r,2.4*r,t+b,k%3?0x58792a:0x80862b,2,'bud');
          rod(q,plus(q,3,-r*2.4,2),.45*s,0x596624,1,.08,'twig');
        }
      }
    }
    if(lod<2&&v>.26){
      // Offsets leave a service road free along the forward lip.
      for(let q=0;q<4;q++){
        const u=local(-.38,0,(q-1.5)*.23);
        const h=s*(26+21*Math.sin(q*14+d.n*8)+22*v);
        box(plus(u,0,h/2),17*s,h,17*s,t,0xa27d55,3);
        box(plus(u,0,h),20*s,s*11,19*s,t,tiles[(q+d.n)%tiles.length],4,'roof');
      }
    }
    if(lod<2&&v>.62){
      const q=local(-.28,0,-.4),top=plus(q,0,s*62);
      box(lerp(q,top,.5),13*s,s*62,14*s,t,0xb38b63,3);
      box(top,16*s,5*s,16*s,t,timber,7);
      rod(top,plus(top,0,s*29),11*s,0x46736a,4,.35*s);
      rod(plus(top,0,26*s),plus(top,0,37*s),.34*s,light,5);
    }
  }
  for(const span of row.spans){
    const ticks=span.hosts.map(id=>timings.get(id)).filter(t=>t!==null);
    collapse(ticks.length?Math.min(...ticks):0);
    arch(g,span,c,lod);
  }
  collapse(0);
}

function arch(g,{a,b,main},c,lod){
  const {rod}=g;
  const at=(u,h=0,z=0)=>plus(lerp(a,b,u),0,h,z);
  const wide=main?6.7:2.3;
  rod(at(0,-wide),at(1,-wide),wide,timber,7,wide,'girder');
  if(!main&&lod>0)return;
  const N=main?28:7,H=main?64:14;
  for(const side of (main&&!lod?[-1,1]:[1])){
    const z=side*wide;
    for(const u of [.15,.85]){
      rod(at(u,-wide*1.5,z),at(u,H+7,z),main?2:.68,iron,5);
      if(main){
        rod(at(u,H,z),at(u,H,-z),1.94,copper,5);
        rod(at(u,H+7,z),at(u,H+9,z),2.5,light);
        rod(at(u,.2,z),at(u,H,-z),.69,copper,5);
      }
    }
    const sag=u=>H-(main?c.sag:9)*4*u*(1-u);
    let anchor=at(0,0,z);
    for(let i=0;i<=N;i++){
      const u=.15+.7*i/N;
      const p=at(u,sag(i/N),z);
      rod(anchor,p,main?1.07:.34,iron,8);
      if(i&&i<N)rod(at(u,0,z),p,main?.38:.19,iron,8);
      if(main&&i){
        rod(at(u-.7/N,-12,z),at(u,0,z),.52,copper,5);
        rod(at(u-.7/N,0,z),at(u,-12,z),.52,iron,5);
      }
      anchor=p;
    }
    rod(anchor,at(1,0,z),main?1.07:.34,iron,8);
    rod(at(0,2,z),at(1,2,z),main?.68:.28,copper,5);
    if(main)rod(at(0,-12,z),at(1,-12,z),1.1,iron,5);
  }
}

// Long members and car travel use the same endpoints. Motion is a single
// instanced attribute per vehicle, not a per-frame mesh rebuild.
export function machines(g,c,row,lod){
  const {box,rod,collapse}=g;
  for(const d of row.decks){
    if(!d.mill)continue;
    collapse(d.ignition);
    const {at,t,scale:s}=d;
    const local=(x,y,z)=>move(at,t,z*s,y*s,x*s);
    // Glazed roundhouse, iron ribs, flues and a copper parapet.
    box(local(0,26,0),105*s,52*s,55*s,t,0x80422b,3);
    box(local(0,52,0),108*s,27*s,56*s,t,0x598585,6,'vault');
    for(const h of [13,27,42]){
      box(local(0,h,29),107*s,1.5*s,5*s,t,iron,5);
      box(local(0,h,31),107*s,.44*s,.47*s,t,copper,5);
    }
    box(local(0,51,0),109*s,3*s,59*s,t,copper,5);
    if(lod<2)for(let i=-4;i<=4;i++){
      const rib=(u,z)=>local(54*Math.cos(u),52+27*Math.sin(u),z);
      const u=(i+4)*Math.PI/8;
      rod(rib(u,-29),rib(u,29),s*.8,iron,5);
      if(i<4)for(const side of [-29,29])rod(rib(u,side),rib(u+Math.PI/8,side),s*.84,copper,5);
      box(local(i*13,26,29),1.9*s,53*s,2*s,t,iron,5);
    }
    for(let i=0;i<c.industry.stacks;i++){
      const x=(i-(c.industry.stacks-1)/2)*19;
      const height=114+i*13+10*sin(d.n);
      const flue=h=>local(x,h,-26);
      rod(flue(0),flue(height),8.5*s,0x78412d,1,4.1*s);
      rod(flue(height-5),flue(height),5.2*s,iron,5);
      rod(flue(height-10),flue(height-8),5.2*s,light,5);
      if(!lod)box(flue(height),s*55,s*114,s*50,t,0xf9ede0,11,'vapor',i+d.n);
    }
  }
  collapse(0);
  for(const {n,a,b} of row.lifts){
    if(lod===2||n%3===0)continue;
    const t=n*PI/12;
    const top=move(a,t,a[3]+11),bottom=move(b,t,b[3]+11);
    const pt=(u,x=0)=>move(lerp(top,bottom,u),t,0,0,x);
    for(const x of [-6,6])rod(pt(0,x),pt(1,x),1.1,iron,5);
    if(!lod)for(let i=0;i<14;i++){
      const x=i%2?6:-6;
      rod(pt(i/14,x),pt((i+1)/14,-x),.72,0xc48632,5);
    }
    box(top,15,17,12,t,0xe89c24,9,'block',bottom[0]-top[0],bottom[1]-top[1],bottom[2]-top[2]);
  }
  for(const {a,b,main,hosts} of row.spans)if(main){
    const times=hosts.map(id=>row.decks.find(d=>d.id===id).ignition).filter(v=>v!==null);
    collapse(times.length?Math.min(...times):0);
    const start=plus(a,0,7.1),travel=b.map((v,i)=>v-a[i]);
    const t=Math.atan2(-travel[2],travel[0]);
    for(let i=0;i<3;i++){
      const car=move(start,t,0,0,21*(i-1));
      box(car,20,12,11,t,0xffb31e,10,'block',...travel);
      box(plus(car,0,6.6),21,1.6,12,t,iron,12,'block',...travel);
      box(plus(car,0,-5.8),20,1,12,t,copper,12,'block',...travel);
      for(const side of [-1,1]){
        box(move(car,t,side*5.55,-3),20,.76,.36,t,light,12,'block',...travel);
      }
    }
    collapse(0);
  }
}
