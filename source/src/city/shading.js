import {radiometry,microfacet} from '../forest/highlights.js';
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
uniform sampler2D grain,albedoRough,reliefAO;
uniform float repeatMetres;
uniform bool linearTarget;
uniform float transition;
uniform vec3 lightScale,origin;
uniform sampler2D shadeTile;
uniform highp samplerCube skyReflection;
uniform vec2 lightCenter;
uniform float shadowStrength;
uniform vec4 surfaces[14];
out vec4 result;
${radiometry}
${microfacet}
float value(vec2 p){return texture(grain,p/256.).r;}

void main(){
  if(abs(transition)<1.){
    float pattern=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))));
    if(transition<0.?pattern< -transition:pattern>=transition)discard;
  }
  vec3 n=normalize(N),ray=world-eye;
  float dist=length(ray);
  float alpha=1.;
  vec4 finish=surfaces[int(kind)];
  // Use the actual triangle slope so a steep face never receives a
  // nearly one-dimensional projection of the leaf texture.
  vec3 slope=abs(cross(dFdx(world),dFdy(world)));
  vec2 q=slope.y>=max(slope.x,slope.z)?world.xz:slope.z>slope.x?world.xy:world.zy;
  float fleck=value(q*1.74);
  float grainy=value(q*.27);
  float cloud=value(q*.011);
  float sun=clamp(dot(n,normalize(vec3(-.68,1.,.38))),0.,1.);
  float shade=smoothstep(-310.,420.,world.y+cloud*130.-80.);
  float golden=shade*(.78+.34*cloud);
  vec3 albedo=tint;
  vec3 glow=vec3(0.);
  float rim=clamp(1.-abs(dot(n,ray/max(.001,dist))),0.,1.);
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
    finish=mix(finish,surfaces[6],glass);
    float frame=max(step(.452,a.x),step(.414,a.y));
    albedo*=1.-frame*.52;
    albedo*=.7+.45*tex.y;
    float lit=value(floor(g)*4.31+floor(world.xz*.017));
    albedo=mix(albedo,vec3(.085,.155,.16),glass);
    float panes=step(.025,a.x)*step(.032,a.y);
    glow+=glass*(.32+.68*panes)*mix(vec3(.032,.063,.085),vec3(1.72,.76,.164),smoothstep(.41,.76,lit));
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
  vec3 V=-ray/max(dist,.001);
  if(dot(n,V)<0.)n=-n;
  float rough=finish.x,metal=finish.y,occlusion=.94;
  vec3 base=decodeRGB(max(albedo,vec3(.003)));
  // World-metre texel density. Anchor to instance space for moving blocks.
  vec3 rel=local*span;
  vec2 tileUV=(slope.y>=max(slope.x,slope.z)?rel.xz:
      abs(local.x)>.4999?rel.zy:rel.xy)/repeatMetres;
  if(kind==1.)tileUV=q*vec2(.35,.095);
  if(kind==2.||kind==13.)tileUV=q*.39;
  vec2 dx=dFdx(tileUV),dy=dFdy(tileUV);
  vec3 px=dFdx(world),py=dFdy(world);
  if(dist<460.&&kind!=11.){
    vec4 detail=textureGrad(albedoRough,tileUV,dx,dy);
    vec4 map=textureGrad(reliefAO,tileUV,dx,dy);
    vec3 r1=cross(py,n),r2=cross(n,px);
    vec3 T=r1*dx.x+r2*dy.x,B=r1*dx.y+r2*dy.y;
    float weight=(1.-smoothstep(170.,460.,dist))*lightScale.z;
    vec2 grad=map.xy*2.-1.;
    n=normalize(n+weight*(T*grad.x+B*grad.y)*inversesqrt(max(1.e-14,max(dot(T,T),dot(B,B)))));
    occlusion=mix(occlusion,map.a,weight);
    base*=mix(vec3(1.),detail.rgb*1.64,weight);
    rough=clamp(rough+(detail.a-.5)*weight,.19,.97);
    metal*=mix(1.,map.a,weight);
  }
  vec3 L=normalize(vec3(-.68,1.,.38));
  float ndl=max(dot(n,L),0.);
  bool leaf=kind==2.||kind==13.;
  float lit=leaf?mix(ndl,sun,.53):ndl;
  vec3 f0=mix(vec3(.04),base,metal),F;
  vec3 spec=ggx(n,V,L,rough,f0,F);
  float outdoor=smoothstep(-310.,460.,world.y+cloud*125.);
  float canopy=mix(.24,1.,outdoor)*mix(.64,1.1,smoothstep(.12,.93,grainy));
  vec3 amb=mix(vec3(.059,.115,.145),vec3(.32,.395,.43),outdoor)*(.74+.26*n.y);
  vec3 sunlight=vec3(1.26,.93,.53)*canopy*lightScale.x;
  vec3 color=base*(1.-metal)*((1.-F)*lit*sunlight*.31831+amb*lightScale.y*occlusion);
  vec3 R=reflect(-V,n);
  vec3 env=mix(vec3(.037,.067,.046),vec3(.56,.68,.83),smoothstep(-.14,.64,R.y))*canopy;
  if(rough<.49&&dist<640.){
    vec4 reflection=textureLod(skyReflection,R,0.);
    env=mix(env,decodeRGB(reflection.rgb),(1.-smoothstep(.69,.94,reflection.a))*(.88-rough));
  }
  vec3 Fr=f0+(max(vec3(1.-rough),f0)-f0)*pow(1.-clamp(dot(n,V),0.,1.),5.);
  color+=spec*sunlight+env*Fr*occlusion*(1.-.64*rough);
  if(leaf)color+=base*sunlight*finish.z*(.22+.78*pow(max(dot(-V,L),0.),3.));
  color+=glow*mix(1.14,.31,outdoor);
  // Backlit crowns warm toward the sun. Keep wet undersides in shade.
  if(leaf)color+=base*vec3(.58,.37,.095)*pow(max(0.,dot(-V,L)),2.)*outdoor;
  color=mix(color,vec3(2.9,.24,.019)*(.78+grainy),burning*(.1+.86*smoothstep(.34,.9,fleck)));
  float optical=dist*.00027+max(0.,min(120.,eye.y)-world.y)*.00112;
  vec3 mist=mix(vec3(.006,.021,.027),vec3(.24,.28,.238),smoothstep(12.,650.,world.y));
  float aureole=pow(max(0.,dot(-V,L)),8.);
  // Occlusion is expressed in the same sheared sun space as volume.js.
  vec2 suv=((world-origin).xz+vec2(.68,-.38)*(world.y-origin.y)-lightCenter)/144.+.5;
  float edges=max(abs(suv.x-.5),abs(suv.y-.5));
  float shadow=textureLod(shadeTile,clamp(suv,.003,.997),0.).r;
  color*=mix(1.,.52+.48*shadow,(1.-smoothstep(.31,.5,edges))*shadowStrength);
  mist+=aureole*vec3(.42,.23,.069);
  color=mix(color,mist,1.-exp(-optical*(.47+.73*optical)));
  result=vec4(linearTarget?encodeRGB(color):finishFrame(color*1.12),alpha);
}`;
