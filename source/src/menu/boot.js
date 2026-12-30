import {menuSequence} from './sequence.js';
import planet from '../../production/Planet.nexus?raw';
import well from '../../production/Skywell.nexus?raw';
import wind from '../../production/Wind.nexus?raw';

const menu=import.meta.glob('../../production/menu/*.nexus',{query:'?raw',import:'default',eager:true});
const docs=new Map([planet,well,wind,...Object.values(menu)].map(text=>{
  const doc=JSON.parse(text);
  return [doc.id,doc];
}));
export const planMenu=menuSequence(docs);
