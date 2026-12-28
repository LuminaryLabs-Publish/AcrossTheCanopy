// Per-grove orthographic depth cards. Coordinates are local to the grove,
// so camera rebasing never invalidates a capture.
export const axes=Array.from({length:10},(_,i)=>i<8?[Math.sin(i*Math.PI/4),0,Math.cos(i*Math.PI/4)]:[0,i===8?1:-1,0]);
export function bounds(a){
  const lo=[Infinity,Infinity,Infinity],hi=lo.map(x=>-x);
  for(let i=0;i<a.length;i+=10)for(let j=0;j<3;j++){
    lo[j]=Math.min(lo[j],a[i+j]);hi[j]=Math.max(hi[j],a[i+j]);
  }
  const center=lo.map((x,i)=>(x+hi[i])/2);
  return {center,radius:Math.hypot(...hi.map((x,i)=>x-center[i]))*1.04};
}
const captureVS=`#version 300 es
layout(location=0) in vec3 p;
layout(location=1) in vec3 n;
layout(location=2) in vec2 paint;
layout(location=3) in vec2 mat;
uniform vec4 sphere;
uniform mat3 basis;
out vec3 pigment;
void main(){
 vec3 s=(p-sphere.xyz)*basis/sphere.w;
 gl_Position=vec4(s.xy,-s.z,1.);
 float lit=.62+.38*abs(dot(n,normalize(vec3(.6,.8,.2))));
 pigment=mat.x==38.?vec3(paint,mat.y)*lit:(mat.x==1.||mat.x==4.||mat.x==35.?vec3(.34,.59,.18):vec3(.32,.21,.14))*lit;
}`;
const captureFS=`#version 300 es
precision highp float;
in vec3 pigment;
out vec4 color;
void main(){color=vec4(pigment,1.-gl_FragCoord.z);}`;
const cardVS=`#version 300 es
uniform vec4 sphere;
uniform mat4 vp;
uniform mat3 frame;
out vec3 plane;
void main(){
 vec2 corner=vec2(float((gl_VertexID<<1)&2),float(gl_VertexID&2))*2.-1.;
 plane=frame*vec3(corner,0.);
 gl_Position=vp*vec4(sphere.xyz+plane*sphere.w,1.);
}`;
const cardFS=`#version 300 es
precision highp float;
uniform sampler2D atlas;
uniform mat3 basis[2];
uniform vec2 tile[2];
uniform vec4 sphere;
uniform vec3 eye,mist;
uniform mat4 vp;
uniform float blend,fade,regional;
in vec3 plane;
out vec4 color;
void main(){
 float d=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))));
 if(dot(plane,plane)>1.||d>=fade)discard;
 int view=int(fract(d*7.)<blend);
 vec3 ray=normalize(sphere.xyz+plane*sphere.w-eye);
 for(int pass=0;pass<2;pass++){
   int i=pass==0?view:1-view;
   vec3 a=plane*basis[i],b=ray*basis[i];
   if(b.z>-.25)continue;
   vec2 uv=a.xy-b.xy*a.z/b.z;
   vec4 pixel=vec4(0.);
   for(int j=0;j<3;j++){
     if(any(greaterThan(abs(uv),vec2(.999)))){pixel.a=0.;break;}
     pixel=texture(atlas,(tile[i]+uv*.5+.5)/vec2(5.,2.));
     if(pixel.a==0.)break;
     uv=a.xy+b.xy*(pixel.a*2.-1.-a.z)/b.z;
   }
   if(pixel.a==0.)continue;
   vec3 pos=sphere.xyz+sphere.w*(basis[i]*vec3(uv,pixel.a*2.-1.));
   vec4 clip=vp*vec4(pos,1.);
   gl_FragDepth=.5+.5*clip.z/clip.w;
   color=vec4(mix(pixel.rgb,mist,1.-exp(-length(pos-eye)*mix(.00145,.00022,regional))),1.);
   return;
 }
 discard;
}`;
const cross=([x,y,z],[u,v,w])=>[y*w-z*v,z*u-x*w,x*v-y*u];
function frame(n){
  const h=cross(Math.abs(n[1])>.99?[0,0,1]:[0,1,0],n);
  const l=Math.hypot(...h),r=h.map(x=>x/l);
  return [...r,...cross(n,r),...n];
}
export function groveAtlas(gl,program){
  const bake=program(gl,captureVS,captureFS),card=program(gl,cardVS,cardFS);
  const cache=new Map(),size=96,W=size*5,H=size*2;
  const free=[];
  const depth=gl.createRenderbuffer(),vao=gl.createVertexArray(),vb=gl.createBuffer();
  gl.bindRenderbuffer(gl.RENDERBUFFER,depth);
  gl.renderbufferStorage(gl.RENDERBUFFER,gl.DEPTH_COMPONENT24,W,H);
  gl.bindVertexArray(vao);gl.bindBuffer(gl.ARRAY_BUFFER,vb);
  for(const [id,count,start] of [[0,3,0],[1,3,3],[2,2,6],[3,2,8]]){
    gl.enableVertexAttribArray(id);gl.vertexAttribPointer(id,count,gl.FLOAT,false,40,start*4);
  }
  gl.bindVertexArray(null);
  const uniforms=new Map([[bake,new Map()],[card,new Map()]]);
  const uniform=(p,k)=>{
    const bindings=uniforms.get(p);
    if(!bindings.has(k))bindings.set(k,gl.getUniformLocation(p,k));
    return bindings.get(k);
  };
  const capacity=gl.getExtension('WEBGL_compressed_texture_s3tc_srgb')?160:88;
  let failure=null;
  let captures=0;
  // Give every colour tile a permanent attachment. Reattaching a tile
  // forces synchronous validation against all preceding GPU work. Depth is
  // shared because only one capture executes at a time, and clears it.
  function release({texture,fbo}){
    if(fbo)gl.deleteFramebuffer(fbo);
    if(texture)gl.deleteTexture(texture);
  }
  function drain(){
    for(const entry of cache.values())release(entry);
    cache.clear();
    while(free.length)release(free.pop());
  }
  function allocate(){
    const texture=gl.createTexture(),fbo=gl.createFramebuffer();
    if(texture && fbo && depth!==null){
      gl.activeTexture(gl.TEXTURE11);
      gl.bindTexture(gl.TEXTURE_2D,texture);
      gl.texStorage2D(gl.TEXTURE_2D,1,gl.RGBA8,W,H);
      for(const p of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER])gl.texParameteri(gl.TEXTURE_2D,p,gl.NEAREST);
      gl.bindFramebuffer(gl.FRAMEBUFFER,fbo);
      gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,texture,0);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.RENDERBUFFER,depth);
      const status=gl.checkFramebufferStatus(gl.FRAMEBUFFER);
      gl.bindFramebuffer(gl.FRAMEBUFFER,null);
      if(status===gl.FRAMEBUFFER_COMPLETE && !gl.isContextLost())return {texture,fbo};
      failure={status,lost:gl.isContextLost(),width:W,height:H};
    }else failure='grove target allocation';
    gl.bindFramebuffer(gl.FRAMEBUFFER,null);
    release({texture,fbo});
    drain();
    console.warn('Grove cards disabled',failure);
    return null;
  }
  function capture(item){
    const source=item.source();
    if(!source)return 0;
    const data=source.vertices??source;
    if(!data.length)return 0;
    const {center,radius}=source.bounds??bounds(data);
    let slot;
    if(cache.size===capacity){
      const key=cache.keys().next().value;
      slot=cache.get(key);
      cache.delete(key);
    }else slot=free.pop()??allocate();
    if(!slot)return 0;
    gl.bindFramebuffer(gl.FRAMEBUFFER,slot.fbo);
    gl.clearBufferfv(gl.COLOR,0,[0,0,0,0]);gl.clearBufferfv(gl.DEPTH,0,[1]);
    gl.enable(gl.DEPTH_TEST);gl.useProgram(bake);gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER,vb);gl.bufferData(gl.ARRAY_BUFFER,data,gl.STREAM_DRAW);
    gl.uniform4fv(uniform(bake,'sphere'),[...center,radius]);
    axes.forEach((n,i)=>{
      gl.viewport(i%5*size,Math.floor(i/5)*size,size,size);
      gl.uniformMatrix3fv(uniform(bake,'basis'),false,frame(n));
      gl.drawArrays(gl.TRIANGLES,0,data.length/10);
    });
    gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.bindVertexArray(null);
    cache.set(item.key,{texture:slot.texture,fbo:slot.fbo,center,radius});captures++;
    return data.length/3;
  }
  return {
    // Allocate once before the first playable frame on high-end profiles.
    // The total is still bounded by the existing LRU capacity.
    reserve(){
      if(failure || free.length+cache.size===capacity)return;
      gl.activeTexture(gl.TEXTURE11);
      while(!failure && free.length+cache.size<capacity){
        const slot=allocate();
        if(slot)free.push(slot);
      }
      gl.bindTexture(gl.TEXTURE_2D,null);
    },
    prepare(items){
      if(failure || gl.isContextLost())return 0;
      const next=items.find(x=>!cache.has(x.key));
      return next?capture(next):0;
    },
    render(items,vp,eye,mist){
      const fades=new Map();
      if(failure||!items.length)return fades;
      gl.bindVertexArray(null);gl.useProgram(card);gl.activeTexture(gl.TEXTURE11);
      const loc=k=>uniform(card,k);
      gl.uniform1i(loc('atlas'),11);gl.uniformMatrix4fv(loc('vp'),false,vp);
      gl.uniform3fv(loc('eye'),eye);gl.uniform3fv(loc('mist'),mist);
      for(const item of items){
        const entry=cache.get(item.key);if(!entry)continue;
        cache.delete(item.key);cache.set(item.key,entry);
        const center=entry.center.map((x,i)=>x+item.offset[i]);
        const delta=eye.map((x,i)=>x-center[i]),dist=Math.hypot(...delta);
        const projected=dist/(item.zoom||1);
        const fade=item.regional?Math.min(1,(dist-1320)/400,(8200-dist)/600,(dist-entry.radius*1.35)/260)
          :Math.min(1,(1540-projected)/220,(projected-175)/120,(dist-entry.radius*1.7)/60);
        if(fade<=0)continue;
        const dir=delta.map(x=>x/dist);
        const views=axes.map((n,i)=>({i,n,d:n.reduce((a,x,j)=>a+x*dir[j],0)})).sort((a,b)=>b.d-a.d).slice(0,2);
        gl.uniformMatrix3fv(loc('frame'),false,frame(dir));
        gl.uniformMatrix3fv(loc('basis[0]'),false,views.flatMap(v=>frame(v.n)));
        gl.uniform2fv(loc('tile[0]'),views.flatMap(v=>[v.i%5,Math.floor(v.i/5)]));
        gl.uniform1f(loc('blend'),.5*Math.max(0,1-(views[0].d-views[1].d)*6));
        gl.uniform1f(loc('fade'),fade);gl.uniform1f(loc('regional'),item.regional?1:0);
        gl.uniform4fv(loc('sphere'),[...center,entry.radius]);
        gl.bindTexture(gl.TEXTURE_2D,entry.texture);
        gl.drawArrays(gl.TRIANGLES,0,3);fades.set(item.id,fade);
      }
      return fades;
    },
    stats:()=>({captures,resident:cache.size,targets:free.length+cache.size,failure}),
    dispose(){
      drain();
      gl.deleteRenderbuffer(depth);gl.deleteBuffer(vb);gl.deleteVertexArray(vao);
      gl.deleteProgram(bake);gl.deleteProgram(card);
    }
  };
}
