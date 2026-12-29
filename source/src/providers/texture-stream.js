import {budget} from '../forest/finishes.js';
import {demand,mipSizes,policy,residencyPlan} from '../forest/residency.js';

// One atlas pair at a time. Never sample an incomplete subresource. Per
// fragment derivatives remain active at every tier, including during fades.
export function barkStream(gl,maps,makeWorker=()=>new Worker(new URL('../forest/bark-worker.js',import.meta.url),{type:'module'})){
  const format=gl.getExtension('WEBGL_compressed_texture_s3tc_srgb')?.COMPRESSED_SRGB_S3TC_DXT1_EXT;
  const plan=residencyPlan(!!format),target=gl.TEXTURE_2D;
  const aniso=gl.getExtension('EXT_texture_filter_anisotropic');
  if(plan.peak>budget.textureBytes||policy.bark>gl.getParameter(gl.MAX_TEXTURE_SIZE))return null;
  const state={status:'preparing',codec:format?'BC1 sRGB':'sRGB8',size:policy.base,leaf:policy.base,
    estimatedBytes:plan.coarse,desired:0,pending:false};
  const pairs=[null,null],keys=['bark','leaf'];
  let cold=0,worker,job,failed=false,disposed=false;
  const bind=tex=>{gl.activeTexture(gl.TEXTURE15);gl.bindTexture(target,tex);};
  function free(){
    worker?.terminate();worker=null;job=null;
    for(const [kind,pair] of pairs.entries())if(pair){
      maps.selectPair(kind,null);
      for(const tex of pair.handles)gl.deleteTexture(tex);
      pairs[kind]=null;
    }
    state.size=state.leaf=policy.base;
    state.estimatedBytes=plan.coarse;
  }
  function fail(){
    free();failed=true;state.status='coarse';state.pending=false;
  }
  function request(kind){
    const size=policy[keys[kind]],compressed=!kind&&!!format;
    try{
      const w=worker=makeWorker();
      w.onerror=w.onmessageerror=()=>{if(worker===w)fail();};
      w.onmessage=({data})=>{
        if(w!==worker||disposed)return;
        w.terminate();worker=null;
        job={kind,size,compressed,levels:[data.color,data.relief],mip:Math.log2(size),channel:0,y:0};
      };
      w.postMessage({size,kind,compress:compressed});
    }catch{fail();}
  }
  function allocate({kind,size,compressed}){
    const handles=[gl.createTexture(),gl.createTexture()];
    const count=mipSizes(size).length;
    pairs[kind]={handles,ready:count,floor:Math.log2(size/policy.base),live:false};
    for(const [i,tex] of handles.entries()){
      if(!tex)throw Error('No texture storage');
      bind(tex);
      gl.texStorage2D(target,count,i?gl.RGBA8:compressed?format:gl.SRGB8_ALPHA8,size,size);
      if(aniso)gl.texParameterf(target,aniso.TEXTURE_MAX_ANISOTROPY_EXT,Math.min(4,gl.getParameter(aniso.MAX_TEXTURE_MAX_ANISOTROPY_EXT)));
    }
    state.estimatedBytes+=plan[keys[kind]];
  }
  function pump(){
    if(!job)return 0;
    const {kind,size}=job;
    if(!pairs[kind])allocate(job);
    const pair=pairs[kind];
    let sent=0;
    while(job&&sent<budget.uploads){
      const {mip,channel,y}=job,w=size>>mip;
      const block=job.compressed&&!channel?4:1;
      const stride=block===4?Math.ceil(w/4)*8:w*4;
      const rows=Math.min(w-y,block*Math.floor((budget.uploads-sent)/stride));
      if(!rows)break;
      const data=job.levels[channel][mip];
      if(!data||data.byteLength!==Math.ceil(w/block)*stride)throw Error('Incomplete atlas level');
      const chunk=data.subarray(y/block*stride,Math.ceil((y+rows)/block)*stride);
      bind(pair.handles[channel]);
      if(block===4)gl.compressedTexSubImage2D(target,mip,0,y,w,rows,format,chunk);
      else gl.texSubImage2D(target,mip,0,y,w,rows,gl.RGBA,gl.UNSIGNED_BYTE,chunk);
      sent+=chunk.byteLength;
      job.y+=rows;
      if(job.y!==w)break;
      job.levels[channel][mip]=null;
      job.y=0;
      if(++job.channel<2)continue;
      job.channel=0;
      pair.ready=mip;
      if(--job.mip<0)job=null;
    }
    return sent;
  }
  function select(kind){
    const pair=pairs[kind],width=policy[keys[kind]],base=Math.log2(width/policy.base);
    if(!pair||pair.ready>base)return;
    const targetMip=Math.max(pair.ready,base-Math.min(base,state.desired));
    const step=1/policy.transitionFrames;
    const floor=pair.floor+Math.max(-step,Math.min(step,targetMip-pair.floor));
    if(!pair.live||floor!==pair.floor){
      for(const tex of pair.handles){
        bind(tex);
        gl.texParameterf(target,gl.TEXTURE_MIN_LOD,floor);
      }
      if(!pair.live)maps.selectPair(kind,pair.handles);
      pair.live=true;pair.floor=floor;
    }
    state[kind?'leaf':'size']=width>>Math.ceil(floor-1e-6);
  }
  return {
    state,
    tick(distance=0,airborne=false){
      if(failed||disposed)return 0;
      state.desired=demand(distance,state.desired);
      // A turn or a fast-travel return can outrun generation. Keep one pair
      // warm during flight. Landing away from wood permits full eviction.
      cold=state.desired||airborne?0:cold+1;
      if(cold===policy.releaseFrames)free();
      if((airborne||state.desired)&&!worker&&!job){
        if(!pairs[0])request(0);
        else if(!pairs[1])request(1);
      }
      if(failed)return 0;
      let sent;
      try{
        sent=pump();
        select(0);select(1);
      }catch{fail();return 0;}
      state.pending=!!(worker||job);
      // Residency is the finest complete pair in GPU storage. The sampled
      // level can still be coarser while transitioning or viewing a far tree.
      const available=kind=>pairs[kind]?.live?Math.max(policy.base,policy[keys[kind]]>>pairs[kind].ready):policy.base;
      const wanted=airborne?policy.bark:policy.base<<state.desired;
      state.available=available(0);
      state.status=state.available>=wanted&&available(1)>=Math.min(policy.leaf,wanted)?'resident':'preparing';
      return sent;
    },
    dispose(){disposed=true;free();}
  };
}
