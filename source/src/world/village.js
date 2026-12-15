import lantern from './lantern.json' with {type:'json'};
const names = ['Stonewake', 'Reedbank', 'Brassmarket', 'Ventworks', 'Crown Hall'];
const palettes = [
  [
    [0.3, 0.34, 0.34],
    [0.32, 0.2, 0.12],
    [0.55, 0.35, 0.2],
    [0.98, 0.62, 0.2],
    [0.25, 0.3, 0.3],
  ],
  [
    [0.42, 0.39, 0.27],
    [0.49, 0.34, 0.18],
    [0.72, 0.56, 0.28],
    [0.82, 0.73, 0.38],
    [0.31, 0.36, 0.29],
  ],
  [
    [0.43, 0.31, 0.18],
    [0.3, 0.19, 0.11],
    [0.7, 0.43, 0.16],
    [0.98, 0.69, 0.22],
    [0.62, 0.39, 0.13],
  ],
  [
    [0.34, 0.4, 0.41],
    [0.28, 0.27, 0.22],
    [0.56, 0.51, 0.39],
    [0.35, 0.83, 0.87],
    [0.34, 0.42, 0.46],
  ],
  [
    [0.72, 0.67, 0.52],
    [0.43, 0.35, 0.23],
    [0.82, 0.7, 0.43],
    [0.49, 0.81, 0.91],
    [0.7, 0.62, 0.38],
  ],
];
const M = { wood: 7, color: 8, metal: 9 };
import { makeSkeleton } from './giant.js';
import { repairWalk } from './sites.js';
export function village(site) {
  const s = typeof site === 'number' ? { id: site, x: 0, z: 0, y: 38 + 22 * site, r: 16 } : site;
  if (!s || !Number.isInteger(s.id) || s.id < 0 || s.id > 4)
    throw new TypeError('expected village site id 0–4');
  const [stone, wood, trim, glow, metal] = palettes[s.id],
    o = [],
    X = s.x || 0,
    Y = s.y || 0,
    Z = s.z || 0,
    R = s.r || 16,
    V = (x, y, z) => [x + X, y + Y, z + Z];
  function t(a, b, c, col, m = M.color) {
    if (!col) throw Error(`missing color at ${s.id}: ${[a, b, c]}`);
    let u = b.map((n, i) => n - a[i]),
      v = c.map((n, i) => n - a[i]),
      n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]],
      l = Math.hypot(...n) || 1;
    n = n.map((q) => q / l);
    for (const q of [a, b, c]) o.push(...q, ...n, col[0], col[1], m, col[2]);
  }
  const q = (a, b, c, d, col, m) => {
    t(a, b, c, col, m);
    t(a, c, d, col, m);
  };
  function box(x, y, z, w, h, d, c, m = M.wood) {
    let a = V(x, y, z),
      b = V(x + w, y, z),
      cc = V(x + w, y + h, z),
      e = V(x, y + h, z),
      f = V(x, y, z + d),
      g = V(x + w, y, z + d),
      hh = V(x + w, y + h, z + d),
      i = V(x, y + h, z + d);
    q(a, b, cc, e, c, m);
    q(g, f, i, hh, c, m);
    q(f, a, e, i, c, m);
    q(b, g, hh, cc, c, m);
    q(e, cc, hh, i, c, m);
    q(f, g, b, a, c, m);
  }
  function cyl(x, y, z, r, h, c, m = M.wood, n = 10, r2 = r) {
    for (let k = 0; k < n; k++) {
      let a = (k * 2 * Math.PI) / n,
        b = ((k + 1) * 2 * Math.PI) / n,
        A = V(x + Math.cos(a) * r, y, z + Math.sin(a) * r),
        B = V(x + Math.cos(b) * r, y, z + Math.sin(b) * r),
        C = V(x + Math.cos(b) * r2, y + h, z + Math.sin(b) * r2),
        D = V(x + Math.cos(a) * r2, y + h, z + Math.sin(a) * r2);
      q(A, B, C, D, c, m);
      t(V(x, y + h, z), D, C, c, m);
      t(V(x, y, z), B, A, c, m);
    }
  }
  function beam(a, b, r, c, m = M.wood, n = 6) {
    let d = b.map((v, i) => v - a[i]),
      L = Math.hypot(...d),
      u = d.map((v) => v / L),
      ref = Math.abs(u[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0],
      cross = (x, y) => [x[1] * y[2] - x[2] * y[1], x[2] * y[0] - x[0] * y[2], x[0] * y[1] - x[1] * y[0]],
      v = cross(u, ref),
      vl = Math.hypot(...v);
    v = v.map((k) => k / vl);
    let w = cross(u, v);
    for (let k = 0; k < n; k++) {
      let pts = [];
      for (const [end, ang] of [
        [a, (k * 2 * Math.PI) / n],
        [a, ((k + 1) * 2 * Math.PI) / n],
        [b, ((k + 1) * 2 * Math.PI) / n],
        [b, (k * 2 * Math.PI) / n],
      ])
        pts.push(end.map((z, i) => z + r * (v[i] * Math.cos(ang) + w[i] * Math.sin(ang))));
      q(...pts, c, m);
    }
  }
  const dyes=[[.73,.196,.074],[.19,.49,.24],[.86,.41,.086],[.068,.46,.49],[.30,.26,.61]];
  const dye=dyes[s.id], ivory=[.99,.84,.56], bronze=[.78,.49,.20];
  function lamp(x,y,z,scale=1){
    const points=lantern.points.map(([u,v,w])=>V(x+u*scale,y+v*scale,z+w*scale));
    for(const [i,j,k,m] of lantern.faces)
      t(points[i],points[j],points[k],[[.13,.17,.18],bronze,glow][m],m===2?M.color:M.metal);
  }
  // Courses overlap like split cedar shakes. Each guild has its own camber,
  // painted fascia, and windward ridge. Raised eave corners shed the rain.
  function roof(x,z,w,d,e,h,c){
    const ridge=x+w/2;
    const pitch=[1.18,1.46,.87,.69,1.9][s.id];
    const peak=e+(h-e)*pitch;
    for(const side of [-1,1]){
      const at=(u,v,lift=0)=>V(ridge+side*w*u*.5,
        peak-(peak-e)*u-.19*Math.sin(u*Math.PI)+lift+.19*u*Math.pow(Math.abs(v*2-1),4),z+d*v);
      for(let j=0;j<4;j++){
        const a=j/4,b=(j+1)/4;
        const tone=j===3?dye:j%2?c:c.map(v=>v*1.28);
        for(let k=0;k<4;k++){
          const l=k/4,r=(k+1)/4;
          q(at(a,l),at(a,r),at(b,r,.055),at(b,l,.055),tone,M.wood);
          q(at(b,l,.055),at(b,r,.055),at(b,r,-.048),at(b,l,-.048),j===3?bronze:trim,M.wood);
        }
        beam(at(a,1,.04),at(b,1,.086),.078,trim,M.wood,4);
        t(at(a,1),at(b,1),V(ridge,e,z+d),j%2?wood:trim,M.wood);
        t(at(a,0),at(b,0),V(ridge,e,z),wood,M.wood);
      }
    }
    beam(V(ridge,peak,z-.12),V(ridge,peak,z+d+.16),.083,bronze,M.metal,5);
    cyl(ridge,peak,z+d,.083,.34,bronze,M.metal,5,.018);
  }
  function guild(x,z,w,d,h){
    const u=x+w*.5,back=z+.57,front=z+d+.17;
    const peak=h+1.1*[1.18,1.46,.87,.69,1.9][s.id];
    const cross=(r,y,c)=>beam(V(u-r,y,front),V(u+r,y,front),.052,c,M.wood,4);
    cross(w*.49,h-.23,trim);
    for(const side of [-1,1]){
      beam(V(u+side*w*.45,h-.89,front),V(u+side*w*.21,h-.22,front),.047,trim,M.wood,4);
      const edge=u+side*w*.47;
      for(let j=0;j<3;j++)cyl(edge,h-.96+.079*j,front,.115,.042,ivory,M.wood,5);
    }
    // Split flint derricks, a hanging crop rack, windlass, condenser or lens.
    if(s.id===0){
      const sign=Math.sign(u), mast=u+sign*.67;
      const top=peak+(Math.abs(u)>6?2.42:.74);
      beam(V(mast,h,back),V(mast,top,back),.134,wood);
      beam(V(mast,top-.32,back),V(mast,top-.27,front+.7),.093,trim);
      beam(V(mast,top-.88,back),V(mast,top-.26,front+.49),.061,trim);
      lamp(mast,top-1.12,front+.64,.85);
      for(let k=0;k<3;k++)cyl(mast,top-.56+.106*k,back,.173,.066,ivory,M.wood,6);
      q(V(mast,top-.16,back),V(mast+sign*1.06,top+.08,back+.28),
        V(mast+sign*1.04,top-.54,back+.3),V(mast,top-.91,back),dye);
    }else if(s.id===1){
      cross(.99,h+.11,bronze);
      for(let i=-3;i<=3;i++){
        const a=u+i*.253,b=2.12+.24*Math.sin(i*6.6);
        beam(V(a,h+.1,front),V(a,b,front),.015,ivory,M.wood,3);
        for(let j=0;j<3;j++)cyl(a,b+.14*j,front,.041,.18,j%2?dye:glow,M.color,5,.115);
      }
      for(let j=0;j<15;j++){
        const a=j*2.4;
        t(V(u,peak-.44,back),V(u+.97*Math.cos(a),peak+.97+.55*Math.sin(j*4),back+.7*Math.sin(a)),
          V(u+.36*Math.cos(a+.89),peak+.17,back+.26*Math.sin(a+.89)),j%2?[.43,.69,.22]:dye);
      }
    }else if(s.id===2){
      const hub=V(u,peak+.46,front);
      const pt=(j,r)=>V(u+r*Math.cos(j*Math.PI/8),peak+.46+r*Math.sin(j*Math.PI/8),front);
      beam(V(u,h-.36,front),hub,.125,wood);
      for(let j=0;j<16;j++){
        beam(pt(j,.95),pt(j+1,.95),.074,bronze,M.metal,4);
        if(j%2===0)beam(hub,pt(j,.95),.052,trim,M.wood,4);
        else q(pt(j,.33),pt(j,1.16),pt(j+.81,1.16),pt(j+.44,.33),dye);
      }
    }else if(s.id===3){
      const high=peak+(Math.abs(x)>5?1.1:2.55);
      cyl(u,h,back,.49,high-h,metal,M.metal,10,.34);
      for(let j=0;j<4;j++)cyl(u,high-j*.29,back,.46,.094,j%2?bronze:dye,M.metal,10);
      cyl(u,high,back,.36,.43,metal,M.metal,10,.58);
      cyl(u,high+.44,back,.61,.18,glow,M.color,10,.17);
    }else{
      cyl(u,peak-.46,back,.36,1.7,trim,M.metal,8,.16);
      cyl(u,peak+.72,back,.39,.76,dye,M.color,8,.02);
      const lens=j=>V(u+.48*Math.sin(j*Math.PI/8),h+.36+.48*Math.cos(j*Math.PI/8),front+.08);
      for(let j=0;j<16;j++){
        beam(lens(j),lens(j+1),.058,bronze,M.metal,4);
        t(lens(j),lens(j+1),V(u,h+.36,front+.24),j%4?glow:ivory,M.metal);
      }
    }
  }
  function house(x, z, w, d, h, variant = 0) {
    guild(x,z,w,d,h);
    box(x, 0, z, w, 0.42, d, trim);
    box(
      x + 0.16,
      0.4,
      z + 0.16,
      w - 0.32,
      h - 0.4,
      d - 0.32,
      variant ? wood : stone,
      variant ? M.wood : M.color,
    );
    // Inward-facing doors, framed lights and cross bracing on the commons side.
    for (const dx of [0.16, w - 0.29]) box(x + dx, 0.32, z + d - 0.22, 0.13, h - 0.28, 0.19, trim);
    box(x + 0.38 * w, 0.42, z + d - 0.17, 0.24 * w, h * 0.61, 0.18, wood);
    for (const dx of [0.18, 0.69]) {
      box(x + w * dx, h * 0.54, z + d - 0.17, 0.15 * w, 0.47, 0.2, glow, M.color);
      box(x + w * dx - 0.03, h * 0.54 - 0.06, z + d - 0.19, 0.15 * w + 0.06, 0.08, 0.24, trim);
      box(x + w * (dx + 0.07), h * 0.54, z + d + 0.03, 0.045, 0.47, 0.03, wood);
    }
    box(x + 0.12, h - 0.12, z + d - 0.19, w - 0.24, 0.16, 0.29, trim);
    roof(x - 0.22, z - 0.18, w + 0.44, d + 0.36, h, h + 1.1, wood);
    box(x + w * 0.42, 0.42, z - 0.03, w * 0.18, h * 0.63, 0.16, wood);
    for (const f of [0.13, 0.68]) {
      box(x + w * f, h * 0.54, z - 0.04, w * 0.19, 0.42, 0.08, glow, M.color);
      box(x + w * f - 0.06, h * 0.5, z - 0.08, w * 0.31, 0.07, 0.08, trim, M.color);
    }
  }
  function booth(x, z, kind = 0) {
    // Small trade and service rooms sit on the inhabited rim, beyond the open commons.
    let w = kind === 2 ? 3 : 2.8,
      d = 1.8,
      h = kind === 2 ? 2.8 : 2.4;
    box(x, 0, z, w, 0.28, d, trim, M.color);
    for (const dx of [0.12, w - 0.3])
      for (const dz of [0.12, d - 0.3])
        box(x + dx, 0.25, z + dz, 0.16, h, 0.16, kind === 1 ? metal : wood, kind === 1 ? M.metal : M.wood);
    box(
      x + 0.16,
      0.62,
      z + 0.16,
      w - 0.32,
      0.95,
      d - 0.32,
      kind === 2 ? stone : wood,
      kind === 2 ? M.color : M.wood,
    );
    box(
      x - 0.22,
      h,
      z - 0.24,
      w + 0.44,
      0.18,
      d + 0.48,
      kind === 1 ? metal : trim,
      kind === 1 ? M.metal : M.color,
    );
    roof(x - 0.14, z - 0.12, w + 0.28, d + 0.24, h + 0.18, h + 0.89, wood);
    for (let k = 0; k < 5; k++)
      cyl(
        x + 0.4 + 0.46 * k,
        1.57,
        z + 0.68,
        0.19,
        0.22 + 0.08 * (k % 3),
        k % 2 ? glow : trim,
        M.color,
        6,
        0.12,
      );
    // Painted scalloped valance, eave tie and hanging work lanterns.
    const dye=[[.74,.24,.09],[.17,.47,.23],[.81,.39,.12],[.11,.52,.51],[.36,.32,.58]][s.id];
    for(let i=0;i<9;i++){
      const u=x+i*w/9;
      const col=i%3?[.95,.76,.43]:dye;
      box(u,h-.21,z+d+.09,w/9,.24,.12,col,M.color);
      t(V(u,h-.21,z+d+.12),V(u+w/9,h-.21,z+d+.12),V(u+w/18,h-.37,z+d+.12),col);
    }
    for(const dx of [.19,w-.17]){
      beam(V(x+dx,h+.05,z+d-.09),V(x+dx+.25,h+.05,z+.16),.074,trim);
      cyl(x+dx,h-.68,z+d-.12,.162,.31,glow,M.color,6,.104);
    }
    for(let j=0;j<9;j++)box(x+.17+j*(w-.34)/9,.68,z+d-.165,(w-.35)/9-.024,.83,.06,j%2?trim:wood);
    box(x+.08,1.51,z+.13,w-.18,.072,d-.19,trim);
    box(x + 0.3, 0.48, z - 0.03, w - 0.6, 0.52, 0.08, glow, M.color);
  }
  // Continuous radial courses under all bridge approaches.
  for (let k = 0; k < 72; k++) {
    let a = (k * Math.PI) / 36,
      b = a + Math.PI / 36;
    for (const [r0, r1] of [
      [0, 4],
      [4, 11],
      [11, R],
    ]) {
      let A = V(Math.cos(a) * r0, 0, Math.sin(a) * r0),
        B = V(Math.cos(a) * r1, 0, Math.sin(a) * r1),
        C = V(Math.cos(b) * r1, 0, Math.sin(b) * r1),
        D = V(Math.cos(b) * r0, 0, Math.sin(b) * r0);
      t(A, C, B, stone);
      t(A, D, C, stone);
    }
  }
  // Four six-metre timber inlays mark the bridge approaches on the continuous deck.
  for (const [dx, dz] of [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ]) {
    let px = dz,
      pz = -dx;
    const point = (r, side) => V(dx * r + px * side * 3, 0.012, dz * r + pz * side * 3);
    const A = point(11, -1),
      B = point(R, -1),
      C = point(R, 1),
      D = point(11, 1);
    q(A, B, C, D, trim, M.wood);
  }
  // Raised settlement is deliberately north of an unobstructed 11 m commons.
  if (s.id === 0) {
    house(-8.3, -12.3, 2.2, 1.2, 2.8);
    house(-5.5, -13.3, 2.2, 1.2, 2.5, 1);
    house(3.3, -13.3, 2.2, 1.2, 3);
    house(6.1, -12.3, 2.2, 1.2, 2.7, 1);
    booth(-14.2, -5.2, 0);
    booth(11, -5.2, 1);
    booth(-14.2, 4.8, 2);
    booth(11, 4.8, 0);
  }
  if (s.id === 1) {
    for (const [x, z] of [
      [-8.3, -12.3],
      [-5.5, -13.3],
      [3.3, -13.3],
      [6.1, -12.3],
    ])
      house(x, z, 2.2, 1.2, 2.7, 1);
    for (const [x, z] of [
      [-14.2, -5.2],
      [11, -5.2],
      [-14.2, 4.8],
      [11, 4.8],
    ])
      booth(x, z, 1);
    for (let x = -13; x <= -8; x += 1.4) cyl(x, 0, -8, 0.05, 2.4, trim, M.wood, 5, 0.03);
    for (let x = -12; x <= -9; x += 1) {
      box(x, 0, -10, 0.7, 0.45, 1.1, wood);
      for (let j = 0; j < 4; j++) cyl(x + 0.1 + j * 0.17, 0.45, -9.5, 0.04, 0.75, glow, M.color, 5, 0.02);
    }
    beam(V(-12, 3, -12), V(-7, 3, -12), 0.12, wood);
    beam(V(-12, 3, -12), V(-12, 3, -10), 0.12, wood);
    beam(V(-7, 3, -12), V(-7, 3, -10), 0.12, wood);
    for (let i = 0; i < 8; i++) beam(V(-12 + i * 0.7, 3, -12), V(-12 + i * 0.7, 2.4, -10), 0.035, trim);
  }
  if (s.id === 2) {
    for (const [x, z] of [
      [-8.3, -12.3],
      [-5.5, -13.3],
      [3.3, -13.3],
      [6.1, -12.3],
    ])
      house(x, z, 2.2, 1.2, 3, 2);
    for (const [x, z] of [
      [-14.2, -5.2],
      [11, -5.2],
      [-14.2, 4.8],
      [11, 4.8],
    ])
      booth(x, z, 2);
    for (let x of [-9, 9]) {
      cyl(x, 0, -10, 0.55, 4, trim, M.color, 8, 0.25);
      cyl(x, 3.7, -10, 0.7, 0.4, metal, M.metal, 12);
      for (let k = 0; k < 4; k++) {
        let a = (k * Math.PI) / 2;
        beam(V(x, 3.9, -10), V(x + Math.cos(a) * 2, 3.9 + Math.sin(a) * 2, -10), 0.12, wood);
        box(x + Math.cos(a) * 1.1 - 0.15, 3, -10 + Math.sin(a) * 1.1, 0.3, 1.6, 0.15, glow, M.color);
      }
    }
    beam(V(-13, 0, -14), V(-13, 7, -14), 0.23, metal, M.metal);
    beam(V(-13, 7, -14), V(-13, 7, -5), 0.25, metal, M.metal);
    beam(V(-13, 7, -5), V(-13, 0, -5), 0.23, metal, M.metal);
    cyl(-12.8, 4, -9.5, 0.9, 1, metal, M.metal, 16, 0.8);
    for (let k = 0; k < 12; k++) {
      let a = (k * Math.PI) / 6;
      cyl(-12.8 + Math.cos(a), 4, -9.5 + Math.sin(a), 0.11, 0.6, trim, M.color, 6, 0.08);
    }
  }
  if (s.id === 3) {
    for (const [x, z] of [
      [-8.3, -12.3],
      [-5.5, -13.3],
      [3.3, -13.3],
      [6.1, -12.3],
    ])
      house(x, z, 2.2, 1.2, 3, 2);
    for (const [x, z] of [
      [-14.2, -5.2],
      [11, -5.2],
      [-14.2, 4.8],
      [11, 4.8],
    ])
      booth(x, z, 1);
    for (const x of [-8, 8]) {
      cyl(x, 0, -12, 0.95, 7.8, metal, M.metal, 16, 0.6);
      cyl(x - 0.1, 7.8, -12, 0.72, 0.45, trim, M.color, 12, 0.48);
      for (let y = 1; y < 7; y += 1.5) cyl(x, y, -12, 1.02, 0.13, metal, M.metal, 16, 1.02);
    }
    for (const x of [-10, 10]) {
      beam(V(x, 0, -12), V(x, 5, -12), 0.14, metal, M.metal);
      for (let y = 1; y < 5; y += 1.3) cyl(x, y, -12, 0.45, 0.12, trim, M.color, 10, 0.45);
    }
    cyl(-8, 7.8, -12, 0.24, 0.7, glow, M.color, 10, 0.4);
    cyl(8, 7.8, -12, 0.24, 0.7, glow, M.color, 10, 0.4);
  }
  if (s.id === 4) {
    house(-7, -12, 1.8, 1.2, 3.4, 2);
    house(7, -12, 1.8, 1.2, 3.4, 2);
    house(-11, -8, 1.6, 1.2, 2, 1);
    house(10, -8, 1.6, 1.2, 2, 1);
    for (const [x, z] of [
      [-14.2, -5.2],
      [11, -5.2],
      [-14.2, 4.8],
      [11, 4.8],
    ])
      booth(x, z, 2);
    cyl(5.5, 0, -12.6, 1.4, 5.7, stone, M.color, 16, 1.2);
    cyl(5.5, 5.7, -12.6, 1.55, 0.5, trim, M.color, 16, 1.4);
    cyl(5.5, 6.2, -12.6, 1.05, 2.2, metal, M.metal, 16, 0.9);
    cyl(5.5, 8.4, -12.6, 0.48, 0.3, glow, M.color, 12, 0.4);
    for (let k = 0; k < 8; k++) {
      let a = (k * Math.PI) / 4;
      beam(
        V(5.5 + Math.cos(a) * 1.4, 0, -12.6 + Math.sin(a) * 1.4),
        V(5.5 + Math.cos(a) * 1.4, 5.7, -12.6 + Math.sin(a) * 1.4),
        0.1,
        trim,
      );
    }
    for (let x of [-12, 12]) {
      cyl(x, 0, -7, 0.2, 9, metal, M.metal, 10, 0.2);
      box(x - 0.75, 4, -7.8, 1.5, 0.22, 1.6, glow, M.color);
      beam(V(x, 0, -7), V(x, 9, -7), 0.12, trim);
    }
  }
  // Distinctive lanterns mark the occupied ring without claiming the commons.
  for (let k = 0; k < 12; k++) {
    let a = ((k + 0.5) * Math.PI) / 6;
    if (Math.min(Math.abs(Math.sin(a)), Math.abs(Math.cos(a))) < 0.19) continue;
    let x = Math.cos(a) * 13.2,
      z = Math.sin(a) * 13.2;
    cyl(x, 0, z, 0.13, 2.2, wood);
    lamp(x,2.15,z,.91);
  }
  // Lashed ring beam and compression struts land on the actual load-bearing tips.
  for(let k=0;k<36;k++){
    const ring=(j,r,h)=>V(r*Math.cos(j*Math.PI/18),h,r*Math.sin(j*Math.PI/18));
    q(ring(k,16,0),ring(k+1,16,0),ring(k+1,16,-.64),ring(k,16,-.64),wood,M.wood);
    t(ring(k,16,-.64),ring(k+1,16,-.64),V(0,-.64,0),trim,M.wood);
    beam(ring(k,16,-.19),ring(k+1,16,-.19),.092,glow,M.color,4);
    if(k%3===0)beam(ring(k,16,-.63),V(0,-.73,0),.24,wood,M.wood,5);
  }
  // The circular quay is carried on an octagonal sling. Root tendons braid
  // into the keel, and fabric windbreaks shelter the underside of the piers.
  const ring=(i,r,h)=>V(Math.cos(i*Math.PI/4)*r,h,Math.sin(i*Math.PI/4)*r);
  for(let i=0;i<8;i++){
    const base=ring(i+.5,8.9,-5.2);
    beam(base,ring(i+1.5,8.9,-5.2),.36,wood,M.wood,6);
    beam(ring(i+.5,14.6,-.42),base,.48,wood,M.wood,6);
    beam(ring(i+1.5,14.6,-.42),base,.32,trim,M.wood,5);
    for(const side of [-1,1]){
      const tendon=j=>ring(i+.5+side*.055*Math.cos(j*2),14.6-j*2.25,
        -.78-5.6*Math.sin(j*.5)+side*.45*Math.sin(j*2));
      for(let j=0;j<6;j++)beam(tendon(j),tendon(j+1),.56+.15*Math.sin(j),side<0?wood:stone,M.wood,6);
    }
    for(let j=0;j<4;j++){
      const point=(u,d)=>ring(i+.18+.16*u,15.93-d*.71,-.4-d*(1.48+1.37*Math.sin(u*.78)));
      q(point(j,0),point(j+1,0),point(j+1,1),point(j,1),j%3?dye:ivory);
      const vine=n=>ring(i+.12+j*.23+.018*Math.sin(n+i),15.99+.23*Math.sin(n*.87+j),-.22-n*(.69+.39*Math.cos(i+j*7)));
      for(let n=0;n<6;n++){
        const a=vine(n),b=vine(n+1);
        for(const side of [-1,1]){
          const tip=[a[0]+side*.76*Math.sin(i+n),a[1]-.78,a[2]+side*.81*Math.cos(i+n)];
          const mid=[a[0]+side*.46*Math.sin(i+n)-.19,a[1]-.19,a[2]+side*.43*Math.cos(i+n)+.23];
          t(a,b,mid,[.16,.34,.19]);t(mid,b,tip,[.29,.48,.17]);
        }
      }
    }
  }
  for(const side of [-1,1]){
    const anchor=V(side*8.8,-7.62,9.7);
    beam(anchor,V(side*8,-.41,11),.72,wood,M.wood,7);
    beam(anchor,V(side*3.4,-5.2,8.22),.53,wood,M.wood,7);
    for(let k=0;k<3;k++)cyl(side*8.8,-7.87+k*.21,9.7,.81,.12,trim,M.wood,7);
  }
  const limbs=makeSkeleton([s],3).wood.filter(v=>v.id.startsWith('deck-buttress'));
  for(const limb of limbs){
    const [a,h,b]=limb.path.at(-1),x=a-X,z=b-Z;
    cyl(x,h-Y,z,.48,Y-h-.38,wood,M.wood,7,.71);
    beam([a,h,b],V(x*.37,-.65,z*.37),.34,wood);
    for(let j=0;j<3;j++)cyl(x,h-Y+.11*j,z,.59+.036*j,.08,trim,M.color,7);
  }
  // Hanging line pennants in each guild's colours; open span above player height.
  const fabric=[[.82,.25,.09],[.27,.69,.31],[.94,.55,.08],[.08,.61,.65],[.40,.41,.72]][s.id];
  for(const side of [-1,1]){
    const x=side*3.4;
    cyl(x,0,-12.55,.105,5.2,wood,M.wood,6);
    cyl(x,5.17,-12.55,.24,.47,glow,M.metal,6,.01);
    const line=i=>V(side*(3.4+i),5.14-.91*Math.sin(i*Math.PI/7),-12.55+i*.68);
    for(let j=0;j<7;j++){
      beam(line(j),line(j+1),.031,trim,M.wood,3);
      const tip=line(j+.5);tip[1]-=j%2?.72:1.15;
      t(line(j),line(j+1),tip,j%2?[.99,.86,.56]:fabric);
    }
  }
  if(s.id===0){
    const p=(v,w,h)=>[X-v,repairWalk(s,X-v,Z-6)-.01+h,Z-6+w];
    for(let j=0;j<17;j++){
      const u=13.8+j*.6,v=u+.6;
      q(p(u,-1.6,.02),p(u,1.6,.02),p(v,1.6,.02),p(v,-1.6,.02),j%3?wood:trim,M.wood);
      for(const side of [-1.49,1.49]){
        beam(p(u,side,-.14),p(v,side,-.14),.165,wood,M.wood,4);
        beam(p(u,side,.85),p(v,side,.85),.045,trim,M.color,4);
        if(j%4===0){
          beam(p(u,side,-.18),p(u,side,1),.084,wood);
          if(j<12)cyl(-u,p(u,side,1)[1]-Y,-6+side,.17,.23,glow,M.color,6);
        }
      }
    }
    for(const side of [-1.5,1.5])beam(p(22,side,0),V(-10,-.68,-6+side),.22,wood);
    for(let i=0;i<8;i++){
      const a=i*.65;
      cyl(-23+.48*Math.sin(a),-4.5,-6+.48*Math.cos(a),.12,.71+Math.cos(a)*.25,trim,M.wood,4,.16);
    }
    for(let j=0;j<3;j++)cyl(-23,-4.2+.085*j,-6,.56,.052,glow,M.color,10);
  }
  if (o.length / 30 > 15000) throw Error('triangle budget exceeded');
  return new Float32Array(o);
}
