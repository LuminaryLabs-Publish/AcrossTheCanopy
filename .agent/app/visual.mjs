import {hash,local,sha} from './store.mjs'

export function shading({surfaces,size,tiles,city},c){
  const missing=c.surfaces.filter(k=>{
    const s=surfaces[k]
    return !s||!(s.roughness>0&&s.roughness<=1&&s.metallic>=0&&s.metallic<=1&&s.repeat>0)
  })
  return {metrics:{samplePixels:size,materials:Object.keys(surfaces).length,maps:tiles.length*2+(city?.verified?2:0),missing},
    checks:{architecture:!!city?.verified&&city.albedo.sha256!==city.normal.sha256&&city.normal.bytes===city.resolution**2*4&&city.albedo.bytes===city.normal.bytes,materials:!missing.length,transmission:surfaces.leaf?.transmission>0,
      tilePairs:['bark','leaf'].every(k=>tiles.some(t=>t.name===k+'-srgb'&&t.normal.id===k+'-normal-ao'&&
        t.verified&&t.albedo.sha256!==t.normal.sha256&&t.albedo.bytes===size*size*4&&t.normal.bytes===size*size*4))}}
}
export function foliage(d,c){
  const triangles=c.lods.map(l=>d.meshes.filter(m=>m.id.endsWith('-'+l)).reduce((n,m)=>n+m.triangles,0))
  return {metrics:{triangles,orchard:d.orchard.count,attachments:d.attachments},
    checks:{host:d.orchard.hash===d.sectionHash,coverage:c.lods.every((l,i)=>d.levels.includes(l)&&triangles[i]>0&&
      (!d.orchard.count||d.meshes.some(m=>m.id==='orchard-'+l))),
      reduction:triangles.at(-1)<triangles[0]&&triangles.every((n,i)=>!i||n<=triangles[i-1])}}
}
export function visual({read,bytes,id,descriptor,policy}){
  const records=read(id+'/capture/frames.json')
  if(!records)return {missing:'Capture the matched views with canopy.capture'}
  const ref=local('references/audit.json')
  const reference=hash([ref,local('references/canopy.json')])
  const views=[],images={}
  const checks={current:records.checkpoint===id&&records.build===descriptor.build&&records.reference===reference,
    errors:records.errors?.length===0}
  for(const name of policy.views){
    const row=records.frames.find(f=>f.name===name),buf=bytes(id+'/capture/'+name+'.png')
    images[name]=buf?sha(buf):null
    checks[name]=!!(row&&buf&&row.build===descriptor.build&&row.sha===images[name]&&row.native===true&&row.lost===false&&row.gliding===true&&
      row.site&&row.position.every((x,i)=>Math.abs(x-ref.poses[name][i])<ref.tolerance)&&
      buf.subarray(0,8).toString('hex')==='89504e470d0a1a0a'&&buf.readUInt32BE(16)===policy.resolution[0]&&
      buf.readUInt32BE(20)===policy.resolution[1]&&buf.length>50000)
    if(checks[name])views.push(name)
  }
  checks.uniqueViews=new Set(Object.values(images)).size===policy.views.length
  const review=read(id+'/review.json'),capture=hash({images,reference,records})
  const metrics={views,capture,reference,approved:false,accepted:[]}
  if(!Object.values(checks).every(Boolean))return {metrics,checks,error:'Capture mismatch: '+Object.keys(checks).filter(k=>!checks[k]).join(', ')}
  if(!review)return {metrics,checks,missing:'Awaiting human review of '+capture}
  checks.bound=review.checkpoint===id&&review.build===descriptor.build&&review.capture===capture
  metrics.approved=review.approved===true&&typeof review.reviewer==='string'&&!!review.reviewer.trim()&&
    typeof review.notes==='string'&&!!review.notes.trim()&&Number.isFinite(Date.parse(review.reviewedAt))
  metrics.accepted=policy.criteria.filter(k=>review.criteria?.[k]===true)
  return {metrics,checks}
}
