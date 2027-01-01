import horizon from '../../production/WorldHorizon.nexus?raw';
import layout from '../../production/CityLayout.nexus?raw';
import works from '../../production/Industry.nexus?raw';
import trains from '../../production/Transit.nexus?raw';
import {menuSequence} from './sequence.js';
import planet from '../../production/Planet.nexus?raw';
import well from '../../production/Skywell.nexus?raw';
import wind from '../../production/Wind.nexus?raw';

const menu=import.meta.glob('../../production/menu/*.nexus',{query:'?raw',import:'default',eager:true});
const docs=new Map([planet,well,layout,works,trains,wind,horizon,...Object.values(menu)].map(text=>{
  const doc=JSON.parse(text);
  return [doc.id,doc];
}));
export const planMenu=menuSequence(docs);
