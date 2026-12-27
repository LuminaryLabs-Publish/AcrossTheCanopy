const percentile=(sorted,p)=>sorted[Math.min(sorted.length-1,Math.ceil(sorted.length*p)-1)]??null;
const sort=a=>a.slice().sort((x,y)=>x-y);

export function measure(frames,seconds,route) {
  if(frames.length<2)return {pass:false,reason:'No distinct frames'};
  const deltas=sort(frames.slice(1).map((f,i)=>f.time-frames[i].time));
  const elapsed=frames.at(-1).time-frames[0].time;
  const fps=1000*deltas.length/elapsed;
  const worst=deltas.slice(-Math.ceil(deltas.length/100));
  const low=1000*worst.length/worst.reduce((a,b)=>a+b,0);
  const gpu=sort(frames.filter((f,i)=>i&&f.sample!==frames[i-1].sample&&Number.isFinite(f.gpu)).map(f=>f.gpu));
  const native=frames.every(f=>f.native);
  const times=sort(frames.map(f=>f.cpu));
  const missed=deltas.filter(ms=>ms>25).length;
  const failures=[];
  if(!native)failures.push('UHD buffer, post stack or presentation mismatch');
  if(frames.some(f=>f.software))failures.push('Software rasterizer');
  if(frames.some(f=>!Number.isFinite(f.cpu) || f.cpu<0 || !Number.isFinite(f.time)) || deltas.some(d=>!Number.isFinite(d)))
    failures.push('Missing CPU or presentation timing');
  if(elapsed<seconds*1000-50)failures.push('Abbreviated run');
  if(deltas[0]<=0||!Number.isFinite(fps)||fps<60-1e-6)failures.push('Below 60 FPS');
  if(!Number.isFinite(low)||low<55)failures.push('1% low below 55 FPS');
  if(gpu.length<deltas.length*.5)failures.push('Insufficient GPU timings');
  if(percentile(gpu,.99)>1000/60)failures.push('GPU p99 over 16.67 ms');
  if(frames.some(f=>!f.resident))failures.push('Incomplete hero material');
  const overBudget=deltas.filter(ms=>ms>1000/60+.25).length;
  const max=(key)=>frames.reduce((n,f)=>Math.max(n,f[key]??0),0);
  const flight=frames.filter(f=>f.gliding && f.speed>=10).length/frames.length;
  const sites=new Set(frames.map(f=>f.site).filter(Boolean)).size;
  if(route==='flight' && (flight<.80 || sites<2))failures.push('Insufficient fast traversal');
  if(['settlement','flight','cavern'].includes(route) && frames.some(f=>!f.worker))failures.push('Worker unavailable');
  const streamStalls=frames.slice(1).filter((f,i)=>f.time-frames[i].time>25 && (f.cellBytes>0 || f.upload>0)).length;
  if(max('upload')>4*1024**2)failures.push('Exceeded texture upload budget');
  const heap=frames.map(f=>f.heap).filter(Number.isFinite);
  const growth=heap.length?heap.at(-1)-heap[0]:null;
  if(seconds>=1800 && (growth===null || growth>128*1024**2))failures.push('Inspect retained heap');
  return {pass:!failures.length,failures,native,frames:frames.length,elapsed,fps,onePercentLow:low,
    missed,overBudget,streamStalls,flight,sites,maxBuildMs:max('buildMs'),maxCellBytes:max('cellBytes'),frameP99:percentile(deltas,.99),longest:deltas.at(-1),cpuSubmitP99:percentile(times,.99),
    gpuSamples:gpu.length,gpuP99:percentile(gpu,.99),heapGrowthBytes:growth,
    peakGeometryBytes:max('geometry'),maxUploadBytes:max('upload')};
}
