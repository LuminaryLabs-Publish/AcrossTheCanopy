// GGX with height-correlated Smith masking and Schlick Fresnel.
// Energy-conserving diffuse and conductor response in linear light.
export const radiometry=`
vec3 decodeRGB(vec3 c) {
  c=max(c,vec3(0.));
  return mix(c/12.92,pow((c+.055)/1.055,vec3(2.4)),step(vec3(.04045),c));
}
vec3 encodeRGB(vec3 x) {
  x=max(x,vec3(0.));
  return mix(x*12.92,1.055*pow(x,vec3(1./2.4))-.055,step(vec3(.0031308),x));
}
vec3 finishFrame(vec3 x){
  vec3 shoulder=max(x-.46,vec3(0.));
  return encodeRGB(min(x,vec3(.46))+.54*shoulder/(shoulder+.54));
}
`;
export const microfacet=`
vec3 ggx(vec3 n,vec3 v,vec3 l,float roughness,vec3 f0,out vec3 F) {
  float nl=max(dot(n,l),0.),nv=max(dot(n,v),.001);
  vec3 h=normalize(l+v+vec3(.00001));
  float a=clamp(roughness,.19,1.);
  float a2=a*a*a*a;
  float nh=clamp(dot(n,h),0.,1.);
  float d=nh*nh*(a2-1.)+1.;
  float D=a2/(3.14159265*d*d);
  float vis=.5/max(.0001,nl*sqrt(nv*nv*(1.-a2)+a2)+nv*sqrt(nl*nl*(1.-a2)+a2));
  F=f0+(1.-f0)*pow(clamp(1.-dot(v,h),0.,1.),5.);
  return D*vis*F*nl;
}
`;
export const dielectric=microfacet+`
vec3 canopyGloss(vec3 n,vec3 v,vec3 l,float roughness) {
  vec3 f;
  return vec3(1.,.89,.66)*min(vec3(2.),ggx(n,v,l,roughness,vec3(.04),f));
}
`;
