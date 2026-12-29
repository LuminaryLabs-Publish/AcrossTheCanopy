// Village finish recipes use the forest program's wood, textile, hammered metal
// and unlit lantern surfaces. Coordinates are always site-relative metres.
export const tau = Math.PI * 2;
export const { sin, cos } = Math;
export const tint = (hex, surface = 8) => [
  (hex >> 16) / 255,
  ((hex >> 8) & 255) / 255,
  surface,
  (hex & 255) / 255,
];
export const oak = tint(0x905639, 7),
  cedar = tint(0xb87847, 7),
  ink = tint(0x482d28, 7),
  hemp = tint(0xe5b575,16),
  brass = tint(0xf4b452, 9),
  bronze = tint(0x83502e, 9),
  iron = tint(0x33414a, 9),
  paper = tint(0xffe0a0),
  ember = tint(0xffb241, 11),
  glow = tint(0xffed9c, 11),
  jade = tint(0x2a7971),
  red = tint(0xe2522f);
export const mix = (a, b, u) => [
  a[0] + (b[0] - a[0]) * u,
  a[1] + (b[1] - a[1]) * u,
  a[2] + (b[2] - a[2]) * u,
];
export const circle = (r, y, a, x = 0, z = 0) => [x + r * sin(a), y, z + r * cos(a)];

export class Joinery {
  constructor(capacity = 500) {
    this.data = new Float32Array(30 * capacity);
    this.used = 0;
  }
  reserve(count) {
    if (this.used + count <= this.data.length) return;
    const copy = new Float32Array(Math.max(this.used + count, this.data.length * 2));
    copy.set(this.data);
    this.data = copy;
  }
  finish() {
    return this.data.slice(0, this.used);
  }
  tri(a, b, c, paint) {
    this.triangle(a[0],a[1],a[2],b[0],b[1],b[2],c[0],c[1],c[2],paint);
  }
  // Particle emitters already have scalar coordinates and can skip building
  // three temporary point arrays per triangle.
  triangle(ax,ay,az,bx,by,bz,cx,cy,cz,paint) {
    const x=bx-ax,y=by-ay,z=bz-az,i=cx-ax,j=cy-ay,k=cz-az;
    const nx = y * k - z * j,
      ny = z * i - x * k,
      nz = x * j - y * i;
    const len = Math.sqrt(nx * nx + ny * ny + nz * nz);
    if (len < 1e-9) return;
    this.reserve(30);
    const out = this.data;
    let p = this.used;
    for(let n=0;n<3;n++){
      out[p++] = n===0?ax:n===1?bx:cx;
      out[p++] = n===0?ay:n===1?by:cy;
      out[p++] = n===0?az:n===1?bz:cz;
      out[p++] = nx / len;
      out[p++] = ny / len;
      out[p++] = nz / len;
      out[p++] = paint[0];
      out[p++] = paint[1];
      out[p++] = paint[2];
      out[p++] = paint[3];
    }
    this.used = p;
  }
  quad(a, b, c, d, paint) {
    this.tri(a, b, c, paint);
    this.tri(a, c, d, paint);
  }
  // Oriented tapered rail. Hide both ends at joinery, cap exposed ends.
  rod(a, b, r, paint = oak, n = 5, end = r, caps = false) {
    const dx = b[0] - a[0],
      dy = b[1] - a[1],
      dz = b[2] - a[2];
    const l = Math.sqrt(dx * dx + dy * dy + dz * dz);
    if (!l) return;
    const h = Math.sqrt(dx * dx + dz * dz),
      ux = h ? dz / h : 1,
      uz = h ? -dx / h : 0;
    const vx = (dy * uz) / l,
      vy = (dz * ux - dx * uz) / l,
      vz = (-dy * ux) / l;
    let lo, hi;
    for (let s = 0; s <= n; s++) {
      const u = cos((s * tau) / n),
        v = sin((s * tau) / n);
      const x = ux * u + vx * v,
        y = vy * v,
        z = uz * u + vz * v;
      const p = [a[0] + x * r, a[1] + y * r, a[2] + z * r],
        q = [b[0] + x * end, b[1] + y * end, b[2] + z * end];
      if (s) {
        this.quad(lo, p, q, hi, paint);
        if (caps) {
          this.tri(a, p, lo, paint);
          this.tri(b, hi, q, paint);
        }
      }
      lo = p;
      hi = q;
    }
  }
  post(x, z, y, Y, r, paint = oak, n = 6, end = r, caps = false) {
    this.rod([x, y, z], [x, Y, z], r, paint, n, end, caps);
  }
  box(x, y, z, w, h, d, paint = oak) {
    const a = x - w / 2,
      b = x + w / 2,
      c = y - h / 2,
      f = y + h / 2,
      g = z - d / 2,
      k = z + d / 2;
    const p = [a, c, k],
      q = [b, c, k],
      r = [b, f, k],
      s = [a, f, k],
      t = [a, c, g],
      u = [b, c, g],
      v = [b, f, g],
      l = [a, f, g];
    this.quad(p, q, r, s, paint);
    this.quad(u, t, l, v, paint);
    this.quad(s, r, v, l, paint);
    this.quad(t, u, q, p, paint);
    this.quad(q, u, v, r, paint);
    this.quad(t, p, s, l, paint);
  }
  line(a, b, drop, r, paint = hemp, n = 6) {
    let prev = a;
    for (let i = 1; i <= n; i++) {
      const p = mix(a, b, i / n);
      p[1] -= ((4 * drop * i) / n) * (1 - i / n);
      this.rod(prev, p, r, paint, 3);
      prev = p;
    }
  }
}
