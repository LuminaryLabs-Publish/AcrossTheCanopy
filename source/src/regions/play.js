import {civicState} from '../living/metro.js';
import {displayClock} from '../game/display-clock.js';
import {byFire,incident} from '../living/fall.js';
import spec from '../../data/expedition.json' with {type:'json'};
import {reachable} from '../living/field.js';
import {temperature} from '../living/thermals.js';
import '../living/expedition.css';
import {openWorld} from '../living/boot.js';
import {fieldJournal,walkHint} from '../living/journal.js';
import {skyState,succession} from '../living/planet.js';
import {unpack} from './journey.js';
import { siteAt, nearestSite, cavernStart } from './atlas.js';
import { shaft } from './ecology.js';
import { ledge } from './caverns.js';
import { inspector } from './cavern-section.js';
import { directions } from './wayfinding.js';
import { cityDesk, context, locationName } from './dispatch.js';
import { wardAt, discovery, metric, joined, inhabited } from './civilization.js';
import { sliders } from './chart.js';
import { journey, recipeFor, prefix, worldKey } from './journey.js';
import { neighbors, makeConfig } from './atlas.js';
import { visitor } from './trade.js';
import { chart, editor, button, preview, safe, edit } from './chart.js';
import { openView } from './view.js';
import { sound } from '../world/controls.js';
import '../world/world.css';
import './regions.css';
import '../living/journal.css';

const $ = (selector) => document.querySelector(selector);
const dead = () => ({ x: 0, y: 0 });
export async function play(params,entry) {
  const canvas = $('#world'),
    host = $('#app');
  document.title = 'Across the Canopy · Open world';
  host.classList.add('explorer');
  canvas.setAttribute(
    'aria-label',
    'Open world. WASD moves, drag to aim. Hold Space to glide or toggle with G. E opens the nearest deck and M the atlas.',
  );
  let store;
  try {
    if(params.get('wilds')!=='1')store = window.localStorage;
  } catch {
    /* Private session */
  }
  let config;
  const flightPreview=params.get('wilds')==='1';
  if(entry){
    config=entry.config;
    store=entry.storage;
  }else{
    try {
      config = recipeFor(params, store, { currentEdition: !params.has('world') });
    } catch {
      config = recipeFor(new URLSearchParams(), store);
    }
    if(config.version===2 && !params.has('world') && !params.has('classic')) {
      config=makeConfig(config.seed,{...config,cities:true});
    }
    if(params.has('classic')&&config.cities)config=makeConfig(config.seed,{...config,cities:false});
    if(params.get('caverns')==='1'){
      config=makeConfig(params.has('seed')?config.seed:41731,{version:2,cities:true,caverns:true});
      store=undefined;
    }
    if(params.get('wilds')==='1'){
      config=makeConfig(params.has('seed')?config.seed:41731,{version:2,cities:true,wilds:true,volumetric:true,layout:params.has('layout')?config.layout:0});
      store=undefined;
    }
    // Returning players keep their original terrain and world key.
    if(config.cities&&!config.caverns&&!flightPreview&&!params.has('world')){
      let existing=false;
      try{existing=!!store?.getItem(worldKey(config));}catch{existing=true;}
      if(!existing||params.get('canopy')==='1'){
        const prior=makeConfig(config.seed,{...config,wilds:true});
        let preserve=true;
        try{preserve=!!store?.getItem(worldKey(prior));}catch{}
        config=preserve?prior:makeConfig(config.seed,{...prior,volumetric:true});
      }
    }
    if(config.volumetric&&!config.living&&!params.has('world')){
      let existing=false;
      try{existing=!!store?.getItem(worldKey(config));}catch{existing=true;}
      if(!existing||params.get('living')==='1')config=makeConfig(config.seed,{...config,living:1});
    }
  }
  const production=config.living?await openWorld(config):null;
  if(production)config=production.config;
  // A second tab can change the selected slot during asynchronous world generation.
  entry?.verify?.();
  const game = journey(config, store, {persistentCanopy:!flightPreview,
      start:production?.start,opening:!params.has('world')&&!params.has('seed')&&params.get('training')!=='1'&&config.seed===41731}),
    { s } = game;
  const desk=config.cities?cityDesk(game):null;
  // Review shortcuts only place the pilot. All gameplay and terrain continue
  // through the same regional journey, streaming and camera.
  function destination(key){
    if(key===0)return siteAt(config,0,0,0);
    if(key===4)return ledge;
    if(key===6)return view.cave();
    const w=shaft(config.seed,[0,0,1,-1,0,0,0][key],0);
    return {x:w.x,y:key===5?446:key===3?124:196,z:w.z+(key===5?0:w.radius-9)};
  }
  function vista(key){
    game.command('recall');
    s.target=null;s.ttl=0;
    if(key===0){
      s.home=destination(key);
      game.command('recall');
      return;
    }
    const point=destination(key)??cavernStart(config)??destination(1);
    if(key===4)Object.assign(s.p,point);
    else Object.assign(s.p,point,{grounded:false,gliding:true,wings:1,vz:-21,airspeed:21});
    s.site=nearestSite(config,s.p.x,s.p.y,s.p.z);
    s.pitch=key===4?-.07:key===3?-.27:key===5?-.13:-.16;
  }
  if(flightPreview)vista(params.get('vista')==='city'?0:1);
  function open(safe=false){
    const next=openView(canvas,s,safe);
    if(flightPreview)for(let key=0;key<6;key++)next.reserve(destination(key));
    return next;
  }
  let view=open(), lost=false;
  function watchGraphics(){
    const layer=$('.forest-layer');
    const notice=document.createElement('button');
    notice.className='boot-error';
    const rebuild=()=>{
      if(!lost)return;
      try{
        view.dispose();
        view=open(true);
        watchGraphics();
        notice.remove();
        ticks=displayClock(1/60,.5);
        lost=false;
      }catch(error){
        console.warn('Graphics rebuild failed',error);
        notice.textContent='Graphics still unavailable · tap to retry';
      }
    };
    layer.addEventListener('webglcontextlost',evt=>{
      evt.preventDefault();
      if(lost)return;
      lost=true;clear();
      game.save();
      notice.textContent='Graphics paused · tap to retry';
      notice.onclick=rebuild;
      host.append(notice);
    });
    layer.addEventListener('webglcontextrestored',rebuild,{once:true});
  }
  const prefs = { ambient: true, effects: true, mute: entry?.prefs.mute??false };
  const music = sound(prefs, { launch: [392, 587, 784], land: [392, 294], bell: [587, 880], close: [330] });
  music.prepare();
  let first = false,
    still = entry?.prefs.still??matchMedia('(prefers-reduced-motion: reduce)').matches;
  let panel = '',
    draft = config,
    history = [],
    valid = true,
    stick = dead(),
    jump = false,
    glide = false,
    ticks = displayClock(1/60,.5);
  const keys = new Set(),
    buttons = new Map();
  const ui = document.createElement('div');
  ui.className = 'wilds';
  host.append(ui);
  ui.innerHTML =
    '<aside id="opening" hidden><small>Across the Canopy</small><strong></strong><span>Move or tap to skip</span></aside>'+
    '<div class="ribbon"><button id="locale" data-do="atlas"><small></small><strong></strong></button><nav>' +
    button('deck', 'Deck', 'gold') +
    (desk?button('book','Craft'):button('editor', 'Regions')) +
    (s.chronicle&&!flightPreview?button('logbook','Journal'):'')+
    button('help', 'Menu') +
    '</nav></div>' +
    '<div class="reading"><b></b><small></small></div><div id="signal" role="status"></div>' +
    '<button type="button" id="gather" data-do="gather" hidden></button>'+
    '<div class="hotkeys"></div><div class="hands"><div id="pad" aria-label="Walk and bank"><i></i></div><div class="levers">' +
    '<button data-hold="KeyB">Brake</button><button data-hold="KeyF">Climb</button><button data-hold="ShiftLeft">Dive</button>' +
    button('glide', 'Glide', 'gold') +
    '</div></div>' +
    '<dialog><header><h2></h2>' +
    button('close', 'Close') +
    '</header><div id="notes" role="status"></div><section></section></dialog>';
  if(config.caverns){
    $('[data-do="deck"]').textContent='Recall';
    $('[data-do="book"]').textContent='Section';
  }
  const box = $('.wilds dialog'),
    body = $('.wilds section');
  const clear = () => {
    // Losing focus must not drop the pilot on returning to the game.
    s.p.spaceFlight = false;
    s.p.holdTime = 0;
    keys.clear();
    buttons.clear();
    jump = glide = false;
    stick = dead();
    $('#pad i').style.transform = '';
  };
  const feedback = (text) => {
    s.note = text;
    s.ttl = 3;
    $('#notes').textContent = text;
  };
  watchGraphics();
  const recent = [];
  if (store)
    for (let i = 0; i < store.length; i++) {
      const k = store.key(i);
      if (!k?.startsWith(prefix + 'world:') || k === worldKey(config)) continue;
      try {
        const raw = JSON.parse(k.slice((prefix + 'world:').length));
        recent.push(makeConfig(raw.seed, raw));
      } catch {
        /* Ignore damaged entries without overwriting them. */
      }
    }
  const opening=$('#opening');
  const market=()=>config.seed===41731&&wardAt(s.site)?.town.capital&&s.site.id==='0:0:0'&&game.docked();
  function endIntro(){
    if(s.intro===undefined)return;
    delete s.intro;
    opening.hidden=true;
    ui.classList.remove('arrival');
    s.book.civic.log.arrival=1;
  }
  function intro(){
    if(still||!market())return;
    first=false;
    s.yaw=0;
    s.pitch=-.07;
    s.intro=s.elapsed;
    opening.hidden=false;
    ui.classList.add('arrival');
    s.book.civic.log.arrival=1;
  }
  function show(page, keep = false) {
    clear();
    music.hush();
    if (!keep) $('#notes').textContent = '';
    panel = page;
    if (!page) {
      box.close();
      canvas.focus();
      ticks=displayClock(1/60,.5);
      return;
    }
    if (!box.open) box.showModal();
    const { book, site } = s;
    const scroll = keep ? body.scrollTop : 0;
    let title = site.name,
      html = '';
    if(s.fall&&page==='help'){
      title='Journey paused';
      html=button('close','Resume')+button('main-menu','Main menu');
    }else if(s.chronicle&&page==='logbook'){
      [title,html]=fieldJournal(game);
    }else if(desk&&['atlas','visit','journal','book'].includes(page)){
      [title,html]=desk.page(page);
      if(page==='atlas'&&site.well&&s.p.y>site.well.bottom)html+=button('aim-well','Face Skywell');
    } else if (page === 'deck') {
      const a = visitor(book, site);
      title = desk?locationName(site):site.name + ' · Deck';
      html = '<small>' + safe(a.title) + '</small><p>' + safe(a.inventory) + '</p>';
      if (!game.docked()) {
        html =
          '<p>Touch down on the round platform to meet its crew.</p>' +
          button('recall', 'Return to ' + s.home.name) +
          button('atlas', 'Find a deck');
      } else {
        html +=
          '<div class="liftways">' +
          (!desk||joined(site,neighbors(config,site)[4])?button('down', 'Descend ↓', 'gold'):'') +
          (site.j < 0 && (!desk||joined(site,neighbors(config,site)[5])) ? button('up', 'Ascend ↑') : '') +
          (desk?button('atlas','Passage')+button('journal','Commissions'):'')+
          '<small>' +
          (a.hoist ? 'Powered lift · 4 s' : 'Hand winch · 8 s') +
          '</small></div>';
        for (const [group, desc] of [
          ['Pack', 'Use the cargo frame for trade or a glider for flight.'],
          ['Trade', a.economy],
          ['Works', a.works],
          ['Story', a.story],
        ]) {
          html +=
            '<article><h3>' +
            group +
            '</h3><p>' +
            safe(desc) +
            '</p><div class="choices">' +
            a.actions
              .filter((x) => x.group === group)
              .map(
                (x) =>
                  '<div>' +
                  button('act-' + x.verb, x.label, '', x.disabled) +
                  (x.disabled ? '<small>' + safe(x.reason) + '</small>' : '') +
                  '</div>',
              )
              .join('') +
            '</article>';
        }
        html +=
          '<h3>Crew</h3><p>' +
          a.people
            .map((n) =>
              safe(
                n.name +
                  ' · ' +
                  n.job +
                  ' · ' +
                  n.shift +
                  (n.className ? ' · ' + n.wealthBand + ' ' + n.className + ' · needs ' + n.need : ''),
              ),
            )
            .join('<br>') +
          '</p>';
      }
    } else if (page === 'atlas') {
      title = 'Field atlas';
      html = chart(s) + (s.site.well && s.p.y>s.site.well.bottom ?
        button('aim-well','Face Skywell · '+Math.round(s.site.well.depth)+' m') : '') + (flightPreview?'<a href="?canopy=1">Return to adventure</a>':button('editor', 'Edit regions')+'<a href="?wilds=1">Explore Skywells and Underbough</a>') + button('recall', 'Return to ' + s.home.name);
    } else if (page === 'editor') {
      title = 'World tools';
      if (!keep) {
        draft = config;
        history = [];
        valid = true;
      }
      html = editor(draft, recent);
    } else {
      title = 'Traveler’s guide';
      html =
        '<p>Follow the gold lamps across the spans. Rising blue seeds mark warm air. Fly through their center to gain height.</p>' +
        '<p><b>WASD</b> Move or bank · <b>Drag / Arrows</b> Look<br><b>G</b> Launch or fold · <b>Space</b> Tap to jump · Hold to glide · Release to fold<br>Aim down to dive, up to recover<br><b>Shift</b> Sprint or dive · <b>F</b> Pull up · <b>S / B</b> Flare<br><b>E</b> Visit deck · <b>M</b> Atlas · <b>V</b> Camera · <b>R</b> Recall</p>' +
        '<p>Start braking about 25 metres before a landing. For freight, switch frames on deck and take a lift or bridge. Your last deck and world changes are saved separately for each recipe.</p>' +
        (desk&&market()&&!still?button('arrival','Replay arrival'):'')+
        (desk?button('book','Craft · C')+(s.chronicle&&!flightPreview?button('logbook','Journal · J'):button('journal','Journal · J'))+button('editor','World tools'):'')+
        button('atlas', 'Atlas') +
        button('camera', first ? 'Chase camera' : 'First person') +
        button('motion', still ? 'Enable camera motion' : 'Reduce motion') +
        button('sound', prefs.mute ? 'Sound on' : 'Mute') +
        button('recall', 'Return to deck') +
        button('main-menu', 'Main menu') +
        (s.chronicle&&!flightPreview?'<article>'+button('logbook','Adventures and backups')+'</article>':
          '<article><a href="?world=lift">The Common Lift ↗</a><a href="?story=signal">The Upward Signal ↗</a></article>');
    }
    box.dataset.page = page;
    $('.wilds h2').textContent = title;
    body.innerHTML = html;
    body.scrollTop = scroll;
    if (!keep) box.querySelector('button').focus();
  }
  let transferring=false;
  function restore(){
    const file=document.createElement('input');
    file.type='file';file.accept='application/json';
    file.onchange=async()=>{
      try{
        const picked=file.files[0];
        if(!picked||picked.size>5000000)throw Error();
        const raw=await picked.text(),data=JSON.parse(raw);
        const next=makeConfig(data.config.seed,data.config);
        if(!next.living||!unpack(next,raw)||!store||flightPreview)throw Error();
        const key=worldKey(next);
        if(store.getItem(key)&&!confirm('Replace the progress for world '+next.seed+' with this backup?'))return;
        if(key!==worldKey(config)&&!game.save())return feedback('Save this world before switching.');
        const old=store.getItem(key);
        try{
          store.setItem(key,JSON.stringify(data));
          store.setItem(prefix+'last',JSON.stringify(next));
        }catch(error){
          if(old===null)store.removeItem(key);else store.setItem(key,old);
          throw error;
        }
        transferring=true;
        window.removeEventListener('pagehide',game.save);
        location.assign('./');
      }catch{feedback('Cannot load this backup. Choose a valid regional world and check storage.');}
    };
    file.click();
  }
  function choose(cmd) {
    if(lost)return;
    if(cmd==='main-menu'){
      if(!game.save()&&!confirm('Progress cannot be saved. Leave this world anyway?'))return;
      location.assign('./');return;
    }
    if(s.fall){
      if(cmd==='close'||cmd==='help')return show(cmd==='help'?'help':'');
      if(cmd==='glide'){
        clear();opening.hidden=true;ui.classList.remove('arrival','escape');
        return game.command('glide');
      }
      return;
    }
    if(cmd==='gather'&&s.chronicle?.field){
      const result=game.log('gather');
      if(result)feedback(result);
      return;
    }
    if(s.chronicle&&!flightPreview){
      if(cmd==='logbook')return show(panel==='logbook'?'':'logbook');
      if(cmd==='backup'){
        const a=document.createElement('a');
        a.download='Canopy-'+config.seed+'-day-'+s.book.day+'.json';
        a.href=URL.createObjectURL(new Blob([game.snapshot()],{type:'application/json'}));
        a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000);
        return;
      }
      if(cmd==='restore')return restore();
      if(cmd.startsWith('log-')){
        const result=game.log(cmd.slice(4));
        if(result?.route){
          try{store.setItem(prefix+'last',JSON.stringify(config));}
          catch{return feedback('Cannot remember this world. Check your storage.');}
          location.assign(result.route);return;
        }
        music.cue('bell');
        show('logbook',!cmd.startsWith('log-resolve:'));
        feedback(result);
        return;
      }
      if(cmd==='glide'&&s.chronicle.flight==='walking')return show('logbook');
    }
    if(config.caverns){
      if(cmd==='deck')cmd='recall';
      if(['book','journal','atlas','editor'].includes(cmd))return section.toggle();
    }
    if(cmd==='arrival'){show('');intro();return;}
    if(desk&&cmd==='deck'&&context(s))cmd='visit';
    if(desk&&cmd.startsWith('city-')){
      const result=desk.action(cmd.slice(5));
      if(result===null)return show('');
      feedback(result);
      music.cue('bell');
      return show(panel,true);
    }
    if (['deck', 'editor', 'atlas', 'help','visit','book','journal'].includes(cmd)) return show(cmd === panel ? '' : cmd);
    if (cmd === 'close') return show('');
    if (cmd === 'glide') {
      glide = true;
      return;
    }
    if (cmd === 'recall') {
      game.command(cmd);
      return show('');
    }
    if (cmd.startsWith('act-')) {
      feedback(game.command(cmd.slice(4)));
      music.cue('bell');
      show('deck', true);
      view.draw(first, still);
      return;
    }
    if (cmd === 'up' || cmd === 'down') {
      game.command(cmd);
      music.cue('bell');
      show('');
      return;
    }
    if (cmd === 'aim-well' && s.site.well) {
      const well = s.site.well;
      s.yaw=Math.atan2(s.p.x-well.x,s.p.z-well.z);
      s.pitch=-.12;
      feedback('Fly to the blue shaft. Brake above it, then release Space.');
      return show('');
    }
    if (cmd.startsWith('aim-')) {
      const a = neighbors(config, s.site)[+cmd.slice(4)];
      s.yaw = Math.atan2(s.p.x - a.x, s.p.z - a.z);
      s.pitch = -0.16;
      feedback('Facing ' + a.name);
      return show('');
    }
    if (cmd === 'camera') {
      first = !first;
      return show('');
    }
    if (cmd === 'motion') {
      still = !still;
      return show('help', true);
    }
    if (cmd === 'sound') {
      prefs.mute = !prefs.mute;
      return show('help', true);
    }
    if (cmd === 'reset' || cmd === 'undo') {
      if (cmd === 'reset') {
        history.push(draft);
        draft = config;
      } else draft = valid ? (history.pop() ?? config) : draft;
      valid = true;
      $('#notes').textContent = '';
      return show('editor', true);
    }
    if (cmd === 'export' && valid) {
      const file = new Blob([JSON.stringify(draft, null, 2)], { type: 'application/json' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(file);
      a.download = 'Canopy-' + draft.seed + '.json';
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    }
    if (cmd === 'apply' && valid) {
      if(flightPreview)return feedback('This preview keeps your saved worlds separate.');
      if (JSON.stringify(draft) === JSON.stringify(config)) return show('');
      try {
        if (!store) throw Error();
        if (
          !game.save() &&
          !window.confirm('This journey could not be saved. Switch anyway and lose unsaved progress?')
        )
          return;
        store.setItem(prefix + 'last', JSON.stringify(draft));
        window.removeEventListener('pagehide', game.save);
        location.assign('?world=regions' + (params.get('quality') === 'low' ? '&quality=low' : ''));
      } catch {
        feedback('Enable browser storage to switch recipes.');
      }
    }
  }
  body.addEventListener('change', (e) => {
    if (panel !== 'editor') return;
    if (e.target.id === 'recents' && e.target.value !== '') {
      history.push(draft);
      draft = recent[Number(e.target.value)];
      valid = true;
      return show('editor', true);
    }
    if (e.target.id === 'edition') {
      history.push(draft);
      draft = makeConfig(draft.seed, { ...draft, version: +e.target.value });
      valid = true;
      return show('editor', true);
    }
    if (e.target.id === 'species' || e.target.id === 'band') {
      $('#sliders').innerHTML = sliders(draft, +$('#species').value, +$('#band').value);
      return;
    }
    if (e.target.dataset.curve) {
      const el = e.target;
      history.push(draft);
      draft = makeConfig(draft.seed, {
        ...draft,
        curves: { ...draft.curves, [el.dataset.curve]: +el.value },
      });
      el.nextElementSibling.textContent = el.value;
      $('#preview').innerHTML = preview(draft);
      $('#notes').textContent =
        'Adjusted ' + $('#species').selectedOptions[0].text + ' · ' + $('#band').value + ' m';
      return;
    }
    if (!e.target.name) return;
    try {
      let changed = draft;
      for (const input of body.querySelectorAll('[name]')) {
        if (input.name.startsWith('weight-')) continue;
        changed = edit(changed, input);
      }
      const weights = [...body.querySelectorAll('[name^="weight-"]')].map((el) =>
        el.value === '' ? NaN : Number(el.value),
      );
      changed = edit({ ...changed, weights }, body.querySelector('[name="seed"]'));
      history.push(draft);
      draft = changed;
      valid = true;
      $('#preview').innerHTML = preview(draft);
      $('#notes').textContent = 'Preview updated · saved worlds unchanged';
    } catch (err) {
      valid = false;
      $('#notes').textContent = err.message;
    }
    body.querySelector('[data-do="apply"]').disabled = !valid;
  });
  body.addEventListener('input', (e) => {
    if (e.target.type === 'range') e.target.nextElementSibling.textContent = e.target.value;
  });
  ui.addEventListener('click', (e) => {
    const cmd = e.target.closest('[data-do]')?.dataset.do;
    if (cmd) choose(cmd);
  });
  box.addEventListener('cancel', (e) => {
    e.preventDefault();
    show('');
  });
  addEventListener('keydown', (e) => {
    endIntro();
    if (e.altKey || e.ctrlKey || e.metaKey || e.repeat || lost) return;
    if(e.code==='Escape'&&!panel){
      e.preventDefault();
      return choose('help');
    }
    if(s.fall){
      if(panel)return;
      if(['Space','Enter','KeyG'].includes(e.code)){e.preventDefault();choose('glide');}
      return;
    }
    if (panel) {
      if(desk&&((e.code==='KeyC'&&panel==='book')||(e.code==='KeyJ'&&(panel==='journal'||panel==='logbook'))||(e.code==='KeyE'&&panel==='visit')))return show('');
      if ((e.code === 'KeyE' && panel === 'deck') || (e.code === 'KeyM' && panel === 'atlas')) show('');
      return;
    }
    if (e.target.tagName === 'BUTTON' && ['Space', 'Enter'].includes(e.code)) return;
    if(flightPreview&&/^Digit[0-6]$/.test(e.code)){
      if(!e.repeat){clear();vista(Number(e.code.slice(-1)));}
      return;
    }
    if(config.caverns&&e.code==='KeyX')return section.toggle();
    keys.add(e.code);
    const cmd = {
      KeyC: desk?'book':null, KeyJ:s.chronicle&&!flightPreview?'logbook':desk?'journal':null,
      KeyE: 'deck',
      KeyM: 'atlas',
      KeyR: 'recall',
      KeyV: 'camera',
      KeyG: 'glide', KeyH:'gather',
    }[e.code];
    if (cmd) choose(cmd);
    if (e.code === 'Space') {
      jump = true;
      e.preventDefault();
    }
  });
  addEventListener('keyup', (e) => keys.delete(e.code));
  addEventListener('blur', clear);
  addEventListener('pagehide', game.save);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      if(!transferring)game.save();
      clear();
      music.hush();
    }
    ticks=displayClock(1/60,.5);
  });
  const pad = $('#pad');
  function pointer(e) {
    const b = buttons.get(e.pointerId);
    if (!b) return;
    if (b.kind === 'look') {
      s.yaw -= (e.clientX - b.x) * 0.005;
      s.pitch = Math.max(-1.37, Math.min(1.32, s.pitch - (e.clientY - b.y) * 0.004));
      b.x = e.clientX;
      b.y = e.clientY;
    } else if (b.kind === 'walk') {
      const box = pad.getBoundingClientRect(),
        x = e.clientX - box.x - box.width / 2,
        y = e.clientY - box.y - box.height / 2;
      const r = Math.max(1, Math.hypot(x, y), box.width * 0.32);
      stick = { x: x / r, y: -y / r };
      $('#pad i').style.transform = 'translate(' + stick.x * 30 + 'px,' + -stick.y * 30 + 'px)';
    }
  }
  host.addEventListener('pointerdown', (e) => {
    endIntro();
    if (panel||lost) return;
    if(s.fall&&e.target===canvas){choose('glide');return;}
    const kind = e.target === canvas ? 'look' : pad.contains(e.target) ? 'walk' : e.target.dataset.hold;
    if (!kind) return;
    e.target.setPointerCapture(e.pointerId);
    buttons.set(e.pointerId, { kind, x: e.clientX, y: e.clientY });
    pointer(e);
    if (kind.startsWith('Key') || kind.startsWith('Shift')) keys.add(kind);
  });
  host.addEventListener('pointermove', pointer);
  for (const name of ['pointerup', 'pointercancel', 'lostpointercapture'])
    host.addEventListener(name, (e) => {
      const kind = buttons.get(e.pointerId)?.kind;
      if (kind === 'walk') {
        stick = dead();
        $('#pad i').style.transform = '';
      }
      if (kind) keys.delete(kind);
      buttons.delete(e.pointerId);
    });
  const held = (k) => Number(keys.has(k));
  const write = (selector, v) => {
    const el = $(selector);
    if (el.textContent !== v) el.textContent = v;
  };
  function hud() {
    const { site, p, book, air } = s,
      degrees = ((Math.round((-s.yaw * 180) / Math.PI) % 360) + 360) % 360;
    const heading = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][Math.round(degrees / 45) % 8];
    write(
      '#locale small',
      'ATLAS  /  ' +
        heading +
        '  ·  ' +
        (site.r8 ? Math.max(0, Math.round(96 - p.y)) + ' m down' : Math.round(p.y) + ' m'),
    );
    const property=desk&&context(s);
    write('#locale strong', desk && (wardAt(site)||discovery(site)) ? locationName(site):game.docked()?site.name:view.biome()??site.name);
    if(desk&&!config.caverns)write('[data-do="deck"]',property?'Visit':'Deck');
    const w=site.well;
    const distance=w ? Math.hypot(p.x-w.x,p.z-w.z) : Infinity;
    const hint=w && p.y>w.bottom ? (distance<w.radius ?
      'Skywell · '+Math.round(p.y-w.bottom)+' m to lower canopy' :
      'Skywell · '+Math.round(distance)+' m · M to aim') : '';
    if(config.wilds && w && p.y>w.bottom && distance<w.radius+70){
      write('#locale strong',(w.name??'Skywell')+' · '+Math.round(w.radius*2)+' m wide');
    }
    if(s.target&&metric(s.target,p)<8&&p.grounded)s.target=null;
    const goal=s.target ? locationName(s.target)+' · '+directions(p,s.target):'';
    if(s.intro!==undefined){
      const seconds=s.elapsed-s.intro;
      if(seconds>12)endIntro();
      else write('#opening strong',seconds<4?'Braidwood, at the morning bell':seconds<8?'A signal rises from the abandoned lift.':'Ada Elm is waiting in Bell Market.');
    }
    write('#signal', s.ttl > 0 ? s.note : property?'E · '+property:goal||hint);
    if (p.gliding) {
      const look = [site, ...neighbors(config, site).slice(0, 4)]
        .map((a) => {
          const x = a.x - p.x,
            z = a.z - p.z,
            d = Math.hypot(x, z);
          return { a, d, ahead: -(x * Math.sin(s.yaw) + z * Math.cos(s.yaw)) / Math.max(1, d) };
        })
        .filter((r) => inhabited(r.a) && (r.d < 12 || r.ahead > 0.86))
        .sort((a, b) => a.d - b.d)[0];
      if (look && look.d < 125 && !(look.a === s.home && look.d < 12 && p.vy > 1)) {
        const hint = look.d < 32 && p.y > look.a.y && p.y < look.a.y + 17 ? '  ·  Flare' : '';
        write('#locale small', heading + '  ·  ' + Math.round(look.d) + ' m' + hint);
        write('#locale strong', desk?locationName(look.a):look.a.name);
      }
    }
    write(
      '.reading b',
      s.ride
        ? 'Lift · ' + (desk?locationName(s.ride.to):s.ride.to.name)
        : p.gliding
          ? Math.round(p.airspeed) + ' m/s   ' + (p.vy >= 0 ? '↑ ' : '↓ ') + Math.abs(p.vy).toFixed(1)
          : !p.grounded
            ? 'Freefall'
            : book.cargo
              ? book.cargo.goods + ' · ' + book.cargo.from
              : book.rig === 'frame'
                ? 'Freight frame'
                : 'Day ' + book.day + '  ·  ' + book.credits + ' marks',
    );
    write(
      '.reading small',
      p.gliding
        ? air.y > 1
          ? 'Rising air +' + air.y.toFixed(1)
          : 'Wind ' + Math.hypot(air.x, air.z).toFixed(1) + ' m/s'
        : s.ride
          ? 'In transit'
          : game.docked()
            ? 'Deck · E'
            : property?'E · Visit':desk&&!wardAt(site)?'Wild canopy':'Span',
    );
    write(
      '.hotkeys',
      s.ride
        ? 'Lift in motion'
        : p.gliding
          ? 'Aim down   Dive     Aim up   Pull up     S   Brake     ' + (p.spaceFlight ? 'Release Space   Fold' : 'G   Fold')
          : book.rig === 'frame'
            ? 'WASD   Walk     E   Trade     M   Atlas'
            : desk?'WASD   Move     Space   Glide     M   Atlas     J   Journal':'WASD   Move     Drag   Aim     Hold Space   Glide     G   Toggle',
    );
    if(flightPreview){
      write('.hotkeys','0 Market   1–3 Skywells   4 Underbough   5 Horizon   6 Cavern   V Camera');
    }
    if(config.caverns){
      write('#locale strong',site.empty?(p.z < -2900?'North Vault':'The Underbough'):site.name);
      write('.hotkeys',p.gliding?'Drag   Aim     Shift   Dive     F   Lift     V   Camera':'Hold Space   Glide     X   Section     R   Recall');
      if(!p.gliding&&p.grounded)write('.reading small','Overlook');
      section.update(p);
    }
    if(s.chronicle?.flight==='walking'&&s.intro===undefined){
      write('.hotkeys','WASD   Walk     E   Visit     M   Atlas     J   Journal');
      if(s.ttl<=0)write('#signal',game.docked()?walkHint(s.chronicle):'Return to deck · R to recall');
    }
    write('[data-do="glide"]',s.chronicle?.flight==='walking'?'Train':p.gliding?'Fold':'Glide');
    write('[data-hold="ShiftLeft"]', p.gliding ? 'Dive' : 'Run');
    if(s.chronicle?.field){
      const n=reachable(s);
      const get=$('#gather');
      get.hidden=!n;
      if(n)write('#gather','H · Take '+spec.materials[n.item].label.toLowerCase());
      const f=s.fall;
      ui.classList.toggle('escape',!!f);
      if(f){
        ui.classList.add('arrival');
        opening.hidden=false;
        write('#opening small','Rimwatch · The rented rooms');
        write('#opening strong',spec.opening.beats.filter(b=>b.at<=f.seconds).at(-1).caption);
        write('#opening span','Space or tap · Jump');
      }else if(p.gliding){
        const dir=(Math.atan2(air.x,-air.z)+s.yaw)*4/Math.PI;
        const arrow=['↑','↗','→','↘','↓','↙','←','↖'][(Math.round(dir)+16)%8];
        write('.reading small',arrow+' '+Math.hypot(air.x,air.z).toFixed(1)+' m/s · '+temperature(site,p,book.clock)+' °C'+(air.y>1?' · Lift +'+air.y.toFixed(1):''));
        if(s.fire&&w?.profile&&s.ttl<=0&&!s.target){
          const at=s.rim.rooms.refuge.at;
          const near=Math.hypot(p.x-at[0],p.y-at[1],p.z-at[2]);
          write('#signal',near<250&&p.y>at[1]?'Mender’s Rest · '+directions(p,{x:at[0],y:at[1],z:at[2]}):
            'Rimwatch · '+Math.max(0,Math.round(w.top-p.y))+' m down · Fly east or west between trunks');
        }
        if(s.ttl<=0&&s.chronicle.field.condition<spec.conditions.warning)write('#signal','Torn sail · land and mend it in your journal');
      }else if(s.ttl<=0&&game.docked()&&!s.chronicle.paused&&!s.chronicle.active&&s.chronicle.field.gathered&&!s.chronicle.finished.rafts){
        write('#signal','J · Open your journal and help the raft crews');
      }
    }
  }
  const section=config.caverns?inspector(config,ui):null;
  let autosave = 0;
  function paint(now) {
    // The book owns input and the clock until the world is visible.
    if(entry&&host.inert){
      if(!lost){view.draw(first,still,now);hud()}
      requestAnimationFrame(paint);
      return;
    }
    if (!lost && !panel && !document.hidden) {
      // Use the shared fixed-step debt accumulator. Alternating 16.6/16.7 ms
      // refresh intervals should not bunch two collision updates into one draw.
      for(let steps=ticks(now);steps>0;steps--) {
        const fly = s.p.gliding, span=s.p.wings, brace=s.p.brace||0, grounded=s.p.grounded;
        game.step(
          {
            forward: held('KeyW') - held('KeyS') + stick.y,
            right: held('KeyD') - held('KeyA') + stick.x,
            turn: held('ArrowRight') - held('ArrowLeft'),
            look: held('ArrowUp') - held('ArrowDown'),
            dive: held('ShiftLeft') || held('ShiftRight'),
            run: held('ShiftLeft') || held('ShiftRight'),
            climb: held('KeyF'),
            brake: held('KeyB'),
            space: !!held('Space'),
            jump,
            glide,
          },
          1 / 60,
        );
        if (!fly && s.p.gliding) music.cue('launch');
        if (!grounded && s.p.grounded && s.p.impact>1) music.cue('land');
        if (fly && !s.p.gliding && !s.p.grounded) music.cue('fold');
        if (s.p.gliding && span<.72 && s.p.wings>=.72) music.cue('spread');
        if (s.p.gliding && brace<.4 && s.p.brace>=.4) music.cue('brake');
        jump = glide = false;
      }
      if (s.elapsed - autosave >= 12) {
        game.save();
        autosave = s.elapsed;
      }
      music.atmosphere({ ...s.p, windY:s.air.y,fire:byFire(s)&&s.fire?.seconds<55,
        ...(s.chronicle?{windSpeed:Math.hypot(s.air.x,s.air.z),rain:skyState(s.site,s.book.clock).rain}:{}), elapsed:s.elapsed, district:wardAt(s.site)?.district });
      view.draw(first, still, now);
      hud();
    }
    requestAnimationFrame(paint);
  }
  window.__REGIONS__ = {
    snapshot: () =>
      structuredClone({
        config,
        production,chronicle:s.chronicle,fall:s.fall??null,
        rimwatch:s.rim?.wind.city?civicState(s.rim,s.fire?.seconds??0):null,
        incident:s.fire?{...s.fire,...incident(s.rim,s.fire.seconds)}:null,
        conditions:config.living?skyState(s.site,s.book.clock):null,
        grove:config.living?succession(s.site,s.book.day):null,
        city:desk?locationName(s.site):null,
        site: s.site,
        home: s.home.id,
        p: s.p,
        book: s.book,
        air: s.air,
        elapsed: s.elapsed,
        ride: s.ride,
        first,
        still,
        panel,
        yaw: s.yaw,
        pitch: s.pitch,
        note: s.note,
        docked: game.docked(),
        stats: view.stats(),
      }),
  };
  document.documentElement.dataset.boot = 'ready';
  if (game.save()) {
    try {
      store.setItem(prefix + 'last', JSON.stringify(config));
    } catch {
      feedback('Could not remember the selected recipe.');
    }
  }
  if(!s.fire&&!config.caverns&&!flightPreview&&desk&&!s.book.civic.log.arrival)intro();
  paint(performance.now());
}
