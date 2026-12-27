import {makeTextureData} from './surface.js';
import {barkMips} from './bc1.js';

self.onmessage=({data:{size,compress}})=>{
  const {data,normal}=makeTextureData(0,size);
  const levels=compress?barkMips(data,size):[data];
  self.postMessage({normal,levels},[normal.buffer,...levels.map(m=>m.buffer)]);
};
