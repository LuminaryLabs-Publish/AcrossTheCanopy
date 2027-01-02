import recipe from '../../data/canopy.json' with {type:'json'};
import {dielectric} from './highlights.js';
import {finishes} from './finishes.js';
import {sunlightGLSL, deepSurface} from './solar.js';
// Forest surface pipeline. Geometry is supplied in metres; tree vertices use
// a unit-height template and are scaled/turned by the per-instance attributes.
// Textures are deterministic, periodic 1024² RGBA fields generated at startup.

export const vertex = `#version 300 es
precision highp float;
layout(location=0) in vec3 position;
layout(location=1) in vec3 normal;
layout(location=2) in vec2 uv;
layout(location=3) in vec2 materialShade;
layout(location=4) in vec4 originHeight;
layout(location=5) in vec2 yawTint;
uniform mat4 vp; uniform vec3 eye;
uniform float time; uniform vec3 breeze; uniform vec3 contactPoint;
out vec3 vWorld;
out vec3 vNormal;
out vec2 vUv;
flat out float vMaterial;
out float vShade;
out float vTint;
out float vHeight;
void main(){
  float matId=materialShade.x;
  vec3 p=position;
  bool whorl=originHeight.w<0.;
  float isTree=step(1.01,originHeight.w);
  p*=max(abs(originHeight.w),0.0001);
  // Wind and contact are resolved in the same coordinates as the rider.
  // The root of every instanced blade has uv.y=0 and stays fixed.
  float rot=cos(yawTint.x),sine=sin(yawTint.x);
  if(whorl)p=vec3(rot*p.x+sine*p.z,p.y,-sine*p.x+rot*p.z)+originHeight.xyz;
  float foliage=max(max(step(0.5,matId)*step(matId,1.5),step(3.5,matId)*step(matId,5.5)),0.0);
  float branchMotion=step(0.0,matId)*step(matId,0.5)*.16;
  float phase=dot(originHeight.xyz,vec3(.071,.113,.053));
  float normalizedY=clamp(position.y,0.0,1.0);
  float sway=sin(time*1.13+phase+normalizedY*4.1)*.0022*originHeight.w*normalizedY*normalizedY*max(foliage,branchMotion)*isTree;
  if(matId==1. && isTree==0.) {
    // An anchored blade root (uv.y=0) and fluttering tip.
    sway+=(.052+.055*smoothstep(30.,140.,p.y))*uv.y*uv.y*sin(time*(1.42+.007*p.y)+p.x*.72+p.y*.57+p.z*.3);
  }
  bool sprayLeaf=matId>=31. && matId<=34.;
  if(sprayLeaf){
    float flex=uv.y*uv.y;
    float oscillate=sin(time*1.5+dot(p.xz,vec2(.37,.45)));
    if(whorl)flex*=clamp(yawTint.y*.78,.27,.93)*min(1.,abs(originHeight.w));
    p.xz+=flex*(.095+.039*oscillate)*clamp(breeze.xz,vec2(-10.),vec2(10.));
    p.y+=flex*.078*oscillate;
  }
  if(matId==1. || matId==4.){
    float flutter=matId==1.?uv.y*uv.y:.28;
    p.xz+=breeze.xz*flutter*(.044+.023*sin(time*2.3+p.x*.35+p.z*.51));
  }
  if(sprayLeaf || (matId==1. && materialShade.y>=1.5)) {
    vec3 delta=p-contactPoint;
    float push=1.-smoothstep(.35,${recipe.contact.reach},length(delta-vec3(0.,.82,0.)));
    p.xz+=delta.xz/max(.12,length(delta.xz))*push*uv.y*${recipe.contact.push};
    p.y-=push*uv.y*.24;
  }
  if(matId==23.||matId==24.){
    // Local blade offsets are packed in normal.xy for both representations.
    float angle=time*.61;
    p.xy+=(mat2(cos(angle),sin(angle),-sin(angle),cos(angle))*normal.xy-normal.xy);
  }
  p.x+=sway;
  float c=cos(yawTint.x),s=sin(yawTint.x);
  vec3 local=vec3(c*p.x+s*p.z,p.y,-s*p.x+c*p.z);
  vec3 world=whorl?p:local+originHeight.xyz;
  vec3 n=vec3(c*normal.x+s*normal.z,normal.y,-s*normal.x+c*normal.z);
  if(matId==5.){
    vec3 axis=normalize(vec3(eye.z-world.z,0.,world.x-eye.x));
    world+=(axis*(uv.x-.5)*2.0+vec3(0.,(.5-uv.y)*2.55,0.))*materialShade.y*originHeight.w;
  }
  vWorld=world; vNormal=matId==12.?normal:normalize(mix(normal,n,whorl?1.:isTree)); vUv=uv;
  vMaterial=matId; vShade=materialShade.y*(whorl?yawTint.y:1.); vTint=yawTint.y; vHeight=p.y;
  gl_Position=vp*vec4(world,1.0);
}`;

export const fragment = `#version 300 es
precision highp float;
in vec3 vWorld; in vec3 vNormal; in vec2 vUv;
flat in float vMaterial; in float vShade; in float vTint; in float vHeight;
uniform sampler2D botanical; uniform sampler2D spray; uniform sampler2D barkMap; uniform sampler2D barkNormal;
uniform sampler2D leafMap; uniform sampler2D leafNormal;
uniform vec3 eye; uniform float time; uniform vec3 rider; uniform vec4 climate;
out vec4 outColor;
vec3 srgbToLinear(vec3 c){return mix(c/12.92,pow((c+.055)/1.055,vec3(2.4)),step(vec3(.04045),c));}
vec3 linearToSrgb(vec3 c){c=max(c,vec3(0.0));return mix(c*12.92,1.055*pow(c,vec3(1.0/2.4))-.055,step(vec3(.0031308),c));}

${sunlightGLSL}
${dielectric}
float fogAmount(vec3 p){if(solarCenter.z>0.)return 0.;float distanceFog=.78*smoothstep(20.0,245.0,length(p-eye))+.22*smoothstep(225.0,660.0,length(p-eye));float depthFog=(1.0-smoothstep(-116.,40.,p.y))*smoothstep(6.,88.,length(p-eye));return clamp(max(distanceFog,depthFog*.68),0.0,.92);}
uniform highp samplerCube canopyProbe;
vec3 indirect(vec3 view,vec3 normal,float roughness,vec3 f0){
  vec3 reflected=reflect(-view,normal);
  vec3 environment=textureLod(canopyProbe,reflected,roughness*5.5).rgb;
  float grazing=pow(1.-clamp(dot(view,normal),0.,1.),5.);
  vec3 fresnel=mix(f0,max(vec3(1.-roughness),f0),grazing);
  float shelter=climate.w>0.?mix(.35,1.,climate.x):.85;
  return environment*fresnel*(1.-.40*roughness)*shelter;
}
uniform highp sampler2DShadow sunMap;
uniform vec3 sunOrigin,wideOrigin;
uniform highp sampler2DShadow wideMap;
uniform bool twoSplits;
float outerField(vec3 p){
  if(!twoSplits)return 1.;
  vec3 r=p-wideOrigin;
  vec2 uv=(r.xz+vec2(.68,-.38)*r.y)/153.6;
  float edge=max(max(abs(uv.x),abs(uv.y)),abs(r.y)/208.);
  if(edge>.49)return 1.;
  vec3 v=vec3(uv+.5,.5-r.y/208.-.00072);
  vec2 d=vec2(.00068,.00032);
  float q=.5*(texture(wideMap,v+vec3(d,0.))+texture(wideMap,v-vec3(d,0.)));
  return mix(q,1.,smoothstep(.412,.49,edge));
}
uniform sampler2D fibres;
float lightField(vec3 p){
  vec3 rel=p-sunOrigin;
  vec2 uv=(rel.xz+vec2(.68,-.38)*rel.y)/38.4+.5;
  float fade=max(max(abs(uv.x-.5),abs(uv.y-.5)),abs(rel.y)/52.);
  if(fade>.49)return outerField(p);
  vec3 v=vec3(uv,.5-rel.y/52.-.00078);
  vec2 d=vec2(.0011,.00049);
  float a=texture(sunMap,v+vec3(d,0.))+texture(sunMap,v-vec3(d,0.))
         +texture(sunMap,v+vec3(-d.y,d.x,0.))+texture(sunMap,v+vec3(d.y,-d.x,0.));
  return mix(a*.25,outerField(p),smoothstep(.405,.49,fade));
}
float canopy(vec3 p){
  vec2 q=p.xz+vec2(.68,-.38)*p.y+vec2(.13,.08)*sin(time*.63);
  vec4 grain=texture(fibres,q*.061);
  return smoothstep(.31,.59,.55*grain.a+.30*grain.b+.15*grain.g);
}
vec3 lambert(vec3 n,float sun){
  vec3 light=normalize(vec3(-.68,1.,.38));
  vec3 ambient=mix(vec3(.35,.20,.13),vec3(.29,.42,.53),n.y*.5+.5);
  return ambient+vec3(1.35,1.05,.66)*max(0.,dot(n,light))*sun;
}
void illuminate(){
  float id=vMaterial;
  float sun=lightField(vWorld)*(.14+.86*canopy(vWorld));
  if(solarCenter.z>0.)sun*=exposed(vWorld);
  // Leaf sprays use a stem-to-tip coordinate. Coarse lobes keep a common
  // world-space grain through cell refinement and microgeometry changes.
  if(id>=31. && id<=35.){
    vec3 n=normalize(vNormal);
    vec3 ray=normalize(eye-vWorld);
    vec3 l=normalize(vec3(-.68,1.,.38));
    vec3 anchored=vWorld+forestOrigin;
    vec2 st=anchored.xz+anchored.y*vec2(.55,.92);
    float clusters=texture(fibres,st*.062).b;
    vec3 pigment;
    if(id==35.){
      vec3 bits=texture(fibres,st*.32).rgb;
      float fleck=smoothstep(.32,.72,bits.r*.48+bits.g*.18+clusters*.34);
      pigment=mix(vec3(.028,.123,.085),vec3(.24,.46,.12),fleck);
      n=normalize(n+.54*(bits-.5));
    }else{
      float tile=id-31.;
      vec2 atlas=(vec2(mod(tile,2.),floor(tile*.5))+clamp(vUv,.003,.997))*.5;
      vec4 leaf=texture(botanical,atlas);
      if(leaf.a<.32)discard;
      // A common moisture tint spans the seam between adjacent cards.
      vec3 hue=mix(vec3(.64,.85,.748),vec3(.989,1.02,.70),clusters);
      pigment=leaf.rgb/max(.78,leaf.a)*hue*(.59+.54*vUv.y);
      n=faceforward(n,-ray,n);
    }
    float proximity=1.-smoothstep(8.,68.,distance(eye,vWorld));
    if(proximity>0.){
      vec4 cuticle=texture(leafNormal,st*.24);
      n=normalize(n+proximity*.29*(cuticle.rgb*2.-1.));
      pigment*=mix(1.,.63+.47*cuticle.a,proximity);
    }
    float transmission=max(0.,dot(-ray,l))*(1.-abs(dot(n,l)));
    float glint=pow(max(dot(n,normalize(l+ray)),0.),20.);
    vec3 sky=mix(vec3(.26,.42,.44),vec3(.69,.78,.88),n.y*.5+.5);
    vec3 sunlit=vec3(1.21,1.02,.65)*sun*(.2+max(0.,dot(n,l))+.65*transmission);
    outColor=vec4(pigment*(sky+sunlit)*vShade*(.60+.68*clusters)+sun*(glint*.045+
      pigment*vec3(1.12,1.,.46)*pow(max(dot(-ray,l),0.),3.)*${finishes.leaf.transmission}),1.);
    return;
  }
  if(id==36. || id==37.){
    vec2 st=vUv;
    float ember=id==36.?1.:0.;
    vec2 scroll=vec2(vShade,-time*(.058+.17*ember));
    float plume=texture(fibres,st*vec2(.51,.72)+scroll).a;
    float tendril=texture(fibres,st*vec2(.56,.29)+scroll*1.57).b;
    float fuel=1.-abs(st.x*2.-1.+.39*st.y*sin(vShade+time*2.+st.y*6.));
    float heat=fuel+.85*(plume-.47)+.67*(tendril-.51)-st.y*.83;
    if(heat<.17 || st.y>.76+.24*tendril)discard;
    vec3 color=mix(vec3(.096,.085,.093),vec3(.39,.31,.27),plume);
    if(id==36.)color=mix(vec3(1.,.105,.017),vec3(1.68,1.14,.36),smoothstep(.19,.88,heat));
    outColor=vec4(color,1.);
    return;
  }
  if(id>=13. && id!=16. && id!=17.){
    vec3 n=normalize(vNormal),view=normalize(eye-vWorld);
    vec4 patina=texture(fibres,vWorld.xz*.23+vWorld.y*vec2(.014,.031));
    float wet=solarCenter.z>0.?smoothstep(40.,470.,atmosphere.x-vWorld.y+eye.y):1.-smoothstep(-112.,12.,vWorld.y);
    vec3 milk=mix(vec3(.91,.66,.42),vec3(.54,.84,.77),wet);
    vec3 skin;
    if(id==13.){
      float radius=length(vUv);
      float phase=atan(vUv.y,vUv.x+.00001);
      float radial=radius+.021*patina.b+.012*sin(phase*7.);
      float blade=cos(phase*54.+sin(phase*9.)*1.7+patina.b);
      float ridges=cos(24.*radial+patina.b*2.);
      float gill=smoothstep(.018,.137,-vShade);
      float seam=1.-smoothstep(.024,.154,abs(vShade+.019));
      float dust=smoothstep(.72,.86,patina.g)*smoothstep(.35,.64,vShade);
      vec3 plum=mix(vec3(.64,.29,.19),vec3(.43,.22,.43),wet);
      skin=mix(plum,vec3(.78,.41,.36),.45*patina.a+.19*ridges+.14*patina.b);
      skin*=.74+.29*patina.r+.24*patina.b;
      skin=mix(skin,milk,dust*.7);
      vec3 under=mix(vec3(.28,.14,.18),milk,.31+.17*blade+.10*patina.g);
      skin=mix(skin,under,gill);
      skin=mix(skin,milk,seam*.81);
      float sheen=pow(max(0.,dot(n,normalize(view+vec3(-.53,.79,.3)))),24.);
      skin*=sqrt(lambert(n,sun))+.17;
      skin+=milk*(.14*sheen+.17*seam+.14*gill*radius);
    }else{
      vec4 fibrils=texture(fibres,vec2(dot(vWorld.xz,vec2(.73,.39)),vWorld.y*.057));
      float veil=1.-smoothstep(.014,.061,abs(vUv.y-.69));
      float grooves=sin(37.*vUv.x+.31*sin(vShade*4.)+patina.g);
      skin=mix(vec3(.27,.14,.14),vec3(.91,.71,.52),.29+.32*fibrils.b+.18*fibrils.g+.079*grooves);
      skin*=.48+.53*smoothstep(.0,.25,vUv.y)-.26*smoothstep(.81,1.,vUv.y);
      skin=mix(skin,milk,veil*.58);
      skin*=sqrt(lambert(n,sun))+.13;
    }
    vec3 glowSun=normalize(vec3(-.68,1.,.38));
    skin+=canopyGloss(n,view,glowSun,${finishes.fungi.roughness})*sun;
    skin+=milk*max(0.,dot(-n,glowSun))*sun*${finishes.fungi.transmission}*.37;
    skin+=indirect(view,n,${finishes.fungi.roughness},vec3(.038))*mix(.52,1.1,wet);
    outColor=vec4(mix(skin,vec3(.31,.46,.51),fogAmount(vWorld)),1.);
    return;
  }
  if(id==12.){
    // Local tangent axes in metres and cap radius. All ridges have the same
    // spatial frequency from a bracket fungus to a full winch landing.
    vec2 p=vNormal.xz;
    float r=max(.01,length(p)), d=r/max(.01,vNormal.y);
    vec2 radial=p/r;
    float wet=1.-smoothstep(-82.,45.,vWorld.y);
    vec2 uv=vWorld.xz;
    vec3 grain=texture(barkMap,uv*.113).rgb;
    vec2 veins=texture(barkNormal,uv*.055+grain.r*.018).rg-.5;
    vec4 bloom=texture(fibres,uv*.126);
    float age=r+.14*bloom.b+.067*sin(p.x*2.+p.y)+.18*sin(p.y+.55*p.x)+veins.r*.35;
    float ring=.5+.5*sin(age*12.+sin(age*4.));
    float stria=smoothstep(.78,.95,ring)*(1.-smoothstep(15.,49.,length(vWorld-eye)));
    float rim=smoothstep(.66,1.,d);
    vec3 albedo=vec3(vUv,vShade);
    float deep=1.-smoothstep(-126.,15.,vWorld.y);
    vec3 margin=mix(vec3(.99,.78,.43),vec3(.39,.92,.82),wet);
    vec3 skin=mix(albedo*.74,albedo*1.05,ring*.58+grain.r*.6);
    skin=mix(skin,margin,(.25*stria+.54*rim)*(.58+.42*rim));
    vec3 normal=normalize(vec3(veins.r*1.15+radial.x*(stria*.19+rim*.55),1.,veins.y*1.15+radial.y*(stria*.19+rim*.55)));
    float lit=max(0.,dot(normal,normalize(vec3(-.65,1.,.32))));
    float gloss=pow(max(0.,dot(normal,normalize(normalize(eye-vWorld)+normalize(vec3(-.65,1.,.32))))),36.);
    float shade=length((vWorld.xz-rider.xz-vec2(.034,-.027))*vec2(1.,1.65))+abs(vWorld.y-rider.y)*.22;
    float glints=smoothstep(.73,.86,texture(leafMap,uv*.17).g+.4*veins.y);
    float markings=1.-smoothstep(.02,.065,abs(r-2.7));
    float landing=step(7.,vNormal.y)*step(54.,vWorld.z-p.y);
    float compass=max(1.-smoothstep(.03,.07,abs(p.x)),1.-smoothstep(.03,.07,abs(p.y)));
    markings=max(markings,compass*smoothstep(2.15,2.42,r)*(1.-smoothstep(3.,3.25,r)));
    float lines=pow(max(0.,cos(age*36.+veins.x*3.)),8.);
    skin*=.69+.32*bloom.r+.28*bloom.b+.09*lines;
    skin=skin*(.60+.55*lit*sun)+.27*gloss*sun+margin*(glints*.66+rim*rim*.18);
    skin+=margin*smoothstep(.78,.87,bloom.g)*(.1+.25*wet);
    skin=mix(skin,margin,landing*markings*.8);
    skin*=.42+.58*smoothstep(.06,.92,shade);
    skin*=mix(vec3(1.),vec3(.66,.88,1.),deep);
    outColor=vec4(mix(skin,vec3(.32,.5,.54),fogAmount(vWorld)),1.);
    return;
  }
  if(id==11.){
    vec3 lightColor=vec3(vUv,vShade);
    vec2 window=vec2(vWorld.x+vWorld.z,vWorld.y);
    vec4 pane=texture(fibres,window*vec2(.17,.055));
    float pulse=.016*sin(time*2.4+pane.a*5.);
    lightColor*=vec3(.82,.68,.54)+vec3(.18,.29,.39)*pane.g+pulse;
    outColor=vec4(mix(lightColor,vec3(.2,.41,.46),fogAmount(vWorld)),1.);
    return;
  }
  if(id==5.){
    vec4 a=texture(spray,vUv);
    if(a.a<.41)discard;
    vec3 lit=a.rgb*(.56+.38*vTint+.18*smoothstep(20.,105.,vWorld.y));
    outColor=vec4(mix(lit,vec3(.61,.74,.73),fogAmount(vWorld)*.85),1.);return;
  }
  if(id==10.){
    vec2 centre=64.*round((vWorld.xz+vec2(0.,8.))/64.)-vec2(0.,8.);
    vec2 p=vWorld.xz-centre;
    float r=length(p);
    float t=clamp((vWorld.y-38.)/88.,0.,1.);
    vec2 uv=p;
    vec2 board=uv*vec2(.235,2.35);
    board.x+=floor(board.y)*.43;
    vec2 edge=abs(fract(board)-.5);
    float joint=smoothstep(.465,.493,edge.y)+smoothstep(.491,.5,edge.x);
    vec4 weather=texture(fibres,uv*vec2(.046,.48));
    float knot=length((fract(board+vec2(.22,.04))-.5)*vec2(5.,1.));
    float bend=exp(-knot*8.);
    vec4 chips=texture(fibres,uv*vec2(.047,.77)+vec2(.0,bend*.15));
    float fibresV=cos(uv.y*85.+chips.b*8.+weather.b*2.+bend*6.);
    float grain=.16*chips.g+.12*weather.r+.075*fibresV+.17*weather.a;
    grain*=1.-.62*bend;
    float variety=fract(sin(dot(floor(board),vec2(11.1,83.)))*581.2);
    vec3 wood=mix(vec3(.29,.132,.064),vec3(.45,.295,.144),t);
    wood*=.46+.26*variety+grain*1.29;
    wood=mix(wood,vec3(.43,.34,.25),smoothstep(.57,.93,weather.b)*.28);
    wood+=vec3(.12,.084,.041)*smoothstep(.43,.46,edge.y);
    wood*=1.-.55*clamp(joint,0.,1.);
    float ring=min(abs(r-5.),min(abs(r-5.30),abs(r-10.9)));
    float stripe=abs(min(abs(p.x),abs(p.y))-1.79);
    float line=1.-smoothstep(.026,.068,min(ring,stripe));
    wood=mix(wood,vec3(.81,.55,.19),line*.8);
    vec3 boardNormal=normalize(vec3(.06*(chips.g-.5),1.,.22*fibresV));
    vec3 toCamera=normalize(eye-vWorld);
    float finish=mix(${finishes.timber.roughness},.34,clamp(climate.y*chips.g,0.,1.));
    wood*=lambert(boardNormal,sun);
    wood+=canopyGloss(boardNormal,toCamera,normalize(vec3(-.68,1.,.38)),finish)*sun;
    wood+=indirect(toCamera,boardNormal,finish,vec3(.04))*.68;
    float dapple=.91;
    float shade=length((vWorld.xz-rider.xz-vec2(.034,-.027))*vec2(1.,1.45))+abs(vWorld.y-rider.y)*.18;
    shade=min(shade,min(length(p-vec2(-3.,-3.)),length(p-vec2(3.,-3.))));
    shade=min(shade,min(length(p-vec2(-7.,2.)),length(p-vec2(7.,4.))));
    shade=min(shade,length(p-vec2(-2.65,-8.)));
    shade=min(shade,min(length(p-vec2(-10.1,4.15)),length(p-vec2(10.5,3.75))));
    shade=min(shade,max(0.,length(p-vec2(-7.98,-7.63))-.22));
    shade=min(shade,max(0.,length(p-vec2(-9.4,-9.))-1.35));
    shade=min(shade,max(0.,length(p-vec2(7.65,-9.45))-.8));
    shade=min(shade,length(p-vec2(10.3,-8.25)));
    vec2 nail=vec2((edge.x-.476)*3.5,edge.y-.30);
    wood=mix(wood,vec3(.094,.053,.023),1.-smoothstep(.018,.046,length(nail)));
    wood*=dapple*(.095+.905*smoothstep(.09,.60,shade));
    outColor=vec4(linearToSrgb(mix(wood,vec3(.34,.51,.49),fogAmount(vWorld))),1.);
    return;
  }
  if(id>6.5){
    vec3 displayColor=srgbToLinear(vec3(vUv,clamp(vShade,0.0,1.0)));
    vec3 n=normalize(vNormal),l=normalize(vec3(-.68,1.,.38)),view=normalize(eye-vWorld);
    if(dot(n,view)<0.)n=-n;
    vec2 coord=abs(n.y)>.72?vWorld.xz:vec2(abs(n.x)>abs(n.z)?vWorld.z:vWorld.x,vWorld.y);
    vec3 tangent=abs(n.y)>.72||abs(n.z)>abs(n.x)?vec3(1,0,0):vec3(0,0,1);
    vec3 bitangent=abs(n.y)>.72?vec3(0,0,1):vec3(0,1,0);
    if(id<7.5&&abs(n.y)<.72){
      coord=coord.yx;
      tangent=vec3(0,1,0);
      bitangent=abs(n.x)>abs(n.z)?vec3(0,0,1):vec3(1,0,0);
    }
    // The four mipmapped channels span pores to broad oxidation. Filter
    // subpixel fibres before computing the material's microfacet response.
    vec4 tooth=texture(fibres,coord*vec2(.29,.72));
    vec4 age=texture(fibres,coord*.055);
    float nearby=1.-smoothstep(9.,48.,distance(vWorld,eye));
    float relief=.055, metallic=0., rough=.77, fuzz=0.;
    float cavity=.86+.14*tooth.b;
    vec2 slopes=tooth.rg-.5;
    if(id==16.){
      // Helical hemp strands, fading continuously into the distant rope.
      float twist=sin((coord.x+coord.y)*139.+tooth.g*2.)*nearby;
      slopes+=vec2(.68,-.41)*twist;
      displayColor*=.71+.32*age.g+.15*twist;
      rough=${finishes.hemp.roughness}; fuzz=.17; relief=.21;
    }else if(id==17.){
      float chip=smoothstep(.58,.83,tooth.r)*nearby;
      displayColor*=.69+.37*age.a+.26*tooth.b;
      cavity*=1.-.23*chip; rough=${finishes.stone.roughness}; relief=.18;
      slopes+=.25*chip;
    }else if(id<7.5){
      float warp=tooth.b*2.+age.b*6.;
      float latewood=sin(coord.y*49.+warp)*nearby;
      float pores=smoothstep(.64,.92,tooth.g)*nearby;
      displayColor*=.70+.29*tooth.r+.32*tooth.b+.092*latewood;
      displayColor=mix(displayColor,vec3(.28,.219,.149),.24*smoothstep(.42,.85,age.g));
      slopes.y+=latewood*.55;
      cavity*=1.-pores*.29;
      relief=.14;
      rough=${finishes.timber.roughness}+.2*(age.a-.5)+.1*pores;
    }else if(id<8.5){
      vec2 weave=sin(coord*127.+1.8*age.r)*nearby;
      slopes+=weave*.54;
      fuzz=.084+.15*tooth.a;
      displayColor*=.84+.24*tooth.r+.084*weave.x*weave.y;
      rough=${finishes.fabric.roughness}+.18*(age.b-.5);
    }else{
      float oxide=smoothstep(.52,.81,age.b*.65+tooth.b*.35);
      float wear=smoothstep(.63,.92,tooth.r)*nearby;
      displayColor=mix(displayColor,vec3(.025,.13,.102),oxide*.77);
      displayColor*=.86+.28*tooth.g+.11*wear;
      metallic=mix(${finishes.bronze.metallic},${finishes.verdigris.metallic},oxide);
      rough=mix(${finishes.bronze.roughness},${finishes.verdigris.roughness},oxide)+.16*tooth.a-.08*wear;
      relief=.09+.13*oxide;
    }
    float wet=climate.y*smoothstep(.46,.88,n.y)*smoothstep(.27,.71,age.a);
    rough=clamp(rough-.21*wet,.19,.97);
    displayColor*=1.-wet*.21;
    n=normalize(n+relief*(slopes.x*tangent+slopes.y*bitangent)*nearby);
    vec3 halfDir=normalize(l+view);
    float ndv=max(.001,dot(n,view)),ndl=max(0.,dot(n,l));
    float ndh=max(0.,dot(n,halfDir)),vdh=max(0.,dot(view,halfDir));
    float a2=rough*rough*rough*rough;
    float den=ndh*ndh*(a2-1.)+1.;
    float D=a2/max(.0001,3.14159*den*den);
    float k=(rough+1.)*(rough+1.)*.125;
    float G=.25/(mix(ndv,1.,k)*mix(ndl,1.,k));
    vec3 f0=mix(vec3(.04),displayColor,metallic);
    vec3 F=f0+(1.-f0)*pow(max(0.,1.-vdh),5.);
    vec3 bounce=mix(vec3(.31,.18,.10),vec3(.31,.46,.58),n.y*.5+.5);
    vec3 reflection=indirect(view,n,rough,f0);
    vec3 diffuse=displayColor*(1.-metallic)*(1.-F);
    vec3 radiance=(diffuse*(bounce+.11)+reflection)*cavity;
    radiance+=(diffuse+min(vec3(2.),D*G*F*3.14159))*vec3(1.25,1.02,.72)*ndl*sun;
    radiance+=pow(max(0.,1.-ndv),3.)*(displayColor+.19)*fuzz;
    vec3 foot=vWorld-rider;
    radiance*=1.-.54*smoothstep(.64,.91,n.y)*exp(-3.*dot(foot.xz,foot.xz)-6.*abs(foot.y));
    outColor=vec4(linearToSrgb(mix(radiance,vec3(.34,.51,.49),fogAmount(vWorld))),1.);
    return;
  }
  bool leafy=(id>0.5&&id<1.5)||(id>3.5&&id<5.5);
  vec2 texUv=vUv;
  if(id>1.5&&id<3.5) texUv*=vec2(1.4,2.2);
  vec4 texel=leafy?texture(leafMap,texUv):texture(barkMap,texUv);
  vec3 geometric=normalize(vNormal);
  if(id>4.5){
    vec3 coarse=texel.rgb*(.30+.46*max(dot(geometric,normalize(vec3(-.68,1.,.38))),0.0));
    float fog=fogAmount(vWorld);
    outColor=vec4(linearToSrgb(mix(coarse,vec3(.34,.51,.49),fog)),1.0);return;
  }
  if(leafy&&!gl_FrontFacing)geometric=-geometric;
  // A subtle tangent-space normal approximation keeps grooves readable without
  // requiring tangent attributes in the compact tree vertex format.
  vec3 detailN=geometric;
  float textureAO=1.0;
  float closeWeight=1.-smoothstep(16.,105.,distance(eye,vWorld));
  if(id<5.5&&closeWeight>0.){
    vec4 normalTex=leafy?texture(leafNormal,texUv):texture(barkNormal,texUv);
    vec3 mapN=normalTex.xyz*2.-1.;
    if(!leafy&&closeWeight>.3){
      vec4 micro=texture(barkNormal,texUv*3.7+vec2(.18,.41));
      mapN.xy+=.26*(micro.xy*2.-1.)*smoothstep(.3,.88,closeWeight);
      normalTex.a*=.69+.31*micro.a;
    }
    // Derivative cotangent frame supports mirrored UVs and origin rebasing.
    vec3 dx=dFdx(vWorld),dy=dFdy(vWorld);
    vec2 du=dFdx(texUv),dv=dFdy(texUv);
    vec3 px=cross(dy,geometric),py=cross(geometric,dx);
    vec3 T=px*du.x+py*dv.x,B=px*du.y+py*dv.y;
    float scale=inversesqrt(max(1e-16,max(dot(T,T),dot(B,B))));
    detailN=normalize(geometric+scale*closeWeight*(leafy?.36:.54)*(T*mapN.x+B*mapN.y));
    textureAO=mix(1.,normalTex.a,closeWeight);
  }
  float moss=step(1.5,id)*step(id,2.5);
  float vine=step(2.5,id)*step(id,3.5);
  // SRGB8_ALPHA8 sampling already decodes albedo to linear space.
  vec3 base=texel.rgb;
  if(!leafy){
    vec3 rooted=vWorld+forestOrigin;
    vec4 scales=texture(fibres,rooted.xz*.09+rooted.y*vec2(.016,-.03));
    vec3 strata=texture(fibres,(rooted.xz+rooted.y*vec2(.07,.31))*.55).rgb;
    if(id==0.&&closeWeight>0.){
      // Break up longitudinal repetition at a branch junction without
      // stretching the bark UVs across the opening or changing its normal.
      vec2 phloem=rooted.xz*vec2(.21,.19)+rooted.y*vec2(.016,.056);
      vec3 knots=texture(barkMap,phloem+.035*strata.rg).rgb;
      base=mix(base,knots,closeWeight*smoothstep(.25,.78,scales.g)*.54);
      base*=1.+closeWeight*(strata.b-.5)*.53;
    }
    base*=.68+.60*strata.r+.16*strata.g;
    base*=.42+.75*scales.b+.29*scales.r;
    base=mix(base,vec3(.082,.145,.045),smoothstep(.52,.77,scales.a+.24*strata.b-.12)*.80);
  }
  base=mix(base,base*vec3(.38,1.16,.64),moss*.72);
  base=mix(base,base*vec3(.55,1.02,.50),vine*.76);
  // Cool waxy lower leaves give way to ochre, drier shoots at the crown.
  float exposure=smoothstep(35.,143.,vWorld.y+.8*sin(vWorld.z));
  if(climate.w>0.){
    exposure=clamp(climate.x+(vWorld.y-eye.y)*.007,0.,1.);
    if(id==1.){
      float ridge=1.-smoothstep(.006,.023,abs(vUv.x-.5));
      float veins=pow(abs(cos(27.*vUv.y-9.*abs(vUv.x-.5))),22.);
      base*=1.+.32*ridge+.18*veins;
      base+=vec3(.06,.094,.011)*exposure;
    }
    if(id==4. && vShade<.69 && texel.g<.11)discard;
    if(id==0.)base*=mix(vec3(1.12,.94,.80),vec3(.67,.90,.82),climate.y);
  }
  float damp=clamp((1.-exposure)*(.55+.45*textureAO)+.21*(1.-textureAO)+.14*climate.y,0.,1.);
  if(leafy) base*=mix(vec3(.57,1.1,.88),vec3(1.65,1.06,.53), exposure);
  else if(id<.5) base=mix(base,base*vec3(.56,1.29,.61),
    damp*smoothstep(.16,.92,geometric.y)*(.5+.5*sin(vWorld.x*2.+vWorld.z)));
  float tint=1.0+(vTint-.5)*.22;
  base*=tint*(.70+.30*clamp(vShade,0.0,1.0));
  vec3 L=normalize(vec3(-.68,1.,.38));
  float ndl=max(dot(detailN,L),0.0);
  float backlight=leafy?pow(max(dot(-geometric,L),0.0),2.0)*.25:0.0;
  vec3 V=normalize(eye-vWorld),H=normalize(L+V);
  float roughness=leafy?mix(${finishes.leaf.roughness},.36,damp):mix(${finishes.bark.roughness},.64,damp);
  roughness=mix(roughness,${finishes.moss.roughness},moss);
  roughness=mix(roughness,${finishes.moss.roughness},moss);
  float alpha=roughness*roughness,alpha2=alpha*alpha;
  float nh=max(dot(detailN,H),0.0),nv=max(dot(detailN,V),.001);
  float denom=nh*nh*(alpha2-1.0)+1.0;
  float D=alpha2/(3.14159265*denom*denom+.0001);
  float k=(roughness+1.0)*(roughness+1.0)/8.0;
  float G=(ndl/(ndl*(1.0-k)+k))*(nv/(nv*(1.0-k)+k));
  vec3 F0=leafy?vec3(.045,.055,.035):vec3(.035);
  vec3 F=F0+(1.0-F0)*pow(1.0-max(dot(H,V),0.0),5.0);
  vec3 spec=D*G*F/max(4.0*ndl*nv,.001);
  vec3 ambient=vec3(.12,.25,.21)*textureAO*clamp(vShade,.25,1.0);
  vec3 direct=vec3(1.0,.68,.35)*(.30+sun*(.22+1.08*ndl));
  vec3 color=base*(ambient+direct+vec3(.13,.22,.20)*backlight)+spec*vec3(1.0,.72,.48)*ndl*.35;
  color+=indirect(V,detailN,roughness,F0)*textureAO;
  if(leafy){
    float transmission=pow(max(0.,dot(-V,L)),4.)*max(0.,dot(-geometric,L));
    color+=base*vec3(1.13,1.,.44)*${finishes.leaf.transmission}*transmission*sun;
  }
  // Painterly edge glints retain a luminous canopy without metallic sheen.
  float rim=pow(1.0-max(dot(normalize(eye-vWorld),geometric),0.0),3.0);
  color+=vec3(1.0,.57,.24)*rim*(leafy?.16:.055);
  float fog=fogAmount(vWorld);
  vec3 fogColor=vec3(.34,.51,.49);
  color=mix(color,fogColor,clamp(fog,0.0,.88));
  outColor=vec4(linearToSrgb(color),1.0);
}
${deepSurface}
uniform bool chaseCutaway;
void main(){
 if(vMaterial==1. && vShade>=1.5){
   float t=clamp(vUv.y,0.,1.);
   float side=abs(vUv.x*2.-1.);
   float width=pow(max(0.,4.*t*(1.-t)),.72)*(.91+.065*sin(t*56.));
   if(side>width || distance(eye,vWorld)>mix(85.,42.,clamp((vShade-1.5)*5.,0.,1.)))discard;
 }
 // Only foreground bark and leaves can obscure the pilot. Keep the
 // footing, mushroom caps, decks, houses and everything behind them intact.
 bool vegetation=vMaterial==0. || vMaterial==1. || vMaterial==4. || (vMaterial>=31. && vMaterial<=35.);
 if(chaseCutaway && vegetation && vWorld.y>rider.y+.16){
   vec3 boom=rider+vec3(0.,1.29,0.)-eye;
   vec3 offset=vWorld-eye;
   float t=dot(offset,boom)/max(.001,dot(boom,boom));
   if(t>=0. && t<.96){
     float radial=length(offset-t*boom);
     float edge=smoothstep(.20+.55*t,.34+.76*t,radial);
     if(edge<1. && edge<=fract(dot(floor(gl_FragCoord.xy),vec2(.7548777,.5698403))))discard;
   }
 }
 if(solarCenter.z>0.){livingLight();return;}
 illuminate();
 float depth=1.-smoothstep(-125.,42.,eye.y);
 if(climate.w>0.)depth=1.-climate.x;
 float dusk=.5+.5*sin(time*.075);
 float rain=dusk*smoothstep(-5.,35.,eye.y)*(1.-smoothstep(50.,99.,eye.y));
 if(climate.w>0.)rain=climate.y*dusk*.55;
 float haze=smoothstep(6.,78.,distance(vWorld,eye));
 vec3 cold=vec3(.058,.16,.23)+vec3(.029,.061,.062)*sin(vWorld.y*.18+time*.14);
 if(vMaterial<10.5){
   float shafts=.5+.5*sin(vWorld.x*.5+vWorld.y*.29+sin(vWorld.z*.66)+time*.19);
   outColor.rgb*=mix(vec3(1.04,1.,.95),vec3(.54,.76,.94),depth);
   outColor.rgb*=1.-.14*rain;
   outColor.rgb+=vec3(.067,.052,.028)*shafts*shafts*(1.-depth);
 }
 float mist=1.-exp(-.013*max(0.,distance(eye,vWorld)-5.));
 vec3 pearl=mix(vec3(.60,.73,.72),vec3(1.,.87,.56),smoothstep(70.,180.,eye.y));
 outColor.rgb=mix(outColor.rgb,pearl,mist*.59*(1.-depth));
 outColor.rgb=mix(outColor.rgb,cold,haze*depth*.88);
 outColor.rgb=mix(outColor.rgb,vec3(.45,.6,.64),rain*haze*.52);
 if(climate.w>0.){
   vec3 light=normalize(vec3(-.68,1.,.38));
   vec3 ray=normalize(vWorld-eye);
   float facing=max(0.,dot(ray,light));
   vec3 pivot=eye+ray*min(35.,length(vWorld-eye)*.66);
   vec2 field=pivot.xz+vec2(.68,-.38)*pivot.y;
   float veil=.5+.5*sin(dot(field,vec2(.19,.37))+sin(.2*field.y+time*.19)*1.85);
   float shafts=pow(veil,4.)*(.23+.77*facing)*climate.x*climate.z;
   outColor.rgb+=vec3(.24,.19,.088)*shafts*haze;
   outColor.rgb=mix(outColor.rgb,vec3(.39,.63,.62),.21*climate.y*haze);
 }
}`;

function hash(x, y, seed = 0) {
  let n = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(seed | 0, 1442695041);
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}
const clamp = (v, a = 0, b = 255) => Math.max(a, Math.min(b, v));
export function makeTextureData(kind, size = 1024) {
  if (!Number.isInteger(size) || size < 8 || size > 4096)
    throw new RangeError('texture size must be an integer from 8 to 4096');
  const data = new Uint8Array(size * size * 4);
  const period = size;
  // Periodic analytic fields have exact matching opposite edges, so mipmaps
  // never expose a seam. Multiscale fibres/clusters form colour and relief.
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const u = x / size,
        v = y / size,
        i = y * size + x;
      const n0 =
        (Math.sin(u * 6.2831853 * 73 + Math.sin(v * 6.2831853 * 17) * 1.7) +
          Math.sin(v * 6.2831853 * 101 + u * 6.2831853 * 9) * 0.35) *
        0.34;
      const n1 =
        (Math.sin(u * 6.2831853 * 13 + v * 6.2831853 * 29) +
          Math.cos(v * 6.2831853 * 7 - u * 6.2831853 * 19) * 0.5) *
        0.32;
      let h, r, g, b;
      if (!kind) {
        // Distort the periodic grain across a hierarchy of split scales.
        const tau=2*Math.PI;
        const warp=.018*Math.sin(tau*(3*v+u))+.003*Math.sin(tau*(11*v-5*u))+.001*n1;
        const groove = Math.sin((u+warp)*38*tau);
        const fine = Math.sin(((u+warp) * 149 + Math.sin(v * 10 * Math.PI) * 0.07) * Math.PI * 2);
        const fissure = Math.max(0,Math.sin(tau*(11*(u+warp)+v)))**14*(.7+.5*n0);
        const lamella=Math.max(0,Math.cos(tau*(43*(u+warp)-3*v)+n1*4))**4;
        h = 0.46 + .074*lamella + groove * 0.075 + fine * 0.029 - fissure * 0.23 + n0 * 0.12 + n1 * 0.08;
        const warm = 0.5 + 0.5 * Math.sin(u * 6.2831853 * 5 + Math.sin(v * 6.2831853 * 3));
        r = 88 + groove * 18 + fine * 9 - fissure * 56 + 22*lamella + n0 * 35 + n1 * 20 + warm * 14;
        g = 55 + groove * 12 + fine * 7 - fissure * 39 + 16*lamella + n0 * 27 + n1 * 18 + warm * 10;
        b = 36 + groove * 10 + fine * 5 - fissure * 24 + 10*lamella + n0 * 20 + n1 * 16 + warm * 8;
        // Fine amber fibers, pale weathered ridges and dark bark fissures.
        const ridge = Math.pow(Math.max(0, groove), 12);
        r += ridge * 29;
        g += ridge * 20;
        b += ridge * 11;
      } else {
        const cell = 24,
          cx = Math.floor(u * cell),
          cy = Math.floor(v * cell);
        let nearest = 2,
          second = 2,
          nearestX = 0,
          nearestY = 0;
        for (let oy = -1; oy <= 1; oy++)
          for (let ox = -1; ox <= 1; ox++) {
            const gx = (cx + ox + cell) % cell,
              gy = (cy + oy + cell) % cell;
            const px = (gx + hash(gx, gy, 211)) % cell,
              py = (gy + hash(gx, gy, 331)) % cell;
            let dx = Math.abs(u * cell - px),
              dy = Math.abs(v * cell - py);
            dx = Math.min(dx, cell - dx);
            dy = Math.min(dy, cell - dy);
            const d = Math.hypot(dx, dy);
            if (d < nearest) {
              second = nearest;
              nearest = d;
              nearestX = gx;
              nearestY = gy;
            } else if (d < second) second = d;
          }
        const edge = clamp((second - nearest) * 95, 0, 1),
          vein = Math.max(0, 1 - nearest / (cell * 0.31));
        const cluster = hash(nearestX, nearestY, 991);
        h = 0.45 + edge * 0.15 + vein * 0.1 + n0 * 0.12 + n1 * 0.08;
        r = 32 + edge * 17 + vein * 10 + n0 * 20 + n1 * 15 + cluster * 15;
        g = 83 + edge * 30 + vein * 21 + n0 * 36 + n1 * 22 + cluster * 29;
        b = 43 + edge * 13 + vein * 9 + n0 * 20 + n1 * 18 + cluster * 22;
        // Small irregular gold-green leaf flecks mimic backlit waxy surfaces.
        const glint = Math.max(
          0,
          Math.sin(u * 6.2831853 * 71 + Math.sin(v * 6.2831853 * 19)) *
            Math.cos(v * 6.2831853 * 63 + Math.sin(u * 6.2831853 * 13)) -
            0.82,
        );
        r += glint * 95;
        g += glint * 107;
        b += glint * 38;
        h += glint * 0.22;
      }
      const p = i * 4;
      data[p] = clamp(r);
      data[p + 1] = clamp(g);
      data[p + 2] = clamp(b);
      data[p + 3] = clamp(h * 255);
    }
  const normal = new Uint8Array(data.length);
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const i = y * size + x,
        left = y * size + ((x + period - 1) % period),
        right = y * size + ((x + 1) % period);
      const up = ((y + period - 1) % period) * size + x,
        down = ((y + 1) % period) * size + x;
      const dx = ((data[right * 4 + 3] - data[left * 4 + 3]) / 255) * (2.8 * size / 1024),
        dy = ((data[down * 4 + 3] - data[up * 4 + 3]) / 255) * (2.8 * size / 1024);
      const inv = 1 / Math.hypot(dx, dy, 1),
        p = i * 4;
      normal[p] = clamp((-0.5 * dx * inv + 0.5) * 255);
      normal[p + 1] = clamp((-0.5 * dy * inv + 0.5) * 255);
      normal[p + 2] = clamp((.5 * inv + 0.5) * 255);
      // Height valleys become subtle material-space occlusion; alpha in the
      // normal map carries AO while RGB carries the tangent detail normal.
      normal[p + 3] = clamp((0.55 + (data[i * 4 + 3] / 255) * 0.45) * 255);
    }
  for (let i = 0; i < data.length; i += 4) data[i + 3] = 255;
  return { data, normal };
}

// Four independent periodic noise scales for weathering, cloth and projected foliage.
function fibreData(size){
  const data=new Uint8Array(size*size*4);
  for(const [channel,n] of [211,92,29,7].entries()){
    const mix=(a,b,t)=>a+(b-a)*t*t*(3-2*t);
    for(let y=0;y<size;y++)for(let x=0;x<size;x++){
      const u=x*n/size,v=y*n/size,i=Math.floor(u),j=Math.floor(v);
      const a=hash(i,j,n),b=hash((i+1)%n,j,n),c=hash(i,(j+1)%n,n),d=hash((i+1)%n,(j+1)%n,n);
      data[(x+y*size)*4+channel]=255*mix(mix(a,b,u-i),mix(c,d,u-i),v-j);
    }
  }
  return data;
}
function upload(gl, bytes, size, srgb = false) {
  const texture = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texImage2D(
    gl.TEXTURE_2D,
    0,
    srgb ? gl.SRGB8_ALPHA8 : gl.RGBA8,
    size,
    size,
    0,
    gl.RGBA,
    gl.UNSIGNED_BYTE,
    bytes,
  );
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  const ext=gl.getExtension('EXT_texture_filter_anisotropic');
  if(ext)gl.texParameterf(gl.TEXTURE_2D,ext.TEXTURE_MAX_ANISOTROPY_EXT,Math.min(4,gl.getParameter(ext.MAX_TEXTURE_MAX_ANISOTROPY_EXT)));
  gl.generateMipmap(gl.TEXTURE_2D);
  return texture;
}
function uniform(gl, program, name) {
  return gl.getUniformLocation(program, name);
}

export function setupSurface(gl, program, { textureSize = 1024 } = {}) {
  if (textureSize > 2048)
    throw new RangeError('Synchronous startup is limited to 2048. Use the worker for 4K maps.');
  const size = textureSize,
    bark = makeTextureData(0, size),
    leaf = makeTextureData(1, size);
  const textures = [
    upload(gl, bark.data, size, true),
    upload(gl, bark.normal, size),
    upload(gl, leaf.data, size, true),
    upload(gl, leaf.normal, size),
    upload(gl, fibreData(size),size),
  ];
  const coarse=textures.slice();
  const samplers = ['barkMap', 'barkNormal', 'leafMap', 'leafNormal','fibres'].map((n) => uniform(gl, program, n));
  const locations = {
    vp: uniform(gl, program, 'vp'),
    eye: uniform(gl, program, 'eye'),
    time: uniform(gl, program, 'time'),
  };
  samplers.forEach((location, index) => {
    if (location !== null) gl.uniform1i(location, index===4?8:index);
  });
  const bind = () => {
    for (let i = 0; i < textures.length; i++) {
      gl.activeTexture(gl.TEXTURE0 + (i===4?8:i));
      gl.bindTexture(gl.TEXTURE_2D, textures[i]);
    }
  };
  bind();
  let disposed = false;
  const cleanup = () => {
    if (disposed) return;
    disposed = true;
    coarse.forEach((texture) => gl.deleteTexture(texture));
  };
  // The streaming provider owns the optional pairs. The original atlas
  // survives until disposal and is always complete, including after eviction.
  cleanup.selectPair=(kind,pair)=>{
    const start=2*kind;
    textures.splice(start,2,...(pair??coarse.slice(start,start+2)));
    bind();
  };
  cleanup.uniforms = locations;
  cleanup.bind = () => {
    if (!disposed) bind();
  };
  return cleanup;
}
