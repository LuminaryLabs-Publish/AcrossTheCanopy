import {pack} from './sections.js';
export {cityBatch} from './sections.js';
import {template} from './templates.js';
import {vertex,fragment} from './shading.js';

export function schedule(w,c,eye,vy,menu){
  if(Math.hypot(eye[0]-w.x,eye[2]-w.z)>w.maxReach+530||eye[1]<w.bottom-480)return [];
  const depth=w.top+c.offset-eye[1],band=Math.max(0,Math.min(c.layers-1,Math.floor(depth/w.height)));
  const lead=Math.max(-2,Math.min(2,vy*3/w.height));
  const rows=[];
  for(let i=-3;i<=(menu?5:4);i++){
    const j=band+i;
    if(j<0||j>=c.layers)continue;
    const d=Math.abs(i+lead);
    rows.push({j,lod:d<1.2?0:d<2.3?1:2,rank:Math.abs(i)+d});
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
  for(const key of ['vp','origin','eye','clock','grain','linearTarget'])uniforms[key]=gl.getUniformLocation(program,key);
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
  function upload(shape,data){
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
    return {vao,instances,count,size:data.length/20,shape};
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
  let worker=null,pending=null,ready=null;
  function stop(){
    worker?.terminate();
    worker=null;pending=null;ready=null;
  }
  if(!menu&&typeof Worker!=='undefined'){
    try{
      worker=new Worker(new URL('./stream-worker.js',import.meta.url),{type:'module'});
      worker.onerror=stop;
      worker.onmessage=({data})=>{
        if(data.error){stop();return}
        if(data.key===pending){ready=data;pending=null}
      };
    }catch{stop()}
  }
  function draw({well:w,city:c,origin,seconds,vy},vp,position,time){
    const eye=position.map((v,i)=>v+origin[i]);
    const wanted=schedule(w,c,eye,vy,menu),keep=new Set(),mist=[];
    const key=(j,lod)=>w.seed+'/'+j+'/'+lod;
    if(ready&&!wanted.some(r=>key(r.j,r.lod)===ready.key))ready=null;
    if(worker&&!pending&&!ready&&cache.size){
      const request=wanted.find(({j,lod})=>{
        const current=cache.get(j);
        return !current||current.seed!==w.seed||current.lod>lod;
      });
      if(request){
        const {j,lod}=request;
        pending=key(j,lod);
        try{worker.postMessage({well:w,city:c,j,lod,key:pending})}catch{stop()}
      }
    }
    let calls=0,instances=0,uploaded=0;
    gl.useProgram(program);
    gl.uniformMatrix4fv(uniforms.vp,false,vp);
    gl.uniform3fv(uniforms.origin,origin);gl.uniform3fv(uniforms.eye,eye);
    gl.uniform4f(uniforms.clock,time,seconds,c.liftSeconds,c.tramSeconds);
    gl.uniform1i(uniforms.linearTarget,menu?0:1);
    gl.activeTexture(gl.TEXTURE0+14);gl.bindTexture(gl.TEXTURE_2D,texture);gl.uniform1i(uniforms.grain,14);
    function issue(r){
      gl.bindVertexArray(r.vao);
      gl.drawArraysInstanced(gl.TRIANGLES,0,r.count,r.size);
      calls++;instances+=r.size;
    }
    for(const {j,lod} of wanted){
      keep.add(j);
      let item=cache.get(j);
      // One new gameplay section per frame. Keep previous detail available
      // until its replacement is ready. Never bake the rest of the well.
      const available=ready?.key===key(j,lod);
      if((!item||item.lod>lod||item.seed!==w.seed)&&(menu||uploaded===0)&&
        (available||!worker||cache.size===0)){
        const groups=available?ready.groups:pack(w,c,j,lod,menu);
        if(available)ready=null;
        const records=Array.from(groups,([k,v])=>upload(k,v));
        if(item)release(item.records);
        item={records,lod,seed:w.seed};
        cache.set(j,item);uploaded++;
      }
      if(item&&item.seed===w.seed)for(const r of item.records){
        if(r.shape==='vapor')mist.push(r);else issue(r);
      }
    }
    if(mist.length){
      gl.enable(gl.BLEND);gl.depthMask(false);
      gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);
      for(const r of mist)issue(r);
      gl.depthMask(true);gl.disable(gl.BLEND);
    }
    for(const [j,item]of cache)if(!keep.has(j)){release(item.records);cache.delete(j)}
    gl.bindVertexArray(null);gl.activeTexture(gl.TEXTURE0);
    return {calls,instances,bands:cache.size,uploaded,worker:!!worker};
  }
  return {draw,dispose(){
    stop();
    for(const item of cache.values())release(item.records);
    for(const {vbo} of shapes.values())gl.deleteBuffer(vbo);
    gl.deleteTexture(texture);gl.deleteProgram(program);
  }};
}
