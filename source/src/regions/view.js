import {detailAt} from './structure.js';
import { growStand } from './growth.js';
import { longView } from './long-view.js';
import { canopyGarden } from './epiphytes.js';
import { archMesh } from './cavern-mesh.js';
import { boughs,forestField } from './caverns.js';
import { inhabited, wardAt } from './civilization.js';
import { streetscape, residents, skylineTowns } from './quarters.js';
import { fungi } from './fungi.js';
import { distantForest, solar, sunlight, visibility } from './skyline.js';
import { createLivingForest } from '../providers/living-forest.js';
import { regionalPilot } from './flight-pose.js';
import { biomeAt, siteAt, STEP, HEIGHT, TOP } from './atlas.js';
import { createStream, viewOf } from './stream.js';
import { timber } from './timber.js';
import { crossings, cabin } from './routes.js';
import { settlement, villageLife } from './village.js';
import { airAt } from './soar.js';
import { visitor } from './trade.js';
import { Joinery, brass, ink, cedar, hemp, glow, jade, paper, tint } from './village-mesh.js';

function assemble(chunks, x = 0, y = 0, z = 0) {
  const data = new Float32Array(chunks.reduce((sum, chunk) => sum + chunk.length, 0));
  let head = 0;
  for (const c of chunks) {
    data.set(c, head);
    head += c.length;
  }
  for (let i = 0; i < data.length; i += 10) {
    data[i] += x;
    data[i + 1] += y;
    data[i + 2] += z;
  }
  return data;
}

function gear(p, book) {
  const m = new Joinery(),
    c = Math.cos(p.facing),
    s = Math.sin(p.facing);
  const q = (u, h, v) => [p.x + c * u + s * v, p.y + h, p.z - s * u + c * v];
  if (book.rig === 'frame') {
    for (const w of [-0.25, 0.25]) {
      m.rod(q(w, 0.64, 0.28), q(w, 1.63, 0.28), 0.037, ink);
      m.rod(q(w, 0.7, 0.28), q(w, 0.7, 0.65), 0.041, brass);
    }
    if (book.cargo) {
      for (let n = 0; n < 4; n++) {
        const h = 0.75 + n * 0.19;
        m.rod(q(-0.31, h, 0.43), q(0.31, h, 0.43), 0.18, n % 2 ? cedar : jade, 4, 0.18, true);
      }
      for (const w of [-0.2, 0.2]) m.rod(q(w, 0.67, 0.62), q(w, 1.48, 0.62), 0.026, hemp);
    }
  }
  if (book.tool) {
    m.rod(q(0.34, 0.68, 0), q(0.45, 0.99, 0.06), 0.034, ink);
    for (const w of [-1, 1]) m.rod(q(0.45, 0.99, 0.06), q(0.46 + w * 0.07, 1.08, 0), 0.026, brass);
  }
  return m.finish();
}

// Windborne catkins follow the same uplift as the sail. Turquoise tips mark lift.
function weather(s, origin) {
  const { site, p, air, book } = s,
    out = new Joinery();
  const lift = airAt(site, site.x, site.y, site.z - 26, book.clock).y;
  const t = book.clock,
    x = site.x - origin[0],
    y = site.y - origin[1],
    z = site.z - origin[2];
  const blue = tint(0x81f0df, 11);
  for (let i = 0; i < 82; i++) {
    const d = i * 0.754877666,
      u = (d + t * (0.024 + 0.018 * lift)) % 1;
    const a = d * 6.283 + t * 0.65 + u * 2.2,
      r = 4 + 4.4 * Math.sin(i * 13) ** 2;
    const v = [x + Math.cos(a) * r, y - 7 + 32 * u, z - 26 + Math.sin(a) * r];
    const w = (1 - Math.abs(2 * u - 1)) * 0.13;
    out.tri(
      v,
      [v[0] + w, v[1] + 0.17, v[2] - w],
      [v[0] - 0.35 * Math.sin(a), v[1] + 0.16 * lift, v[2] + 0.35 * Math.cos(a)],
      i % 4 ? blue : glow,
    );
  }
  // Continuous ribbons of rising pollen reveal the open shaft even below the sun.
  if (site.well) {
    const well=site.well;
    for(let n=0;n<72;n++) {
      const a=n*2.4+t*.18, r=well.radius*(.8+.18*Math.sin(n*7+t*.33));
      const h=p.y+((t*4+n*23)%90)-45;
      if(h<well.bottom || h>well.top+35) continue;
      const X=well.x-origin[0]+r*Math.cos(a),Y=h-origin[1],Z=well.z-origin[2]+r*Math.sin(a);
      out.tri([X-.08,Y,Z],[X+.08,Y,Z],[X-.14*Math.sin(a),Y+.9,Z+.14*Math.cos(a)],blue);
    }
  }
  const vel = [air.x - p.vx, air.y - p.vy, air.z - p.vz];
  for (let n = 1; n <= (site.r8 ? 50 + site.r8.spores * (66 + 140 * site.r8.fungi) : 96); n++) {
    const point = [p.x, p.y, p.z].map(
      (v, i) =>
        ((((Math.sin(n * (i + 1) * 87.17) * 750 + t * [air.x * 0.38, -0.64, air.z * 0.48][i] - v) % 36) +
          54) %
          36) -
        18 +
        v -
        origin[i],
    );
    const tip = point.map((e, i) => e + vel[i] * (p.gliding ? .018+.034*Math.min(1,p.airspeed/32) : 0.011));
    const w = 0.019 + 0.024 * Math.cos(n) ** 2;
    out.tri(
      point,
      [point[0] + w, point[1] + w, point[2] + w],
      tip,
      site.r8?.fungi > 0.5 && n % 2 === 0 ? blue : n % 3 ? paper : glow,
    );
  }
  return out.finish();
}

import { chase } from './chase.js';
import { wellInfluence } from './forest-patterns.js';
export { chase };

export function openView(canvas, s) {
  const depths = s.config.version === 2;
  const towns=skylineTowns(s.config);
  const shadow = sunlight(s.config),
    horizon = distantForest(s.config);
  const reduced = new URLSearchParams(location.search).get('quality') === 'low';
  let ambient;
  const visible = new Map(),
    stream = createStream(s.config, siteAt);
  const renderer = createLivingForest(canvas, null, {
    regional: true, groveCards:!!s.config.wilds,
    caverns:s.config.caverns||s.config.wilds,
    review:(s.config.caverns||s.config.wilds) && new URLSearchParams(location.search).get('quality')==='review',
    depths,
    reduced,
    seed: s.config.seed,
    staticMeshes: [],
    exclude: () => false,
  });
  if (!renderer) throw Error('WebGL2 is required for the forest.');
  let origin = [0, 0, 0],
    frame = 0,
    climate = null,
    report = {},
    last = 0;
  const boom = {};
  const expansive=s.config.wilds?longView(s.config):null;
  const arches=new Map();
  const groups=(s.config.caverns||s.config.wilds)?boughs(s.config).groups:[];
  let archOrigin;
  const stats = () => ({ ...renderer.getSnapshot(), stream: stream.stats(), ...report });
  function draw(first, still) {
    const begin = performance.now(),
      { p, book, site, terrain } = s;
    const camera = chase(s, canvas.clientWidth / Math.max(1, canvas.clientHeight), first, still, boom);
    if(s.intro!==undefined){
      // Descend over the empty south approach, looking into the north walk.
      const t=Math.min(1,Math.max(0,(s.elapsed-s.intro)/12));
      const lift=1-t*t*(3-2*t);
      camera.position=[p.x+3.6*Math.sin(t*Math.PI),p.y+1.6+12*lift,p.z+4.14+12*lift];
      camera.pitch=-.07-.39*lift;
      camera.yaw=.17*Math.sin(t*Math.PI);
      camera.fov=70+9*lift;
    }
    const positions = [p.x, p.y, p.z];
    if (positions.some((v, i) => Math.abs(v - origin[i]) > 768)) {
      const next = positions.map((v) => Math.round(v / 1024) * 1024);
      for (const [id, old] of visible)
        visible.set(id, { ...old, data: assemble([old.data], ...origin.map((v, i) => v - next[i])) });
      origin = next;
    }
    const near = stream.update(p, camera).filter(r=>!r.site.empty);
    const chosen = new Set(near.map((r) => r.site.id));
    for (const id of visible.keys()) if (!chosen.has(id)) visible.delete(id);
    let builds = 0,
      bytes = 0;
    for (const { site: a, lod: requested, distance } of near) {
      const old = visible.get(a.id);
      // Keep the same simulation and landing geometry on low. Reserve detailed
      // village meshes for the approach, with hysteresis at the transition.
      const lod = reduced && depths && requested === 1 && distance > (old?.lod === 1 ? 145 : 124)
        ? 2
        : requested;
      if (old?.lod === lod && old.day === book.day) continue;
      if (builds && performance.now() - begin > 5) break;
      const record = terrain.terrain(a, book.day);
      const wood=timber(a,record.stand,lod);
      const data = assemble(
        [
          wood,
          ...(inhabited(a)?[settlement(a,lod),crossings(s.config,a,lod)]:[]),
          ...(s.config.cities?[streetscape(a,lod)]:[]),
          ...(depths ? [fungi(a, lod, record.stand, record.caps)] : []),
        ],
        a.x - origin[0],
        a.y - origin[1],
        a.z - origin[2],
      );
      visible.set(a.id, { data, lod, day: book.day,woodCount:wood.length/10,
        source:s.config.wilds && lod===2 ? ()=>timber(a,record.stand,0) : null });
      bytes += data.byteLength;
      builds++;
    }
    const built = performance.now();
    const player = positions.map((v, i) => v - origin[i]);
    const local = { ...p, x: player[0], y: player[1], z: player[2] };
    const actors = [];
    const casters = [];
    for (const { site: a, distance } of near) {
      if (visible.get(a.id)?.lod !== 0) {
        if(s.config.cities&&distance<200&&visible.has(a.id)&&inhabited(a)){
          actors.push(assemble([residents(a,book.clock,book,p,camera.position,true)],a.x-origin[0],a.y-origin[1],a.z-origin[2]));
        }
        continue;
      }
      if (distance < 64) casters.push(a.id);
      if (!inhabited(a)) continue;
      const localAir = airAt(a, a.x + 7, a.y + 9, a.z - 7, book.clock);
      const life = villageLife(a, visitor(book, a), localAir, book.clock);
      actors.push(assemble([life,...(s.config.cities?[residents(a,book.clock,book,p,camera.position)]:[])], a.x - origin[0], a.y - origin[1], a.z - origin[2]));
    }
    if (!first) {
      const flying = book.rig === 'glider' && !s.ride && !p.grounded;
      actors.push(regionalPilot(local, s.phase, flying, flying && book.tool));
      if (!flying) actors.push(gear(local, book));
    }
    if (s.ride) actors.push(cabin(local));
    const dynamic = [
      ['crew', assemble(actors)],
      ['thermal', weather(s, origin)],
    ];
    const habitat = biomeAt(s.config,p.x,p.y,p.z);
    const target = [habitat.light, habitat.moisture, habitat.gap, 1];
    const f = 1 - Math.exp(-3 * (s.elapsed - last));
    last = s.elapsed;
    climate = climate ? climate.map((v, i) => v + (target[i] - v) * f) : target;
    const elevation = camera.position[1];
    // Test in world coordinates before rebasing. Keep the block uploaded for
    // turns, but avoid drawing the forest behind the camera.
    const groves=[];
    const drawIds = [...visible.keys()],woodIds=[],plantIds=[];
    const frustum = depths && viewOf(camera, p);
    camera.position = camera.position.map((v, i) => v - origin[i]);
    let light,
      regions = visible,
      horizonCount = 0,
      daylight;
    if (depths) {
      const t = habitat.r8,
        tile = shadow(p),
        [u, v] = solar(...origin);
      const shaft = wellInfluence(site.well,p.x,p.y,p.z);
      const params = [t.mist*(1-.48*shaft), t.warmth, t.shafts+.35*shaft, t.cloudiness, t.nightTint, t.airglow];
      ambient = ambient ? ambient.map((x, i) => x + (params[i] - x) * f) : params;
      daylight = visibility(tile, p);
      const caps = terrain
        .terrain(site, book.day)
        .caps.filter((cap) => !cap.shelf)
        .slice(0, 4);
      const dx = site.x - origin[0],
        dy = site.y - origin[1],
        dz = site.z - origin[2];
      const bulbs = Array.from({ length: 4 }, (_, i) => {
        const cap = caps[i];
        return cap ? [dx + cap.x, dy + cap.y, dz + cap.z, 1 / (cap.r + 9) ** 2] : [0, 1e6, 0, 1];
      }).flat();
      const chamber=(s.config.caverns||s.config.wilds)?Math.min(1,Math.max(0,(forestField(s.config.seed).sample(...positions).open+360)/360)):0;
      light = {
        chamber, origin, pit:s.config.wilds && site.well ?
          [site.well.x-origin[0],site.well.z-origin[2],site.well.radius,site.well.bottom-origin[1]]:null, foliage:habitat.foliage,
        tile,
        bulbs,
        deck: [dx, dy, dz, inhabited(site)?0.6 + site.r8.beaconPower:0],
        center: [tile.x - u, tile.z - v, 1 + (s.config.seed % 127) + (book.civic?.bag.lantern?128:0)],
        atmosphere: [Math.max(0, 96 - elevation)*(1-.94*(habitat.environment?.shaft??0)), ...ambient.slice(0, 3)],
        weather: [...ambient.slice(3), s.elapsed],
      };
      const far = (s.config.caverns||s.config.wilds)&&site.spatial.open>80?new Map():horizon(p, origin, reduced || renderer.software);
      for (const id of far.keys()) {
        const [, i, j, k] = id.split('/').map(Number);
        const x = (4 * i + 1.5) * STEP - frustum.x;
        const y = TOP + (4 * j + 1.5) * HEIGHT - frustum.y;
        const z = (4 * k + 1.5) * STEP - frustum.z;
        // Four sites per dimension plus crown reach, stem drift and bank.
        if (frustum.visible(x, y, z, 310, 270)) {
          drawIds.push(id);
          horizonCount++;
        }
      }
      const skyline=s.config.cities&&(!site.empty||site.naturalCavern)?towns(site,p,origin):new Map();
      drawIds.push(...skyline.keys());
      regions = new Map([...visible, ...far,...skyline]);
      if(groups.length && (!s.config.wilds || p.y < -690)){
        if(archOrigin!==origin){arches.clear();archOrigin=origin;}
        const draws=[];
        groups.forEach((group,i)=>{
          const id='bough/'+i;
          const dz=group.z-frustum.z;
          const range=group.x===undefined?Math.abs(dz):Math.hypot(group.x-frustum.x,dz);
          if(group.x!==undefined&&range>2440)return;
          if(range>3380 || Math.abs(p.x)>4800 || Math.abs(p.y+2660)>3700)return;
          const tier=detailAt(range/(frustum.zoom||1));
          const lod=tier<=5?0:tier<=6?1:2;
          if(arches.get(id)?.lod!==lod){
            const source=archMesh(s.config,i,lod), offset=origin.map(x=>-x);
            const data=assemble([source],...offset);
            const plants=canopyGarden(source,s.config.seed,i,lod,s.config.volumetric);
            const garden=plants.length ? {data:assemble([plants],...offset)} : null;
            arches.set(id,{data,lod,garden});
            bytes+=data.byteLength+plants.byteLength;
          }
          regions.set(id,arches.get(id));
          if(arches.get(id).garden)regions.set('plants/'+id,arches.get(id).garden);
          if(group.x!==undefined ? frustum.visible(group.x-frustum.x,-2660-frustum.y,dz,1380,1750) :
            (Math.abs(frustum.fz)<.9 || dz*frustum.fz>-1050))draws.push([range,id]);
        });
        woodIds.push(...draws.sort((a,b)=>a[0]-b[0]).map(entry=>entry[1]));
        for(const id of woodIds)if(arches.get(id).garden)plantIds.push('plants/'+id);
      }
      if(expansive)bytes+=expansive(p,origin,frustum,regions,woodIds,plantIds,groves);
      camera.far = s.config.wilds?25400:s.config.cities?10500:reduced ? 1000 : 1480;
    }
    const queued = performance.now();

    if(expansive)for(const {site:a} of near){
      const entry=visible.get(a.id);
      if(!entry?.source||!entry.woodCount||Math.hypot(a.x-p.x,a.y-p.y,a.z-p.z)<140)continue;
      const offset=[a.x-origin[0],a.y-origin[1],a.z-origin[2]];
      // Spend the next capture on a stand the pilot is approaching.
      const range=Math.hypot(a.x-p.x-2*p.vx,a.y-p.y-2*p.vy,a.z-p.z-2*p.vz);
      groves.push({id:a.id,key:a.id+'/'+entry.day,offset,source:entry.source,range});
    }
    // Prewarm missing horizon addresses ahead of the flight reserve.
    // Keep resident keys unique while the structural fallback streams.
    if(expansive && (!site.empty||site.naturalCavern) && p.y<TOP+280){
      const reserved=new Set(near.map(x=>x.site.id));
      const speed=Math.hypot(p.vx,p.vz);
      const dx=speed>8?p.vx/speed:frustum.fx,dz=speed>8?p.vz/speed:frustum.fz;
      for(const reach of [360,490,640,780,965,1190,1410])for(const side of [0,115,-115]){
        const i=Math.round((p.x+reach*dx-side*dz)/STEP);
        const k=Math.round((p.z+reach*dz+side*dx)/STEP);
        const j=Math.min(0,Math.round((p.y+Math.max(-180,Math.min(180,p.vy*3))-TOP)/HEIGHT));


        const a=siteAt(s.config,i,j,k);
        if(a.empty||reserved.has(a.id))continue;
        reserved.add(a.id);
        const offset=[a.x-origin[0],a.y-origin[1],a.z-origin[2]];
        groves.push({id:a.id,key:'section/'+a.id+'/'+book.day,offset,range:reach*.35+Math.abs(side),
          source:()=>{
            const stand=growStand(a,book.day);
            return assemble([timber(a,stand,0),fungi(a,1,stand),
              ...(inhabited(a)?[settlement(a,1),crossings(s.config,a,1),streetscape(a,1)]:[])]);
          }});
      }
    }
    groves.sort((a,b)=>a.range-b.range);
    // Never request more captures than the atlas can retain.
    if(groves.length>64)groves.length=64;
    for(const item of groves)item.zoom=frustum.zoom||1;
    renderer.executePass({
      packet: {
        regions,groves,
        sunlight: light,
        visible: drawIds,
        boughs: woodIds,
        plants: plantIds,
        casters,
        dynamic,
        camera,
        player,
        elapsed: s.elapsed,
        breeze: [s.air.x, s.air.y, s.air.z],
        climate,
        elevation,
        revision: ++frame,
      },
    });
    const end = performance.now();
    if (builds) stream.observeLoad(end - begin);
    report = {
      port: wardAt(site)?.town.name, biome: habitat.name, cutaway: camera.cutaway,
      cameraBack: camera.back, cameraRoll: camera.roll,
      ready: visible.size,
      plantTriangles: plantIds.reduce((n,id)=>n+regions.get(id).data.length/30,0),
      horizonCount,
      daylight,
      builds,
      buildMs: built - begin,
      actorsMs: queued - built,
      uploadBytes: bytes,
      meshBytes: [...visible.values()].reduce((a, b) => a + b.data.byteLength, 0),
      submitMs: end - queued,
      frameMs: end - begin,
    };
  }
  return { draw, stats, biome: () => report.biome, dispose: renderer.dispose };
}
