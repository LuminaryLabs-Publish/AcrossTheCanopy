import {visibleBox} from '../providers/forest-clusters.js';
import {selectBand} from './lod.js';
import {detailStream} from './detail-stream.js';
import {profile} from '../forest/physical.js';
import {finishes} from '../forest/finishes.js';
import {pack} from './sections.js';
export {cityBatch} from './sections.js';
import {template} from './templates.js';
import {vertex,fragment} from './shading.js';

const fidelity=profile('LOD'),forecast=profile('Streaming');
export function schedule(w,c,eye,vy,menu,view={},cache=new Map()){
  if(Math.hypot(eye[0]-w.x,eye[2]-w.z)>w.maxReach+530||eye[1]<w.bottom-480)return [];
  const depth=w.top+c.offset-eye[1],band=Math.max(0,Math.min(c.layers-1,Math.floor(depth/w.height)));
  const lead=Math.max(-2,Math.min(2,vy*forecast.lookahead/w.height));
  const predicted=menu?eye:[eye[0]+(view.vx||0)*forecast.lookahead,
    eye[1]+lead*w.height,eye[2]+(view.vz||0)*forecast.lookahead];
  const rows=[];
  for(let i=-3;i<=(menu?5:4);i++){
    const j=band+i;
    if(j<0||j>=c.layers)continue;
    const d=Math.abs(i+lead);
    const prior=cache.get(j)?.lod;
    const lod=Math.min(selectBand(w,c,j,eye,view,prior),selectBand(w,c,j,predicted,view,prior));
    rows.push({j,lod,rank:Math.abs(i)+d});
  }
  return rows.sort((a,b)=>a.rank-b.rank);
}

function link(gl){
  const p=gl.createProgram();
  for(const [name,src]of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,fragment]]){
    const shader=gl.createShader(name);
    gl.shaderSource(shader,src);gl.compileShader(shader);
    if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(shader));
    gl.attachShader(p,shader);gl.deleteShader(shader);
  }
  gl.linkProgram(p);
  if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(p));
  return p;
}

export function streamCity(gl,menu=false){
  const program=link(gl),uniforms={};
  for(const key of ['vp','origin','eye','clock','grain','linearTarget','transition','shadeTile','lightCenter','shadowStrength'])uniforms[key]=gl.getUniformLocation(program,key);
  const keys=['timber','bark','leaf','timber','ceramic','steel','glass','timber','steel','steel','bronze','water','steel','leaf'];
  const params=keys.flatMap(k=>{
    const m=finishes[k];
    return [m.roughness,m.metallic,m.transmission??0,m.repeat];
  });
  gl.useProgram(program);
  gl.uniform4fv(gl.getUniformLocation(program,'surfaces[0]'),params);
  const detail=detailStream(gl);
  gl.uniform1f(gl.getUniformLocation(program,'repeatMetres'),detail.repeatMetres);
  gl.uniform1i(gl.getUniformLocation(program,'albedoRough'),13);
  gl.uniform1i(gl.getUniformLocation(program,'skyReflection'),11);
  gl.uniform1i(gl.getUniformLocation(program,'reliefAO'),15);
  const sun=profile('PBRMaterials');
  gl.uniform3f(gl.getUniformLocation(program,'lightScale'),sun.sunStrength,sun.indirect,sun.normalGain);
  const shapes=new Map(),cache=new Map();
  function buffer(arr){
    const b=gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER,b);
    gl.bufferData(gl.ARRAY_BUFFER,arr,gl.STATIC_DRAW);
    return b;
  }
  function attribute(index,n,stride,offset,rate){
    gl.enableVertexAttribArray(index);
    gl.vertexAttribPointer(index,n,gl.FLOAT,false,stride*4,offset*4);
    gl.vertexAttribDivisor(index,rate);
  }
  function upload(shape,data,bounds){
    if(!shapes.has(shape)){
      const vertices=template(shape);
      shapes.set(shape,{vbo:buffer(vertices),count:vertices.length/8});
    }
    const {vbo,count}=shapes.get(shape);
    const vao=gl.createVertexArray();
    gl.bindVertexArray(vao);gl.bindBuffer(gl.ARRAY_BUFFER,vbo);
    attribute(0,3,8,0,0);attribute(1,3,8,3,0);attribute(2,2,8,6,0);
    const instances=buffer(data);
    for(let i=0;i<5;i++)attribute(3+i,4,20,i*4,1);
    gl.bindVertexArray(null);
    return {vao,instances,count,size:data.length/20,shape,bounds};
  }
  const texture=gl.createTexture(),noise=new Uint8Array(65536);
  let rng=84631;
  for(let i=0;i<noise.length;i++){rng=(Math.imul(1664525,rng)+1013904223)>>>0;noise[i]=rng>>>24}
  const unit=gl.getParameter(gl.ACTIVE_TEXTURE);
  gl.activeTexture(gl.TEXTURE0+14);
  const saved=gl.getParameter(gl.TEXTURE_BINDING_2D);
  gl.bindTexture(gl.TEXTURE_2D,texture);
  gl.texImage2D(gl.TEXTURE_2D,0,gl.R8,256,256,0,gl.RED,gl.UNSIGNED_BYTE,noise);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.bindTexture(gl.TEXTURE_2D,saved);gl.activeTexture(unit);
  function release(records){
    for(const r of records){gl.deleteVertexArray(r.vao);gl.deleteBuffer(r.instances)}
  }
  function drop(item){release(item.records);if(item.previous)release(item.previous)}
  let worker=null;
  const pending=new Set(),ready=new Map();
  function stop(){
    worker?.terminate();
    worker=null;pending.clear();ready.clear();
  }
  if(!menu&&typeof Worker!=='undefined'){
    try{
      worker=new Worker(new URL('./stream-worker.js',import.meta.url),{type:'module'});
      worker.onerror=stop;
      worker.onmessage=({data})=>{
        if(data.error){stop();return}
        if(pending.delete(data.key))ready.set(data.key,data.groups);
      };
    }catch{stop()}
  }
  function draw({well:w,city:c,origin,seconds,vy,vx=0,vz=0},vp,position,time,view={}){
    const eye=position.map((v,i)=>v+origin[i]);
    const wanted=schedule(w,c,eye,vy,menu,{...view,vx,vz},cache),keep=new Set(),mist=[];
    const key=(j,lod)=>w.seed+'/'+j+'/'+lod;
    for(const k of ready.keys())if(!wanted.some(r=>k===key(r.j,r.lod)))ready.delete(k);
    if(worker&&cache.size)for(const {j,lod} of wanted){
      if(pending.size+ready.size>=forecast.maxPending)break;
      const current=cache.get(j),id=key(j,lod);
      if(current?.seed===w.seed&&(current.lod===lod||current.previous)||pending.has(id)||ready.has(id))continue;
      pending.add(id);
      try{worker.postMessage({well:w,city:c,j,lod,key:id})}catch{stop();break}
    }
    let calls=0,instances=0,uploaded=0,culled=0,geometryBytes=0;
    gl.useProgram(program);
    gl.uniformMatrix4fv(uniforms.vp,false,vp);
    gl.uniform3fv(uniforms.origin,origin);gl.uniform3fv(uniforms.eye,eye);
    gl.uniform4f(uniforms.clock,time,seconds,c.liftSeconds,c.tramSeconds);
    gl.uniform1i(uniforms.linearTarget,view.hdr?1:0);
    gl.uniform1i(uniforms.shadeTile,view.sky?9:14);
    gl.uniform2f(uniforms.lightCenter,view.sky?.center[0]??0,view.sky?.center[1]??0);
    gl.uniform1f(uniforms.shadowStrength,view.sky?1:0);
    const radial=Math.hypot(eye[0]-w.x,eye[2]-w.z);
    const detailBytes=detail.tick(wanted.length>0&&
      (menu||Math.abs(radial-w.radius)<520+Math.hypot(vx,vy,vz)*forecast.lookahead),view.used??0);
    const detailSize=detail.bind();
    gl.activeTexture(gl.TEXTURE14);gl.bindTexture(gl.TEXTURE_2D,texture);gl.uniform1i(uniforms.grain,14);
    function issue(r){
      if(!visibleBox(r.bounds,vp,origin[0],origin[1],origin[2])){culled+=r.size;return}
      gl.bindVertexArray(r.vao);
      gl.drawArraysInstanced(gl.TRIANGLES,0,r.count,r.size);
      calls++;instances+=r.size;
    }
    for(const {j,lod} of wanted){
      keep.add(j);
      let item=cache.get(j);
      // One new gameplay section per frame. Keep previous detail available
      // until its replacement is ready. Never bake the rest of the well.
      const available=ready.has(key(j,lod));
      if((!item||item.lod!==lod&&!item.previous||item.seed!==w.seed)&&(menu||uploaded===0)&&
        (available||!worker||cache.size===0)){
        const groups=available?ready.get(key(j,lod)):pack(w,c,j,lod,menu);
        if(available)ready.delete(key(j,lod));
        for(const [,data] of groups)geometryBytes+=data.byteLength;
        const records=Array.from(groups,([k,v,bounds])=>upload(k,v,bounds));
        const previous=item?.seed===w.seed?item.records:null;
        if(item&&!previous)drop(item);
        item={records,lod,seed:w.seed,previous,start:time};
        cache.set(j,item);uploaded++;
      }
      if(item&&item.seed===w.seed){
        const fade=item.previous?Math.min(1,Math.max(.0001,(time-item.start)/fidelity.fadeSeconds)):1;
        if(item.previous&&fade===1){release(item.previous);item.previous=null}
        const layer=(list,weight)=>{
          gl.uniform1f(uniforms.transition,weight);
          for(const r of list)if(r.shape==='vapor')mist.push([r,weight]);else issue(r);
        };
        if(item.previous)layer(item.previous,-fade);
        layer(item.records,fade);
      }
    }
    if(mist.length){
      gl.enable(gl.BLEND);gl.depthMask(false);
      gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);
      for(const [r,weight] of mist){gl.uniform1f(uniforms.transition,weight);issue(r)}
      gl.depthMask(true);gl.disable(gl.BLEND);
    }
    for(const [j,item]of cache)if(!keep.has(j)){drop(item);cache.delete(j)}
    gl.bindVertexArray(null);gl.activeTexture(gl.TEXTURE0);
    let residentBytes=0;
    for(const item of cache.values()){
      for(const r of item.records)residentBytes+=r.size*80;
      if(item.previous)for(const r of item.previous)residentBytes+=r.size*80;
    }
    return {calls,instances,culled,geometryBytes,residentBytes,textureBytes:detail.bytes,queued:pending.size+ready.size,detailSize,detailBytes,bands:cache.size,uploaded,worker:!!worker};
  }
  return {draw,dispose(){
    stop();
    for(const item of cache.values())drop(item);
    for(const {vbo} of shapes.values())gl.deleteBuffer(vbo);
    detail.dispose();gl.deleteTexture(texture);gl.deleteProgram(program);
  }};
}
