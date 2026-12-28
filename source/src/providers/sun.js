import {selectClusters} from './forest-clusters.js';
// A sheared orthographic light volume. Ground texels stay square, and slide
// only in whole texel increments to avoid crawl on long bridge crossings.
export function sunPass(gl,program,surface,software,dual) {
  const inner=cascade(gl,program,surface,software,1);
  const outer=dual ? cascade(gl,program,surface,software,4) : null;
  gl.uniform1i(gl.getUniformLocation(surface,'wideMap'),outer?12:4);
  gl.uniform1i(gl.getUniformLocation(surface,'twoSplits'),Number(!!outer));
  return {
    cast(player,objects,moving,draw){
      outer?.cast(player,objects,[],draw);
      inner.cast(player,objects,moving,draw);
    },
    dispose(){outer?.dispose();inner.dispose();}
  };
}

function cascade(gl,program,surface,software,scale) {
  const reach=19.2*scale, height=26*scale, unit=scale===1?4:12;
  const size=software?768:1536;
  const vs=`#version 300 es
  layout(location=0) in vec3 position;
  layout(location=2) in vec2 uv;
  layout(location=3) in vec2 materialShade;
  uniform vec3 anchor;
  void main(){
    // The closed foliage core casts the stable shadow. Exclude moving
    // frond rectangles, fire and smoke from both depth caches.
    float id=materialShade.x;
    if((id>=31.&&id<=34.)||id==36.||id==37.){
      gl_Position=vec4(2.,2.,2.,1.);
      return;
    }
    vec3 p=position-anchor;
    gl_Position=vec4((p.xz+vec2(.68,-.38)*p.y)/${reach.toFixed(1)},-p.y/${height.toFixed(1)},1.);
  }`;
  const pass=program(gl,vs,`#version 300 es
    precision mediump float;
    void main(){}`);
  const texture=gl.createTexture(),buffer=gl.createFramebuffer();
  gl.activeTexture(gl.TEXTURE0+unit);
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
  const origin=gl.getUniformLocation(pass,'anchor'),centre=gl.getUniformLocation(surface,scale===1?'sunOrigin':'wideOrigin');
  gl.uniform1i(gl.getUniformLocation(surface,scale===1?'sunMap':'wideMap'),unit);
  gl.uniform3f(centre,0,10000,0);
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
      if(scale===1&&cache===undefined)allocate();
      // Horizontal quantisation is a whole number of texels at both resolutions.
      // The vertical step keeps the projected .68/.38 offset on the same grid.
      const anchor=player.map((v,i)=>{
        const step=(i===1?2.5:4.8)*scale;
        return Math.round(v/step)*step;
      });
      const reuse=previous&&previous.length===objects.length&&
        previous.every((r,i)=>r===objects[i])&&previousAnchor.every((v,i)=>v===anchor[i]);
      if(scale!==1 && reuse)return;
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
      const [x,y,z]=anchor, r=1/reach;
      const volume=[r,0,0,0,.68*r,-.38*r,-1/height,0,0,r,0,0,
        -(x+.68*y)*r,(-z+.38*y)*r,y/height,1];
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

        gl.bindFramebuffer(gl.READ_FRAMEBUFFER,cache);
        gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER,buffer);
        gl.blitFramebuffer(0,0,size,size,0,0,size,size,gl.DEPTH_BUFFER_BIT,gl.NEAREST);
      }
      if(!reuse && (cache||scale!==1)){previous=objects.slice();previousAnchor=anchor;}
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
