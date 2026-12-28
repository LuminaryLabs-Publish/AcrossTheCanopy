import {planet} from '../living/planet.js';
import {growCrown} from './crown-growth.js';
import {structure,detailAt} from './structure.js';
import { profiles,siteAt,makeConfig,STEP } from './atlas.js';
import { ecology, rimSkeleton, shaft, spacing } from './ecology.js';
import { sweep } from './cavern-mesh.js';
import { Joinery, sin, cos, tau } from './village-mesh.js';

import { canopyGarden } from './epiphytes.js';

export function rimMesh(seed,well,level,lod,volume=true){
  const m=new Joinery(2048),row=rimSkeleton(well).rows[level];

  row.paths.forEach((path,n)=>{
    sweep(m,path,n*2.4,[11,7,5][lod]);
    // Root flutes follow the curved trunk and rejoin the same contact axis.
    if(lod===0 && path.length===17){
      for(const sign of [-1,1]){
        const flute=path.map(([x,y,z,r],k)=>{
          const a=Math.atan2(z-well.z,x-well.x)+sign*(1+.61*sin(k*.44+n));
          const reach=.87*r*sin(Math.PI*k/16);
          return [x+reach*cos(a),y,z+reach*sin(a),r*(.14+.09*cos(k*.74+n))];
        });
        sweep(m,flute.filter((_,k)=>k%2===0),n,4);
      }
    }
  });
  for(const [x,y,z,r,i] of row.foliage){
    const e=ecology(seed,x,y,z,profiles,volume);
    growCrown(m,well,[x,y,z,r,i],e,level,lod);
  }
  return m.finish();
}

// Distance only selects which anchors survive. Their geometry never depends
// on the mesh pitch, camera origin or which neighbouring tiles are resident.
function recipe(seed,volume){
  return makeConfig(seed,{version:2,cities:true,wilds:true,volumetric:volume});
}
export function ridgeAt(seed,x,z,volume=true,cfg=recipe(seed,volume)){
  const site=siteAt(cfg,Math.round(x/STEP),0,Math.round(z/STEP));
  const [tree]=structure(site);
  if(!tree)return null;
  const tip=tree.path.at(-1);
  return {site,tree,x:site.x+tip[0],height:site.y+tip[1],z:site.z+tip[2]};
}

// A tile is an aggregate of the same signed grove addresses across all
// pitches. Each triangular fan is a projection of a retained trunk bud.
export function skylinePatch(seed,pitch,i,k,origin,volume=true,cfg=recipe(seed,volume)){
  const m=new Joinery(1024);
  for(let dx=0;dx<4;dx++)for(let dz=0;dz<4;dz++){
    const anchor=ridgeAt(seed,(4*i+dx)*pitch,(4*k+dz)*pitch,volume,cfg);
    if(!anchor)continue;
    const {site:a,tree}=anchor;
    const point=p=>[a.x+p[0]-origin[0],a.y+p[1]-origin[1],a.z+p[2]-origin[2]];
    const bark=[.105,.142,38,.093];
    const color=[.12+.08*a.light,.22+.18*a.moisture,38,.13+.09*a.moisture];
    for(const path of [tree.path,...tree.branches.map(b=>b.path)]){
      let prev=path[0];
      for(const q of path.slice(1)){
      m.rod(point(prev),point(q),prev[3],bark,3,q[3]);
      prev=q;
      }
    }
    if(cfg.living){
      // The close cell ends just below its neighbours. At horizon scale
      // continue its exact lower socket into the same atmospheric depth as
      // the lower forest. All detail levels use the same world-space turns.
      const root=tree.path[0];
      let prev=root;
      for(let j=1;j<=5;j++){
        const arc=j*(.59+.18*a.moisture)+a.seed%61;
        const q=[root[0]+sin(arc)*j*12,root[1]-j*154,root[2]+cos(arc)*j*11,root[3]*(1+.12*j)];
        m.rod(point(prev),point(q),prev[3],bark,3,q[3]);
        if(j<4){
          const u=point([q[0]+68*cos(arc),q[1]+41,q[2]+68*sin(arc)]);
          m.rod(point(q),u,prev[3]*.6,bark,3,prev[3]*.25);
          const r=22+a.moisture*19;
          for(let k=0;k<4;k++){
            const edge=n=>[u[0]+r*cos(n*tau/4),u[1],u[2]+r*sin(n*tau/4)];
            m.tri([u[0],u[1]+r*.66,u[2]],edge(k),edge(k+1),color);
          }
        }
        prev=q;
      }
    }
    for(const {point:p,parent} of tree.buds){
      const [x,y,z]=point(p);
      const r=(8+7*a.density)*(a.well?1:2.45)*(parent.includes('/limb')?.76:1);
      const edge=n=>[x+r*cos(n*tau/5),y,z+r*sin(n*tau/5)];
      for(let n=0;n<5;n++){
        m.tri([x,y+.53*r,z],edge(n),edge(n+1),color);
        m.tri([x,y-.36*r,z],edge(n+1),edge(n),color);
      }
    }
  }
  return m.finish();
}

export function longView(config,cells){
  let cache=new Map(),anchor;
  // A camera turn can evict a horizon tile for only a few frames. Keep
  // recently hidden CPU data, without retaining GPU drawables or simulation.
  const dormant=new Map();
  let dormantBytes=0;
  return function draw(p,origin,frustum,regions,wood,plants,cards){
    const next=new Map();
    let bytes=0;
    if(anchor && anchor!==origin){
      dormant.clear();dormantBytes=0;
    }
    anchor=origin;
    function submit(id,make,queue=wood){
      let record=cache.get(id);
      if(!record&&dormant.has(id)){
        record=dormant.get(id);dormant.delete(id);dormantBytes-=record.data.byteLength;
      }
      // Only translate the portion of the previous view still being drawn.
      // Avoid touching a distant stand that was dropped on this same frame.
      if(record && record.origin!==origin){
        const data=record.data.slice(),prior=record.origin;
        for(let n=0;n<data.length;n+=10)for(let j=0;j<3;j++)data[n+j]+=prior[j]-origin[j];
        record={data,origin};bytes+=data.byteLength;
      }
      if(!record){record={data:make(),origin};bytes+=record.data.byteLength;}
      next.set(id,record);regions.set(id,record);queue.push(id);
    }
    const sx=Math.round(p.x/spacing),sz=Math.round((p.z-planet.skywells.offset)/spacing);
    for(let i=sx-1;i<=sx+1;i++)for(let k=sz-1;k<=sz+1;k++){
      const well=shaft(config.seed,i,k);
      const distance=Math.hypot(p.x-well.x,p.z-well.z);
      const range=Math.max(0,distance-well.radius);
      if(range>2650 || p.y<well.bottom-540)continue;
      const rows=rimSkeleton(well).rows;
      for(let j=0;j<rows.length;j++){
        const row=rows[j],h=row.top-100;
        if(!frustum.visible(well.x-frustum.x,h-frustum.y,well.z-frustum.z,well.radius+365,465))continue;
        const score=Math.hypot(range,Math.max(0,Math.abs(p.y-h)-170))/(frustum.zoom||1);
        const prefix='rim/'+well.id+'/'+j+'/';
        const lod=score<(cache.has(prefix+0)?289:265)?0:
          score<(cache.has(prefix+1)?924:880)?1:2;
        const id=prefix+lod;
        // Scatter before rebasing. Avoid copying a full near mesh and
        // restoring world-space positions just to place its plants.
        let fronds;
        const local=data=>{
          for(let l=0;l<data.length;l+=10){
            data[l]-=origin[0];data[l+1]-=origin[1];data[l+2]-=origin[2];
          }
          return data;
        };
        submit(id,()=>{
          const data=rimMesh(config.seed,well,j,lod,!!config.volumetric);
          if(!lod)fronds=local(canopyGarden(data,well.seed,j+20,lod,config.volumetric,well));
          return local(data);
        });
        if(!lod)submit('fronds/'+id,()=>fronds,plants);
      }
    }
    if(p.y>-520){
      const pending=[];
      // World-aligned quadtrees, with nested replacement instead of three
      // overlapping horizons. Signed indices keep the pattern across zero.
      const tile=(pitch,i,k)=>{
        const size=4*pitch,x=(i+.5)*size-p.x,z=(k+.5)*size-p.z;
        const d=Math.hypot(Math.max(0,Math.abs(x)-size/2),Math.max(0,Math.abs(z)-size/2));
        if(d>25000+940 || !frustum.visible(x,-500-p.y,z,size*.5+940,1840))return;
        if(pitch>240 && detailAt(d/(frustum.zoom||1))<(pitch===3840?9:7)){
          for(let n=0;n<16;n++)tile(pitch/4,4*i+(n&3),4*k+(n>>2));
          return;
        }
        const id='horizon/'+pitch+'/'+i+'/'+k;
        const range=Math.hypot(x,z);
        pending.push({range,id,pitch,i,k});
      };
      const a=Math.floor(p.x/15360),b=Math.floor(p.z/15360);
      for(let x=a-2;x<=a+2;x++)for(let z=b-2;z<=b+2;z++)tile(3840,x,z);
      // Keep tile buffers while the camera moves. Bake a depth atlas from
      // each resident group in the middle two rings in spare capture slots.
      pending.sort((a,b)=>a.range-b.range);
      // Finish a refinement in the same frame if dropping its parent
      // would open a hole in the previously resident horizon.
      const ancestors=({pitch,i,k})=>{
        const ids=[];
        while(pitch<3840){
          pitch*=4;i=Math.floor(i/4);k=Math.floor(k/4);
          ids.push('horizon/'+pitch+'/'+i+'/'+k);
        }
        return ids;
      };
      const replacing=new Set();
      for(const id of cache.keys())if(id.startsWith('horizon/')){
        const [,pitch,i,k]=id.split('/').map(Number);
        for(const key of ancestors({pitch,i,k}))replacing.add(key);
      }
      const cold=pending.filter(t=>!cache.has(t.id)&&!dormant.has(t.id)&&
        !replacing.has(t.id)&&!ancestors(t).some(id=>cache.has(id)));
      const staged=cells?.horizon(cold,origin);
      const deferred=new Set(cold.map(t=>t.id));
      let remaining=cards?6:Infinity;
      for(const {range,id,pitch,i,k} of pending){
        if(deferred.has(id)&&(staged?!staged.has(id):remaining--<=0))continue;
        submit(id,()=>staged?.get(id)??skylinePatch(config.seed,pitch,i,k,origin,!!config.volumetric,config));
        const mesh=regions.get(id);
        if(cards&&mesh.data.length&&range>1540&&range<8000&&pitch<=960){
          cards.push({id,key:id,regional:true,range:range*.22+370,
            offset:origin.map(n=>-n),source:()=>{
              const world=mesh.data.slice();
              for(let n=0;n<world.length;n+=10)for(let q=0;q<3;q++)world[n+q]+=origin[q];
              return world;
            }});
        }
      }
    }
    for(const [id,record] of cache)if(id.startsWith('horizon/')&&!next.has(id)){
      dormant.set(id,record);dormantBytes+=record.data.byteLength;
    }
    while(dormant.size>256||dormantBytes>64*1024*1024){
      const key=dormant.keys().next().value;
      dormantBytes-=dormant.get(key).data.byteLength;
      dormant.delete(key);
    }
    cache=next;
    return bytes;
  };
}
