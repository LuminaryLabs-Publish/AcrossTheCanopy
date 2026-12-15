import {growthPhase} from './regrowth.js';
// The survey forest is batched by height. Each parent throws smaller
// lateral branches and hanging roots into the layer below it.
import {strata,station} from './survey.js';
import sap from './sap.json' with {type:'json'};
const tau=2*Math.PI,{sin,cos}=Math;
const brass=[.96,.62,9,.21], cord=[.26,.18,8,.13], lamp=[1,.74,11,.25], mint=[.24,1,11,.81];
function batch(){
 const out=[];
 function tri(a,b,c,m){
  const [x,y,z]=b.map((v,i)=>v-a[i]),[d,e,f]=c.map((v,i)=>v-a[i]);
  const n=[y*f-z*e,z*d-x*f,x*e-y*d],l=Math.hypot(...n);
  if(l<.00001)return;
  if(m?.[2]===12){
   for(const p of [a,b,c])out.push(...p,p[0]-a[0],m[4],p[2]-a[2],m[0],m[1],12,m[3]);
   return;
  }
  for(const p of [a,b,c])out.push(...p,n[0]/l,n[1]/l,n[2]/l,...(m||[(p[0]+p[2])*.16,p[1]*.07,0,.83]));
 }
 function pipe(a,b,r,s,m,k=7){
  const [x,y,z]=b.map((v,i)=>v-a[i]),l=Math.hypot(x,y,z),h=Math.hypot(x,z);
  if(!l)return;
  const u=h?[z/h,0,-x/h]:[1,0,0],v=[y*u[2]/l,(z*u[0]-x*u[2])/l,-y*u[0]/l];
  const at=(p,t,w)=>p.map((q,i)=>q+w*(u[i]*cos(t)+v[i]*sin(t)));
  for(let i=0;i<k;i++){
   const t=i*tau/k,t1=(i+1)*tau/k;
   const A=at(a,t,r),B=at(a,t1,r),C=at(b,t1,s),D=at(b,t,s);
   tri(A,B,C,m);tri(A,C,D,m);
  }
 }
 // Profile rings share normals. Attribute 13 uses normalized local xz and
 // a signed profile coordinate: the lower half contains the radial gills.
 function bonnet(x,y,z,r,seed,n=15){
  const at=(i,[radius,height,nx,ny,profile])=>{
   const angle=tau*i/n,a=cos(angle),b=sin(angle);
   const scallop=sin(5*angle+seed)+.46*cos(3*angle-seed);
   const width=r*radius*(1+.056*scallop+.073*sin(2*angle+seed));
   const lift=r*(height+radius*(.041*scallop+.095*sin(angle+seed)));
   return [x+a*width,y+lift,z+b*width,a*nx,ny,b*nx,a*radius,b*radius,13,profile];
  };
  const dome=.49+.15*cos(seed);
  const rings=[[0,dome,0,1,1],[.44,dome*.87,.38,.92,.81],[.79,.17,.66,.75,.51],
    [.98,.046,.85,.53,.17],[1,-.048,.97,-.2,0],[.91,-.104,.32,-.95,-.17],
    [.38,-.22,.21,-.98,-.84],[0,-.32,0,-1,-1]];
  const strips=rings.map(ring=>Array.from({length:n},(_,i)=>at(i,ring)));
  for(let j=1;j<strips.length;j++)for(let i=0;i<n;i++){
    const k=(i+1)%n,a=strips[j-1],b=strips[j];
    if(j>1)out.push(...a[i],...a[k],...b[i]);
    if(j<strips.length-1)out.push(...b[i],...a[k],...b[k]);
  }
 }
 // Bulging base, a leaning mid-stem and an irregular fluted veil.
 function stipe(base,tip,r,seed,n=8){
  const at=(t,w)=>{
   const bend=r*sin(t*Math.PI);
   return Array.from({length:n},(_,i)=>{
    const a=tau*i/n,dx=cos(a),dz=sin(a);
    const width=r*w*(1+.084*cos(3*a+seed));
    return [base[0]+t*(tip[0]-base[0])+bend*sin(seed)+dx*width,
      base[1]+t*(tip[1]-base[1])+r*.12*sin(a*3)*w,
      base[2]+t*(tip[2]-base[2])+bend*cos(seed)+dz*width,dx,.12,dz,a,t,14,seed];
   });
  };
  let start=at(-.02,1.48);
  for(const [t,w] of [[.13,1.1],[.36,.81],[.59,.63],[.69,1.01],[.74,.55],[.89,.5],[1,.83]]){
   const end=at(t,w);
   for(let i=0;i<n;i++){
    const k=(i+1)%n;
    out.push(...start[i],...end[i],...start[k],...end[i],...end[k],...start[k]);
   }
   start=end;
  }
 }
 function cap(x,y,z,r,id){
  if(id>=5&&r<4.4){bonnet(x,y,z,r,x*.81+z*.45,11);return;}
  const n=24, point=(i,f,h)=>{
    const t=i*tau/n, d=r*f*(1+.035*sin(t*7+id)+.03*cos(t*3));
    return [x+d*cos(t),y+h*r,z+d*sin(t)];
  };
  const skin=[[.84,.67,8,.34],[.51,.66,8,.27],[.73,.46,8,.26],[.54,.29,8,.15],[.35,.56,8,.29],[.45,.32,8,.18],[.61,.38,8,.73],[.43,.29,8,.23],[.31,.33,8,.55]][id];
  for(let i=0;i<n;i++){
    const a=point(i,1,0),b=point(i+1,1,0),c=point(i+1,1.04,-.09),d=point(i,1.04,-.09);
    tri([x,y,z],b,a,[skin[0],skin[1],12,skin[3],r]);
    const lip=id>=5?[.43,.72,8,.66]:[.87,.65,8,.29];
    tri(a,b,c,lip);tri(a,c,d,lip);
    tri(c,d,[x,y-r*.52,z],i%2?[.8,.48,8,.33]:[.62,.37,8,.3]);
  }
 }
 return {tri,pipe,cap,bonnet,stipe,mesh:()=>new Float32Array(out)};
}
function branches(pipe,p,a,l,r,n,root=false){
 const q=[p[0]+l*cos(a),p[1]+l*(root?-.8:.31+.17*cos(a*3)),p[2]+l*sin(a)];
 pipe(p,q,r,r*.6,null,n+4);
 if(n>0)for(const side of [-1,1])branches(pipe,q,a+.71*side,l*(.6+side*.1),r*.57,n-1,root);
 else if(root)pipe(q,[q[0]+1,q[1]-l*2.3,q[2]],r*.7,.035,null,4);
}
function oldGrowth(){
 const {pipe:emit,mesh}=batch();
 // Keep the occupied corridor clear, including the trailing camera.
 const pipe=(a,b,r,s,...rest)=>{
  const radius=Math.max(r,s);
  for(let j=0;j<=24;j++){
   const x=a[0]+(b[0]-a[0])*j/24,z=a[2]+(b[2]-a[2])*j/24;
   if(Math.abs(x+40)<radius+4.2&&z>28-radius&&z<79+radius)return;
   if(x>-84-radius&&x<-44+radius&&Math.abs(z-56)<radius+12)return;
  }
  emit(a,b,r,s,...rest);
 };
 for(let i=0;i<23;i++){
  const a=2.4*i,r=i<3?18:68+i*3;
  const x=-40+r*cos(a),z=31+r*sin(a),top=195-17*(i%9);
  for(let j=0;j<12;j++){
   const at=k=>[x+3*sin(a+k),top-43*k,z+4*cos(k*.8+a)];
   pipe(at(j+1),at(j),2+j*.58,1.52+j*.58,null,9);
   branches(pipe,at(j),a+j*1.8,9+i%8,2,1,j%4===3);
  }
 }
 // Hollow columns grow around a fire scar, with a gap for the walkway.
 for(let i=0;i<14;i++){
  const t=i*tau/14;
  if(sin(t)>.81)continue;
  const at=k=>[-40+11*cos(t+k*.04),-96+k*24,33+11*sin(t+k*.04)];
  for(let j=0;j<7;j++){
   pipe(at(j),at(j+1),3.42-j*.23,3.2-j*.23,null,8);
   if(j===6||j===1)branches(pipe,at(j+1),t,12,2.1,3,j===1);
  }
 }
 pipe([-108,-88,17],[28,-94,54],7.6,4.1,null,16);
 for(let i=0;i<9;i++)branches(pipe,[-95+13*i,-87,21+3.5*i],i*.83,11,1.9,3);
 for(const x of [-43,-37])emit([x,-350,68],[x,205,68],.09,.09,brass);
 for(let i=0;i<6;i++)branches(pipe,[32,-41,-40],i,39,7,3,true);
 return mesh();
}
// The cracked shell of the shaft supports a suspended garden. Keep all
// tendrils outside the three-metre sightline to the bell.
function gardens({pipe,tri},b){
 const {id,y}=b,humid=id>=4,deep=id>=6;
 const leaf=deep?[.18,.54,8,.56]:humid?[.19,.47,8,.24]:[.51,.64,8,.18];
 const mid=deep?[.18,.72,8,.64]:[.43,.68,8,.24];
 const shoot=[.18,.32,8,.16];
 for(const side of [-1,1]){
  for(const z of [31,48]){
   const branch=i=>[-40+side*(11-i),y+(z===31?3.68:6.35)+Math.sin(i*.91+id)+i*.54,z+Math.cos(i*1.5+id)];
   for(let i=0;i<7;i++){
    const a=branch(i),r=.61-.072*i;
    pipe(a,branch(i+1),r,r-.068,null,6);
    const n=3+(i+id)%5;
    const at=j=>[a[0]+.19*sin(j*1.83),a[1]-.68*j,a[2]+.22*cos(j+id)];
    for(let j=0;j<n;j++){
     const p=at(j),q=at(j+1);
     pipe(p,q,.036,.029,shoot,3);
     for(const d of [-1,1]){
      const length=.82+.48*cos(j*4+i*1.5);
      const tip=[p[0]+d*length,p[1]-.44,p[2]+.5*sin(j+i)];
      const spine=[p[0]+d*length*.51,p[1]+.06,p[2]];
      for(const sign of [-1,1]){
       const edge=[spine[0],spine[1]-.16,spine[2]+sign*.21];
       tri(p,edge,spine,sign>0?leaf:mid);tri(spine,edge,tip,sign>0?leaf:mid);
      }
     }
    }
    if(i%2===0){
     const a=at(n),v=h=>[a[0],a[1]-h,a[2]];
     pipe(a,v(.25),.035,.135,deep?mint:lamp,5);
     pipe(v(.25),v(.5),.135,.013,deep?mint:lamp,5);
    }
   }
  }
  // Sling cables run from the standing trunk to the bridge anchors.
  const point=k=>[-40+side*(2.15+1.23*k),y+.9+.13*k*k,39-.86*k];
  for(let k=0;k<7;k++){
   pipe(point(k),point(k+1),.067,.067,cord,5);
   if(k>0){
    const a=point(k),d=[a[0],y-.07,a[2]];
    pipe(a,d,.041,.041,brass,4);
   }
  }
 }
}
function stop(b){
 const form=batch(),{tri,cap,pipe,mesh}=form,{y,id}=b;
 gardens(form,b);
 westTrail(form,b);
 outpost(form,b,-44.5,y,29.5,1.36);
 for(const z of [33,56]){
  cap(-40,y,z,8.15,id);
  dress(form,b,z);
  pipe([-45,y-1,z],[-56,y-25,z-8],2.2,5);
 }
 for(let j=0;j<13;j++){
  const z=39+j*.79,a=[-42.1,y,z],d=[-37.9,y,z],e=[-37.9,y,z+.77],f=[-42.1,y,z+.77];
  const wood=[.78,.48,7,.24];
  for(const v of [a,d,e,f])v[1]+=.032;
  tri(a,f,e,wood);tri(a,e,d,wood);
  if(j%3===0)for(const x of [-42.1,-37.9]){
   pipe([x,y-.42,z],[x,y+1,z],.12,.08,cord);
   pipe([x,y+1,z],[x,y+1.22,z],.13,.04,lamp);
  }
 }
 for(const x of [-42.1,-37.9])for(const h of [-.18,.91])
  pipe([x,y+h,39],[x,y+h,50],.12,.12,brass);
 for(let i=0;i<(id===6?24:id>4?10:3);i++){
  const a=i*2.4,r=11+i%4*2;
  const shelf=[-40+r*cos(a),y-i*1.76-2,33+r*sin(a)];
  if(Math.abs(shelf[0]+40)<5+i%5&&shelf[2]>32)continue;
  cap(...shelf,2+i%5,id);
  pipe(shelf,[-40+8*cos(a),y-3,33+8*sin(a)],.7,1.6);
 }
 // Brackets on the hollow wall stagger the shadows behind the bell.
 for(let k=0;k<11;k++){
  const theta=k*.267-1.32,d=7.8+.35*sin(k),x=-40+sin(theta)*d,z=33-cos(theta)*d;
  const h=y+2.3+2.25*sin(k*1.38)+k*.24;
  cap(x,h,z,.76+.67*cos(k*2.5)+.37,id);
  for(let j=0;j<3;j++){
   const p=[x+.25*j,h,z+.32],q=[x+.38*j,h+.56+.3*sin(k+j),z+.43];
   pipe(p,q,.058,.035,cord,4);
   pipe(q,[q[0],q[1]+.13,q[2]],.105,.023,id>=5?mint:lamp,5);
  }
 }
 // Survey hoop and suspended pendulum
 for(let j=0;j<24;j++){
  const at=i=>[-40+1.8*cos(i*tau/24),y+2+1.8*sin(i*tau/24),32];
  pipe(at(j),at(j+1),.11,.11,j%3?brass:lamp);
 }
 for(const x of [-41.8,-38.2])pipe([x,y,32],[x,y+2,32],.27,.12,brass);
 pipe([-40,y+3.8,32],[-40,y+2.3,32],.042,.042,brass);
 pipe([-40,y+2.4,32],[-40,y+1.78,32],.2,.36,brass,16);
 pipe([-40,y+1.78,32],[-40,y+1.55,32],.36,.61,brass,16);
 pipe([-40,y+1.55,32],[-40,y+1.47,32],.61,.63,lamp,16);
 pipe([-40,y+1.47,32],[-40,y+1.42,32],.63,.14,cord,16);
 pipe([-40,y+1.55,32],[-40,y+1.23,32],.08,.13,brass);
 pipe([-40,y+1.23,32],[-40,y+1.16,32],.13,.02,lamp);
 for(const d of [-1,1]){
   pipe([-40+2.32*d,y,32],[-40+1.62*d,y+2.7,32],.16,.078,cord);
   pipe([-40+2.32*d,y,32],[-40+2.32*d,y+.4,32],.36,.21,brass);
 }
 return mesh();
}
// The far side of the bell has two broken trunks. Young limbs reach
// across the gap, fuse, fall between the trunks and carry fruiting caps.
// The lift, footway and west spur all lie outside this changing space.
export function scarGrove(b,stage){
 const {pipe,cap,mesh}=batch(),y=b.y-3;
 const anchor=[-27,y,27],second=[-19,y+1,21];
 const tip=(side,t)=>[side?-19-4*t:-27+4*t,y+.7+12*t,side?21+3*t:27-3*t];
 const bark=[.4,.28,0,.69],cut=[.81,.62,8,.47];
 for(const [j,a] of [anchor,second].entries()){
   const h=a[1],base=[a[0]+1,h-24,a[2]-2];
   pipe(base,a,2.9,1.67,null,10);
   pipe(a,[a[0],h+.09,a[2]],1.7,.03,cut,10);
   for(let n=0;n<4;n++){
     const t=n*1.57+b.id*.67;
     const end=[a[0]+3*cos(t),h-6-n,a[2]+3*sin(t)];
     pipe([a[0],h-.7,a[2]],end,.6,.26,bark);
     pipe(end,[base[0]+cos(t),base[1],base[2]+sin(t)],.27,.63,null);
   }
   if(stage<2){
     const extent=stage===1?1:.43;
     for(let n=0;n<5;n++){
       const at=k=>{
         const point=tip(j,k*extent/5);
         point[0]+=.75*sin(k*1.25+j*3);
         point[2]+=.8*cos(k*1.25+j*3);
         return point;
       };
       pipe(n?at(n):a,at(n+1),1.06-.1*n,.97-.1*n,null,8);
       if(n%2===0){
         const twig=at(n+1),az=n+b.id+Math.PI*j;
         branches(pipe,twig,az,2.15,.32,1);
         const fruit=[twig[0]+1.8*cos(az),twig[1]+.8,twig[2]+1.8*sin(az)];
         cap(...fruit,stage===1?1.25:.69,b.id);
       }
     }
   }
 }
 if(stage===1){
   const crown=tip(0,1);
   pipe(crown,[crown[0]+.12,crown[1]+2,crown[2]],1.65,.93,null,9);
   for(let i=0;i<5;i++)branches(pipe,crown,i*tau/5,4.2,.6,2);
   cap(crown[0],crown[1]+2,crown[2],2.7,b.id);
 }else if(stage>=2){
   const a=[-29,y+1.42,28],d=[-16,y+2.17,19];
   pipe(a,d,1.35,.76,null,10);
   for(let i=0;i<7;i++){
     const t=(i+.5)/7,x=a[0]+13*t,z=a[2]-9*t;
     pipe([x,y+1.5,z],[x+.56,y+3.7-i*.11,z+1],.37,.08,cut,6);
     if(stage===3)cap(x+.43,y+3.65-i*.11,z+1,1.02+.6*sin(i*2.4),6);
   }
 }
 return mesh();
}
export function prepareGrowth(map,move,combine){
 // Stream trunk segments in vertical bands. Keep long cables resident.
 const cells=new Map(),forest=oldGrowth();
 for(let i=0;i<forest.length;i+=30){
  const ys=[forest[i+1],forest[i+11],forest[i+21]];
  const key=Math.max(...ys)-Math.min(...ys)>70?'cable':Math.floor((ys[0]+ys[1]+ys[2])/144);
  if(!cells.has(key))cells.set(key,[]);
  cells.get(key).push(...forest.subarray(i,i+30));
 }
 for(const [key,data] of cells)map.set('elder'+key,new Float32Array(data));

 for(const b of strata){
  for(let stage=0;stage<4;stage++)map.set('scar'+b.id+'-'+stage,scarGrove(b,stage));
  const young=[];
  for(const x of [-46,-34])young.push(move(new Float32Array(sap),x,b.y-.22,33,b.id+x,1.45+.36*(b.id%3)));
  map.set('layer'+b.id,combine([stop(b),...young]));
  const {pipe,mesh}=batch();
  // The relit signal hangs in an open brass cage above the bell.
  const top=(h,u=0)=>[-40+u,b.y+h,32];
  pipe(top(3.8),top(16),.053,.022,mint);
  for(const d of [-1,1]){
   pipe(top(3.8),top(4.74,d*.63),.082,.052,brass);
   pipe(top(4.74,d*.63),top(5.74),.052,.082,brass);
  }
  for(const [h,r] of [[4.72,.25],[6,.15],[6.92,.1],[7.65,.07]]){
   pipe(top(h-r*2),top(h),.012,r,mint);
   pipe(top(h),top(h+r*2),r,.012,mint);
   pipe(top(h-.027),top(h+.027),r+.039,r+.039,brass);
  }
  map.set('awake'+b.id,mesh());
  const signal=batch(),[x,y,z]=station(b,b.spur.length+4);
  signal.pipe([x,y,z],[x,y+12,z],.17,.05,lamp);
  map.set('relay'+b.id,signal.mesh());
 }
 return [...cells.keys()];
}
export function life(s,t,visible,keys){
 const {pipe,tri,mesh}=batch(),p=s.p;
 for(const key of keys)if(key==='cable'||Math.abs(p.y-key*48-24)<125)visible.push('elder'+key);
 for(const b of strata)if(Math.abs(p.y-b.y)<52&&Math.hypot(p.x+40,p.z-44)<110){
  visible.push('layer'+b.id,'scar'+b.id+'-'+growthPhase(s.day,b.id));
  if(s.records.includes(b.id))visible.push('awake'+b.id);
  if(s.relays.includes(b.id))visible.push('relay'+b.id);
 }
 if(s.car){
  // A 2.4 m survey carriage with an open boardwalk entry.
  const at=(r,i,h)=>[p.x+r*cos(i*tau/24),p.y+h,p.z+r*sin(i*tau/24)];
  const iron=[.20,.25,9,.26],lit=p.y<0?mint:lamp;
  const elm=[.55,.31,7,.15],honey=[.74,.48,7,.24];
  for(let i=0;i<24;i++){
   // Radial timber slats, brass seams and a raised double lip.
   const a=at(.38,i+.035,0),b=at(.38,i+.965,0);
   const c=at(2.31,i+.035,0),d=at(2.31,i+.965,0);
   const wood=i%3===1?honey:elm;
   tri(a,b,c,wood);tri(b,d,c,wood);
   pipe(at(2.33,i,.014),at(2.33,i+1,.014),.042,.042,brass,4);
   pipe(at(2.36,i,-.34),at(2.36,i+1,-.34),.028,.028,brass,4);
   if(i%3===0){
    pipe(at(2.38,i,-.38),at(2.38,i,-.015),.066,.066,iron,5);
    pipe(at(2.38,i,-.17),at(2.40,i,-.17),.044,.038,brass,5);
   }
   pipe(at(2.373,i,-.225),at(2.373,i+1,-.225),.027,.027,lit,4);
   if(i>=15&&i<21)continue;
   pipe(at(2.30,i,.74),at(2.30,i+1,.74),.058,.058,elm,6);
   pipe(at(2.30,i,.36),at(2.30,i+1,.36),.022,.022,brass,4);
   if(i%2===0){
    pipe(at(2.30,i,0),at(2.30,i,.75),.062,.046,iron,5);
    pipe(at(2.30,i,.62),at(2.30,i,.715),.068,.068,brass,5);
   }
  }
  pipe(at(0,0,-.43),at(0,0,-.018),2.21,2.36,iron,24);
  pipe(at(0,0,-.018),at(0,0,-.0181),2.35,0,cord,24);
  pipe(at(0,0,.003),at(0,0,.0031),.412,0,brass,16);
  pipe(at(0,0,.005),at(0,0,.0051),.343,0,iron,16);
  for(const i of [3,9,15,21]){
   const cable=h=>at(2.12,i,h);
   pipe(cable(0),cable(30),.037,.037,cord,5);
   pipe(cable(.005),cable(.72),.125,.078,iron,6);
   pipe(cable(.08),cable(.17),.131,.125,brass,6);
   pipe(cable(.66),cable(.81),.135,.096,brass,6);
   pipe(cable(.8),cable(1.02),.08,.07,lit,6);
   pipe(cable(1.02),cable(1.12),.123,.052,iron,6);
   pipe(cable(1.13),cable(1.22),.061,.055,brass,5);
   pipe(cable(.69),at(2.30,i,.73),.051,.044,brass,5);
  }
 }
 const deep=p.y<7,wet=p.y<72&&p.y>4&&sin(t*.075)>.42;
 for(let i=0;i<(wet?240:105);i++){
  const wrap=n=>n-36*Math.floor(n/36)-18;
  const x=p.x+wrap(i*13.73+t*.67-p.x),y=p.y+wrap(i*9.237-t*(wet?16:.4)-p.y),z=p.z+wrap(i*11.18-p.z);
  tri([x,y,z],[x+.042,y,z+.026],[x+.034,y+(wet?.61:.07),z],wet?[.72,.85,8,.92]:deep?mint:lamp);
 }
 // Pollinators orbit the nearest fruit or the relit survey gardens.
 const b=strata.find(b=>Math.abs(b.y-p.y)<17&&p.x<-25);
 const flowering=b&&growthPhase(s.day,b.id)===3;
 const count=(b&&s.records.includes(b.id)?18:8)+(flowering?9:0);
 for(let i=0;i<count;i++){
  const a=i*2.4+t*(.38+(i%4)*.077),r=4+i%6;
  const fruit=flowering&&i>=count-9;
  const x=(fruit?-23:b?-40:6)+r*cos(a),y=(b?.y??38)+(fruit?1:4)+sin(a*3)+i*.17,z=(fruit?24:b?33:49)+r*sin(a);
  const q=[x,y,z];
  const body=(f,w,h)=>[x+f*sin(a)+w*cos(a),y+h,z-f*cos(a)+w*sin(a)];
  const flap=sin(t*9+i);
  pipe(body(-.19,0,0),body(.31,0,0),.056,.011,cord,4);
  for(const side of [-1,1]){
    const tip=body(.15,side*.56,.39*flap),elbow=body(-.13,side*.26,.11*flap);
    tri(q,elbow,tip,deep?mint:lamp);
    tri(q,tip,body(.21,side*.26,.24*flap),deep?[.19,.51,8,.72]:[.81,.32,8,.07]);
    tri(q,body(.21,side*.26,.24*flap),body(.36,side*.34,.33*flap),deep?mint:lamp);
  }
 }

 return mesh();
}

// The outposts repeat the engineering motif of the settlements they feed.
function outpost(batch,b,x,y,z,scale){
 const {pipe,tri,cap}=batch;
 const V=(a,h,d)=>[x+a*scale,y+h*scale,z+d*scale];
 const pole=(a,c,r,m=brass,s=r)=>pipe(V(...a),V(...c),r*scale,s*scale,m);
 const sail=(a,c,d,m)=>tri(V(...a),V(...c),V(...d),m);
 const cloth=[[1,.83,8,.51],[.35,.72,8,.55],[.85,.28,8,.17],[.66,.38,9,.15],[.13,.52,8,.58],[.51,.72,8,.21],[.96,.43,8,.56],[.76,.49,8,.25],[.24,.42,8,.72]][b.id];
 const wheel=(h,r,n)=>{
  const point=i=>[r*cos(tau*i/n),h+r*sin(tau*i/n),0];
  for(let i=0;i<n;i++){
   pole(point(i),point(i+1),.09);
   if(i%2===0)pole([0,h,0],point(i),.07,cord);
  }
 };
 switch(b.id){
  case 0: // Solar fan
   pole([0,0,0],[0,4,0],.21);
   for(let j=0;j<12;j++){
    const v=a=>[2.8*cos(a),4+2.8*sin(a),-.8];
    sail([0,4,0],v(j*tau/12),v((j+.86)*tau/12),j%2?cloth:brass);
   }
   wheel(4,1.25,16);break;
  case 1:
   pole([0,0,0],[0,9,0],.19,cord);
   for(const d of [-1,1])for(let i=0;i<3;i++){
    const h=8-i*2;
    pole([0,h,0],[d*3,h-.5,0],.07);
    sail([0,h,0],[d*3,h-.5,0],[0,h-2,.8],i%2?cloth:[.99,.89,8,.72]);
   }
   break;
  case 2:
   for(const d of [-2,2]){
    pole([d,0,0],[d,6,0],.19,cord);
    pole([d,5,0],[0,7,0],.13);
    sail([d,5,1],[0,7,0],[d,5,-1],cloth);
   }
   for(let j=1;j<5;j++)for(const d of [-2,2])pole([d,j+.3,0],[0,j,0],.19,cloth);
   break;
  case 3:
   pole([0,0,0],[0,4,0],.37,cord);wheel(3.4,3,20);wheel(3.4,2.6,20);wheel(3.4,.8,10);break;
  case 4:
   pole([0,0,0],[0,3,0],.32,cord);
   for(let j=0;j<4;j++)pole([0,1+j,0],[0,1.8+j,0],.84,cloth,2.4-j*.35);
   break;
  case 5:
   for(const d of [-1,1]){
    pole([d*2,0,0],[0,5,0],1,null,.64);
    branches(pipe,V(0,5,0),d*1.9,3*scale,.68*scale,3);
   }
   break;
  case 6:
   for(let j=0;j<7;j++){
    const a=j*2.4,h=2+j*.68;
    const tip=V(cos(a),h,sin(a));
    batch.stipe(V(cos(a)*2,0,sin(a)*2),tip,.31*scale,a,11);
    batch.bonnet(...tip,(.94+.22*cos(a))*scale,a,20);
   }
   break;
  case 7:
   pole([-3,0,-1],[3,5,1],.78,null);
   wheel(2.4,1.56,12);
   for(let j=0;j<4;j++)pole([j-1,2+j*.84,0],[j-1,0,0],.04,cord);
   break;
  case 8:
   for(const d of [-1,1]){
    pole([0,0,0],[d*2,6,0],.22,cord);
    pole([d*2,6,0],[0,7,0],.09);
   }
   for(let j=0;j<5;j++)pole([0,j+2,0],[0,j+2.8,0],1.4-j*.25,j%2?mint:cloth,.33);
 }
}
function westTrail(batch,b){
 const {pipe,tri,cap}=batch,{length,width}=b.spur;
 const [x,y,z]=station(b,length+4);
 cap(x,y,z,4.5,b.id);
 pipe([x,y-1,z],[x-6,y-24,z-8],1.8,4);
 outpost(batch,b,x-2.3,y,z,.84);
 const side=(k,d)=>{const p=station(b,k);p[2]+=width*d;return p;};
 for(let j=7;j<length+2;j++){
  const a=side(j,-1),c=side(j,1),d=side(j+1,1),f=side(j+1,-1);
  const wood=[.55+.06*(j%3),.36,7,.21];
  tri(a,c,d,wood);tri(d,f,a,wood);
  if(j%4===0)for(const p of [a,c]){
   const [x,y,z]=p;
   pipe(p,[x,y+.8,z],.1,.06,cord);
   pipe([x,y+.8,z],[x,y+1.06,z],.13,.07,mint);
  }
  const down=([x,y,z])=>[x,y-.32,z];
  pipe(down(station(b,j)),down(station(b,j+1)),.52,.52,null,5);
 }
}

// A brass inlay traces the lift landing. Cleats, guide collars, saddle
// braces and the hung canopy attach to the same cable as the moving cage.
function dress(batch,b,z){
 const {pipe,tri}=batch;
 const {id,y}=b,dock=z===56;
 const pos=(x,h,d)=>[-40+x,y+h,z+d];
 const accent=[[.93,.49,8,.18],[.16,.61,8,.54],[.76,.21,8,.17],[.41,.23,9,.16],[.2,.56,8,.66],[.52,.68,8,.22],[.85,.31,8,.52],[.61,.32,8,.17],[.19,.39,8,.65]][id];
 const arc=(i,r,h)=>pos(r*cos(i*tau/36),h,r*sin(i*tau/36));
 for(let i=0;i<36;i++){
  for(const r of [2.36,2.58]){
   const a=arc(i,r,.025),c=arc(i+1,r,.025),d=arc(i,r+.074,.025),e=arc(i+1,r+.074,.025);
   tri(a,c,d,brass);tri(c,d,e,brass);
  }
  if(i%3===0)tri(arc(i-.22,2.34,.026),arc(i+.22,2.34,.026),arc(i,2,.026),lamp);
  const a=(i+.5)*tau/36;
  if(Math.abs(cos(a))<.42||dock&&cos(a)<-.82)continue;
  pipe(arc(i,7.2,.75),arc(i+1,7.2,.75),.055,.055,cord,4);
  if(i%2===0){
   pipe(arc(i,7.2,-.25),arc(i,7.2,.92),.12,.082,brass,5);
   pipe(arc(i,7.2,.9),arc(i,7.2,1.04),.12,.06,id>4?mint:lamp,5);
  }
 }
 for(const side of [-1,1]){
  if(dock){
   const at=(h,d=0)=>pos(side*3,h,d);
   pipe(at(1.32),at(5,12),.042,.042,cord);
   for(const [h,r,w,m] of [[0,.62,.49,cord],[.22,.51,.51,brass],[.34,.42,.26,accent],[.79,.33,.32,brass],[1,.2,.2,lamp],[1.14,.24,.12,cord]]){
    pipe(at(h),at(h+.24+(h===.34?.25:0)),r,w,m,10);
   }
   for(const d of [-1,1])pipe(at(.73),at(0,d*.77),.09,.15,brass);
   const post=(h,k=0)=>pos(side*(3.35+k),h,-5.6);
   pipe(post(-.2),post(5),.21,.13,cord);
   pipe(post(0),post(.45),.4,.25,brass);
   pipe(post(3.82),post(4.09),.22,.22,brass);
   pipe(post(2.9),post(4.6,-1.48),.15,.08,brass);
   pipe(post(4.78),pos(0,4,-5.6),.083,.083,cord);
   for(let j=0;j<6;j++){
    const point=(n,h)=>pos(side*3.35*(1-n/6),4+.78*(1-n/6)+h,-5.6);
    tri(point(j,0),point(j+1,0),point(j+.5,j%2?-.47:-.8),j%2?accent:brass);
   }
   pipe(post(4.8),at(1.26),.044,.044,cord);
   pipe(post(4),post(3.33),.049,.049,brass);
   pipe(post(3.34),post(2.92),.22,.19,lamp);
   pipe(post(2.92),post(2.71),.24,.02,brass);
  }
  // Fan rosettes and fruiting bodies skirt the walking line.
  for(let j=0;j<6;j++){
   const x=side*(3.6+(j%3)*.94),d=(dock?-5.2:4.8)+(dock?1:-1)*Math.floor(j/3)*1.56;
   const h=.86+.43*sin(j*13+id)+.17*j;
   const base=pos(x,-.09,d);
   if(id>=5){
    const centre=pos(x+.13*sin(j),h,d+.12*cos(j));
    batch.stipe(base,centre,.153,j*1.14+id);
    batch.bonnet(...centre,.52+.097*sin(j*4),j*1.14+id);
   }
   for(let k=0;k<9;k++){
    const t=k*2.4+id;
    const tip=pos(x+cos(t)*.97,h*(.48+.34*cos(k)),d+sin(t)*.91);
    const v=n=>pos(x+.39*cos(t+n),h*.59,d+.39*sin(t+n));
    for(const n of [-.58,.58]){
     const leaf=n>0?[.24,.53,8,.31]:[.14,.41,8,.26];
     tri(base,v(0),v(n),leaf);tri(v(n),v(0),tip,leaf);
    }
   }
  }
 }
}
