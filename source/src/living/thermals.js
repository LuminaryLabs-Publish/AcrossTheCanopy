// A warm vent on the eastern lip of each occupied grove. Compact support
// guarantees zero lift at cell boundaries. Heat and particles use this sample.
export function vent(site) {
  if (!site.config?.living || site.empty || site.naturalCavern) return null;
  const angle=((site.seed>>>0)%2001/2000-.5)*1.16;
  return {x:site.x+24*Math.cos(angle), y:site.y-7, z:site.z+24*Math.sin(angle), radius:9,
    strength:6.5+2*site.light};
}
export function convection(v,x,y,z,t) {
  if(!v)return 0;
  const r=Math.hypot(x-v.x,z-v.z)/v.radius, h=(y-v.y-5)/23;
  if(r>=1||Math.abs(h)>=1)return 0;
  return v.strength*(1-r*r)**2*(1-h*h)**2*(.9+.1*Math.sin(t*.51+v.x));
}
export function temperature(site,p,t) {
  return Math.round(8+14*site.light-5*site.moisture+convection(vent(site),p.x,p.y,p.z,t)*3);
}
