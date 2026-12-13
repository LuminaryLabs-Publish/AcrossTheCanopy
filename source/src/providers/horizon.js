// Continuous angular forest. The last layer is sampled by direction, without a
// far plane. A periodic canopy field takes over below the horizon at every yaw.
const W = 4096,
  H = 1024;
const pack = (r, g, b) => 0xff000000 | (b << 16) | (g << 8) | r;
const mix = (a, b, t) => a.map((x, i) => Math.round(x + (b[i] - x) * t));
let sky, abyss;
function prepare() {
  sky = new Uint32Array(W * H);
  abyss = new Uint32Array(1024 * 1024);
  let seed = 41731;
  const rand = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  for (let y = 0; y < H; y++) {
    const h = y / H;
    const color =
      h < 0.5
        ? mix([48, 118, 145], [255, 237, 185], Math.pow(h * 2, 2))
        : mix([234, 226, 177], [22, 65, 76], Math.min(1, (h - 0.5) * 4));
    sky.fill(pack(...color), y * W, (y + 1) * W);
  }
  for (let layer = 0; layer < 7; layer++) {
    const tone = mix([173, 191, 167], [35, 82, 79], layer / 6);
    const base = 480 + layer * 28;
    for (let t = 0; t < 550 - layer * 45; t++) {
      const x = Math.floor(rand() * W);
      const y = Math.floor(
        base +
          20 * Math.sin((6 * Math.PI * x) / W + layer) +
          14 * Math.sin((32 * Math.PI * x) / W) +
          rand() * 42,
      );
      const r = 6 + Math.floor((6 + layer * 6) * rand());
      const ink = pack(...tone.map((v) => v + Math.floor(rand() * 14)));
      for (let j = 0; j < 6; j++) {
        const cx = x + Math.round((rand() - 0.5) * r * 2),
          cy = y + Math.round(rand() * r * 0.6);
        for (let i = -r; i <= r; i++) {
          const reach = Math.floor(Math.sqrt(r * r - i * i) * 0.53 + rand() * 3);
          const col = (cx + i) & (W - 1);
          for (let k = cy - reach; k <= cy + reach; k++) sky[k * W + col] = ink;
        }
      }
      for (let i = -r >> 3; i <= r >> 3; i++)
        for (let k = y; k < y + 100; k++) sky[k * W + ((x + i) & (W - 1))] = ink;
    }
  }
  abyss.fill(pack(16, 46, 58));
  for (let i = 0; i < 5200; i++) {
    const x = (rand() * 1024) | 0,
      y = (rand() * 1024) | 0,
      r = 4 + ((rand() * 24) | 0);
    const color = (12 + rand() * 19) | 0;
    for (let a = -r; a <= r; a++) {
      const dy = Math.floor(Math.sqrt(r * r - a * a) * 0.8);
      for (let j = -dy; j <= dy; j++) {
        const v = color + (((dy - j) * 0.36) | 0);
        abyss[((y + j) & 1023) * 1024 + ((x + a) & 1023)] = pack(v, v + 28, v + 38);
      }
    }
  }
}
export function fillHorizon({ pixels, width, height }, camera, { forward, right, up }) {
  if (!sky) prepare();
  const f = (2 * Math.tan((camera.fov * Math.PI) / 360)) / height;
  const [px, py, pz] = camera.position;
  // Quantize the basis at machine noise so +pi and -pi select identical texels.
  const stable = (v) => v.map((n) => Math.round(n * 1e12) / 1e12);
  forward = stable(forward);
  right = stable(right);
  up = stable(up);
  const stride = width * 4;
  for (let j = 0; j < height; j++) {
    const v = (height / 2 - j - 0.5) * f;
    const ax = forward[0] + up[0] * v,
      ay = forward[1] + up[1] * v,
      az = forward[2] + up[2] * v;
    for (let i = 0, k = j * stride; i < width; i++, k += 4) {
      if (pixels[k + 3] !== 0) continue;
      const u = (i + 0.5 - width / 2) * f;
      const x = ax + right[0] * u,
        z = az + right[2] * u;
      const h = ay / Math.sqrt(1 + u * u + v * v);
      // Two receding, independently parallaxed crown layers share no terminal plane.
      let field = 0;
      if (h < -0.32) {
        const near = (210 + py) / ay,
          far = (540 + py) / ay;
        const a = abyss[((Math.floor(pz - z * near) & 1023) << 10) + (Math.floor(px - x * near) & 1023)];
        const b = abyss[((Math.floor(pz - z * far) & 1023) << 10) + (Math.floor(px - x * far) & 1023)];
        field = (a & 255) > 28 ? a : ((b & 0xfefefe) >>> 1) + 0x130e05;
      }
      const t = Math.min(1, Math.max(0, (-h - 0.32) * 6));
      const col =
        t === 1
          ? field
          : sky[
              (Math.min(1023, Math.max(0, Math.floor(512 - h * 512 + (py - 70) * 0.48))) << 12) +
                (Math.floor((Math.atan2(x, -z) * W) / (Math.PI * 2)) & 4095)
            ];
      for (let a = 0; a < 3; a++)
        pixels[k + a] = ((col >>> (a * 8)) & 255) * (1 - t) + ((field >>> (a * 8)) & 255) * t;
      pixels[k + 3] = 255;
    }
  }
}
