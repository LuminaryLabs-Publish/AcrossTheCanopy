import {makeTextureData} from './surface.js';
import {barkMips} from './bc1.js';
import {rgbaMips} from './residency.js';

self.onmessage=({data:{size,kind,compress}})=>{
  const {data,normal}=makeTextureData(kind,size);
  const color=compress?barkMips(data,size):rgbaMips(data,size,true);
  const relief=rgbaMips(normal,size);
  self.postMessage({color,relief},[...color,...relief].map(m=>m.buffer));
};
