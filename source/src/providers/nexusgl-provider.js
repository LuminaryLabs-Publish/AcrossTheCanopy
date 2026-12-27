import { prepareBoxFrustum } from 'nexusengine/domains/render/visibility';
import {tree, surfaces, decks, eye} from '../game/canopy.js';
import {fillHorizon} from './horizon.js';
import { materialResource } from 'nexusengine/domains/render/graphics-language';
import { createMaterialDescriptor } from 'nexusengine/domains/material';
import { assertPresentationPacket } from '../game/presentation-projection.js';
import { renderBitmapUi } from './bitmap-texture.js';
import { routeEntrancePoint } from '../game/content.js';

const clone = (value) => value === undefined ? undefined : structuredClone(value);
const resourceId = (kind, id) => `atc:${kind}/${id}`;
const finite = (value, fallback = 0) => Number.isFinite(Number(value)) ? Number(value) : fallback;

function identity() { return [1,0,0,0, 0,1,0,0, 0,0,1,0, 0,0,0,1]; }

function transform(position = [0,0,0], rotation = [0,0,0,1], scale = [1,1,1]) {
  const [x,y,z,w] = rotation.map(Number);
  const xx=x*x, yy=y*y, zz=z*z, xy=x*y, xz=x*z, yz=y*z, wx=w*x, wy=w*y, wz=w*z;
  return [
    (1-2*(yy+zz))*scale[0], (2*(xy+wz))*scale[0], (2*(xz-wy))*scale[0], 0,
    (2*(xy-wz))*scale[1], (1-2*(xx+zz))*scale[1], (2*(yz+wx))*scale[1], 0,
    (2*(xz+wy))*scale[2], (2*(yz-wx))*scale[2], (1-2*(xx+yy))*scale[2], 0,
    finite(position[0]), finite(position[1]), finite(position[2]), 1
  ];
}

export function cameraBasis(camera) {
  const yaw = finite(camera.yaw), pitch = finite(camera.pitch);
  const cp = Math.cos(pitch);
  const forward = [-Math.sin(yaw)*cp, Math.sin(pitch), -Math.cos(yaw)*cp];
  const right = [Math.cos(yaw), 0, -Math.sin(yaw)];
  const up = [right[1]*forward[2]-right[2]*forward[1], right[2]*forward[0]-right[0]*forward[2], right[0]*forward[1]-right[1]*forward[0]];
  const roll = finite(camera.roll);
  if (roll) {
    const c = Math.cos(roll), s = Math.sin(roll);
    for (let axis = 0; axis < 3; ++axis) {
      const r = right[axis], u = up[axis];
      right[axis] = c*r + s*u;
      up[axis] = c*u - s*r;
    }
  }
  return { forward, right, up };
}

export function viewProjection(camera, width, height) {
  const { position } = camera, { forward, right, up } = cameraBasis(camera);
  const near = Math.max(.04, finite(camera.near, .08)), far = Math.max(near + 1, finite(camera.far, 700));
  const aspect = width / height, f = 1 / Math.tan(finite(camera.fov, 78) * Math.PI / 360);
  const projection = [f/aspect,0,0,0, 0,f,0,0, 0,0,far/(near-far),-1, 0,0,(far*near)/(near-far),0];
  const view = [
    right[0],up[0],-forward[0],0,
    right[1],up[1],-forward[1],0,
    right[2],up[2],-forward[2],0,
    -(right[0]*position[0]+right[1]*position[1]+right[2]*position[2]),
    -(up[0]*position[0]+up[1]*position[1]+up[2]*position[2]),
    forward[0]*position[0]+forward[1]*position[1]+forward[2]*position[2],1
  ];
  const out = new Array(16).fill(0);
  for (let col=0; col<4; col++) for (let row=0; row<4; row++) {
    for (let k=0; k<4; k++) out[col*4+row] += projection[k*4+row] * view[col*4+k];
  }
  return out;
}

function appendTriangle(out, a, b, c) {
  out.push(...a,...b,...c);
}

function appendBox(out, size, center = [0,0,0]) {
  const [sx,sy,sz] = size.map((value) => finite(value,1)*.5), [cx,cy,cz] = center;
  const p = [
    [cx-sx,cy-sy,cz-sz],[cx+sx,cy-sy,cz-sz],[cx+sx,cy+sy,cz-sz],[cx-sx,cy+sy,cz-sz],
    [cx-sx,cy-sy,cz+sz],[cx+sx,cy-sy,cz+sz],[cx+sx,cy+sy,cz+sz],[cx-sx,cy+sy,cz+sz]
  ];
  for (const face of [[0,2,1,0,3,2],[4,5,6,4,6,7],[0,1,5,0,5,4],[3,7,6,3,6,2],[0,4,7,0,7,3],[1,2,6,1,6,5]]) {
    appendTriangle(out,p[face[0]],p[face[1]],p[face[2]]);
    appendTriangle(out,p[face[3]],p[face[4]],p[face[5]]);
  }
}

function appendCylinder(out, radiusTop, radiusBottom, height, segments = 10, center = [0,0,0], axis = 'y') {
  const [cx,cy,cz] = center, half = height * .5;
  const point = (r, a, h) => axis === 'z' ? [cx + Math.cos(a)*r, cy + Math.sin(a)*r, cz+h] : [cx + Math.cos(a)*r, cy+h, cz + Math.sin(a)*r];
  for (let i=0;i<segments;i++) {
    const a=i/segments*Math.PI*2, b=(i+1)/segments*Math.PI*2;
    const loA=point(radiusBottom,a,-half), loB=point(radiusBottom,b,-half), hiA=point(radiusTop,a,half), hiB=point(radiusTop,b,half);
    appendTriangle(out,loA,loB,hiB); appendTriangle(out,loA,hiB,hiA);
    const bottom=axis==='z'?[cx,cy,cz-half]:[cx,cy-half,cz], top=axis==='z'?[cx,cy,cz+half]:[cx,cy+half,cz];
    appendTriangle(out,bottom,loB,loA); appendTriangle(out,top,hiA,hiB);
  }
}

function appendOctahedron(out, radius, center = [0,0,0], scale = [1,1,1]) {
  const [x,y,z]=center, [sx,sy,sz]=scale;
  const p=[[x,y+radius*sy,z],[x,y-radius*sy,z],[x+radius*sx,y,z],[x-radius*sx,y,z],[x,y,z+radius*sz],[x,y,z-radius*sz]];
  for (const t of [[0,2,4],[0,4,3],[0,3,5],[0,5,2],[1,4,2],[1,3,4],[1,5,3],[1,2,5]]) appendTriangle(out,p[t[0]],p[t[1]],p[t[2]]);
}

function appendRing(out, major, tube, segments = 24, sides = 7, y = 0) {
  for(let i=0;i<segments;i++) for(let j=0;j<sides;j++) {
    const a=i/segments*Math.PI*2,b=(i+1)/segments*Math.PI*2,c=j/sides*Math.PI*2,d=(j+1)/sides*Math.PI*2;
    const v=(u,vv)=>[(major+tube*Math.cos(vv))*Math.cos(u),y+tube*Math.sin(vv),(major+tube*Math.cos(vv))*Math.sin(u)];
    const p0=v(a,c),p1=v(b,c),p2=v(b,d),p3=v(a,d);
    appendTriangle(out,p0,p1,p2);appendTriangle(out,p0,p2,p3);
  }
}

function appendBetween(out, start, end, radius, segments = 7) {
  const a=start,b=end, dx=b[0]-a[0],dy=b[1]-a[1],dz=b[2]-a[2], length=Math.hypot(dx,dy,dz)||1;
  const axis=[dx/length,dy/length,dz/length], helper=Math.abs(axis[1])>.9?[1,0,0]:[0,1,0];
  const u=[axis[1]*helper[2]-axis[2]*helper[1],axis[2]*helper[0]-axis[0]*helper[2],axis[0]*helper[1]-axis[1]*helper[0]];
  const ul=Math.hypot(...u)||1;u.forEach((v,i)=>u[i]=v/ul);
  const v=[axis[1]*u[2]-axis[2]*u[1],axis[2]*u[0]-axis[0]*u[2],axis[0]*u[1]-axis[1]*u[0]];
  for(let i=0;i<segments;i++){
    const p=(t,k)=>{const ang=k/segments*Math.PI*2;return a.map((n,c)=>n+(b[c]-n)*t+radius*(u[c]*Math.cos(ang)+v[c]*Math.sin(ang)));};
    const p0=p(0,i),p1=p(0,i+1),p2=p(1,i+1),p3=p(1,i);
    appendTriangle(out,p0,p1,p2);appendTriangle(out,p0,p2,p3);
  }
}

export function geometryForObject(descriptor) {
  const positions=[], visual=descriptor.metadata?.visual??{}, shape=visual.shape??'box', size=(visual.size??[1,1,1]).map((v)=>finite(v,1));
  const addRailBox=(s,c)=>appendBox(positions,s,c);
  if(shape==='route'){
    const points=(visual.path??[]).map((p)=>[p[0],p[1]-(['atc:route/starter-branch','atc:route/trunk-switchback','atc:route/rows-market-bridge'].includes(descriptor.id)?1.78:.92),p[2]]), r=Math.max(.08,finite(visual.width,1)*.075);
    for(let i=1;i<points.length;i++)appendBetween(positions,points[i-1],points[i],r,6);
    for(const p of points)appendOctahedron(positions,Math.max(.12,finite(visual.width,1)*.1),p);
    if (points.length) {
      const entrance = routeEntrancePoint(visual.path,visual.markerHeight);
      appendBetween(positions, [entrance[0], points[0][1], entrance[2]], entrance, .1, 6);
      appendOctahedron(positions, .45, entrance);
    }
  } else if(shape==='ring') appendRing(positions,size[0]*.5,Math.max(.08,size[1]*.5),24,4,-.9);
  else if(['platform','zone','market','station'].includes(shape)){
    // objectTransform places the deck top at the shared support height.
    appendBox(positions,size,[0,0,0]);
    const halfX=size[0]*.45,halfZ=size[2]*.45,railY=size[1]*.75+1.15;
    for(const z of [-halfZ,halfZ]) for (const side of [-1,1]) addRailBox([Math.max(.5,(size[0]*.88-4)/2),.22,.22],[side*(size[0]*.88+4)/4,railY,z]);
    for(const x of [-halfX,halfX])addRailBox([.22,.22,size[2]*.88],[x,railY,0]);
  } else if(shape==='trunk') appendCylinder(positions,size[0]*.42,size[0]*.58,size[1],12);
  else if(shape==='spindle'){
    appendCylinder(positions,size[0]*.25,size[0]*.42,size[1],10);
    appendRing(positions,size[0]*.52,.08,16,4,0);
  } else if(shape==='character'){
    appendCylinder(positions,size[0]*.38,size[0]*.5,size[1]*.7,10);
    appendOctahedron(positions,size[0]*.36,[0,size[1]*.52,0],[1,1.15,1]);
  } else if(shape==='lantern'||shape==='beacon'){
    appendCylinder(positions,size[0]*.42,size[0]*.55,size[1],8);
    appendOctahedron(positions,size[0]*.82,[0,0,0]);
  } else if(shape==='hanging-rows'){
    addRailBox([size[0],.45,.45],[0,size[1]*.42,0]);
    for(let index=-3;index<=3;index++){
      addRailBox([.12,size[1]*.72,.12],[index*size[0]/8,0,0]);
      appendOctahedron(positions,.48,[index*size[0]/8,-size[1]*.3,0]);
    }
  } else if(shape==='dial'){
    appendCylinder(positions,size[0]*.5,size[0]*.5,size[2],16,[0,0,0],'z');
    addRailBox([.14,size[0]*.65,.16],[0,0,size[2]*.6]);
  } else if(shape==='cell') appendOctahedron(positions,size[0]*.58);
  else appendBox(positions,size);
  if(shape!=='route'&&Array.isArray(visual.rotation)&&visual.rotation.some((v)=>Math.abs(finite(v))>1e-6)){
    const [rx,ry,rz]=visual.rotation.map(Number),cx=Math.cos(rx),sx=Math.sin(rx),cy=Math.cos(ry),sy=Math.sin(ry),cz=Math.cos(rz),sz=Math.sin(rz);
    for(let i=0;i<positions.length;i+=3){let x=positions[i],y=positions[i+1],z=positions[i+2];
      [y,z]=[y*cx-z*sx,y*sx+z*cx];[x,z]=[x*cy+z*sy,-x*sy+z*cy];[x,y]=[x*cz-y*sz,x*sz+y*cz];positions[i]=x;positions[i+1]=y;positions[i+2]=z;
    }
  }
  return { positions, castsShadow:false };
}

// Transport a radial basis down each curved section to avoid twisting at forks.
function limb(out,path,sides){
  let tangent=[1,0,0],prev;
  const cross=([a,b,c],[x,y,z])=>[b*z-c*y,c*x-a*z,a*y-b*x];
  const unit=a=>a.map(v=>v/(Math.hypot(...a)||1));
  for(let i=0;i<path.length;i++){
    const p=path[i],a=path[Math.max(0,i-1)],b=path[Math.min(path.length-1,i+1)];
    const axis=unit([0,1,2].map(k=>b[k]-a[k]));
    if(Math.hypot(...cross(axis,tangent))<.01)tangent=[0,1,0];
    const side=unit(cross(axis,tangent));
    tangent=unit(cross(side,axis));
    const ring=Array.from({length:sides},(_,j)=>{
      const t=2*Math.PI*j/sides;
      return [0,1,2].map(k=>p[k]+p[3]*(Math.cos(t)*tangent[k]+Math.sin(t)*side[k]));
    });
    for(let j=0;j<sides;j++){
      const n=(j+1)%sides;
      if(prev){
        appendTriangle(out,prev[j],prev[n],ring[n]);
        appendTriangle(out,prev[j],ring[n],ring[j]);
      }
      if(i===path.length-1)appendTriangle(out,ring[j],ring[n],p.slice(0,3));
    }
    prev=ring;
  }
}
export function canopyGeometry(){
  const batches=[];
  function emit(id,color,positions,far=null){
    const lo=[Infinity,Infinity,Infinity],hi=lo.map(()=>-Infinity);
    positions.forEach((v,i)=>{const k=i%3;lo[k]=Math.min(lo[k],v);hi[k]=Math.max(hi[k],v);});
    const center=lo.map((v,k)=>(v+hi[k])/2);
    batches.push({id,color,near:positions,far:far??positions,center,radius:Math.hypot(...hi.map((v,k)=>v-center[k]))});
  }
  const bole=tree.wood[0].path;
  const extension=[[-29,-310,-30,20],[-17,-76,-26,11],bole[0]];
  for(let i=0;i<tree.wood.length;i+=3){
    const near=[],far=[];
    if(!i){limb(near,extension,12);limb(far,extension,8);}
    for(const section of tree.wood.slice(i,i+3)){
      const path=section.path;
      const sample=n=>path.filter((_,j)=>j%n===0||j===path.length-1);
      limb(near,sample(path.length>50?3:2),path.length>50?14:7);
      limb(far,sample(path.length>50?9:5),5);
    }
    emit('wood-'+i,['#785033','#81583c','#654832'][i%4%3],near,far);
  }
  for(let i=0;i<tree.leaves.length;i+=4){
    const near=[],far=[];
    for(const {tip,scale} of tree.leaves.slice(i,i+4)){
      appendOctahedron(far,1,tip,scale);
      for(let j=0;j<9;j++){
        const angle=j*2.39996;
        const p=tip.map((v,k)=>v+scale[k]*[Math.sin(angle),.4+j/14,Math.cos(angle)][k]*.9);
        appendOctahedron(near,.72,p,[scale[0],scale[1]*.72,scale[2]]);
      }
    }
    emit('leaf-'+i,['#729545','#42805a','#92aa50'][i%3],near,far);
  }
  const boughs=[],walk=[],locked=[],trim=[];
  // Living braces run from the actual curved trunk to the underside of each deck.
  for(const [,p] of decks){
    const root=bole.reduce((a,b)=>Math.abs(p[1]-a[1]-14)<Math.abs(p[1]-b[1]-14)?a:b);
    const end=[p[0],p[1]-5,p[2]];
    const path=Array.from({length:12},(_,j)=>{
      const t=j/11;
      return [...end.map((v,k)=>root[k]+(v-root[k])*t+(k===1?-4*Math.sin(t*Math.PI):k===0?2*Math.sin(2*Math.PI*t):0)),3.1-1.25*t];
    });
    limb(boughs,path,10);
  }
  for(const s of surfaces){
    if(!s.id.includes('/'))continue;
    const [w,h,l]=s.shape.halfExtents;
    const m=transform(s.pose.position,s.pose.rotation);
    const add=(out,size,offset)=>{
      const p=[];appendBox(p,size,offset);
      for(let i=0;i<p.length;i+=3)for(let k=0;k<3;k++)out.push(m[k]*p[i]+m[k+4]*p[i+1]+m[k+8]*p[i+2]+m[k+12]);
    };
    add(s.locked?locked:walk,[w*2,h*2,l*2],[0,0,0]);
    for(const side of [-1,1])add(s.locked?locked:trim,[.14,.18,l*2],[side*(w-.09),h,0]);
    const ends=[-l,l].map(z=>[0,1,2].map(k=>m[k+12]+m[k+8]*z-m[k+4]*1.22));
    limb(boughs,[[...ends[0],1.25],[...ends[1],1.16]],8);
  }
  emit('living-boughs','#724933',boughs);
  emit('walk','#ba885a',walk);emit('locked','#b68151',locked);emit('edges','#e7bb6a',trim);
  return batches;
}

function geometryBounds(positions) {
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < positions.length; i++) {
    const axis = i % 3;
    min[axis] = Math.min(min[axis], positions[i]);
    max[axis] = Math.max(max[axis], positions[i]);
  }
  return { min, max };
}

export function forestGeometry(trees) {
  const cells = new Map();
  for (const tree of trees) {
    const key = `${Math.floor(tree.position[0] / 96)},${Math.floor(tree.position[2] / 96)}`;
    if (!cells.has(key)) cells.set(key, []);
    cells.get(key).push(tree);
  }
  return [...cells].map(([key, instances]) => {
    const near = [], far = [];
    const low = [Infinity, Infinity, Infinity], high = [-Infinity, -Infinity, -Infinity];
    for (let treeIndex=0;treeIndex<instances.length;treeIndex++) {
      const tree=instances[treeIndex];
      const [x,y,z] = tree.position, [sx,sy,sz] = tree.scale;
      const radius = (tree.metadata?.species === 'spire' ? 6 : 10) * sx;
      const crownY = y + 42 * sy;
      // Stable stands overlap in plan. Keep a representative stem and layered
      // canopy per cluster, extending stems into deep shade below the station.
      if(treeIndex%8===0){
        const spread=radius*1.25;
        appendCylinder(near,1.6*sx,3*sx,crownY+210,5,[x,(crownY-210)/2,z]);
        for(let j=0;j<4;j++){
          const t=j*2.4+finite(tree.metadata?.yaw);
          appendOctahedron(near,spread*.82,[x+Math.sin(t)*spread*.52,crownY+j*spread*.16,z+Math.cos(t)*spread*.52],[1,.52,1]);
        }
      }
      // Aggregate distant crown groups in a cell into broad canopy silhouettes.
      if (treeIndex%16===0) {
        const group=instances.slice(treeIndex,treeIndex+16);
        const center=group.reduce((p,t)=>p.map((v,i)=>v+(t.position[i]+(i===1?42*t.scale[1]:0))/group.length),[0,0,0]);
        const length=Math.hypot(center[0]-18,center[2]+36)||1;
        const dx=(center[2]+36)/length*24,dz=-(center[0]-18)/length*24;
        const left=[center[0]-dx,center[1]-9,center[2]-dz],right=[center[0]+dx,center[1]-9,center[2]+dz];
        const crown=[center[0],center[1]+8,center[2]];
        const shoulder=[center[0]-dx*.65,center[1]+4,center[2]-dz*.65];
        appendTriangle(far,left,right,crown);
        appendTriangle(far,left,crown,shoulder);
        appendTriangle(far,right,left,[center[0],center[1]-14,center[2]]);
        appendTriangle(far,[center[0]-dx*.1,center[1]-9,center[2]-dz*.1],[center[0]+dx*.1,center[1]-9,center[2]+dz*.1],[center[0],-230,center[2]]);
      }
      for (let axis=0; axis<3; axis++) {
        low[axis] = Math.min(low[axis], [x-radius,y,z-radius][axis]);
        high[axis] = Math.max(high[axis], [x+radius,crownY+radius*1.7,z+radius][axis]);
      }
    }
    for (const positions of [near,far]) for (let i=0;i<positions.length;i++) {
      const axis=i%3;low[axis]=Math.min(low[axis],positions[i]);high[axis]=Math.max(high[axis],positions[i]);
    }
    const center = low.map((v,i)=>(v+high[i])*.5), radius = Math.hypot(...high.map((v,i)=>v-center[i]));
    return { id: `forest-cell-${key}`, near, far, bounds: { near: geometryBounds(near), far: geometryBounds(far) }, center, radius, treeCount: instances.length, color: ['#385B44','#426D4B','#4C7653'][Math.abs(key.split(',').reduce((v,n)=>v+Number(n),0))%3] };
  });
}

// Conservative sphere/frustum test. Margin preserves cells crossing a plane.
export function visibleForestCell(cell, camera, aspect = 16/9) {
  const { forward, right, up } = cameraBasis(camera);
  const delta = cell.center.map((v,i)=>v-camera.position[i]);
  const dot = axis => delta.reduce((v,n,i)=>v+n*axis[i],0);
  const z = dot(forward), r = cell.radius, tan = Math.tan(camera.fov*Math.PI/360);
  return z+r > .08 && z-r < (camera.far ?? 700) &&
    Math.abs(dot(right)) <= Math.max(0,z)*tan*aspect+r*Math.sqrt(1+(tan*aspect)**2) &&
    Math.abs(dot(up)) <= Math.max(0,z)*tan+r*Math.sqrt(1+tan*tan);
}

export function avatarParts(avatar) {
  const [x,y,z]=avatar.position, yaw=avatar.yaw, walking=Math.min(1,(avatar.speed??0)/3);
  const swing=Math.sin(avatar.stridePhase??0)*.45*walking;
  const parts=[
    {id:'coat',size:[.62,.72,.34],offset:[0,-.75,0],color:'#C89153'},
    {id:'head',size:[.32,.34,.32],offset:[0,-.18,0],color:'#E8C7A0'},
    {id:'pack',size:[.42,.5,.2],offset:[0,-.72,.25],color:'#38564E'},
    ...[-1,1].flatMap(side=>[
      {id:`arm-${side}`,size:[.17,.62,.2],offset:[side*.42,-.78,-side*swing*.45],color:'#C89153',swing:side*swing},
      {id:`leg-${side}`,size:[.22,.68,.24],offset:[side*.19,-1.38,side*swing*.45],color:'#283E3D',swing:-side*swing}
    ])
  ];
  return parts.map(part=>{
    const positions=[];appendBox(positions,part.size);
    const [ox,baseY,oz]=part.offset, oy=baseY+.7, angle=part.swing??0;
    const cy=Math.cos(yaw/2),sy=Math.sin(yaw/2),cx=Math.cos(angle/2),sx=Math.sin(angle/2);
    return {...part,positions,transform:transform([x+ox*Math.cos(yaw)+oz*Math.sin(yaw),y+oy,z-ox*Math.sin(yaw)+oz*Math.cos(yaw)],[cy*sx,sy*cx,-sy*sx,cy*cx])};
  });
}

export function uiTexture(packet, width=640, height=360, fps=0, context=null) {
  const mapped=(packet.ui??[]).map((sourceNode)=>{
    const node=sourceNode.id==='hud-stats'&&sourceNode.kind==='text'
      ? {...sourceNode,text:`${(packet.treeCount??packet.trees?.length??0).toLocaleString()} TREES  /  ${fps||'--'} FPS`}
      : sourceNode;
    const maxWidth=node.maxWidth==null?Math.round(92*width/100):Math.max(1,Math.round(node.maxWidth*width/100));
    const anchorX=Math.round(finite(node.x)*width/100);
    const x=node.kind==='text'&&node.align==='center'?anchorX-Math.round(maxWidth*.5):node.kind==='text'&&node.align==='right'?anchorX-maxWidth:anchorX;
    return {
      ...node,
      x,
      y:Math.round(finite(node.y)*height/100),
      width:node.width==null?undefined:Math.max(1,Math.round(node.width*width/100)),
      height:node.height==null?undefined:Math.max(1,Math.round(node.height*height/100)),
      maxWidth:node.kind==='text'?maxWidth:node.maxWidth,
      border:node.stroke??node.border,
      scale:Math.max(1,Math.round(finite(node.scale,1)*width/640))
    };
  });
  return renderBitmapUi({width,height,background:'#00000000',border:false,layers:mapped},{width,height,context});
}

// Routes already contain world coordinates; all other geometry is object-local.
export function isAnimatedProp(id) {
  return id === 'atc:story/echo-spindle' || id === 'atc:choice/answer-beacon' || id === 'atc:choice/recover-cell';
}
export function objectTransform(object, elapsed = 0) {
  if (object.metadata?.visual?.shape === 'route') return identity();
  const deck=decks.find(([id])=>object.id==='atc:structure/'+id||object.id==='atc:zone/'+id);
  if(deck)return transform(deck[1].map((v,k)=>k===1?v-eye-deck[4]/2:v));
  const position = object.transform?.position ?? [0, 0, 0];
  let rotation = object.transform?.rotation ?? [0, 0, 0, 1];
  let scale = object.transform?.scale ?? [1, 1, 1];
  if (object.id === 'atc:story/echo-spindle') rotation = [0, Math.sin(elapsed * .35), 0, Math.cos(elapsed * .35)];
  if (object.id !== 'atc:story/echo-spindle' && isAnimatedProp(object.id)) {
    const pulse = 1 + .08 * (.5 + .5 * Math.sin(elapsed * 3.2));
    scale = scale.map(value => value * pulse);
  }
  return transform(position, rotation, scale);
}

// HUD composition stays at the presentation resolution while NexusGL renders
// the world at a bounded internal resolution (1024×576 at desktop 16:9). Both browser and capture use these pixels.
function composeFrame(world, ui) {
  const pixels = new Uint8ClampedArray(ui.width * ui.height * 4);
  const packed = new Uint32Array(pixels.buffer);
  const worldPacked = world.pixels.byteOffset%4===0 ? new Uint32Array(world.pixels.buffer,world.pixels.byteOffset,world.width*world.height) : null;
  const uiPacked = new Uint32Array(ui.data.buffer,ui.data.byteOffset,ui.width*ui.height);
  const columns = Array.from({length:ui.width},(_,x)=>Math.min(world.width-1,Math.floor(x*world.width/ui.width)));
  for (let y = 0; y < ui.height; y++) {
    const sourceY = Math.min(world.height - 1, Math.floor(y * world.height / ui.height));
    for (let x = 0; x < ui.width; x++) {
      const sourceX = columns[x];
      const source = (sourceY * world.width + sourceX) * 4;
      const target = (y * ui.width + x) * 4;
      if (worldPacked && ui.data[target+3]===0 && world.pixels[source+3]!==0) { packed[target/4]=worldPacked[source/4]; continue; }
      if (ui.data[target+3]===255) { packed[target/4]=uiPacked[target/4]; continue; }
      const foregroundAlpha = ui.data[target + 3] / 255;
      const backgroundAlpha = world.pixels[source + 3] / 255 * (1 - foregroundAlpha);
      const alpha = foregroundAlpha + backgroundAlpha;
      for (let channel = 0; channel < 3; channel++) {
        // The bitmap rasterizer stores premultiplied UI colors; NexusGL's
        // completed framebuffer uses straight alpha.
        pixels[target + channel] = alpha ? (ui.data[target + channel] + world.pixels[source + channel] * backgroundAlpha) / alpha : 0;
      }
      pixels[target + 3] = alpha * 255;
    }
  }
  return { ...world, width: ui.width, height: ui.height, stride: ui.width * 4, pixels };
}

// Canvas scales NexusGL's completed pixels; it does not draw world geometry.
// Stage a complete image before exposing it, retaining the previous image on failure.
function createBitmapPresenter(canvas) {
  const make = () => typeof OffscreenCanvas === 'function' ? new OffscreenCanvas(1, 1) : canvas.ownerDocument.createElement('canvas');
  const worldCanvas = make(), uiCanvas = make(), stage = make();
  let previousUi = null;
  const upload = (target, width, height, pixels) => {
    if (target.width !== width || target.height !== height) { target.width = width; target.height = height; }
    target.getContext('2d').putImageData(new ImageData(pixels, width, height), 0, 0);
  };
  return {
    commit(world, ui) {
      upload(worldCanvas, world.width, world.height, world.pixels);
      if (ui !== previousUi) {
        const straight = new Uint8ClampedArray(ui.data.length);
        for (let i = 0; i < straight.length; i += 4) {
          const alpha = ui.data[i + 3];
          for (let c = 0; c < 3; c++) straight[i + c] = alpha ? ui.data[i + c] * 255 / alpha : 0;
          straight[i + 3] = alpha;
        }
        upload(uiCanvas, ui.width, ui.height, straight);
        previousUi = ui;
      }
      if (stage.width !== ui.width || stage.height !== ui.height) { stage.width = ui.width; stage.height = ui.height; }
      const context = stage.getContext('2d');
      context.clearRect(0, 0, ui.width, ui.height);
      context.imageSmoothingEnabled = false;
      context.drawImage(worldCanvas, 0, 0, ui.width, ui.height);
      context.drawImage(uiCanvas, 0, 0);
      if (canvas.width !== ui.width || canvas.height !== ui.height) { canvas.width = ui.width; canvas.height = ui.height; }
      const output = canvas.getContext('2d');
      output.globalCompositeOperation = 'copy';
      output.drawImage(stage, 0, 0);
    },
    dispose() { worldCanvas.width = uiCanvas.width = stage.width = 1; previousUi = null; }
  };
}

function dimension(value) {
  if (!Number.isSafeInteger(value) || value < 1 || value > 4096) throw new RangeError('Presentation dimensions must be integers from 1 to 4096.');
  return value;
}

export function createNexusGLProvider({ graphics, canvas = null, onError = () => {}, width = 640, height = 360 } = {}) {
  if (!graphics?.ready || typeof graphics.render !== 'function') throw new TypeError('NexusGL provider requires an installed Graphics Language Kit.');
  const host = canvas ? createBitmapPresenter(canvas) : null;
  let initialized = false, disposed = false, frame = 0, generation = 0;
  let packet = null, completedPacket = null, pending = null, pumpPromise = null, completed = null, lastSnapshot = null, lastError = null;
  let canopy = null, cachedForest = null, cachedUi = null, lastUiSignature = '', lastRenderAt = 0, lastPresentedAt = 0, lastRenderDurationMs = 0, measuredFps = 0;
  const recentRenderDurations = [];
  let forestStats = null, displayedFps = 0, statsUpdatedAt = 0;
  const resources = new Set(), materialIds = new Set(), objectGeometry = new Map(), cellLods = new Map();

  async function addResource(resource) {
    await graphics.createResource(resource);
    resources.add(resource.id);
  }

  async function ensureMaterial(id, color, options = {}) {
    if (materialIds.has(id)) return id;
    const resource = materialResource(createMaterialDescriptor({ id, kind: 'standard', color, roughness: .88, metalness: 0, transparent: options.alphaMode === 'blend', opacity: options.opacity ?? 1 }), { alphaMode: options.alphaMode ?? 'opaque', ...(options.shading ? { shading: options.shading } : {}) });
    await addResource(resource);
    materialIds.add(id);
    return id;
  }

  async function ensureScene(next, projection) {
    const inView = prepareBoxFrustum(projection, { zeroToOne: true });
    const draws = [];
    for (const object of next.objects) {
      if (object.id==='atc:structure/split-trunk'||object.visible === false) continue;
      if (object.id === 'atc:blocker/descent-shutter' && next.story?.flags?.descent_lock_open) continue;
      const role = object.metadata?.colorRole ?? 'structure';
      const color = (role==='structure'?'#aa815b':null) ?? next.primitiveColors[role] ?? next.primitiveColors.structure ?? '#888888';
      const alphaMode = object.metadata?.visual?.shape === 'boundary' ? 'blend' : 'opaque';
      const id = resourceId('geometry', object.id);
      if (!objectGeometry.has(id)) {
        const data=geometryForObject(object), low=[Infinity,Infinity,Infinity],high=[-Infinity,-Infinity,-Infinity];
        for (let i=0;i<data.positions.length;i++) { const a=i%3; low[a]=Math.min(low[a],data.positions[i]); high[a]=Math.max(high[a],data.positions[i]); }
        const center=low.map((v,i)=>(v+high[i])*.5);
        objectGeometry.set(id,{data,center,radius:Math.hypot(...high.map((v,i)=>v-center[i]))});
      }
      const geometry=objectGeometry.get(id), matrix=objectTransform(object,next.elapsed);
      const center=[0,1,2].map(a=>matrix[a]*geometry.center[0]+matrix[4+a]*geometry.center[1]+matrix[8+a]*geometry.center[2]+matrix[12+a]);
      const scale=Math.max(...[0,4,8].map(i=>Math.hypot(matrix[i],matrix[i+1],matrix[i+2])));
      if (!visibleForestCell({center,radius:geometry.radius*scale},next.camera,width/height)) continue;
      if (!resources.has(id)) await addResource({ id, kind: 'geometry', data: geometry.data });
      const materialId = await ensureMaterial(resourceId('material', `${role}-${alphaMode}`), color, { alphaMode, opacity: alphaMode === 'blend' ? .34 : 1 });
      draws.push({ geometryId: id, materialId, transform: matrix });
    }
    if (next.avatar?.visible !== false && next.avatar) {
      for (const part of avatarParts(next.avatar)) {
        const id=resourceId('geometry',`player-${part.id}`);
        if (!resources.has(id)) await addResource({id,kind:'geometry',data:{positions:part.positions,castsShadow:false}});
        const materialId=await ensureMaterial(resourceId('material',`player-${part.color}`),part.color);
        draws.push({geometryId:id,materialId,transform:part.transform});
      }
    }
    if(next.objects.some(o=>o.id==='atc:structure/starter-perch')){
      canopy??=canopyGeometry();
      for(const batch of canopy){
        if(batch.id==='locked'&&!next.story?.flags?.descent_lock_open)continue;
        if(!visibleForestCell(batch,next.camera,width/height))continue;
        const dist=Math.hypot(...batch.center.map((v,k)=>v-next.camera.position[k]))-batch.radius;
        const near=batch.near===batch.far||dist<(cellLods.get(batch.id)?64:52);
        cellLods.set(batch.id,near);
        const id=resourceId('geometry',batch.id+(near?'-near':'-far'));
        if(!resources.has(id))await addResource({id,kind:'geometry',data:{positions:near?batch.near:batch.far,castsShadow:false}});
        const materialId=await ensureMaterial(resourceId('material',batch.color),batch.color);
        draws.push({geometryId:id,materialId,transform:identity()});
      }
    }
    cachedForest ??= forestGeometry(next.trees);
    let visibleTrees = 0, forestVertices = 0;
    const orderedCells = [];
    for (const cell of cachedForest) {
      if (!visibleForestCell(cell, next.camera, width / height)) continue;
      const dx = cell.center[0] - next.camera.position[0];
      const dy = cell.center[1] - next.camera.position[1];
      const dz = cell.center[2] - next.camera.position[2];
      const near = Math.hypot(dx, dz) < (cellLods.get(cell.id) ? 120 : 100);
      // Keep the previous hysteresis even during turns past a culled stand.
      cellLods.set(cell.id, near);
      const level = near ? 'near' : 'far';
      if (inView(cell.bounds[level])) {
        orderedCells.push({ cell, level, distance: dx*dx + dy*dy + dz*dz });
      }
    }
    orderedCells.sort((a,b) => a.distance - b.distance || a.cell.id.localeCompare(b.cell.id));
    for (const { cell, level } of orderedCells) {
      const near = level === 'near';
      forestVertices += cell[level].length / 3;
      const id = resourceId('geometry', `${cell.id}-${level}`);
      if (!resources.has(id)) await addResource({ id, kind: 'geometry', data: { positions: cell[level], castsShadow: false } });
      const tint=near?cell.color:'#729789';
      const materialId = await ensureMaterial(resourceId('material', tint), tint, { shading: 'reference' });
      draws.push({ geometryId: id, materialId, transform: identity() });
      visibleTrees += cell.treeCount;
    }
    forestStats = { totalTrees: next.trees.length, visibleTrees, visibleCells: orderedCells.length, forestVertices, drawCount: draws.length, totalCells: cachedForest.length };
    return draws;
  }

  function bitmap(next, outputWidth, outputHeight) {
    if (performance.now()-statsUpdatedAt>=500) { displayedFps=measuredFps; statsUpdatedAt=performance.now(); }
    const stableUi = (next.ui ?? []).map(node => node.id === 'hud-stats' ? {...node, text: ''} : node);
    const signature = JSON.stringify([stableUi, next.treeCount, outputWidth, outputHeight, displayedFps]);
    if (signature !== lastUiSignature) {
      cachedUi = uiTexture(next, outputWidth, outputHeight, displayedFps);
      lastUiSignature = signature;
    }
    return cachedUi;
  }

  function runLatest() {
    if (pumpPromise || !pending || disposed) return pumpPromise;
    pumpPromise = (async () => {
      while (pending && !disposed) {
        const next = pending;
        pending = null;
        const submittedGeneration = generation;
        const outputWidth = width, outputHeight = height;
        try {
          const delay = Math.max(0, 0 - (performance.now() - lastRenderAt));
          if (delay) await new Promise(resolve => setTimeout(resolve, delay));
          if (disposed || submittedGeneration !== generation) continue;
          const sceneStart = performance.now();
          const worldScale = outputWidth>=1024 ? Math.min(1024/outputWidth,1024/outputHeight) : .5;
          const renderWidth = Math.max(1, Math.round(outputWidth * worldScale));
          const renderHeight = Math.max(1, Math.round(outputHeight * worldScale));
          const projection = viewProjection(next.camera, renderWidth, renderHeight);
          const draws = await ensureScene(next, projection);
          const spec = {
            frame: { frameId: `atc-frame-${next.revision}`, width: renderWidth, height: renderHeight, quality: 'native', clear: [0, 0, 0, 0], view: { projection, camera: next.camera.position, lightDirection: [-.45, .8, .25], exposure: 1 }, light: { color: [1, .94, .82], intensity: 1.25, fill: .72 } }, draws
          };
          const started = performance.now();
          lastRenderAt = started;
          await graphics.render(spec);
          const renderedAt = performance.now();
          const world = graphics.capture();
          if(canopy)fillHorizon(world,next.camera,cameraBasis(next.camera));
          const ui = bitmap(next, outputWidth, outputHeight);
          const image = host ? { world, ui } : composeFrame(world, ui);
          if (disposed || submittedGeneration !== generation) continue;
          if (host) host.commit(world, ui);
          completed = image;
          completedPacket = next;
          const presentedAt = performance.now();
          lastRenderDurationMs = presentedAt - started;
          const presentationIntervalMs = lastPresentedAt ? presentedAt - lastPresentedAt : lastRenderDurationMs;
          lastPresentedAt = presentedAt;
          recentRenderDurations.push(presentationIntervalMs);
          if (recentRenderDurations.length > 30) recentRenderDurations.shift();
          measuredFps = Math.round(1000 / (recentRenderDurations.reduce((sum, value) => sum + value, 0) / recentRenderDurations.length));
          lastSnapshot = {
            sceneMs: started - sceneStart, graphicsMs: renderedAt - started,
            compositeMs: presentedAt - renderedAt, presentedAt,
            frame: next.revision, packetRevision: next.revision, presented: true, width: outputWidth, height: outputHeight, renderWidth, renderHeight, quality: 'native', renderDurationMs: lastRenderDurationMs, presentationIntervalMs, measuredFps };
          lastError = null;
        } catch (error) {
          if (submittedGeneration === generation && !disposed) {
            lastError = { name: error.name, message: error.message, packetRevision: next.revision };
            onError(error);
          }
        }
      }
    })().finally(() => { pumpPromise = null; if (pending && !disposed) runLatest(); });
    return pumpPromise;
  }

  function queue(next) {
    if (disposed || !initialized) throw new Error('NexusGL provider is not ready.');
    packet = assertPresentationPacket(next);
    // Game-session packets own fresh descriptor copies and immutable tree data.
    // Coalesce references instead of cloning 2,300 trees on every simulation tick.
    pending = packet;
    void runLatest();
  }

  const provider = {
    id: 'atc:provider/nexusgl-wasm', version: '0.1.0', replayStable: true,
    capabilities: { backend: 'nexusgl-wasm', presentationPackets: ['atc.presentation-packet/1'], deterministicHeadlessScene: false, instancing: false, bitmapUi: true, picking: true, softwareRasterizer: true },
    async initialize(options = {}) {
      if (disposed) throw new Error('Provider has been disposed.');
      width = dimension(Number(options.width ?? width));
      height = dimension(Number(options.height ?? height));
      await graphics.ready;
      initialized = true;
      return { status: 'ready', width, height, backend: 'nexusgl-wasm' };
    },
    createResource: resource => graphics.createResource(resource),
    updateResource: resource => graphics.updateResource(resource),
    async releaseResource(id) { await graphics.releaseResource(id); resources.delete(id); materialIds.delete(id); },
    beginFrame(descriptor = {}) {
      if (!initialized || disposed) throw new Error('NexusGL provider is not ready.');
      frame = Number(descriptor.frame ?? frame + 1);
      return { frame, status: 'begun' };
    },
    executePass(pass = {}) { queue(pass.packet ?? pass.presentation ?? pass); return { frame, passId: String(pass.id ?? 'atc:pass/main'), status: 'queued', revision: packet.revision }; },
    submitFrame() { void runLatest(); return { frame, status: 'submitted', queued: true }; },
    reset() {
      generation += 1;
      packet = completedPacket = pending = null;
      frame = 0;
      lastError = null;
      lastUiSignature = '';
      lastRenderAt = 0;
      lastPresentedAt = 0;
      recentRenderDurations.length = 0;
      return { status: 'reset' };
    },
    async dispose() {
      if (disposed) return { status: 'disposed' };
      disposed = true;
      generation += 1;
      pending = null;
      await pumpPromise;
      await graphics.dispose();
      host?.dispose();
      completed = completedPacket = null;
      lastSnapshot = null;
      resources.clear();
      objectGeometry.clear();
      cellLods.clear();
      materialIds.clear();
      cachedForest = cachedUi = null;
      initialized = false;
      return { status: 'disposed' };
    },
    getSnapshot() { return { forest: clone(forestStats), version: '0.1.0', frame, initialized, packetRevision: packet?.revision ?? null, completed: clone(lastSnapshot), lastError: clone(lastError), resourceCount: resources.size, lastRenderDurationMs, measuredFps }; },
    async loadSnapshot(snapshot = {}) { frame = Math.max(0, finite(snapshot.frame)); return provider.getSnapshot(); },
    async recover() { lastError = null; return { status: 'ready', recovered: true }; },
    resizeSurface(options = {}) {
      const nextWidth = dimension(Number(options.width ?? width));
      const nextHeight = dimension(Number(options.height ?? height));
      width = nextWidth; height = nextHeight;
      return { width, height, pixelRatio: 1 };
    },
    async waitIdle() { while (pumpPromise) await pumpPromise; if (lastError) throw new Error(lastError.message); return { status: 'idle' }; },
    getCompletedFrame() {
      if (!completed) return null;
      if (completed.world) return composeFrame(completed.world, completed.ui);
      return { ...completed, pixels: new Uint8ClampedArray(completed.pixels) };
    },
    getPickContext() { return { packet: completedPacket ?? packet }; },
    applyPacket: queue
  };
  return Object.freeze(provider);
}
