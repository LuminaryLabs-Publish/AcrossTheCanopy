import {canopyMesh,planCanopy} from './dense.js';
import {rimForest} from '../living/rimwood.js';
import {sectionStream} from './sections.js';
import {budget} from '../forest/finishes.js';
import {vent} from '../living/thermals.js';
import {nearestSite} from './atlas.js';
import {skyState,planet,succession} from '../living/planet.js';
import {districtState} from '../living/seasons.js';
import {signalMast,hangingNursery,mastAnchor,gardenAnchor} from '../living/landmarks.js';
import {moths} from './pollinators.js';
import {cellStream,turnReserve} from './cell-stream.js';
import {placeCell} from './cell.js';
import {detailAt} from './structure.js';
import { growStand } from './growth.js';
import { longView } from './long-view.js';
import {sceneryStream} from './scenery-stream.js';
import {archPayload} from './arch-payload.js';
import { boughs,forestField } from './caverns.js';
import { inhabited, wardAt } from './civilization.js';
import {marketStream} from './market-stream.js';
import { streetscape, skylineTowns } from './quarters.js';
import { fungi } from './fungi.js';
import { distantForest, solar, sunlight, visibility } from './skyline.js';
import { createLivingForest } from '../providers/living-forest.js';
import { regionalPilot } from './flight-pose.js';
import { biomeAt, siteAt, STEP, HEIGHT, TOP } from './atlas.js';
import { createStream, viewOf } from './stream.js';
import {fallGeometry,fallCamera,opening} from '../living/fall.js';
import {fieldGeometry,prepareResources} from '../living/field.js';
import { proxyWood } from './timber.js';
import { crossings, cabin } from './routes.js';
import { settlement } from './village.js';
import { airAt } from './soar.js';
import { Joinery, brass, ink, cedar, hemp, glow, jade, paper, tint } from './village-mesh.js';

const assemble=placeCell;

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
  const plume=vent(site);
  if(plume){
    const hot=airAt(site,plume.x,plume.y+5,plume.z,t);
    for(let i=0;i<60;i++){
      const f=(i*.618+t*.05*Math.max(0,hot.y))%1;
      const a=i*2.4+t*.67;
      const tip=[plume.x-origin[0]+Math.sin(a)*4+hot.x*f,plume.y-origin[1]+f*17,
        plume.z-origin[2]+Math.cos(a)*4+hot.z*f];
      out.tri(tip,[tip[0]+.18,tip[1]+.03,tip[2]+.1],
        [tip[0]+hot.x*.09,tip[1]+hot.y*.09,tip[2]+hot.z*.09],i%4?brass:glow);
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
  if(s.config.living) {
    const rain=skyState(site,t).rain;
    for(let n=0;n<Math.floor(145*rain);n++) {
      const point=[p.x-origin[0]+((n*2.618+air.x*t*.1)%18+18)%18-9,
        p.y-origin[1]+((n*7.21-16*t)%17+17)%17-8,
        p.z-origin[2]+((n*5.852+air.z*t*.1)%18+18)%18-9];
      out.tri(point,[point[0]+.013,point[1],point[2]+.013],
        [point[0]-.013*air.x,point[1]+.27,point[2]-.013*air.z],tint(0x94baba));
    }
  }
  return out.finish();
}

import { chase } from './chase.js';
import { wellInfluence } from './forest-patterns.js';
export { chase };

export function openView(canvas, s, safeMode=false) {
  const depths = s.config.version === 2;

  const horizon=distantForest(s.config);
  const reduced = safeMode || new URLSearchParams(location.search).get('quality') === 'low';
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
  let rim,reserved,openingMesh;
  const cells=cellStream(s.config,s.terrain,renderer);
  const scenery=s.config.wilds?sceneryStream(s.config,new URLSearchParams(location.search).get('wilds')==='1'):null;
  const market=marketStream(s.config);
  const turns=renderer.mode && !reduced && s.config.cities?turnReserve():null;
  const towns=skylineTowns(s.config,scenery);
  const destination=s.fall?{x:s.home.x,y:s.home.y,z:s.home.z+5}:null;
  const shadow=sunlight(s.config,scenery,destination);
  const sections=sectionStream(cells);
  if(destination && s.config.living){
    const stand=s.terrain.terrain(s.home,s.book.day).stand;
    sections.prepare(s.home,s.book.day,stand);
    prepareResources(s.home,stand);
  }
  let origin = [0, 0, 0],
    frame = 0,
    climate = null,
    report = {},
    last = 0;
  const boom = {};
  const drift=[0,0,0];
  const expansive=s.config.wilds?longView(s.config,cells,scenery):null;
  const arches=new Map();
  const groups=(s.config.caverns||s.config.wilds)?boughs(s.config).groups:[];
  let archOrigin;
  const stats = () => ({ ...renderer.getSnapshot(), stream: stream.stats(), ...report });
  function draw(first, still) {
    const begin = performance.now(),
      { p, book, site, terrain } = s;
    const camera = chase(s, renderer.mode ? renderer.mode.width/renderer.mode.height : canvas.clientWidth / Math.max(1, canvas.clientHeight), first, still, boom);
    if(s.fall)fallCamera(camera,s.fall,still);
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
    const previousOrigin=origin;
    if (positions.some((v, i) => Math.abs(v - origin[i]) > 768)) {
      const next = positions.map((v) => Math.round(v / 1024) * 1024);
      origin = next;
    }
    let windChange;
    if(p.gliding && s.config.living) {
      const ahead=[p.x+p.vx,p.y+p.vy,p.z+p.vz];
      const wind=airAt(nearestSite(s.config,...ahead),...ahead,book.clock+1);
      windChange={x:wind.x-s.air.x,y:wind.y-s.air.y,z:wind.z-s.air.z};
    }
    const near = stream.update(p, camera,windChange).filter(r=>!r.site.empty);
    const chosen = new Set(near.map((r) => r.site.id));
    for (const id of visible.keys()) if (!chosen.has(id)) visible.delete(id);
    // A crossing can drop the whole old neighborhood. Only translate survivors.
    let rebased=0;
    if(previousOrigin!==origin)for(const [id,old] of visible){
      const data=assemble([old.data],...previousOrigin.map((n,i)=>n-origin[i]));
      visible.set(id,{...old,data});
      rebased+=data.byteLength;
    }
    const requests=near.map(({site,lod,distance})=>({
      site,lod:reduced && depths && lod===1 && distance>(visible.get(site.id)?.lod===1?145:124)?2:lod
    }));
    let landingOrigin;
    if(s.fall){
      const landing=[s.home.x,s.home.y,s.home.z+5];
      landingOrigin=landing.some((x,i)=>Math.abs(x-origin[i])>768)
        ?landing.map(x=>Math.round(x/1024)*1024):origin;
      cells.prepare(s.home,book.day);
      terrain.terrain(s.home,book.day);
    }else reserved=null;
    turns?.restore(requests,visible,book.day,origin);
    let {builds,bytes}=cells.pump(requests,visible,book.day,origin,stream.observeLoad);
    const retained=turns?.retain(visible,book.day);
    bytes+=rebased;
    const built = performance.now();
    const player = positions.map((v, i) => v - origin[i]);
    const local = { ...p, x: player[0], y: player[1], z: player[2] };
    const actors = [];
    if(s.fall){
      openingMesh??=new Joinery(24000);
      fallGeometry(s.fall,origin,openingMesh);
    }else{
      openingMesh=null;
      if(s.chronicle?.field)actors.push(fieldGeometry(s,origin));
    }
    const casters = [],places=[];
    for (const { site: a, distance } of near) {
      if(s.chronicle?.gardens[a.id]&&visible.has(a.id)&&distance<120){
        const wind=airAt(a,a.x+gardenAnchor.x,a.y+2,a.z+gardenAnchor.z,book.clock);
        const {supply}=districtState(a,book,s.chronicle);
        actors.push(assemble([hangingNursery(supply,wind,book.clock)],a.x-origin[0],a.y-origin[1],a.z-origin[2]));
      }
      if(s.chronicle?.masts[a.id]&&visible.has(a.id)){
        const wind=airAt(a,a.x+mastAnchor.x,a.y+7,a.z+mastAnchor.z,book.clock);
        actors.push(assemble([signalMast(wind,book.clock)],a.x-origin[0],a.y-origin[1],a.z-origin[2]));
      }
      if (visible.get(a.id)?.lod !== 0) {
        if(s.config.cities&&distance<200&&visible.has(a.id)&&inhabited(a)){
          places.push({site:a,simple:true});
        }
        continue;
      }
      if(distance<(renderer.mode?104:64))casters.push(a.id);
      if (!inhabited(a)) continue;
      places.push({site:a,simple:false});
    }
    let crowd;
    if(s.fall?.flight&&destination&&!places.length&&market.stats().worker&&
        s.fall.from[1]-p.y>opening.drop*.6){
      // Start posing the landing crew on approach. Do not submit the
      // offscreen crew until the corresponding deck is actually visible.
      market.update([{site:s.home,simple:false}],book,destination,
        [destination.x,destination.y+2,destination.z+4],landingOrigin);
    }else crowd=market.update(places,book,p,camera.position,origin);
    if (!first) {
      const flying = book.rig === 'glider' && !s.ride && !p.grounded;
      actors.push(regionalPilot(local, s.phase, flying, flying && book.tool));
      if (!flying) actors.push(gear(local, book));
    }
    if (s.ride) actors.push(cabin(local));
    if(!reduced && !site.empty && site.moisture>.28 && Math.abs(site.y-p.y)<14)
      actors.push(assemble([moths(site,book.clock,s.config.living?Math.min(14,succession(site,book.day).pollinators+districtState(site,book,s.chronicle).supply):6)],site.x-origin[0],site.y-origin[1],site.z-origin[2]));
    // Append the pilot to the same buffer as the moving fire scene.
    // Avoid reallocating and copying the whole Skywell on each frame.
    if(openingMesh)for(const part of actors){
      openingMesh.reserve(part.length);
      openingMesh.data.set(part,openingMesh.used);
      openingMesh.used+=part.length;
    }
    const dynamic = [
      ['crew', openingMesh?openingMesh.data.subarray(0,openingMesh.used):assemble(actors)],
      ['thermal', weather(s, origin)],
      ...(crowd?[['market',crowd]]:[]),
    ];
    const habitat = biomeAt(s.config,p.x,p.y,p.z);
    const conditions=skyState(site,book.clock);
    const target = [habitat.light, s.config.living?Math.min(1,habitat.moisture+.45*conditions.rain):habitat.moisture, habitat.gap, 1];
    const dt=Math.min(.2,s.elapsed-last);
    drift[0]+=s.air.x*dt;drift[1]+=s.air.y*dt;drift[2]+=s.air.z*dt;
    const f = 1 - Math.exp(-3 * (s.elapsed - last));
    last = s.elapsed;
    climate = climate ? climate.map((v, i) => v + (target[i] - v) * f) : target;
    const elevation = camera.position[1];
    // Test in world coordinates before rebasing. Keep the block uploaded for
    // turns, but avoid drawing the forest behind the camera.
    const timings=renderer.benchmarking?{}:null;
    const groves=[];
    const drawIds = [],woodIds=[],plantIds=[];
    const frustum = depths && viewOf(camera, p);
    // Keep the predictive reserve resident, including behind the pilot.
    // The margin includes projecting limbs, tall leaders and bridge endpoints.
    for(const {site:a} of near){
      if(!visible.has(a.id))continue;
      if(!frustum||frustum.visible(a.x-frustum.x,a.y-frustum.y,a.z-frustum.z,131,192))
        drawIds.push(a.id);
    }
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
      params[0]=params[0]*.79+.21*conditions.density;
      params[3]=params[3]*.69+.31*conditions.cloud;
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
        conditions,drift,cloudHeight:planet.climate.cloudHeight,
        daylight:Math.max(0,1-Math.max(0,TOP-elevation)/planet.climate.sunLimit),
        chamber, origin, pit:s.config.wilds && site.well ?
          [site.well.x-origin[0],site.well.z-origin[2],site.well.radius,site.well.bottom-origin[1]]:null, foliage:habitat.foliage,
        tile,
        bulbs,
        deck: [dx, dy, dz, inhabited(site)?0.6 + site.r8.beaconPower:0],
        center: [tile.x - u, tile.z - v, 1 + (s.config.seed % 127) + (book.civic?.bag.lantern?128:0)],
        atmosphere: [Math.max(0, 96 - elevation)*(1-.94*(habitat.environment?.shaft??0)), ...ambient.slice(0, 3)],
        weather: [...ambient.slice(3), s.elapsed],
      };
      if(timings)timings.actorMs=performance.now()-built;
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
      if(s.fall){
        // The landing is known throughout the fall. Stage its exact mesh
        // outside the draw and shadow lists, in the destination coordinates.
        if(!regions.has(s.home.id)){
          const prepared=cells.stage(s.home,book.day,landingOrigin);
          if(prepared){
            if(reserved!==prepared)bytes+=prepared.data.byteLength;
            regions.set(s.home.id,prepared);
            reserved=prepared;
          }
        }
        if(rim?.origin!==origin || !rim.from.every((x,i)=>x===s.fall.from[i])){
          rim={origin,from:s.fall.from,data:rimForest(s.fall.from,origin)};
          bytes+=rim.data.byteLength;
        }
        regions.set('skywell-rim',rim);
        drawIds.push('skywell-rim');
      }else rim=null;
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
            const task={id:id+'/'+lod,kind:'arch',origin,i,lod};
            const build=()=>archPayload(s.config,task);
            const mesh=scenery?scenery.take(task,range,build):build();
            if(mesh){
              const {data,plants}=mesh;
              arches.set(id,{data,lod,garden:plants?{data:plants}:null});
              bytes+=data.byteLength+(plants?.byteLength??0);
            }else if(!arches.has(id))return;
          }
          regions.set(id,arches.get(id));
          if(arches.get(id).garden)regions.set('plants/'+id,arches.get(id).garden);
          if(group.x!==undefined ? frustum.visible(group.x-frustum.x,-2660-frustum.y,dz,1380,1750) :
            (Math.abs(frustum.fz)<.9 || dz*frustum.fz>-1050))draws.push([range,id]);
        });
        woodIds.push(...draws.sort((a,b)=>a[0]-b[0]).map(entry=>entry[1]));
        for(const id of woodIds)if(arches.get(id).garden)plantIds.push('plants/'+id);
      }
      if(timings)timings.beforeRim=performance.now()-built;
      if(expansive)bytes+=expansive(p,origin,frustum,regions,woodIds,plantIds,groves);
      camera.far = s.config.wilds?25400:s.config.cities?10500:reduced ? 1000 : 1480;
    }
    scenery?.flush();
    const queued = performance.now();

    const detail=s.config.living && frustum && regions!==visible ?
      sections.update(near,terrain,book.day,origin,p,frustum.zoom,regions,drawIds,budget.uploads-bytes,stream.stats().latencyMs,windChange):null;
    if(detail)bytes+=detail.bytes;
    if(expansive && renderer.groveCards)for(const {site:a} of near){
      const entry=visible.get(a.id);
      if(!entry?.source||!entry.woodCount||Math.hypot(a.x-p.x,a.y-p.y,a.z-p.z)<140)continue;
      const offset=[a.x-origin[0],a.y-origin[1],a.z-origin[2]];
      // Spend the next capture on a stand the pilot is approaching.
      const range=Math.hypot(a.x-p.x-2*p.vx,a.y-p.y-2*p.vy,a.z-p.z-2*p.vz);
      groves.push({id:a.id,key:a.id+'/'+entry.day,offset,source:()=>cells.card(a,entry.day,'grove',entry.source),range});
    }
    // Prewarm missing horizon addresses ahead of the flight reserve.
    // Keep resident keys unique while the structural fallback streams.
    if(expansive && renderer.groveCards && (!site.empty||site.naturalCavern) && p.y<TOP+280){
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
          source:()=>cells.card(a,book.day,'section',()=>{
            const stand=growStand(a,book.day);
            return assemble([proxyWood(a,stand),fungi(a,2,stand),
              ...(s.config.living?[canopyMesh(planCanopy(a,stand),2)]:[]),
              ...(inhabited(a)?[settlement(a,1),crossings(s.config,a,1),streetscape(a,1)]:[])]);
          })});
      }
    }
    groves.sort((a,b)=>a.range-b.range);
    // Never request more captures than the atlas can retain.
    if(groves.length>64)groves.length=64;
    for(const item of groves)item.zoom=frustum.zoom||1;
    renderer.executePass({
      packet: {
        regions,groves,retained,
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
        streamFrame:renderer.benchmarking ? {cellBytes:bytes,buildMs:built-begin,
          ...timings,turnReserve:turns?.stats(),sceneryMs:queued-built,detailMs:performance.now()-queued,sceneryWorker:scenery?.stats().worker,
          marketWorker:market.stats().worker,marketBytes:crowd?.byteLength??0,
          sectionCount:detail?.resident??0,sectionBytes:detail?.bytes??0,
          sectionWorker:detail?.worker??false,sectionWaiting:detail?.waiting??0,
          queued:cells.stats().pending,worker:cells.stats().worker,gliding:p.gliding,
          speed:p.airspeed??0,site:site.id} : undefined,
      },
    });
    const end = performance.now();

    report = {
      port: wardAt(site)?.town.name, biome: habitat.name, cutaway: camera.cutaway,
      cameraBack: camera.back, cameraRoll: camera.roll,
      ready: visible.size, generation:cells.stats(), sections:detail,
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
  return { draw, stats, cave:()=>scenery?.cave(), biome: () => report.biome, dispose(){market.dispose();scenery?.dispose();cells.dispose();renderer.dispose();} };
}
