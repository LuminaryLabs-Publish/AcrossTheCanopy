// Regional character rig. All pivots are metres in the courier's Blender bind space.
import { courierParts, flyer, placeFlyer } from '../world/courier.js';
import { Joinery, brass, iron, hemp, ink } from './village-mesh.js';

const { sin, cos, abs } = Math;
const unit = x => Math.max(0, Math.min(1, x));
const equipment = { boots: true, charm: true };
const bodyParts = courierParts.filter(part => part.name !== 'wings');
const wing = courierParts.find(part => part.name === 'wings').data;
const bodySize = bodyParts.reduce((size, part) => size + part.data.length, 0);

// The triangle list duplicates seam vertices. Share only identical bind
// positions AND normals. UVs, colours and other per-face data stay independent.
const samples=[[],[]], copies=[];
{
  const offsets=new Map();
  const bits=new Uint32Array(wing.buffer,wing.byteOffset,wing.length);
  for(let i=0;i<wing.length;i+=10){
    const key=bits.subarray(i,i+6).join('/');
    const first=offsets.get(key);
    if(first!==undefined)copies.push(i,first);
    else{
      offsets.set(key,i);
      samples[wing[i]>0?1:0].push(i);
    }
  }
}

// Rotate a joint and its normals together. Apply children before their parent.
function joint(mesh, start, end, x, y, z, pitch, roll = 0) {
  const c = cos(pitch), s = sin(pitch), a = cos(roll), b = sin(roll);
  for (let i = start; i < end; i += 10) {
    const u = mesh[i] - x, v = mesh[i+1] - y, w = mesh[i+2] - z;
    const h = c*v - s*w, ny = c*mesh[i+4] - s*mesh[i+5];
    mesh[i] = x + a*u - b*h;
    mesh[i+1] = y + b*u + a*h;
    mesh[i+2] = z + s*v + c*w;
    const nx = mesh[i+3];
    mesh[i+3] = a*nx - b*ny;
    mesh[i+5] = s*mesh[i+4] + c*mesh[i+5];
    mesh[i+4] = b*nx + a*ny;
  }
}

// The fifth spar socket sits at 1.08 m. Sweep about the shoulder, then
// articulate the distal panel in its own frame. Both skins share the seam.
function panel(side, span, bank, brace, speed) {
  const sweep = 1.27*(1-span) + .09*side*bank*span;
  const bend = -.59*(1-span) + span*(.09*speed + .26*side*bank + .27*brace);
  const a = cos(sweep), b = sin(sweep), c = cos(bend), s = sin(bend);
  // Pitch the folded assembly down the spine about the shoulder pin.
  // Applying this in bind space keeps the tips aft when the body goes prone.
  const tuck = 1.38*(1-span);
  const ct = cos(tuck), st = sin(tuck);
  const chord = .11 + .89*span*span;
  // Below minimum dive span the assembly retracts into the pack.
  const reach = Math.max(.035, unit(span/.12));
  const indices=samples[side>0?1:0];
  // Rigging requests a single socket. Cloth is deformed a panel at a
  // time, so the hot loop needn't box floats for each vertex callback.
  function map(out,offset,px,py,pz) {
    const single=px!==undefined;
    for(let n=0;n<(single?1:indices.length);n++){
      const j=single?0:indices[n], i=offset+j;
      const x=single?px:abs(wing[j]), y=single?py:wing[j+1], z=single?pz:wing[j+2];
      const outer = x > 1.08;
      const u = outer ? 1.08 + c*(x-1.08) - s*(y-1.865) : x;
      const v = outer ? 1.865 + s*(x-1.08) + c*(y-1.865) : y;
      // Fold the cloth along the swept leading edge, retaining the spar's rake.
      const depth = chord*(z-.055) + .2*(1-chord)*(u-.18);
      out[i] = side*(.18 + reach*(a*(u-.18) - b*depth));
      const aft = b*(u-.18) + a*depth;
      out[i+1] = 1.39 + reach*(ct*(v-1.39) - st*aft);
      out[i+2] = .055 + reach*(st*(v-1.39) + ct*aft);
      if (single) return out;
      const nx=Math.sign(wing[j])*wing[j+3], ny=wing[j+4], nz=wing[j+5];
      // Inverse transpose of the cloth shear and compression.
      const w = nz/chord;
      const h = (outer ? c*nx-s*ny : nx) - .2*(1-chord)*w;
      const k = outer ? s*nx+c*ny : ny;
      const length = Math.sqrt(h*h+k*k+w*w);
      out[i+3] = side*(a*h-b*w)/length;
      const normalZ = b*h+a*w;
      out[i+4] = (ct*k-st*normalZ)/length;
      out[i+5] = (st*k+ct*normalZ)/length;
    }
  }
  return map;
}

function rigging(m, side, map, span) {
  const root = [side*.18,1.39,.055];
  const elbow = map([],0,1.08,1.865,.235);
  const anchor = [side*.14,1.11,.26];
  const pin = [side*.18,1.39,.28];
  m.rod(root,pin,.046,iron,6,.046,true);
  m.rod(pin,anchor,.027,brass);
  const r = .054*unit(span/.12);
  const axle = (d) => map([],0,1.08,1.865,.235+d);
  m.rod(axle(-.08),axle(.08),r,iron,6,r,true);
  m.rod(axle(.08),axle(.11),r*.65,brass,6,r*.65,true);
  m.rod(anchor,elbow,.009,hemp,4);
  if(span>.14){
    // Paired ferrules and a tension cable follow the same bent panel.
    for(const offset of [-.055,.055])
      m.rod(axle(offset-.012),axle(offset+.012),r*1.17,brass,9,r*1.17,true);
    const eye=map([],0,1.57,1.854,.304);
    m.rod(pin,eye,.005,hemp,4);
    m.rod(anchor,map([],0,.79,1.695,.118),.013,iron,5,.007);
  }
  m.rod(elbow,map([],0,1.8,1.85,.38),.012,brass,4);
}

// A view may pass a private scratch slot that is no longer being displayed.
// Standalone callers continue to own independent pose arrays.
export function regionalPilot(p, phase, flying, tool, slot={}) {
  if (!flying) return flyer({p:{...p,wings:0,gliding:false}, phase, pack:{equipment}});
  const span = unit(p.wings || 0), bank = p.bank || 0;
  const brace = unit(p.brace || 0), harness = unit(p.harness ?? Number(p.gliding));
  const speed = unit(((p.airspeed || 0)-10)/24);
  const dive = harness*(1-span), fall = (1-harness)*unit(-p.vy/12);
  const lean = -.34*harness - .24*dive + .28*brace - .36*fall;
  const hardware = slot.hardware ??= new Joinery(440);
  hardware.used=0;
  const deployed = span > .012;
  const panels = [];
  if (deployed) {
    for (const side of [-1,1]) {
      const map = panel(side,span,bank,brace,speed);
      panels.push(map);
      rigging(hardware,side,map,span);
    }
  }
  if (tool) {
    hardware.rod([.34,.68,0],[.45,.99,.06],.034,ink);
    for (const w of [-1,1]) hardware.rod([.45,.99,.06],[.46+w*.07,1.08,0],.026,brass);
  }
  const size=bodySize+(deployed?wing.length:0)+hardware.used;
  if(!slot.pose||slot.pose.length<size)slot.pose=new Float32Array(size);
  const mesh=slot.pose.subarray(0,size);
  let offset = 0;
  for (const {name,data,side} of bodyParts) {
    const end = offset + data.length;
    mesh.set(data,offset);
    if (/^(thigh|leg|boots)/.test(name)) {
      if (!name.startsWith('thigh'))
        joint(mesh,offset,end,0,.47,0,-.37*span-.15*fall-.18*brace);
      joint(mesh,offset,end,0,.88,0,-.48*harness-.23*fall+.72*brace+side*.12*bank,side*.12*fall);
    } else {
      if (name === 'head') joint(mesh,offset,end,0,1.48,0,-lean*.64,-bank*.36);
      if (name === 'scarf') joint(mesh,offset,end,0,1.44,.15,-.6*harness-.42*speed,.22*bank);
      if (name.startsWith('arm'))
        joint(mesh,offset,end,side*.243,1.34,0,.32*span-.24*dive+.17*fall,
          side*(1.15*span+.2*dive+1.02*fall-.36*brace)+.18*bank);
      joint(mesh,offset,end,0,.9,0,lean);
    }
    offset = end;
  }
  if (deployed) {
    mesh.set(wing,offset);
    for(const skin of panels)skin(mesh,offset);
    for(let n=0;n<copies.length;n+=2){
      const dst=offset+copies[n], src=offset+copies[n+1];
      for(let k=0;k<6;k++)mesh[dst+k]=mesh[src+k];
    }
  }
  mesh.set(hardware.data.subarray(0,hardware.used),mesh.length-hardware.used);
  joint(mesh,offset,mesh.length,0,.9,0,lean);
  return placeFlyer(mesh,p,p.facing,span);
}
