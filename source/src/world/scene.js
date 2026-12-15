import meshes from './market-mesh.js';
import { crewIndex } from './commons.js';
import { sites, bridges, spots, service, atCounter } from './sites.js';
import { resident } from './people.js';
import { actor } from './actors.js';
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
    for (let j = 0; j < 5; j++) {
      const f = (elapsed * 0.42 + j * 0.2) % 1;
      const y = t.y + 0.025 + (j === 0 ? 0 : 3.2 * f),
        r = j === 0 ? 1.5 : 0.42 + f * 0.85;
      for (let i = 0; i < 32; i++) {
        const a = i * 0.19635 + elapsed,
          b = a + 0.199,
          at = (w, k) => arc(service(t).ventX, y, service(t).ventZ, w, k);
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
    // Reveal the thickness of both rails even when sighting along the bridge.
    for (const w of [-width / 2, width / 2]) {
      const timber = [0.39, 0.21, 8, 0.105],
        cap = [0.94, 0.7, 8, 0.24];
      for (let k = 0; k <= 10; k++) {
        const l = 15 + 3.4 * k;
        face(
          point(l, w - 0.12, -0.22),
          point(l, w + 0.12, -0.22),
          point(l, w + 0.12, 1.25),
          point(l, w - 0.12, 1.25),
          timber,
        );
        face(
          point(l, w - 0.16, 1.11),
          point(l, w + 0.16, 1.11),
          point(l, w + 0.16, 1.28),
          point(l, w - 0.16, 1.28),
          cap,
        );
      }
      face(
        point(15, w - 0.09, 1.04),
        point(15, w + 0.09, 1.04),
        point(49, w + 0.09, 1.04),
        point(49, w - 0.09, 1.04),
        cap,
      );
    }
    for (let i = 0; i < 50; i++) {
      const l = 15 + 0.68 * i,
        r = l + 0.68,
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
        for (const h of [0.96, -0.14])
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
  const exclude = (x, z) => x > -35 && x < 99 && z > -106 && z < 90;
  const renderer = createLivingForest(canvas, null, { staticMeshes, exclude });
  if (!renderer) throw Error('WebGL2 unavailable');
  let frame = 0,
    previous = '',
    locals = [];
  const draw = (state, camera, elapsed, first) => {
    let p = state.p,
      near = sites.filter((s) => Math.hypot(s.x - p.x, s.z - p.z) < 86);
    const visible = ['trunk', 'paths', ...near.map((s) => s.id)];
    for (const s of near) {
      if (Math.hypot(p.x - s.x, p.z - s.z) < 55) visible.push('grove' + s.id);
      if (state.works.includes(s.id)) visible.push('ripe' + s.id,'work'+s.id);
      if (state.orders?.[s.id]?.total >= 3) visible.push('annex' + s.id);
    }
    const district = near.filter((s) => Math.hypot(s.x - p.x, s.z - p.z) < 30);
    const town=district[0];
    const tool=(id,...args)=>move(new Float32Array(meshes[id]),...args);
    const key = district.map((s) => s.id).join(',') + '-' + state.day;
    let dynamic = [['thermal', trail(p, elapsed)]];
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
    if(!first&&state.job&&state.job.mode!=='line'&&(state.job.mode==='sling'||state.pack.items[state.job.item].count))
      dynamic.push(['sling',tool('case',p.x+Math.sin(state.facing)*.31,p.y+.92,p.z+Math.cos(state.facing)*.31,state.facing,state.job.mode==='sling'?1:.65)]);
    if (!first)
      dynamic.push(['player', move(actor(42, state.phase, p.gliding), p.x, p.y, p.z, state.facing)]);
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
