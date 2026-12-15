import {selectClusters} from './forest-clusters.js';
// A sheared orthographic light volume. Ground texels stay square, and slide
// only in whole texel increments to avoid crawl on long bridge crossings.
export function sunPass(gl, program, surface, software) {
  const size=software?768:1536;
  const vs=`#version 300 es
  layout(location=0) in vec3 position;
  uniform vec3 anchor;
  void main(){
    vec3 p=position-anchor;
    gl_Position=vec4((p.xz+vec2(.68,-.38)*p.y)/19.2,-p.y/26.,1.);
  }`;
  const pass=program(gl,vs,`#version 300 es
    precision mediump float;
    void main(){}`);
  const texture=gl.createTexture(),buffer=gl.createFramebuffer();
  gl.activeTexture(gl.TEXTURE4);
  gl.bindTexture(gl.TEXTURE_2D,texture);
  gl.texStorage2D(gl.TEXTURE_2D,1,gl.DEPTH_COMPONENT24,size,size);
  for(const param of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER])
    gl.texParameteri(gl.TEXTURE_2D,param,gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_COMPARE_MODE,gl.COMPARE_REF_TO_TEXTURE);
  gl.bindFramebuffer(gl.FRAMEBUFFER,buffer);
  gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.TEXTURE_2D,texture,0);
  gl.drawBuffers([gl.NONE]);
  gl.readBuffer(gl.NONE);
  if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)
    throw Error('Sun depth attachment unavailable');
  gl.bindFramebuffer(gl.FRAMEBUFFER,null);
  const origin=gl.getUniformLocation(pass,'anchor'),centre=gl.getUniformLocation(surface,'sunOrigin');
  gl.uniform1i(gl.getUniformLocation(surface,'sunMap'),4);
  gl.uniform3f(gl.getUniformLocation(surface,'sunOrigin'),0,10000,0);
  // Immutable meshes share a depth cache. Never bake moving actors into it.
  // The optional renderbuffer uses the same sized format as the sample texture.
  let cache,depth,previous=null,previousAnchor=null;
  function allocate(){
    cache=gl.createFramebuffer();
    depth=gl.createRenderbuffer();
    if(!depth||!cache){cache=null;return;}
    gl.bindFramebuffer(gl.FRAMEBUFFER,cache);
    gl.bindRenderbuffer(gl.RENDERBUFFER,depth);
    gl.renderbufferStorage(gl.RENDERBUFFER,gl.DEPTH_COMPONENT24,size,size);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.RENDERBUFFER,depth);
    gl.drawBuffers([gl.NONE]);gl.readBuffer(gl.NONE);
    gl.bindRenderbuffer(gl.RENDERBUFFER,null);
    if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE){
      gl.deleteFramebuffer(cache);gl.deleteRenderbuffer(depth);cache=depth=null;
    }
  }
  return {
    cast(player,objects,moving,draw){
      if(cache===undefined)allocate();
      // Horizontal quantisation is a whole number of texels at both resolutions.
      // The vertical step keeps the projected .68/.38 offset on the same grid.
      const anchor=player.map((v,i)=>{
        const step=i===1?2.5:4.8;
        return Math.round(v/step)*step;
      });
      const reuse=cache&&previous&&previous.length===objects.length&&
        previous.every((r,i)=>r===objects[i])&&previousAnchor.every((v,i)=>v===anchor[i]);
      gl.bindFramebuffer(gl.FRAMEBUFFER,buffer);
      gl.viewport(0,0,size,size);
      gl.enable(gl.DEPTH_TEST);
      gl.enable(gl.POLYGON_OFFSET_FILL);
      gl.polygonOffset(1.45,2);
      if(!reuse){
        if(cache)gl.bindFramebuffer(gl.FRAMEBUFFER,cache);
        gl.clear(gl.DEPTH_BUFFER_BIT);
      }
      gl.useProgram(pass);
      gl.uniform3fv(origin,anchor);
      // Cull with the same sheared clip volume used by the depth vertex
      // shader. Each static VAO retains a separate shadow index selection.
      const [x,y,z]=anchor, r=1/19.2;
      const volume=[r,0,0,0,.68*r,-.38*r,-1/26,0,0,r,0,0,
        -(x+.68*y)*r,(-z+.38*y)*r,y/26,1];
      if(!reuse)for(const record of objects){
        if(!record.clusters){draw(record);continue;}
        if(!record.lightGroup){
          const {boxes,indices}=record.clusters;
          record.lightGroup={boxes:boxes.map(b=>({...b,active:false})),count:0,
            indices:new Uint32Array(indices.length)};
          record.lightIndices=gl.createBuffer();
        }
        const group=record.lightGroup;
        const dirty=selectClusters(group,volume);
        if(!group.count)continue;
        gl.bindVertexArray(record.vao);
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,record.lightIndices);
        if(dirty)gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,group.indices.subarray(0,group.count),gl.DYNAMIC_DRAW);
        draw(record,group.count);
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,record.indexBuffer);
      }
      if(cache){
        if(!reuse){previous=objects.slice();previousAnchor=anchor;}
        gl.bindFramebuffer(gl.READ_FRAMEBUFFER,cache);
        gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER,buffer);
        gl.blitFramebuffer(0,0,size,size,0,0,size,size,gl.DEPTH_BUFFER_BIT,gl.NEAREST);
      }
      for(const record of moving)draw(record);
      gl.disable(gl.POLYGON_OFFSET_FILL);
      gl.bindFramebuffer(gl.FRAMEBUFFER,null);
      gl.useProgram(surface);
      gl.uniform3fv(centre,anchor);
    },
    dispose(){
      if(cache)gl.deleteFramebuffer(cache);
      if(depth)gl.deleteRenderbuffer(depth);
      gl.deleteFramebuffer(buffer);gl.deleteTexture(texture);gl.deleteProgram(pass);
    }
  };
}
