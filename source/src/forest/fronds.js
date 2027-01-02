// Four original 1024 px botanical cutouts in one mipmapped sheet. The bottom
// midpoint of each tile is the stem base. Use the same shapes at every scale.
export function frondMap(gl) {
  const atlas = document.createElement('canvas');
  atlas.width = atlas.height = 2048;
  const ctx = atlas.getContext('2d');
  let seed = 17431;
  const rand = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  const { sin, cos, PI } = Math;
  const line = (a, b, c, d, w, color) => {
    ctx.strokeStyle = color;
    ctx.lineWidth = w;
    ctx.beginPath();
    ctx.moveTo(a, b);
    ctx.lineTo(c, d);
    ctx.stroke();
  };
  function blade(x, y, a, l, w, hue, light) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(a);
    const c = (offset) => 'hsl(' + hue + ' 53% ' + (light + offset) + '%)';
    const g = ctx.createLinearGradient(0, -w, 0, w);
    g.addColorStop(0, c(-8));
    g.addColorStop(0.48, c(5));
    g.addColorStop(0.51, c(-5));
    g.addColorStop(1, c(13));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.bezierCurveTo(0.24 * l, -w, 0.63 * l, -w, l, 0.1 * w);
    ctx.bezierCurveTo(0.65 * l, 0.53 * w, 0.29 * l, 1.31 * w, 0, 0);
    ctx.fill();
    line(0, 0, l * 0.94, 0.065 * w, Math.max(1, 0.045 * w), c(16));
    if (w > 13)
      for (let n = 1; n <= 5; n++)
        for (const s of [-1, 1]) {
          const t = n / 7;
          line(l * t, 0, l * (t + 0.14), s * w * 0.55 * sin(t * PI), 1, c(9));
        }
    ctx.restore();
  }
  for (let tile = 0; tile < 4; tile++) {
    ctx.save();
    ctx.translate((tile % 2) * 1024 + 512, Math.floor(tile / 2) * 1024 + 14);
    ctx.beginPath();
    ctx.rect(-504, -8, 1008, 1009);
    ctx.clip();
    // Keep the outer leaves away from tile edges, including the last mip
    // before the crown is replaced by a proxy. Ground all four stems at UV 0.
    ctx.translate(0,-13);
    ctx.scale([.94,.91,.57,.88][tile],.94);
    if (tile === 0)
      for (let k = -3; k < 4; k++) {
        const tall = 902 - Math.abs(k) * 108 + rand() * 49,
          spread = k * 121;
        let x = 0,
          y = 0;
        for (let n = 1; n <= 24; n++) {
          const t = n / 24,
            u = spread * t * (0.65 + 0.35 * t),
            v = tall * t * (1 + 0.043 * sin(t * PI));
          line(x, y, u, v, 10 - 7 * t, '#92b358');
          for (const s of [-1, 1]) {
            const l = (31 + 65 * sin(t * PI) ** 0.71) * (1.08 - 0.14 * rand()) * (1 - 0.48 * t ** 5);
            blade(
              u,
              v,
              1.57 - 0.18 * k + s * (1.21 - 0.73 * t),
              l,
              l * 0.203,
              76 + rand() * 35,
              26 + 19 * t + rand() * 8,
            );
          }
          x = u;
          y = v;
        }
      }
    if (tile === 1)
      for (let k = -4; k <= 4; k++) {
        let x = 0,
          y = 0;
        const length = 395 + rand() * 530;
        for (let n = 1; n <= 23; n++) {
          const t = n / 23,
            u = k * 89 * (1 - Math.exp(-5 * t)) + 33 * sin(11 * t + k) * t,
            v = t * length;
          line(x, y, u, v, 7 - t * 5, '#586c30');
          const l = (45 + rand() * 50) * (1 - 0.65 * t ** 3);
          blade(
            u,
            v,
            1.57 + (n % 2 ? 1 : -1) * (0.55 + rand() * 0.73),
            l,
            l * 0.49,
            79 + rand() * 52,
            27 + rand() * 20,
          );
          x = u;
          y = v;
        }
      }
    if (tile === 2)
      for (let k = 0; k < 17; k++) {
        const a = 0.3 + k * 0.15,
          l = 370 + rand() * 211 + sin(a) * 284;
        let x = 0,
          y = 0;
        for (let n = 1; n <= 9; n++) {
          const t = n / 9,
            u = l * cos(a) * t * 0.73,
            v = l * t * sin(a) + 63 * sin(PI * t);
          line(x, y, u, v, 15 - 12 * t, '#4b6030');
          for (const s of [-1, 1])
            blade(
              u,
              v,
              a + s * (0.53 + rand() * 0.57),
              55 + rand() * 87,
              23 + rand() * 21,
              85 + rand() * 50,
              21 + 16 * t + rand() * 13,
            );
          x = u;
          y = v;
        }
      }
    if (tile === 3)
      for (let n = 0; n < 68; n++) {
        // A tuft fans out of one bearing point rather than a wide strip.
        const x = (rand() - .5) * 16,
          y = rand() * 6,
          a = PI*.5 + (rand() - .5)*1.52,
          l = (0.44 + .56*rand()) * (940-430*Math.abs(cos(a)));
        const hue = 69 + rand() * 45,
          light = 20 + rand() * 19;
        blade(x, y, a, l, 5 + rand() * 14, hue, light);
        for (let j = 1; j < 8; j++)
          blade(
            x + (cos(a) * l * j) / 9,
            y + (sin(a) * l * j) / 9,
            a + (j % 2 ? 1 : -1) * 0.58,
            36 + rand() * 67,
            12,
            hue,
            light + j * 1.88,
          );
        if (rand() < 0.045) {
          ctx.fillStyle = '#f8cc76';
          ctx.beginPath();
          ctx.ellipse(x + cos(a) * l, y + sin(a) * l, 7, 17, -a, 0, PI * 2);
          ctx.fill();
        }
      }
    ctx.restore();
  }
  const map = gl.createTexture();
  gl.activeTexture(gl.TEXTURE10);
  gl.bindTexture(gl.TEXTURE_2D, map);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, atlas);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  gl.generateMipmap(gl.TEXTURE_2D);
  return map;
}
