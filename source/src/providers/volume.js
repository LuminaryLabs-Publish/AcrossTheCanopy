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
uniform float crown, steamDensity, elapsed;
uniform vec4 poolGrid;
uniform vec4 poolHeat[16];
float samplePool(ivec2 p){
  int k=p.x+8*p.y;
  return poolHeat[k/4][k%4];
}
float drift(vec3 q);
float vapour(vec3 q){
  float h=q.y-poolGrid.y;
  if(h<0.||h>76.)return 0.;
  // Finer rising eddies ride inside the broad drift. Depth clipping is
  // inherited from the same ray integral as the rest of the atmosphere.
  vec3 field=q+phase;
  field.y-=elapsed*2.9;
  vec2 uv=(q.xz-poolGrid.xz)/poolGrid.w;
  uv+=.12*vec2(sin(.13*field.y+field.z*.11),cos(.21*field.y-field.x*.12));
  if(any(lessThan(uv,vec2(0.)))||any(greaterThanEqual(uv,vec2(7.))))return 0.;
  ivec2 i=ivec2(floor(uv));
  vec2 f=smoothstep(vec2(0.),vec2(1.),fract(uv));
  float heat=mix(mix(samplePool(i),samplePool(i+ivec2(1,0)),f.x),
                 mix(samplePool(i+ivec2(0,1)),samplePool(i+ivec2(1,1)),f.x),f.y);
  float veil=.58*drift(field*1.34)+.42*drift(field.zxy*vec3(1.65,.81,.57));
  return heat*exp(-h/22.)*(.23+1.43*smoothstep(.29,.77,veil))*(1.-smoothstep(48.,76.,h));
}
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
  int steps=steamDensity>0.?24:12;
  float advance=limit/float(steps);
  float forward=.17+.83*pow(max(0.,dot(ray,normalize(vec3(-.68,1.,.38)))),6.);
  float visibility=1.;
  vec3 light=vec3(0.);
  for(int n=0;n<steps;n++){
    float t=(float(n)+.5)*advance;
    vec3 q=eye+ray*t;
    vec2 tex=(q.xz+vec2(.68,-.38)*q.y-solar)/144.+.5;
    float edge=max(abs(tex.x-.5),abs(tex.y-.5));
    float sun=texture(sunlight,clamp(tex,.003,.997)).r*(1.-smoothstep(.39,.5,edge));
    float above=smoothstep(crown+52.,crown+230.,q.y);
    float clouds=weather.y*smoothstep(crown-28.,crown+26.,q.y)*(1.-above);
    float veil=smoothstep(.21,.92,drift(q+phase));
    float density=.00028+(.0014+.0058*veil)*weather.x+.003*weather.z+.006*clouds*veil;
    // Separate long-range aerial extinction from local wisps. Dense plumes
    // still use the unscaled heat field in the fungal ocean.
    density*=mix(.21,.87,1.-weather.w)*(1.-.81*above);
    float plume=0.;
    if(steamDensity>0.){
      plume=steamDensity*vapour(q);
      density+=.030*plume;
    }
    float opacity=1.-exp(-density*advance);
    vec3 ambient=mix(vec3(.022,.091,.12),vec3(.18,.248,.265),weather.w);
    if(plume>0.)ambient=mix(ambient,vec3(.59,.72,.63),min(1.,plume*11.));
    light+=visibility*opacity*(ambient+vec3(.81,.53,.22)*forward*sun);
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
  gl.uniform1f(uni('steamDensity'),sky.pools?.density??0);
  if(sky.pools){
    gl.uniform4fv(uni('poolGrid'),sky.pools.tile);
    gl.uniform4fv(uni('poolHeat[0]'),sky.pools.heat);
    gl.uniform1f(uni('elapsed'),time);
  }
  const w=sky.conditions;
  gl.uniform4f(uni('weather'),w.density,w.cloud,w.rain,sky.daylight);
  gl.drawArrays(gl.TRIANGLES,0,3);
  gl.viewport(0,0,vpWidth,vpHeight);
}
