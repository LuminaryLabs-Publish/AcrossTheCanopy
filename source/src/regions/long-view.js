import {budget} from '../forest/finishes.js';
import {tracks,windowFor} from './flight-window.js';
import {basinTiles,oceanPayload} from './ocean-mesh.js';
import {crowns,horizon} from '../living/orchard.js';
import {boundary} from '../living/rimwatch.js';
import {planet} from '../living/planet.js';
import {growCrown} from './crown-growth.js';
import {structure,detailAt} from './structure.js';
import { profiles,siteAt,makeConfig,STEP } from './atlas.js';
import { ecology, rimSkeleton, rimRowCount, rimRowTop, shaft, spacing } from './ecology.js';
import { sweep, crown } from './cavern-mesh.js';
import { Joinery, sin, cos, tau } from './village-mesh.js';

import { canopyGarden } from './epiphytes.js';

export function rimMesh(seed,well,level,lod,volume=true){
  const m=new Joinery(2048),row=rimSkeleton(well).rows[level];

  row.paths.forEach((path,n)=>{
    const trunk=!!well.profile&&path.length===17;
    // Fixed boundary ring and absolute phase across mixed detail levels.
    sweep(m,path,n*2.4,trunk?8:well.profile?[6,4,3][lod]:[11,7,5][lod],trunk);
    // Root flutes follow the curved trunk and rejoin the same contact axis.
    if(lod===0 && path.length===17){
      for(const sign of [-1,1]){
        const flute=path.map(([x,y,z,r],k)=>{
          const a=Math.atan2(z-well.z,x-well.x)+sign*(1+.61*sin(y/162+n));
          const reach=.87*r*sin(Math.PI*k/16);
          return [x+reach*cos(a),y,z+reach*sin(a),r*(.14+.09*cos(k*.74+n))];
        });
        sweep(m,flute.filter((_,k)=>k%2===0),n,4);
      }
    }
  });
  for(const [x,y,z,r,i] of row.foliage){
    const e=ecology(seed,x,y,z,profiles,volume);
    const rim=well.profile?{...well,radius:boundary(well,x,y,z)}:well;
    growCrown(m,rim,[x,y,z,r,i],e,well.profile?Math.max(1,level):level,lod);
  }
  for(const [x,y,z,r,a,tile] of row.sprigs??[]){
    for(let k=0;k<4;k++){
      const angle=a+k*2.4,d=k?.72*r:0;
      const p=[x+d*sin(angle),y+d*.37*cos(3*angle),z+d*cos(angle)];
      // The long-view wood pass expects triplanar colour, never card UVs.
      const light=.84+.2*sin(angle);
      const reach=r*(k?.59+.12*cos(angle):.94);
      const paint=[.16*light,.36*light,30,.095*light];
      crown(m,...p,reach,paint,angle);
      // An attached, asymmetric lower storey, retained in the coarse profile.
      if(k<2){
        const tip=[p[0]+.72*reach*cos(angle),p[1]-reach*.46,p[2]+reach*.41*sin(angle)];
        crown(m,...tip,reach*.61,paint,angle+1.9);
      }
    }
  }
  // The decay ledger supplies both the lesion pattern and funded heirs.
  // Preserve the structural centreline, contact seats and collision IDs.
  for(const log of row.falls??[]){
    const {path,record,rot,child}=log;
    if(child){
      const [x,y,z]=child.axis.at(-1),r=child.height*.34;
      for(let k=0;k<3;k++){
        const az=record+2.4*k;
        crown(m,x+r*.53*cos(az),y-r*.42*k,z+r*.53*sin(az),r*(1.-k*.19),
          [.09,.265+.048*cos(az),30,.103],az);
      }
    }
    if(lod===2)continue;
    const grain=record*2.39996;
    for(let j=1;j<path.length-1;j++){
      const [x,y,z,r]=path[j],a=grain+1.45*j;
      const [dx,,dz]=path[j+1].map((n,d)=>n-path[j-1][d]);
      const scale=1/Math.max(.01,Math.hypot(dx,dz));
      const offset=.94*r*sin(a);
      const base=[x+dz*scale*offset,y+r*.80*cos(a),z-dx*scale*offset];
      const lean=cos(3*a)*r,drop=r*(.6+2.6*rot);
      const tip=[base[0]+lean,base[1]-drop,base[2]+sin(a)*r];
      if(cos(a)<.34){
        const bend=[base[0]+.3*lean,base[1]-drop*.36,base[2]+.85*sin(a)*r];
        m.rod(base,bend,r*.19,[.31,.18,25,.09],4,r*.11);
        m.rod(bend,tip,r*.11,[.17,.147,27,.069],3,.04*r);
      }else{
        crown(m,...base,r*(.56+rot*.76),[.14,.26+log.soil,30,.102],a);
      }
    }
  }
  if(row.trees?.length){crowns(m,row.trees,lod);crowns(m,horizon(well),2)}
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
      // Keep the same five ribs but vary the lower contour with local growth.
      const edge=n=>{
        const az=n*tau/5,t=.09*cos(az*3+p[0])+.12*a.moisture;
        return [x+r*(1+t)*cos(az),y-r*t,z+r*(1+t)*sin(az)];
      };
      for(let n=0;n<5;n++){
        m.tri([x,y+.53*r,z],edge(n),edge(n+1),color);
        m.tri([x,y-(.36+.32*a.moisture)*r,z],edge(n+1),edge(n),color);
      }
    }
  }
  return m.finish();
}

function rebase(data,origin){
  for(let l=0;l<data.length;l+=10){
    data[l]-=origin[0];data[l+1]-=origin[1];data[l+2]-=origin[2];
  }
  return data;
}

// Scatter once in world space, then transfer both halves of the same row.
export function rimPayload(config,{i,k,j,lod,origin}){
  const well=shaft(config.seed,i,k,config.living);
  const data=rimMesh(config.seed,well,j,lod,!!config.volumetric);
  const growth=!lod&&well.profile?rimSkeleton(well).rows[j].sprigs:null;
  const plants=lod?null:rebase(canopyGarden(data,well.seed,j+20,lod,config.volumetric,well,growth),origin);
  return {data:rebase(data,origin),plants};
}

// A first sighting still shows the same trunk and bridge endpoints while
// the detailed sweep is in flight. Never replace a resident LOD with this.
export function outline(row,origin){
  const m=new Joinery(512);
  for(const path of row.paths){
    // Keep the last, possibly partial, span. The distant-only horizon
    // material discards fragments under 740 m and cannot cover a close join.
    for(let n=0;n<path.length-1;n+=4){
      const a=path[n],b=path[Math.min(n+4,path.length-1)];
      m.rod(a,b,a[3],[.105,.142,25,.093],3,b[3]);
    }
  }
  return rebase(m.finish(),origin);
}

// Stage large rows in complete triangles. The provider caches each page by
// identity while the old LOD draws. Wood and its garden switch together.
export function rimTransfer(id,mesh,origin){
  const entries=[], pages=[];
  const stride=30; // three vertices of ten floats
  const limit=Math.floor(budget.rimBytes/(4*stride))*stride;
  function split(key,data){
    if(data.length%stride)throw Error('Incomplete rim triangle');
    const parts=[];
    for(let i=0;i<data.length;i+=limit){
      const part={key:i?key+'#'+parts.length:key,data:data.subarray(i,i+limit),origin};
      parts.push(part);pages.push(part);
    }
    entries.push([key,{data,origin,parts}]);
  }
  split(id,mesh.data);
  if(mesh.plants?.length)split('fronds/'+id,mesh.plants);
  let uploaded=0;
  return {id,advance(regions,cache,allowance){
    let bytes=0;
    while(uploaded<pages.length&&bytes+pages[uploaded].data.byteLength<=allowance){
      bytes+=pages[uploaded++].data.byteLength;
    }
    for(let i=0;i<uploaded;i++)regions.set(pages[i].key,pages[i]);
    const ready=uploaded===pages.length;
    if(ready)for(const [key,entry] of entries)cache.set(key,entry);
    return {bytes,ready};
  }};
}
function expose(regions,key,record,draw){
  if(!record.parts){regions.set(key,record);draw?.push(key);return;}
  for(const part of record.parts){regions.set(part.key,part);draw?.push(part.key);}
}

export function longView(config,cells,scenery){
  let staged;
  let cache=new Map(),anchor;
  // A pilot can bank back across the same rim repeatedly. Retain hidden
  // rows briefly on the GPU, bounded separately from the CPU horizon cache.
  const reserve=new Map();
  let drawn=new Set();
  let tick=0;
  // A camera turn can evict a horizon tile for only a few frames. Keep
  // recently hidden CPU data, without retaining GPU drawables or simulation.
  const dormant=new Map();
  let dormantBytes=0;
  return function draw(p,origin,frustum,regions,wood,plants,cards,latencyMs,windChange,late=false,spent=0){
    const track=tracks(p,latencyMs,windChange);
    const next=new Map();
    let bytes=0, rimBytes=0, stagingVisible=false;
    const room=late?0:Math.max(0,Math.min(budget.rimBytes,budget.uploads-spent));
    tick++;
    if(anchor && anchor!==origin){
      reserve.clear();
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
      if(!scenery && record && record.origin!==origin){
        const data=record.data.slice(),prior=record.origin;
        for(let n=0;n<data.length;n+=10)for(let j=0;j<3;j++)data[n+j]+=prior[j]-origin[j];
        record={data,origin};bytes+=data.byteLength;
      }
      if(!record){record={data:make(),origin};bytes+=record.data.byteLength;}
      next.set(id,record);expose(regions,id,record,queue);
    }
    for(const task of basinTiles(config,p,origin,frustum,track)){
      const id=task.id;
      if(!cache.has(id)&&!dormant.has(id)){
        const make=()=>oceanPayload(config,task);
        const r=scenery?scenery.take(task,task.d*.12,make):make();
        if(!r)continue;
        submit(id,()=>r.data);
      }else submit(id,()=>{throw Error('Lost ocean tile')});
    }
    const sx=Math.round(p.x/spacing),sz=Math.round((p.z-planet.skywells.offset)/spacing);
    for(let i=sx-1;i<=sx+1;i++)for(let k=sz-1;k<=sz+1;k++){
      const well=shaft(config.seed,i,k,config.living);
      const distance=Math.hypot(p.x-well.x,p.z-well.z);
      const radius=boundary(well,p.x,p.y,p.z);
      const range=well.profile?Math.max(0,Math.abs(distance-radius)-115):Math.max(0,distance-radius);
      if(range>2650 || p.y<well.bottom-540)continue;
      const {bands,first,end}=well.profile?windowFor(well,track):{bands:[],first:0,end:rimRowCount(well)};
      const approach=well.profile&&track.some(t=>Math.abs(Math.hypot(t.x-well.x,t.z-well.z)-boundary(well,t.x,t.y,t.z))<480);
      for(let j=first;j<end;j++){
        const h=(well.profile?well.top-j*well.height:rimRowTop(j))-100;
        const imminent=approach&&j!==bands[0]&&bands.includes(j);
        if(!imminent&&!frustum.visible(well.x-frustum.x,h-frustum.y,well.z-frustum.z,
          well.profile?well.maxReach:well.radius+365,465))continue;
        const score=Math.hypot(well.profile&&j===0&&radius<600?Math.max(0,distance-radius):range,Math.max(0,Math.abs(p.y-h)-170))/(frustum.zoom||1);
        const prefix='rim/'+well.id+'/'+j+'/';
        // Request the detailed band along the forecast before crossing its seam.
        const predicted=imminent?Math.min(score,...track.map(t=>
          Math.hypot(range,Math.max(0,Math.abs(t.y-h)-170))/(frustum.zoom||1))):score;
        const lod=predicted<(cache.has(prefix+0)?289:265)?0:
          score<(cache.has(prefix+1)?924:880)?1:2;
        const id=prefix+lod;
        const task={kind:'rim',id,i,k,j,lod,origin};
        const find=key=>cache.has(key)||reserve.has(key);
        let use=id;
        if(!find(id)){
          const build=()=>rimPayload(config,task);
          if(!staged){
            const mesh=scenery?scenery.take(task,imminent?Math.min(predicted,36)+1:score+1,build):build();
            if(mesh)staged=rimTransfer(id,mesh,origin);
          }
          if(staged?.id===id){
            stagingVisible=true;
            const step=staged.advance(regions,cache,scenery?room-rimBytes:Infinity);
            rimBytes+=step.bytes;
            bytes+=step.bytes;
            if(step.ready)staged=null;
          }
          if(!find(id)){
            const existing=[0,1,2,'outline'].map(n=>prefix+n).find(find);
            // Preserve the previous silhouette and any urgent approach.
            // A speculative distant row may wait one frame for its outline.
            if(!existing&&scenery&&late&&!imminent&&score>880)continue;
            use=existing??prefix+'outline';
          }
        }
        for(const key of use===prefix+0&&find('fronds/'+use)?[use,'fronds/'+use]:[use]){
          if(reserve.has(key)){
            cache.set(key,reserve.get(key).record);
            reserve.delete(key);
          }
          submit(key,()=>outline(rimSkeleton(well).rows[j],origin),key===use?wood:plants);
        }
      }
    }
    if(!stagingVisible)staged=null;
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
      // A visible parent covers its footprint until all required children
      // are uploaded. The reverse swap retains children until a parent is ready.
      const ancestors=({pitch,i,k})=>{
        const ids=[];
        while(pitch<3840){
          pitch*=4;i=Math.floor(i/4);k=Math.floor(k/4);
          ids.push('horizon/'+pitch+'/'+i+'/'+k);
        }
        return ids;
      };
      const cold=pending.filter(t=>!cache.has(t.id)&&!dormant.has(t.id));
      // An empty map keeps the existing parent/child coverage while leaving
      // the worker's completed batch intact until a transfer slot opens.
      const staged=cells&&(late||bytes+spent>=budget.uploads/2)?new Map():cells?.horizon(cold,origin);
      const deferred=new Set(cold.map(t=>t.id));
      let remaining=cards?6:Infinity;
      const hold=new Set(),show=new Set(),missing=new Set();
      for(const tile of cold){
        if(!staged||staged.has(tile.id))continue;
        missing.add(tile.id);
        for(const id of ancestors(tile))if(drawn.has(id))hold.add(id);
      }
      for(const id of drawn){
        const [,pitch,i,k]=id.split('/').map(Number);
        if(ancestors({pitch,i,k}).some(key=>missing.has(key)))hold.add(id);
      }
      for(const id of hold)if(cache.has(id)){
        submit(id,null);
        show.add(id);
      }
      for(const {range,id,pitch,i,k} of pending){
        if(deferred.has(id)&&(staged?!staged.has(id):remaining--<=0))continue;
        const hidden=hold.size&&ancestors({pitch,i,k}).some(key=>hold.has(key));
        submit(id,()=>staged?.get(id)??skylinePatch(config.seed,pitch,i,k,origin,!!config.volumetric,config),hidden?[]:wood);
        if(hidden)continue;
        show.add(id);
        const mesh=regions.get(id);
        if(cards&&mesh.data.length&&range>1540&&range<8000&&pitch<=960){
          cards.push({id,key:id,regional:true,range:range*.22+370,
            offset:origin.map(n=>-n),source:()=>{
              const world=mesh.data.slice();
              for(let n=0;n<world.length;n+=10)for(let q=0;q<3;q++)world[n+q]+=mesh.origin[q];
              return world;
            }});
        }
      }
      drawn=show;
    }else drawn.clear();
    for(const [id,record] of cache)if((id.startsWith('horizon/')||id.startsWith('basin/'))&&!next.has(id)){
      dormant.set(id,record);dormantBytes+=record.data.byteLength;
    }
    while(dormant.size>256||dormantBytes>64*1024*1024){
      const key=dormant.keys().next().value;
      dormantBytes-=dormant.get(key).data.byteLength;
      dormant.delete(key);
    }
    if(scenery){
      for(const [id,record] of cache){
        if(!id.startsWith('rim/')||id.endsWith('/outline')||next.has(id)||record.origin!==origin)continue;
        reserve.set(id,{record,tick});
        const leaves='fronds/'+id;
        if(cache.has(leaves))reserve.set(leaves,{record:cache.get(leaves),tick});
      }
      // The market overlooks five rows of one well and the opposite rim.
      // Two fixed 32 MiB partitions evicted the largest row on every bank.
      // Lend the rim up to 12 MiB from the horizon, with the same total cap.
      const rimLimit=44*1024*1024;
      let spare=rimLimit;
      for(const [id,{record,tick:last}] of [...reserve].reverse()){
        if(id.startsWith('fronds/'))continue;
        const leaves='fronds/'+id,garden=reserve.get(leaves)?.record;
        const cost=record.data.byteLength+(garden?.data.byteLength??0);
        if(tick-last>240||cost>spare){
          reserve.delete(id);reserve.delete(leaves);
        }else{
          spare-=cost;
          expose(regions,id,record);
          if(garden)expose(regions,leaves,garden);
        }
      }
      // Reuse existing VBOs on a quick turn. Hidden tiles are not in the
      // draw or shadow lists. Give horizon tiles the remaining share.
      let available=64*1024*1024-(rimLimit-spare);
      for(const [id,record] of [...dormant].reverse()){
        if(record.data.byteLength>available)break;
        available-=record.data.byteLength;
        regions.set(id,record);
      }
    }
    cache=next;
    return bytes;
  };
}
