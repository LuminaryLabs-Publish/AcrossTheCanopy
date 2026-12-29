// Sections are in projected metres. The nearest forecast section requests
// the shared atlas, while derivatives choose the mip for each visible pixel.
export const policy=Object.freeze({
  base:1024, bark:4096, leaf:2048, near:32, middle:116, hysteresis:1.22,
  releaseFrames:150, transitionFrames:12
});
export function demand(distance,previous=0){
  const {near,middle,hysteresis}=policy;
  return distance<near*(previous===2?hysteresis:1)?2:
    distance<middle*(previous?hysteresis:1)?1:0;
}
export function mipSizes(width){
  if(!Number.isInteger(width)||width<1||width>4096||(width&(width-1)))throw RangeError('Expected a power-of-two atlas');
  return Array.from({length:Math.log2(width)+1},(_,i)=>width>>i);
}
export function residencyPlan(compressed){
  const sum=(size,block=false)=>mipSizes(size).reduce((n,w)=>n+(block?Math.ceil(w/4)**2*8:w*w*4),0);
  const coarse=sum(policy.base)*5;
  const bark=sum(policy.bark,compressed)+sum(policy.bark);
  const leaf=sum(policy.leaf)*2;
  return {coarse,bark,leaf,peak:coarse+bark+leaf};
}

// Encode the complete tail off the render thread. Normal RGB stays signed
// around 0.5 and its alpha retains occlusion. Albedo is sRGB.
export function rgbaMips(source,size,albedo=false){
  const levels=[source];
  for(let w=size;w>1;w>>=1){
    const a=levels.at(-1),b=new Uint8Array(w*w);
    let at=0;
    for(let y=0;y<w;y+=2)for(let x=0;x<w;x+=2){
      for(let c=0;c<4;c++){
        const i=4*(y*w+x)+c,j=i+w*4;
        const p=a[i],q=a[i+4],r=a[j],s=a[j+4];
        b[at++]=albedo&&c<3?Math.round(Math.sqrt((p*p+q*q+r*r+s*s)/4)):(p+q+r+s+2)>>2;
      }
    }
    levels.push(b);
  }
  return levels;
}
