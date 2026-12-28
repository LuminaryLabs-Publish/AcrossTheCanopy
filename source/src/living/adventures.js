// Regional chapters are authored as records with explicit world conditions.
// The two legacy stories keep their own controllers. New chapters need no JS.
const key=/^[a-z][a-z0-9_]*$/;
const goods=new Set(['timber','cord','cloth','brass','resin','hinge','credits']);
const eventFacts=new Set(['landings','masts','gardens','delivered','day','commissions','flight','thermals','depth','gathered','shared','lantern','lift','signal']);
export function validateScene(chapter){
  const scene=chapter.scene;
  if(!scene)return false;
  const variants=Object.keys(chapter.outcomes);
  if(!scene.body?.trim()||!scene.options||Object.keys(scene.options).length!==variants.length||
     (scene.site!==undefined&&!/^-?\d+:-?\d+:-?\d+$/.test(scene.site)))return false;
  const valid=(v,allow)=>Object.entries(v??{}).every(([k,n])=>allow.has(k)&&Number.isSafeInteger(n)&&n>=0);
  return variants.every(k=>key.test(k)&&Object.hasOwn(scene.options,k)&&scene.options[k]?.label?.trim()&&
    valid(scene.options[k].needs,eventFacts)&&valid(scene.options[k].cost,goods));
}
export function unmet(s,chapter,choice){
  const c=s.chronicle,b=s.book,option=chapter.scene.options[choice];
  if(!option)return ['Unknown choice'];
  if(chapter.scene.site&&chapter.scene.site!==s.site.id)return ['Landing '+chapter.scene.site];
  const facts={landings:Object.keys(c.visits).length,masts:Object.keys(c.masts).length,gardens:Object.keys(c.gardens).length,
    delivered:b.delivered,day:b.day,commissions:Object.keys(b.civic.log).filter(x=>x.startsWith('story')).length,
    thermals:Number(!!c.field?.notes.lift),depth:Number(!!c.field?.notes.deep),gathered:c.field?.gathered??0,
    shared:Object.values(c.gardens).reduce((total,x)=>total+x.donated,0),
    lantern:b.civic.bag.lantern,lift:Number(!!c.finished.lift),signal:Number(!!c.finished.signal),
    flight:Number(c.flight!=='walking')};
  const missing=[];
  for(const [k,n] of Object.entries(option.needs??{}))if(facts[k]<n)missing.push(k+' '+facts[k]+'/'+n);
  for(const [k,n] of Object.entries(option.cost??{})){
    const held=k==='credits'?b.credits:b.civic.bag[k];
    if(held<n)missing.push(k+' '+held+'/'+n);
  }
  return missing;
}
export function resolveScene(s,chapter,choice){
  const c=s.chronicle,b=s.book;
  if(!chapter.scene||c.active!==chapter.id||c.paused||c.finished[chapter.id]||
    !Object.hasOwn(chapter.outcomes,choice)||unmet(s,chapter,choice).length)return false;
  const option=chapter.scene.options[choice];
  for(const [items,sign] of [[option.cost??{},-1],[chapter.outcomes[choice],1]]){
    for(const [k,n] of Object.entries(items)){
      const owner=k==='credits'?b:b.civic.bag;
      owner[k]+=n*sign;
    }
  }
  c.finished[chapter.id]={choice,day:b.day};
  c.active=null;
  return true;
}
