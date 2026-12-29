const shaders={
common:`precision highp float;
uniform vec3 eye,front,side,up;
uniform float clock,aspect,halfWidth;
uniform sampler2D field;
uniform bool survey;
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
 float low=0.,high=min(t,max(360.,eye.y*2.));
 float start=(y0-eye.y)/ray.y,end=(y0+60.-eye.y)/ray.y;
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
   if(h<=.49)continue;
   float activeHeat=smoothstep(.49,.91,h);
   vec3 base=vec3(pt.x,y0,pt.y);
   if(pore(base)<0.||length(bore(base))<55.)continue;
   vec2 drift=pt*.14+vec2(.39*sin(.13*y+pt.x*.06),.1*y);
   float detail=noise(drift*1.86-clock*.3);
   float cloud=noise(.46*drift+vec2(.13*sin(y*.24),-clock*.11)+detail*.65);
   float trail=noise(pt*.041+vec2(.16*sin(.21*y-clock*.36+pt.y*.18),detail*.32));
   float body=smoothstep(.59,.91,.55*cloud+.45*trail);
   float core=smoothstep(.54,.78,noise(pt*.064+.12*detail+vec2(.08*cos(y*.42),.15*sin(y*.22))));
   float dens=activeHeat*(.00065+.011*body+.085*core*cloud*cloud)*exp(-y/16.)*(1.-smoothstep(39.,60.,y));
   float a=exp(-od)*(1.-exp(-stride*dens));od+=stride*dens;
   light+=a*mix(vec3(.26,.54,.59),vec3(.65,.53,.29),.5*trail+.3*cloud);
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
   c=mix(c,halo,.045)+.29*max(halo-.46,vec3(0.));
   c=mix(c,sqrt(cloud.rgb/max(.0001,cloud.a)),cloud.a);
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
 float u=strand.x,a=strand.y+10.*u,id=strand.z;
 float fibre=.5+.5*sin(a*7.+sin(a*11.+u*2.)*.9+id);
 float line=.5+.5*cos(a*2.+id);
 float detail=fb(vec2(u*12.+id,cos(a)*11.));
 float beam=pow(max(0.,sin(13.*u+id-clock*.37)),8.);
 vec3 n=normalize(exterior);
 float down=smoothstep(0.,140.,-pos.y);
 float pearl=pow(max(0.,sin(u*110.+id)),12.);
 vec3 ivory=mix(vec3(.123,.066,.05),vec3(.79,.64,.51),line);
 vec3 glow=mix(vec3(.012,.89,.83),vec3(1.,.32,.048),smoothstep(-.34,.26,cos(id*.78)));
 vec3 l=normalize(mix(lamp,vec3(.3,-1.,.47),down));
 vec3 c=ivory*(.18+.54*detail+.38*fibre)*(.19+.84*max(0.,dot(l,n)));
 c*=mix(.68,.26,down)*(.55+.9*detail);
 float young=1.-smoothstep(.16,.44,strand.w);
 c+=glow*(.041+.56*beam+.77*pearl)*(.11+young*.88)*(.16+.85*fibre);
 c+=glow*.075*pow(1.-abs(dot(n,normalize(d))),3.);
 float fog=length(d)*mix(.0052,.0085,down);
 c=mix(mix(mist(normalize(d)),vec3(.018,.09,.103),down),c,exp(-.5*fog*fog));
 color=vec4(grade(c),1.);
}`,
fsCommon:`in vec3 pos;
out vec4 color;
vec3 mist(vec3 ray){
  float sun=max(dot(ray,lamp),0.);
  float sky=smoothstep(-.28,.48,ray.y);
  vec3 a=mix(vec3(.007,.031,.068),vec3(.006,.011,.036),sky);
  a+=vec3(.012,.082,.083)*exp(-8.*abs(ray.y))+.009*sun;
  a+=vec3(.024,.14,.13)*pow(sun,9.)+vec3(.21,.39,.29)*pow(sun,54.);
  return a;
}
vec3 grade(vec3 c){
  c=max(c,vec3(0));
  c=(c*(2.51*c+.03))/(c*(2.43*c+.59)+.14);
  return pow(clamp(c,0.,1.),vec3(.48));
}
void finish(vec3 c){
  vec3 d=pos-eye;float dist=length(d);
  float haze=dist*(.00345-.00265*smoothstep(45.,480.,eye.y));
  haze*=.8+.5*(1.-smoothstep(0.,55.,pos.y));
  float edge=smoothstep(.8,1.,max(abs(pos.x),abs(pos.z))/halfWidth);
  vec3 ray=d/dist;
 float beam=fb((ray.xz-lamp.xz*.54)*16./(1.+max(-.4,ray.y)))*smoothstep(-.4,.3,ray.y);
 c=mix(c,mist(ray)*(.8+.7*beam),max(edge,1.-exp(-haze*haze*.48)));
  color=vec4(grade(c),1.);
}
`,
skyV:`out vec2 screen;
out vec3 pos;
void main(){
 pos=vec3(0.);
 screen=vec2((gl_VertexID<<1)&2,gl_VertexID&2)*2.-1.;
 gl_Position=vec4(screen,.99999,1.);
}`,
capV:`layout(location=0) in vec4 ring;
layout(location=1) in vec4 base;
layout(location=2) in vec4 genes;
out vec3 pos;
out vec4 uv;
out vec2 tint;
void main(){
 float a=ring.x,rad=ring.y,h=ring.z,t=ring.w;
 float phase=genes.w*6.283;
 vec2 d=vec2(cos(a),sin(a));
 float lobe=sin(a*3.+phase)+.57*sin(7.*a-phase)+.18*sin(a*15.+phase);
 vec2 dir=vec2(cos(genes.y),sin(genes.y));
 vec2 centre=base.xz+dir*(h*h*genes.x*.18);
 float ripple=sin(5.*a+phase)+.6*cos(10.*a+phase)+.3*sin(18.*a);
 vec2 q=rad*d*(1.+(.097*lobe+.07*sin(2.*a+phase))*rad);
 float height=base.y+h*genes.x+base.w*(.083*ripple*rad*rad+.21*dot(q,dir));
 pos=vec3(centre.x+base.w*q.x,height,centre.y+base.w*q.y);
 uv=vec4(q,h,t);tint=genes.zw;
 gl_Position=project(pos);
}`,
capF:`in vec4 uv;
in vec2 tint;
void main(){
 vec2 q=uv.xy;float a=atan(q.y,q.x),r=length(q),t=uv.w;
 vec3 V=normalize(eye-pos);
 vec3 N=normalize(cross(dFdx(pos),dFdy(pos)));
 float s=dot(N,lamp);
 float phase=tint.y*6.283;
 vec2 surface=q*4.+phase;
 float n=fb(surface),grit=fb(surface*16.+n);
 float radial=r+(.12*n+.036*grit);
 float folds=.5+.5*cos(66.*radial+1.78*sin(radial*21.+phase));
 float lip=exp(-abs(t-.57)*50.);
 float rings=.5+.5*sin(19.*radial+1.4*folds+phase);
 float dark=pow(smoothstep(0.,1.,n),2.);
 vec3 fluor=mix(vec3(1.,.264,.038),vec3(.02,.73,.86),smoothstep(.43,.59,tint.x));
 vec3 top=mix(vec3(.018,.012,.04),vec3(.29,.055,.03),dark);
 top=mix(top,fluor,(.055+.22*rings+.08*folds)*(.26+.88*grit));
 top*=.15+.91*max(s,0.)+.3*max(N.y,0.);
 top+=fluor*(.028+.18*rings*rings)*grit;
 float pores=smoothstep(.69,.78,noise(surface*25.))*smoothstep(.52,.66,n);
 top+=vec3(1.,.65,.28)*pores*1.6;
 float angle=a*47.+n*3.+phase;
 float gills=pow(.5+.5*cos(angle*2.),2.);
 vec3 under=fluor*(.17+1.1*gills+.42*sin(angle)*sin(angle))*(.25+.75*grit);
 under*=.21+.76*smoothstep(.21,1.,r);
 float ridge=.5+.5*sin(42.*a+uv.z*6.+n*5.);
 vec3 stem=vec3(.062,.048,.079)*(.45+.55*ridge)+fluor*pow(ridge,3.)*.23*uv.z*uv.z;
 vec3 c=mix(stem,under,smoothstep(.2,.31,t));
 c=mix(c,top,smoothstep(.56,.59,t));
 c+=fluor*lip*(1.1+.89*grit);
 c+=vec3(.3,.31,.24)*pow(max(dot(reflect(-lamp,N),V),0.),24.)*grit;
 float rim=pow(max(0.,1.-abs(dot(N,V))),3.);
 c+=fluor*(rim*.12+pow(ridge,10.)*.053)*smoothstep(.14,.69,uv.z);
 finish(c);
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
 vec3 glow=mix(vec3(.014,.36,.52),vec3(.025,.89,.55),hot);
 vec3 c=vec3(.001,.011,.024)+glow*(.058*fire*fire+.036*web+.25*shore)*(.56+.55*hot);
 vec3 refl=mist(r);
 if(l>0.){
   vec3 rp=p+24.*r;
   float cavern=clamp(pore(rp)/26.,0.,1.);
   refl=mix(vec3(.62,.19,.045)*pow(fb(rp.xz*.13),2.),vec3(.035,.17,.16),cavern);
   refl+=vec3(1.2,.48,.12)*pow(max(0.,sin(12.*r.x+4.*r.z)),12.)*cavern;
 }
 c+=refl*(.03+.52*fres);
 c+=vec3(.022,.32,.18)*pow(.5+.49*cos(31.*fire+.95*swell),11.)*fire;
 c+=vec3(.64,.88,.69)*pow(max(dot(r,lamp),0.),93.)*(l>0.?.26:.88);
 return c;
}
vec3 fungus(vec3 p,vec3 rd,float l){
 vec3 N=norm(p);
 float ao=occlusion(p,N);
 vec2 xy=p.xz*.85+p.y*vec2(.43,.91)+vec2(sin(.21*p.y+p.x*.12),cos(p.z*.14-.16*p.y))*1.38;
 float broad=fb(xy*.031);
 float fine=fb(xy*.55);
 float dust=fb(xy*2.6);
 vec2 w=vec2(broad,fb(xy*.053+2.));
 vec2 q=xy*.035+w*1.65+fine*.073;
 float d=lace(q);
 float e=lace(q*3.24+fine*.25+w*1.5);
 float small=lace(q*10.+dust*.09);
 float mainCord=exp(-d*17.);
 float thread=exp(-e*25.);
 float fuzz=exp(-small*36.);
 float stria=.5+.5*sin(d*396.+fine*3.+1.27*sin(e*56.));
 float clump=fb(p.xz*.008+p.y*.012);
 vec3 skin=mix(vec3(.023,.013,.035),vec3(.19,.088,.042),broad);
 skin+=vec3(.54,.39,.21)*(mainCord*(.62+.43*stria)+.32*thread+.2*fuzz);
 float tuft=fb(p.zy*1.7+p.x*.64);
 float twine=exp(-abs(tuft-.5)*90.);
 skin*=(.04+.63*fine+.38*dust)*(.07+1.21*fb(xy*3.71)+.31*tuft);
 skin+=vec3(.54,.38,.25)*twine*.41;
 float s=.5+.5*dot(N,lamp);
 vec3 tint=mix(vec3(.93,.31,.065),vec3(.012,.67,.59),smoothstep(.38,.61,clump));
 float glint=pow(max(0.,dot(reflect(rd,N),lamp)),14.);
 float hot=heat(p.xz,l);
 float wet=exp(-abs(p.y+l*habitat.z)*.31);
 float gleam=smoothstep(.32,.75,fb(xy*.056+11.));
 vec3 emission=tint*(exp(-d*59.)+.32*thread+.07*fuzz)*(.15+1.36*gleam)*(.21+.79*hot);
 vec3 c;
 if(l>0.||p.y<-15.){
   vec3 below=vec3(.016,.57,.59)*max(.13,-N.y)*exp(-abs(p.y+l*habitat.z)*.017);
   float key=max(0.,dot(N,normalize(vec3(0.,38.-p.y-l*habitat.z,0.)-bore(p).xyx*vec3(1.,0.,1.))));
   c=skin*(vec3(.068,.087,.16)*(.5+s)+below*1.29+vec3(1.,.36,.1)*key*.7)*ao;
   c+=emission*(1.63+.8*wet)+below*.038;
 }else{
   float shade=smoothstep(-3.,23.,pore(p+lamp*32.));
   c=skin*(.18+1.22*s*s*shade)*ao+emission*.73;
 }
 c+=vec3(.026,.54,.57)*wet*(.12+.56*thread+.38*mainCord)*hot;
 c+=vec3(.5,.62,.65)*glint*(.04+.21*fine)*ao;
 return c;
}
void main(){
 vec3 rd=normalize(front*lens+side*screen.x*aspect+up*screen.y);
 bool wet;
 float t=castRay(eye,rd,wet);
 vec3 p=eye+rd*t;
 float l=level(p.y);
 vec3 fog=eye.y < -80.?vec3(.007,.054,.066):mist(rd);
 vec3 c=fog;
 if(t<2000.){
   c=wet?water(p,rd,l):fungus(p,rd,l);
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
}`
}

async function explore({width,half,sites,field,volume},ocean,shaders){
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
 const sea=program(shaders.skyV,shaders.fsCommon+shaders.poreF)
 const silk=program(shaders.fiberV,shaders.fsCommon+shaders.fiberF)
 const caps=program(shaders.capV,shaders.fsCommon+shaders.capF)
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
 // Continuous stalk, underside, rolled lip and upper surface.
 const profile=[[.16,-.25,0],[.108,.16,.06],[.082,.49,.13],[.12,.64,.19],[.24,.73,.25],
    [.47,.77,.36],[.76,.75,.46],[.96,.72,.54],[1,.733,.57],[.96,.772,.6],
    [.81,.82,.66],[.64,.87,.73],[.39,.935,.81],[.2,.97,.89],[.08,.98,.95],[0,.975,1]]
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
   bodies.length=layer?0:sites.length*8
   lastEye=null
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
   for(let i=0;i<(layer?3550:12400);i++){
     const x=(2*random()-1)*extent,z=(2*random()-1)*extent
     const ceiling=layer&&random()<.61
     const a=anchor(x,z,ceiling)
     if(!a)continue
     const t=4*sin(x*.018)+cos(z*.035)*2+random()*1.9
     const span=8+random()*(layer?61:29)
     const b=anchor(x+span*cos(t),z+span*sin(t),ceiling)
     if(!b)continue
     const weight=.085+random()**2.7*(ceiling?.91:1.51),wind=random()*6.28
     const arch=ceiling?-Math.min(Math.min(a[1],b[1])-level-3,6+random()**2*37):.8+random()**3*4.5
     for(let s=0;s<6;s++){
       const w=s?weight*(.089+.27*random()):weight
       rows.push(...a,w,...b,s?weight*(1.+random()*3.1):0,arch,wind+.88*s,1.57*s,5+random()*9)
     }
   }
   // Small shelves follow damp faces of the same brick, even below sea level.
   for(let i=0;i<4200;i++){
     const x=(random()-.5)*830,z=(random()-.5)*830
     const a=anchor(x,z,false)
     if(!a||a[1]>level+25||random()>.82*ocean.maturity)continue
     const hue=random(),scale=1.2+random()*3.8
     for(let j=0;j<4;j++){
       const t=random()*6.28
       const u=x+j*1.2*cos(t),v=z+j*1.2*sin(t)
       const p=anchor(u,v,false)
       if(!p||p[1]<level)continue
       const r=scale*(1-j*.17)
       bodies.push(u,p[1],v,r,2.2+r*(1.1+random()),t,hue,random())
     }
   }
   gl.bindBuffer(gl.ARRAY_BUFFER,bundle)
   gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(rows),gl.DYNAMIC_DRAW)
   hypha.size=rows.length/12
 }
 const bodies=[]
 for(const f of sites){
   bodies.push(f.x-cx,f.at-ocean.datum,f.z-cz,f.span,f.rise,f.heading,f.hue,f.phase)
 }
 // Use full gills close to the eye. Keep the lip silhouette at a distance.
 const colonies=[56,24,12].map((sides,lod)=>{
   const rings=lod===0?profile:[0,2,4,7,8,10,12,15].map(j=>profile[j])
   const mesh=grid(sides,rings.length-1,(i,j)=>[i*2*PI/sides,...rings[j]])
   const data=new Float32Array(bodies.length+4200*4*8)
   buffer(data);attr(1,4,32);attr(2,4,32,16)
   return {...mesh,data,instances:gl.getParameter(gl.ARRAY_BUFFER_BINDING)}
 })
 let lastEye
 function select(){
   if(lastEye&&Math.hypot(x-lastEye[0],y-lastEye[1],z-lastEye[2])<9)return
   lastEye=[x,y,z]
   for(const batch of colonies)batch.size=0
   for(let i=0;i<bodies.length;i+=8){
     const dist=Math.hypot(x-bodies[i],y-bodies[i+1],z-bodies[i+2])
     const size=bodies[i+3]/Math.max(dist,1)
     const batch=colonies[size>.082?0:size>.023?1:2]
     for(let j=0;j<8;j++)batch.data[batch.size++]=bodies[i+j]
   }
   for(const batch of colonies){
     gl.bindBuffer(gl.ARRAY_BUFFER,batch.instances)
     if(batch.size)gl.bufferSubData(gl.ARRAY_BUFFER,0,batch.data,0,batch.size)
   }
 }
 gl.bindVertexArray(null)
 gl.enable(gl.DEPTH_TEST)
 let x,y,z,yaw,pitch,survey=false,paused=location.hash.includes('still'),clock=0
 const views=[[0,432,114,0,-1.302],[119,17,166,.26,-.07],[28,-tier*Math.min(6,levels)+7,124,-.12,.132],[0,432,114,0,-1.302]]
 const buttons=[...document.querySelectorAll('button')]
 function view(i){
   ;[x,y,z,yaw,pitch]=views[i];survey=i===3
   if(y<=top&&poreAt(x,y,z)<4){
     ;[x,z]=shaft(y)
     y+=19
   }
   buttons.forEach((b,j)=>b.setAttribute('aria-pressed',String(i===j)))
 }
 buttons.forEach((b,i)=>b.onclick=()=>view(i))
 view(0)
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
   if(e.repeat)return
   if('1234'.includes(e.key))view(Number(e.key)-1)
   if(e.code==='KeyH')hud()
   if(e.code==='Space'){e.preventDefault();paused=!paused}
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
   const scale=Math.min(window.devicePixelRatio,3840/innerWidth,2160/innerHeight)
   const w=Math.round(innerWidth*scale),h=Math.round(innerHeight*scale)
   if(!allocated||canvas.width!==w||canvas.height!==h){allocateView(w,h);allocated=true;canvas.width=w;canvas.height=h;gl.viewport(0,0,w,h)}
   const speed=dt*(26+Math.max(0,y)*.43)*(keys.has('ShiftLeft')?3:1)
   const axis=(a,b)=>speed*(Number(keys.has('Key'+a))-Number(keys.has('Key'+b)))
   const dx=axis('D','A'),dz=axis('W','S')
   const clamp=v=>Math.max(-half*.67,Math.min(half*.67,v))
   const X=clamp(x+dx*cos(yaw)+dz*sin(yaw)),Z=clamp(z+dx*sin(yaw)-dz*cos(yaw))
   const Y=Math.max(-tier*levels-18,Math.min(620,y+axis('E','Q')+Math.min(5,Math.max(-5,wheel))))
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
     gl.uniform1i(loc('scene'),3)
     gl.uniform1i(loc('depthMap'),4)
     gl.uniform1i(loc('brick'),1)
     gl.uniform1i(loc('warmth'),2)
     gl.uniform4f(loc('dims'),size,slices,top,step)
     gl.uniform4f(loc('habitat'),spacing,phase,tier,levels)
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
   if(!survey&&ocean.maturity*ocean.supply>0){
     select();use(caps)
     for(const colony of colonies){
       gl.bindVertexArray(colony.vao)
       gl.drawElementsInstanced(gl.TRIANGLES,colony.count,gl.UNSIGNED_INT,0,colony.size/8)
     }
   }
   gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.disable(gl.DEPTH_TEST)
   gl.activeTexture(gl.TEXTURE3);gl.generateMipmap(gl.TEXTURE_2D)
   gl.bindVertexArray(null);use(composite);gl.drawArrays(gl.TRIANGLES,0,3)
   document.querySelector('output').textContent=survey?'Teal   hot water   /   Ochre   mycelium':Math.round(x+cx)+' X   /   '+Math.round(z+cz)+' Z   /   '+(y>=0?Math.round(y)+' m above datum':Math.round(-y)+' m deep')
   if(gl.isContextLost()||gl.getError())throw Error('GPU inspection failed')
   canvas.dataset.ready='true'
   canvas.dataset.pose=JSON.stringify([x,y,z,yaw,pitch])
   requestAnimationFrame(draw)
 }
 requestAnimationFrame(draw)
}

export function oceanPage({ocean},patch){
 return `<!doctype html><html lang="en"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Fungal Ocean | Across the Canopy</title>
<style>
*{box-sizing:border-box}body{background:#001523;margin:0;color:#faf7ec;font:14px system-ui}
canvas{display:block;width:100vw;height:100dvh;touch-action:none;cursor:grab}
canvas:active{cursor:grabbing}
header,footer{position:fixed;inset:0 0 auto;pointer-events:none;padding:3vw 4vw;background:linear-gradient(#02121fcc,transparent)}
header{display:flex;justify-content:space-between;gap:18px;align-items:flex-start;flex-wrap:wrap}
footer{inset:auto 0 0;background:linear-gradient(transparent,#02121fd9);display:flex;gap:10px;justify-content:space-between;flex-wrap:wrap}
h1{font:normal clamp(28px,3.2vw,58px) Georgia,serif;letter-spacing:-.045em;margin:.2em 0}
small{font-weight:600;font-size:11px;letter-spacing:.17em;color:#a7efdb}
output{white-space:pre;font-variant-numeric:tabular-nums}nav{pointer-events:auto;border-radius:2em;background:#041421ac;padding:4px}
button{cursor:pointer;border:0;border-radius:2em;background:none;font:inherit;color:inherit;padding:.6em 1em}
[aria-pressed=true]{color:#082926;background:#c4f3db}
.clean :is(header,footer){display:none}
@media(max-width:680px){body{font-size:11px}button{padding:.5em .7em}}
</style><canvas aria-label="Fungal ocean, drag to look around"></canvas>
<header><div><small>01 &nbsp; / &nbsp; ACROSS THE CANOPY</small><h1>Fungal Ocean</h1>
Seed ${ocean.seed} &nbsp; / &nbsp; ${ocean.network.levels} levels &nbsp; / &nbsp; ${ocean.network.levels*ocean.network.tier} m deep</div>
<nav><button>Above</button><button>Surface</button><button>Deep cave</button><button>Heat</button></nav></header>
<footer><output></output><span>Drag to look &nbsp; WASD to fly &nbsp; Q/E altitude &nbsp; G + Q/E follow shaft &nbsp; Space pause &nbsp; H hide</span></footer>
<script>(${explore})(${JSON.stringify(patch)},${JSON.stringify(ocean)},${JSON.stringify(shaders)})</script></html>`
}
