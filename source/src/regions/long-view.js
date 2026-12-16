import { profiles } from './atlas.js';
import { ecology, rimSkeleton, shaft, spacing } from './ecology.js';
import { sweep, crown } from './cavern-mesh.js';
import { Joinery, tint, sin, cos, tau } from './village-mesh.js';
import { noise3 } from './spatial-noise.js';
import { canopyGarden } from './epiphytes.js';

const vine=tint(0x244e39,27);
export function rimMesh(seed,well,level,lod){
  const m=new Joinery(2048),row=rimSkeleton(well).rows[level];
  const stride=[1,2,4][lod];
  row.paths.forEach((path,n)=>sweep(m,path.filter((_,k)=>k%stride===0),n*2.4,[11,7,5][lod]));
  for(const [x,y,z,r,i] of row.foliage){
    const e=ecology(seed,x,y,z,profiles);
    const phase=2.4*i+level;
    const base=e.color.map((v,n)=>v*(n===1?.98:.78));
    const leaf=(gain)=>[base[0]*gain,base[1]*gain,30,base[2]*gain];
    const d=Math.hypot(x-well.x,z-well.z);
    const width=Math.min(r,(d-well.radius-2)*.67);
    const start=m.used;
    crown(m,x,y,z,width,leaf(.78),phase);
    for(let n=0;n<[9,5,2][lod];n++){
      const a=phase+n*2.4,b=width*(.46+.24*cos(n));
      const h=y+width*(.24+.27*sin(a*2.3));
      const u=x+cos(a)*b,v=z+sin(a)*b;
      crown(m,u,h,v,width*(.27+.21*(.5+.5*cos(n*1.73))),leaf(.96+.24*sin(n*4+i)),a);
      if(lod<2&&n%2===0){
        const length=width*(1.24+.87*sin(a)+.8*e.climate[1]);
        for(let j=-1;j<=1;j++){
          const l=length*(.68+.28*sin(a+j*1.4));
          const tip=[u+width*(.08+j*.071),h-l,v-width*.04];
          m.rod([u+width*.07*j,h,v],tip,width*.024,vine,3,.072);
          if(!lod&&j) crown(m,tip[0],tip[1]+l*.25,tip[2],width*.069,leaf(.82),a+j);
        }
      }
    }
    // Grow along the rim and out into the forest. Keep the inward
    // support plane fixed so even the smallest flight shaft stays open.
    if(level===0){
      const nx=(x-well.x)/d,nz=(z-well.z)/d;
      const scale=2.15+.55*e.climate[4];
      for(let k=start;k<m.used;k+=10){
        const a=m.data,dx=a[k]-x,dz=a[k+2]-z;
        const tangent=(dz*nx-dx*nz)*(scale-1);
        const radial=Math.max(0,dx*nx+dz*nz)*1.45;
        a[k]+=nx*radial-nz*tangent;
        a[k+2]+=nz*radial+nx*tangent;
        const u=a[k+3],v=a[k+5],t=(v*nx-u*nz)/scale;
        const q=(u*nx+v*nz)/(radial>0?2.45:1);
        const len=Math.hypot(q,t,a[k+4])||1;
        a[k+3]=(nx*q-nz*t)/len;a[k+4]/=len;a[k+5]=(nz*q+nx*t)/len;
      }
    }
  }
  return m.finish();
}

// Distance only selects which anchors survive. Their geometry never depends
// on the mesh pitch, camera origin or which neighbouring tiles are resident.
export function ridgeAt(seed,x,z){
  const u=x/2600,v=z/2600;
  const bend=noise3(seed+51,u,0,v);
  const fold=noise3(seed+120,u*.67+bend*.38,0,v*1.48);
  const ridge=Math.pow(1-Math.min(1,Math.abs(fold)*1.6),3);
  const phase=noise3(seed,x/97,0,z/97)*tau;
  const rank=x%3840===0&&z%3840===0?2:x%960===0&&z%960===0?1:0;
  const {color,climate}=ecology(seed,x,96,z,profiles);
  const [wind,moisture,,,density]=climate;
  const width=[151,204,274][rank]*(.75+.32*density+.13*sin(phase));
  const height=72+ridge*(315+62*rank)+bend*115+rank*45+sin(phase)*74;
  return {x:x+sin(phase)*54,z:z+cos(phase)*58,height,width,phase,rank,color,wind,moisture,density};
}

export function skylinePatch(seed,pitch,i,k,origin){
  const m=new Joinery(1800);
  for(let dx=0;dx<4;dx++)for(let dz=0;dz<4;dz++){
    const h=ridgeAt(seed,(4*i+dx)*pitch,(4*k+dz)*pitch);
    const {width:w,phase:f,rank,color,wind,moisture,density}=h;
    const x=h.x-origin[0],y=h.height-origin[1],z=h.z-origin[2];
    const bark=[.056,.141,38,.132];
    const leaf=g=>[color[0]*.65*g,color[1]*.85*g,38,color[2]*.77*g];
    const heart=[x,y-.31*w,z];
    let prev=heart;
    for(let j=1;j<=3;j++){
      const t=f+j*1.42;
      const p=[x+w*.56*sin(t),y-.31*w-j*(260+w*.12),z+w*.51*cos(t)];
      m.rod(prev,p,w*(.098+j*.032),bark,4,w*(.15+j*.032));
      prev=p;
    }
    // Lobes share a bent leader and a windward shoulder. The emergent
    // crowns at the two coarser spacings stay present in the finer tiles.
    const arms=3+rank;
    for(let n=0;n<arms;n++){
      const t=f+n*2.4;
      const r=w*(.94+density*.46+.12*sin(t));
      const q=[x+w*(.57*cos(t)+.36*(wind-.45)),y+w*(.22*sin(t*3)+.12*n*wind),z+w*.55*sin(t)];
      m.rod(heart,q,w*.105,bark,3,w*.047);
      const shade=leaf(.78+.26*sin(3*t));
      const top=[q[0]+r*.24*cos(t),q[1]+r*(.14+.23*(1-density)),q[2]+r*.25*sin(t)];
      const base=[q[0],q[1]-r*.2,q[2]];
      const edge=j=>{
        const angle=t+j*tau/8;
        const reach=r*(.98+.22*sin(3*angle+f));
        return [q[0]+reach*cos(angle),q[1]+.18*r*sin(5*angle),q[2]+reach*sin(angle)];
      };
      let left=edge(0);
      for(let j=1;j<=8;j++){
        const right=edge(j);
        m.tri(top,left,right,shade);
        m.tri(base,right,left,bark);
        left=right;
      }
      if(rank===2){
        crown(m,...top,r*(.42+.21*moisture),leaf(1.13),t);

      }
    }
  }
  return m.finish();
}
export function longView(config){
  let cache=new Map(),anchor;
  return function draw(p,origin,frustum,regions,wood,plants){
    if(anchor!==origin){cache.clear();anchor=origin;}
    const next=new Map();
    let bytes=0;
    function submit(id,make,queue=wood){
      let record=cache.get(id);
      if(!record){record={data:make()};bytes+=record.data.byteLength;}
      next.set(id,record);regions.set(id,record);queue.push(id);
    }
    const sx=Math.round(p.x/spacing),sz=Math.round((p.z+2016)/spacing);
    for(let i=sx-1;i<=sx+1;i++)for(let k=sz-1;k<=sz+1;k++){
      const well=shaft(config.seed,i,k);
      const distance=Math.hypot(p.x-well.x,p.z-well.z);
      const range=Math.max(0,distance-well.radius);
      if(range>2650 || p.y<well.bottom-540)continue;
      const rows=rimSkeleton(well).rows;
      for(let j=0;j<rows.length;j++){
        const row=rows[j],h=row.top-100;
        if(!frustum.visible(well.x-frustum.x,h-frustum.y,well.z-frustum.z,well.radius+365,465))continue;
        const score=Math.hypot(range,Math.max(0,Math.abs(p.y-h)-170));
        const lod=score<265?0:score<880?1:2;
        const id='rim/'+well.id+'/'+j+'/'+lod;
        submit(id,()=>{
          const data=rimMesh(config.seed,well,j,lod);
          for(let l=0;l<data.length;l+=10)for(let b=0;b<3;b++)data[l+b]-=origin[b];
          return data;
        });
        if(!lod){
          submit('fronds/'+id,()=>{
            const data=regions.get(id).data.slice();
            for(let l=0;l<data.length;l+=10)for(let b=0;b<3;b++)data[l+b]+=origin[b];
            const leaves=canopyGarden(data,well.seed,j+20,lod);
            for(let l=0;l<leaves.length;l+=10)for(let b=0;b<3;b++)leaves[l+b]-=origin[b];
            return leaves;
          },plants);
        }
      }
    }
    if(p.y>-520){
      // World-aligned quadtrees, with nested replacement instead of three
      // overlapping horizons. Signed indices keep the pattern across zero.
      const tile=(pitch,i,k)=>{
        const size=4*pitch,x=(i+.5)*size-p.x,z=(k+.5)*size-p.z;
        const d=Math.hypot(Math.max(0,Math.abs(x)-size/2),Math.max(0,Math.abs(z)-size/2));
        if(d>22700+940 || !frustum.visible(x,-500-p.y,z,size*.5+940,1840))return;
        if(pitch>240 && d<pitch*1.66){
          for(let n=0;n<16;n++)tile(pitch/4,4*i+(n&3),4*k+(n>>2));
          return;
        }
        submit('horizon/'+pitch+'/'+i+'/'+k,()=>skylinePatch(config.seed,pitch,i,k,origin));
      };
      const a=Math.floor(p.x/15360),b=Math.floor(p.z/15360);
      for(let x=a-2;x<=a+2;x++)for(let z=b-2;z<=b+2;z++)tile(3840,x,z);
    }
    cache=next;
    return bytes;
  };
}
