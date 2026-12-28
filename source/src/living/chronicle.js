import {validField,fieldAction} from './field.js';
import {validateScene,resolveScene} from './adventures.js';
import {districtState} from './seasons.js';
import campaign from '../../data/campaign.json' with {type:'json'};
import {SAVE_SCHEMA} from '../game/content.js';
export {campaign};

const goods=['timber','cord','cloth','brass','resin','hinge'];
const validPrice=(p,allowed)=>p && typeof p==='object' && !Array.isArray(p) &&
  Object.entries(p).every(([k,n])=>allowed.includes(k)&&Number.isSafeInteger(n)&&n>0);
const routes={lift:'?world=lift',signal:'?story=signal&resume=1'};
const address=/^-?\d+:-?\d+:-?\d+$/;
const object=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
const choices=id=>campaign.chapters.find(c=>c.id===id)?.outcomes??{};

export function validateCampaign(def=campaign){
  const ids=new Set();
  if(def.version!==1||!(def.walkMetres>0&&Number.isFinite(def.walkMetres))||
    !Number.isSafeInteger(def.targetMinutes)||def.targetMinutes<1||
    !validPrice(def.garden.cost,goods)||!goods.includes(def.garden.goods)||
    !validPrice(def.project.cost,goods)||!(def.project.passageFactor>0&&def.project.passageFactor<=1))throw Error('Invalid campaign contract');
  for(const chapter of def.chapters){
    const {id,title,requires,outcomes}=chapter;
    if(!/^[a-z][a-z-]*$/.test(id)||ids.has(id)||!title?.trim()||
      ['pause','leave','free','fit','mast','return','garden','harvest','share','constructor'].includes(id)||
      (Object.hasOwn(routes,id)?!!chapter.scene:!validateScene(chapter))||
      !Array.isArray(requires)||!requires.every(edge=>ids.has(edge.id)&&
        (!edge.choice||Object.hasOwn(def.chapters.find(c=>c.id===edge.id).outcomes,edge.choice)))||
      !object(outcomes)||!Object.keys(outcomes).length||
      !Object.values(outcomes).every(x=>validPrice(x,[...goods,'credits'])))throw Error('Invalid chapter '+id);
    ids.add(id);
  }
  for(const id of Object.keys(routes))if(!ids.has(id))throw Error('Missing story '+id);
  return def.version;
}
export const freshLog=(free=false)=>({version:1,flight:free?'free':'walking',walked:0,
  active:null,finished:{},masts:{},gardens:{},visits:{},paused:false});
export function validLog(c,day=Number.MAX_SAFE_INTEGER){
  if(c?.field!==undefined&&!validField(c.field,day))return false;
  if(!object(c)||c.version!==1||!['walking','earned','free'].includes(c.flight)||
    !Number.isFinite(c.walked)||c.walked<0||c.walked>campaign.walkMetres||
    (c.flight==='earned'&&c.walked<campaign.walkMetres)||typeof c.paused!=='boolean'||
    !object(c.finished)||!Object.entries(c.finished).every(([id,v])=>object(v)&&Object.hasOwn(choices(id),v.choice)&&
      Number.isSafeInteger(v.day)&&v.day>0&&v.day<=day)||!(c.active===null||campaign.chapters.some(ch=>ch.id===c.active)&&!Object.hasOwn(c.finished,c.active)))return false;
  if(c.wells!==undefined&&(!object(c.wells)||!Object.entries(c.wells).every(([k,n])=>
    /^-?\d+,-?\d+$/.test(k)&&Number.isSafeInteger(n)&&n>=0)))return false;
  if(!object(c.gardens)||!Object.entries(c.gardens).every(([id,g])=>address.test(id)&&object(g)&&
    [g.day,g.last,g.donated].every(n=>Number.isSafeInteger(n)&&n>=0)&&g.day>0&&g.last>=g.day&&g.last<=day))return false;
  return [c.masts,c.visits].every(table=>object(table)&&Object.entries(table).every(([id,when])=>
    address.test(id)&&Number.isSafeInteger(when)&&when>0&&when<=day));
}
export function canStart(c,chapter){
  return !c.finished[chapter.id]&&!c.paused&&chapter.requires.every(x=>c.finished[x.id]&&
    (!x.choice||c.finished[x.id].choice===x.choice))&&(!c.active||c.active===chapter.id);
}
export function canBuild(s){
  return !s.chronicle.masts[s.site.id]&&Object.entries(campaign.project.cost).every(([k,v])=>s.book.civic.bag[k]>=v);
}
export function survey(s){
  const c=s.chronicle,w=s.site.well,p=s.p;
  if(!c||!w?.name||p.y>w.top||p.y<w.bottom||Math.hypot(p.x-w.x,p.z-w.z)>w.radius)return;
  c.wells??={};
  c.wells[w.id]=Math.max(c.wells[w.id]??0,Math.floor(w.top-p.y));
  if(s.target?.id==='well/'+w.id)s.target=null;
}
export function recordWalk(c,metres){
  if(c?.flight!=='walking'||!Number.isFinite(metres))return;
  c.walked=Math.min(campaign.walkMetres,c.walked+Math.max(0,metres));
}
export function actOnLog(s,action,docked){
  const c=s.chronicle;
  if(!c)return;
  if(action==='gather'||action==='mend')return fieldAction(s,action,docked);
  if(action==='pause'){c.paused=!c.paused;return c.paused?'Campaign paused. Explore freely.':'Journal open.';}
  if(action==='leave'){c.active=null;return 'Adventure set aside. Its own save is safe.';}
  if(action==='free'&&c.flight==='walking'){c.flight='free';return 'Free flight enabled.';}
  if(!docked)return 'Return to a round landing first.';
  if(action==='fit'&&c.flight==='walking'&&c.walked>=campaign.walkMetres&&s.book.rig==='glider'){
    c.flight='earned';return 'Glider fitted. Press G near the edge to launch.';
  }
  if(action==='mast'&&canBuild(s)){
    for(const [k,v] of Object.entries(campaign.project.cost))s.book.civic.bag[k]-=v;
    c.masts[s.site.id]=s.book.day;
    return 'Signal lit. Cable crews can travel faster to and from this deck.';
  }
  if(action==='garden'&&!c.gardens[s.site.id]){
    const cost=Object.entries(campaign.garden.cost),bag=s.book.civic.bag;
    if(!cost.every(([k,n])=>bag[k]>=n))return 'Gather the materials first.';
    for(const [k,n] of cost)bag[k]-=n;
    c.gardens[s.site.id]={day:s.book.day,last:s.book.day,donated:0};
    return 'Nursery planted. Check the baskets after the next three dawns.';
  }
  if(action==='harvest'||action==='share'){
    const {supply,nursery}=districtState(s.site,s.book,c);
    if(!supply)return 'The baskets are empty.';
    nursery.last=s.book.day;
    if(action==='share'){
      nursery.donated+=supply;
      return supply+' bundles delivered to the local workshop.';
    }
    s.book.civic.bag[campaign.garden.goods]+=supply;
    return 'Harvested '+supply+' '+campaign.garden.goods+'.';
  }
  if(action.startsWith('resolve:')){
    const current=campaign.chapters.find(x=>x.id===c.active);
    const key=action.slice(8);
    if(current&&resolveScene(s,current,key)){
      const prize=Object.entries(current.outcomes[key]).map(([k,n])=>'+'+n+' '+k).join(' · ');
      return current.scene.options[key].label+' · '+prize;
    }
  }
  const chapter=campaign.chapters.find(x=>x.id===action);
  if(chapter?.scene&&canStart(c,chapter)){c.active=action;return chapter.title;}
  if(chapter&&canStart(c,chapter)&&Object.hasOwn(routes,action)){
    c.active=action;
    return {route:routes[action]};
  }
  return 'Requirements not met.';
}

// Import only the outcome from the adventure deliberately selected on this world.
// A receipt and the reward are committed together in the parent slot.
export function collectOutcome(s,storage){
  const c=s.chronicle,id=c?.active;
  if(!id||!Object.hasOwn(routes,id)||c.paused||c.finished[id])return false;
  let choice;
  try{
    if(id==='signal'){
      const envelope=JSON.parse(storage.getItem('across-the-canopy:greybox:autosave'));
      if(envelope?.schema==='atc.storage-envelope/1'&&envelope.payload?.schema===SAVE_SCHEMA&&
        envelope.payload.completed===true)choice=envelope.payload.choice;
    }else if(id==='lift'){
      const save=JSON.parse(storage.getItem('atc-lift-v1'));
      if(save?.version===1)choice=save.campaign?.ending;
    }
  }catch{return false;}
  if(!Object.hasOwn(choices(id),choice))return false;
  for(const [k,v] of Object.entries(choices(id)[choice])){
    const dest=k==='credits'?s.book:s.book.civic.bag;
    dest[k]+=v;
  }
  c.finished[id]={choice,day:s.book.day};
  c.active=null;
  return true;
}
export function passageSeconds(s,target,distance){
  const m=s.chronicle?.masts;
  const route=s.chronicle?.finished?.rafts?.choice==='ferry' ? .88 : 1;
  const factor=m&&(m[s.site.id]||m[target.id])?campaign.project.passageFactor:1;
  return Math.max(3,Math.round(distance*factor*route/25));
}
