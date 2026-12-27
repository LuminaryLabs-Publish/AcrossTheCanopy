import {budget} from '../forest/finishes.js';

// Keep the complete coarse material bound until every high-resolution mip
// is available. Use a separate texture unit while the replacement is partial.
export function barkStream(gl,maps,size=4096) {
  const format=gl.getExtension('WEBGL_compressed_texture_s3tc_srgb')?.COMPRESSED_SRGB_S3TC_DXT1_EXT;
  const bytes=Math.ceil(size*size*(format?4.5:8)*4/3)+5*1024*1024*4*4/3;
  if(bytes>budget.textureBytes || size>gl.getParameter(gl.MAX_TEXTURE_SIZE))return null;
  const worker=new Worker(new URL('../forest/bark-worker.js',import.meta.url),{type:'module'});
  const state={status:'preparing',codec:format?'BC1 sRGB':'sRGB8',size:1024,estimatedBytes:Math.ceil(bytes)};
  const queue=[], pending=[];
  const bind=tex=>{gl.activeTexture(gl.TEXTURE15);gl.bindTexture(gl.TEXTURE_2D,tex);};
  function stage(levels,storage,compressed){
    const tex=gl.createTexture();
    pending.push(tex);
    bind(tex);
    gl.texStorage2D(gl.TEXTURE_2D,1+Math.log2(size),storage,size,size);
    const aniso=gl.getExtension('EXT_texture_filter_anisotropic');
    if(aniso)gl.texParameterf(gl.TEXTURE_2D,aniso.TEXTURE_MAX_ANISOTROPY_EXT,Math.min(4,gl.getParameter(aniso.MAX_TEXTURE_MAX_ANISOTROPY_EXT)));
    for(const [mip,data] of levels.entries()){
      const w=size>>mip;
      const stride=compressed?Math.ceil(w/4)*8:w*4;
      const block=compressed?4:1, rows=block*Math.max(1,Math.floor(budget.uploads/stride));
      for(let y=0;y<w;y+=rows) {
        const h=Math.min(w-y,rows);
        const chunk=data.subarray(y/block*stride,Math.ceil((y+h)/block)*stride);
        queue.push(()=>{
          bind(tex);
          if(compressed)gl.compressedTexSubImage2D(gl.TEXTURE_2D,mip,0,y,w,h,storage,chunk);
          else gl.texSubImage2D(gl.TEXTURE_2D,mip,0,y,w,h,gl.RGBA,gl.UNSIGNED_BYTE,chunk);
          return chunk.byteLength;
        });
      }
    }
    if(!compressed)queue.push(()=>{bind(tex);gl.generateMipmap(gl.TEXTURE_2D);return 0;});
  }
  worker.onmessage=({data:{normal,levels}})=>{
    stage(levels,format??gl.SRGB8_ALPHA8,!!format);
    stage([normal],gl.RGBA8,false);
    state.status='uploading';
    worker.terminate();
  };
  worker.onerror=()=>{state.status='coarse';worker.terminate();};
  worker.postMessage({size,compress:!!format});
  return {
    state,
    tick(){
      if(!queue.length)return 0;
      const sent=queue.shift()();
      if(!queue.length){
        maps.replaceBark(...pending);
        pending.length=0;
        state.status='resident';
        state.size=size;
      }
      return sent;
    },
    dispose(){
      worker.terminate();
      queue.length=0;
      for(const tex of pending)gl.deleteTexture(tex);
    }
  };
}
