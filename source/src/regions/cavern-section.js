import { forestField, boughs, vaultY } from './caverns.js';

// Fixed world-space section through the primary chamber with the pilot
// projected onto it. The background is evaluated once on first inspection.
export function inspector(config, ui) {
  const canvas = document.createElement('canvas');
  canvas.width = 760;
  canvas.height = 410;
  canvas.style.cssText =
    'position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);width:min(82vw,760px);max-height:70vh;border:1px solid #ccb678;border-radius:12px;pointer-events:none';
  canvas.hidden = true;
  ui.append(canvas);
  const ctx = canvas.getContext('2d');
  const { sample, gradient } = forestField(config.seed);
  let bg;
  const X = (z) => 380 - z * 0.072,
    Y = (y) => 208 - (y - vaultY) * 0.072;
  function draw() {
    ctx.fillStyle = '#0b2529';
    ctx.fillRect(0, 0, 760, 410);
    for (let i = 20; i < 740; i += 4)
      for (let j = 43; j < 367; j += 4) {
        const z = (380 - i) / 0.072,
          y = vaultY + (208 - j) / 0.072;
        const { open, density } = sample(0, y, z);
        ctx.fillStyle =
          Math.abs(open) < 28
            ? '#e7c777'
            : open > 0
              ? '#174c5c'
              : 'rgb(' + (22 + 86 * density) + ',' + (51 + 95 * density) + ',' + (49 + 31 * density) + ')';
        ctx.fillRect(i, j, 4, 4);
        if (i % 24 === 20 && j % 24 === 19 && open < 0) {
          const [, v, w] = gradient(0, y, z);
          const t = 10 / (Math.hypot(v, w) || 1);
          ctx.strokeStyle = '#c2e7bd';
          ctx.beginPath();
          ctx.moveTo(i, j);
          ctx.lineTo(i + t * w, j + t * v);
          ctx.stroke();
        }
      }
    for (const group of boughs(config).groups)
      for (const { path } of group.paths)
        for (const [x, y, z, r] of path)
          if (Math.abs(x) < r) {
            ctx.fillStyle = '#785437';
            ctx.beginPath();
            ctx.arc(X(z), Y(y), 0.072 * Math.sqrt(r * r - x * x), 0, 7);
            ctx.fill();
          }
    ctx.font = 'bold 17px system-ui';
    ctx.fillStyle = '#fff1d0';
    ctx.fillText('UNDERBOUGH   /   North–south section     ·     x = 0 m', 20, 29);
    ctx.font = '14px system-ui';
    ctx.fillText(
      'S     10 km      ·      Forest density & gradient      ·      Airway boundary      ·      Pilot projection                 N',
      20,
      393,
    );
    bg = ctx.getImageData(0, 0, 760, 410);
  }
  return {
    toggle() {
      canvas.hidden = !canvas.hidden;
    },
    update(p) {
      if (canvas.hidden) return;
      if (!bg) draw();
      ctx.putImageData(bg, 0, 0);
      ctx.fillStyle = '#ffaf55';
      ctx.beginPath();
      ctx.arc(X(p.z), Y(p.y), 6, 0, 7);
      ctx.fill();
      ctx.fillStyle = 'white';
      ctx.fillText(Math.round(96 - p.y) + ' m down', X(p.z) + 12, Y(p.y) + 4);
    },
  };
}
