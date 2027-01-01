import {horizonGLSL} from '../providers/sky-cache.js';
import {sunlightGLSL, upperSky} from './solar.js';
export const screen = `#version 300 es
out vec2 p;
void main(){
 p=vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.);
 gl_Position=vec4(p,1.,1.);
}`;
export const sky = `#version 300 es
precision highp float;
in vec2 p;
uniform float elevation;uniform mat3 basis; uniform sampler2D grove;
out vec4 color;
${sunlightGLSL}
${upperSky}
${horizonGLSL}
void main(){
 vec3 ray=normalize(basis*vec3(p,1.));
 if(atmosphere.x>=0. && solarCenter.z>0.){color=vec4(distantWorld(heavens(ray),ray),1.);return;}
 float y=ray.y, sun=max(dot(ray,normalize(vec3(-.42,.82,.31))),0.);
 vec3 mist=vec3(.61,.74,.73);
 vec3 air=mix(mist,vec3(.34,.71,.88),smoothstep(.0,.85,y));
 air+=vec3(.34,.22,.1)*pow(sun,6.)+.7*pow(sun,260.);
 air+=vec3(.31,.19,.085)*exp(-abs(y-.16)*6.);
 air=mix(air,vec3(.052,.16,.18),smoothstep(.0,.88,-y));
 vec2 uv=vec2(.5+atan(ray.x,-ray.z)/6.283185,.5-.63662*y/max(.01,length(ray.xz)));
 vec4 groveColor=texture(grove,uv);
 air=mix(air,mix(groveColor.rgb,mist,.23+.33*smoothstep(.05,.35,abs(uv.y-.5))),groveColor.a*(1.-smoothstep(.28,.50,abs(uv.y-.5))));
 color=vec4(mix(vec3(.022,.093,.15)+.042*y,air,smoothstep(-110.,30.,elevation)),1.);
}`;

// Bake four silhouettes from the same seeded branch and foliage geometry.
export function bakeAtlas(trees) {
  const atlas = document.createElement('canvas');
  atlas.width = 1024;
  atlas.height = 512;
  const ctx = atlas.getContext('2d');
  trees.forEach(({ mesh }, index) => {
    const base = index * 256;
    ctx.save();
    ctx.beginPath();
    ctx.rect(base, 0, 256, 512);
    ctx.clip();
    const faces = [];
    for (let i = 0; i < mesh.length; i += 30) faces.push(i);
    faces.sort((a, b) => mesh[a + 2] - mesh[b + 2]);
    for (const i of faces) {
      if (mesh[i + 8] !== 0 || mesh[i + 1] < 0) continue;

      ctx.fillStyle = '#42392c';
      ctx.beginPath();
      for (let j = i; j < i + 30; j += 10) ctx.lineTo(base + 128 + mesh[j] * 388, 485 - mesh[j + 1] * 388);
      ctx.closePath();
      ctx.fill();
      ctx.lineWidth = 1;
      ctx.strokeStyle = ctx.fillStyle;
      ctx.stroke();
    }
    // Overlapping terminal sprays prevent a serrated polygon silhouette at distance.
    let state = index + 27;
    const rand = () => (state = (Math.imul(1664525, state) + 1013904223) >>> 0) / 4294967296;
    for (const leaf of trees[index].leaves) {
      const [x, y, z] = leaf.tip;
      for (let k = 0; k < 68; k++) {
        const a = rand() * 6.283,
          r = Math.sqrt(rand()),
          light = rand() * 26 + 55 * y + 28 * Math.sin(a) * r;
        ctx.fillStyle = 'rgb(' + (24 + light * 0.63) + ',' + (55 + light) + ',' + (42 + light * 0.4) + ')';
        ctx.beginPath();
        ctx.ellipse(
          base + 128 + 388 * (x + 0.128 * r * Math.cos(a)),
          485 - 388 * (y + 0.097 * r * Math.sin(a)),
          4 + rand() * 11,
          3 + rand() * 7,
          rand(),
          0,
          Math.PI * 2,
        );
        ctx.fill();
      }
    }
    ctx.restore();
  });
  return atlas;
}
export const farVertex = `#version 300 es
precision highp float;
layout(location=0) in vec3 pos;
layout(location=4) in vec4 origin;
layout(location=5) in vec2 param;
uniform vec3 eye;
uniform mat4 vp;
out vec2 tex; out vec3 mist;
void main(){
 vec2 axis=normalize(vec2(eye.z-origin.z,origin.x-eye.x));
 vec3 point=origin.xyz+origin.w*(vec3(axis.x,0.,axis.y)*(pos.x-.5)*.224+vec3(0.,1.25-pos.y*1.32,0.));
 gl_Position=vp*vec4(point,1.);
 tex=vec2((pos.x+floor(fract(param.x)*4.))*.25,pos.y);
 mist=vec3(smoothstep(65.,600.,distance(eye,point)),smoothstep(-25.,50.,point.y),param.y);
}`;
export const farFragment = `#version 300 es
precision highp float;
uniform sampler2D atlas;
in vec2 tex;in vec3 mist;out vec4 color;
void main(){
 vec4 a=texture(atlas,tex);
 if(a.a<.37||tex.y<.025||tex.y>.94)discard;
 vec3 foliage=(a.rgb/a.a)*vec3(.88,.78,1.04)*(.76+.37*mist.z);
 vec3 fog=vec3(.61,.74,.73);
 vec3 tree=mix(foliage,fog,.23+.77*mist.x);
 color=vec4(mix(vec3(.14,.32,.34),tree,mist.y),1.);
}`;

// A cylindrical atlas amortizes far-tree alpha overdraw across camera turns.
// Rebuild on crossing a streaming boundary. The texture wraps through north.
export function horizon(cells, eye, atlas) {
  const out = document.createElement('canvas');
  const w = (out.width = 3072),
    h = (out.height = 768),
    ctx = out.getContext('2d');
  out.population = 0;
  out.bins = new Uint32Array(360);
  const bands = Array.from({ length: 64 }, () => []);
  for (const cell of cells)
    for (const t of cell.trees) {
      const dx = t.x - eye[0],
        dz = t.z - eye[2],
        d = Math.hypot(dx, dz);
      if (d < 170 || d > 900) continue;
      out.population++;
      out.bins[Math.floor((Math.atan2(dx, -dz) / Math.PI + 1) * 180) % 360]++;
      bands[Math.floor(d / 16)].push({ t, d, dx, dz });
    }
  const scale = w / (Math.PI * 2);
  for (let k = 63; k >= 0; k--) {
    for (const { t, d, dx, dz } of bands[k]) {
      const size = (scale * t.height) / d;
      const x = w * 0.5 + scale * Math.atan2(dx, -dz) - size * 0.112;
      const y = h * 0.5 - (scale * (t.y + 1.25 * t.height - eye[1])) / d;
      ctx.drawImage(atlas, (t.variant % 4) * 256, 0, 256, 512, x, y, size * 0.224, size * 1.32);
      if (x < 0 || x + size * 0.224 > w)
        ctx.drawImage(
          atlas,
          (t.variant % 4) * 256,
          0,
          256,
          512,
          x + (x < 0 ? w : -w),
          y,
          size * 0.224,
          size * 1.32,
        );
    }
    if (bands[k].length) {
      ctx.globalCompositeOperation = 'source-atop';
      ctx.fillStyle = 'rgba(155,189,186,.055)';
      ctx.fillRect(0, 0, w, h);
      ctx.globalCompositeOperation = 'source-over';
    }
  }
  return out;
}

// Bake a single sunlit spray with cutout edges. Each card is rooted at a branch tip.
export function sprayTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const ctx = c.getContext('2d');
  let s = 182;
  const rand = () => (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296;
  const groups = Array.from({ length: 64 }, () => {
    const a = rand() * 6.283,
      r = Math.sqrt(rand());
    return [128 + Math.cos(a) * 95 * r, 129 + Math.sin(a) * 85 * r];
  }).sort((a, b) => b[1] - a[1]);
  for (const [x, y] of groups) {
    const base = rand() * 0.34 + (200 - y) * 0.003;
    for (let i = 0; i < 80; i++) {
      const t = rand() * 6.283,
        r = Math.sqrt(rand()),
        dx = 25 * Math.cos(t) * r,
        dy = 19 * Math.sin(t) * r;
      const f = Math.min(1, base + 0.12 * rand() - 0.015 * dy);
      ctx.fillStyle =
        'rgb(' +
        Math.floor(14 + 144 * f * f) +
        ',' +
        Math.floor(51 + 117 * f) +
        ',' +
        Math.floor(45 + 31 * f) +
        ')';
      ctx.beginPath();
      ctx.ellipse(x + dx, y + dy, 4 + rand() * 6, 1.7 + rand() * 3, t * 0.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  return c;
}
