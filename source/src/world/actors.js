import { courier } from './courier.js';
// LW4 visual pass 3: differentiated citizen silhouettes, budget trim and reinforced glider ribs.
// Unindexed triangles: position, normal, red, green, material, blue.
const TAU = Math.PI * 2;
const fract = (x) => x - Math.floor(x);
const hash = (n) => fract(Math.sin(n * 127.1 + 311.7) * 43758.5453);
const add = (a, b) => a.map((v, i) => v + b[i]);
const sub = (a, b) => a.map((v, i) => v - b[i]);
const mul = (a, s) => a.map((v) => v * s);
const dot = (a, b) => a.reduce((v, n, i) => v + n * b[i], 0);
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = (a) => mul(a, 1 / (Math.hypot(...a) || 1));
const palettes = [
  {
    cloth: [0.32, 0.16, 0.1],
    trim: [0.79, 0.48, 0.19],
    skin: [0.69, 0.43, 0.29],
    hair: [0.15, 0.1, 0.08],
    metal: [0.57, 0.43, 0.23],
  },
  {
    cloth: [0.13, 0.31, 0.28],
    trim: [0.65, 0.76, 0.55],
    skin: [0.8, 0.61, 0.44],
    hair: [0.2, 0.14, 0.1],
    metal: [0.49, 0.57, 0.51],
  },
  {
    cloth: [0.36, 0.2, 0.39],
    trim: [0.83, 0.62, 0.33],
    skin: [0.49, 0.3, 0.22],
    hair: [0.09, 0.07, 0.07],
    metal: [0.68, 0.52, 0.31],
  },
  {
    cloth: [0.22, 0.29, 0.42],
    trim: [0.77, 0.57, 0.31],
    skin: [0.88, 0.68, 0.5],
    hair: [0.48, 0.27, 0.11],
    metal: [0.55, 0.62, 0.7],
  },
  {
    cloth: [0.42, 0.25, 0.13],
    trim: [0.76, 0.7, 0.44],
    skin: [0.61, 0.38, 0.25],
    hair: [0.22, 0.14, 0.1],
    metal: [0.68, 0.55, 0.31],
  },
  {
    cloth: [0.2, 0.36, 0.19],
    trim: [0.82, 0.67, 0.36],
    skin: [0.73, 0.53, 0.4],
    hair: [0.77, 0.64, 0.41],
    metal: [0.53, 0.61, 0.39],
  },
];

function geometry(look, phase, gliding, task, equipment) {
  const out = [],
    id = Math.abs(Math.trunc(look)) || 0;
  const p = palettes[id % palettes.length],
    variation = hash(id + 19),
    style = id % 5;
  const height = 1.82 + variation * 0.12 + [0.03, -0.08, 0.08, -0.02, 0][style];
  const sx = [1.08, 0.93, 1.03, 0.89, 1.13][style] * (0.95 + hash(id + 8) * 0.1);
  const coatLength = [0.4, 0.62, 0.48, 0.44, 0.55][style];
  const walking = Number.isFinite(phase) && phase !== 0;
  const gait = walking ? Math.sin(phase) : 0;
  const bob = walking ? Math.max(0, Math.cos(phase * 2)) * 0.018 : 0;
  const y = (v) => (v * height) / 1.9 + bob;

  function tri(a, b, c, color, material = 8, expected = null) {
    let n = norm(cross(sub(b, a), sub(c, a)));
    if (expected && dot(n, expected) < 0) {
      [b, c] = [c, b];
      n = mul(n, -1);
    }
    for (const q of [a, b, c])
      out.push(q[0], q[1], q[2], n[0], n[1], n[2], color[0], color[1], material, color[2]);
  }
  function ellipsoid(center, radii, color, material = 8, lon = 6, lat = 4) {
    lon = Math.min(lon, 6);
    lat = Math.min(lat, 3);
    const point = (j, i) => {
      const v = -Math.PI / 2 + (Math.PI * j) / lat,
        u = (TAU * i) / lon;
      const d = [Math.cos(v) * Math.cos(u), Math.sin(v), Math.cos(v) * Math.sin(u)];
      return {
        pos: add(
          center,
          d.map((n, k) => n * radii[k]),
        ),
        normal: norm(d.map((n, k) => n / radii[k])),
      };
    };
    for (let j = 0; j < lat; j++)
      for (let i = 0; i < lon; i++) {
        const a = point(j, i),
          b = point(j, i + 1),
          c = point(j + 1, i),
          d = point(j + 1, i + 1);
        if (j > 0) tri(a.pos, b.pos, c.pos, color, material, a.normal);
        if (j < lat - 1) tri(b.pos, d.pos, c.pos, color, material, b.normal);
      }
  }
  function tube(a, b, ra, rb, color, material = 8, sides = 4) {
    sides = Math.min(sides, 5);
    const axis = norm(sub(b, a));
    let u = norm(cross(axis, [0, 0, 1]));
    if (Math.hypot(...u) < 0.1) u = norm(cross(axis, [1, 0, 0]));
    const v = norm(cross(axis, u));
    for (let i = 0; i < sides; i++) {
      const t0 = (TAU * i) / sides,
        t1 = (TAU * (i + 1)) / sides;
      const radial = (t) => add(mul(u, Math.cos(t)), mul(v, Math.sin(t)));
      const a0 = add(a, mul(radial(t0), ra)),
        a1 = add(a, mul(radial(t1), ra));
      const b0 = add(b, mul(radial(t0), rb)),
        b1 = add(b, mul(radial(t1), rb));
      const outward = norm(
        add(radial((t0 + t1) / 2), mul(axis, (ra - rb) / Math.max(0.01, Math.hypot(...sub(b, a))))),
      );
      tri(a0, a1, b0, color, material, outward);
      tri(a1, b1, b0, color, material, outward);
    }
  }
  function panel(points, color, material = 8, divisions = 1) {
    // Bilinear patch, triangulated so fabric has a readable, gently cambered surface.
    const [a, b, c, d] = points;
    const at = (u, v) =>
      add(add(mul(a, (1 - u) * (1 - v)), mul(b, u * (1 - v))), add(mul(c, (1 - u) * v), mul(d, u * v)));
    for (let j = 0; j < divisions; j++)
      for (let i = 0; i < divisions; i++) {
        const u0 = i / divisions,
          u1 = (i + 1) / divisions,
          v0 = j / divisions,
          v1 = (j + 1) / divisions;
        const p0 = at(u0, v0),
          p1 = at(u1, v0),
          p2 = at(u0, v1),
          p3 = at(u1, v1);
        tri(p0, p1, p2, color, material);
        tri(p1, p3, p2, color, material);
      }
  }

  // Closed silhouette for cloth and footwear. A hem follows the tailored
  // panel rather than treating the chest and belt as separate round beads.
  function tailor(profile,color,material=8,n=8) {
    const at=(ring,i)=>{
      const [h,w,d,x=0,z=0]=ring,a=i*TAU/n;
      return [x+w*Math.cos(a),y(h),z+d*Math.sin(a)];
    };
    for(let j=1;j<profile.length;j++)for(let i=0;i<n;i++){
      const a=at(profile[j-1],i),b=at(profile[j-1],i+1),c=at(profile[j],i),d=at(profile[j],i+1);
      tri(a,c,d,color,material);tri(d,b,a,color,material);
    }
  }

  // Feet, articulated shins and trousers.
  for (const side of [-1, 1]) {
    const swing = walking ? gait * side * 0.19 : 0;
    const ankle = [side * 0.105 * sx, y(0.16)+Math.abs(swing)*.18, -swing];
    const knee = [side * 0.115 * sx, y(0.49), -swing * 0.7-.041];
    const hip = [side * 0.105 * sx, y(0.88), 0];
    const off=ankle[0],z=ankle[2],raise=Math.abs(swing)*.18;
    tailor([[.01+raise,.096,.167,off,z-.044],[.07+raise,.108,.175,off,z-.045],[.16+raise,.081,.088,off,z],[.23+raise,.081,.09,off,z]],[.24,.14,.12],8,6);
    tube(ankle, knee, 0.071 * sx, 0.094 * sx, p.cloth, 8, 7);
    tube(knee, hip, 0.092 * sx, 0.112 * sx, p.cloth, 8, 7);
    // Boot cuff and an inset seam make the lower silhouette legible at distance.
    if (id % 3 === 0) ellipsoid([off, y(0.21)+raise, z], [0.077 * sx, 0.045, 0.078], p.trim, 8, 8, 4);
  }
  // Tunic, shoulder mantle, contrasting hem, belt and cross-body working strap.
  const hem=.965-coatLength*.55;
  tailor([[hem,.27*sx,.164],[.96,.215*sx,.145],[1.2,.238*sx,.162],[1.346,.251*sx,.143],[1.439,.101,.082]],p.cloth);
  tailor([[hem,.274*sx,.169],[hem+.05,.27*sx,.161]],p.trim);
  tailor([[.925,.236*sx,.16],[1.005,.228*sx,.154]],[.25,.14,.13]);
  tailor([[1.35,.274*sx,.156],[1.405,.218*sx,.128],[1.426,.15,.12]],p.trim);
  ellipsoid([0,y(.97),-.152],[.052,.065,.022],p.metal,9);
  tube([-.155*sx,y(1.385),-.101],[.163*sx,y(1.005),-.137],.029,.031,p.metal,9,4);
  if(equipment?.charm){
    tube([-.16,y(1.4),.12],[0,y(1.2),.18],.022,.018,p.trim,9);
    tube([.16,y(1.4),.12],[0,y(1.2),.18],.022,.018,p.trim,9);
    ellipsoid([0,y(1.2),.19],[.095,.135,.054],[.24,1,.8],11);
  }
  // Neck and head, with brows, eyes, nose, ears and a swept hair cap.
  tube([0, y(1.4), 0], [0, y(1.53), 0], 0.071, 0.065, p.skin, 8, 8);
  ellipsoid([0, y(1.68), -0.008], [0.137 * sx, 0.173, 0.13], p.skin, 8, 12, 8);
  for (const side of [-1, 1]) {
    if (id % 2 === 0) ellipsoid([side * 0.145 * sx, y(1.68), -0.003], [0.03, 0.054, 0.027], p.skin, 8, 8, 5);
    ellipsoid([side * 0.052 * sx, y(1.7), -0.127], [0.021, 0.017, 0.012], p.hair, 8, 8, 4);
    ellipsoid([side * 0.052 * sx, y(1.689), -0.137], [0.009, 0.009, 0.006], [0.92, 0.81, 0.62], 8, 6, 3);
    ellipsoid([side * 0.052 * sx, y(1.69), -0.143], [0.004, 0.006, 0.004], [0.08, 0.11, 0.1], 8, 6, 3);
    if (id % 3 !== 1)
      ellipsoid([side * 0.052 * sx, y(1.727), -0.126], [0.027, 0.012, 0.012], p.hair, 8, 8, 3);
  }
  ellipsoid([0, y(1.663), -0.143], [0.018, 0.031, 0.026], p.skin, 8, 7, 4);
  ellipsoid([0, y(1.835), 0.012], [0.143 * sx, 0.074, 0.137], p.hair, 8, 12, 5);
  if (id % 3 !== 2) ellipsoid([-0.075 * sx, y(1.795), -0.075], [0.075, 0.086, 0.082], p.hair, 8, 8, 5);
  // Jaw, lower lip and clavicle-to-neck transition follow the head pose.
  ellipsoid([0,y(1.586),-.046],[.096*sx,.082,.082],p.skin,8,8,5);
  tube([-.034*sx,y(1.615),-.135],[.034*sx,y(1.615),-.135],.006,.006,p.hair,8,5);
  for(const s of [-1,1]){
    tube([.06*s,y(1.43),0],[.20*s*sx,y(1.369),0],.055,.071,p.cloth,8,6);
    tube([.065*s,y(1.37),-.129],[.138*s*sx,y(1.30),-.102],.009,.009,p.trim,8,4);
  }
  // Forearms swing opposite the legs. Open elbows, wrists and palms keep the pose articulated.
  for (const side of [-1, 1]) {
    const swing = walking ? -gait * side * 0.23 : 0;
    const shoulder = [side * 0.235 * sx, y(1.36), 0],
      elbow = [side * 0.312 * sx, y(1.095) + Math.abs(swing)*.12, 0.012-swing*.54],
      wrist = [side * 0.31 * sx, y(0.874) + Math.abs(swing)*.23, -0.056-swing];
    if(task!=null){
      elbow[1]+=.16+task*.16;
      elbow[2]-=.15;
      wrist[1]+=.18+task*.33;
      wrist[2]-=.39;
    }
    ellipsoid(shoulder, [0.1, 0.11, 0.12], p.cloth, 8, 8, 5);
    tube(shoulder, elbow, 0.084, 0.068, p.cloth, 8, 7);
    ellipsoid(elbow, [0.069, 0.069, 0.068], p.trim, 8, 8, 4);
    tube(elbow, wrist, 0.066, 0.048, p.cloth, 8, 7);
    ellipsoid(wrist, [0.053, 0.058, 0.052], p.skin, 8, 8, 5);
  }
  // A few role-neutral working details vary per citizen: shoulder wrap, tool loop and clasp.
  if (style === 0) {
    // Distinctive padded hood and nape flap for rope crews.
    ellipsoid([0, y(1.74), 0.105], [0.17 * sx, 0.19, 0.105], p.cloth, 8, 10, 6);
    ellipsoid([0, y(1.56), 0.11], [0.19 * sx, 0.08, 0.12], p.trim, 8, 10, 5);
  } else if (style === 1) {
    // Work apron with a visible chest bib and pocket.
    panel(
      [
        [-0.15 * sx, y(1.31), -0.159],
        [0.15 * sx, y(1.31), -0.159],
        [-0.12 * sx, y(0.81), -0.16],
        [0.12 * sx, y(0.81), -0.16],
      ],
      p.trim,
      8,
      2,
    );
    panel(
      [
        [-0.055 * sx, y(1.05), -0.163],
        [0.055 * sx, y(1.05), -0.163],
        [-0.055 * sx, y(0.93), -0.163],
        [0.055 * sx, y(0.93), -0.163],
      ],
      p.cloth,
      8,
      1,
    );
  } else if (style === 2) {
    // Short split shoulder cape gives a different back silhouette.
    panel(
      [
        [-0.2 * sx, y(1.42), 0.1],
        [-0.07 * sx, y(1.4), 0.13],
        [-0.29 * sx, y(0.72), 0.19],
        [-0.1 * sx, y(0.72), 0.22],
      ],
      p.trim,
      8,
      2,
    );
    panel(
      [
        [0.07 * sx, y(1.4), 0.13],
        [0.2 * sx, y(1.42), 0.1],
        [0.1 * sx, y(0.72), 0.22],
        [0.29 * sx, y(0.72), 0.19],
      ],
      p.trim,
      8,
      2,
    );
  } else if (style === 3) {
    // Wrapped headcloth and diagonal sash mark a traveling trader.
    ellipsoid([0, y(1.8), 0.025], [0.17 * sx, 0.105, 0.155], p.trim, 8, 10, 5);
    ellipsoid([0, y(1.72), 0.105], [0.13 * sx, 0.13, 0.09], p.cloth, 8, 8, 5);
    tube([-0.18 * sx, y(1.35), -0.12], [0.17 * sx, y(0.98), -0.12], 0.025, 0.025, p.trim, 8, 3);
  } else {
    // Raised collar with a small tool satchel.
    ellipsoid([0, y(1.4), -0.018], [0.18 * sx, 0.085, 0.15], p.trim, 8, 10, 5);
    ellipsoid([0.08 * sx, y(1.09), 0.13], [0.16, 0.23, 0.095], p.cloth, 8, 8, 5);
    ellipsoid([0.18 * sx, y(1.0), -0.12], [0.075, 0.09, 0.055], p.metal, 9, 8, 4);
  }

  if(task!==null){
    // Broad brim, band and officer's plume, visible in chase and on the line.
    const green=[.09,.34,.28],ochre=[.96,.56,.14];
    ellipsoid([0,y(1.81),0],[.38,.046,.34],green);
    ellipsoid([0,y(1.89),.02],[.21,.18,.21],green);
    tube([0,y(1.81),0],[0,y(1.90),0],.28,.245,ochre);
    tube([.12,y(1.85),.035],[.38,y(2.18),.03],.075,.01,ochre);
    ellipsoid([0,y(1.49),.02],[.26,.09,.21],ochre);

  }
  if (gliding) {
    // Two swept cloth membranes; ribs follow the leading edge and attach at the wrists.
    const fabric = [p.trim[0] * 0.72 + 0.18, p.trim[1] * 0.66 + 0.16, p.trim[2] * 0.55 + 0.13];
    for (const side of [-1, 1]) {
      const root = [side * 0.17 * sx, y(1.38), 0.16],
        wrist = [side * 0.33 * sx, y(0.87), 0.12];
      const outer = [side * 1.92, y(1.73), 0.39],
        tip = [side * 1.46, y(1.14), 1.12];
      panel([root, outer, wrist, tip], fabric, 8, 2);
      tube(root, outer, 0.025, 0.012, p.trim, 8, 6);
      tube(root, wrist, 0.022, 0.013, p.trim, 8, 6);
      for (let rib = 1; rib < 4; rib++) {
        const t = rib / 4;
        tube(
          add(root, mul(sub(outer, root), t)),
          add(wrist, mul(sub(tip, wrist), t)),
          0.009,
          0.006,
          p.metal,
          9,
          5,
        );
      }
      // Short trailing scallops add visible tension and a clear wing silhouette.
      for (let scallop = 1; scallop < 2; scallop++) {
        const t = scallop / 3;
        const a = add(root, mul(sub(outer, root), t)),
          b = add(wrist, mul(sub(tip, wrist), t));
        tube(a, b, 0.006, 0.006, p.trim, 8, 3);
      }
    }
  }
  return Float32Array.from(out);
}

/** Create a locally rooted, 1.9 m articulated citizen; gliding equips the player wing rig. */
export function actor(look = 0, phase = 0, gliding = false, task=null, equipment=null) {
  if(look===42 && task===null)return courier(phase,gliding,equipment);
  return geometry(look, phase, gliding, task, equipment);
}
