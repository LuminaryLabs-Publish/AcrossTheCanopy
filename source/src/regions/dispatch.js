import {planet} from '../living/planet.js';
import {shaft} from './ecology.js';
import {passageSeconds} from '../living/chronicle.js';
import {season} from '../living/seasons.js';
import { directions, directory, elevation } from './wayfinding.js';
import { districts, wardAt, discovery, ports, planTown, siteFor, hash, nameOf, metric } from './civilization.js';
import { propertyAt } from './plots.js';
import { siteAt } from './atlas.js';
import { button } from './chart.js';

// All mutable civic state is serialized with the existing regional book.
// Unchanged residents are derived from their immutable household number.
const first='Ada Bram Cal Dena Eli Fen Gale Hale Ivo Jem Kit Len Mara Neri Oren Pia Rae Sol Tavi Una Val Wyn'.split(' ');
const last='Ash Bell Cinder Dawes Elm Finch Gable Hearth Islet Jute Kite Linden Moss Noakes Oar Pike Quill Reed Snow Thatch Urn Vale Wren'.split(' ');
const goods=['timber','cord','cloth','brass','resin','hinge'];
const recipes={
  cord:{timber:1},cloth:{cord:2},hinge:{brass:1,resin:1},sail:{cloth:1,hinge:1},
  harness:{cord:2,hinge:1},lantern:{resin:1,brass:1},
};
export function resident(town,n,clock){
  const seed=hash(town.seed,n);
  const district=hash(town.seed,Math.floor(n/4))%town.districts;
  const shift=(clock+seed%120)%120;
  const generation=Math.floor(n/(first.length*last.length));
  const lineage=town.lineage&&generation?
    '-'+last[generation%last.length]+(generation>=last.length?String(1+Math.floor(generation/last.length)):''):'';
  return {id:town.id+'/person/'+n,name:first[n%first.length]+' '+last[(Math.floor(n/first.length)+town.seed)%last.length]+lineage,
    home:Math.floor(n/4)%town.buildings,work:seed%town.buildings,district,
    job:['Keeper','Rigger','Baker','Sailmaker','Pilot','Mechanic','Apprentice','Weaver'][seed%8],
    activity:shift<50?'working':shift<65?'at market':shift<100?'home':'commuting'};
}

const requests=[
  ['A lantern in the fog','My sister uses the window light to find her way back. The wick went dry.','resin','A tiny flame shines on the approach again.'],
  ['The borrowed loom','A snapped drive line stopped the looms. My neighbors are waiting on their wages.','cord','The loom picks up its uneven rhythm.'],
  ['First flight','My apprentice has been stitching scraps together for months. She needs one clean panel.','cloth','A practice wing opens over the rail.'],
  ['An empty seat','The bench cracked after the storm. Our evening singers have nowhere to sit.','timber','Someone starts humming a familiar tune.'],
  ['Second shift','The night crew share a single counterweight. They could cast another with your help.','brass','Both crews can work their own shift.'],
  ['The silent shutter','A window froze shut the day the bells fell quiet. Will you help me open it?','hinge','The room fills with morning air.'],
  ['Storm ledger','The old weather charts are falling apart. I promised to save them.','resin','The storm tracks are legible again.'],
  ['The return basket','My father lowers bread to the next landing every morning. His sling is fraying.','cord','A basket swings down into the mist.'],
  ['Spore fever','Our nursery needs a shade screen before the next fruiting.','cloth','Soft blue light filters through the new shade.'],
  ['An unfinished toy','My son wants to build a little ferry before his grandfather leaves.','timber','A tiny ferry rides a string above the counter.'],
];
// Regional commissions tell a connected history of the public lift.
const register=[
  ['The missing watch','Three bells sounded from a closed station. Take a fresh wick down so we can read the watch log.','resin','The last watch signed out to follow a second signal.'],
  ['Salt for the lower decks','A torn sack put the clinic’s salt on the wind. The next bag needs a double lining.','cloth','The clinic sends the empty sack back full of letters.'],
  ['A school above the fog','The pupils travel an hour for lessons. Their new classroom needs a folding stair.','hinge','The first lesson is a map of the old freight line.'],
  ['The lamp tax','The council charges for each lit sill. Can we hang one long public wick above the night walk?','cord','Fifty families share the light of a single lamp.'],
  ['Freight at midnight','Crates arrive at a landing erased from the records. Take a plank there to replace the missing step.','timber','Footprints lead from the crates to a hidden infirmary.'],
  ['The last orchard','The storm split our only fruiting branch. Bind the sides before the sap dries.','resin','A graft survives. The keepers name it after the storm.'],
  ['The westward line','The freight company took the line but left its brass shoes. A new wheel might still fit.','brass','The empty carriage returns with a red scarf tied to its rail.'],
  ['A song in the shaft','Whistling in the old vent keeps the lift crew awake. A hinged cover should stop it.','hinge','Behind the grille the crew finds a child’s wooden flute.'],
  ['Two keepers','Two families claim the signal tower. Help them rig a second bell pull.','cord','Two different rhythms announce the same safe landing.'],
  ['The displaced loom','The dyers lost a work floor to the expanding depot. Salvaged boards could give them a new one.','timber','The first cloth is stamped with the outline of the old district.'],
  ['The old rain debt','A leak has watered the court gardens at the expense of the kitchens for a century. Seal it.','resin','The kitchen cistern overflows for the first time in living memory.'],
  ['The ferry strike','Pilots want a public manifest before they sail. Bring sailcloth for the names.','cloth','Every passenger can now see which families get priority.'],
  ['A promise to the deep','The growers sent medicine up during the fever. Their water pump still needs a bearing.','brass','Blue mushrooms bloom around the restored pump.'],
  ['The sealed anchorage','A rescue boat lies behind a shutter sealed since the collapse. Help us get it moving.','hinge','Inside, a rescue chart shows the route of the missing watch.'],
  ['The answering bell','A signal just came up from beyond our charts. Hang a line where the missing watch can reach it.','cord','At dawn two keepers step off the lift. A third bell answers below.'],
];
const memories=[
  'The old lift used to stop outside my window.',
  'After the storm we moved in with the night crew.',
  'I still have the ticket from our last trip together.',
  'The registry says this house is empty.',
  'The workshop next door was once a nursery.',
  'I promised the apprentices we would stay through winter.',
  'My mother signed the first charter here.',
  'We used to send messages down on scraps of silk.',
  'I came back when I heard the lift bells.',
  'Only one family on this deck remembers the collapse.',
];

export function task(town,index) {
  const region=index>=100;
  const owner=(index*37)%Math.min(75,town.population);
  const giver=resident(town,owner,0);
  const [name,line,item,end]=region?register[index-100]:requests[index%10];
  const story=region?line:memories[Math.floor(index/10)]+' '+line;
  const start=index%town.blocks, target=(start+1+(index*19)%Math.max(1,town.blocks-1))%town.blocks;
  return {index,giver,start,target,region,title:region?name:name+' · '+giver.name,story,item,end};
}
export const journal=()=>({bag:{timber:3,cord:1,cloth:1,hinge:0,brass:1,resin:1,sail:0,harness:0,lantern:0},
  log:{},orders:{},active:null});
export function validJournal(j){
  return j && j.bag && Object.keys(journal().bag).every(k=>Number.isSafeInteger(j.bag[k])&&j.bag[k]>=0) &&
    [j.log,j.orders].every(o=>o&&typeof o==='object'&&!Array.isArray(o)&&Object.values(o).every(Number.isSafeInteger)) &&
    (j.active===null||Number.isInteger(j.active)&&j.active>=0&&j.active<115);
}
const qty=(bag,items)=>Object.entries(items).map(([k,v])=>'<span class="'+(bag[k]<v?'short':'ready')+'">'+k+' '+bag[k]+'/'+v+'</span>').join(' · ');
const enough=(bag,items)=>Object.entries(items).every(([k,v])=>bag[k]>=v);
function craft(bag,key){
  const inputs=recipes[key];
  if(!Object.hasOwn(recipes,key)||!enough(bag,inputs))return false;
  for(const [k,n] of Object.entries(inputs))bag[k]-=n;
  bag[key]++;
  return true;
}
const here=(s)=>!!discovery(s.site)&&s.p.grounded&&Math.hypot(s.p.x-s.site.x,s.p.z-s.site.z)<7&&Math.abs(s.p.y-s.site.y)<.5;
// Settlement exports are stable. Off-screen scarcity is evaluated from
// the shared market day instead of stepping a process for every shop.
export function market(w,day,log,chronicle){
  const specialty=(w.town.culture.craft+w.district)%goods.length;
  const scarce=(specialty+1+hash(w.town.seed,day,w.district)%5)%goods.length;
  const exportGood=goods[specialty];
  const prices=Object.fromEntries(goods.map((g,i)=>[g,i===scarce && !(w.town.capital&&w.index===0) && !log.story103?2:1]));
  if(chronicle){
    prices[season(day).surplus]=1;
    if(chronicle.finished?.rafts?.choice==='bridge')prices.timber=1;
    if(chronicle.finished?.witness?.choice==='market')prices.cloth=1;
    if(chronicle.finished?.homeward?.choice==='harbour')prices.cord=1;
    if(chronicle.masts[w.id])prices.brass=1;
    if(chronicle.gardens[w.id]?.donated>0)prices.resin=1;
  }
  return {exportGood,prices};
}
const btn=(key,label,off=false)=>button('city-'+key,label,'',off);
export function locationName(site){
  const ward=wardAt(site);
  if(!ward)return nameOf(site);
  const {town,district}=ward;
  return town.name+' · '+(town.rank<3?town.kind:districts[district]);
}
export function context(s){
  if(here(s))return discovery(s.site)[0];
  return propertyAt(s.site,s.p)?.label;
}
export function cityDesk(game) {
  const {s,docked}=game, {book,config}=s;
  const journal=book.civic, {bag}=journal;
  let destinations=[];
  function page(mode){
    const a=s.site,w=wardAt(a),t=w?.town,lot=propertyAt(a,s.p);
    const heading=locationName(a);
    const stock=Object.entries(bag).filter(([,n])=>n).map(([k,v])=>v+' '+k).join(' · ');
    if(mode==='book'){
      return ['Crafting book','<small class="bag">'+stock+'</small><p>Gather glowing bundles with H. Craft parts here. Gear fits as soon as it’s made.</p><div class="folio">'+
        Object.entries(recipes).map(([k,items])=>{
          const upgraded=['sail','harness','lantern'].includes(k);
          const desc=({sail:'Less drag in flight',harness:'Faster running',lantern:'Light in deep groves'})[k]||'Component';
          return '<article><small>'+(upgraded?'Equipment':'Materials')+'</small><h3>'+k[0].toUpperCase()+k.slice(1)+' · '+bag[k]+'</h3><p>'+(upgraded?desc+'<br>':'')+qty(bag,items)+'</p>'+
            btn('make-'+k,upgraded&&bag[k]?'Fitted':'Make '+k,!enough(bag,items)||upgraded&&bag[k])+'</article>';
        }).join('')+'</div>'];
    }
    if(mode==='visit'&&here(s)){
      const [name,action,story,item]=discovery(a);
      return [name,journal.log[a.id]?'<p>'+story+'</p><small>Collected '+item+'</small>':btn('discover',action)];
    }
    if(mode==='visit'&&lot){
      const person=resident(t,lot.n%t.population,book.clock);
      const role=lot.shop?'Shop':lot.workshop?'Workshop':'Household';
      const available=journal.orders[lot.id]!==book.day;
      const {prices,exportGood}=market(w,book.day,journal.log,s.chronicle);
      const item=lot.workshop?market(w,book.day,journal.log,s.chronicle).exportGood:goods[lot.seed%goods.length];
      return [lot.label,'<small>'+role+' · '+heading+' · '+book.credits+' marks</small><p>'+person.name+
        ' · '+person.job+' · '+person.activity+'</p><small>Local export · '+exportGood+'</small><p>'+stock+'</p>'+
        (lot.shop?goods.map(k=>btn('buy-'+k,'Buy '+k+' · '+prices[k]+(prices[k]===1?' mark':' marks'),book.credits<prices[k])).join(''):
          lot.workshop?btn('work','Work a shift · 2 marks + '+item,!available):
            btn('help','Deliver '+item+' · 3 marks',!available||bag[item]<1))+
        (!available?'<p>Come back tomorrow.</p>':'')+button('book','Crafting book')];
    }
    if(mode==='journal'){
      const list=planTown(config,wardAt(siteAt(config,0,0,0)).town).list;
      const t=list[0].town;
      let html='<small>'+Object.keys(journal.log).filter(k=>k.startsWith('story')).length+' of 115 commissions · Braidwood</small>';
      if(journal.active!==null){
        const q=task(t,journal.active),dest=list[q.target], label=districts[dest.district];
        html+='<h3>'+q.title+'</h3><p>'+q.giver.name+' · “'+q.story+'”</p><p>Bring 1 '+q.item+' to '+label+' · landing '+(dest.index+1)+'</p>'+
          btn('finish','Deliver · 5 marks',!docked()||a.id!==dest.id||!bag[q.item])+btn('donate','Give two · fund a public lantern',!docked()||a.id!==dest.id||bag[q.item]<2)+btn('track','Face destination')+btn('drop','Set aside');
      }else if(t.id===w?.town.id){
        for(let i=0;i<115;i++){
          const q=task(t,i);
          if(q.start!==w.index)continue;
          const done=journal.log['story'+i];
          html+='<article><small>'+(q.region?'Regional':'Personal')+' · '+q.giver.name+'</small><h3>'+q.title+'</h3><p>'+(done?q.end:q.story)+'</p>'+
            (done?(done===2?'Public lantern funded':'Completed'):btn('take-'+i,'Accept · '+q.item,!docked()))+'</article>';
        }
      }else html+='<p>Braidwood crews post work on their landing boards.</p>';
      return ['Courier journal',html+button('atlas','Open atlas')];
    }
    let rows='',chart='';
    destinations=[];
    const add=(target,label,travel)=>{
      const n=destinations.push(target)-1;
      const eta=passageSeconds(s,target,metric(target,a));
      rows+='<article class="route"><div><b>'+label+'</b><small>'+directions(s.p,target)+
        (travel&&target.id!==a.id?' · '+(eta>90?Math.round(eta/60)+' min':eta+' s'):'')+'</small></div>'+
        btn('aim-'+n,'Face',a.id===target.id&&docked())+(travel?btn('ride-'+n,'Passage',!docked()||target.id===a.id):'')+'</article>';
    };
    if(w){
      const {list}=planTown(config,t);
      chart=elevation(config,w,s.target)+directory(config,w,docked());
      rows+='<h3>Districts</h3>';
      const active=journal.active!==null&&t.capital?task(t,journal.active):null;
      if(active)add(siteFor(config,list[active.target]),'Commission · landing '+(active.target+1),true);
      for(let i=0;i<t.districts;i++){
        const d=list.find(v=>v.district===i);
        if(d)add(siteFor(config,d),districts[i]+' · '+(d.index+1),true);
      }
    }
    if(config.living){
      rows+='<h3>Skywells</h3>';
      for(const [index,anchor] of planet.skywells.anchors.entries()){
        const well=shaft(config.seed,anchor.i,anchor.k,config.living);
        const point={x:well.x,y:well.top,z:well.z};
        const depth=s.chronicle?.wells?.[well.id];
        rows+='<article class="route"><div><b>'+well.name+'</b><small>'+directions(s.p,point)+
          ' · '+well.radius*2+' m across'+(depth!==undefined?' · Reached '+depth+' m':'')+'</small></div>'+
          btn('well-'+index,'Face')+'</article>';
      }
    }
    rows+='<h3>Trade routes</h3>';
    for(const town of ports(config,a))if(!town.capital)add(siteFor(config,town),town.name+' · '+town.kind,true);
    if(!t?.capital)add(siteAt(config,0,0,0),'Braidwood · Bell Market',true);
    const wild=wildDestination(a);
    if(wild){rows+='<h3>Wilderness lead</h3>';add(wild,discovery(wild)[0],false);}
    return [heading,(t?'<small>'+t.kind+' · '+t.culture.name+' · '+t.buildings+' buildings · '+t.population+' residents · landing '+(w.index+1)+'</small>':'<small>Wild canopy</small>')+
      '<div class="atlas-spread"><div>'+chart+'<p>Take passage from a round deck or face a destination and glide.</p>'+
        button('journal','Courier journal')+button('recall','Return to '+nameOf(s.home))+
        (s.target?btn('clear','Clear bearing'):'')+'</div><div>'+rows+'</div></div>'];
  }
  function aim(a){
    s.target=a;
    s.yaw=Math.atan2(s.p.x-a.x,s.p.z-a.z);
    s.pitch=Math.max(-.72,Math.min(.42,Math.atan2(a.y-s.p.y,Math.hypot(s.p.x-a.x,s.p.z-a.z))));
  }
  function action(key) {
    const [verb,param]=key.split('-'), n=Number(param);
    const a=s.site,w=wardAt(a),lot=propertyAt(a,s.p);
    let note='';
    if(verb==='clear'){s.target=null;return null;}
    if(verb==='well'&&config.living&&Number.isInteger(n)&&planet.skywells.anchors[n]){
      const {i,k}=planet.skywells.anchors[n],well=shaft(config.seed,i,k,config.living);
      aim({name:well.name,id:'well/'+well.id,x:well.x,y:well.top,z:well.z});
      return null;
    }
    if(verb==='track'&&journal.active===null)return 'No active commission';
    if(verb==='aim'||verb==='ride'||verb==='local'||verb==='track'){
      const dest=verb==='local'&&w?planTown(config,w.town).list[n]:
        verb==='track'?planTown(config,wardAt(siteAt(config,0,0,0)).town).list[task(wardAt(siteAt(config,0,0,0)).town,journal.active).target]:destinations[n];
      if(dest){
        const target=siteFor(config,dest);
        if(verb==='aim'||verb==='track')aim(target);
        else {game.passage(target);s.target=null;}
      }
      return null;
    }
    const equipment=['sail','harness','lantern'].includes(param);
    if(verb==='make'&&equipment&&bag[param])return 'Unavailable';
    if(verb==='make'&&craft(bag,param)){
      journal.log['made-'+param]=1;
      note='Crafted '+param;
    }else if(verb==='discover'&&here(s)&&!journal.log[a.id]){
      journal.log[a.id]=1;bag[discovery(a)[3]]++;note='Discovery recorded';
    }else if(verb==='buy'&&lot?.shop&&goods.includes(param)&&book.credits>=market(w,book.day,journal.log,s.chronicle).prices[param]){
      bag[param]++;book.credits-=market(w,book.day,journal.log,s.chronicle).prices[param];note='Bought '+param;
    }else if(lot&&journal.orders[lot.id]!==book.day&&['work','help'].includes(verb)){
      const item=lot.workshop?market(w,book.day,journal.log,s.chronicle).exportGood:goods[lot.seed%goods.length];
      if(verb==='work'&&lot.workshop){bag[item]++;book.credits+=2;note='Shift complete · '+item;}
      if(verb==='help'&&!lot.shop&&!lot.workshop&&bag[item]){bag[item]--;book.credits+=3;note='Delivered '+item;}
      if(note)journal.orders[lot.id]=book.day;
    }else if(verb==='drop'){journal.active=null;s.target=null;note='Commission set aside';}
    else if(w?.town.capital&&docked()){
      if(verb==='take'&&journal.active===null&&Number.isInteger(n)&&n>=0&&n<115&&task(w.town,n).start===w.index&&!journal.log['story'+n]){
        journal.active=n; s.target=siteFor(config,planTown(config,w.town).list[task(w.town,n).target]);note='Commission accepted';
      }else if((verb==='finish'||verb==='donate')&&journal.active!==null){
        const q=task(w.town,journal.active);
        const amount=verb==='donate'?2:1;
        if(q.target===w.index&&bag[q.item]>=amount){
          bag[q.item]-=amount;
          journal.log['story'+q.index]=amount;
          if(amount===2)journal.log['beacon/'+a.id]=1;
          else book.credits+=5;
          journal.active=null;s.target=null;note=q.end;
        }
      }
    }
    game.save();
    return note||'Unavailable';
  }
  return {page,action};
}
const marked=new WeakMap();
function wildDestination(site){
  if(marked.has(site))return marked.get(site);
  let best=null,dist=Infinity;
  for(let j=0;j>=-2;j--)for(let i=-5;i<=5;i++)for(let k=-5;k<=5;k++){
    const a=siteAt(site.config,site.i+i,site.j+j,site.k+k);
    if(a!==site && discovery(a)&&metric(a,site)<dist){dist=metric(a,site);best=a;}
  }
  marked.set(site,best);
  return best;
}
