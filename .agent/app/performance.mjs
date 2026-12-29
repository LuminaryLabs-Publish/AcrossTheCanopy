import {measure} from '../../scripts/frame-criteria.mjs'
import {tracks,windowFor} from '../../source/src/regions/flight-window.js'
import {sha,hash} from './store.mjs'
export function streaming(d,c){
  let cases=0,missed=0
  const {well:w}=d
  for(let j=0;j<w.sections;j++)for(const bank of c.banks)for(const ms of c.latencies){
    const p={x:w.x,y:w.top-(j+.91)*w.height,z:w.z,vx:22,vy:-74,vz:15,bank,gliding:true}
    const ahead=tracks(p,ms,d.wind)
    const {bands,first,end}=windowFor(w,ahead)
    cases++
    if(ahead.length!==3||bands[0]!==j||first<0||end>w.sections||
      !bands.every(i=>i>=first&&i<end)||!ahead.every(v=>[v.x,v.y,v.z].every(Number.isFinite)))missed++
  }
  const a=d.atlas;
  const chain=(levels,width)=>levels?.length===Math.log2(width)+1&&levels.every((w,i)=>w===(width>>i));
  return {metrics:{cases,missed,atlasBytes:a?.rgba.peak??0,sections:d.count,upload:d.budget.uploads,textureBytes:d.budget.textureBytes},
    checks:{mips:!!a&&chain(a.bark,a.policy.bark)&&chain(a.leaf,a.policy.leaf),
      atlas:!!a&&a.bc1.peak>0&&a.bc1.peak<a.rgba.peak&&a.rgba.peak<=d.budget.textureBytes,
      forecast:cases>0&&!missed,alignment:d.aligned&&d.sections===d.count&&d.sections>0,
      lod:d.levels.length===3&&d.levels.every((x,i)=>x.lod===i&&x.triangles>0),
      resources:d.observed===d.resources&&d.resources>0&&d.bytes>0}}
}
export function hardware({id,read,bytes,descriptor:d,policy:p}){
  const dir=id+'/profile/',r=read(dir+'report.json')
  if(!r)return {missing:'No hardware evidence. Run the display protocol.'}
  const runs=r.runs??[]
  if(r.build!==d.build||r.engine!==d.engine||r.checkpoint!==id)return {error:'Hardware report belongs to another build or checkpoint'}
  if(r.smoke||r.readback||r.offscreenGPU)return {
    metrics:{diagnostic:true,runs:runs.length,route:runs[0]?.name??'unknown',fps:runs[0]?.fps??null,low:runs[0]?.onePercentLow??null,
      samples:runs.slice(0,7).map(x=>({route:x.name,fps:x.fps??null,low:x.onePercentLow??null,
        stalls:x.streamStalls??null,gpuP99:x.gpuP99??null,peakBytes:x.maxCellBytes??null}))},
    missing:'Diagnostic only. Physical display and endurance still required.'}
  const routes=Array.from({length:p.repeat},()=>p.routes).flat().concat('flight')
  if(!r.complete||runs.length!==routes.length)return {missing:'Incomplete hardware matrix'}
  const samples=[],bad=[],traces=[]
  for(const [i,name]of routes.entries()){
    const run=runs[i],seconds=i===routes.length-1?p.endurance:p.seconds
    const device=run.device
    if(run.name!==name||run.index!==i||run.seconds!==seconds||device?.build!==d.build||
       device.resolution.join('x')!==p.resolution.join('x')||!device.screen?.every((n,j)=>n*device.dpr>=p.resolution[j])||
       !/nvidia|geforce|radeon|amd|intel/i.test(device.gpu)||/swiftshader|software|llvmpipe|warp|basic render/i.test(device.gpu))
      return {error:'Missing physical hardware or wrong route at '+i}
    const raw=bytes(dir+name+'-'+i+'.json')
    if(!raw)return {missing:'Missing frame trace '+name+'-'+i}
    traces.push(sha(raw))
    const frames=JSON.parse(raw.toString('utf8'))
    const measured=measure(frames,seconds,name)
    if(!measured.pass||!run.pass||run.errors?.length!==0||!frames.every(f=>f.software===false&&f.native===true&&Number.isFinite(f.upload)&&f.upload>=0))
      bad.push([name,i,measured.failures??measured.reason])
    if(!Number.isFinite(measured.fps)||!Number.isFinite(measured.gpuP99))return {error:'Incomplete timing for '+name+'-'+i}
    samples.push(measured)
  }
  const low=k=>Math.min(...samples.map(m=>m[k])),peak=k=>Math.max(...samples.map(m=>m[k]))
  const retained=samples.at(-1).heapGrowthBytes
  return {checks:{measured:!bad.length,clean:r.dirty===false,accepted:r.pass===true,retained:Number.isFinite(retained)},
    metrics:{runs:runs.length,physical:true,resolution:p.resolution.join('x'),fps:low('fps'),low:low('onePercentLow'),gpu:peak('gpuP99'),
      heapGrowth:retained,upload:peak('maxUploadBytes'),stalls:peak('streamStalls'),endurance:runs.at(-1).seconds,failed:bad.slice(0,2),traces:hash(traces)}}
}
