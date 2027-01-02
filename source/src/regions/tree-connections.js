// The growth simulation owns the skeleton. Renderers may refine its skin,
// but must preserve every shared span endpoint and the bearing surface.
export function inspectSkeleton(stand,plan) {
  const axes=stand.trees.flatMap(t=>[t,...t.branches])
  const index=new Map(axes.map(a=>[a.id,a]))
  const previous=new Map()
  let seams=0
  if(index.size!==axes.length)throw Error('Duplicate growth axis')
  for(const a of axes){
    const host=a.hostId??a.parentId
    if(host!=null&&!index.has(host))throw Error('Missing growth socket '+a.id)
    if(a.targetId&&!index.has(a.targetId))throw Error('Missing graft seat '+a.id)
  }
  for(const s of plan.sections){
    const key=s.id.slice(0,s.id.lastIndexOf('/span/'))
    const last=previous.get(key)
    if(last){
      if(!last.every((v,i)=>v===s.points[0][i]))throw Error('Broken section seam '+s.id)
      seams++
    }
    previous.set(key,s.points.at(-1))
  }
  if(previous.size!==axes.length)throw Error('Incomplete section coverage')
  return {axes:axes.length,seams,branches:axes.length-stand.trees.length,
    trees:stand.trees.length,saplings:stand.trees.filter(t=>t.generation).length,
    sockets:axes.map(a=>[a.id,a.hostId??a.parentId??null,a.targetId??null])}
}

// Give renderer and production the same initial section boundaries.
// A fallen trunk is a contact, not a fused, living branch.
export function connectionPlan(stand,plan) {
  const hosts=new Map()
  let collars=0
  for(const tree of stand.trees){
    hosts.set(tree.id,tree.path)
    for(const b of tree.branches){
      hosts.set(b.id,b.path)
      collars+=b.joint==='graft'?2:1
    }
  }
  for(const b of plan.buds){
    const end=hosts.get(b.id)?.at(-1)
    if(!end||!b.at.every((v,i)=>v===end[i]))throw Error('Unseated foliage '+b.id)
  }
  for(const r of plan.roots){
    if(!hosts.has(r.host)||!hosts.has(r.id))throw Error('Unseated child '+r.id)
  }
  return {collars,buds:plan.buds.length,rootPads:plan.roots.length}
}

// Measure the actual packed 10-float vertex stream. Each spray is two
// triangles with a common material and an anchored UV=0 edge.
export function inspectWhorls(data){
  let planes=0,width=0,closed=0;
  for(let p=0;p<data.length;p+=30){
    const material=data[p+8];
    if(material===35||material===4)closed++;
    if(material<31||material>34)continue;
    if(data[p+7]!==0||data[p+17]!==1||data[p+27]!==1||
       data[p+37]!==0||data[p+47]!==1||data[p+57]!==0||
       data[p+58]!==material)throw Error('Malformed cutout spray');
    width=Math.max(width,Math.hypot(data[p]-data[p+50],data[p+1]-data[p+51],data[p+2]-data[p+52]));
    planes++;
    p+=30;
  }
  if(closed||!Number.isFinite(width)||width>1.561)throw Error('Oversized or opaque close crown');
  return {planes,width,closed};
}
