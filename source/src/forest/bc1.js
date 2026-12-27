// Opaque, sRGB BC1 blocks for warm bark. Select endpoints along luminance,
// then interpolate four palette entries. Each mip includes whole edge blocks.
export function encodeBark(data,size) {
  const side=Math.ceil(size/4), bytes=new Uint8Array(side*side*8);
  if(data.length!==size*size*4) throw RangeError('Expected a square RGBA image');
  let offset=0;
  const colors=new Uint16Array(16);
  for(let y=0;y<size;y+=4) for(let x=0;x<size;x+=4) {
    let lo=1024,hi=-1,a=0,b=0;
    for(let n=0;n<16;n++) {
      const i=(Math.min(y+(n>>2),size-1)*size+Math.min(x+(n&3),size-1))*4;
      const value=data[i]+2*data[i+1]+data[i+2];
      const rgb=((data[i]&248)<<8)|((data[i+1]&252)<<3)|(data[i+2]>>3);
      colors[n]=value;
      if(value<lo){lo=value;b=rgb;}
      if(value>hi){hi=value;a=rgb;}
    }
    const swap=a<b;
    bytes[offset++]=Math.max(a,b)&255;
    bytes[offset++]=Math.max(a,b)>>8;
    bytes[offset++]=Math.min(a,b)&255;
    bytes[offset++]=Math.min(a,b)>>8;
    let word=0;
    if(a!==b)for(let n=0;n<16;n++){
      const k=Math.round(3*(colors[n]-lo)/Math.max(1,hi-lo));
      const t=swap?3-k:k;
      word|=(t===3?0:t===0?1:t===2?2:3)<<(n*2);
    }
    for(let n=0;n<4;n++)bytes[offset++]=(word>>>(8*n))&255;
  }
  return bytes;
}

export function barkMips(source,size) {
  const mips=[];
  let data=source;
  while(size>=1){
    mips.push(encodeBark(data,size));
    if(size===1)break;
    const next=new Uint8Array(size*size);
    let cursor=0;
    for(let y=0;y<size;y+=2) for(let x=0;x<size;x+=2){
      const i=4*(y*size+x),j=i+4*size;
      for(let c=0;c<3;c++){
        const a=data[i+c],b=data[i+4+c],d=data[j+c],e=data[j+4+c];
        next[cursor++]=Math.sqrt((a*a+b*b+d*d+e*e)/4);
      }
      next[cursor++]=255;
    }
    data=next;
    size/=2;
  }
  return mips;
}
