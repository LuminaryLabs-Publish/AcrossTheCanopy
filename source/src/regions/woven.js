// Small, deterministic growth records in the same site-local metres as wood.
// No mesh, timer, camera or worker state participates in the simulation.
import {Joinery,tint} from './village-mesh.js';
import policy from '../../data/canopy.json' with {type:'json'};

const {cos,sin,min,max,hypot}=Math,turn=2.39996323;
const unit=x=>min(1,max(0,x));
const distance=(p,q)=>hypot(p[0]-q[0],p[1]-q[1],p[2]-q[2]);
const offset=([x,y,z],a,r,h)=>[x+cos(a)*r,y+h,z+sin(a)*r];
const mid=(p,q,t)=>p.slice(0,3).map((v,i)=>v+(q[i]-v)*t);
const bark=tint(0x57402a,7),vine=tint(0x47482a,7);
const rules=policy.weave;

// Two reserved through lanes per cell, plus the shared well envelope. Bound
// the entire horizontal extent, including overhangs and sway.
export function room(site,p){
  const well=site.well;
  return min(Math.abs(p[0])-7.6,Math.abs(p[2])-7.6,
    well?hypot(site.x+p[0]-well.x,site.z+p[2]-well.z)-well.radius-2:Infinity);
}

export function wovenPlan(site,stand,crown){
  const h=site.history??{}, climate=crown.climate;
  const beds=[],fans=[],links=[];
  const stems=new Map(),occupied=new Set();
  const hostTrees=new Map();
  for(const tree of stand.trees){
    hostTrees.set(tree.id,tree);
    for(const b of [tree,...tree.branches])stems.set(b.id,b);
    if(tree.pocketId)occupied.add(tree.pocketId);
  }
  let stored=0,decayed=0,packed=0;
  for(const pocket of stand.pockets??[]){
    const host=stems.get(pocket.branchId),tree=hostTrees.get(pocket.treeId);
    if(!host||!tree||tree.generation>0)continue;
    const at=pocket.position;
    const j=host.path.findIndex(p=>distance(p,at)<1e-5);
    if(j<0)throw Error('Unseated biomass '+pocket.id);
    const wood=host.path[j][3],limit=room(site,at);
    if(limit<.65||wood<.28)continue;
    const dead=tree.role==='fallen';
    const rot=unit(tree.rot||0), water=unit(.62*pocket.water+.38*(h.water??site.moisture));
    const soil=unit(.54*pocket.soil+.28*(h.nutrient??.35)+.18*(h.buried??0));
    const age=unit((tree.age+stand.day)/440);
    // Relative load units match the site's existing soil pocket ledger.
    // Retain a share of historical litter and mineralise the rest in place.
    const spare=max(0,pocket.capacity-pocket.load);
    const input=min(spare*.55,pocket.area*(soil+.3)*(age+.4)*(dead?1.5+rot:.51));
    if(input<.018)continue;
    const recycled=input*unit(.12+rot*.33+water*.24+.13*(h.heat??.3));
    const load=input-recycled;
    const compression=unit(.48*(h.compact??.32)+.27*age+.25*load/(1+load));
    const size=min(5.6,limit*.44,wood*1.84,.76+Math.sqrt(load)*1.22);
    if(size<.26)continue;
    const depth=min(size*.57,.18+Math.sqrt(load)*.52)*(1-.57*compression);
    const next=host.path[min(host.path.length-1,j+1)];
    const yaw=Math.atan2(next[2]-at[2],next[0]-at[0]);
    const pos=offset(at,yaw,0,min(wood*.83,size*1.15));
    const top=offset(pos,yaw,0,depth*.72);
    const vigor=unit(soil*.37+water*.26+.22*pocket.light+.15*recycled/input);
    const sprout=!occupied.has(pocket.id)&&vigor>.36&&size>.46&&spare>input+.01;
    const tip=sprout?offset(top,yaw+turn,size*.38,size*(.59+1.28*vigor)):null;
    stored+=load;decayed+=recycled;packed+=input;
    beds.push({id:pocket.id,host:host.id,tree:tree.id,at,pos,top,tip,yaw,size,depth,load,input,
      water,vigor,dead,rot,compression});
  }
  // Crown reach is independent of the selected LOD. The whorls compete
  // for light. Neighboring outer leaves may interleave, but stems never float.
  const buckets=new Map();
  for(const b of crown.buds){
    if(b.r<.53)continue;
    const bin=b.at.map(x=>Math.floor(x/12)).join('/');
    const count=buckets.get(bin)??0;
    buckets.set(bin,count+1);
    const vigor=unit(.30*climate.density+.28*site.moisture+.19*site.light+
      .17*(h.nutrient??.5)+.1*cos(b.a)-.037*min(4,count));
    const n=b.r<2?3:min(rules.spokes,5+Math.round(vigor*4)+(b.leader?1:0));
    const fan={id:b.id,tree:b.tree,at:b.at,r:b.r,spokes:[]};
    for(let i=0;i<n;i++){
      const a=b.a+turn*i+.27*sin(b.a+i*7);
      const ratio=.42+.33*(.5+.5*cos(a*3.7));
      const dy=b.r*(.32*sin(a*1.9)-.16+(b.leader?.13:0));
      const tip=offset(b.at,a,b.r*ratio,dy);
      const bend=offset(mid(b.at,tip,.5),a+1.57,b.r*.083,.115*b.r);
      const size=min(4.2,b.r*(.34+.19*vigor+.08*sin(a)),room(site,tip)*.64);
      const drag=unit(.56*vigor+.44*(h.water??site.moisture));
      const drop=sin(a*4.72)>.57&&drag>.27&&b.r>1.5?
        min(rules.maxDrop,b.r*(.51+1.92*drag)*(.76+.32*cos(a))):0;
      fan.spokes.push({a,bend,tip,size,drop,shade:b.shade*(.74+.3*vigor+.13*sin(a))});
    }
    fans.push(fan);
  }
  // A runner can only land on a second bearing, on the same side of both
  // flight lanes. Soft runners sag. Dense organic mats require touching beds.
  const used=new Set();
  for(const a of beds){
    if(used.has(a.id))continue;
    let best,nearest=Infinity;
    for(const b of beds){
      if(a===b||used.has(b.id)||a.at[0]*b.at[0]<=0||a.at[2]*b.at[2]<=0)continue;
      const d=distance(a.top,b.top);
      if(d<.6||d>min(26,4.8*(a.size+b.size))||Math.abs(a.top[1]-b.top[1])>d*.78)continue;
      const score=d*(a.tree!==b.tree?.58:1);
      if(score<nearest){best=b;nearest=score;}
    }
    if(!best)continue;
    used.add(a.id);used.add(best.id);
    const p=a.top,q=best.top,d=distance(p,q),mat=d<=(a.size+best.size)*.96;
    const middle=mid(p,q,.5);
    middle[1]-=d*(mat?.07:.21);
    const width=min(mat?.38:.078,min(a.size,best.size)*.22,room(site,middle)*.3);
    if(min(room(site,p),room(site,q),room(site,middle))<(mat?2.1:1.9))continue;
    if(width>.02)links.push({from:a.id,to:best.id,p,q,middle,mat,width});
  }
  // Exchange runners only between reachable tips. Keep both endpoints in
  // the same cell so unloading a neighbour cannot strand half a bridge.
  const joined=new Set();
  for(const a of fans){
    if(joined.has(a.id)||a.r<1)continue;
    let best,score=Infinity;
    for(const b of fans){
      if(b===a||b.r<1||joined.has(b.id)||a.at[0]*b.at[0]<=0||a.at[2]*b.at[2]<=0||
         distance(a.at,b.at)>a.r+b.r+20)continue;
      for(const s of a.spokes)for(const t of b.spokes){
        const d=distance(s.tip,t.tip),cost=d*(a.tree===b.tree?1:.51);
        if(d<.9||d>Math.min(22,5+a.r+b.r)||cost>=score||Math.abs(s.tip[1]-t.tip[1])>.79*d)continue;
        const p=s.tip,q=t.tip,middle=mid(p,q,.5);
        middle[1]-=d*(.16+.15*site.moisture);
        const margin=Math.min(room(site,p),room(site,q),room(site,middle));
        if(margin<1.9||room(site,mid(p,q,.25))<2||room(site,mid(p,q,.75))<2)continue;
        score=cost;
        best={from:a.id,to:b.id,p,q,middle,mat:false,braid:true,across:a.tree!==b.tree,width:.052};
      }
    }
    if(best){
      joined.add(a.id);joined.add(best.to);links.push(best);
    }
  }
  const density=unit((fans.length*1.6+beds.length*2+stored*.14)/310);
  return {beds,fans,links,stored,decayed,packed,density,shelter:1-.38*density};
}

// An irregular shelf is compressed on top of the host rather than stacked
// as a floating disk. Its lower lip penetrates the supporting wood.
function shelf(m,b,skin,lod){
  const {pos,depth,size,yaw}=b, n=lod?6:10;
  const bottom=offset(pos,yaw,0,-depth),cap=offset(pos,yaw,0,depth);
  const rim=[];
  for(let i=0;i<n;i++){
    const a=i*2*Math.PI/n,k=size*(.86+.11*sin(3*a+yaw));
    rim.push(offset(offset(pos,yaw,k*cos(a),depth*.17*sin(3*a)),yaw+1.5708,k*.81*sin(a),0));
  }
  const soil=tint(b.dead?0x503828:0x62442c,7);
  const moss=tint(b.water>.53?0x54672e:0x80724a,8);
  for(let j=0;j<n;j++){
    m.tri(cap,rim[(j+1)%n],rim[j],skin&&j%4!==1?moss:soil);
    m.tri(bottom,rim[j],rim[(j+1)%n],soil);
  }
  if(b.tip)m.rod(b.top,b.tip,size*.069,bark,lod?3:5,size*.018);
  if(!lod&&size>.55){
    // Broken wood caught in the bearing. Keep both ends buried in its rim.
    m.rod(mid(b.top,rim[1],.87),mid(b.top,rim[6],.84),depth*.28,soil,4,depth*.19,true);
    if(skin&&b.water>.31)for(const j of [2,3,4]){
      const p=mid(pos,rim[j],.88),q=offset(p,yaw+j*.58,size*.21,depth*.07);
      m.rod(p,q,.115*size,tint(j%2?0xb19b66:0x9c7244,8),5,size*.054,true);
    }
  }
}

export function growthFrame(w,lod,skin=true){
  const m=new Joinery(256);
  if(!w||lod===2)return m.finish();
  for(const b of w.beds)shelf(m,b,skin,lod);
  for(const f of w.fans){
    const root=min(.098,.016*f.r);
    for(const s of f.spokes){
      m.rod(f.at,s.bend,root,bark,3,root*.64);
      m.rod(s.bend,s.tip,root*.64,bark,3,root*.19);
      if(s.drop)m.rod(s.tip,offset(s.tip,s.a,0,-s.drop),min(.047,root),vine,3,.011);
    }
  }
  return m.finish();
}

export function connectedFrame(w,lod){
  const m=new Joinery(64);
  if(!w||lod===2)return m.finish();
  for(const b of w.links){
    const paint=b.mat?tint(0x634b31,7):vine;
    m.rod(b.p,b.middle,b.width,paint,4,b.width*.75);
    m.rod(b.middle,b.q,b.width*.75,paint,4,b.width);
  }
  return m.finish();
}

export function inspectWeave(site,stand,w){
  const sockets=new Map(stand.pockets.map(p=>[p.id,p]));
  const ids=new Map(w.beds.map(b=>[b.id,b]));
  if(ids.size!==w.beds.length||Math.abs(w.packed-w.stored-w.decayed)>1e-6)
    throw Error('Biomass balance failed');
  for(const b of w.beds){
    const p=sockets.get(b.id);
    if(!p||p.branchId!==b.host||distance(p.position,b.at)>1e-6||p.load+b.input>p.capacity+1e-6||
      !(b.depth>0&&b.load>0&&b.load<=b.input&&room(site,b.pos)>b.size))throw Error('Unsupported biomass '+b.id);
  }
  let curtains=0,tips=0;
  for(const f of w.fans)for(const s of f.spokes){
    if(!(room(site,s.tip)>s.size&&room(site,s.bend)>0&&s.size>0))throw Error('Occupied passage '+f.id);
    if(s.drop)curtains++;
    tips++;
  }
  const tipsById=new Map(w.fans.map(f=>[f.id,f.spokes]));
  for(const l of w.links){
    const touches=(id,p)=>l.braid?tipsById.get(id)?.some(s=>distance(s.tip,p)<1e-6):
      ids.has(id)&&distance(ids.get(id).top,p)<1e-6;
    if(!touches(l.from,l.p)||!touches(l.to,l.q)||room(site,l.middle)<l.width)throw Error('Broken runner');
  }
  return {beds:w.beds.length,dead:w.beds.filter(b=>b.dead).length,sprouts:w.beds.filter(b=>b.tip).length,
    stored:w.stored,recycled:w.decayed,spokes:tips,curtains,links:w.links.length,
    bridges:w.links.filter(v=>v.across).length,mats:w.links.filter(v=>v.mat).length,density:w.density,shelter:w.shelter};
}

// Typed attachment stream: local anchor, size, azimuth, irradiance, archetype.
// Each leaf instance has a real supporting axis. The packed buffer survives
// origin changes and only its view-relative translation changes each frame.
export function growthSlots(w,connected=true){
  if(!w)return new Float32Array();
  const a=[];
  function add(p,r,yaw,light,type){
    if(r>.11)a.push(p[0],p[1],p[2],min(4.2,r),yaw,light*(.5+.5*w.shelter),type);
  }
  for(const b of w.beds){
    add(b.top,b.size*.76,b.yaw,.74+b.water*.32,2);
    if(b.tip)add(b.tip,b.size*.78,b.yaw+turn,.83+.35*b.vigor,0);
    for(const side of [-1,1]){
      const edge=offset(b.pos,b.yaw+1.57,side*.68*b.size,-.07*b.depth);
      add(edge,.61*b.size,b.yaw+side,.69+.32*b.water,1);
    }
  }
  for(const f of w.fans){
    for(const s of f.spokes){
      add(s.tip,s.size,s.a,s.shade,0);
      add(s.bend,s.size*.83,s.a+turn,s.shade*.91,2);
      if(s.drop){
        // The vertical load-bearing strand is retained through LOD switches.
        const n=min(7,Math.ceil(s.drop/2.6));
        for(let j=0;j<n;j++){
          const p=offset(s.tip,0,0,-s.drop*j/n);
          add(p,min(s.size*.8,s.drop/n*1.35),s.a+turn*j,s.shade*(.88-.23*j/n),1);
        }
      }
    }
  }
  if(connected)for(const l of w.links){
    const yaw=Math.atan2(l.q[2]-l.p[2],l.q[0]-l.p[0]);
    const n=Math.ceil(distance(l.p,l.q)/3);
    for(let j=1;j<2*n;j++){
      const p=j<=n?mid(l.p,l.middle,j/n):mid(l.middle,l.q,j/n-1);
      add(p,l.mat?1.4:1.14,yaw+turn*j,.91,l.mat?2:1);
    }
  }
  return new Float32Array(a);
}
