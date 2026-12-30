import {planMenu} from './boot.js';
import {illustrate} from './renderer.js';
import {listJourneys,openJourney,preferencesKey} from './slots.js';
import {ornaments,title,corner} from './ornaments.js';
import './book.css';

function getOptions(store,params){
  let saved;
  try{saved=JSON.parse(store?.getItem(preferencesKey))}catch{}
  const quality=params.get('quality')??saved?.quality;
  return {
    still:typeof saved?.still==='boolean'?saved.still:matchMedia('(prefers-reduced-motion: reduce)').matches,
    mute:saved?.mute===true,
    quality:['low','4k'].includes(quality)?quality:'auto'
  };
}
function travel(ms,frame){
  if(!ms)return Promise.resolve();
  return new Promise(resolve=>{
    let start;
    function step(now){
      start??=now;
      const u=Math.min(1,(now-start)/ms);
      frame(u*u*(3-2*u));
      if(u<1)requestAnimationFrame(step);else resolve();
    }
    requestAnimationFrame(step);
  });
}

export async function showMenu(params){
  let store;
  try{store=window.localStorage}catch{}
  const prefs=getOptions(store,params);
  const app=document.querySelector('#app');
  const scene=await planMenu({width:innerWidth,height:innerHeight});
  const {MenuInterface:book,GameplayTransition:trip}=scene;
  const root=document.createElement('section');
  root.id='folio';root.setAttribute('aria-label','Main menu');
  root.innerHTML='<canvas aria-hidden="true"></canvas><div class="wash"></div>'+ornaments+
    '<div class="page"><nav aria-label="Journeys"></nav><p role="status"></p></div>'+
    '<div class="veil" aria-hidden="true"><strong></strong></div>';
  const find=q=>root.querySelector(q);
  const nav=find('nav'),message=find('p'),heading=document.createElement('h2');
  nav.before(title(book.title),heading);
  root.append(corner(book.place));
  document.body.append(root);
  app.inert=true;
  let painting,problem='';
  try{painting=illustrate(find('canvas'),scene,prefs.still)}
  catch(err){console.warn('Storybook background unavailable',err);problem='Scene unavailable. Check WebGL2.'}
  const listeners=new AbortController(),events={signal:listeners.signal};
  let busy=false,leaf='home',chosen,journeys;
  function mark(button,focus=false){
    if(!button||button.disabled)return;
    chosen?.classList.remove('marked');chosen=button;chosen.classList.add('marked');
    if(focus)button.focus({preventScroll:true});
    button.scrollIntoView({block:'nearest'});
  }
  function item(action,label,onClick,enabled=true,detail){
    const b=document.createElement('button');
    b.type='button';b.textContent=label;b.dataset.action=action;
    if(detail){
      const caption=document.createElement('small');caption.textContent=detail;b.append(caption);
    }
    b.disabled=!enabled;
    b.onpointermove=e=>{if(e.pointerType==='mouse'&&b!==chosen)mark(b)};
    b.onfocus=()=>mark(b);
    b.onclick=()=>{if(!busy)onClick()};
    nav.append(b);
  }
  function options(changes){
    Object.assign(prefs,changes);
    try{store?.setItem(preferencesKey,JSON.stringify(prefs))}
    catch{problem='Settings will last for this session.'}
    painting?.still(prefs.still);
    show('settings',chosen.dataset.action);
  }
  function show(next='home',target){
    leaf=next;root.dataset.page=leaf;nav.replaceChildren();
    root.classList.toggle('still',prefs.still);
    heading.hidden=leaf==='home';
    heading.textContent=leaf==='settings'?'Settings':leaf==='load'?'Load Game':'';
    const {slots,unavailable,damaged}=journeys=listJourneys(store);
    message.textContent=problem||(unavailable?'Storage unavailable. Play without saving.':
      damaged?'Unreadable saves kept safe.':'');
    if(leaf==='home'){
      const actions={continue:()=>launch(slots[0]),new:()=>launch(),load:()=>show('load'),settings:()=>show('settings')};
      for(const [id,label] of book.actions){
        item(id,label,actions[id],!['continue','load'].includes(id)||!!slots.length);
      }
    }
    if(leaf==='load'){
      for(const slot of slots){
        const name=slot.config.living&&slot.config.seed===41731?book.place:'World '+slot.config.seed;
        item('slot',name,()=>launch(slot),true,(slot.journey===1?'Original':'Journey '+slot.journey)+
          ' · Day '+slot.day+' · '+slot.progress);
      }
    }
    if(leaf==='settings'){
      const qualities={auto:'Automatic',low:'Performance','4k':'Native 4K'};
      const next={auto:'low',low:'4k','4k':'auto'};
      item('quality','Game graphics',()=>options({quality:next[prefs.quality]}),true,qualities[prefs.quality]);
      item('motion','Motion',()=>options({still:!prefs.still}),true,prefs.still?'Reduced':'Full');
      item('sound','Game sound',()=>options({mute:!prefs.mute}),true,prefs.mute?'Muted':'On');
    }
    if(leaf!=='home')item('back','Back',()=>show('home',leaf));
    mark(find('button[data-action="'+(target??'')+'"]:enabled')??find('button:enabled'),true);
  }
  addEventListener('keydown',e=>{
    if(e.metaKey||e.altKey||e.ctrlKey)return;
    if(busy){e.stopImmediatePropagation();e.preventDefault();return}
    const buttons=[...nav.querySelectorAll('button:enabled')];
    if(['ArrowUp','ArrowDown','Home','End'].includes(e.key)){
      const offset=e.key==='ArrowDown'?1:-1;
      const n=e.key==='Home'?0:e.key==='End'?buttons.length-1:
        (buttons.indexOf(chosen)+offset+buttons.length)%buttons.length;
      e.preventDefault();mark(buttons[n],true);
    }else if(e.key==='Escape'&&leaf!=='home'){e.preventDefault();show('home',leaf)}
    else if(e.key==='Enter'||e.key===' '){e.preventDefault();if(!e.repeat)chosen.click()}
  },{...events,capture:true});
  addEventListener('storage',()=>{if(!busy&&leaf!=='settings')show(leaf)},events);
  async function launch(slot){
    const ms=prefs.still?0:trip.approachMs;
    let started=false;
    try{
      const entry=openJourney(journeys.unavailable?undefined:store,slot);
      busy=true;root.classList.add('busy');root.setAttribute('aria-busy','true');nav.inert=true;
      root.style.setProperty('--travel',ms+'ms');
      message.textContent=slot?'Returning to your journey…':'Opening the canopy…';
      find('.veil strong').textContent=message.textContent;
      const [{play}]=await Promise.all([import('../regions/play.js'),travel(ms,u=>painting?.approach(u))]);
      painting?.pause(true);
      entry.verify?.();
      const url=new URL(location.href);
      if(prefs.quality==='auto')url.searchParams.delete('quality');
      else url.searchParams.set('quality',prefs.quality);
      history.replaceState(null,'',url);
      started=true;
      await play(url.searchParams,{...entry,prefs});
      await travel(prefs.still?0:trip.dissolveMs,u=>{root.style.opacity=String(1-u)});
      listeners.abort();painting?.dispose();app.inert=false;root.remove();
      document.querySelector('#world').focus({preventScroll:true});
    }catch(err){
      if(started){
        // A partially mounted game may already own input listeners. A clean
        // reload is safer than attaching another runtime in the same tab.
        listeners.abort();painting?.dispose();
        root.classList.remove('busy');root.style.opacity='1';nav.replaceChildren();
        message.textContent='Could not open the world. Reload to try again.';
        busy=false;item('retry','Reload menu',()=>location.reload());nav.inert=false;
        mark(nav.firstChild,true);console.error(err);return;
      }
      busy=false;nav.inert=false;root.classList.remove('busy');root.removeAttribute('aria-busy');
      painting?.approach(0);painting?.pause(false);show();
      message.textContent=err.message;
    }
  }
  show();
  document.documentElement.dataset.boot='menu';
}
