// QualityContract is the only operation that awards a pass. No default success.
export function grade({node,metrics={},checks={},error,blocked,missing},p){
  const check={...checks}
  if(!error&&!blocked&&!missing){
    if(node==='hardware'){
      Object.assign(check,{
        native:metrics.resolution===p.resolution.join('x')&&metrics.physical===true,
        fps:metrics.fps>=p.fps-1e-6,low:metrics.low>=p.low,gpu:metrics.gpu<=1000/p.fps,
        memory:metrics.heapGrowth<=p.maxHeapGrowth,upload:metrics.upload<=p.maxUpload,
        stalls:metrics.stalls<=p.maxStalls,
        routes:metrics.runs===p.routes.length*p.repeat+1&&metrics.endurance>=p.endurance
      })
    }
    if(node==='streaming')Object.assign(check,{
      textureBudget:metrics.textureBytes>0&&metrics.textureBytes<=p.maxTextures,
      uploadBudget:metrics.upload>0&&metrics.upload<=p.maxUpload
    })
    if(node==='visual')Object.assign(check,{
      matchingViews:p.views.every(x=>metrics.views?.includes(x)),
      human:p.requireHuman===true&&metrics.approved===true,
      criteria:p.criteria.every(name=>metrics.accepted?.includes(name))
    })
  }
  const failed=Object.keys(check).filter(k=>check[k]!==true)
  const reason=error||blocked||missing||failed.join(', ')||(!Object.keys(check).length?'Empty audit':null)
  const status=error?'failed':blocked?'blocked':missing?'unverified':reason?'failed':'passed'
  return {node,status,metrics,checks:check,reason,contract:p.version}
}
