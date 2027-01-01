import {dielectric} from './highlights.js';
import {finishes} from './finishes.js';
// Shared camera-relative light space, matching the regional CPU tile and
// the local orthographic caster pass. Never use a rebased Y for sky depth.
export const sunlightGLSL = `
uniform vec3 skyEye;
uniform vec4 pit;
float abyssWeight(vec3 ray,float distanceM){
 if(pit.z<=0. || ray.y>=-.015 || skyEye.y<pit.w)return 0.;
 vec2 start=skyEye.xz-pit.xy;
 float reach=min(distanceM,min(1600.,(skyEye.y-pit.w)/(-ray.y)));
 vec2 at=start+ray.xz*reach;
 float clear=1.-smoothstep(.76,1.13,length(at)/pit.z);
 // Weight the path through open air as well as its far endpoint.
 vec2 mid=start+ray.xz*reach*.52;
 float interior=1.-smoothstep(.58,1.,length(mid)/pit.z);
 return max(clear,.84*interior)*smoothstep(56.,min(580.,pit.z*.71+190.),-ray.y*reach);
}
uniform float chamber;
uniform vec3 forestOrigin;
// Wisps occupy fixed points below the crown. Parallax changes through
// descent, including across a render origin shift. There is no ground plane.
vec3 shaftHaze(vec3 ray,float distanceM){
  vec3 q=skyEye+forestOrigin+ray*min(distanceM,800.);
  float depth=smoothstep(50.,1550.,96.-q.y);
  float curl=.5+.5*sin(q.x*.008+q.z*.013+.62*sin(q.y*.039)+.32*cos(q.z*.06));
  vec3 hue=mix(vec3(.106,.281,.292),vec3(.023,.08,.124),depth);
  float shade=smoothstep(280.,820.,skyEye.y+forestOrigin.y)*smoothstep(.55,.93,-ray.y);
  return mix(hue*(.75+.36*curl)+vec3(.074,.082,.053)*curl*curl*(1.-depth),vec3(.006,.011,.024),shade);
}
vec3 vaultMist(vec3 ray,float dist){
  vec3 a=mix(vec3(.032,.115,.155),vec3(.31,.64,.68),smoothstep(-.85,.12,ray.y));
  a=mix(a,vec3(.098,.28,.29),smoothstep(.12,.94,ray.y));
  vec3 eyePos=skyEye+forestOrigin;
  // Approximate in-scattering through tilted columns between the crowns.
  vec2 slope=vec2(.26,-.14);
  vec2 d=ray.xz+slope*ray.y;
  vec2 start=eyePos.xz+slope*(eyePos.y+2660.);
  for(int i=0;i<5;i++){
    float n=float(i);
    vec2 q=start-vec2(340.*sin(n*8.+.53),1740.-900.*n);
    float t=clamp(-dot(q,d)/max(.0001,dot(d,d)),0.,dist);
    float b=length(q+t*d);
    float beam=.27*exp(-b*b/29000.)+.12*exp(-b*b/4200.);
    beam*=.83+.12*sin(b*.068)+.05*cos(b*.147);
    a+=vec3(1.,.85,.48)*beam*smoothstep(0.,280.,t)*(1.-smoothstep(2000.,3500.,t));
  }
  return a;
}
uniform vec4 atmosphere; // depth in m, mist, warmth, shaft density
uniform vec4 weather; // clouds, nocturnal hue, air glow, elapsed
uniform vec3 solarCenter;
uniform highp sampler2D transmission;

uniform float cardFade;
uniform vec4 deckLight;
uniform vec4 leafPalette;
uniform vec4 capLight[4];
const vec3 star=vec3(-.68,1.,.38);
float exposed(vec3 pos){
 vec2 uv=(pos.xz+vec2(.68,-.38)*pos.y-solarCenter.xy)/144.+.5;
 return texture(transmission,clamp(uv,.004,.996)).r;
}
vec3 depthColor(float d){
 return mix(vec3(.009,.04,.088),vec3(.064,.045,.135),weather.y)+vec3(.008,.070,.096)*weather.z*(1.-smoothstep(1100.,3400.,d));
}
vec3 mistColor(float d){
 return mix(mix(vec3(.47,.654,.675),vec3(.735,.695,.496),.55*atmosphere.z),
   mix(vec3(.126,.313,.36),depthColor(d),smoothstep(230.,670.,d)),smoothstep(0.,370.,d));
}
float shafts(vec3 ray,float distanceM){
 float farT=min(86.,distanceM);
 float total=0.;
 for(int i=0;i<9;i++){
   vec3 v=skyEye+ray*(float(i)+.5)*farT/9.;
   float sway=sin(weather.w*.54+v.x*.16+v.z*.13);
   float vis=exposed(v+vec3(sway,0.,.53*sway));
   // Integrate extinction through humid air along each lit segment.
   float sigma=.0018+.0055*atmosphere.y;
   vis*=exp(-.5*sigma*farT*(float(i)+.5)/9.);
   total+=vis*vis*(.86+.14*sway);
 }
 return total*.11111*(1.-abyssWeight(ray,distanceM))*(1.-exp(-farT*.05))*atmosphere.w*(.18+.82*pow(max(0.,dot(normalize(star),ray)),4.));
}
`;

export const upperSky = `
float hashSky(vec2 p){
 vec3 p3=fract(vec3(p.xyx)*vec3(.1031,.103,.0973));
 p3+=dot(p3,p3.yzx+33.33);
 return fract((p3.x+p3.y)*p3.z);
}
float noiseSky(vec2 p){
 vec2 a=floor(p),b=fract(p);b=b*b*(3.-2.*b);
 return mix(mix(hashSky(a),hashSky(a+vec2(1,0)),b.x),mix(hashSky(a+vec2(0,1)),hashSky(a+1.),b.x),b.y);
}
vec3 heavens(vec3 ray){
 float depth=atmosphere.x;
 float darkness=smoothstep(40.,500.,depth);
 float angle=max(dot(ray,normalize(star)),0.);
 float beam=exposed(skyEye);
 float upward=smoothstep(-.16,.44,ray.y);
 float daylight=(1.-darkness)*upward;
 vec3 haze=mistColor(depth);
 vec3 air=mix(haze,vec3(.176,.415,.579),smoothstep(.02,1.,ray.y));
 vec2 cell=ray.xz/max(.095,ray.y+.09)*3.5+vec2(.005*weather.w,solarCenter.z);
 float clouds=noiseSky(cell)*.56+noiseSky(cell*2.1)*.27+noiseSky(cell*5.3)*.12+noiseSky(cell*10.7)*.05;
 float vapor=smoothstep(.48,.73,clouds+(weather.x-.5)*.55)*smoothstep(.01,.2,ray.y);
 air=mix(air,mix(vec3(.67,.78,.82),vec3(1.,.983,.87),clouds*clouds+angle*.45),vapor);
 vec3 abyss=depthColor(depth+max(0.,-ray.y)*660.);
 vec3 result=mix(mix(haze,abyss,smoothstep(.0,.84,-ray.y)),air,daylight);
 // Distant spore banks wrap around the viewing direction without a floor.
 float bank=noiseSky(7.*ray.xz+ray.y*vec2(3.,6.)+solarCenter.z);
 result+=vec3(.023,.103,.112)*smoothstep(.16,.93,bank)*max(darkness,smoothstep(.0,.56,-ray.y));
 result+=vec3(.04,.07,.14)*darkness*smoothstep(.32,.92,clouds)*upward;
   result+=vec3(.29,.116,.032)*exp(-abs(ray.y-.045)*4.7)*upward*(1.-darkness);
 float disc=smoothstep(.99972,.99979,angle);
 result+=vec3(1.,.80,.44)*(1.-vapor*.79)*beam*(disc*2.+.57*pow(angle,270.)+.24*pow(angle,18.));
 result+=vec3(.38,.28,.148)*shafts(ray,70.);
 vec3 sky=chamber>0.?mix(result,vaultMist(ray,4700.),chamber):result;
 float through=abyssWeight(ray,4700.);
 if(through>0.)sky=mix(sky,shaftHaze(ray,4700.)+vec3(.016,.043,.048)*bank,through);
 return sky;
}
`;
export const deepSurface = `
// Compact local light volumes. The offsets track workshop and market
// lamps and the nearest fruiting bodies in the active grove.
float radiant(vec3 q,float falloff){
 float k=max(0.,1.-dot(q,q)*falloff);
 return k*k/(1.+.12*dot(q,q));
}
void livingLight(){
 if(cardFade>0. && fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))))<cardFade)discard;
 vec3 delta=vWorld-eye;
 float dist=max(.01,length(delta));
 vec3 ray=delta/dist;
 float depth=max(0.,atmosphere.x-delta.y);
 float night=smoothstep(40.,500.,depth);
 float openRay=exposed(vWorld);
 float glow=1.-smoothstep(100.,355.,dist);
 vec3 mist=mistColor(atmosphere.x);
 if(chamber>0.)mist=mix(mist,vaultMist(ray,dist),chamber);
 if(pit.z>0.)mist=mix(mist,shaftHaze(ray,dist),abyssWeight(ray,dist));
 if(vMaterial==24.){
   outColor=vec4(mix(vec3(vUv,vShade)*mix(1.,.54,night),mist,1.-exp(-dist*.0023)),1.);
   return;
 }
 if(vMaterial==21. || vMaterial==22. || vMaterial==23.){
   if(dist<295.)discard;
   float fade=smoothstep(285.,450.,dist)*(1.-smoothstep(5600.,10000.,dist));
   vec3 city=vec3(vUv,vShade)*mix(1.,.45,night);
   if(vMaterial==22.){
     float panes=.72+.28*cos((vWorld.x+vWorld.z)*1.42+floor(vWorld.y));
     city=vec3(vUv,vShade)*panes*(.8+.35*night+.052*sin(time+vWorld.x));
   }
   outColor=vec4(mix(mist,city,fade*(vMaterial==22.?.86:.49)),1.);
   return;
 }
 if(vMaterial==20.){
   if(dist<294.)discard;
   float span=smoothstep(285.,484.,dist)*(1.-smoothstep(515.,1360.,dist));
   vec3 green=mix(vec3(.102,.235,.223),vec3(.31,.49,.296),vUv.x);
   vec3 blue=mix(vec3(.002,.012,.026),vec3(.05,.26,.30),vUv.y*vUv.x);
   vec3 body=mix(green,blue,max(night,vShade));
   outColor=vec4(mix(mix(mist,depthColor(depth),smoothstep(0.,.78,-ray.y)),body,span*.66),1.);
   return;
 }
 illuminate();
 vec3 color=outColor.rgb;
 if(leafPalette.a>0. && (vMaterial==1.||vMaterial==4.||(vMaterial>=31.&&vMaterial<=35.))){
   float lum=dot(color,vec3(.24,.65,.11));
   color=mix(color,leafPalette.rgb*lum*1.76,leafPalette.a);
 }
 vec3 warmth=vec3(1.04,.87,.57)+atmosphere.z*vec3(.21,.087,.04);
 vec3 nightFill=mix(vec3(.22,.34,.5),vec3(.055,.105,.21),smoothstep(500.,3000.,depth));
 float beam=openRay*lightField(vWorld);
 vec3 local=mix(vec3(.94,.98,1.),nightFill,night);
 local=mix(local,vec3(.89,1.,1.),chamber*.83);
 vec3 fill=local+warmth*beam*(.09+.66*night);
 if(vMaterial==11.||vMaterial==36.){
   color*=.98+.19*night;
 }else{
   color*=fill;
   vec3 fromPlayer=vWorld-rider-vec3(0.,1.2,0.);
   float lantern=night*max(0.,1.-length(fromPlayer)*(solarCenter.z>127.?.064:.115));
   color+=outColor.rgb*vec3(.83,.49,.24)*lantern*lantern;
   if(night>.005){
     vec3 q=vWorld-deckLight.xyz;
     float stalls=radiant(q-vec3(-7.,2.7,-5.42),.009)+radiant(q-vec3(7.,3.4,-6.),.009)+radiant(q-vec3(-7.,2.2,7.),.012);
     float perimeter=radiant(vec3(length(q.xz)-13.3,q.y-2.,0.),.045);
     vec3 warm=vec3(1.,.61,.23)*(.19+.73*max(outColor.r,outColor.g));
     color+=warm*night*(stalls*2.85+.54*perimeter)*deckLight.w;
     float colony=0.;
     for(int i=0;i<4;i++){
       vec3 offset=vWorld-capLight[i].xyz;
       float bulb=max(0.,1.-dot(offset,offset)*capLight[i].w);
       colony+=bulb*bulb;
     }
     color+=colony*vec3(.027,.235,.31)*night*(.65+outColor.g);
     if(vMaterial==13.)color+=vec3(.04,.46,.44)*night*(1.-smoothstep(.0,.18,abs(vShade)))*glow;
   }
 }
 float fog=1.-exp(-(.0018+.0055*atmosphere.y)*max(0.,dist-8.));
 if(vMaterial==11.||vMaterial==36.)fog*=.73;
 color=mix(color,mist,fog);
 if(dist>7.)color+=warmth*shafts(ray,dist)*(.14+.23*night);
 outColor=vec4(color,1.);
}
`;

// Bough sweeps are already in the current origin frame. Keep them out of
// the costlier character, cutaway and village lighting shader.
export const woodVertex = `#version 300 es
precision highp float;
layout(location=0) in vec3 position;
layout(location=1) in vec3 normal;
layout(location=2) in vec2 uv;
layout(location=3) in vec2 materialShade;
uniform mat4 vp;
uniform vec4 weather;
uniform vec3 forestOrigin, meshShift;
out vec3 vNormal; out vec3 vWorld; out vec2 vUv; out float vShade;
flat out float vMaterial;
void main(){
  vWorld=position+meshShift; vNormal=normal; vMaterial=materialShade.x;
  vUv=uv; vShade=materialShade.y;
  if(vMaterial==30. || vMaterial==27.){
    vec3 p=vWorld+forestOrigin;
    float gust=sin(dot(p,vec3(.049,.084,.036))+weather.w*1.37);
    float flutter=sin(dot(p,vec3(.35,.23,.12))+weather.w*2.7);
    vWorld.xz+=vec2(.31,.14)*(gust+.24*flutter);
  }
  gl_Position=vp*vec4(vWorld,1.);
}`;
export const woodFragment = `#version 300 es
precision highp float;
in vec3 vNormal; in vec3 vWorld; in vec2 vUv; in float vShade;
flat in float vMaterial;
uniform vec3 eye;
uniform sampler2D barkMap,barkNormal,leafMap;
uniform sampler2D fibres;
out vec4 outColor;
${sunlightGLSL}
${dielectric}
// Use three world-space projections. Fibre direction cannot smear a
// steep lobe into a stripe. Blend out fine veins before subpixel size.
float sprays(vec2 q){
  vec2 cell=floor(q),p=fract(q)-.5;
  float id=fract(52.982*fract(dot(cell,vec2(.06711,.00584))));
  float a=6.283185*id;
  vec2 v=mat2(cos(a),-sin(a),sin(a),cos(a))*p;
  float edge=abs(v.y)+v.x*v.x*1.18;
  float blade=1.-smoothstep(.17,.23,edge);
  return blade*(.47+.39*id+.14*(1.-smoothstep(.01,.04,abs(v.y))))-.24;
}
float leafSurface(vec3 p,vec3 n,float dist){
  vec3 w=n*n; w*=w; w/=max(.001,w.x+w.y+w.z);
  vec3 q=p*.077;
  vec3 grain=texture(fibres,q.yz).rgb*w.x+texture(fibres,q.zx).rgb*w.y
            +texture(fibres,q.xy).rgb*w.z;
  float fine=0.;
  if(dist<110.){
    vec3 u=p*1.64+grain*1.2;
    fine=dot(w,vec3(sprays(u.yz),sprays(u.zx),sprays(u.xy)));
  }
  return dot(grain-.5,vec3(.39,.41,.2))+.46*fine*(1.-smoothstep(25.,110.,dist));
}
void main(){
 vec3 delta=vWorld-eye;
 float dist=max(.01,length(delta));
 vec3 ray=delta/dist;
 vec3 mist=mix(mistColor(atmosphere.x),vaultMist(ray,dist),chamber);
 if(vMaterial==40.||vMaterial==41.){
   vec3 p=vWorld+forestOrigin;
   vec2 q=p.xz+p.y*vec2(.62,.34);
   vec4 tuft=texture(fibres,q*.018);
   vec4 threads=texture(fibres,q*.29+tuft.gb*.17);
   vec3 n=normalize(vNormal+.39*(threads.bgr-.5)+.55*(tuft.rgb-.5));
   if(dot(n,ray)>0.)n=-n;
   vec3 warm=normalize(vec3(-.43,1.,.37));
   float wetFilm=smoothstep(.26,.77,.31*tuft.b+.69*threads.g);
   float gloss=mix(${finishes.mycelium.roughness},${finishes.mycelium.wet},wetFilm);
   float light=.27+.63*max(0.,dot(n,warm))+.12*max(0.,-n.y);
   float curl=sin(6.*tuft.g+threads.g*3.7+.49*q.x+.24*q.y);
   float filaments=smoothstep(.76,1.,curl)*threads.b;
   vec3 skin=vec3(vUv,vShade)*(.5+.72*tuft.r+.38*threads.g);
   vec3 mat=texture(fibres,p.zy*.091+threads.bg*.11).rgb;
   float capillary=1.-smoothstep(.015,.094,abs(mat.x-mat.y+.11*(threads.g-.5)));
   vec3 c=(skin*(.76+.42*mat.z)+vec3(.42,.34,.21)*(filaments+.41*capillary))*light;
   c+=canopyGloss(n,-ray,warm,gloss)*(.27+.68*wetFilm);
   c+=vec3(.07,.18,.17)*pow(clamp(1.+dot(n,ray),0.,1.),3.)*wetFilm;
   if(vMaterial==41.){
     vec4 ripple=texture(fibres,q*.081+vec2(.012,-.007)*weather.w);
     float up=clamp(-dot(ray,normalize(vNormal+.17*(ripple.rgb-.5))),0.,1.);
     c=mix(vec3(.038,.19,.17),vec3(.33,.59,.54),pow(1.-up,2.))+.13*ripple.g;
     vec3 wave=normalize(n+.34*(ripple.bgr-.5)+.16*(threads.rgb-.5));
     vec3 reflected=reflect(ray,wave);
     vec3 bank=texture(fibres,q*.005+reflected.xz*.16).rgb;
     c=mix(vec3(.012,.105,.096)*(.64+.58*threads.r),vec3(.32,.41,.32)*bank*1.5,
       .22+.78*pow(1.-up,3.));
     c+=canopyGloss(wave,-ray,warm,${finishes.water.roughness})*.62+.11*pow(ripple.g,5.);
   }
   vec2 flow=q*.009+vec2(0.,-.005)*weather.w;
   float vapour=texture(fibres,flow).g;
   outColor=vec4(mix(c,mix(mist,vec3(.36,.425,.40),.4),1.-exp(-dist*(.0018+.0027*vapour))),1.);
   return;
 }
 if(vMaterial==39.){
   vec3 p=vWorld+forestOrigin;
   // Blend independent world projections. No fixed diagonal stretches
   // across the side of an entire crown when looking along the sun.
   vec3 weights=vNormal*vNormal;
   weights/=max(.001,weights.x+weights.y+weights.z);
   vec4 mass=texture(fibres,p.xz*.0051+p.y*.0015);
   vec4 leaves=texture(fibres,p.xz*.054+mass.rg*.14)*weights.y+
               texture(fibres,p.zy*.044+mass.gb*.11)*weights.x+
               texture(fibres,p.xy*.047+mass.br*.13)*weights.z;
   float grain=dot(leaves.rgb,vec3(.5,.3,.2));
   // Three scales of chlorophyll and shadow break the low-poly lobe.
   vec3 fleck=texture(fibres,(p.xz-p.y*vec2(.39,.87))*.129+leaves.gb*.076).rgb;
   float tufts=smoothstep(.21,.79,.38*leaves.r+.39*fleck.g+.23*mass.b);
   vec3 n=normalize(vNormal+.87*(mass.rgb-.5)+.75*(leaves.bgr-.5)+.43*(fleck-.5));
   float sun=max(0.,dot(n,normalize(vec3(-.68,1.,.38))));
   float top=smoothstep(-.62,.84,vShade+.58*(mass.r-.5));
   vec3 base=mix(vec3(.026,.118,.054),vec3(.414,.515,.138),vUv.x*.72+vUv.y*.28);
   vec3 color=base*(.23+1.09*sun)*(.26+.91*top)*(.51+.53*grain+.43*mass.g)*(.65+.61*tufts);
   float shade=smoothstep(.0,.22,abs(dot(ray,n)));
   if(shade<.62&&grain+.21*tufts<.50)discard;
   color+=vec3(.09,.085,.018)*max(0.,n.y)*pow(max(.0,tufts),4.);
   float fog=1.-exp(-.000049*dist);
   outColor=vec4(mix(color,mist,fog),1.);
   return;
 }
 if(vMaterial==38.){
   float range=length(delta.xz);
   if(range<740. || dist>25000.)discard;
   // Reveal the next layer through the transition instead of writing
   // an opaque, mist-coloured polygon in front of it.
   float coverage=smoothstep(740.,1160.,range);
   if(coverage<1. && fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))))>coverage)discard;
   float t=1.-smoothstep(18000.,25000.,dist);
   float haze=exp(-dist*.000126);
   float valley=smoothstep(.036,.49,-ray.y);
   float drop=max(0.,-ray.y);
   mist=mix(mist,depthColor(atmosphere.x+drop*660.),smoothstep(0.,.84,drop));
   t*=(1.-.95*valley)*smoothstep(-690.,-120.,vWorld.y+forestOrigin.y);
   vec3 world=vWorld+forestOrigin;
   float leaf=texture(fibres,(world.xz+world.y*vec2(.36,.72))*.0028).g;
   vec3 farColor=mix(vec3(.115,.258,.33),vec3(vUv,vShade)*(.72+.57*leaf),haze);
   float sunlit=.76+.24*abs(dot(normalize(vNormal),normalize(vec3(-.6,1.,.38))));
   outColor=vec4(mix(mist,farColor*sunlit,t*(.14+.51*haze)),1.);
   return;
 }
 if(vMaterial>=25.){
   vec3 p=vWorld+forestOrigin;
   vec3 n=normalize(vNormal);
   if(dot(n,ray)>0.)n=-n;
   vec3 sun=normalize(vec3(-.68,1.,.38));
   vec2 st=vec2(p.x+.51*p.z,p.y-.31*p.z);
   vec4 grain=texture(fibres,st*.019);
   vec3 grain2=texture(barkMap,st*vec2(.021,.006)+.058*grain.rg).rgb;
   float ridge=sin(.24*st.x+.09*st.y+4.*grain.g+grain2.b*3.);
   float edge=pow(max(0.,1.+dot(n,ray)),3.);
   float facing=max(0.,dot(n,sun)+.24*(grain.r-.5));
   float dapples=.5+.5*sin(.017*p.x+.014*p.y+sin(.026*p.z)*2.+grain.b);
   vec3 base=vec3(vUv,vShade);
   if(vMaterial==25. || vMaterial==26. || vMaterial==36.){
     float furrow=sin(.49*st.x+.14*st.y+7.*grain.r+2.*sin(.34*st.y));
     vec2 slope=vec2(p.x+.28*p.y,p.z-.36*p.y);
     if(vMaterial==36.)slope*=6.5;
     vec4 mat=texture(fibres,slope*.0047+.015*grain.rg);
     vec4 pile=texture(fibres,slope*.49+grain.ba*.09);
     vec4 flecks=texture(fibres,slope*2.48);
     float wet=mat.b*.47+grain.r*.36+pile.b*.17;
     float mossWeight=smoothstep(.44,.71,n.y*.59+wet*.94-.11+.095*ridge);
     vec3 bark=vec3(.335,.218,.148)*(.48+.94*grain2.r+.18*grain.b+.15*ridge+.09*furrow);
     vec3 velvet=mix(vec3(.055,.178,.086),vec3(.47,.591,.136),smoothstep(.24,.81,wet+.13*grain.a));
     float fuzz=.44+.4*pile.g+.51*flecks.r+.17*grain.g;
     // In the root belt, exposed sapwood, mineral streaks and stain replace sunlit moss.
     float deep=smoothstep(950.,13500.,-p.y);
     float fissures=smoothstep(.65,.94,furrow)*smoothstep(.3,.77,grain.b);
     float close=1.-smoothstep(22.,138.,dist);
     if(close>0.){
       vec2 uv=st*vec2(.126,.037)+grain.rg*.083;
       vec4 pores=texture(barkNormal,uv);
       vec3 tangent=normalize(cross(abs(n.y)<.92?vec3(0.,1.,0.):vec3(1.,0.,0.),n));
       n=normalize(n+close*(tangent*(pores.x-.5)+cross(n,tangent)*(pores.y-.5))*.81);
       bark*=mix(vec3(1.),(.44+4.4*texture(barkMap,uv).rgb)*pores.a,close);
       facing=mix(facing,max(0.,dot(n,sun)),close);
     }
     bark*=1.-.49*fissures;
     bark+=deep*.084*vec3(.96,.73,.5)*smoothstep(.32,.71,wet);
     velvet=mix(velvet,vec3(.21,.18,.125)*(.48+.85*mat.g),deep);
     base=mix(bark,velvet*fuzz,mossWeight*(1.-.55*deep));
     facing=clamp(facing+mossWeight*(pile.g-.5)*.34,0.,1.);
   }
   if(vMaterial==30.){
     float rough=leafSurface(p,n,dist);
     if(dist<142.){
       vec3 dye=texture(leafMap,st*.13).rgb;
       base*=mix(vec3(.67,.77,.54)+dye*1.55,vec3(1.),smoothstep(18.,142.,dist));
     }
     float upper=smoothstep(-.7,.78,n.y);
     base*=mix(vec3(.54,.71,.68),vec3(1.19,1.09,.84),upper);
     base*=clamp(.96+.81*rough,.52,1.45);
     facing=clamp(.84*max(0.,dot(n,sun))+.4*rough+.12*upper,0.,1.);
   }
   float wetness=clamp(atmosphere.y*.7+.3*grain.r,0.,1.);
   float finish=vMaterial==30.?${finishes.leaf.roughness}:${finishes.bark.roughness};
   float roughness=mix(finish,.34,wetness*.77);
   vec3 c=base*(vec3(.25,.43,.52)+vec3(1.26,1.16,.83)*facing*(.46+.69*dapples));
   c+=canopyGloss(n,-ray,sun,roughness)*(.46+.54*dapples);
   c+=vec3(.16,.31,.24)*edge*(.23+.77*facing);
   c+=vec3(.011,.056,.064)*max(0.,-n.y);
   if(vMaterial==30.){
     float scatter=pow(max(0.,dot(ray,sun)),3.)*(.22+.78*edge);
     c+=base*vec3(1.13,.92,.36)*scatter*(.58+.42*dapples);
   }
   if(vMaterial==30.){
     float coverage=dot(grain.rgb,vec3(.36,.46,.18));
     if(dist>22.&&edge>.48&&coverage<.35)discard;
     c*=.62+.78*coverage+.12*ridge;
   }
   if(vMaterial==28.)c=base*1.36;
   if(vMaterial==29.)c+=base*.42;
   float fog=1.-exp(-dist*(vMaterial==28.?.00048:.00060));
   if(chamber==0. && atmosphere.x<520.){
     float drop=max(0.,-ray.y);
     mist=mix(mist,depthColor(atmosphere.x+drop*660.),smoothstep(0.,.84,drop));
     c*=1.-.67*smoothstep(240.,1580.,-delta.y);
   }
   float aerial=smoothstep(170.,1750.,dist)*(1.-chamber);
   fog=mix(fog,1.,.32*aerial);
   mist=mix(mist,vec3(.31,.46,.49),.34*aerial*(1.-smoothstep(50.,530.,atmosphere.x)));
   float dark=abyssWeight(ray,dist);
   c+=vec3(.043,.074,.065)*smoothstep(1200.,9200.,-p.y)*(.4+grain.g);
   vec3 light=mix(c,mist,fog)+vec3(.34,.31,.19)*shafts(ray,dist);
   if(dark>0.)light=mix(light,shaftHaze(ray,dist),dark*.96);
   outColor=vec4(light,1.);
   return;
 }

 vec3 paint=vec3(vUv,vShade);
 if(vMaterial==7.){
   vec3 p=vWorld+forestOrigin;
   vec2 uv=vec2(p.x*.076+p.y*.21,p.z*.44);
   vec4 fibre=texture(fibres,uv);
   float growthRing=sin(110.*uv.y+8.*fibre.g+1.3*sin(7.*uv.x));
   vec3 wood=paint*(.57+.26*fibre.r+.087*growthRing);
   float damp=smoothstep(2.75,4.2,abs(p.x)+.44*fibre.g);
   float seam=1.-smoothstep(.02,.085,abs(fract((p.z+4.6)/.8)-.5)*.8);
   paint=mix(wood,vec3(.18,.29,.095)*(.52+fibre.g),damp)*(.82+.18*(1.-seam));
 }else paint*=vMaterial==11.?1.25:.76;
 outColor=vec4(paint,1.);
}`;
