// A section is addressed by its owning tree and axis, never by its draw order.
// Sockets live in site metres. The structural path remains the collider at all LODs.
import {canopyRules,spray} from './dense.js';
import { Joinery, tint } from './village-mesh.js';
import { placeCell } from './cell.js';
import {between,cross,difference,unit,offset} from './timber-wood.js';

const detail=canopyRules.detail;

const hash = id => {
  let n = 2166136261;
  for (let i = 0; i < id.length; i++) n = Math.imul(n ^ id.charCodeAt(i), 16777619);
  return n >>> 0;
};
export function blueprint(site, stand) {
  const sections = [];
  for (const tree of stand.trees) {
    for (const axis of [tree, ...tree.branches]) {
      const path = axis.path;
      const role = tree === axis ? 'trunk' : axis.role;
      // Overlap exactly one control point. No independent jitter on either side.
      for (let i = 0; i < path.length - 1; i += 4) {
        const end = Math.min(i + 4, path.length - 1);
        const points = path.slice(i, end + 1);
        const center = [0,1,2].map(k=>points.reduce((sum,p)=>sum+p[k],0)/points.length);
        const radius = Math.max(...points.map(([x,y,z,r])=>Math.hypot(x-center[0],y-center[1],z-center[2])+r));
        const id = (axis.id.startsWith(site.id+'/')?axis.id:site.id+'/'+axis.id)+'/span/'+i;
        sections.push({id, tree:tree.id, role, seed:hash(site.seed+'/'+id), points, center, radius,
          crown:end===path.length-1 && !['root','runner','graft'].includes(role) && tree.role!=='fallen'});
      }
    }
  }
  return {site:site.id, sections};
}

export function selectSection(section, eye, prior = -1, zoom = 1, result = {}) {
  const [x,y,z] = section.center;
  const distance = Math.max(0, Math.hypot(x-eye[0],y-eye[1],z-eye[2])-section.radius)/zoom;
  const limits = detail.levels;
  result.distance=distance;
  result.level=4;
  for(let i=0;i<limits.length;i++){
    if(distance < limits[i]*(prior<0 ? 1 : prior<=i ? 1.14 : .93)){
      result.level=i;
      break;
    }
  }
  return result;
}

// Orient each socket across its local wood axis, including horizontal limbs.
function socket(p,q,t,angle,depth){
  const along=unit(difference(q,p));
  const side=unit(cross(along,Math.abs(along[1])>.9?[0,0,1]:[0,1,0]));
  const normal=offset(side.map(v=>v*Math.cos(angle)),cross(side,along),Math.sin(angle));
  const center=between(p,q,t);
  return offset(center,normal,center[3]*depth);
}

// Detail is additive to the continuous wood and crown shell. A coarser selection
// always keeps a prefix of the same fronds. Tip vertices share a physical stem.
export function sectionMesh(section, level) {
  if (!Number.isInteger(level)||level<0||level>4) throw RangeError('Invalid section detail');
  const out = new Joinery(96);
  const {points,seed,crown,role} = section;
  const count = detail.sprays[level];
  // Moss breaks into overlapping hummocks with both ends inside the bark.
  if(level<=2&&role!=='twig'){
    for(let i=0;i<points.length-1;i++){
      const p=points[i],q=points[i+1];
      const a=seed*.037+i*2.4;
      const width=Math.min(.31,(p[3]+q[3])*.074);
      const center=socket(p,q,.44,a,.976);
      const moss=tint(i%2?0x485926:0x53642b,8);
      out.rod(socket(p,q,.09,a-.18,.71),center,width*.21,moss,4,width);
      out.rod(center,socket(p,q,.88,a+.24,.70),width,moss,4,width*.11);
    }
  }
  const twig = tint(0x66432b,7);
  for(let i=0;i<count;i++){
    const angle=seed*.011+i*2.399963;
    const along = (i*.618+seed/4294967296)%1;
    const u=along*(points.length-1),j=Math.floor(u);
    const p=points[j],q=points[j+1];
    const c=Math.cos(angle),s=Math.sin(angle);
    const trailing = role==='root'||i%5===0;
    const d = trailing ? -1 : 1;
    const base=socket(p,q,u-j,angle,.68);
    const length=(crown?.76:.45)*(.68+.48*along);
    const [x,y,z]=socket(p,q,u-j,angle,1.08);
    const tip=[x+c*length,y+d*length*.51,z+s*length];
    out.rod(base,tip,.025,twig,3,.009);
    spray(out,tip,angle,length*1.22,d*length*.84,length*1.25,(i+seed)%4,.96);
    for (const sign of [-1,1]) {
      const end=[tip[0]+(c-sign*s*.48)*length,tip[1]+d*(.32+along*.39)*length,tip[2]+(s+sign*c*.48)*length];
      const w=length*.23;
      const p=(a,k)=>[a[0]-s*k*w,a[1],a[2]+c*k*w];
      const start=out.used;
      out.quad(p(tip,-1),p(end,-1),p(end,1),p(tip,1),[0,0,1,.82]);
      for(let j=start;j<out.used;j+=10){
        const u=out.data[j+1];
        const top=Math.abs(u-end[1])<Math.abs(u-tip[1]);
        const root=top?end:tip;
        out.data[j+6]=(out.data[j]-root[0])*(-s)+(out.data[j+2]-root[2])*c>0?1:0;
        out.data[j+7]=Number(top);
        // Reserved shade range identifies two-sided, cutout detail cards.
        out.data[j+9]=1.5+i*.01;
      }
    }
  }
  return out.finish();
}

// Preview both the direct sweep and a banked, wind-corrected arrival.
// Keep the current neighborhood first when a fast turn changes the queue.
export const sectionLead=latencyMs=>Math.min(detail.leadMax,detail.leadMin+Math.max(0,latencyMs)*.001);
export function forecast(eye,latencyMs,wind){
  if(!eye.gliding)return [];
  const eta=sectionLead(latencyMs);
  const turn=Math.max(-.8,Math.min(.8,(eye.bank||0)*eta));
  const c=Math.cos(turn),s=Math.sin(turn);
  const {vx=0,vy=0,vz=0}=eye;
  const offsets=[[vx*eta,vy*eta,vz*eta]];
  if(turn||wind)offsets.push([(vx*c-vz*s+(wind?.x||0))*eta,
    (vy+(wind?.y||0))*eta,(vz*c+vx*s+(wind?.z||0))*eta]);
  return offsets;
}

export function sectionStream(cells) {
  let active=new Map(), plans=new Map(), previousOrigin,arrival;
  return {
    // Precompute only the known landing's immutable branch plan. Visibility
    // and actual detail requests still use the pilot's current camera.
    prepare(site,day,stand){
      arrival={key:site.id+'@'+day,plan:blueprint(site,stand)};
    },
    update(near,terrain,day,origin,eye,zoom,regions,ids,allowance,latencyMs=150,wind) {
      const offsets=forecast(eye,latencyMs,wind);
      if(previousOrigin!==origin)active.clear();
      previousOrigin=origin;
      const wanted=[], current=new Map(), visiblePick={}, futurePick={};
      const counts=[0,0,0,0,0];
      for(const {site,distance} of near){
        if(distance>145||!regions.has(site.id))continue;
        const key=site.id+'@'+day;
        const plan=plans.get(key)??(arrival?.key===key?arrival.plan:
          blueprint(site,terrain.terrain(site,day).stand));
        if(arrival?.key===key)arrival=null;
        current.set(key,plan);
        const camera=[eye.x-site.x,eye.y-site.y,eye.z-site.z];
        const future=offsets.map(v=>v.map((n,i)=>camera[i]+n));
        for(const section of plan.sections){
          const old=active.get(section.id);
          const pick=selectSection(section,camera,old?.level,zoom,visiblePick);
          for(const target of future){
            const ahead=selectSection(section,target,old?.level,zoom,futurePick);
            pick.level=Math.min(pick.level,ahead.level);
            pick.distance=Math.min(pick.distance,ahead.distance+4);
          }
          counts[pick.level]++;
          if(pick.level<3)wanted.push({...pick,section,site,old:old?.day===day?old:null});
        }
      }
      plans=current;
      const next=new Map();
      let bytes=0,builds=0;
      wanted.sort((a,b)=>a.distance-b.distance||a.section.id.localeCompare(b.section.id));
      const ranked=wanted.slice(0,detail.maxSections);
      const capacity=Math.min(detail.maxBuilds,Math.max(0,Math.floor(allowance/detail.bytes)));
      const requests=[];
      for(const item of ranked){
        if(requests.length===capacity)break;
        if(item.old?.level===item.level)continue;
        const {section,level}=item;
        item.key=section.id+'@'+day+'/'+level;
        requests.push({key:item.key,section,level});
      }
      const received=cells?.details(requests);
      for(const {section,site,level,old,key} of ranked){
        let entry=old;
        if(key && (!received || received.has(key))){
          const local=received?received.get(key):sectionMesh(section,level);
          if(local.byteLength>detail.bytes||bytes+local.byteLength>allowance)
            throw RangeError('Section upload exceeds reserved bytes');
          const data=placeCell([local],site.x-origin[0],site.y-origin[1],site.z-origin[2]);
          entry={level,day,data};
          bytes+=data.byteLength;
          builds++;
        }
        if(!entry)continue;
        next.set(section.id,entry);
        regions.set(section.id,entry);
        ids.push(section.id);
      }
      active=next;
      return {distance:wanted[0]?.distance??Infinity,counts,bytes,builds,resident:active.size,worker:!!received,forecast:offsets.length,waiting:requests.length-builds};
    }
  };
}
