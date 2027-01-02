// Shared generator for offline Sequence and streamed local-space cells.
// World growth owns trunks, taproots and collision. A crown only owns dressing.
import {wovenPlan,growthFrame} from './woven.js';
import recipe from '../../data/canopy.json' with {type:'json'};
import { Joinery, tint, oak, ink } from './village-mesh.js';

export const canopyRules = recipe;
const {sin,cos,min,max}=Math;
const spiral = 2.39996323;

export function habitat(site) {
  const zone=recipe.tiers[site.j>=0?0:site.j>=-4?1:2];
  const density=zone.density*recipe.profileDensity[site.profile-1]*(.69+site.density*.36+site.moisture*.22);
  return {zone:zone.name,density,spread:zone.spread*(.92+site.light*.24),
    drape:zone.drape*(.51+site.moisture*.82),tile:(site.profile-1)%4};
}

// Material IDs 31..34 index the shared mipmapped epiphyte sheet. The bottom
// edge stays fixed under wind/contact. Do not infer UVs from altitude.
export function spray(out,base,angle,length,rise,width,tile,tone,roll=0) {
  const [x,y,z]=base, dx=cos(angle), dz=sin(angle);
  const tx=x+dx*length, ty=y+rise, tz=z+dz*length;
  // Turn each blade about its own midrib. UV=0 is still the socket.
  const h=Math.hypot(length,rise)||1, tilted=sin(roll)*width*.5;
  const sx=-dz*width*.5*cos(roll)-dx*rise/h*tilted;
  const sz=dx*width*.5*cos(roll)-dz*rise/h*tilted, sy=length/h*tilted;
  const mark=out.used;
  out.quad([x-sx,y-sy,z-sz],[tx-sx,ty-sy,tz-sz],[tx+sx,ty+sy,tz+sz],[x+sx,y+sy,z+sz],[0,0,31+tile,tone]);
  for(let i=mark;i<out.used;i+=10){
    const j=(i-mark)/10;
    out.data[i+6]=Number(j===2||j>=4);
    out.data[i+7]=Number(j===1||j===2||j===4);
  }
}

// Six lobes share a closed core so coverage survives minification of the leaves.
export function tuft(out,at,r,angle,tile,light,detail=1,paint=[0,0,35,light]){
  const [x,y,z]=at;
  if(r<.1)return;
  const p=[x,y+r*.44,z],q=[x,y-r*.28,z],ring=[];
  for(let i=0;i<6;i++){
    const a=angle+i*Math.PI/3;
    const scale=r*(.85+.12*sin(a*4+angle));
    ring.push([x+scale*cos(a),y+.084*r*sin(a*2),z+scale*sin(a)]);
  }
  for(let i=0;i<6;i++){
    const u=ring[i],v=ring[(i+1)%6];
    out.tri(p,v,u,paint); out.tri(q,u,v,paint);
  }
  for(let i=0;i<detail;i++){
    const a=angle+i*spiral,k=.71+.23*sin(a*3.4);
    const down=i%3===0;
    spray(out,[x+.36*r*cos(a),y+r*(down?-.05:.14),z+.36*r*sin(a)],a,
      r*k,r*(down?-.62:.54+.22*cos(a*4)),r*1.12,(tile+i)%4,light*(down?.75:1.16));
  }
}

export function pendant(out,root,a,length,tile){
  let prior=root;
  for(let i=1;i<=3;i++){
    const tip=[root[0]+length*.05*sin(a+i),root[1]-length*i/3,root[2]+length*.045*cos(i+a)];
    out.rod(prior,tip,min(.08,length*.012),tint(0x435d32,7),3,.025);
    spray(out,prior,a+i*1.85,length*.14,-length*.5,min(1.56,length*.31),(tile+i)%4,.76);
    prior=tip;
  }
}

// A bounded branch plan. Child attachments and IDs are taken from growStand,
// never re-rolled by camera distance, worker ordering or a change of LOD.
export function planCanopy(site,stand,detail=true){
  const climate=habitat(site);
  const buds=[],roots=[];
  for(const t of stand.trees){
    if(t.generation) roots.push({id:t.id,parent:t.parentId,pocket:t.pocketId,host:t.hostId,
      at:t.path[0].slice(0,3),generation:t.generation});
    if(t.role==='fallen'||(t.generation&&stand.cohort&&(t.seed%100)/100<stand.cohort.decline*.75))continue;
    for(const axis of [t,...t.branches]){
      if(axis!==t && (axis.joint==='graft'||!['bough','fork','leader'].includes(axis.role)))continue;
      const [x,y,z]=axis.path.at(-1);
      // Preserve through routes, the walking cross and the shaft void.
      const clearance=min(Math.abs(x),Math.abs(z))-7.6;
      const well=site.well;
      const gap=well?Math.hypot(site.x+x-well.x,site.z+z-well.z)-well.radius-2:Infinity;
      const scale=t.generation?min(3.1,Math.abs(t.path.at(-1)[1]-t.path[0][1])*.28):axis===t?13:8.4;
      const r=min(clearance*.59,gap*.59,scale*climate.spread);
      if(r<.32)continue;
      const a=(t.seed%370)*.11+x*.37+z*.47;
      buds.push({id:axis.id,tree:t.id,at:[x,y,z],r,a,leader:axis===t,
        tile:(climate.tile+Math.floor(Math.abs(a)))%4,shade:.68+.26*site.light+.12*sin(a),
        hanging:axis!==t && cos(a*2)>.46 && site.moisture>.27});
    }
  }
  const crown={site:site.id,profile:site.profile,climate,roots,buds};
  if(detail&&site.config?.living)crown.weave=wovenPlan(site,stand,crown);
  return crown;
}

// One reproducible spray scaffold per bud. A mid-distance crown keeps the
// same ribs and the first two leaves of each whorl. Nothing floats in a hull.
function growCrown(m,b,climate,lod) {
  const {at,r,a,shade,tile}=b;
  const count=max(5,min(9,Math.round(7*climate.density)+(b.leader?1:0)));
  const stem=tint(0x695336,7);
  for(let i=0;i<count;i++){
    const f=a+spiral*i;
    const reach=r*(.57+.19*cos(3.7*f));
    const slope=(i%3===0?-.34:.23)+.23*sin(f*2);
    const joint=[at[0]+cos(f)*reach,at[1]+r*slope,at[2]+sin(f)*reach];
    const radius=min(.11,.025*r);
    m.rod(at,joint,radius,stem,3,radius*.28);
    for(let j=0;j<(lod?2:3);j++){
      const t=[1,.48,.73][j];
      const origin=joint.map((v,k)=>at[k]+(v-at[k])*t);
      const phase=f+j*spiral;
      const leaves=lod?2:6;
      for(let k=0;k<leaves;k++){
        const turn=phase+k*spiral;
        const span=min(k<3?2.7:1.84,r*(.36+.19*cos(turn)**2));
        const rise=span*(.66*sin(turn*1.4)+slope*.64);
        spray(m,origin,turn,span,rise,min(1.56,span*(.74+.27*sin(phase)**2)),
          (tile+i+k+j)%4,shade*(.82+.14*cos(turn)+.15*t),1.23*sin(turn*2.12));
      }
    }
  }
  if(!lod&&b.hanging)pendant(m,at,a,min(8,r*climate.drape),tile);
}

export function canopyMesh(plan,lod){
  if(!Number.isInteger(lod)||lod<0||lod>2)throw RangeError('Expected canopy level 0..2');
  const m=new Joinery(256);
  const {climate}=plan;
  const lattice=growthFrame(plan.weave,lod);
  if(lattice.length){
    m.reserve(lattice.length);
    m.data.set(lattice);m.used=lattice.length;
  }
  for(const b of plan.buds){
    if(lod===2 && !b.leader)continue;
    if(lod===2)tuft(m,b.at,b.r*.86,b.a,b.tile,b.shade,0);
    else growCrown(m,b,climate,lod);
  }
  return m.finish();
}

// The upper market guilds grow their shade on timber trellises. All supports
// stay against the shop frontage, outside the centre walk and bridge axes.
export function marketGarden(m,seed,lod){
  const phase=(seed%97)*.17;
  if(lod===2)return;
  for(const sign of [-1,1]){
    for(let i=0;i<6;i++){
      const z=(i<3?-1:1)*(3.8+3.9*(i%3));
      const x=sign*(5.05+.24*sin(z+phase)),h=5.2+1.2*cos(z*.4+phase);
      const foot=[x,0,z],top=[x,h,z];
      m.rod(foot,top,.11,ink,5,.085);
      m.rod([x,h-1.6,z],[x-sign*1.7,h,z],.083,oak,4,.065);
      const tip=[x-sign*(1.8+.85*cos(z)),h+.4,z+.4];
      m.rod(top,tip,.12,oak,4,.068);
      tuft(m,tip,1.8+sin(z)*.53,z,2,.9,lod?2:12);
      if(!lod){
        pendant(m,tip,phase+z,1.3+.55*cos(z),1);
        for(let j=0;j<6;j++)spray(m,foot,phase+j*spiral,.48+.4*cos(j)**2,.47+.54*sin(j)**2,1.1,j%3,.94);
      }
    }
  }
}
