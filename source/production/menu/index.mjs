import {readFileSync,readdirSync} from 'node:fs';
import {menuSequence} from '../../src/menu/sequence.js';

// Browser boot uses the same documents via Vite's raw imports. Keep node:fs
// outside that bundle. WorldBuild and the title are separate Sequence roots.
export function menuDocuments(){
  const dir=new URL('./',import.meta.url);
  const entries=['../Planet.nexus','../Skywell.nexus','../CityLayout.nexus','../Industry.nexus','../Transit.nexus','../Wind.nexus','../WorldHorizon.nexus',
    ...readdirSync(dir).filter(f=>f.endsWith('.nexus'))];
  const docs=new Map();
  for(const path of entries){
    const doc=JSON.parse(readFileSync(new URL(path,dir),'utf8'));
    if(path.split('/').at(-1)!==doc.id+'.nexus'||docs.has(doc.id))throw Error('Invalid menu identity '+path);
    docs.set(doc.id,doc);
  }
  return docs;
}
export const replayMenu=()=>menuSequence(menuDocuments())({width:3840,height:2160,record:true});
