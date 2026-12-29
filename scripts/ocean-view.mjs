import {mountTrunks,trunkV,trunkF,trunkStyle,trunkControls} from './trunk-view.mjs'
import {forestWindow} from '../source/src/living/forest-window.js'
import {trunkAt,trunkLine} from '../source/src/living/trunk-time.js'

const shaders={
common:`precision highp float;
uniform vec3 eye,front,side,up;
uniform float clock,aspect,halfWidth;
uniform sampler2D field;
uniform bool survey;
uniform vec3 substrate;
uniform float fogDensity;
const vec3 lamp=vec3(.35,.46,-.815);
const float lens=1.78;
vec4 sampleAt(vec2 p){
  float n=float(textureSize(field,0).x);
  return textureLod(field,.5+p/(2.*halfWidth)*(1.-1./n),0.);
}
float hash(vec2 p){
  vec3 p3=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));
  p3+=dot(p3,p3.yzx+33.33);
  return fract((p3.x+p3.y)*p3.z);
}
float noise(vec2 p){
  vec2 i=floor(p),u=fract(p);u=u*u*(3.-2.*u);
  return mix(mix(hash(i),hash(i+vec2(1,0)),u.x),mix(hash(i+vec2(0,1)),hash(i+1.),u.x),u.y);
}
float fb(vec2 p){
  mat2 m=mat2(1.68,1.23,-1.23,1.68);
  return noise(p)*.53+noise(m*p)*.27+noise(m*m*p)*.13+noise(m*m*m*p)*.07;
}
vec4 project(vec3 p){
  vec3 d=p-eye;
  float w=dot(d,front);
  return vec4(lens*dot(d,side)/aspect,lens*dot(d,up),1.0001*w-.24,w);
}
`,
resolveF:`in vec2 screen;
uniform highp sampler3D brick;
uniform sampler2D warmth;
uniform vec4 dims; // size, slices, top, step
uniform vec4 habitat; // pitch, phase, tier, depth
uniform vec2 origin;
uniform float life;
float pore(vec3 p){
 vec3 q=vec3(p.xz+halfWidth,dims.z-p.y)/dims.w;
 return (textureLod(brick,(q+.5)/dims.xxy,0.).r*255.-128.)*.5;
}
vec2 bore(vec3 p){
 float h=habitat.y;
 vec2 shift=vec2(24.*sin(p.y*.009+h)+11.*cos(p.y*.021-h),29.*cos(p.y*.008+h)+9.*sin(p.y*.017));
 vec2 c=p.xz+origin-shift;
 return c-habitat.x*round(c/habitat.x);
}
float level(float y){return clamp(round(-y/habitat.z),0.,habitat.w);}
float heat(vec2 p,float layer){
 return min(1.,textureLod(warmth,.5+p/(dims.w*dims.x),0.).r+.034*layer)*life;
}
// Integrate vapour up to the first surface. Pool, heat and occlusion
// samples are all taken from the same volume as the camera.
vec4 steam(vec3 ray,float t){
 float layer=level(eye.y);
 float y0=-layer*habitat.z;
 float low=0.,high=min(t,max(440.,eye.y*2.));
 float start=(y0-eye.y)/ray.y,end=(y0+90.-eye.y)/ray.y;
 if(abs(ray.y)>.0001){low=max(0.,min(start,end));high=min(high,max(start,end));}
 if(high<=low||life==0.)return vec4(0.);
 float stride=(high-low)/36.,od=0.;
 vec3 light=vec3(0.);
 float jitter=.43+.14*hash(gl_FragCoord.xy);
 for(int j=0;j<36;j++){
   vec3 q=eye+ray*(low+stride*(float(j)+jitter));
   float y=q.y-y0;
   vec2 pt=q.xz;
   float h=heat(pt,layer);

   float activeHeat=smoothstep(.49,.91,h);
   vec3 base=vec3(pt.x,y0,pt.y);
   float openWater=step(.02,pore(base))*step(55.,length(bore(base)));
   vec2 drift=pt*.14+vec2(.39*sin(.13*y+pt.x*.06),.1*y);
   float detail=noise(drift*1.86-clock*.3);
   float cloud=noise(.46*drift+vec2(.13*sin(y*.24),-clock*.11)+detail*.65);
   float trail=noise(pt*.041+vec2(.16*sin(.21*y-clock*.36+pt.y*.18),detail*.32));
   float body=smoothstep(.59,.91,.55*cloud+.45*trail);
   float core=smoothstep(.54,.78,noise(pt*.064+.12*detail+vec2(.08*cos(y*.42),.15*sin(y*.22))));
   // Cooler banks stay in a low blanket. Exposed hot pools vent through it.
   float crest=fb(pt*.018+vec2(y*.012,.54*cloud-.061*clock));
   float sheet=(.003+.03*smoothstep(.4,.76,crest))*exp(-y/35.);
   float plume=activeHeat*openWater*(.004+.064*body+.136*core*cloud*cloud)*exp(-y/25.);
   float nearFade=mix(.21,1.,smoothstep(5.,63.,length(q-eye)));
   float dens=nearFade*fogDensity*(sheet+plume)*(1.-smoothstep(56.,90.,y))*smoothstep(-.2,1.3,y);
   float a=exp(-od)*(1.-exp(-stride*dens));od+=stride*dens;
   vec3 scattered=mix(vec3(.14,.208,.213),vec3(.86,.738,.52),.45*trail+.36*cloud+.17*core);
   if(layer>0.)scattered*=mix(vec3(.2,.34,.39),vec3(.99,.64,.34),core*activeHeat);
   light+=a*scattered;
 }
 return vec4(light,1.-exp(-od));
}

uniform sampler2D scene;
uniform highp sampler2D depthMap;
out vec4 color;
void main(){
 vec2 uv=screen*.5+.5;
 vec3 rd=normalize(front*lens+side*screen.x*aspect+up*screen.y);
 float depth=texture(depthMap,uv).r;
 float t=.12/((1.00005-depth)*dot(rd,front));
 vec3 c=texture(scene,uv).rgb;
 if(!survey){
   vec4 cloud=steam(rd,t);
   vec3 halo=textureLod(scene,uv,3.).rgb*.59+textureLod(scene,uv,5.).rgb*.41;
   c=mix(c,halo,.045)+.14*max(halo-.46,vec3(0.));
   c=mix(c,sqrt(cloud.rgb/max(.0001,cloud.a)),cloud.a);
#ifdef TRUNK_SURVEY
   // Let the distant chart dissolve in cloud at the same distance for
   // wood, water and substrate. Height keeps the front shafts readable.
   if(eye.y>0.){
     vec3 p=eye+rd*t;
     float drift=clock*.005;
     vec3 q=rd*vec3(4.8,6.7,4.8);
     vec3 weights=rd*rd;
     float detail=dot(weights,vec3(fb(q.zy*2.7+drift),fb(q.xz*3.2+drift),fb(q.xy*2.7+drift)));
     vec2 bend=vec2(drift+.33*detail,detail);
     float cloud=dot(weights,vec3(fb(q.zy+bend),fb(q.xz+bend),fb(q.xy+bend)));
     float light=pow(max(dot(rd,lamp),0.),6.);
     float raw=smoothstep(380.,820.,length(rd.xz*t));
     float e=smoothstep(.59,.95,max(abs(p.x),abs(p.z))/halfWidth);
     float amount=max(e,raw*(1.-smoothstep(35.,310.,p.y))*.78);
     amount=max(amount,smoothstep(700.,1430.,t)*(1.-smoothstep(.05,.46,rd.y)));
     float density=smoothstep(.06,.96,amount*(.86+.39*cloud));
     vec3 farBank=mix(vec3(.382,.429,.435),vec3(.814,.762,.669),cloud+.34*light);
     farBank*=.91+.16*detail;
     c=mix(c,farBank,density*(1.-smoothstep(.09,.52,rd.y)));
   }
#endif
   c*=1.064-.145*dot(screen,screen);
 }
 color=vec4(c,1.);
}`,
fiberV:`layout(location=0) in vec2 param;
layout(location=1) in vec4 sprout;
layout(location=2) in vec4 graft;
layout(location=3) in vec4 genes;
out vec3 pos;
out vec4 strand;
out vec3 exterior;
vec3 path(float u){
 float t=genes.y;
 vec3 c=mix(sprout.xyz,graft.xyz,u);
 float bow=4.*u*(1.-u);
 float twist=genes.z+u*genes.w;
 c.y+=bow*(genes.x+1.7*cos(7.*u+t)+.52*sin(17.*u+t));
 c.xz+=bow*(vec2(sin(t+8.*u),cos(10.*u+t))*2.2+graft.w*vec2(cos(twist),sin(twist)));
 return c;
}
void main(){
 float t=param.x,theta=param.y;
 vec3 tangent=normalize(path(t+.003)-path(t-.003));
 vec3 A=normalize(cross(tangent,vec3(.08,1.,.023)));
 vec3 B=cross(tangent,A);
 exterior=cos(theta)*A+sin(theta)*B;
 float w=sprout.w*(.79+.32*sin(t*24.+genes.y)+.18*cos(3.*theta+genes.y+t*12.)+.15*sin(77.*t)+.14*cos(theta*6.));
 pos=path(t)+w*exterior;
 strand=vec4(t,theta,genes.y,sprout.w);
 gl_Position=project(pos);
}`,
fiberF:`in vec4 strand;
in vec3 exterior;
void main(){
 vec3 d=pos-eye;
 float u=strand.x,a=strand.y+6.*u,id=strand.z;
 float fibre=.5+.5*sin(a*11.+sin(a*7.+u*2.)+id);
 float fine=fb(vec2(u*63.+id,cos(a)*8.));
 vec3 n=normalize(exterior);
 float down=smoothstep(0.,140.,-pos.y);
 vec3 ivory=mix(substrate*.29,vec3(.86,.7,.47),smoothstep(.03,.95,fine));
 vec3 l=normalize(mix(lamp,vec3(.3,-1.,.47),down));
 vec3 c=ivory*(.64+.58*fibre)*(.18+.88*max(0.,dot(l,n)));
 c*=mix(.89,.54,down)*(.51+.94*fine);
 c+=vec3(.21,.19,.12)*pow(1.-abs(dot(n,normalize(d))),3.);
 float fog=length(d)*mix(.0034,.0043,down);
 fog=mix(fog,length(d)*.00061,smoothstep(66.,445.,eye.y));
 c=mix(mix(mist(normalize(d)),vec3(.049,.044,.037),down),c,exp(-.48*fog*fog));
 color=vec4(grade(c),1.);
}`,
fsCommon:`in vec3 pos;
out vec4 color;
vec3 mist(vec3 ray){
  float sun=max(dot(ray,lamp),0.);
  float sky=smoothstep(-.28,.48,ray.y);
  vec3 a=mix(vec3(.067,.082,.071),vec3(.019,.036,.043),sky);
  a+=vec3(.13,.113,.078)*exp(-8.*abs(ray.y))+.009*sun;
  a+=vec3(.28,.207,.13)*pow(sun,9.)+vec3(.55,.39,.21)*pow(sun,54.);
  return a;
}
vec3 grade(vec3 c){
  c=max(c,vec3(0));
  c=(c*(2.51*c+.03))/(c*(2.43*c+.59)+.14);
  return pow(clamp(c,0.,1.),vec3(.48));
}
`,
skyV:`out vec2 screen;
out vec3 pos;
void main(){
 pos=vec3(0.);
 screen=vec2((gl_VertexID<<1)&2,gl_VertexID&2)*2.-1.;
 gl_Position=vec4(screen,.99999,1.);
}`,
poreF:`in vec2 screen;
uniform highp sampler3D brick;
uniform sampler2D warmth;
uniform vec4 dims; // size, slices, top, step
uniform vec4 habitat; // pitch, phase, tier, depth
uniform vec2 origin;
uniform float life;
float pore(vec3 p){
 vec3 q=vec3(p.xz+halfWidth,dims.z-p.y)/dims.w;
 return (textureLod(brick,(q+.5)/dims.xxy,0.).r*255.-128.)*.5;
}
vec2 bore(vec3 p){
 float h=habitat.y;
 vec2 shift=vec2(24.*sin(p.y*.009+h)+11.*cos(p.y*.021-h),29.*cos(p.y*.008+h)+9.*sin(p.y*.017));
 vec2 c=p.xz+origin-shift;
 return c-habitat.x*round(c/habitat.x);
}
float level(float y){return clamp(round(-y/habitat.z),0.,habitat.w);}
float heat(vec2 p,float layer){
 return min(1.,textureLod(warmth,.5+p/(dims.w*dims.x),0.).r+.034*layer)*life;
}
vec3 norm(vec3 p){
 vec2 e=vec2(3.,0.);
 return normalize(.0001+vec3(pore(p+e.xyy)-pore(p-e.xyy),pore(p+e.yxy)-pore(p-e.yxy),pore(p+e.yyx)-pore(p-e.yyx)));
}
float occlusion(vec3 p,vec3 n){
 return clamp(.13+.36*pore(p+n*7.)/7.+.31*pore(p+n*19.)/19.+.24*pore(p+n*38.)/38.,.11,1.);
}
float castRay(vec3 ro,vec3 rd,out bool wet){
 wet=false;
 float t=ro.y>dims.z?(dims.z-ro.y)/min(rd.y,-.00001):0.;
 if(ro.y>dims.z&&rd.y>=0.)return 3000.;
 for(int i=0;i<156;i++){
   vec3 p=ro+rd*t;
   if(max(abs(p.x),abs(p.z))>=halfWidth||p.y>dims.z+1.||p.y<-habitat.z*habitat.w-56.||t>1850.)break;
   float d=pore(p);
   if(d<.12)return t;
   float stepM=max(.26,d*.39);
   float l=level(p.y),delta=(-l*habitat.z-p.y)/rd.y;
   if(delta>=0.&&delta<=stepM&&abs(rd.y)>.0001&&(life>0.||l==0.)){
     vec3 hit=p+rd*delta;
     if((life==0.||length(bore(hit))>55.)&&pore(hit)>.05){
       wet=true;
       return t+delta;
     }
   }
   t+=stepM;
 }
 return 3000.;
}
#ifdef TRUNK_SURVEY
uniform sampler2D canopyShadow;
#endif
uniform sampler2D shade;
// Adjacent cells meet at a continuous, warped network of hyphae.
float lace(vec2 p){
 vec2 i=floor(p),f=fract(p);
 float a=4.,b=4.;
 for(int k=-1;k<=1;k++)for(int j=-1;j<=1;j++){
   vec2 g=vec2(float(j),float(k)),d=g+.12+.76*vec2(hash(g+i),hash(g+i+45.))-f;
   float r=dot(d,d);b=min(b,max(a,r));a=min(a,r);
 }
 return sqrt(b)-sqrt(a);
}
vec3 depths(vec3 p,float l){
 float a=fb(p.xz*.024+p.y*.003);
 return mix(vec3(.006,.013,.036),vec3(.005,.135,.139),smoothstep(.23,.82,a));
}
vec3 water(vec3 p,vec3 rd,float l){
 vec2 uv=p.xz;
 vec4 f=sampleAt(uv);
 float hot=heat(uv,l);
 vec2 v=(f.rg-.5)*6.;
 vec2 q=uv-v*.23*sin(clock*1.3);
 float swell=fb(q*vec2(.34,1.3)+clock*.3);
 vec2 h=vec2(.11,0.);
 vec2 g=vec2(swell-fb((q+h.xy)*vec2(.34,1.3)+clock*.3),swell-fb((q+h.yx)*vec2(.34,1.3)+clock*.3));
 vec3 N=normalize(vec3(g.x*1.5,1.,g.y*.93));
 vec3 r=reflect(rd,N);
 float fres=pow(1.-abs(dot(N,rd)),3.);
 float fire=fb(uv*.085+1.46*fb(uv*.025)+.24*swell);
 float cells=abs(fire-.52);
 float web=exp(-cells*41.);
 float shore=exp(-max(pore(p),0.)*.2);
 vec3 glow=mix(vec3(.064,.32,.358),vec3(.114,.5,.33),hot);
 vec3 c=vec3(.006,.02,.019)+glow*(.058*fire*fire+.036*web+.25*shore)*(.56+.55*hot);
 vec3 refl=mist(r);
 if(l>0.){
   vec3 rp=p+24.*r;
   float cavern=clamp(pore(rp)/26.,0.,1.);
   refl=mix(vec3(.62,.19,.045)*pow(fb(rp.xz*.13),2.),vec3(.035,.17,.16),cavern);
   refl+=vec3(.67,.41,.27)*pow(max(0.,sin(12.*r.x+4.*r.z)),12.)*cavern;
 }
 c+=refl*(.03+.52*fres);
 c+=vec3(.024,.132,.075)*pow(.5+.49*cos(31.*fire+.95*swell),11.)*fire;
 c+=vec3(.64,.88,.69)*pow(max(dot(r,lamp),0.),93.)*(l>0.?.26:.88);
 return c;
}
vec3 fungus(vec3 p,vec3 rd,float l){
 vec3 N=norm(p);
 float ao=occlusion(p,N);
 // Warp the field in world space. Ridges fork into finer cords and felt.
 vec2 u=p.xz+vec2(.47,.81)*p.y+1.25*vec2(sin(p.x*.18+p.y*.22),sin(p.z*.2-.19*p.y));
 float m=fb(u*.022);
 vec2 clump=vec2(m,fb(u.yx*.043+13.1));
 vec2 flow=u+clump*23.+vec2(2.,-1.3)*fb(u*.22);
 vec2 q=flow*.04;
 float n=fb(u*.56),grain=fb(u*3.41);
 float d=lace(q);
 float e=lace(q*3.1+clump+.18*n);
 float f=lace(q*9.8+.2*grain);
 float mainCord=exp(-9.*d),thread=exp(-15.*e),fuzz=exp(-24.*f);
 float striation=d*335.+5.*n+sin(e*47.);
 float micro=.5+.5*cos(striation);
 float ridge=mainCord+.36*thread+.22*fuzz+.12*n;
 // Use derivatives of the cords to light the relief without extra geometry.
 vec3 tx=dFdx(p),ty=dFdy(p);
 vec3 A=cross(ty,N),B=cross(N,tx);
 float det=dot(tx,A);
 float raised=.72*ridge+.058*micro+.083*grain;
 vec3 bump=(A*dFdx(raised)+B*dFdy(raised))*sign(det)/max(.00005,abs(det));
 vec3 b=normalize(N-bump/(.85+length(bump)*.67));
 float wet=exp(-abs(p.y+l*habitat.z)*.14);
 vec3 skin=substrate*(.18+1.35*m*m+.38*n);
 skin=mix(skin,vec3(.92,.735,.478),.76*min(1.,ridge));
 skin*=mix(.58,1.25,grain)*(.77+.38*micro)*(.97-.42*wet);
 float g=pow(max(0.,dot(reflect(rd,b),lamp)),18.);
 float warm=heat(p.xz,l);
 vec3 c;
 if(l>0.||p.y<-15.){
   vec3 incident=normalize(vec3(0.,61.-p.y-l*habitat.z,0.)-bore(p).xyx*vec3(1.,0.,1.));
   float bounce=max(.1,-b.y)*exp(-abs(p.y+l*habitat.z)*.013);
   c=skin*(vec3(.12,.109,.098)+vec3(.95,.52,.25)*max(0.,dot(b,incident))+
     vec3(.15,.5,.53)*bounce)*ao;
   c+=vec3(.5,.29,.095)*pow(mainCord,2.7)*(.36+.72*warm)*(.3+n);
 }else{
   float shade=smoothstep(-5.,24.,pore(p+lamp*33.));
   float s=max(0.,dot(b,lamp));
   c=skin*mix(vec3(.22,.2,.185),vec3(1.25,1.14,.98),shade*s)*ao;
   c+=vec3(.25,.18,.12)*g;
 }
 float rim=pow(1.-abs(dot(b,rd)),3.);
 c+=vec3(.35,.28,.19)*(rim*.26+wet*g)*ao;
 return c;
}
void main(){
 vec3 rd=normalize(front*lens+side*screen.x*aspect+up*screen.y);
 bool wet;
 float t=castRay(eye,rd,wet);
 vec3 p=eye+rd*t;
 float l=level(p.y);
 vec3 fog=eye.y < -80.?vec3(.049,.044,.037):mist(rd);
 vec3 c=fog;
 if(t<2000.){
   c=wet?water(p,rd,l):fungus(p,rd,l);
#ifdef TRUNK_SURVEY
   if(l==0.)c*=.48+.52*textureLod(canopyShadow,.5+p.xz/(2.*halfWidth),0.).r;
#endif
   if(survey){
     vec4 f=sampleAt(p.xz);
     c=mix(vec3(.002,.027,.045),vec3(.028,.72,.6),heat(p.xz,0.));
     if(!wet)c=vec3(.142,.051,.029)*(.35+.76*norm(p).y)+f.b*vec3(.093,.053,.028);
   }
   float fade=1.-smoothstep(.77,1.,max(abs(p.x),abs(p.z))/halfWidth);
   float haze=t*mix(eye.y< -80.?.0043:.0034,.00061,smoothstep(66.,445.,eye.y));
   c=mix(fog,c,fade*exp(-haze*haze*.48));
 }else if(rd.y>0.&&eye.y>-60.){
   float n=fb(rd.xz*5./(.4+rd.y)+clock*.005);
   c*=1.+smoothstep(.0,.45,rd.y)*(1.5*n-1.);
 }
 color=vec4(grade(c),1.);
 float w=max(.12,t*dot(rd,front));
 gl_FragDepth=t>=2000.?.999999:min(.99999,1.00005-.12/w);
}`,
rootV:`layout(location=0) in vec2 param;
layout(location=1) in vec4 a;
layout(location=2) in vec4 b;
layout(location=3) in vec4 c;
layout(location=4) in vec4 d;
layout(location=5) in vec4 along;
layout(location=6) in vec4 across;
layout(location=7) in vec4 variation;
out vec3 pos;
out vec3 normal;
out vec4 wood;
vec4 curve(float t){
 return b+.5*t*(c-a+t*(2.*a-5.*b+4.*c-d+t*(3.*(b-c)+d-a)));
}
void main(){
 float u=param.x,v=param.y;
 vec4 q=curve(u);
 float distanceM=mix(along.w,across.w,u);
 float seed=variation.x;
 float winding=seed+distanceM*.059+.37*sin(distanceM*.161+seed);
 vec3 tangent=normalize(curve(u+.001).xyz-curve(u-.001).xyz);
 vec3 axis=mix(along.xyz,across.xyz,u);
 vec3 T=normalize(cross(tangent,axis)),S=cross(T,tangent);
 float t=v+winding*.33;
 float lobe=cos(5.*t+seed)*.123+.081*cos(9.*t+winding)+.11*sin(3.*t+.64*seed);
 float swell=1.+.069*sin(distanceM*.28+seed)+.041*cos(distanceM*.76+1.34*seed);
 vec3 radial=cos(v)*S+sin(v)*T;
 float r=max(.015,q.w)*swell;
 float curl=variation.y;
 if(curl>0.){
   float o=winding*curl+seed+variation.z;
   q.xyz+=r*(.95+.22*cos(distanceM*.249+seed))*(cos(o)*S+sin(o)*T);
   r*=variation.w;
 }
 pos=q.xyz+r*(1.+lobe)*radial;
 normal=radial+.21*sin(5.*t+seed)*(-sin(v)*S+cos(v)*T);
 wood=vec4(t,distanceM,seed,q.w);
 gl_Position=project(pos);
}`,
rootF:`in vec3 normal;
in vec4 wood;
void main(){
 vec3 delta=pos-eye;
 float seed=wood.z;
 float a=wood.x+.18*sin(wood.y*.23+seed);
 float spine=wood.y;
 float n=fb(vec2(2.*cos(a),2.*sin(a))+vec2(spine*.062,seed));
 float dry=fb(pos.xz*.12+vec2(.46,.7)*pos.y);
 float swirl=sin(a*6.+seed+spine*.074);
 vec2 grainUV=vec2(cos(a+swirl*.08),sin(a+swirl*.08))*16.+vec2(seed,spine*.24);
 float rough=fb(grainUV+.23*vec2(dry,n));
 float fleck=fb(pos.xz*1.83+pos.y*vec2(.52,1.));
 float line=a*21.+n*18.+2.8*rough+1.4*sin(spine*.8+seed)*swirl;
 float crack=smoothstep(.35,.9,sin(line))*(.44+.96*rough);
 float fibre=.5+.5*sin(line*4.+2.*n+sin(line*.5));
 float warm=.5+.5*cos(6.*a+seed);
 vec3 base=mix(vec3(.049,.012,.006),vec3(.243,.083,.031),n*.73+warm*.26);
 base*=mix(.43,1.47,dry)*(.69+.57*fibre)*(1.-.64*crack)*(.3+.89*fleck+.44*rough);
 base+=vec3(.11,.052,.018)*smoothstep(.46,.91,dry)*fibre;
 float grain=rough+.5*fleck-.42*crack;
 vec3 v=normalize(delta),N=normalize(normal);
 vec3 t=cross(dFdy(pos),N),b=cross(N,dFdx(pos));
 float det=dot(dFdx(pos),t);
 vec3 relief=sign(det)*(t*dFdx(grain)+b*dFdy(grain))/max(.0001,abs(det));
 N=normalize(N-relief/(2.+length(relief)*1.2));
 float below=smoothstep(0.,130.,-pos.y);
 vec3 light=normalize(mix(lamp,vec3(.21,-.66,.73),below));
 float s=max(0.,dot(N,light));
 float glint=pow(max(0.,dot(reflect(v,N),light)),18.);
 vec3 lit=base*(.25+1.22*s)+vec3(.21,.162,.12)*glint*(1.-crack);
 lit+=vec3(.18,.091,.046)*pow(1.-abs(dot(v,N)),4.)*(.26+dry);
 lit*=mix(1.,.67,below);
 lit+=below*vec3(.038,.055,.04)*max(0.,-N.y);
 float fog=length(delta)*mix(mix(.0034,.0043,below),.00061,smoothstep(66.,445.,eye.y));
 vec3 bg=mix(mist(v),vec3(.049,.044,.037),below);
 float edge=smoothstep(.77,1.,max(abs(pos.x),abs(pos.z))/halfWidth);
 color=vec4(grade(mix(lit,bg,max(edge,1.-exp(-fog*fog*.48)))),1.);
}`
}

async function explore({width,half,field,volume},ocean,shaders,roots,extension){
 const canvas=document.querySelector('canvas'),gl=canvas.getContext('webgl2',{antialias:false,alpha:false,preserveDrawingBuffer:true})
 if(!gl)throw Error('Open with WebGL2 enabled')
 const {sin,cos,PI}=Math
 function program(v,f){
   const p=gl.createProgram()
   for(const [type,code] of [[gl.VERTEX_SHADER,v],[gl.FRAGMENT_SHADER,f]]){
     const s=gl.createShader(type)
     gl.shaderSource(s,'#version 300 es\n'+shaders.common+code)
     gl.compileShader(s)
     if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s))
     gl.attachShader(p,s)
   }
   gl.linkProgram(p)
   if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(p))
   return p
 }
 const streamed=!!extension?.stand.book?.stream
 if(streamed){
   // Reuse a seamless four-octave field across all fragments and eyes.
   // Only the scalar material noise is cached. Scene and depth stay native.
   const n=1024,bytes=new Uint8Array(n*n)
   const lattice=new Float32Array(n*n)
   let seed=ocean.seed
   for(let i=0;i<lattice.length;i++){
     seed=(Math.imul(1664525,seed)+1013904223)>>>0
     lattice[i]=seed/4294967296
   }
   const octave=(x,y,period)=>{
     const i=Math.floor(x),j=Math.floor(y),mask=period-1
     const sample=(a,b)=>lattice[(b&mask)*n+(a&mask)]
     const s=x-i,t=y-j,u=s*s*(3-2*s),v=t*t*(3-2*t)
     return (sample(i,j)*(1-u)+sample(i+1,j)*u)*(1-v)+(sample(i,j+1)*(1-u)+sample(i+1,j+1)*u)*v
   }
   for(let j=0;j<n;j++)for(let i=0;i<n;i++){
     bytes[j*n+i]=Math.round(255*(.53*octave(i/8,j/8,128)+.27*octave(i/4,j/4,256)+.13*octave(i/2,j/2,512)+.07*lattice[j*n+i]))
   }
   gl.activeTexture(gl.TEXTURE6)
   gl.bindTexture(gl.TEXTURE_2D,gl.createTexture())
   gl.texImage2D(gl.TEXTURE_2D,0,gl.R8,n,n,0,gl.RED,gl.UNSIGNED_BYTE,bytes)
   gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR)
   gl.generateMipmap(gl.TEXTURE_2D)
   gl.activeTexture(gl.TEXTURE0)
   shaders.common=shaders.common.replace(/float fb\(vec2 p\)\{[^}]+\}/,
     'uniform sampler2D materialNoise;float fb(vec2 p){return textureLod(materialNoise,p/128.,0.).r;}')
 }
 const sea=program(shaders.skyV,shaders.fsCommon+shaders.poreF)
 const silk=program(shaders.fiberV,shaders.fsCommon+shaders.fiberF)
 const tex=gl.createTexture()
 gl.bindTexture(gl.TEXTURE_2D,tex)
 const samples=Uint8Array.from(atob(field),c=>c.charCodeAt(0))
 gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,width,width,0,gl.RGBA,gl.UNSIGNED_BYTE,samples)
 for(const k of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,k,gl.CLAMP_TO_EDGE)
 for(const k of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER])gl.texParameteri(gl.TEXTURE_2D,k,gl.LINEAR)
 function buffer(data,target=gl.ARRAY_BUFFER){
   gl.bindBuffer(target,gl.createBuffer());gl.bufferData(target,data,gl.STATIC_DRAW)
 }
 function attr(index,size,stride=0,offset=0){
   gl.enableVertexAttribArray(index)
   gl.vertexAttribPointer(index,size,gl.FLOAT,false,stride,offset)
   if(index)gl.vertexAttribDivisor(index,1)
 }
 function grid(nx,nz,vertex){
   const vao=gl.createVertexArray()
   gl.bindVertexArray(vao)
   const array=[],index=[]
   for(let j=0;j<=nz;j++)for(let i=0;i<=nx;i++){
     array.push(...vertex(i,j))
     if(i<nx&&j<nz){
       const a=i+(nx+1)*j,b=a+nx+1
       index.push(a,b,a+1,b,b+1,a+1)
     }
   }
   buffer(new Float32Array(array));attr(0,vertex(0,0).length)
   buffer(new Uint32Array(index),gl.ELEMENT_ARRAY_BUFFER)
   return {vao,count:index.length}
 }
 const n=width-1
 const {size,slices,top,step}=volume
 const packed=Uint8Array.from(atob(volume.brick),c=>c.charCodeAt(0))
 const raw=await new Response(new Blob([packed]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
 const data=new Uint8Array(raw)
 if(data.length!==size*size*slices)throw Error('Invalid ocean brick')
 gl.pixelStorei(gl.UNPACK_ALIGNMENT,1)
 function allocation(target){
   gl.bindTexture(target,gl.createTexture())
   gl.texParameteri(target,gl.TEXTURE_MIN_FILTER,gl.LINEAR)
   gl.texParameteri(target,gl.TEXTURE_MAG_FILTER,gl.LINEAR)
   for(const axis of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T,gl.TEXTURE_WRAP_R])gl.texParameteri(target,axis,gl.CLAMP_TO_EDGE)
 }
 gl.activeTexture(gl.TEXTURE1)
 allocation(gl.TEXTURE_3D)
 gl.texImage3D(gl.TEXTURE_3D,0,gl.R8,size,size,slices,0,gl.RED,gl.UNSIGNED_BYTE,data)
 gl.activeTexture(gl.TEXTURE2)
 allocation(gl.TEXTURE_2D)
 gl.texImage2D(gl.TEXTURE_2D,0,gl.R8,size,size,0,gl.RED,gl.UNSIGNED_BYTE,Uint8Array.from(atob(volume.heat),c=>c.charCodeAt(0)))
 gl.activeTexture(gl.TEXTURE0)
 const {tier,levels,pitch:spacing,offset,phase}=ocean.network
 const [cx,cz]=ocean.centre
 const mouth=ocean.mouth.map((a,i)=>a-ocean.centre[i])
 const shaft=(h)=>[mouth[0]+24*sin(h*.009+phase)+11*cos(h*.021-phase)-24*sin(phase)-11*cos(phase),
     mouth[1]+29*cos(h*.008+phase)+9*sin(h*.017)-29*cos(phase)]
 // Generate interwoven bundles between real surface intersections. The
 // viewer holds a single tier at a time. Each strand starts and ends in mat.
 function poreAt(x,y,z){
   const u=(x+half)/step,v=(z+half)/step,w=(top-y)/step
   const i=Math.floor(u),k=Math.floor(v),j=Math.floor(w)
   if(i<0||i>=size-1||k<0||k>=size-1||j<0||j>=slices-1)return 60
   const base=(j*size+k)*size+i
   const line=r=>data[r]+(data[r+1]-data[r])*(u-i)
   const plane=r=>line(r)*(1-v+k)+line(r+size)*(v-k)
   return (plane(base)*(1-w+j)+plane(base+size*size)*(w-j)-128)*.5
 }
 const hypha=grid(24,6,(i,j)=>[i/24,2*PI*j/6])
 const bundle=gl.createBuffer()
 gl.bindBuffer(gl.ARRAY_BUFFER,bundle)
 attr(1,4,48);attr(2,4,48,16);attr(3,4,48,32)
 let cached=-1
 function weave(layer){
   if(layer===cached)return
   cached=layer
   const rows=[],level=-layer*tier
   let state=(ocean.seed+layer*1821+1)>>>0
   function random(){state=(Math.imul(1664525,state)+1013904223)>>>0;return state/4294967296}
   function anchor(x,z,ceiling){
     const dir=ceiling?1:-1
     let h=level+(layer?31:75)
     if(poreAt(x,h,z)<0)return null
     for(let i=0;i<21;i++){
       if(poreAt(x,h,z)<0){
         for(let n=0;n<6;n++)h+=dir*(poreAt(x,h,z)>0?1:-1)*4/(2**n)
         if(h<level+1||h>level+123)return null
         return [x,h+dir*1.4,z]
       }
       h+=dir*7
     }
     return null
   }
   const extent=layer?425:600
   for(let i=0;i<(layer?4550:15800);i++){
     const x=(2*random()-1)*extent,z=(2*random()-1)*extent
     const ceiling=layer&&random()<.61
     const a=anchor(x,z,ceiling)
     if(!a)continue
     const t=4*sin(x*.018)+cos(z*.035)*2+random()*1.9
     const span=8+random()*(layer?61:29)
     const b=anchor(x+span*cos(t),z+span*sin(t),ceiling)
     if(!b)continue
     const weight=.085+random()**2.7*(ceiling?.6:1.25),wind=random()*6.28
     const arch=ceiling?-Math.min(Math.min(a[1],b[1])-level-3,5+random()**2*40):.8+random()**3*4.5
     for(let s=0;s<5;s++){
       const w=s?weight*(.089+.27*random()):weight
       rows.push(...a,w,...b,s?weight*(1.+random()*3.1):0,arch,wind+.88*s,1.57*s,5+random()*9)
     }
   }
   gl.bindBuffer(gl.ARRAY_BUFFER,bundle)
   gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(rows),gl.DYNAMIC_DRAW)
   hypha.size=rows.length/12
 }
 // Draw continuous tapered splines. Parallel transport avoids flips at elbows.
 // Fine wrapping strands share their parent centreline and have no gameplay state.
 const timber=roots?program(shaders.rootV,shaders.fsCommon+shaders.rootF):null
 const rootsMesh=[]
 if(roots){
   const batches=[[],[],[]]
   const dir=(a,b)=>a.slice(0,3).map((x,i)=>b[i]-x)
   const normalize=a=>a.map(v=>v/(Math.hypot(...a)||1))
   const cross=([x,y,z],[a,b,c])=>[y*c-z*b,z*a-x*c,x*b-y*a]
   for(const path of roots.paths){
     const points=path.points.map(([x,y,z,r])=>[x-cx,y-ocean.datum,z-cz,r])
     if(path.kind==='tap'){
       const [x,y,z,r]=points[0]
       points.unshift([x,y+r*.86,z,.025],[x,y+r*.66,z,r*.68])
     }
     let length=0,axis
     const at=i=>points[Math.max(0,Math.min(points.length-1,i))]
     const frame=points.map((p,i)=>{
       const tangent=normalize(dir(at(i-1),at(i+1)))
       if(i)length+=Math.hypot(...dir(at(i-1),p))
       if(!axis||Math.hypot(...cross(axis,tangent))<.025)axis=Math.abs(tangent[1])>.8?[0,0,1]:[0,1,0]
       axis=normalize(cross(tangent,cross(axis,tangent)))
       return [...axis,length]
     })
     const seed=(Math.abs(points[0][0]*.7+points[1][2]*.94))%87
     for(let i=0;i<points.length-1;i++){
       const row=[...at(i-1),...at(i),...at(i+1),...at(i+2),...frame[i],...frame[i+1],seed]
       const lod=['lateral','uptake'].includes(path.kind)?2:path.kind==='feeder'?1:0
       batches[lod].push(...row,0,0,1)
       for(let j=0;j<(lod===0?3:lod===1?2:0);j++)
         batches[2].push(...row,.72+j*.39,j*2.12,.18-j*.044)
     }
   }
   for(const [i,batch] of batches.entries()){
     if(!batch.length)continue
     const nx=[7,6,5][i],ny=[24,14,7][i]
     const m=grid(nx,ny,(u,v)=>[u/nx,v*2*PI/ny])
     buffer(new Float32Array(batch))
     for(let a=0;a<7;a++)attr(a+1,4,112,a*16)
     rootsMesh.push({...m,instances:batch.length/28})
   }
 }
 gl.bindVertexArray(null)
 gl.enable(gl.DEPTH_TEST)
 let x,y,z,yaw,pitch,survey=false,paused=location.hash.includes('still'),clock=0
 const views=extension?[[-84,275,442,-0.08,0.025],[147,14,-171,-0.17,0.58],[10,853,178,-0.03,-1.355],[377,226,25,-1.77,-0.055],[-32,99,-45,-1.3,-0.13],[-55,134,303,-0.31,-0.38]]:[[0,432,114,0,-1.302],[147,14,-171,-.17,.205],[-28,-tier*Math.min(6,levels)+8,-64,-1.43,.16],
   [0,432,114,0,-1.302],[-32,99,-45,-1.3,-.53],[119,17,166,.26,-.07]]
 if(extension?.stand.book)views[0]=extension.stand.book.camera
 let visible=!!roots
 const toggle=document.querySelector('#roots')
 function showRoots(){
   if(!roots||extension)return
   visible=!visible
   toggle.setAttribute('aria-pressed',String(visible))
   toggle.textContent=visible?'Roots on':'Roots off'
 }
 if(toggle)toggle.onclick=showRoots
 const buttons=[...document.querySelectorAll('nav button:not(#roots)')]
 function view(i){
   ;[x,y,z,yaw,pitch]=views[i];survey=!extension&&i===3
   if(y<=top&&poreAt(x,y,z)<4){
     ;[x,z]=shaft(y)
     y+=19
   }
   buttons.forEach((b,j)=>b.setAttribute('aria-pressed',String(i===j)))
 }
 buttons.forEach((b,i)=>b.onclick=()=>view(i))
 view(0)
 const forest=extension?.mount({gl,grid,attr,program,shaders,half,cx,cz,canvas,ocean},extension.stand,extension.sample,extension.line,extension.window)
 const composite=program(shaders.skyV,shaders.resolveF)
 const target=gl.createFramebuffer(),scene=gl.createTexture(),depthMap=gl.createTexture()
 function allocateView(w,h){
   gl.bindFramebuffer(gl.FRAMEBUFFER,target)
   gl.activeTexture(gl.TEXTURE3)
   gl.bindTexture(gl.TEXTURE_2D,scene)
   gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA8,w,h,0,gl.RGBA,gl.UNSIGNED_BYTE,null)
   gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR)
   gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,scene,0)
   gl.activeTexture(gl.TEXTURE4)
   gl.bindTexture(gl.TEXTURE_2D,depthMap)
   gl.texImage2D(gl.TEXTURE_2D,0,gl.DEPTH_COMPONENT24,w,h,0,gl.DEPTH_COMPONENT,gl.UNSIGNED_INT,null)
   for(const k of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER])gl.texParameteri(gl.TEXTURE_2D,k,gl.NEAREST)
   gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.TEXTURE_2D,depthMap,0)
   if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)throw Error('Ocean view attachment failed')
 }
 let allocated=false
 const keys=new Set()
 function hud(){document.body.classList.toggle('clean')}
 onkeydown=e=>{
   if(e.repeat||e.target?.matches?.('input')&&e.code!=='KeyH')return
   if(e.key&&'123456'.includes(e.key))view(Number(e.key)-1)
   if(e.code==='KeyH')hud()
   if(e.code==='KeyR')showRoots()
   if(e.code==='Space'){e.preventDefault();paused=!paused;forest?.pause()}
   keys.add(e.code)
 }
 onkeyup=e=>keys.delete(e.code)
 onblur=()=>keys.clear()
 canvas.onpointerdown=e=>canvas.setPointerCapture(e.pointerId)
 canvas.onpointermove=e=>{
   if(canvas.hasPointerCapture(e.pointerId)){
     yaw+=e.movementX*.004
     pitch=Math.max(-PI/2,Math.min(1.56,pitch-e.movementY*.004))
   }
 }
 let wheel=0
 canvas.onwheel=e=>{wheel=-e.deltaY*.03}
 let last=performance.now()
 function draw(now){
   const dt=Math.min(.09,(now-last)/1000);last=now
   if(!paused)clock+=dt
   forest?.update(dt,[x,y,z],[sin(yaw)*cos(pitch),sin(pitch),-cos(yaw)*cos(pitch)])
   const scale=Math.min(window.devicePixelRatio,3840/innerWidth,2160/innerHeight)
   const w=Math.round(innerWidth*scale),h=Math.round(innerHeight*scale)
   if(!allocated||canvas.width!==w||canvas.height!==h){allocateView(w,h);allocated=true;canvas.width=w;canvas.height=h;gl.viewport(0,0,w,h)}
   const speed=dt*(26+Math.max(0,y)*.43)*(keys.has('ShiftLeft')?3:1)
   const axis=(a,b)=>speed*(Number(keys.has('Key'+a))-Number(keys.has('Key'+b)))
   const dx=axis('D','A'),dz=axis('W','S')
   const clamp=v=>Math.max(-half*.67,Math.min(half*.67,v))
   const X=clamp(x+dx*cos(yaw)+dz*sin(yaw)),Z=clamp(z+dx*sin(yaw)-dz*cos(yaw))
   const Y=Math.max(-tier*levels-18,Math.min(extension?1400:620,y+axis('E','Q')+Math.min(5,Math.max(-5,wheel))))
   wheel=0
   if(poreAt(X,Y,Z)>2.2){x=X;y=Y;z=Z}
   if(keys.has('KeyG')){
     y=Math.max(0-tier*levels+4,Math.min(620,y+axis('E','Q')*2))
     ;[x,z]=shaft(y)
   }
   function use(p){
     gl.useProgram(p)
     const loc=name=>gl.getUniformLocation(p,name)
     gl.uniform3f(loc('eye'),x,y,z)
     gl.uniform3f(loc('front'),sin(yaw)*cos(pitch),sin(pitch),-cos(yaw)*cos(pitch))
     gl.uniform3f(loc('side'),cos(yaw),0,sin(yaw))
     gl.uniform3f(loc('up'),-sin(yaw)*sin(pitch),cos(pitch),cos(yaw)*sin(pitch))
     if(streamed)gl.uniform1i(loc('materialNoise'),6)
     gl.uniform1i(loc('scene'),3)
     gl.uniform1i(loc('canopyShadow'),5)
     gl.uniform1i(loc('depthMap'),4)
     gl.uniform1i(loc('brick'),1)
     gl.uniform1i(loc('warmth'),2)
     gl.uniform4f(loc('dims'),size,slices,top,step)
     gl.uniform4f(loc('habitat'),spacing,phase,tier,levels)
     gl.uniform3fv(loc('substrate'),ocean.style.substrate)
     gl.uniform1f(loc('fogDensity'),ocean.style.fogDensity)
     gl.uniform1f(loc('life'),ocean.maturity*Math.min(ocean.supply,1))
     gl.uniform2f(loc('origin'),cx,cz-offset)
     gl.uniform1f(loc('clock'),clock);gl.uniform1f(loc('aspect'),w/h)
     gl.uniform1f(loc('halfWidth'),half);gl.uniform1i(loc('survey'),survey)
   }
   gl.bindFramebuffer(gl.FRAMEBUFFER,target);gl.enable(gl.DEPTH_TEST)
   gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT)
   gl.bindVertexArray(null);use(sea);gl.drawArrays(gl.TRIANGLES,0,3)
   if(!survey&&ocean.maturity*ocean.supply>0){
     weave(Math.max(0,Math.min(levels,Math.round(-y/tier))))
     gl.bindVertexArray(hypha.vao);use(silk)
     gl.drawElementsInstanced(gl.TRIANGLES,hypha.count,gl.UNSIGNED_INT,0,hypha.size)
   }
   if(!survey&&visible){
     use(timber)
     for(const m of rootsMesh){
       gl.bindVertexArray(m.vao)
       gl.drawElementsInstanced(gl.TRIANGLES,m.count,gl.UNSIGNED_INT,0,m.instances)
     }
   }
   forest?.draw(use)
   gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.disable(gl.DEPTH_TEST)
   gl.activeTexture(gl.TEXTURE3);gl.generateMipmap(gl.TEXTURE_2D)
   gl.bindVertexArray(null);use(composite);gl.drawArrays(gl.TRIANGLES,0,3)
   document.querySelector('output').textContent=survey?'Teal   hot water   /   Ochre   mycelium':Math.round(x+cx)+' X   /   '+Math.round(z+cz)+' Z   /   '+(y>=0?Math.round(y)+' m above datum':Math.round(-y)+' m deep')
   if(gl.isContextLost()||gl.getError())throw Error('GPU inspection failed')
   canvas.dataset.rootCount=String(visible&&!survey?roots.paths.length:0)
   canvas.dataset.ready='true'
   canvas.dataset.pose=JSON.stringify([x,y,z,yaw,pitch])
   requestAnimationFrame(draw)
 }
 requestAnimationFrame(draw)
}

export function oceanPage(saved,patch){
 const stand=saved.trunks,parent=stand?saved.parent:saved
 const {ocean}=parent.parent??parent,roots=parent.roots
 const active=stand?{...shaders,trunkV,trunkF,common:'#define TRUNK_SURVEY\n'+shaders.common}:shaders
 const extension=stand?`{stand:${JSON.stringify(stand)},mount:${mountTrunks},window:${stand?.book?.stream?forestWindow:'null'},sample:${trunkAt},line:${trunkLine}}`:'null'
 return `<!doctype html><html lang="en"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${stand?'Trunks':'Fungal Ocean'} | Across the Canopy</title>
<style>
*{box-sizing:border-box}body{background:#001523;margin:0;color:#faf7ec;font:14px system-ui}
canvas{display:block;width:100vw;height:100dvh;touch-action:none;cursor:grab}
canvas:active{cursor:grabbing}
header,footer{position:fixed;inset:0 0 auto;pointer-events:none;padding:3vw 4vw;background:linear-gradient(#02121fcc,transparent)}
header{display:flex;justify-content:space-between;gap:18px;align-items:flex-start;flex-wrap:wrap}
footer{inset:auto 0 0;background:linear-gradient(transparent,#02121fd9);display:flex;gap:10px;justify-content:space-between;flex-wrap:wrap}
h1{font:normal clamp(28px,3.2vw,58px) Georgia,serif;letter-spacing:-.045em;margin:.2em 0}
small{font-weight:600;font-size:11px;letter-spacing:.17em;color:#a7efdb}
output{white-space:pre;font-variant-numeric:tabular-nums}nav{display:flex;flex-wrap:wrap;pointer-events:auto;border-radius:2em;background:#041421ac;padding:4px}
button{cursor:pointer;border:0;border-radius:2em;background:none;font:inherit;color:inherit;padding:.6em 1em}
[aria-pressed=true]{color:#082926;background:#c4f3db}
.clean :is(header,footer){display:none}
@media(max-width:680px){body{font-size:11px}button{padding:.56em .67em}nav{border-radius:12px;max-width:95vw}footer span{max-width:88vw}}
${stand?trunkStyle:''}
</style><canvas aria-label="Fungal ocean, drag to look around"></canvas>
<header><div><small>${stand?'03':roots?'02':'01'} &nbsp; / &nbsp; ACROSS THE CANOPY</small><h1>${stand?.book?'The fallen grove':stand?'The life of a trunk':roots?'Fungal Ocean + Roots':'Fungal Ocean'}</h1>
Seed ${ocean.seed} &nbsp; / &nbsp; ${ocean.network.levels} levels &nbsp; / &nbsp; ${ocean.network.levels*ocean.network.tier} m deep${stand?'<span id="state"></span>':''}</div>
<nav>${stand?'<button>'+(stand.book?'Crossing':'Grove')+'</button><button>Surface</button><button>Above</button><button>Fall</button><button>Bank</button><button>Pile</button>':'<button>Above</button><button>Surface</button><button>Deep cave</button><button>Heat</button><button>Bank</button><button>Channel</button>'}${roots&&!stand?'<button id="roots" aria-pressed="true">Roots on</button>':''}</nav></header>
${stand?trunkControls:''}
<footer><output></output><span>Drag to look &nbsp; WASD to fly &nbsp; Q/E altitude &nbsp; G + Q/E follow shaft &nbsp; Space pause ${roots&&!stand?'&nbsp; R roots ':''}&nbsp; H hide</span></footer>
<script>(${explore})(${JSON.stringify(patch)},${JSON.stringify(ocean)},${JSON.stringify(active)},${JSON.stringify(roots??null)},${extension})</script></html>`
}
