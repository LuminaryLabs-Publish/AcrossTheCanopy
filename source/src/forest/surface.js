// Forest surface pipeline. Geometry is supplied in metres; tree vertices use
// a unit-height template and are scaled/turned by the per-instance attributes.
// Textures are deterministic, periodic 1024² RGBA fields generated at startup.

export const vertex = `#version 300 es
precision highp float;
layout(location=0) in vec3 position;
layout(location=1) in vec3 normal;
layout(location=2) in vec2 uv;
layout(location=3) in vec2 materialShade;
layout(location=4) in vec4 originHeight;
layout(location=5) in vec2 yawTint;
uniform mat4 vp; uniform vec3 eye;
uniform float time;
out vec3 vWorld;
out vec3 vNormal;
out vec2 vUv;
flat out float vMaterial;
out float vShade;
out float vTint;
out float vHeight;
void main(){
  float matId=materialShade.x;
  vec3 p=position;
  float isTree=step(1.01,originHeight.w);
  p*=max(originHeight.w,0.0001);
  float foliage=max(max(step(0.5,matId)*step(matId,1.5),step(3.5,matId)*step(matId,5.5)),0.0);
  float branchMotion=step(0.0,matId)*step(matId,0.5)*.16;
  float phase=dot(originHeight.xyz,vec3(.071,.113,.053));
  float normalizedY=clamp(position.y,0.0,1.0);
  float sway=sin(time*1.13+phase+normalizedY*4.1)*.0022*originHeight.w*normalizedY*normalizedY*max(foliage,branchMotion)*isTree;
  if(matId==1. && isTree==0.) {
    // An anchored blade root (uv.y=0) and fluttering tip.
    sway+=(.052+.055*smoothstep(30.,140.,p.y))*uv.y*uv.y*sin(time*(1.42+.007*p.y)+p.x*.72+p.y*.57+p.z*.3);
  }
  p.x+=sway;
  float c=cos(yawTint.x),s=sin(yawTint.x);
  vec3 local=vec3(c*p.x+s*p.z,p.y,-s*p.x+c*p.z);
  vec3 world=local+originHeight.xyz;
  vec3 n=vec3(c*normal.x+s*normal.z,normal.y,-s*normal.x+c*normal.z);
  if(matId==5.){
    vec3 axis=normalize(vec3(eye.z-world.z,0.,world.x-eye.x));
    world+=(axis*(uv.x-.5)*2.0+vec3(0.,(.5-uv.y)*2.55,0.))*materialShade.y*originHeight.w;
  }
  vWorld=world; vNormal=normalize(mix(normal,n,isTree)); vUv=uv;
  vMaterial=matId; vShade=materialShade.y; vTint=yawTint.y; vHeight=p.y;
  gl_Position=vp*vec4(world,1.0);
}`;

export const fragment = `#version 300 es
precision highp float;
in vec3 vWorld; in vec3 vNormal; in vec2 vUv;
flat in float vMaterial; in float vShade; in float vTint; in float vHeight;
uniform sampler2D spray; uniform sampler2D barkMap; uniform sampler2D barkNormal;
uniform sampler2D leafMap; uniform sampler2D leafNormal;
uniform vec3 eye; uniform float time; uniform vec3 rider;
out vec4 outColor;
vec3 srgbToLinear(vec3 c){return mix(c/12.92,pow((c+.055)/1.055,vec3(2.4)),step(vec3(.04045),c));}
vec3 linearToSrgb(vec3 c){c=max(c,vec3(0.0));return mix(c*12.92,1.055*pow(c,vec3(1.0/2.4))-.055,step(vec3(.0031308),c));}
float fogAmount(vec3 p){float distanceFog=.78*smoothstep(20.0,245.0,length(p-eye))+.22*smoothstep(225.0,660.0,length(p-eye));float depthFog=1.0-smoothstep(-30.0,22.0,p.y);return clamp(max(distanceFog,depthFog*.68),0.0,.92);}
void main(){
  float id=vMaterial;
  if(id==5.){
    vec4 a=texture(spray,vUv);
    if(a.a<.41)discard;
    vec3 lit=a.rgb*(.56+.38*vTint+.18*smoothstep(20.,105.,vWorld.y));
    outColor=vec4(mix(lit,vec3(.61,.74,.73),fogAmount(vWorld)*.85),1.);return;
  }
  if(id>9.5){
    vec2 centre=64.*round((vWorld.xz+vec2(0.,8.))/64.)-vec2(0.,8.);
    vec2 p=vWorld.xz-centre;
    float r=length(p);
    float t=clamp((vWorld.y-38.)/88.,0.,1.);
    vec2 uv=vec2(p.x,p.y+.09*sin(.71*p.x+.39*p.y));
    vec2 board=uv*vec2(.235,2.35);
    board.x+=floor(board.y)*.43;
    vec2 edge=abs(fract(board)-.5);
    float joint=smoothstep(.465,.493,edge.y)+smoothstep(.491,.5,edge.x);
    float grain=texture(barkMap,uv.yx*vec2(.07,.023)).r;
    float variety=fract(sin(dot(floor(board),vec2(11.1,83.)))*581.2);
    vec3 wood=mix(vec3(.29,.132,.064),vec3(.45,.295,.144),t);
    wood*=.6+.24*variety+grain*1.95;
    wood*=1.-.55*clamp(joint,0.,1.);
    float ring=min(abs(r-5.),min(abs(r-5.30),abs(r-10.9)));
    float stripe=abs(min(abs(p.x),abs(p.y))-1.79);
    float line=1.-smoothstep(.026,.068,min(ring,stripe));
    wood=mix(wood,vec3(.81,.55,.19),line*.8);
    // Project local crown centres along the sun vector. Broad shade breaks into small gaps.
    float cover=max(1.-smoothstep(1.15,3.72,length(p-vec2(12.27,-9.93))),
                    1.-smoothstep(.72,3.25,length(p-vec2(-4.53,10.94))));
    cover=max(cover,1.-smoothstep(1.2,3.15,length(p-vec2(-8.,-10.))));
    cover=max(cover,1.-smoothstep(2.3,6.7,length(p-vec2(-6.32,1.32))));
    cover=max(cover,1.-smoothstep(1.68,5.8,length(p-vec2(13.16,1.43))));
    cover=max(cover,1.-smoothstep(2.15,6.84,length(p-vec2(-4.97,-15.4))));
    float upper=(1.-smoothstep(28.,54.,length(vWorld.xz+vec2(-.512,.378)*(150.-vWorld.y)-vec2(32.,-40.))));
    vec2 leafUv=p*.096+vec2(.008,.012)*sin(time*.47);
    float broken=smoothstep(.07,.155,texture(leafMap,leafUv).g);
    float shadow=clamp(cover*(.93-.68*broken)+upper*(.63-.4*broken),0.,1.);
    wood*=mix(vec3(1.07,1.01,.89),vec3(.23,.37,.45),shadow);
    float dapple=.85+.09*sin(1.1*p.x+sin(p.y*2.3)+time*.17)+.07*cos(p.y*1.87+.5*sin(p.x*4.));
    float shade=length((vWorld.xz-rider.xz-vec2(.14,-.08))*vec2(1.,1.45))+abs(vWorld.y-rider.y)*.18;
    shade=min(shade,min(length(p-vec2(-3.,-3.)),length(p-vec2(3.,-3.))));
    shade=min(shade,min(length(p-vec2(-7.,2.)),length(p-vec2(7.,4.))));
    shade=min(shade,length(p-vec2(-2.65,-8.)));
    shade=min(shade,min(length(p-vec2(-10.1,4.15)),length(p-vec2(10.5,3.75))));
    shade=min(shade,max(0.,length(p-vec2(-7.98,-7.63))-.22));
    shade=min(shade,max(0.,length(p-vec2(-9.4,-9.))-1.35));
    shade=min(shade,max(0.,length(p-vec2(7.65,-9.45))-.8));
    shade=min(shade,length(p-vec2(10.3,-8.25)));
    vec2 nail=vec2((edge.x-.476)*3.5,edge.y-.30);
    wood=mix(wood,vec3(.094,.053,.023),1.-smoothstep(.018,.046,length(nail)));
    wood*=dapple*(.3+.7*smoothstep(0.,.8,shade));
    outColor=vec4(linearToSrgb(mix(wood,vec3(.34,.51,.49),fogAmount(vWorld))),1.);
    return;
  }
  if(id>6.5){
    vec3 displayColor=srgbToLinear(vec3(vUv,clamp(vShade,0.0,1.0)));
    if(id>=7.5){
      vec3 n=normalize(vNormal),l=normalize(vec3(-.42,.82,.31));
      vec3 h=normalize(l+normalize(eye-vWorld));
      float ndl=max(0.,dot(n,l)),shine=pow(max(0.,dot(n,h)),48.);
      float metal=step(8.5,id);
      if(dot(n,eye-vWorld)<0.)n=-n;
      vec3 radiance=displayColor*(vec3(.51,.56,.58)+vec3(1.,.9,.64)*ndl)
        +shine*mix(vec3(.05),displayColor*1.25,metal);
      outColor=vec4(linearToSrgb(mix(radiance,vec3(.34,.51,.49),fogAmount(vWorld))),1.);
      return;
    }
    vec3 n=normalize(vNormal), l=normalize(vec3(-.42,.82,.31));
    if(dot(n,eye-vWorld)<0.)n=-n;
    float d=max(dot(n,l),0.0);
    vec3 lit=displayColor*(vec3(.24,.36,.36)+vec3(1.18,.91,.58)*d);
    if(d>.70){
      vec2 board=vec2(vWorld.x*.20,vWorld.z*1.12);
      float seam=smoothstep(.0,.044,abs(fract(board.y)-.5));
      float streak=sin(board.y*96.+2.*sin(board.x*4.))*0.025;
      float shadow=.78+.12*sin(vWorld.x*.8+sin(vWorld.z))+.09*cos(vWorld.z*1.7+sin(vWorld.x));
      lit*=shadow*(.46+.54*seam+streak+.11*fract(sin(floor(board.y+.5))*178.));
    }
    float fog=fogAmount(vWorld);
    vec3 fogColor=vec3(.34,.51,.49);
    outColor=vec4(linearToSrgb(mix(lit,fogColor,fog)),1.0);return;
  }
  bool leafy=(id>0.5&&id<1.5)||(id>3.5&&id<5.5);
  vec2 texUv=vUv;
  if(id>1.5&&id<3.5) texUv*=vec2(1.4,2.2);
  vec4 texel=leafy?texture(leafMap,texUv):texture(barkMap,texUv);
  vec3 geometric=normalize(vNormal);
  if(id>4.5){
    vec3 coarse=texel.rgb*(.30+.46*max(dot(geometric,normalize(vec3(-.42,.82,.31))),0.0));
    float fog=fogAmount(vWorld);
    outColor=vec4(linearToSrgb(mix(coarse,vec3(.34,.51,.49),fog)),1.0);return;
  }
  if(leafy&&!gl_FrontFacing)geometric=-geometric;
  // A subtle tangent-space normal approximation keeps grooves readable without
  // requiring tangent attributes in the compact tree vertex format.
  vec3 detailN=geometric;
  float textureAO=1.0;
  if(id<5.5){vec4 normalTex=leafy?texture(leafNormal,texUv):texture(barkNormal,texUv);vec3 mapN=normalTex.xyz*2.0-1.0;detailN=normalize(geometric+vec3(mapN.x*.32,mapN.y*.18,mapN.z*.12));textureAO=normalTex.a;}
  float moss=step(1.5,id)*step(id,2.5);
  float vine=step(2.5,id)*step(id,3.5);
  // SRGB8_ALPHA8 sampling already decodes albedo to linear space.
  vec3 base=texel.rgb;
  base=mix(base,base*vec3(.38,1.16,.64),moss*.72);
  base=mix(base,base*vec3(.55,1.02,.50),vine*.76);
  // Cool waxy lower leaves give way to ochre, drier shoots at the crown.
  float exposure=smoothstep(35.,143.,vWorld.y+.8*sin(vWorld.z));
  float damp=(1.-exposure)*(.55+.45*textureAO);
  if(leafy) base*=mix(vec3(.57,1.1,.88),vec3(1.65,1.06,.53), exposure);
  else if(id<.5) base=mix(base,base*vec3(.56,1.29,.61),
    damp*smoothstep(.16,.92,geometric.y)*(.5+.5*sin(vWorld.x*2.+vWorld.z)));
  float tint=1.0+(vTint-.5)*.22;
  base*=tint*(.70+.30*clamp(vShade,0.0,1.0));
  vec3 L=normalize(vec3(-.42,.82,.31));
  float ndl=max(dot(detailN,L),0.0);
  float backlight=leafy?pow(max(dot(-geometric,L),0.0),2.0)*.25:0.0;
  vec3 V=normalize(eye-vWorld),H=normalize(L+V);
  float roughness=leafy?mix(.76,.39,damp):mix(.9,.69,damp),alpha=roughness*roughness,alpha2=alpha*alpha;
  float nh=max(dot(detailN,H),0.0),nv=max(dot(detailN,V),.001);
  float denom=nh*nh*(alpha2-1.0)+1.0;
  float D=alpha2/(3.14159265*denom*denom+.0001);
  float k=(roughness+1.0)*(roughness+1.0)/8.0;
  float G=(ndl/(ndl*(1.0-k)+k))*(nv/(nv*(1.0-k)+k));
  vec3 F0=leafy?vec3(.045,.055,.035):vec3(.035);
  vec3 F=F0+(1.0-F0)*pow(1.0-max(dot(H,V),0.0),5.0);
  vec3 spec=D*G*F/max(4.0*ndl*nv,.001);
  vec3 ambient=vec3(.12,.25,.21)*textureAO*clamp(vShade,.25,1.0);
  vec3 sun=vec3(1.0,.68,.35)*(0.40+0.78*ndl);
  vec3 color=base*(ambient+sun+vec3(.13,.22,.20)*backlight)+spec*vec3(1.0,.72,.48)*ndl*.35;
  // Painterly edge glints retain a luminous canopy without metallic sheen.
  float rim=pow(1.0-max(dot(normalize(eye-vWorld),geometric),0.0),3.0);
  color+=vec3(1.0,.57,.24)*rim*(leafy?.16:.055);
  float fog=fogAmount(vWorld);
  vec3 fogColor=vec3(.34,.51,.49);
  color=mix(color,fogColor,clamp(fog,0.0,.88));
  outColor=vec4(linearToSrgb(color),1.0);
}`;

function hash(x, y, seed = 0) {
  let n = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(seed | 0, 1442695041);
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}
const clamp = (v, a = 0, b = 255) => Math.max(a, Math.min(b, v));
export function makeTextureData(kind, size = 1024) {
  if (!Number.isInteger(size) || size < 8 || size > 4096)
    throw new RangeError('texture size must be an integer from 8 to 4096');
  const data = new Uint8Array(size * size * 4);
  const period = size;
  // Periodic analytic fields have exact matching opposite edges, so mipmaps
  // never expose a seam. Multiscale fibres/clusters form colour and relief.
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const u = x / size,
        v = y / size,
        i = y * size + x;
      const n0 =
        (Math.sin(u * 6.2831853 * 73 + Math.sin(v * 6.2831853 * 17) * 1.7) +
          Math.sin(v * 6.2831853 * 101 + u * 6.2831853 * 9) * 0.35) *
        0.34;
      const n1 =
        (Math.sin(u * 6.2831853 * 13 + v * 6.2831853 * 29) +
          Math.cos(v * 6.2831853 * 7 - u * 6.2831853 * 19) * 0.5) *
        0.32;
      let h, r, g, b;
      if (!kind) {
        const groove = Math.sin((u * 38 + Math.sin(v * 12) * 0.16) * Math.PI * 2);
        const fine = Math.sin((u * 149 + Math.sin(v * 31) * 0.07) * Math.PI * 2);
        const fissure = Math.pow(Math.max(0, Math.sin((u * 9 + v * 2.3) * Math.PI * 2)), 18);
        h = 0.48 + groove * 0.13 + fine * 0.035 - fissure * 0.23 + n0 * 0.12 + n1 * 0.08;
        const warm = 0.5 + 0.5 * Math.sin(u * 6.2831853 * 5 + Math.sin(v * 6.2831853 * 3));
        r = 94 + groove * 25 + fine * 9 + fissure * 34 + n0 * 35 + n1 * 20 + warm * 14;
        g = 58 + groove * 16 + fine * 7 + fissure * 25 + n0 * 27 + n1 * 18 + warm * 10;
        b = 36 + groove * 10 + fine * 5 + fissure * 13 + n0 * 20 + n1 * 16 + warm * 8;
        // Fine amber fibers, pale weathered ridges and dark bark fissures.
        const ridge = Math.pow(Math.max(0, groove), 12);
        r += ridge * 29;
        g += ridge * 20;
        b += ridge * 11;
      } else {
        const cell = 24,
          cx = Math.floor(u * cell),
          cy = Math.floor(v * cell);
        let nearest = 2,
          second = 2,
          nearestX = 0,
          nearestY = 0;
        for (let oy = -1; oy <= 1; oy++)
          for (let ox = -1; ox <= 1; ox++) {
            const gx = (cx + ox + cell) % cell,
              gy = (cy + oy + cell) % cell;
            const px = (gx + hash(gx, gy, 211)) % cell,
              py = (gy + hash(gx, gy, 331)) % cell;
            let dx = Math.abs(u * cell - px),
              dy = Math.abs(v * cell - py);
            dx = Math.min(dx, cell - dx);
            dy = Math.min(dy, cell - dy);
            const d = Math.hypot(dx, dy);
            if (d < nearest) {
              second = nearest;
              nearest = d;
              nearestX = gx;
              nearestY = gy;
            } else if (d < second) second = d;
          }
        const edge = clamp((second - nearest) * 95, 0, 1),
          vein = Math.max(0, 1 - nearest / (cell * 0.31));
        const cluster = hash(nearestX, nearestY, 991);
        h = 0.45 + edge * 0.15 + vein * 0.1 + n0 * 0.12 + n1 * 0.08;
        r = 32 + edge * 17 + vein * 10 + n0 * 20 + n1 * 15 + cluster * 15;
        g = 83 + edge * 30 + vein * 21 + n0 * 36 + n1 * 22 + cluster * 29;
        b = 43 + edge * 13 + vein * 9 + n0 * 20 + n1 * 18 + cluster * 22;
        // Small irregular gold-green leaf flecks mimic backlit waxy surfaces.
        const glint = Math.max(
          0,
          Math.sin(u * 6.2831853 * 71 + Math.sin(v * 6.2831853 * 19)) *
            Math.cos(v * 6.2831853 * 63 + Math.sin(u * 6.2831853 * 13)) -
            0.82,
        );
        r += glint * 95;
        g += glint * 107;
        b += glint * 38;
        h += glint * 0.22;
      }
      const p = i * 4;
      data[p] = clamp(r);
      data[p + 1] = clamp(g);
      data[p + 2] = clamp(b);
      data[p + 3] = clamp(h * 255);
    }
  const normal = new Uint8Array(data.length);
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const i = y * size + x,
        left = y * size + ((x + period - 1) % period),
        right = y * size + ((x + 1) % period);
      const up = ((y + period - 1) % period) * size + x,
        down = ((y + 1) % period) * size + x;
      const dx = ((data[right * 4 + 3] - data[left * 4 + 3]) / 255) * 2.8,
        dy = ((data[down * 4 + 3] - data[up * 4 + 3]) / 255) * 2.8;
      const inv = 1 / Math.hypot(dx, dy, 1),
        p = i * 4;
      normal[p] = clamp((-0.5 * dx * inv + 0.5) * 255);
      normal[p + 1] = clamp((-0.5 * dy * inv + 0.5) * 255);
      normal[p + 2] = clamp((inv + 0.5) * 255);
      // Height valleys become subtle material-space occlusion; alpha in the
      // normal map carries AO while RGB carries the tangent detail normal.
      normal[p + 3] = clamp((0.55 + (data[i * 4 + 3] / 255) * 0.45) * 255);
    }
  for (let i = 0; i < data.length; i += 4) data[i + 3] = 255;
  return { data, normal };
}

function upload(gl, bytes, size, srgb = false) {
  const texture = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texImage2D(
    gl.TEXTURE_2D,
    0,
    srgb ? gl.SRGB8_ALPHA8 : gl.RGBA8,
    size,
    size,
    0,
    gl.RGBA,
    gl.UNSIGNED_BYTE,
    bytes,
  );
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.generateMipmap(gl.TEXTURE_2D);
  return texture;
}
function uniform(gl, program, name) {
  return gl.getUniformLocation(program, name);
}

export function setupSurface(gl, program, { textureSize = 1024 } = {}) {
  if (textureSize > 2048)
    throw new RangeError('runtime texture size is limited to 2048; use makeTextureData for offline 4K maps');
  const size = textureSize,
    bark = makeTextureData(0, size),
    leaf = makeTextureData(1, size);
  const textures = [
    upload(gl, bark.data, size, true),
    upload(gl, bark.normal, size),
    upload(gl, leaf.data, size, true),
    upload(gl, leaf.normal, size),
  ];
  const samplers = ['barkMap', 'barkNormal', 'leafMap', 'leafNormal'].map((n) => uniform(gl, program, n));
  const locations = {
    vp: uniform(gl, program, 'vp'),
    eye: uniform(gl, program, 'eye'),
    time: uniform(gl, program, 'time'),
  };
  samplers.forEach((location, index) => {
    if (location !== null) gl.uniform1i(location, index);
  });
  const bind = () => {
    for (let i = 0; i < textures.length; i++) {
      gl.activeTexture(gl.TEXTURE0 + i);
      gl.bindTexture(gl.TEXTURE_2D, textures[i]);
    }
  };
  bind();
  let disposed = false;
  const cleanup = () => {
    if (disposed) return;
    disposed = true;
    textures.forEach((texture) => gl.deleteTexture(texture));
  };
  cleanup.uniforms = locations;
  cleanup.bind = () => {
    if (!disposed) bind();
  };
  return cleanup;
}
