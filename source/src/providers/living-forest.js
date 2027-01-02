import {profile} from '../forest/physical.js';
import {skyCache} from './sky-cache.js';
import {streamCity} from '../city/stream.js';
import {storyActor,storyPilot,storyStatic,storyBatchCache} from '../forest/story-art.js';
import {barkStream} from './texture-stream.js';
import {skyProbe} from './probe.js';
import {qualityMode,nativePipeline} from './native.js';
import { frondMap } from '../forest/fronds.js';
import { frondVertex, frondFragment } from '../forest/epiphyte-light.js';
import {groveAtlas} from '../forest/grove-atlas.js';
import {woodVertex,woodFragment} from '../forest/solar.js';
import {sunPass} from './sun.js';
import {clusterMesh,selectClusters} from './forest-clusters.js';
import { growWood } from '../forest/wood.js';
import { tree } from '../game/canopy.js';
import { assertPresentationPacket } from '../game/presentation-projection.js';
import {
  cameraBasis,
  viewProjection,
  canopyGeometry,
  geometryForObject,
  objectTransform, isAnimatedProp,
  uiTexture,
} from './nexusgl-provider.js';
import {foliageTemplate,createFoliageBatches} from '../regions/foliage-instances.js';
import { createHabitat } from '../forest/habitat.js';
import { createVisibility } from '../forest/visibility.js';
import { generateTree } from '../forest/generator.js';
import { screen, sky, sprayTexture, horizon, farVertex, farFragment, bakeAtlas } from '../forest/sky.js';
import { vertex, fragment, setupSurface } from '../forest/surface.js';

import {program} from './program.js';

// Project the original object descriptors, including the animated puzzle and avatar.
function addProp(out, positions, color, m, material = 7) {
  const rgb = color
    .slice(1)
    .match(/../g)
    .map((c) => parseInt(c, 16) / 255);
  const point = (i) =>
    [0, 1, 2].map((k) =>
      m
        ? m[k] * positions[i] + m[k + 4] * positions[i + 1] + m[k + 8] * positions[i + 2] + m[k + 12]
        : positions[i + k],
    );
  for (let i = 0; i < positions.length; i += 9) {
    const a = point(i),
      b = point(i + 3),
      c = point(i + 6);
    const [x, y, z] = b.map((v, k) => v - a[k]),
      [u, v, w] = c.map((q, k) => q - a[k]);
    const n = [y * w - z * v, z * u - x * w, x * v - y * u],
      l = Math.hypot(...n) || 1;
    if (Math.abs(n[1]) > 0.95 * l) n[1] = Math.abs(n[1]);
    for (const p of [a, b, c]) out.push(...p, n[0] / l, n[1] / l, n[2] / l, rgb[0], rgb[1], material, rgb[2]);
  }
}

export function createLivingForest(canvas, graphics, expedition = null) {
  // A separate surface allows an intact WASM fallback on initialization failure.
  const world = document.createElement('canvas');
  const gl = world.getContext('webgl2', { alpha: false, antialias: false, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
  if (!gl) return null;
  let captures=null;
  const {lookahead}=profile('Streaming');
  const capital=expedition?.caverns?streamCity(gl):null;
  const wood=expedition?.caverns?program(gl,woodVertex,woodFragment):null;
  const leaves=wood?program(gl,frondVertex,frondFragment):null;
  const botanicalMap=wood?frondMap(gl):null;
  const surface = program(gl, vertex, fragment),
    air = program(gl, screen, sky),
    far = program(gl, farVertex, farFragment);
  const vault=skyCache(gl,program,air);
  const uniformCache=new WeakMap();
  const loc=(p,k)=>{
    if(!uniformCache.has(p))uniformCache.set(p,new Map());
    const uniforms=uniformCache.get(p);
    if(!uniforms.has(k))uniforms.set(k,gl.getUniformLocation(p,k));
    return uniforms.get(k);
  };
  const foliageBatches=expedition?.regional?createFoliageBatches():null;
  const meshes = new Map(),
    habitat = createHabitat(expedition?.seed ?? 73, expedition?.exclude),
    select = createVisibility();
  const geometry = new Map();
  const buffer = (type, data) => {
    const b = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, b);
    gl.bufferData(gl.ARRAY_BUFFER, data, type);
    return b;
  };
  function upload(key, data) {
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    const attr = (a, n, stride, offset) => {
      gl.enableVertexAttribArray(a);
      gl.vertexAttribPointer(a, n, gl.FLOAT, false, stride * 4, offset * 4);
    };
    const vb = buffer(gl.STATIC_DRAW, data);
    attr(0, 3, 10, 0);
    attr(1, 3, 10, 3);
    attr(2, 2, 10, 6);
    attr(3, 2, 10, 8);
    const ib = buffer(gl.DYNAMIC_DRAW, new Float32Array([0, 0, 0, 1, 0, 0.5]));
    attr(4, 4, 6, 0);
    attr(5, 2, 6, 4);
    gl.vertexAttribDivisor(4, 1);
    gl.vertexAttribDivisor(5, 1);
    const record = { vao, vb, ib, bytes:data.byteLength, count: data.length / 10 };
    meshes.set(key, record);
    return record;
  }
  // A resident grove owns one buffer. Replace it only on a real geometry change.
  const residents = new Map();
  // The indexed forest keeps vertex positions relative to the origin it
  // was baked against. A rebase only changes the per-instance translation.
  const shiftXYZ=new Float32Array(3);
  let transfers;
  let parked=new Set();
  function sync(regions,retained=new Set()) {
    if(benchmarking)transfers={cells:0,rim:0,horizon:0,other:0};
    for (const [key, prior] of residents) {
      if (regions.get(key) === prior) continue;
      const record = meshes.get(key);
      if(retained.has(prior))meshes.set(prior,record);
      else release(record);
      meshes.delete(key);
      residents.delete(key);
    }
    for (const [key, region] of regions) {
      if (residents.has(key)) continue;
      const cached=meshes.get(region);
      if(cached){
        meshes.delete(region);
        meshes.set(key,cached);
        residents.set(key,region);
        continue;
      }
      const record=upload(key, region.data);
      if(region.indices){
        record.indexed=true;
        record.indexBuffer=gl.createBuffer();
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,record.indexBuffer);
        gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,region.indices,gl.STATIC_DRAW);
        record.count=region.indices.length;
        record.bytes+=region.indices.byteLength;
      }
      if(transfers){
        const kind=key.startsWith('horizon/')?'horizon':/^(rim|fronds)\//.test(key)?'rim':
          /^-?\d+:-?\d+:-?\d+$/.test(key)?'cells':'other';
        transfers[kind]+=record.bytes;
      }
      residents.set(key, region);
    }
    // A parked buffer has an object key, never a draw or shadow ID.
    // Reuse removes it from that key before this eviction sweep.
    for(const region of parked){
      if(retained.has(region)||!meshes.has(region))continue;
      release(meshes.get(region));
      meshes.delete(region);
    }
    parked=retained;
  }
  function release(record){
    gl.deleteVertexArray(record.vao);
    gl.deleteBuffer(record.vb);
    gl.deleteBuffer(record.ib);
    if(record.indexed)gl.deleteBuffer(record.indexBuffer);
  }
  gl.useProgram(surface);
  const software = /swiftshader|llvmpipe/i.test(
    gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info')?.UNMASKED_RENDERER_WEBGL ?? gl.RENDERER),
  );
  const params=new URLSearchParams(location.search);
  const benchmarking=params.get('benchmark')==='1';
  if(benchmarking)window.__CANOPY_BUILD__=typeof __ATC_BUILD__==='string'?__ATC_BUILD__:null;
  const preset=params.get('quality')||(!software && expedition?.regional &&
    gl.getExtension('EXT_color_buffer_float') && canvas.clientWidth*devicePixelRatio<3840?'cinema':null);
  const mode=qualityMode(preset,Math.round(canvas.clientWidth*devicePixelRatio),
    Math.round(canvas.clientHeight*devicePixelRatio),software);
  if(expedition?.groveCards && !software && !expedition.reduced)captures=groveAtlas(gl,program);
  if(mode)captures?.reserve();
  const maps = setupSurface(gl, surface, { textureSize: 1024 });
  const bark=mode && typeof Worker==='function' ? barkStream(gl,maps) : null;
  const disposeProbe=skyProbe(gl,surface);
  const sun=sunPass(gl,program,surface,software,!!mode);
  const spray = gl.createTexture();
  gl.activeTexture(gl.TEXTURE5);
  gl.bindTexture(gl.TEXTURE_2D, spray);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, sprayTexture());
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.uniform1i(loc(surface, 'spray'), 5);
  gl.uniform1i(loc(surface, 'botanical'), 10);
  gl.activeTexture(gl.TEXTURE10);
  gl.bindTexture(gl.TEXTURE_2D,botanicalMap??spray);
  gl.activeTexture(gl.TEXTURE5);
  const template = (variant, lod) => {
    const t = generateTree(701 + Number(variant) * 137, lod);
    for (let i = 0; i < t.mesh.length; i += 10) {
      t.mesh[i] *= 0.29;
      t.mesh[i + 2] *= 0.29;
    }
    return t;
  };
  if (expedition) {
    for (const [id, mesh] of expedition.staticMeshes) {
      const batch=upload(id, mesh);
      if(batch.count<192) continue;
      batch.clusters=clusterMesh(mesh);
      batch.indexBuffer=gl.createBuffer();
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,batch.indexBuffer);
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,batch.clusters.indices.byteLength,gl.DYNAMIC_DRAW);
    }
  } else {
    const hero = generateTree(73, 0, tree).mesh;
    upload('hero', hero);
    // Omit fine sprays and hidden moss at long range on CPU rasterizers.
    const broad = growWood(73, 1, {
      ...tree,
      wood: [
        { ...tree.wood[0], path: [[-29, -310, -30, 20], [-17, -76, -26, 11], ...tree.wood[0].path] },
        ...tree.wood.slice(1),
      ],
    }).vertices;
    for (const leaf of tree.leaves) {
      for (const [u, v] of [
        [0, 0],
        [1, 0],
        [0, 1],
        [1, 0],
        [1, 1],
        [0, 1],
      ])
        broad.push(...leaf.tip, 0, 1, 0, u, v, 5, leaf.scale[0] * 1.75);
    }
    upload('broad', new Float32Array(broad));
  }
  const atlas = expedition?.depths ? document.createElement('canvas') : bakeAtlas([0, 1, 2, 3].map((i) => generateTree(701 + i * 137, 1)));
  const texture = gl.createTexture();
  gl.activeTexture(gl.TEXTURE7);
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, atlas);
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  gl.useProgram(far);
  gl.uniform1i(loc(far, 'atlas'), 7);
  upload(
    'far',
    new Float32Array(
      [
        [0, 0],
        [0, 1],
        [1, 1],
        [0, 0],
        [1, 1],
        [1, 0],
      ].flatMap((a) => [...a, 0, 0, 1, 0, 0, 0, 0, 0]),
    ),
  );
  for (const b of expedition ? [] : canopyGeometry()) {
    if (/^(wood|leaf)-/.test(b.id)) continue;
    const props = [];
    addProp(props, b.near, b.color);
    upload(b.id, new Float32Array(props));
  }
  const strip = gl.createTexture();
  const shadeMap=gl.createTexture();
  let previousTile;
  function solarData(program,next){
    const sky=next.sunlight;
    if(!sky)return;
    const tile=sky.tile;
    gl.activeTexture(gl.TEXTURE9);
    gl.bindTexture(gl.TEXTURE_2D,shadeMap);
    if(previousTile!==tile){
      gl.texImage2D(gl.TEXTURE_2D,0,gl.R8,tile.size,tile.size,0,gl.RED,gl.UNSIGNED_BYTE,tile.mask);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
      previousTile=tile;
    }
    gl.uniform1i(loc(program,'transmission'),9);
    gl.uniform4fv(loc(program,'atmosphere'),sky.atmosphere);
    gl.uniform4fv(loc(program,'weather'),sky.weather);
    gl.uniform1f(loc(program,'chamber'),sky.chamber??0);
    gl.uniform3fv(loc(program,'forestOrigin'),sky.origin??[0,0,0]);
    gl.uniform3fv(loc(program,'solarCenter'),sky.center);
    gl.uniform3fv(loc(program,'skyEye'),next.camera.position);
    gl.uniform4fv(loc(program,'pit'),sky.pit??[0,0,0,0]);
    if(program===surface){
      gl.uniform4fv(loc(program,'deckLight'),sky.deck);
      gl.uniform4fv(loc(program,'leafPalette'),sky.foliage??[0,0,0,0]);
      gl.uniform4fv(loc(program,'capLight[0]'),sky.bulbs);
    }
  }
  let anchor,
    bins=new Array(360).fill(0),
    bakedPopulation = 0;
  const hud = canvas.getContext('2d');
  const maxWidth = expedition?.reduced ? 768 : Math.min(
    1920,
    Math.max(960, Math.ceil((canvas.clientWidth * devicePixelRatio) / 16) * 16),
  );
  canvas.width = !expedition && mode ? mode.width : 1280;
  canvas.height = !expedition && mode ? mode.height : 720;
  world.width = mode?.width ?? (software ? (expedition ? 800 : 576) : maxWidth);
  world.height = mode?.height ?? (world.width * 9) / 16;
  const pipeline=mode && nativePipeline(gl,program,mode);
  if(mode)canvas.parentNode.dataset.quality=mode.name;
  world.className = 'forest-layer';
  canvas.before(world);
  world.addEventListener('webglcontextlost', () => {
    if(expedition?.regional)return; // The regional controller restores the current game in place.
    if(mode || expedition){
      const error=document.createElement('p');
      error.className='boot-error';
      error.textContent='Graphics context lost. Reload to resume from your last save.';
      canvas.parentNode.append(error);
      return;
    }
    const url = new URL(location.href);
    url.searchParams.set('renderer', 'wasm');
    location.replace(url);
  });
  let budgetWidth = expedition?.regional && software ? (expedition.reduced ? 480 : 800) : maxWidth;
  let pendingWidth = 0,
    packet = null,
    stats = null,
    completed = null,
    frame = 0,
    count = 0,
    fps = 0,
    last = performance.now(),
    signature = '',
    draws = 0,
    triangles = 0,
    submitted = 0;
  function draw(record, instances) {
    gl.bindVertexArray(record.vao);
    if (instances) {
      gl.bindBuffer(gl.ARRAY_BUFFER, record.ib);
      gl.bufferData(gl.ARRAY_BUFFER, instances, gl.DYNAMIC_DRAW);
    }
    if(record.indexed)gl.drawElementsInstanced(gl.TRIANGLES,record.count,gl.UNSIGNED_INT,0,1);
    else gl.drawArraysInstanced(gl.TRIANGLES, 0, record.count, instances ? instances.length / 6 : 1);
    draws++;
    triangles += (record.count / 3) * (instances ? instances.length / 6 : 1);
    if (instances) submitted += instances.length / 6;
  }
  const storyMeshes=expedition?null:storyStatic();
  const staticBatch=storyBatchCache();
  function props(next) {
    const fixed=[], entries=[];
    const out = [];
    for (const o of next.objects) {
      if (
        !o.visible ||
        o.id === 'atc:structure/split-trunk' ||
        (o.id === 'atc:blocker/descent-shutter' && next.story.flags.descent_lock_open)
      )
        continue;
      if(storyMeshes.has(o.id)){
        fixed.push(meshes.get(o.id)??upload(o.id,storyMeshes.get(o.id)));
        continue;
      }
      const role = o.metadata?.colorRole ?? 'structure';
      const color = role === 'structure' ? '#b78959' : (next.primitiveColors[role] ?? '#a7ad99');
      const material=role==='structure'?7:8;
      if(!isAnimatedProp(o.id)){
        entries.push({object:o,color,material});
        continue;
      }
      if(!geometry.has(o.id))geometry.set(o.id,geometryForObject(o).positions);
      addProp(out,geometry.get(o.id),color,objectTransform(o,next.elapsed),material);
    }
    const vertices=staticBatch(entries,(buffer,{object:o,color,material})=>{
      if(o.metadata?.visual?.shape==='character'){
        for(const v of storyActor(o))buffer.push(v);
      }else{
        addProp(buffer,geometryForObject(o).positions,color,objectTransform(o,0),material);
      }
    });
    const key='story-stationary';
    let batch=meshes.get(key);
    if(batch?.source!==vertices){
      if(batch){
        gl.deleteVertexArray(batch.vao);
        gl.deleteBuffer(batch.vb);
        gl.deleteBuffer(batch.ib);
        meshes.delete(key);
      }
      if(vertices.length){
        batch=upload(key,vertices);
        batch.source=vertices;
      }
    }
    if(vertices.length)fixed.push(batch);
    const pilot=next.avatar?.visible ? storyPilot(next.avatar) : null;
    const data = new Float32Array(out.length+(pilot?.length??0));
    data.set(out);
    if(pilot)data.set(pilot,out.length);
    let r = meshes.get('actors');
    if (!r) r = upload('actors', data);
    else {
      gl.bindBuffer(gl.ARRAY_BUFFER, r.vb);
      gl.bufferData(gl.ARRAY_BUFFER, data, gl.STREAM_DRAW);
      r.count = data.length / 10;
      r.bytes = data.byteLength;
    }
    return {fixed,moving:r};
  }
  let gpuMs=null, gpuSample=0;
  const timer=(expedition?.regional || mode) && gl.getExtension('EXT_disjoint_timer_query_webgl2');
  const queries=[];
  function render(next) {
    if (!mode && pendingWidth) {
      if(expedition)budgetWidth=pendingWidth;
      world.width = pendingWidth;
      world.height = (pendingWidth * 9) / 16;
      pendingWidth = 0;
    }
    const start = performance.now(),
      c = next.camera,
      aspect = mode ? mode.width/mode.height : c.aspect || 16/9;
    if(expedition && !mode){
      const height=expedition.review?Math.min(1080,Math.round(1280/aspect)):Math.max(1,Math.min(software?800:1440,Math.round(Math.sqrt((software?Math.min(360000,budgetWidth*budgetWidth*.5625):budgetWidth*budgetWidth*.5625)/aspect))));
      const width=Math.max(1,Math.round(height*aspect));
      if(world.width!==width)world.width=width;
      if(world.height!==height)world.height=height;
    }
    let timing;
    if (timer) {
      const disjoint=gl.getParameter(timer.GPU_DISJOINT_EXT);
      while (queries.length && (disjoint || gl.getQueryParameter(queries[0],gl.QUERY_RESULT_AVAILABLE))) {
        const q=queries.shift();
        gpuSample++;
        gpuMs=disjoint ? null : gl.getQueryParameter(q,gl.QUERY_RESULT)/1e6;
        gl.deleteQuery(q);
      }
      if(queries.length<4){
        timing=gl.createQuery();
        if(timing)gl.beginQuery(timer.TIME_ELAPSED_EXT,timing);
      }
    }
    // Section requests already account for wind and bank. Also prefetch
    // finishes before a fast crossing of a built district.
    const cap=next.capital;
    const approach=cap?Math.abs(Math.hypot(
      c.position[0]+cap.origin[0]-cap.well.x+(cap.vx||0)*lookahead,
      c.position[2]+cap.origin[2]-cap.well.z+(cap.vz||0)*lookahead)-cap.well.radius):Infinity;
    const textureUpload=bark?.tick(Math.min(next.materialDistance??0,approach),next.prewarmAtlas)??0;
    draws = triangles = submitted = 0;
    let woven=0;
    const { forward, right, up } = cameraBasis(c),
      s = Math.tan((c.fov * Math.PI) / 360);
    const vp = viewProjection(c, aspect, 1);
    for (let i = 2; i < 16; i += 4) vp[i] = 2 * vp[i] - vp[i + 1];
    // The regional horizon is only a distant silhouette. All nearby trees
    // are owned by the signed stream, including on origin changes.
    const cells = next.sunlight ? null : expedition?.regional ? (anchor ? null : habitat.update([0,96,0])) : habitat.update(c.position);
    if (!next.sunlight && (!anchor || (!expedition?.regional && Math.hypot(c.position[0] - anchor[0], c.position[2] - anchor[2]) > 75))) {
      gl.activeTexture(gl.TEXTURE6);
      gl.bindTexture(gl.TEXTURE_2D, strip);
      const panorama = horizon(cells, expedition?.regional ? [0,96,0] : c.position, atlas);
      bakedPopulation = panorama.population;
      bins = panorama.bins;
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, panorama);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.generateMipmap(gl.TEXTURE_2D);
      anchor = c.position;
    }
    const { batches, stats: metrics } = expedition?.regional
      ? {batches:[],stats:{totalTrees:next.regions.size}}
      : select(cells, { ...c, far: 186 }, aspect);
    const cards = [];
    if(expedition){
      if (next.regions) sync(next.regions,next.retained);
      const casters=(next.casters ?? next.visible).filter(id=>id!=='trunk'&&!String(id).startsWith('elder')).map(id=>meshes.get(id));
      const movingCasters=[];
      for (const [key, data] of next.dynamic) {
        let record = meshes.get(key);
        if (!record) record = upload(key, data);
        else if(record.pose!==data){
          gl.bindBuffer(gl.ARRAY_BUFFER, record.vb);
          gl.bufferData(gl.ARRAY_BUFFER, data, gl.STREAM_DRAW);
          record.count = data.length / 10;
          record.bytes=data.byteLength;
        }
        if(key==='market')record.pose=data;
        if(key!=='thermal')movingCasters.push(record);
      }
      sun.cast(next.player,casters,movingCasters,(record,count)=>{
        if(!count)return draw(record);
        gl.drawElements(gl.TRIANGLES,count,gl.UNSIGNED_INT,0);
        triangles+=count/3;
        draws++;
      });
    }
    const storyActors=expedition?null:props(next);
    if(storyActors && pipeline){
      sun.cast(c.position,['hero','walk','edges','living-boughs'].map(k=>meshes.get(k)).filter(Boolean).concat(storyActors.fixed),[storyActors.moving],draw);
    }
    if(captures){
      const cost=captures.prepare(next.groves);
      if(cost){draws+=10;triangles+=cost;}
    }
    vault.update(next.capital,c.position,next.elapsed);
    const jitter=pipeline?.begin(vp);
    const basis=[...right.map(v=>v*s*aspect),...up.map(v=>v*s),...forward];
    gl.viewport(0, 0, world.width, world.height);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.disable(gl.DEPTH_TEST);
    gl.bindVertexArray(null);
    gl.useProgram(air);
    solarData(air,next);
    vault.bind();
    gl.uniform1f(loc(air,'elevation'),next.elevation ?? c.position[1]);
    gl.uniform1i(loc(air, 'grove'), 6);
    gl.uniformMatrix3fv(loc(air, 'basis'), false, basis);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.enable(gl.DEPTH_TEST);
    function use(p) {
      gl.useProgram(p);
      gl.uniformMatrix4fv(loc(p, 'vp'), false, vp);
      gl.uniform3fv(loc(p, 'eye'), c.position);
      gl.uniform1f(loc(p, 'time'), next.elapsed);
    }
    const fades=captures?.render(next.groves,vp,c.position,
      next.sunlight.atmosphere[0]>380?[.05,.12,.16]:[.69,.8,.76]);
    if(fades){draws+=fades.size;triangles+=fades.size;}
    use(surface);
    solarData(surface,next);
    if (next.breeze) gl.uniform3fv(loc(surface, 'breeze'), next.breeze);
    if (next.climate) gl.uniform4fv(loc(surface, 'climate'), next.climate);
    if (expedition) {
      gl.uniform3fv(loc(surface, 'rider'), next.player);
      gl.uniform3fv(loc(surface, 'contactPoint'),next.player);
    }
    if (expedition) {
      gl.uniform1i(loc(surface,'chaseCutaway'),c.cutaway ? 1 : 0);
      for (const id of next.visible) {
        const record=meshes.get(id),group=record.clusters;
        if(record.indexed){
          const source=next.regions.get(id).backdropOrigin,base=next.sunlight?.origin;
          if(source&&base&&record.shiftBase!==base){
            if(record.shiftBase||source!==base){
              for(let j=0;j<3;j++)shiftXYZ[j]=source[j]-base[j];
              gl.bindBuffer(gl.ARRAY_BUFFER,record.ib);
              gl.bufferSubData(gl.ARRAY_BUFFER,0,shiftXYZ);
            }
            record.shiftBase=base;
          }
        }
        const fade=fades?.get(id);
        if(fade){
          const count=next.regions.get(id).woodCount;
          gl.bindVertexArray(record.vao);
          if(fade<1){
            gl.uniform1f(loc(surface,'cardFade'),fade);
            gl.drawArraysInstanced(gl.TRIANGLES,0,count,1);
            gl.uniform1f(loc(surface,'cardFade'),0);
            draws++;triangles+=count/3;
          }
          if(record.count>count){
            gl.drawArraysInstanced(gl.TRIANGLES,count,record.count-count,1);
            draws++;triangles+=(record.count-count)/3;
          }
          continue;
        }
        if(!group){draw(record);continue;}
        const dirty=selectClusters(group,vp);
        if(!group.count)continue;
        gl.bindVertexArray(record.vao);
        if(dirty)gl.bufferSubData(gl.ELEMENT_ARRAY_BUFFER,0,group.indices,0,group.count);
        gl.drawElementsInstanced(gl.TRIANGLES,group.count,gl.UNSIGNED_INT,0,1);
        triangles+=group.count/3;
        draws++;
      }
      gl.uniform1i(loc(surface,'chaseCutaway'),0);
      // Opaque trunk and settlement depth is ready before alpha testing.
      // All visible cells share at most three templates per distance band.
      if(foliageBatches&&next.sunlight){
        for(const g of foliageBatches(next,forward)){
          if(!g.used)continue;
          const model=meshes.get(g.key)??upload(g.key,foliageTemplate(g.type,g.level));
          draw(model,g.data.subarray(0,g.used));
          woven+=g.used/6;
        }
      }
      for(const [key] of next.dynamic)draw(meshes.get(key));
    } else {
      for(const mesh of storyActors.fixed)draw(mesh);
      draw(storyActors.moving);
      for (const key of [
        'walk',
        'edges',
        'living-boughs',
        software && Math.hypot(c.position[0] + 17, c.position[2] + 26) > 42 ? 'broad' : 'hero',
      ])
        draw(meshes.get(key));
      if (next.story.flags.descent_lock_open) draw(meshes.get('locked'));
    }
    for (const { lod, variant, data } of batches.sort((a, b) => a.lod - b.lod)) {
      if (lod === 4 || (software && lod === 3)) {
        for (let i = 0; i < data.length; i += 6) {
          const d = Math.hypot(data[i] - c.position[0], data[i + 2] - c.position[2]);
          if (d < 180) cards.push(...data.subarray(i, i + 6));
        }
        continue;
      }
      const key = lod + '-' + variant;
      draw(meshes.get(key) ?? upload(key, template(variant, lod).mesh), data);
    }
    // Put the rider, settlements and local cells in depth first. The
    // dense grove behind them can then skip occluded fragment work.
    const city=capital&&next.capital?capital.draw(next.capital,vp,c.position,next.elapsed,{used:textureUpload,height:world.height,fov:c.fov,hdr:!!pipeline,sky:next.sunlight}):null;
    if(city)draws+=city.calls;
    if(wood){
      use(wood);
      solarData(wood,next);
      gl.uniform1i(loc(wood,'barkMap'),0);
      gl.uniform1i(loc(wood,'barkNormal'),1);
      gl.uniform1i(loc(wood,'leafMap'),2);
      gl.uniform1i(loc(wood,'fibres'),8);
      // Static rows and horizon tiles stay in their original buffer space.
      // Only the camera-relative translation changes on an origin crossing.
      const shifted=(program,ids,fade)=>{
        const shift=loc(program,'meshShift'),base=next.sunlight.origin;
        let previous;
        for(const id of ids){
          if(fade?.get(id)===1)continue;
          const source=next.regions.get(id).origin??base;
          if(source!==previous){
            gl.uniform3f(shift,source[0]-base[0],source[1]-base[1],source[2]-base[2]);
            previous=source;
          }
          draw(meshes.get(id));
        }
      };
      shifted(wood,next.boughs,fades);
      use(leaves);
      solarData(leaves,next);
      gl.activeTexture(gl.TEXTURE10);
      gl.bindTexture(gl.TEXTURE_2D,botanicalMap);
      gl.uniform1i(loc(leaves,'vegetation'),10);
      gl.uniform1i(loc(leaves,'leafNormal'),3);
      gl.uniform3fv(loc(leaves,'breeze'),next.breeze);
      shifted(leaves,next.plants);
    }
    if (cards.length) {
      use(far);
      draw(meshes.get('far'), new Float32Array(cards));
    }
    if(pipeline) {
      pipeline.present({vp,c,basis,jitter,elapsed:next.elapsed,climate:next.climate,sky:next.sunlight,air:next.breeze,shadeMap});
      draws+=next.sunlight?.conditions?3:2;
    }
    if(timing){
      gl.endQuery(timer.TIME_ELAPSED_EXT);
      queries.push(timing);
    }
    const half = (Math.atan(s * aspect) * 180) / Math.PI;
    let sectorTrees = 0;
    for (let i = -Math.floor(half); i < Math.floor(half); i++)
      sectorTrees += bins[(((Math.round(180 - (c.yaw * 180) / Math.PI) + i) % 360) + 360) % 360];
    stats = {
      ...metrics,
      sectorTrees,
      submitted,
      submittedTriangles: triangles,
      bakedPopulation,
      software,
      cardCount: cards.length / 6+(fades?.size??0),groveAtlas:captures?.stats(),
      drawCount: draws + 1,city,
      textureUpload:textureUpload+(city?.detailBytes??0),bark:bark?.state??null,
      shadowCascades:mode?2:1,gpuMs,gpuSample,pipeline:pipeline?.info??null,
      drawingBuffer:[gl.drawingBufferWidth,gl.drawingBufferHeight],
      heroTriangles: (meshes.get('hero')?.count ?? meshes.get('trunk')?.count ?? 0) / 3,
    };
    count++;
    if (start - last > 900) {
      fps = Math.round((count * 1000) / (start - last));
      count = 0;
      last = start;
      if (!mode && (!software||expedition) && fps < 27 && (expedition?budgetWidth:world.width) > (software?608:720)) {
        // Resize before the next draw. Changing width clears the current frame.
        pendingWidth = Math.max(software?608:720, (expedition?budgetWidth:world.width) - 320);
      }
    }
    if (!expedition) {
      const id = JSON.stringify([
        next.ui.map((n) => (n.id === 'hud-stats' ? null : n)),
        fps,
        metrics.totalTrees,
      ]);
      if (signature !== id) {
        signature = id;
        const layers = next.ui.map((n) =>
          n.id === 'hud-slice'
            ? { ...n, text: 'LIVING FOREST  /  THE UPWARD SIGNAL' }
            : n.id === 'hud-legend-title'
              ? { ...n, text: 'MARKER KEY' }
              : n.id === 'hud-location'
                ? { ...n, scale: 1 }
                : n,
        );
        uiTexture({ ...next, ui: layers, treeCount: metrics.totalTrees }, canvas.width, canvas.height, fps, hud);
      }
    }
    packet = next;
    completed = {
      frame: next.revision,
      presented: true,
      presentedAt: performance.now(),
      renderWidth: world.width,
      renderHeight: world.height,
      measuredFps: fps,
      submissionMs: performance.now() - start,
    };
    if(benchmarking){
      let geometry=0;
      for(const record of meshes.values())geometry+=record.bytes;
      const bounds=world.getBoundingClientRect();
      const [w,h]=stats.drawingBuffer;
      window.__CANOPY_FRAME__={
        time:completed.presentedAt, cpu:completed.submissionMs, revision:next.revision,
        ...next.streamFrame, city, transfers, atlasCaptures:captures?.stats().captures, camera:[...c.position], yaw:c.yaw, material:bark?.state.status,
        availableBark:bark?.state.available,desiredTier:bark?.state.desired,barkSize:bark?.state.size,leafSize:bark?.state.leaf,
        horizonSize:vault.faceSize,textureBytes:(bark?.state.estimatedBytes??0)+(city?.textureBytes??0)+vault.bytes,texturePending:bark?.state.pending,
        format:pipeline?.info.format, history:pipeline?.info.history, buffer:[w,h],
        native:mode?.name==='4k' && w===3840 && h===2160 && !pipeline.info.dynamicResolution &&
          pipeline.info.format==='RGBA16F' && pipeline.info.history===2 && pipeline.info.temporalAA &&
          pipeline.info.width===w && pipeline.info.height===h &&
          Math.round(bounds.width*devicePixelRatio)===w && Math.round(bounds.height*devicePixelRatio)===h &&
          document.visibilityState==='visible' && !gl.isContextLost(),
        software, gpu:gpuMs, sample:gpuSample, geometry:geometry+(city?.residentBytes??0), upload:textureUpload+(city?.detailBytes??0),
        resident:bark?.state.status==='resident', triangles,draws,woven
      };
    }
  }
  return {
    id: 'atc:provider/living-forest',
    software, mode, benchmarking, get groveCards(){return !!captures && !captures.stats().failure;},
    capabilities: { backend: 'webgl2', instancing: true, bitmapUi: true, picking: true },
    initialize() {},
    beginFrame(f) {
      frame = f.frame;
    },
    executePass(p) {
      render(expedition ? p.packet : assertPresentationPacket(p.packet));
    },
    submitFrame() {},
    getPickContext: () => ({ packet }),
    getSnapshot: () => ({
      forest: stats,
      frame,
      completed,
      measuredFps: fps,
      lastRenderDurationMs: completed?.submissionMs,
    }),
    getCompletedFrame() {
      const copy = document.createElement('canvas');
      copy.width = mode?.width ?? canvas.width;
      copy.height = mode?.height ?? canvas.height;
      const ctx = copy.getContext('2d');
      ctx.drawImage(world, 0, 0, copy.width, copy.height);
      ctx.drawImage(canvas, 0, 0, copy.width,copy.height);
      return {
        width: copy.width,
        height: copy.height,
        pixels: ctx.getImageData(0, 0, copy.width, copy.height).data,
      };
    },
    reset() {
      packet = completed = null;
      pipeline?.reset();
      signature = '';
    },
    resizeSurface() {},
    dispose() {
      if(benchmarking){delete window.__CANOPY_FRAME__;delete window.__CANOPY_BUILD__;}
      for(const q of queries)gl.deleteQuery(q);
      vault.dispose();
      capital?.dispose();
      pipeline?.dispose();
      bark?.dispose();
      maps();
      sun.dispose();
      disposeProbe();
      gl.deleteTexture(spray);
      gl.deleteTexture(texture);
      gl.deleteTexture(strip);gl.deleteTexture(shadeMap);
      for (const { vao, ib, vb, indexBuffer, lightIndices } of meshes.values()) {
        if(indexBuffer) gl.deleteBuffer(indexBuffer);
        if(lightIndices) gl.deleteBuffer(lightIndices);
        gl.deleteBuffer(ib);
        gl.deleteBuffer(vb);
        gl.deleteVertexArray(vao);
      }
      if(wood){
        gl.deleteTexture(botanicalMap);
        gl.deleteProgram(leaves);
        captures?.dispose();
        gl.deleteProgram(wood);
      }
      for (const p of [surface, far, air]) gl.deleteProgram(p);
      world.remove();
      return graphics?.dispose();
    },
  };
}
