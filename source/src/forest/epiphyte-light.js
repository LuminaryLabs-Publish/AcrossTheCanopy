import {dielectric} from './highlights.js';
import {finishes} from './finishes.js';
import { sunlightGLSL } from './solar.js';

export const frondVertex = `#version 300 es
precision highp float;
layout(location=0) in vec3 position;
layout(location=1) in vec3 normal;
layout(location=2) in vec2 uv;
layout(location=3) in vec2 materialShade;
uniform mat4 vp;
uniform float time;
uniform vec3 breeze, forestOrigin, eye, meshShift;
out vec3 vWorld, vNormal;
out vec2 vUv;
flat out float kind, tone;
void main(){
  vec3 localPosition=position+meshShift;
  vec3 p=localPosition+forestOrigin;
  float phase=dot(p,vec3(.047,.019,.056))+time*1.41;
  float amp=.36+.52*sin(phase)+.26*sin(2.24*phase+1.1);
  vec3 offset=vec3(.024,0.,.009)*amp+breeze*.003*amp;
  float scale=mix(1.,13.,smoothstep(18.,80.,distance(eye,localPosition)));
  vWorld=localPosition+offset*scale*uv.y*uv.y;
  vNormal=normal;vUv=uv;kind=materialShade.x;tone=materialShade.y;
  gl_Position=vp*vec4(vWorld,1.);
}`;

export const frondFragment = `#version 300 es
precision highp float;
in vec3 vWorld, vNormal;
in vec2 vUv;
flat in float kind,tone;
uniform vec3 eye;
uniform sampler2D vegetation,leafNormal;
out vec4 outColor;
${sunlightGLSL}
${dielectric}
void main(){
  vec3 delta=vWorld-eye;
  float dist=max(.01,length(delta));
  vec3 ray=delta/dist;
  vec3 base;
  if(kind<35.){
    float k=kind-31.;
    vec2 st=(vec2(mod(k,2.),floor(k*.5))+vUv)*.5;
    vec4 leaf=texture(vegetation,st);
    if(leaf.a<.36)discard;
    base=leaf.rgb/max(.76,leaf.a);
    base*=vec3(.88,.83,.94);
    if(kind==31.)base=mix(base,base.g*vec3(.14,.81,.49),.39);
    if(kind==32.)base=mix(base,base.g*vec3(.12,.65,.40),.45);
  }else{
    float t=abs(vUv.x-.5);
    float veins=pow(max(0.,cos(76.*vUv.y-23.*t)),14.);
    base=mix(vec3(.048,.245,.146),vec3(.39,.69,.158),vUv.y);
    if(kind==37.)base=mix(vec3(.98,.24,.056),vec3(1.,.84,.32),vUv.y);
    base+=vec3(.36,.29,.086)*(1.-smoothstep(.005,.023,t))+.066*veins;
  }
  vec3 n=normalize(vNormal);
  float close=1.-smoothstep(10.,72.,dist);
  if(close>0.){
    vec4 wax=texture(leafNormal,vUv*vec2(1.,1.65));
    n=normalize(n+close*.27*(wax.rgb*2.-1.));
    base*=mix(1.,.41+.74*wax.a,close);
  }
  vec3 sun=normalize(vec3(-.68,1.,.38));
  float scatter=.39+.64*abs(dot(n,sun))+.12*pow(max(0.,-dot(ray,sun)),4.);
  float ao=mix(.54,1.18,smoothstep(.0,.74,vUv.y));
  if(kind==32.)ao=.88+.33*vUv.y;
  if(dot(n,ray)>0.)n=-n;
  float transmission=max(0.,dot(-n,sun))*pow(max(0.,dot(ray,sun)),3.);
  vec3 color=base*tone*ao*(vec3(.28,.38,.47)+vec3(.89,.88,.62)*scatter);
  color+=base*vec3(1.42,1.21,.38)*transmission*${finishes.leaf.transmission};
  color+=canopyGloss(n,-ray,sun,${finishes.leaf.roughness})*ao;
  color+=vec3(.063,.077,.024)*smoothstep(.76,1.,vUv.y);
  vec3 mist=mix(mistColor(atmosphere.x),vaultMist(ray,dist),chamber);
  vec3 lit=mix(color,mist,1.-exp(-dist*.00086));
  float through=abyssWeight(ray,dist);
  if(through>0.)lit=mix(lit,shaftHaze(ray,dist),through*.88);
  outColor=vec4(lit,1.);
}`;
