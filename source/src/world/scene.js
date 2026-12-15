import {prepareGrowth,life} from './succession.js';
import meshes from './market-mesh.js';
import { crewIndex } from './commons.js';
import { sites, bridges, spots, service, atCounter } from './sites.js';
import { resident } from './people.js';
import { actor } from './actors.js';
import { flyer } from './courier.js';
import { ventLift } from './flight.js';
import { village } from './village.js';
import { giant, makeSkeleton } from './giant.js';
import { createLivingForest } from '../providers/living-forest.js';
import { viewProjection } from '../providers/nexusgl-provider.js';

function move(mesh, x, y, z, angle = 0, scale = 1) {
  const c = Math.cos(angle),
    s = Math.sin(angle),
    result = mesh.slice();
  for (let i = 0; i < mesh.length; i += 10) {
    for (let j of [i, i + 3]) {
      result[j] = c * mesh[j] + s * mesh[j + 2];
      result[j + 2] = -s * mesh[j] + c * mesh[j + 2];
    }
    for (let j = i; j < i + 3; j++) result[j] *= scale;
    result[i] += x;
    result[i + 1] += y;
    result[i + 2] += z;
  }
  return result;
}
function combine(parts) {
  const out = new Float32Array(parts.reduce((a, v) => a + v.length, 0));
  let i = 0;
  for (const v of parts) {
    out.set(v, i);
    i += v.length;
  }
  return out;
}
function trail(p, elapsed) {
  const data = [];
  const arc = (x, y, z, r, angle) => [
    x + Math.cos(angle) * r,
    y,
    z + Math.sin(angle) * r,
    0,
    1,
    0,
    0.98,
    0.76,
    8,
    0.37,
  ];
  for (const t of sites) {
    if (Math.hypot(t.x - p.x, t.z - p.z) > 35) continue;
    const {ventX, ventZ} = service(t);
    const rise = ventLift(ventX, ventZ, [t]);
    for (let j = 0; j < 9; j++) {
      const f = (elapsed * rise / 17 + j / 9) % 1;
      const y = t.y + 0.025 + (j === 0 ? 0 : 15 * f),
        r = j === 0 ? 1.5 : 0.62 + f * 1.85;
      for (let i = 0; i < 32; i++) {
        const a = i * 0.19635 + elapsed,
          b = a + 0.199,
          at = (w, k) => arc(ventX, y, ventZ, w, k);
        if (j !== 0 && i % 8 > 4) continue;
        data.push(
          ...at(r, a),
          ...at(r, b),
          ...at(r + 0.04, b),
          ...at(r, a),
          ...at(r + 0.04, b),
          ...at(r + 0.04, a),
        );
      }
    }
  }
  return new Float32Array(data);
}
export function paths() {
  const out = [];
  function face(a, b, c, d, color) {
    let u = b.map((v, i) => v - a[i]),
      v = c.map((v, i) => v - a[i]);
    let n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    n = n.map((x) => x / (Math.hypot(...n) || 1));
    for (let p of [a, b, c, c, d, a]) out.push(...p, ...n, ...color);
  }
  for (let { a, b, width } of bridges) {
    const dx = (b.x - a.x) / 64,
      dz = (b.z - a.z) / 64;
    const point = (t, w, h) => [
      a.x + dx * t - dz * w,
      a.y + Math.max(0, Math.min(1, (t - 15) / 34)) * (b.y - a.y) + h,
      a.z + dz * t + dx * w,
    ];
    // Round lashing posts and hanging hemp follow the actual ramp gradient.
    const rope=[.76,.55,7,.32],iron=[.29,.34,9,.31],gold=[.94,.61,9,.19];
    const peg=(l,w,h,y,r,m)=>{
      const edge=(k,v)=>point(l+r*Math.sin(k*Math.PI/3),w+r*Math.cos(k*Math.PI/3),v);
      for(let j=0;j<6;j++)face(edge(j,h),edge(j+1,h),edge(j+1,y),edge(j,y),m);
    };
    for (const w of [-width / 2, width / 2]){
      for(let j=0;j<=10;j++){
        const a=15+j*3.4;
        peg(a,w,-.3,1.22,.114,[.36,.195,7,.088]);
        peg(a,w,1.22,1.32,.133,gold);
        peg(a,w,-.2,.15,.14,iron);
        for(let i=0;i<3;i++)peg(a,w,.88+i*.088,.94+i*.088,.137,rope);
        if(j===10)break;
        for(const h of [.55,1.1]){
          const at=(n,k)=>point(a+n*.85,w+.044*Math.cos(k*Math.PI*.5),
            h-.24*Math.sin(n*Math.PI*.25)+.055*Math.sin(k*Math.PI*.5));
          for(let i=0;i<4;i++)for(let k=0;k<4;k++)
            face(at(i,k),at(i+1,k),at(i+1,k+1),at(i,k+1),k%2?rope:[.54,.32,7,.15]);
        }
      }
    }
    for (let i = 0; i < 50; i++) {
      const l = 15 + 0.68 * i,
        r = l + 0.668,
        w = width / 2;
      face(point(l, -w, 0), point(l, w, 0), point(r, w, 0), point(r, -w, 0), [
        0.67 + (i % 3) * 0.035,
        0.43,
        7,
        0.22,
      ]);
      face(point(l, -w, 0), point(l, -w, -0.18), point(l, w, -0.18), point(l, w, 0), [0.38, 0.24, 7, 0.12]);
      for (const side of [-w, w]) {
        if (i % 5 === 0)
          face(
            point(l, side, 0),
            point(l + 0.15, side, 0),
            point(l + 0.15, side, 1.12),
            point(l, side, 1.12),
            [0.49, 0.28, 7, 0.15],
          );
        for (const h of [-0.14])
          face(
            point(l, side, h),
            point(r, side, h),
            point(r, side, h + 0.08),
            point(l, side, h + 0.08),
            [0.81, 0.61, 8, 0.3],
          );
      }
    }
  }
  return new Float32Array(out);
}
export function buildScene(canvas) {
  const staticMeshes = new Map([
    ['trunk', giant(sites)],
    ['paths', paths()],
  ]);
  const cells=prepareGrowth(staticMeshes,move,combine);
  const skeleton = makeSkeleton(sites, 3);
  const tree = combine([new Float32Array(meshes.fork), new Float32Array(meshes.leaves)]);
  for (const s of sites) {
    const mesh = village(s), rail=service(s);
    // Apply the deck shader only to horizontal platform faces.
    for (let i = 0; i < mesh.length; i += 30) {
      if ([1, 11, 21].every((j) => Math.abs(mesh[i + j] - s.y) < 0.001)) {
        for (let j of [8, 18, 28]) mesh[i + j] = 10;
      }
    }
    const model = (id, x, z, a = 0, y = 0) =>
      move(new Float32Array(meshes[id]), s.x + x, s.y + y, s.z + z, a);

    staticMeshes.set(
      s.id,
      combine([
        mesh,
        model('stall', rail.marketX-s.x, rail.marketZ-s.z, 0.75),
        model('sign', rail.marketX-s.x, rail.marketZ-s.z, 0.75),
        move(tree, s.x + 10.3, s.y, s.z - 8.25, s.id * 1.4, 1 + s.id * 0.08),
        move(tree, s.x - 6.2, s.y, s.z + 12, s.id, 0.69 + s.id * 0.12),
        model('ladder', rail.x-s.x, rail.z-s.z-.35),
      ]),
    );
    // Root secondary growth directly in the outer support limbs.
    const grove = [];
    for (const side of [-1, 1]) {
      const b = skeleton.wood.find((b) => b.id === 'deck-buttress-' + s.id + '-' + side);
      const [x, y, z, r] = b.path[side === 1 ? 15 : 11];
      grove.push(move(tree, x, y + r * 0.72, z, side * 2 + s.id, 1.42 + 0.29 * side + 0.06 * s.id));
    }
    // Living awnings rise from opposing sides. Keep crowns outside the bridge lanes.
    for (const [x,z,scale] of [[-10.1,4.15,1.68],[10.5,3.75,1.36],[-9.1,-12.1,1.91]]){
      grove.push(move(tree,s.x+x,s.y-.07,s.z+z,1.21*s.id+x,scale*(.97+.03*s.id)));
    }
    // Hanging crowns are anchored in the underside of the next platform.
    for(const side of [-1,1]){
      const tx=s.x+side*8.8;
      grove.push(move(tree,tx,s.y-7.62,s.z+9.7,side*1.49,.91));
    }
    staticMeshes.set('grove' + s.id, combine(grove));
    staticMeshes.set(
      'ripe' + s.id,
      move(new Float32Array(meshes.fruit), s.x + 10.3, s.y, s.z - 8.25, s.id * 1.4, 1 + s.id * 0.08),
    );
    const civic=[
      ()=>model('bunks',6.7,10.6,-2.65),
      ()=>combine([model('stall',6.7,10.6,-2.65),model('case',4.5,9.5),model('case',4.5,10.2)]),
      ()=>combine([model('case',-5,-10),model('case',-5,-10,0,.56),model('case',-6,-10)]),
      ()=>model('sock',rail.x-s.x-1.15,rail.z-s.z-1.95,Math.PI,11.4),
      ()=>combine([model('sign',-5.2,-10.1),model('case',-5.2,-10.1)])];
    staticMeshes.set('work'+s.id,civic[s.id]());
    staticMeshes.set('annex' + s.id, model('stall', -8.9, 9, -3.95));
  }
  const exclude = (x, z) => x > -70 && x < 99 && z > -106 && z < 90;
  const renderer = createLivingForest(canvas, null, { staticMeshes, exclude });
  if (!renderer) throw Error('WebGL2 unavailable');
  let frame = 0,
    previous = '',
    locals = [];
  const draw = (state, camera, elapsed, first) => {
    let p = state.p,
      near = sites.filter((s) => Math.hypot(s.x - p.x, s.z - p.z,s.y-p.y) < 86);
    const visible = near.map((s) => s.id);
    if(p.y>-63)visible.push('paths');
    if(p.y>-95)visible.push('trunk');
    for (const s of near) {
      if (Math.hypot(p.x - s.x, p.z - s.z) < 77) visible.push('grove' + s.id);
      if (state.works.includes(s.id)) visible.push('ripe' + s.id,'work'+s.id);
      if (state.orders?.[s.id]?.total >= 3) visible.push('annex' + s.id);
    }
    const district = near.filter((s) => Math.hypot(s.x - p.x, s.z - p.z) < 30);
    const town=district[0];
    const tool=(id,...args)=>move(new Float32Array(meshes[id]),...args);
    const key = district.map((s) => s.id).join(',') + '-' + state.day;
    let dynamic = [['life',life(state,elapsed,visible,cells)],['thermal', trail(p, elapsed)]];
    if (key !== previous || frame === 0) {
      previous = key;
      locals = combine(
        district.flatMap((s) =>
          spots.slice(0,4).map(([x, z], i) =>
            move(
              actor(resident(s.id, crewIndex(s.id, i, state.day)).look, 0),
              s.x + x,
              s.y,
              s.z + z,
              i === 5 ? 0.75 : Math.atan2(x, z),
            ),
          ),
        ),
      );
    }
    if (locals.length) dynamic.push(['people', locals]);
    if(town){
      const a=service(town), y=town.y;
      const touch=atCounter(p,town);
      const load=touch&&state.orders[town.id].day===state.day;
      const u=(Math.sin(elapsed*(load?3:1.65))+1)*.5;
      const wave=Math.cos(elapsed*1.4)*.5+.5;
      const goods=[
        move(actor(resident(town.id,crewIndex(town.id,4,state.day)).look,0,false,wave),town.x-2.65,y,town.z-8,Math.PI),
        tool('case',town.x-2.65,y+.87+.33*wave,town.z-7.57,0,.82),
        tool('sock',a.x+1.15,a.top+1.4,a.z-1.95,Math.sin(elapsed*1.8)*.17),
        move(actor(resident(town.id,crewIndex(town.id,5,state.day)).look,0,false,u),
          a.marketX+1.4,y,a.marketZ+1.37,-2.35),
        tool('case',a.marketX+1.68,y+.87+.33*u,a.marketZ+1.65,.75,.76),
      ];
      const mill=state.society.mills[town.id];
      for(let j=0;j<Math.ceil(mill.bins/2);j++)goods.push(tool('case',town.x-6.6+(j%3)*.69,y+.5*Math.floor(j/3),town.z-11,.12,.83));
      if(mill.sent&&town.id<4){
        const dest=sites[town.id+1],t=(elapsed*.06)%1;
        goods.push(tool('case',town.x+t*(dest.x-town.x)+3,y+4+22*t,town.z+t*(dest.z-town.z)+3,0,1.4));
      }
      if(state.orders[town.id].day===state.day || state.runs>0)
        goods.push(tool('case',a.marketX+2.33,y,a.marketZ+.54,.72));
      if(state.works.includes(1)&&town.id===1)goods.push(tool('case',town.x+4.5,y+.55,town.z+9.5+u));
      if(state.works.includes(4)&&town.id===4)goods.push(move(actor(32,0,false,wave),town.x-5,y,town.z-9.3,-1.1));
      if(state.campaign.ending==='commons'){
        const f=elapsed%6;
        goods.push(move(actor(11,elapsed*8),town.x-5.2+Math.min(f,3),y,town.z-8-Math.min(f,3),-.73));
      }
      if(state.campaign.ending==='charter')
        goods.push(tool('bell',town.x+3.4,y+4.3,town.z-12.55,elapsed));
      dynamic.push(['shift',combine(goods)]);
    }
    const heading = p.gliding && Math.hypot(p.vx,p.vz) > .4 ? Math.atan2(-p.vx,-p.vz) : state.facing;
    if(!first&&state.job&&state.job.mode!=='line'&&(state.job.mode==='sling'||state.pack.items[state.job.item].count))
      dynamic.push(['sling',tool('case',p.x+Math.sin(heading)*.31,p.y+.92,p.z+Math.cos(heading)*.31,heading,state.job.mode==='sling'?1:.65)]);
    if (!first)
      dynamic.push(['player', flyer(state,heading)]);
    renderer.beginFrame({ frame: ++frame });
    renderer.executePass({
      packet: { visible, dynamic, camera, elapsed, revision: frame, player: [p.x, p.y, p.z] },
    });
    const m = viewProjection(camera, camera.aspect||16/9, 1);
    return (x, y, z) => {
      const c = (i) => m[i] * x + m[i + 4] * y + m[i + 8] * z + m[i + 12],
        w = c(3);
      return w > 0 ? [50 + (50 * c(0)) / w, 50 - (50 * c(1)) / w] : null;
    };
  };
  return { draw, renderer };
}
