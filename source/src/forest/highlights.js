// Direct dielectric specular, GGX distribution with Smith visibility.
// Inputs and output are linear. Contributions vanish on the unlit side.
export const dielectric = `
vec3 canopyGloss(vec3 n,vec3 v,vec3 l,float roughness) {
  float nl=dot(n,l),nv=dot(n,v);
  if(nl<=0.||nv<=0.)return vec3(0.);
  vec3 h=normalize(l+v);
  float a2=pow(clamp(roughness,.19,1.),4.);
  float nh=clamp(dot(n,h),0.,1.);
  float d=nh*nh*(a2-1.)+1.;
  float D=a2/(3.14159265*d*d);
  float vis=.5/max(.0001,nl*sqrt(nv*nv*(1.-a2)+a2)+nv*sqrt(nl*nl*(1.-a2)+a2));
  float F=.04+.96*pow(clamp(1.-dot(v,h),0.,1.),5.);
  return vec3(1.,.89,.66)*min(2.,D*vis*F*nl);
}
`;
