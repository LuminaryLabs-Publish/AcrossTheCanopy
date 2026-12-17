// Profile order follows the atlas. Blend local ancestry with the dominant
// climate, then let individual seeds, gyroid and saved depth controls vary it.
//                         winding, lateral bend, wind lean, historic falls
const forms = [
  [.12,.48,.75,0],   // Skywells: open, tall rim
  [.73,.78,.46,.22], // Dense Canopy
  [1,1.2,.48,.14],   // Braidwood
  [.37,.62,.32,1],   // Hollow Giants
  [.65,1.16,.28,1],  // Fungal Canopy
  [.26,1.34,.95,1],  // Fallen Canopy
  [.84,1.08,.57,.32],// Hanging Forest
  [.14,.74,1.48,.3], // Windlands
  [.62,1.42,.56,.46],// Basin Boughs
  [.42,1.28,.4,.38], // Fog Basins
  [.81,.86,.75,1],   // Nursery Forest
  [.94,1.1,.62,.26], // Veilwood
  [.23,1.5,1.36,1],  // Shatterwood
  [.58,.74,.53,.12], // Amber Groves
  [.32,.9,1.5,.52],  // Lightning Crown
  [.18,.59,1.12,.18],// Sunscar
];
export function growthPattern(site) {
  const [coil,bow,lean,fall] = forms[site.profile-1].map((v,k) =>
    .78*v + .22*site.distribution.reduce((n,w,i) => n+w*forms[i][k],0));
  const e=site.environment;
  if(e&&Math.hypot(site.x,site.z,site.y-96)>850){
    return Object.freeze({coil:coil*(.87+.26*e.age),bow:bow*(.86+.28*e.airflow),
      lean:lean*(.84+.32*e.airflow),fall:Math.min(1,fall*(.82+.42*e.disturbance+.27*(1-e.stability)))});
  }
  return Object.freeze({coil,bow,lean,fall});
}

// Reserve a world-aligned quadrant outside the deck and both bridge axes.
// The two guard layers keep the crowns below the well out of its throat.
export function wellColumn(surface, layer, step, height) {
  if (surface.profile !== 1) return null;
  const layers = 24 + surface.seed % 9;
  if (-layer > layers+2) return null;
  return Object.freeze({ x:surface.i*step+32, z:surface.k*step-32,
    radius:14, top:surface.y, bottom:surface.y-layers*height, depth:layers*height });
}
export function wellInfluence(well,x,y,z) {
  if (!well) return 0;
  const u=Math.min(1,Math.max(0,(well.radius+4-Math.hypot(x-well.x,z-well.z))/8));
  return u*u*(3-2*u)*Math.min(1,Math.max(0,(y-well.bottom)/72));
}
