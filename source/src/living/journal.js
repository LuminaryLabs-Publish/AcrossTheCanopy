import spec from '../../data/expedition.json' with {type:'json'};
import {unmet} from './adventures.js';
import {districtState} from './seasons.js';
import {nameOf} from '../regions/civilization.js';
import {safe,button} from '../regions/chart.js';
import {campaign,canStart,canBuild} from './chronicle.js';
import {skyState,succession} from './planet.js';

export function walkHint(c){
  const left=Math.ceil(campaign.walkMetres-c.walked);
  return left>0?'Walk '+left+' m on deck · WASD or the stick':'Open Journal · Fit your glider';
}
export function fieldJournal(game){
  const {chronicle:c,site,book}=game.s;
  const weather=skyState(site,book.clock),forest=succession(site,book.day);
  const day=c.masts[site.id],docked=game.docked();
  const count=Object.keys(c.visits).length;
  const district=districtState(site,book,c);
  let html='<div class="leaflet"><div class="loghead"><small>'+district.season.toUpperCase()+' · YEAR '+district.year+' · DAY '+book.day+' &nbsp; / &nbsp; '+
    count+(count===1?' LANDING':' LANDINGS')+'</small><h3>'+safe(nameOf(site))+'</h3>'+
    '<span>'+weather.label+' · '+weather.visibility+' m visibility · '+forest.phase+'</span></div>';
  if(c.flight==='walking'){
    html+='<article><h3>First flight</h3><p>'+(!docked?'Return to a landing to fit your glider.':
      book.rig!=='glider'?'Change out of your freight frame at the deck.':
      c.walked<campaign.walkMetres?walkHint(c):'You’re ready. Fit your glider, then press G at the edge.')+'</p>'+
      '<progress aria-label="Flight training" max="'+campaign.walkMetres+'" value="'+c.walked+'"></progress>'+
      button('log-fit','Fit glider','gold',!docked||book.rig!=='glider'||c.walked<campaign.walkMetres)+button('log-free','Skip to free flight')+'</article>';
  }else{
    html+='<p>'+(c.flight==='earned'?'Flight training complete':'Free flight')+' · '+book.delivered+' delivered · '+book.credits+' marks</p>';
  }
  if(c.field){
    const f=c.field, bag=book.civic.bag;
    const next=campaign.chapters.find(q=>q.scene&&canStart(c,q));
    if(next&&!c.active)html+='<article><h3>Next · '+safe(next.title)+'</h3><p>'+safe(next.scene.body)+'</p>'+
      button('log-'+next.id,'Hear the crew','gold',!docked)+'</article>';
    html+='<details class="satchel"><summary>Pack · '+f.condition+'% wing integrity · '+f.gathered+' gathered</summary>'+
      '<div class="stores">'+Object.entries(bag).map(([k,v])=>'<div><b>'+v+'</b> '+safe(k)+'<small>'+
        safe(spec.equipment[k]??spec.materials[k]?.use??(k==='hinge'?'Fits a reinforced sail.':'Patch your wing.'))+'</small></div>').join('')+'</div>'+
      button('log-mend','Mend · 1 resin + 1 cloth','',!docked||f.condition===100||bag.resin<1||bag.cloth<1)+
      button('book','Workshop')+'</details>';
    html+='<details><summary>What I’ve learned · '+Object.keys(f.notes).length+'</summary><p>H · Take a glowing bundle on a landing or branch.</p>'+
      Object.keys(f.notes).map(k=>'<p>'+safe(spec.notes[k])+'</p>').join('')+'</details>';
  }
  html+='<article><h3>Adventures</h3><p>Return to this world after each journey. Your choices stay with this save.</p>';
  for(const chapter of campaign.chapters){
    const receipt=c.finished[chapter.id];
    if(chapter.scene&&!receipt&&(!c.field||(!canStart({...c,paused:false,active:null},chapter)&&c.active!==chapter.id)))continue;
    if(chapter.scene&&!c.active&&!c.paused&&!receipt&&chapter===campaign.chapters.find(q=>q.scene&&canStart(c,q)))continue;
    if(c.active===chapter.id&&chapter.scene){
      html+='<h3>'+safe(chapter.title)+'</h3><p>'+safe(chapter.scene.body)+'</p>';
      for(const [choice,option] of Object.entries(chapter.scene.options)){
        const need=unmet(game.s,chapter,choice);
        const cost=Object.entries(option.cost??{}).map(([k,n])=>n+' '+k).join(' · ');
        html+=button('log-resolve:'+choice,option.label+(cost?' · '+cost:''),'',c.paused||!docked||need.length>0);
        if(need.length)html+='<small>'+safe(need.join(' · '))+'</small>';
      }
      continue;
    }
    html+=receipt?'<p>✓ '+safe(chapter.title)+' · '+safe(receipt.choice.replaceAll('_',' '))+' · Day '+receipt.day+'</p>':
      button('log-'+chapter.id,(c.active===chapter.id?'Resume · ':'')+chapter.title,'',!docked||!canStart(c,chapter));
  }
  if(!docked)html+='<p>Land on a deck to start an adventure.</p>';
  if(c.active)html+=button('log-leave','Set aside');
  html+=button('log-pause',c.paused?'Resume campaign':'Pause campaign')+button('journal','Commissions')+'</article>';
  const cost=Object.entries(campaign.project.cost).map(([k,n])=>book.civic.bag[k]+'/'+n+' '+k).join(' · ');
  html+='<article><h3>'+safe(campaign.project.name)+'</h3><p>'+
    (day?'Lit on day '+day+'. Cable crews use the light to find this deck.':cost+' · Build here to shorten journeys by '+Math.round((1-campaign.project.passageFactor)*100)+'%.')+'</p>'+
    (day?'':button('log-mast','Build mast','gold',!docked||!canBuild(game.s)))+button('atlas','Plan passage')+'</article>';
  html+='<article><h3>'+safe(campaign.garden.name)+'</h3>';
  if(district.nursery){
    html+='<p>'+district.supply+' of 6 resin bundles · '+district.residentsHelped+' shared. Harvest every third dawn. Share a crop to reduce local resin prices.</p>'+
      button('log-harvest','Harvest','gold',!docked||!district.supply)+button('log-share','Share locally','',!docked||!district.supply);
  }else{
    const price=Object.entries(campaign.garden.cost);
    html+='<p>'+price.map(([k,n])=>book.civic.bag[k]+'/'+n+' '+k).join(' · ')+
      ' · Grow resin and attract moths.</p>'+button('log-garden','Plant nursery','',!docked||price.some(([k,v])=>book.civic.bag[k]<v));
  }
  html+='</article>';
  html+='<details><summary>Field notes and backups</summary><p>'+forest.habit+' · '+forest.pollinators+' pollinators · '+
    forest.grazers+' grazers · '+forest.decomposers+' decomposers</p><p>World '+game.s.config.seed+
    ' · Regional progress only. Each adventure keeps its own save on this device.</p>'+
    button('backup','Export world')+button('restore','Load a backup')+'</details></div>';
  return ['Field journal',html];
}
