// A small, seam-continuous environment map. The diffuse sky and forest
// silhouettes are independent of the main light (evaluated by the BRDF).
export function skyProbe(gl, surface) {
  const n=64, cube=gl.TEXTURE_CUBE_MAP, texture=gl.createTexture();
  gl.activeTexture(gl.TEXTURE13);
  gl.bindTexture(cube,texture);
  const texels=new Uint8Array(n*n*4);
  const directions=[
    (u,v)=>[1,-v,-u],(u,v)=>[-1,-v,u],(u,v)=>[u,1,v],
    (u,v)=>[u,-1,-v],(u,v)=>[u,-v,1],(u,v)=>[-u,-v,-1]
  ];
  for(let face=0;face<6;face++){
    for(let j=0;j<n;j++)for(let i=0;i<n;i++){
      const p=directions[face]((2*i+1)/n-1,(2*j+1)/n-1);
      const l=Math.hypot(...p), x=p[0]/l,y=p[1]/l,z=p[2]/l;
      const veil=.16*Math.sin(14*x+6*z)*Math.sin(11*z-5*x)+.11*Math.sin(36*x+17*z);
      const sky=Math.min(1,Math.max(0,(y+.01+veil)*4));
      const haze=Math.exp(-3*Math.abs(y));
      const warm=Math.pow(Math.max(0,-.55*x+.72*y+.4*z),18);
      const pixel=(j*n+i)*4;
      for(let k=0;k<3;k++){
        const canopy=[.095,.17,.125][k]*(1.2+veil+.5*y);
        const dome=[.29,.56,.78][k]+haze*[.56,.31,.07][k]+warm*[.58,.34,.09][k];
        texels[pixel+k]=Math.round(255*Math.min(1,canopy*(1-sky)+sky*dome));
      }
      texels[pixel+3]=255;
    }
    gl.texImage2D(gl.TEXTURE_CUBE_MAP_POSITIVE_X+face,0,gl.RGBA8,n,n,0,gl.RGBA,gl.UNSIGNED_BYTE,texels);
  }
  gl.generateMipmap(cube);
  gl.texParameteri(cube,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(cube,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
  gl.uniform1i(gl.getUniformLocation(surface,'canopyProbe'),13);
  return ()=>gl.deleteTexture(texture);
}
