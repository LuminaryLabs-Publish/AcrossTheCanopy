export const vertex=`#version 300 es
precision highp float;
layout(location=0) in vec3 pos;
layout(location=1) in vec3 normal;
layout(location=2) in vec2 uv;
layout(location=3) in vec4 centre;
layout(location=4) in vec4 u;
layout(location=5) in vec4 v;
layout(location=6) in vec4 w;
layout(location=7) in vec4 motion;
uniform mat4 vp;
uniform vec3 origin,eye;
uniform vec4 clock;
out vec3 N,world,local;
out vec2 tex;
flat out vec3 tint,span;
flat out float kind;
flat out float burning;
void main(){
  vec3 p=pos;
  kind=centre.w;
  tint=vec3(u.w,v.w,w.w);
  mat3 basis=mat3(u.xyz,v.xyz,w.xyz);
  span=vec3(length(u.xyz),length(v.xyz),length(w.xyz));
  float age=motion.x>0.?max(0.,clock.y-motion.x):0.;
  burning=motion.x>0.?smoothstep(-8.,0.,clock.y-motion.x):0.;
  if(motion.y>0.&&kind<9.)p.xz*=mix(1.,motion.y,p.y+.5);
  vec3 base=centre.xyz;
  if(kind==9.||kind==10.||kind==12.){
    float phase=kind==9.?base.x*.15+6.28318*clock.x/clock.z:6.28318*clock.x/clock.w;
    base+=motion.yzw*(.5-.41*cos(phase));
  }
  if(kind==13.){
    vec3 towards=normalize(eye-base);
    vec3 side=normalize(vec3(towards.z,0.,-towards.x));
    basis[0]=span.x*side;
    basis[1]=span.y*normalize(cross(towards,side));
    basis[2]=towards*span.z;
    p.y-=.26;
    p.x+=.065*pos.y*sin(clock.x*1.25+base.x*.17+motion.y);
  }
  if(kind==11.){
    vec3 side=normalize(vec3(eye.z-base.z,0.,base.x-eye.x));
    base+=vec3(24.,0.,-9.)*pos.y;
    basis[0]=side*span.x;
  }
  // Whole blocks, including all their roof and ironwork instances,
  // separate together when the common support fails.
  base.y-=4.905*age*age;
  base.x+=age*3.;
  if(age>9.){gl_Position=vec4(0.,0.,2.,1.);return;}
  N=normalize(basis*(normal/(span*span)));
  world=base+basis*p;
  local=pos;
  tex=uv;
  gl_Position=vp*vec4(world-origin,1.);
}`;

export const fragment=`#version 300 es
precision highp float;
in vec3 N,world,local;
in vec2 tex;
flat in vec3 tint,span;
flat in float kind,burning;
uniform vec4 clock;
uniform vec3 eye;
uniform sampler2D grain;
uniform bool linearTarget;
out vec4 result;
float value(vec2 p){return texture(grain,p/256.).r;}
vec3 light(vec3 c){return linearTarget?c*c:c;}
void main(){
  vec3 n=normalize(N),ray=world-eye;
  float dist=length(ray);
  float alpha=1.;
  // Use the actual triangle slope so a steep face never receives a
  // nearly one-dimensional projection of the leaf texture.
  vec3 slope=abs(cross(dFdx(world),dFdy(world)));
  vec2 q=slope.y>=max(slope.x,slope.z)?world.xz:slope.z>slope.x?world.xy:world.zy;
  float fleck=value(q*1.74);
  float grainy=value(q*.27);
  float cloud=value(q*.011);
  float sun=clamp(dot(n,normalize(vec3(.63,.82,-.48))),0.,1.);
  float shade=smoothstep(-310.,420.,world.y+cloud*130.-80.);
  float golden=shade*(.78+.34*cloud);
  vec3 shadeLight=mix(vec3(.28,.4,.49),vec3(.55,.58,.54),shade);
  vec3 albedo=tint;
  vec3 glow=vec3(0.);
  float rim=1.-abs(dot(n,ray/dist));
  if(kind==13.){
    vec2 d=tex*2.-1.;
    // Independent twig, leaf and edge scales. Jitter in cluster-local
    // coordinates keeps the little cutouts stable during a camera turn.
    vec2 uv=mat2(.83,.558,-.558,.83)*d;
    vec2 bend=vec2(value(uv*5.2),value(uv*4.8+31.))-.5;
    float twig=value(uv*4.+21.);
    float tuft=value(uv*10.5+bend*1.8);
    float small=value(uv*31.+bend*4.3);
    float density=twig*.28+tuft*.32+small*.4;
    if(density<.32+.49*dot(d,d))discard;
    albedo*=.42+.88*small+.35*tuft;
    sun=max(0.,.14+.49*tex.y+.39*twig-.22*d.x);
    shadeLight*=.63+twig*.45;
    glow+=vec3(.085,.052,.006)*density*golden;
  }else if(kind==2.){
    // Scalloped translucent edges and nested leaf shadows in world metres.
    float front=value(q*.82+35.);
    float clump=grainy*.32+fleck*.27+value(q*.093)*.19+front*.22;
    float tufts=value(q*.43+84.);
    if(clump+tufts*.23<.19+.62*pow(rim,2.4))discard;
    float shadow=smoothstep(.32,.76,clump*.75+tufts*.25);
    sun*=.45+shadow*.92;
    sun=max(0.,sun+clump*.8-.48);
    float edge=smoothstep(.77,1.,rim)*smoothstep(.42,.75,clump);
    albedo*=.10+clump*1.19+edge*.28+shadow*.29;
    shadeLight*=.56+.56*n.y+.29*cloud;
    glow+=vec3(.36,.26,.035)*edge*golden;
  }else if(kind==1.){
    float furrows=value(vec2(tex.x*52.,tex.y*3.)+grainy*.54);
    albedo*=.45+.52*furrows+fleck*.34;
    albedo=mix(albedo,vec3(.26,.34,.105),smoothstep(.58,.81,n.y*.54+grainy*.38+cloud*.22));
  }else if(kind==3.||kind==6.||kind==9.||kind==10.){
    float width=abs(local.x)>.4999?span.z:span.x;
    vec2 count=max(vec2(2.),floor(vec2(width,span.y)/vec2(4.8,5.2)));
    if(kind==6.)count=floor(vec2(span.z*.44,2.));
    vec2 g=tex*count;
    vec2 a=abs(fract(g)-.5);
    float glass=step(a.x,.245)*step(a.y,.28)*step(abs(n.y),.88);
    if(kind==6.)glass=step(a.x,.448)*step(a.y,.427);
    if(kind>=9.)glass=step(a.x,.37)*step(a.y,.33)*step(abs(n.y),.8);
    float frame=max(step(.452,a.x),step(.414,a.y));
    albedo*=1.-frame*.52;
    albedo*=.7+.45*tex.y;
    float lit=value(floor(g)*4.31+floor(world.xz*.017));
    albedo=mix(albedo,vec3(.085,.155,.16),glass);
    float panes=step(.025,a.x)*step(.032,a.y);
    glow+=glass*(.56+.44*panes)*mix(vec3(.12,.19,.22),vec3(1.38,.78,.215),smoothstep(.32,.69,lit)+.05);
    if(kind>=9.)glow+=vec3(.65,.38,.018);
  }else if(kind==4.){
    vec2 tile=tex*vec2(16.,11.);
    albedo*=.86+.21*fract(tile.y)-.12*step(.91,fract(tile.x));
  }else if(kind==11.){
    float puff=value(tex*vec2(4.,8.)-vec2(clock.x*.19,clock.x*.66));
    float fade=length(vec2((tex.x-.5)*2.,(tex.y-.48)*2.));
    alpha=(1.-smoothstep(.23,.98,fade))*smoothstep(.14,.78,puff)*.72;
    glow+=vec3(.26,.22,.16);
  }
  if(kind==5.||kind==6.||kind==8.){
    glow+=vec3(1.,.68,.36)*pow(max(0.,dot(reflect(ray/dist,n),normalize(vec3(.58,.78,-.3)))),13.)*.93;
  }
  vec3 amber=vec3(1.12,.846,.47);
  vec3 color=albedo*(shadeLight+amber*golden*(sun+.094))*(.87+.22*fleck)+glow;
  color=mix(color,vec3(1.5,.24,.034)*(.78+grainy),burning*(.1+.86*smoothstep(.34,.9,fleck)));
  // Desaturate airborne layers independently of local warm lights.
  float optical=dist*.00086+max(0.,min(248.,eye.y+120.)-world.y)*.0016;
  vec3 mist=mix(vec3(.093,.214,.253),vec3(.96,.796,.53),smoothstep(0.,640.,world.y));
  color=mix(color,mist,1.-exp(-optical*optical*.77-optical*.16));
  vec3 dir=ray/dist;
  float shafts=value(vec2(8.*dir.x-5.*dir.y,39.13))*.62+value(vec2(23.*dir.x-14.375*dir.y,2.77))*.38;
  color+=smoothstep(.39,.92,shafts)*vec3(.18,.118,.025)*smoothstep(54.,490.,dist)*shade;
  float flare=pow(max(0.,dot(ray/dist,normalize(vec3(.44,.32,-1.)))),9.);
  color+=flare*vec3(.47,.24,.052)*smoothstep(0.,1020.,dist);
  result=vec4(light(max(vec3(.005),color)),alpha);
}`;
