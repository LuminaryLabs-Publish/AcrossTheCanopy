// Local-space Blender bind mesh. The game owns the gait phase, facing, gliding
// flag and equipped gear. The mesh has no second clock or gameplay state.
import bind from './courier.json' with {type:'json'};

export const courierParts=Object.entries(bind.parts).map(([name,[points,indices]])=>{
  const data=new Float32Array(indices.length*10);
  for(let i=0;i<indices.length;i++){
    const a=indices[i]*7,b=i*10;
    for(let k=0;k<6;k++) data[b+k]=points[a+k]/1000;
    const [r,g,m,blue]=bind.palette[points[a+6]];
    data[b+6]=r/255;data[b+7]=g/255;data[b+8]=m;data[b+9]=blue/255;
  }
  return {data,name,side:name.endsWith('L')?-1:1};
});
const {sin,cos}=Math;
function build(phase,fly,boots,charm,spread){
  // The hinge for each shin follows the transformed knee of its thigh.
  const step=fly?0:sin(phase),swing=fly?0:cos(phase);
  const sweep=1.34*(1-spread), wingCos=cos(sweep), wingSin=sin(sweep);
  const chord=.1+.9*spread*spread;
  const bob=fly?-.02*spread:(1-cos(2*phase))*.018,tip=fly?-.31*spread:-.045*step**2;
  const enabled=courierParts.filter(({name:n})=>n==='wings'?fly:n.startsWith('boots')?boots:n==='charm'?charm:true);
  const out=new Float32Array(enabled.reduce((a,b)=>a+b.data.length,0));
  let cursor=0,sole=Infinity;
  for(const {name:n,data:d,side} of enabled){
    let angle=tip,roll=0,dy=bob,dz=0,cy=.97,cx=0;
    if(n==='head'){angle=tip*.36;dz=tip*.31;roll=-.04*step;}
    if(n==='scarf'){angle=fly?-.94*spread:-.18*step**2;cy=1.44;roll=.16*step;}
    if(n.startsWith('arm')){
      cy=1.34;cx=side*.243;angle=fly?.36*spread:-side*step*.53;roll=side*(fly?1.11*spread:.012);dz=tip*.39;
    }
    if(/^(thigh|leg|boots)/.test(n)){
      cy=.88;
      angle=fly?(-.43+side*.09)*spread:side*step*.52;
      if(!n.startsWith('thigh')){
        cy=.47;
        dy+=.41*(1-cos(angle));dz=-.41*sin(angle);
        angle-=fly?.44*spread:Math.max(0,side*swing)*Math.abs(step)*.65;
      }
    }
    const c=cos(angle),s=sin(angle),cr=cos(roll),sr=sin(roll);
    const foot=n.startsWith("leg");
    for(let i=0;i<d.length;i+=10){
      const x=d[i]-cx,y=d[i+1]-cy,z=d[i+2];
      const fy=c*y-s*z;
      out[cursor]=cx+cr*x-sr*fy;
      out[cursor+1]=cy+dy+sr*x+cr*fy;
      if(foot)sole=Math.min(sole,out[cursor+1]);
      out[cursor+2]=dz+s*y+c*z;
      const ny=c*d[i+4]-s*d[i+5];
      out[cursor+3]=cr*d[i+3]-sr*ny;
      out[cursor+4]=sr*d[i+3]+cr*ny;
      out[cursor+5]=s*d[i+4]+c*d[i+5];
      out[cursor+6]=d[i+6];out[cursor+7]=d[i+7];out[cursor+8]=d[i+8];out[cursor+9]=d[i+9];
      // Two shoulder hinges sweep backward as the ribs draw together.
      // Transform normals by the inverse transpose of the chord compression.
      if(n==='wings' && spread<1){
        const sign=Math.sign(x), span=x-sign*.18, depth=(out[cursor+2]-.055)*chord;
        out[cursor]=sign*.18+wingCos*span-sign*wingSin*depth;
        out[cursor+2]=.055+sign*wingSin*span+wingCos*depth;
        const u=out[cursor+3],v=out[cursor+4],w=out[cursor+5]/chord;
        const len=Math.hypot(u,v,w);
        out[cursor+3]=(wingCos*u-sign*wingSin*w)/len;
        out[cursor+4]=v/len;
        out[cursor+5]=(sign*wingSin*u+wingCos*w)/len;
      }
      cursor+=10;
    }
  }
  // Place the supporting boot on the deck without moving the physics capsule.
  if(!fly && Number.isFinite(sole)){
    for(let k=1;k<out.length;k+=10)out[k]+=.006-sole;
  }
  return out;
}
let last=null;
export function courier(phase,fly,equipment,wings=1){
  const spread=fly&&Number.isFinite(wings)&&wings<.999?Math.max(0,wings):1;
  const boots=!!equipment?.boots,charm=!!equipment?.charm;
  const tick=fly||!Number.isFinite(phase)?0:phase;
  if(!last||last.spread!==spread||last.tick!==tick||last.fly!==fly||last.boots!==boots||last.charm!==charm){
    last={tick,fly,boots,charm,spread,data:build(tick,fly,boots,charm,spread)};
  }
  return last.data;
}

// Tilt and roll the flyer around the harness before applying world yaw.
// Position and normal share a rotation, only position uses the pivot.
export function flyer(state, yaw = state.p.facing ?? state.facing ?? 0) {
  const p = state.p;
  const spread = p.wings ?? Number(p.gliding);
  const model = courier(state.phase, p.gliding || spread > .035, state.pack?.equipment, spread);
  return placeFlyer(model.slice(), p, yaw, spread);
}

// Caller owns the transient mesh. Bind data and the walking cache stay immutable.
export function placeFlyer(mesh, p, yaw, spread) {
  const model = mesh;
  const c = Math.cos(yaw), s = Math.sin(yaw);
  const tilt = p.gliding || spread > .035 ? p.tilt || 0 : 0;
  const bank = p.gliding || spread > .035 ? p.bank || 0 : 0;
  const cb = Math.cos(bank), sb = Math.sin(bank);
  const ct = Math.cos(tilt), st = Math.sin(tilt);
  for (let i = 0; i < mesh.length; i += 10) {
    for (let j = i; j <= i + 3; j += 3) {
      const x = model[j], y = model[j + 1] - (j === i ? 1.22 : 0), z = model[j + 2];
      const u = cb * x - sb * y, v = sb * x + cb * y;
      const w = st * v + ct * z;
      mesh[j] = c * u + s * w + (j === i ? p.x : 0);
      mesh[j + 1] = ct * v - st * z + (j === i ? p.y + 1.22 : 0);
      mesh[j + 2] = -s * u + c * w + (j === i ? p.z : 0);
    }
  }
  return mesh;
}
