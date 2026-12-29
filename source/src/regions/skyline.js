import {budget} from '../forest/finishes.js';
import {structure} from './structure.js';
import { siteAt, STEP, HEIGHT, TOP } from './atlas.js';
import { skyline } from './growth.js';
import { ramp } from './depth.js';

const size = 96,
  width = 144;
export const solar = (x, y, z) => [x + 0.68 * y, z - 0.38 * y];
// A cached transmittance map in the same sheared sun space as the near
// shadow pass. Sample at world addresses even beyond the draw distance.
export function lightTile(cfg, p) {
  const [sx, sz] = solar(p.x, p.y, p.z);
  const x = Math.round(sx / 36) * 36,
    z = Math.round(sz / 36) * 36;
  const j = Math.min(0, Math.round((p.y - TOP) / HEIGHT));
  const mask = new Uint8Array(size * size).fill(255);
  let count = 0;
  function block(u, v, r, transmission) {
    const cx = ((u - x) * size) / width + size * 0.5,
      cy = ((v - z) * size) / width + size * 0.5;
    const radius = r * (size / width);
    for (let row = Math.max(0, Math.floor(cy - radius)); row < Math.min(size, cy + radius); row++)
      for (let col = Math.max(0, Math.floor(cx - radius)); col < Math.min(size, cx + radius); col++) {
        const d2 = ((col + 0.5 - cx) ** 2 + (row + 0.5 - cy) ** 2) / (radius * radius);
        if (d2 < 1) mask[row * size + col] *= transmission + (1 - transmission) * ramp(0.62, 1, d2);
      }
  }
  // Trace upwards first. Opaque layers terminate early. At extreme depths
  // the remaining unresolved volume is conservatively treated as opaque.
  const ceiling = Math.min(0, j + 48);
  for (let layer = j; layer <= ceiling; layer++) {
    const h = TOP + layer * HEIGHT,
      i0 = Math.round((x - 0.68 * h) / STEP),
      k0 = Math.round((z + 0.38 * h) / STEP);
    for (let i = i0 - 1; i <= i0 + 1; i++)
      for (let k = k0 - 1; k <= k0 + 1; k++) {
        const a = siteAt(cfg, i, layer, k);
        const [u, v] = solar(a.x, h, a.z);
        if (Math.abs(x - u) > 157 || Math.abs(z - v) > 151) continue;
        if(a.empty)continue;
        const path = skyline(a).path;
        count++;
        if (layer > j) block(...solar(a.x, a.y, a.z), 14, 0);
        for (let n = 1; n < path.length; n++) {
          const [dx, dy, dz, r] = path[n];
          if (a.y + dy <= TOP + j * HEIGHT + 12) continue;
          const [tx, tz] = solar(a.x + dx, a.y + dy, a.z + dz);
          block(tx, tz, r + 2.4, 0);
          if (n === 16 || n === 18) block(tx, tz, 14 + a.density * 24, 0.12 + 0.76 * a.gap);
        }
        const density = a.r8.coverage * (1 - a.gap) * a.density;
        if (density > 0.025)
          for (const side of [-1, 1]) {
            const [tx, tz] = solar(a.x + side * 26, a.y + 35, a.z + 29);
            block(tx, tz, 12 + 44 * density, 1 - Math.min(0.97, density * 2));
          }
      }
    if ((layer - j) % 6 === 5 && !mask.some((v) => v > 2)) break;
  }
  if (ceiling < 0) mask.fill(0);
  return { mask, x, z, j, size, width, count };
}
export function visibility(tile, p) {
  const [u, v] = solar(p.x, p.y, p.z);
  const idx = (q) => Math.min(size - 1, Math.max(0, Math.floor((q / width + 0.5) * size)));
  return tile.mask[idx(v - tile.z) * size + idx(u - tile.x)] / 255;
}
export function sunlight(config,scenery,destination) {
  let tile,provisional;
  const arrival=destination&&lightTile(config,destination);
  return (p) => {
    const [u, v] = solar(p.x, p.y, p.z);
    if (
      !tile ||
      Math.abs(tile.x - u) > 36 ||
      Math.abs(tile.z - v) > 36 ||
      tile.j !== Math.min(0, Math.round((p.y - TOP) / HEIGHT))
    ){
      const j=Math.min(0,Math.round((p.y-TOP)/HEIGHT));
      const build=()=>arrival&&arrival.j===j&&arrival.x===Math.round(u/36)*36&&arrival.z===Math.round(v/36)*36
        ?arrival:lightTile(config,p);
      if(!scenery||j>=-2)tile=build();
      else{
        // A deep column can cross hundreds of sites. Keep using the last
        // valid neighbourhood while a worker traces its replacement.
        const x=Math.round(u/36)*36,z=Math.round(v/36)*36;
        const task={kind:'sun',id:'sun/'+[x,z,j],origin:[0,0,0],p:{x:p.x,y:p.y,z:p.z}};
        const next=scenery.take(task,-1,build);
        if(next)tile=next;
        else if(!tile||Math.abs(tile.x-u)>width/2||Math.abs(tile.z-v)>width/2||Math.abs(tile.j-j)>1){
          // A discontinuous jump has no usable prior mask. Keep the deep
          // sky occluded until the exact upward trace arrives.
          if(provisional?.key!==task.id)provisional={key:task.id,x,z,j,mask:new Uint8Array(size*size),size,width,count:0};
          return provisional;
        }
      }
    }
    return tile;
  };
}

// Far geometry is drawn in sparse 4x4x4 blocks. Every proxy inherits its
// primary stem from the same site as the playable stand. Parallax is real.
// Three vertices per trunk station, shared by both incident segments.
// One index stream per block. The same array also survives rebasing.
export function proxy(out,indices,a,origin){
  const vertex=(p,angle,r,h,value)=>{
    const index=out.length/10;
    out.push(p[0]+Math.cos(angle)*r+a.x-origin[0],p[1]+h+a.y-origin[1],
      p[2]+Math.sin(angle)*r+a.z-origin[2],0,1,0,value,a.r8.fungi,20,a.r8.dark);
    return index;
  };
  for(const {path,buds,branches} of structure(a)){
    for(const axis of [path,...branches.map(b=>b.path)]){
      const first=out.length/10;
      for(const p of axis){
        const row=out.length/10;
        for(let k=0;k<3;k++)vertex(p,k*2*Math.PI/3,p[3],0,.04);
        if(row===first)continue;
        for(let k=0;k<3;k++){
          const u=row+k,v=row+(k+1)%3;
          indices.push(u-3,u,v-3,u,v,v-3);
        }
      }
    }
    for(const {point:p,parent} of buds){
      const r=(a.config?.wilds&&a.j===0&&!a.well?2.45:1)*(8+7*a.density)*(parent.includes('/limb')?.76:1);
      const top=vertex(p,0,0,r*.53,.56),base=vertex(p,0,0,-r*.36,.56);
      for(let k=0;k<5;k++)vertex(p,k*2*Math.PI/5,r,0,.49);
      for(let k=0;k<5;k++){
        const u=base+1+k,v=base+1+(k+1)%5;
        indices.push(top,u,v,base,v,u);
      }
    }
  }
}
// One format for both the transferable worker payload and bounded fallback.
function addSite(cfg,task,n,origin) {
  const {i,j,k,out,indices}=task;
  proxy(out,indices,siteAt(cfg,4*i+((n>>2)&3),4*j+(n>>4),4*k+(n&3)),origin);
}
function finishBlock(task) {
  return {data:new Float32Array(task.out),indices:new Uint32Array(task.indices)};
}
export function distantBlock(cfg,{i,j,k,origin}) {
  const block={i,j,k,out:[],indices:[]};
  for(let n=0;n<(j===0?16:64);n++)addSite(cfg,block,n,origin);
  return finishBlock(block);
}

// A hidden grove can come back with dozens of complete CPU blocks at once.
// Keep existing drawables and admit at most one new indexed block per draw.
// Include both buffers in the same transfer allowance as the playable cells.
export function admitBackdrop(available,resident,remaining,hold=false){
  const ready=new Map();
  let bytes=0;
  for(const [key,mesh] of available){
    if(resident.get(key)!==mesh){
      const cost=mesh.data.byteLength+mesh.indices.byteLength;
      // One indivisible oversize block must be allowed through alone.
      if(hold||bytes||(cost>remaining&&remaining<budget.uploads))continue;
      bytes=cost;
    }
    ready.set(key,mesh);
  }
  return {ready,bytes};
}

export function distantForest(cfg,stream,instanceOffsets=false) {
  let stamp = '',
    blocks = new Map(),
    todo = [],
    base;
  return (p, origin, low, hold=false) => {
    const q = [p.x / STEP, p.y / HEIGHT - TOP / HEIGHT, p.z / STEP].map((x) => Math.floor(x / 4));
    const id = q.join('/') + '/' + origin.join('/') + '/' + low;
    if (stamp !== id) {
      stamp = id;
      todo = [];
      const wanted = new Set(),
        r = low ? 2 : 3;
      for (let i = q[0] - r; i <= q[0] + r; i++)
        for (let j = q[1] - r; j <= Math.min(0, q[1] + r); j++)
          for (let k = q[2] - r; k <= q[2] + r; k++) {
            const d = Math.hypot((i - q[0]) * 448, (j - q[1]) * 288, (k - q[2]) * 448);
            if (d > (low ? 940 : 1050)) continue;
            const key = (low ? 'l/' : 'h/') + [i, j, k].join('/');
            wanted.add(key);
            if (!blocks.has(key)) todo.push({ key, i, j, k, d });
          }
      for (const key of blocks.keys()) if (!wanted.has(key)) blocks.delete(key);
      if (base !== origin) {
        if(base&&!instanceOffsets)for(const [key,mesh] of blocks){
          const data=mesh.data.slice();
          for(let n=0;n<data.length;n+=10)
            for(let a=0;a<3;a++)data[n+a]+=base[a]-origin[a];
          blocks.set(key,{data,indices:mesh.indices});
        }
        base=origin;
      }
      todo.sort((a, b) => b.d - a.d);
    }
    // The backdrop has its own single slot. A slow block cannot hold up
    // playable cells or the light/rim worker. Retarget on every camera move.
    const asyncBuild=stream?.stats().worker;
    if(asyncBuild&&!hold){
      while(todo.length){
        const {key,i,j,k,d}=todo.at(-1);
        const mesh=stream.take({kind:'backdrop',id:key,i,j,k,origin},d,()=>null);
        if(!mesh)break;
        if(mesh.data.length){
          if(instanceOffsets)mesh.backdropOrigin=origin;
          blocks.set(key,mesh);
        }
        todo.pop();
      }
      stream.flush();
    }
    const until = performance.now()+1.6;
    // Continue a signed block across frames. Publish only complete batches.
    // Tests and offline callers can drain whole blocks without a camera.
    let work=asyncBuild||hold?0:cfg.wilds?16:384;
    while(todo.length && work>0){
      const task=todo.at(-1),{key,i,j,k}=task;
      task.out??=[];task.indices??=[];
      let n=task.cursor??0;
      const end=j===0?16:64;
      do{
        addSite(cfg,task,n,origin);
        n++;work--;
      }while(n<end && work>0 && (!cfg.wilds||performance.now()<until));
      task.cursor=n;
      if(n===end){
        if(task.out.length){
          const mesh=finishBlock(task);
          if(instanceOffsets)mesh.backdropOrigin=origin;
          blocks.set(key,mesh);
        }
        todo.pop();
      }
      if(performance.now()>=until)break;
    }
    const show = new Map();
    for (const [id, mesh] of blocks) {
      const [, i, j, k] = id.split('/').map(Number);
      const d = Math.hypot(
        (4 * i + 1.5) * STEP - p.x,
        (4 * j + 1.5) * HEIGHT + TOP - p.y,
        (4 * k + 1.5) * STEP - p.z,
      );
      if (d < (low ? 982 : 1430)) show.set(id, mesh);
    }
    return show;
  };
}
