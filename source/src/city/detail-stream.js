import {finishMaps} from './finish-maps.js';
import {profile} from '../forest/physical.js';

// Material pair swaps only after every row and mip is resident.
export function detailStream(gl){
  const {coarseSize,detailSize,repeatMetres}=profile('TextureGeneration');
  const {uploadBytes}=profile('Streaming');
  const target=gl.TEXTURE_2D;
  function create(size){
    return [0,1].map(i=>{
      const tex=gl.createTexture();
      gl.bindTexture(target,tex);
      gl.texStorage2D(target,1+Math.log2(size),i?gl.RGBA8:gl.SRGB8_ALPHA8,size,size);
      gl.texParameteri(target,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
      gl.texParameteri(target,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
      return tex;
    });
  }
  function write(tex,size,data,y,count){
    gl.bindTexture(target,tex);
    gl.texSubImage2D(target,0,0,y,size,count,gl.RGBA,gl.UNSIGNED_BYTE,data,y*size*4);
    if(y+count===size)gl.generateMipmap(target);
  }
  const previous=gl.getParameter(gl.ACTIVE_TEXTURE);
  gl.activeTexture(gl.TEXTURE14);
  const binding=gl.getParameter(gl.TEXTURE_BINDING_2D);
  const coarse=create(coarseSize),{albedo,normalAO}=finishMaps(coarseSize);
  write(coarse[0],coarseSize,albedo,0,coarseSize);
  write(coarse[1],coarseSize,normalAO,0,coarseSize);
  gl.bindTexture(target,binding);gl.activeTexture(previous);
  let fine=null,worker,ready=null,y=0,pair=0,dead=false,failed=false;
  function stop(){worker?.terminate();worker=null}
  function start(){
    if(failed||worker||ready||fine||dead||typeof Worker!=='function')return;
    try{
      worker=new Worker(new URL('./finish-worker.js',import.meta.url),{type:'module'});
      worker.onmessage=({data})=>{if(!dead)ready=[data.albedo,data.normalAO];stop()};
      worker.onerror=()=>{failed=true;stop()};
      worker.postMessage(detailSize);
    }catch{failed=true;stop()}
  }
  return {repeatMetres,
    get bytes(){return Math.ceil((coarseSize**2+(fine?detailSize**2:0))*8*4/3)},
    tick(near,used){
      if(near)start();
      const w=detailSize,cap=Math.min(524288,uploadBytes-used);
      if(!ready||cap<w*4)return 0;
      gl.activeTexture(gl.TEXTURE14);
      fine??=create(w);
      const rows=Math.min(w-y,Math.floor(cap/(w*4)));
      write(fine[pair],w,ready[pair],y,rows);y+=rows;
      if(y===w){y=0;if(++pair===2)ready=null}
      return w*rows*4;
    },
    bind(){
      const maps=pair===2?fine:coarse;
      for(let i=0;i<2;i++){
        // Keep unit 12's 2D comparison texture intact for the outer shadow.
        gl.activeTexture(i?gl.TEXTURE15:gl.TEXTURE13);
        gl.bindTexture(target,maps[i]);
      }
      return pair===2?detailSize:coarseSize;
    },
    dispose(){dead=true;stop();ready=null;for(const t of [...coarse,...(fine??[])])gl.deleteTexture(t)}
  };
}
