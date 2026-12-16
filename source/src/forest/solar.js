// Shared camera-relative light space, matching the regional CPU tile and
// the local orthographic caster pass. Never use a rebased Y for sky depth.
export const sunlightGLSL = `
uniform vec4 atmosphere; // depth in m, mist, warmth, shaft density
uniform vec4 weather; // clouds, nocturnal hue, air glow, elapsed
uniform vec3 solarCenter;
uniform highp sampler2D transmission;
uniform vec3 skyEye;
uniform vec4 deckLight;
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
 return mix(mix(vec3(.7,.835,.83),vec3(.87,.755,.53),.55*atmosphere.z),
   mix(vec3(.126,.313,.36),depthColor(d),smoothstep(230.,670.,d)),smoothstep(0.,370.,d));
}
float shafts(vec3 ray,float distanceM){
 float farT=min(47.,distanceM);
 float total=0.;
 for(int i=0;i<5;i++){
   vec3 v=skyEye+ray*(float(i)+.5)*farT*.2;
   total+=exposed(v);
 }
 return total*.2*(1.-exp(-farT*.05))*atmosphere.w*(.18+.82*pow(max(0.,dot(normalize(star),ray)),4.));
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
 vec3 air=mix(haze,vec3(.098,.412,.66),smoothstep(.02,1.,ray.y));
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
 float disc=smoothstep(.99972,.99979,angle);
 result+=vec3(1.,.80,.44)*(1.-vapor*.79)*beam*(disc*2.+.57*pow(angle,270.)+.24*pow(angle,18.));
 result+=vec3(.38,.28,.148)*shafts(ray,70.);
 return result;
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
 vec3 delta=vWorld-eye;
 float dist=max(.01,length(delta));
 vec3 ray=delta/dist;
 float depth=max(0.,atmosphere.x-delta.y);
 float night=smoothstep(40.,500.,depth);
 float openRay=exposed(vWorld);
 float glow=1.-smoothstep(100.,355.,dist);
 vec3 mist=mistColor(atmosphere.x);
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
 vec3 warmth=vec3(1.04,.87,.57)+atmosphere.z*vec3(.21,.087,.04);
 vec3 nightFill=mix(vec3(.22,.34,.5),vec3(.055,.105,.21),smoothstep(500.,3000.,depth));
 float beam=openRay*lightField(vWorld);
 vec3 local=mix(vec3(.94,.98,1.),nightFill,night);
 vec3 fill=local+warmth*beam*(.09+.66*night);
 if(vMaterial==11.){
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
 if(vMaterial==11.)fog*=.73;
 color=mix(color,mist,fog);
 if(dist>7.)color+=warmth*shafts(ray,dist)*(.14+.23*night);
 outColor=vec4(color,1.);
}
`;
