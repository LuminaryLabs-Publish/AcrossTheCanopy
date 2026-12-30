import {prefix,unpack,worldKey} from '../regions/journey.js';
import {makeConfig} from '../regions/atlas.js';
import {currentRecipe} from '../living/foundations.js';

const primary=prefix+'world:',duplicate=prefix+'journey:',selected=prefix+'selectedJourney';
export const preferencesKey=prefix+'bookOptions';
const origin=()=>makeConfig(41731,currentRecipe);
// Number playthroughs locally. Never display storage IDs or rely on list order.
const ordinal=id=>id.startsWith(duplicate)?Number(id.slice(duplicate.length).split(':')[0])||2:1;
function nextSlot(storage){
  let n=1;
  for(let i=0;i<storage.length;i++){
    const id=storage.key(i);
    if(id?.startsWith(duplicate))n=Math.max(n,ordinal(id));
  }
  return n+1;
}

export function listJourneys(storage){
  const slots=[];
  let damaged=0,unavailable=!storage;
  try{
    if(storage){
      const chosen=storage.getItem(selected);
      const last=storage.getItem(prefix+'last');
      for(let i=0;i<storage.length;i++){
        const id=storage.key(i);
        if(!id?.startsWith(primary)&&!id?.startsWith(duplicate))continue;
        const raw=storage.getItem(id);
        try{
          const source=JSON.parse(raw).config;
          const config=makeConfig(source.seed,source);
          const key=worldKey(config);
          if(id!==key&&!(id.startsWith(duplicate)&&key===worldKey(origin())))throw Error('Wrong slot');
          const data=unpack(config,raw);
          const active=last===JSON.stringify(config);
          slots.push({id,config,raw,day:data.book.day,journey:ordinal(id),
            progress:data.passage?.pilot.gliding?'In flight':data.passage?'Skywell':'On deck',
            order:active&&id===chosen?0:active&&id===key?1:active?2:3});
        }catch{damaged++}
      }
    }
  }catch{unavailable=true}
  slots.sort((a,b)=>a.order-b.order||a.id.localeCompare(b.id));
  return {slots,damaged,unavailable};
}

// Keep the exact campaign recipe and opening even on the second playthrough.
// Adapt only this journey's storage key. Existing world data stays byte-for-byte
// intact and journey.save retains its concurrent-writer check on the real slot.
export function openJourney(storage,slot,makeID=()=>crypto.randomUUID()){
  const config=slot?.config??origin(),key=worldKey(config);
  if(!storage)return {config};
  const id=slot?.id??(storage.getItem(key)===null?key:duplicate+nextSlot(storage)+':'+makeID());
  const expected=slot?.raw??null;
  function verify(){
    if(storage.getItem(id)!==expected)throw Error('Journey changed in another tab. Reopen Load Game.');
  }
  verify();
  if(slot)unpack(config,expected);
  const map=k=>k===key?id:k;
  const scoped={
    get length(){return storage.length},
    key:i=>storage.key(i),
    getItem:k=>storage.getItem(map(k)),
    removeItem:k=>storage.removeItem(map(k)),
    setItem(k,value){
      storage.setItem(map(k),value);
      if(k===prefix+'last'){
        if(value===JSON.stringify(config))storage.setItem(selected,id);
        else storage.removeItem(selected);
      }
    }
  };
  return {config,storage:scoped,verify};
}
