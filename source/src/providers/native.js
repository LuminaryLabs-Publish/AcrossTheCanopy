import {radiometry} from '../forest/highlights.js';
import {profile} from '../forest/physical.js';
import {medium,drawMedium} from './volume.js';
import {screen} from '../forest/sky.js';

const exposureProfile=profile('Atmosphere');
// Evaluate the stable irradiance inputs already used for scattering. No
// framebuffer readback, no flicker when one bright window fills the frame.
export function adaptExposure(previous,dt,sky,climate){
  const {exteriorEV,interiorEV,adaptSeconds}=exposureProfile;
  const daylight=sky?.daylight??climate?.[0]??.65;
  const cloud=sky?.conditions?.cloud??0;
  const depth=Math.min(1,(sky?.atmosphere?.[0]??0)/420);
  const lit=Math.max(0,Math.min(1,daylight*(1-.32*cloud)*(1-.67*depth)));
  const ev=interiorEV+(exteriorEV-interiorEV)*lit;
  if(previous==null||dt<0||dt>.65)return ev;
  return previous+(ev-previous)*(-Math.expm1(-dt/(adaptSeconds*(ev < previous ? .54 : 1))));
}

export const UHD = Object.freeze([3840,2160]);
export function qualityMode(value, width, height, software) {
  if (value==='4k' || (!value && !software && width>=3840 && height>=2160))
    return {name:'4k',width:UHD[0],height:UHD[1]};
  if (value==='cinema') {
    // Same render graph for profiling displays smaller than UHD.
    const w=Math.max(320,Math.min(3840,width|0));
    return {name:'cinema',width:w,height:Math.max(180,Math.min(2160,height|0))};
  }
  return null;
}

export function jitterProjection(vp, frame, width, height) {
  const radical=(n,b)=>{
    let u=0,d=1;
    while(n) { d/=b; u+=d*(n%b); n=Math.floor(n/b); }
    return u-.5;
  };
  const offset=[2*radical(1+frame%8,2)/width,2*radical(1+frame%8,3)/height];
  for (let i=0;i<16;i+=4) {
    vp[i]+=offset[0]*vp[i+3];
    vp[i+1]+=offset[1]*vp[i+3];
  }
  return offset;
}

// Reconstruct a point along the jittered camera ray in the current local
// origin. History alpha stores eye-space metres for disocclusion rejection.
const resolve = `#version 300 es
precision highp float;
precision highp sampler2D;
in vec2 p;
out vec4 result;
uniform sampler2D currentColor, currentDepth, previous;
uniform mat4 lastVP;
uniform mat3 rayFrame;
uniform vec2 planes, jitter;
uniform vec3 eye;
uniform bool valid;
${radiometry}
void main() {
  vec2 uv=p*.5+.5;
  float z=texture(currentDepth,uv).r;
  float d=planes.x/(1.-z*(1.-planes.x/planes.y));
  vec3 c=decodeRGB(texture(currentColor,uv).rgb);
  vec3 ray=rayFrame*vec3(p-jitter,1.);
  vec4 last=lastVP*vec4(eye+ray*d,1.);
  vec2 q=last.xy/max(last.w,.0001)*.5+.5;
  if(valid && z<1. && last.w>0. && all(greaterThan(q,vec2(0.))) && all(lessThan(q,vec2(1.)))) {
    vec4 h=texture(previous,q);
    vec3 a=textureOffset(currentColor,uv,ivec2(1,0)).rgb;
    vec3 b=textureOffset(currentColor,uv,ivec2(-1,0)).rgb;
    vec3 e=textureOffset(currentColor,uv,ivec2(0,1)).rgb;
    vec3 f=textureOffset(currentColor,uv,ivec2(0,-1)).rgb;
    vec3 lo=min(c,decodeRGB(min(min(a,b),min(e,f))));
    vec3 hi=max(c,decodeRGB(max(max(a,b),max(e,f))));
    vec3 history=clamp(h.rgb,lo,hi);
    float reject=smoothstep(.004,.025,abs(last.w-h.a)/max(.4,last.w));
    float reactive=smoothstep(.045,.42,length(c-history));
    float speed=length((uv-q)*vec2(textureSize(currentColor,0)));
    c=mix(c,history,(1.-reject)*mix(.86,.24,reactive)*mix(1.,.51,smoothstep(1.,38.,speed)));
  }
  result=vec4(c,min(60000.,d));
}`;
const present = `#version 300 es
precision highp float;
precision highp sampler2D;
in vec2 p;
out vec4 color;
uniform sampler2D resolved;
uniform float exposure;
uniform bool useMedium;
uniform sampler2D veil;
uniform mat3 viewRay;
${radiometry}

void main(){
  vec2 uv=p*.5+.5;
  vec4 scene=texture(resolved,uv);
  vec3 c=scene.rgb;
  if(useMedium) {
    float rayLength=min(168.,scene.a*length(viewRay*vec3(p,1.)));
    // Use the native resolved depth at the low-resolution sample centre.
    // Reject background scattering over a close leaf or a traveler's face.
    vec2 grid=vec2(textureSize(veil,0));
    vec2 center=(floor(uv*grid)+.5)/grid;
    float sampleZ=min(168.,texture(resolved,center).a*length(viewRay*vec3(center*2.-1.,1.)));
    float weight=smoothstep(.5,8.,rayLength)*min(1.,rayLength/max(.05,sampleZ));
    vec4 fog=texture(veil,uv);
    c=mix(c,c*fog.a+fog.rgb,weight);
  }
  // History, aerial scatter and exposure share linear HDR units.
  vec3 outRGB=finishFrame(max(c,vec3(0.))*exposure);
  float dither=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))))-.5;
  color=vec4(outRGB+dither/255.,1.);
}`;

export function nativePipeline(gl, program, mode) {
  const {width,height}=mode;
  if (!gl.getExtension('EXT_color_buffer_float') || gl.getParameter(gl.MAX_TEXTURE_SIZE)<Math.max(width,height))
    throw Error('This quality preset requires WebGL2 floating point render targets at the selected size.');
  if(gl.drawingBufferWidth!==width || gl.drawingBufferHeight!==height)
    throw Error('The graphics device did not allocate the requested native buffer.');
  const target=(depth=false,w=width,h=height)=>{
    const texture=gl.createTexture();
    gl.activeTexture(gl.TEXTURE15);
    gl.bindTexture(gl.TEXTURE_2D,texture);
    gl.texStorage2D(gl.TEXTURE_2D,1,depth?gl.DEPTH_COMPONENT24:gl.RGBA16F,w,h);
    for (const k of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER])
      gl.texParameteri(gl.TEXTURE_2D,k,depth?gl.NEAREST:gl.LINEAR);
    for (const k of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,k,gl.CLAMP_TO_EDGE);
    return texture;
  };
  const depth=target(true);
  function create(withDepth=false,w=width,h=height) {
    const fbo=gl.createFramebuffer(), texture=target(false,w,h);
    gl.bindFramebuffer(gl.FRAMEBUFFER,fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,texture,0);
    if(withDepth)gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.TEXTURE_2D,depth,0);
    if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)
      throw Error('Incomplete native HDR framebuffer');
    return {fbo,texture,width:w,height:h};
  }
  const scene=create(true), history=[create(),create()];
  const veil=create(false,Math.ceil(width/4),Math.ceil(height/4));
  const scatter=program(gl,screen,medium);
  gl.bindFramebuffer(gl.FRAMEBUFFER,null);
  const temporal=program(gl,screen,resolve), output=program(gl,screen,present);
  const u=(p,id)=>gl.getUniformLocation(p,id);
  const bind=(p,name,unit,tex)=>{
    gl.activeTexture(gl.TEXTURE0+unit);
    gl.bindTexture(gl.TEXTURE_2D,tex);
    gl.uniform1i(u(p,name),unit);
  };
  let frame=0,previous=null,ev=null;
  return {
    info:{...mode,format:'RGBA16F',depth:'DEPTH_COMPONENT24',samples:1,history:2,
      fogGrid:[veil.width,veil.height],bufferBytes:width*height*28+veil.width*veil.height*8,temporalAA:true,dynamicResolution:false},
    begin(vp){
      gl.bindFramebuffer(gl.FRAMEBUFFER,scene.fbo);
      return jitterProjection(vp,frame,width,height);
    },
    present({vp,c,basis,jitter,elapsed,climate,sky,shadeMap,air}) {
      const old=history[frame%2],next=history[1-frame%2];
      const valid=previous && elapsed>=previous.elapsed && elapsed-previous.elapsed<.3 &&
        Math.hypot(...c.position.map((x,i)=>x-previous.eye[i]))<9 &&
        Math.abs(previous.fov-c.fov)<8 && Math.cos(c.yaw-previous.yaw)>.93 &&
        Math.abs(previous.pitch-c.pitch)<.36;
      gl.bindVertexArray(null);
      gl.disable(gl.DEPTH_TEST);
      if(sky?.conditions) drawMedium(gl,scatter,veil,depth,bind,{
        vpWidth:width,vpHeight:height,sky,shadeMap,air,c,basis,jitter,time:elapsed
      });
      gl.bindFramebuffer(gl.FRAMEBUFFER,next.fbo);
      gl.useProgram(temporal);
      bind(temporal,'currentColor',13,scene.texture);
      bind(temporal,'currentDepth',14,depth);
      bind(temporal,'previous',15,old.texture);
      gl.uniform2f(u(temporal,'planes'),Math.max(.04,c.near??.08),c.far??700);
      gl.uniform2fv(u(temporal,'jitter'),jitter);
      gl.uniform3fv(u(temporal,'eye'),c.position);
      gl.uniformMatrix3fv(u(temporal,'rayFrame'),false,basis);
      gl.uniformMatrix4fv(u(temporal,'lastVP'),false,previous?.vp??vp);
      gl.uniform1i(u(temporal,'valid'),Number(!!valid));
      gl.drawArrays(gl.TRIANGLES,0,3);
      gl.bindFramebuffer(gl.FRAMEBUFFER,null);
      gl.useProgram(output);
      bind(output,'resolved',13,next.texture);
      bind(output,'veil',14,veil.texture);
      gl.uniform1i(u(output,'useMedium'),Number(!!sky?.conditions));
      gl.uniformMatrix3fv(u(output,'viewRay'),false,basis);
      ev=adaptExposure(ev,elapsed-(previous?.elapsed??elapsed),sky,climate);
      gl.uniform1f(u(output,'exposure'),2**ev);
      gl.drawArrays(gl.TRIANGLES,0,3);
      gl.enable(gl.DEPTH_TEST);
      frame++;
      previous={vp,elapsed,fov:c.fov,yaw:c.yaw,pitch:c.pitch,eye:[...c.position]};
    },
    reset(){previous=null;frame=0;ev=null;},
    dispose(){
      for (const {fbo,texture} of [scene,veil,...history]){gl.deleteFramebuffer(fbo);gl.deleteTexture(texture);}
      gl.deleteTexture(depth);
      gl.deleteProgram(temporal);
      gl.deleteProgram(output);gl.deleteProgram(scatter);
    }
  };
}
