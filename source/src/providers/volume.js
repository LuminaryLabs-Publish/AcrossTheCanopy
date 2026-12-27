// Quarter-width and quarter-height integration. Scene colour and depth stay
// native. Alpha stores the integrated transmittance along each ray.
export const medium = `#version 300 es
precision highp float;
precision highp sampler2D;
in vec2 p;
out vec4 result;
uniform sampler2D depthMap, sunlight;
uniform vec2 planes, jitter, solar;
uniform vec3 eye, phase;
uniform mat3 rayFrame;
uniform vec4 weather; // humidity, cloud cover, rain, indirect daylight
uniform float crown;
float drift(vec3 q){
  return .5+.23*sin(dot(q,vec3(.079,.17,.056))+.72*sin(.22*q.z))
           +.16*sin(q.z*.113-q.x*.094+q.y*.207)
           +.11*cos(q.y*.4+sin(.13*q.x)+q.z*.22);
}
void main(){
  vec3 beam=rayFrame*vec3(p-jitter,1.);
  float z=texture(depthMap,p*.5+.5).r;
  float limit=min(168.,length(beam)*planes.x/(1.-z*(1.-planes.x/planes.y)));
  vec3 ray=normalize(beam);
  float advance=limit/12.;
  float forward=.17+.83*pow(max(0.,dot(ray,normalize(vec3(-.68,1.,.38)))),6.);
  float visibility=1.;
  vec3 light=vec3(0.);
  for(int n=0;n<12;n++){
    float t=(float(n)+.5)*advance;
    vec3 q=eye+ray*t;
    vec2 tex=(q.xz+vec2(.68,-.38)*q.y-solar)/144.+.5;
    float edge=max(abs(tex.x-.5),abs(tex.y-.5));
    float sun=texture(sunlight,clamp(tex,.003,.997)).r*(1.-smoothstep(.39,.5,edge));
    float clouds=weather.y*smoothstep(crown-28.,crown+26.,q.y);
    float veil=smoothstep(.21,.92,drift(q+phase));
    float density=.00028+(.0014+.0058*veil)*weather.x+.003*weather.z+.006*clouds*veil;
    float opacity=1.-exp(-density*advance);
    vec3 ambient=mix(vec3(.045,.16,.20),vec3(.41,.58,.62),weather.w);
    light+=visibility*opacity*(ambient+vec3(1.12,.79,.42)*forward*sun);
    visibility*=1.-opacity;
  }
  result=vec4(light,visibility);
}`;

export function drawMedium(gl,program,target,depth,bind,params) {
  const {vpWidth,vpHeight,c,basis,jitter,sky,shadeMap,air,time}=params;
  const {width,height,fbo}=target;
  const uni=n=>gl.getUniformLocation(program,n);
  gl.bindFramebuffer(gl.FRAMEBUFFER,fbo);
  gl.viewport(0,0,width,height);
  gl.useProgram(program);
  bind(program,'depthMap',14,depth);
  bind(program,'sunlight',9,shadeMap);
  gl.uniform2f(uni('planes'),Math.max(.04,c.near??.08),c.far??700);
  gl.uniform2fv(uni('jitter'),jitter);
  gl.uniform3fv(uni('eye'),c.position);
  gl.uniformMatrix3fv(uni('rayFrame'),false,basis);
  gl.uniform2f(uni('solar'),sky.center[0],sky.center[1]);
  const drift=sky.drift??air.map(a=>a*time);
  gl.uniform3fv(uni('phase'),sky.origin.map((x,i)=>x-drift[i]));
  gl.uniform1f(uni('crown'),sky.cloudHeight-sky.origin[1]);
  const w=sky.conditions;
  gl.uniform4f(uni('weather'),w.density,w.cloud,w.rain,sky.daylight);
  gl.drawArrays(gl.TRIANGLES,0,3);
  gl.viewport(0,0,vpWidth,vpHeight);
}
