import {farInstances,worldHorizon} from './world-horizon.js';
import {fitHorizon} from './world-horizon.js';
import {profile} from '../forest/physical.js';

// Render a camera-centred, depth-bearing far field. Each face uses
// OpenGL's samplerCube axes. The old cube stays readable until the
// six faces of the next capture agree on one position and event time.
const vert=`#version 300 es
layout(location=0) in vec4 centre;
layout(location=1) in vec3 details;
uniform int face;
uniform vec3 observer;
uniform vec2 range;
uniform float age;
out vec2 local;
flat out vec4 meta;
void main(){
  vec3 q=centre.xyz-observer;
  float d=length(q);
  if(d+centre.w<range.x||d>8100.||(details.z>0.&&age>details.z+9.)){
    gl_Position=vec4(2.,2.,2.,1.);return;
  }
  vec3 v=face==0?vec3(-q.z,-q.y,q.x):face==1?vec3(q.z,-q.y,-q.x):
    face==2?vec3(q.x,q.z,q.y):face==3?vec3(q.x,-q.z,-q.y):
    face==4?vec3(q.x,-q.y,q.z):vec3(-q.x,-q.y,-q.z);
  int k=gl_VertexID;
  local=vec2((k==0||k==3||k==5)?-1.:1.,(k==0||k==1||k==3)?-1.:1.);
  float h=details.x==2.?2.5:details.x==1.?.59:.76;
  meta=vec4(d,details.x,details.y,smoothstep(range.x,range.y,d+centre.w));
  gl_Position=vec4(v.xy+centre.w*local*vec2(1.,h),v.z*(d/4096.-1.),v.z);
}`;
const frag=`#version 300 es
precision highp float;
in vec2 local;
flat in vec4 meta;
out vec4 colour;
void main(){
  vec2 p=local;
  float v=meta.z;
  float fleck=sin(14.*p.x+7.*v)*cos(11.*p.y-5.*v);
  if(meta.y==0.&&dot(p,p)>.9+.095*fleck)discard;
  if(meta.y==1.&&p.y<-.52-.34*abs(sin(11.*p.x+v)))discard;
  if(meta.y==2.&&abs(p.x)>.82+.12*fleck)discard;
  float h=clamp(.48-.42*p.y+.12*fleck+.14*sin(3.*v),0.,1.);
  vec3 forest=mix(vec3(.039,.114,.104),vec3(.326,.415,.222),h);
  vec3 town=mix(vec3(.088,.098,.113),vec3(.38,.274,.16),h);
  vec3 rgb=meta.y==0.?forest:meta.y==1.?town:vec3(.088,.115,.096);
  colour=vec4(rgb,meta.x/8192.);
}`;

export const horizonGLSL=`
uniform highp samplerCube farA,farB;
uniform vec3 shiftA,shiftB;
uniform vec3 horizonRange;
uniform bool haveHorizon;
vec4 farSample(highp samplerCube cube,vec3 ray,vec3 offset){
  float d=textureLod(cube,ray,0.).a*8192.;
  vec4 tap=textureLod(cube,ray+offset/max(800.,d),0.);
  float distanceM=tap.a*8192.-dot(offset,ray);
  float w=smoothstep(horizonRange.x-horizonRange.y,horizonRange.x+horizonRange.y,distanceM);
  // Fade incomplete depth texels into air at silhouette boundaries.
  float haze=.80*exp(-max(distanceM-horizonRange.x,0.)*.00046);
  w*=smoothstep(.08,.28,length(tap.rgb));
  float alpha=(1.-smoothstep(6100.,8060.,distanceM))*w*haze;
  return vec4(tap.rgb*alpha,alpha);
}
vec3 distantWorld(vec3 air,vec3 ray){
  if(!haveHorizon)return air;
  vec4 layer=farSample(farA,ray,shiftA);
  if(horizonRange.z>0.)layer=mix(layer,farSample(farB,ray,shiftB),horizonRange.z);
  float dark=smoothstep(100.,2000.,atmosphere.x);
  layer.rgb*=mix(vec3(1.06,1.04,.98),vec3(.36,.58,.66),dark);
  return air*(1.-layer.a)+layer.rgb;

}`;

export function skyCache(gl,program,air){
  const p=program(gl,vert,frag);
  const compressed=!!gl.getExtension('WEBGL_compressed_texture_s3tc_srgb');
  const u=Object.fromEntries(['observer','face','range','age'].map(n=>[n,gl.getUniformLocation(p,n)]));
  const a=Object.fromEntries(['shiftA','shiftB','farA','farB','horizonRange','haveHorizon'].map(n=>[n,gl.getUniformLocation(air,n)]));
  const vao=gl.createVertexArray(),buffer=gl.createBuffer(),fb=gl.createFramebuffer(),depth=gl.createRenderbuffer();
  gl.bindVertexArray(vao);gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
  for(let i=0;i<2;i++){
    gl.vertexAttribPointer(i,i?3:4,gl.FLOAT,false,28,16*i);
    gl.enableVertexAttribArray(i);gl.vertexAttribDivisor(i,1);
  }
  gl.bindVertexArray(null);
  const textures=[],cube=gl.TEXTURE_CUBE_MAP;
  let rule,front,back,size,count=0,valid=false,blend=0,identity;
  function allocate(width){
    gl.activeTexture(gl.TEXTURE12);
    for(const tex of textures)gl.deleteTexture(tex);
    textures.length=0;size=width;
    for(let i=0;i<2;i++){
      const tex=gl.createTexture();
      textures.push(tex);gl.bindTexture(cube,tex);
      gl.texStorage2D(cube,1,gl.RGBA8,width,width);
      gl.texParameteri(cube,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
      gl.texParameteri(cube,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
      for(const k of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T,gl.TEXTURE_WRAP_R])gl.texParameteri(cube,k,gl.CLAMP_TO_EDGE);
    }
    gl.bindRenderbuffer(gl.RENDERBUFFER,depth);
    gl.renderbufferStorage(gl.RENDERBUFFER,gl.DEPTH_COMPONENT16,size,size);
    gl.bindRenderbuffer(gl.RENDERBUFFER,null);
  }
  function capture(target,n){
    gl.bindFramebuffer(gl.FRAMEBUFFER,fb);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.RENDERBUFFER,depth);
    gl.viewport(0,0,size,size);gl.enable(gl.DEPTH_TEST);gl.depthMask(true);gl.disable(gl.BLEND);
    gl.useProgram(p);gl.bindVertexArray(vao);
    gl.uniform3fv(u.observer,target.pos);gl.uniform1f(u.age,target.age);
    gl.uniform2f(u.range,rule.near-rule.blend,rule.near);
    for(let i=0;i<n;i++){
      const f=target.face++;
      gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_CUBE_MAP_POSITIVE_X+f,textures[target.slot],0);
      if(!valid&&gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)throw Error('Incomplete horizon capture');
      gl.clearBufferfv(gl.COLOR,0,[.33,.44,.48,1]);gl.clearBufferfv(gl.DEPTH,0,[1]);
      gl.uniform1i(u.face,f);gl.drawArraysInstanced(gl.TRIANGLES,0,6,count);
    }
    gl.bindVertexArray(null);gl.bindFramebuffer(gl.FRAMEBUFFER,null);valid=true;
  }
  function update(packet,camera,time){
    if(!packet){valid=false;return}
    const {well,city,origin,seconds=0}=packet;
    const id=well.seed+'/'+city.history;
    const eye=camera.map((x,i)=>x+origin[i]);
    if(identity!==id){
      identity=id;
      rule=packet.horizon??worldHorizon({Skywell:{well},Transit:city},profile('WorldHorizon'));
      const width=fitHorizon(rule.faceSize,compressed);
      if(size!==width)allocate(width);
      const data=farInstances(well,city);
      count=data.length/7;
      gl.bindBuffer(gl.ARRAY_BUFFER,buffer);gl.bufferData(gl.ARRAY_BUFFER,data,gl.STATIC_DRAW);
      valid=false;
    }
    const distance=t=>Math.hypot(...eye.map((x,i)=>x-t.pos[i]));
    if(!valid||distance(front)>rule.near*.8){
      front={slot:0,pos:eye,face:0,age:seconds};back=null;blend=0;capture(front,6);
    }else{
      if(!back&&(distance(front)>rule.recenter||Math.floor(Math.min(front.age,150)/10)!==Math.floor(Math.min(seconds,150)/10))){
        back={slot:1-front.slot,pos:eye,face:0,age:seconds};
      }
      if(back){
        if(back.face<6){capture(back,1);back.at=time}
        if(back.face===6){
          blend=Math.min(1,Math.max(0,(time-back.at)/.36));
          if(blend===1){front=back;back=null;blend=0}
        }
      }
    }
    front.shift=eye.map((x,i)=>x-front.pos[i]);
    if(back)back.shift=eye.map((x,i)=>x-back.pos[i]);
  }
  return {update,get bytes(){return size?size*size*48:0},
    get faceSize(){return size??0},bind(){
    gl.uniform1i(a.haveHorizon,valid?1:0);
    gl.uniform1i(a.farA,11);gl.uniform1i(a.farB,12);
    if(!valid)return;
    gl.activeTexture(gl.TEXTURE11);gl.bindTexture(cube,textures[front.slot]);
    gl.activeTexture(gl.TEXTURE12);gl.bindTexture(cube,textures[back?.slot??front.slot]);
    gl.uniform3fv(a.shiftA,front.shift);gl.uniform3fv(a.shiftB,back?.shift??front.shift);
    gl.uniform3f(a.horizonRange,rule.near,rule.blend,blend);
  },dispose(){
    for(const t of textures)gl.deleteTexture(t);
    gl.deleteBuffer(buffer);gl.deleteVertexArray(vao);
    gl.deleteFramebuffer(fb);gl.deleteRenderbuffer(depth);gl.deleteProgram(p);
  }};
}
