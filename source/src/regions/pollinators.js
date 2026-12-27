import { Joinery, tint, brass, ink } from './village-mesh.js';

// Small silk moths. Local orbit stays clear of the pilot and landing surface.
export function moths(site, time, count = 6) {
  const mesh = new Joinery(48 * count);
  const wing = tint(site.moisture > .56 ? 0xa5edc8 : 0xffbd63, 8);
  const spot = tint(0x713842, 8);
  for (let i = 0; i < count; i++) {
    const phase = site.seed % 31 + 2.4*i;
    const a = time * (.28 + .032*i) + phase;
    const x = 4.6 * Math.cos(a), z = -5 + 2.8*Math.sin(a);
    const y = 2.1 + .62*Math.sin(time + phase) + .31*Math.cos(3*a);
    const lift = .94*Math.sin(32*time+phase), scale = .8+.24*Math.cos(phase);
    const at = (u, h, v) => [
      x+scale*(u*Math.cos(a)-v*Math.sin(a)), y+scale*h,
      z+scale*(v*Math.cos(a)+u*Math.sin(a))
    ];
    mesh.rod(at(0,0,-.05),at(0,0,.08),.016,ink,5,.009);
    for (const sign of [-1,1]) {
      const p = (d,v) => at(d*sign*Math.cos(lift), d*Math.sin(lift), v);
      mesh.quad(p(0,-.04),p(.165,-.107),p(.145,.008),p(0,.017),wing);
      mesh.tri(p(0,.014),p(.12,.015),p(.035,.105),spot);
      mesh.tri(p(.165,-.107),p(.145,.008),p(.182,-.07),brass);
      mesh.rod(at(0,0,-.043),at(.038*sign,.033,-.107),.004,ink,3,.001);
    }
  }
  return mesh.finish();
}
