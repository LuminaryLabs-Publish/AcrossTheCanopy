import {growthPhase,phases} from './regrowth.js';
import {landing,strata,band} from './survey.js';
import {stamp,sketch} from './insignia.js';
import { offer, exchangeIssue,cargoOffer } from './exchange.js';
import { crewIndex, projects,reward, standing, ticket } from './commons.js';
import { sites, nearest, onDeck, spots,service,atCounter } from './sites.js';
import { items, stock, skills, recipes, capacity, carriedWeight } from './pack.js';
import { resident, shiftRole } from './people.js';
import { millReport } from './society.js';
import { quests, available } from './campaign.js';
const escape = (t) =>
  String(t)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
const btn = (text, cmd, css = '') =>
  '<button class="' + css + '" data-cmd="' + cmd + '">' + (cmd.startsWith('page ')&&tabs[cmd.slice(5)]?stamp(cmd.slice(5)):'')+escape(text) + '</button>';
const row = (title, desc, actions = '') =>
  '<article><div><strong>' +
  escape(title) +
  '</strong><small>' +
  escape(desc) +
  '</small></div><aside>' +
  actions +
  '</aside></article>';
const tabs = {
  town: 'Deck',
  map: 'Travel',
  journal: 'Journal',
  people: 'People',
  bag: 'Pack',
  craft: 'Craft',
  skills: 'Skills',
  help: 'Menu',
};
const chapter = ['I', 'II', 'III', 'IV', 'V'];
export function display(host, game, save,options,audio,stop,view,restart) {
  const div = document.createElement('div');
  div.className = 'lift';
  div.innerHTML =
    '<div class="top"></div><div class="pins"></div><div class="hint"></div><div class="toast" role="status"></div><div class="actions"><button data-hold="stick" aria-label="Move">✥</button><div class="hands"><button data-hold="f">Climb</button><button data-hold=" ">Glide</button><button data-hold="b">Brake</button><button data-cmd="rescue">Rescue</button></div></div><section hidden role="dialog" aria-modal="true" aria-label="Explorer journal"><header></header><nav></nav><main></main><footer></footer></section>';
  host.append(div);
  const el = (q) => div.querySelector(q),
    panel = el('section'),
    body = el('main');
  let page = '',
    person = 0,
    speech = '',
    notice = '',
    timer,
    key = '',
    directory = 0;
  const queue=[];
  function nextNotice(){
    const current=queue.shift()||'';
    el('.toast').textContent=current;
    if(current)timer=setTimeout(nextNotice,2400);
  }
  function notify(message) {
    if (!message) return;
    if(!queue.includes(message)&&el('.toast').textContent!==message)queue.push(message);
    if(!el('.toast').textContent)nextNotice();
  }
  function show(tab, keep = false) {
    stop();
    const previousFocus=keep?document.activeElement?.dataset?.cmd:'';
    div.classList.toggle('paused',!!tab);
    panel.dataset.page=tab;
    page = tab;
    panel.hidden = !tab;
    if (!tab) {
      host.querySelector('#world').focus();key = '';
      return;
    }
    if (!keep) notice = '';
    const previous = keep ? body.scrollTop : 0;
    const s = game.read(),
      t = nearest(s.p),
      i = t.id,
      p = s.pack,
      c = s.campaign,
      q = available(c)[0],
      land = onDeck(s.p, t);
    const amount = (k) => p.items[k]?.count || 0;
    const job = s.job;
    const quote=cargoOffer(s,i);
    const desc='1 '+items[quote.item].name+' · '+sites[quote.from].name+' → '+sites[quote.dest].name+' · +'+reward(s)+' coins · +55 XP';
    const holding=job?.mode==='line'?'Cable · 3 coins paid':job?.mode==='sling'?'Strapped · +4 weight':amount(quote.item)?'Hand carry · ready':'Gather one at origin';
    const freight=()=>'<div class="freight">'+stamp('freight')+row('Consignment',desc+' · '+holding)+'</div>';
    const personName = (q) => resident(q.site, q.npc).name;
    const stockHere = stock(i);
    const destination = (site) => {
      const price = ticket(s, i, site.id);
      return price ? price + ' coin' + (price === 1 ? '' : 's') : 'Free';
    };
    const goal = q
      ? row(
          q.title,
          q.goal + '  ·  ' + personName(q) + ' in ' + sites[q.site].name,
          land && q.site === i ? btn('Meet crew', 'talk ' + q.npc, 'primary') : btn('Find route', 'page map'),
        )
      : '';
    el('header').innerHTML =
      stamp('compass')+'<div><small>THE COMMON LIFT　 /　 ' +
      (land ? 'DECK ' + chapter[i] : landing(s.p)?'SURVEY STOP · '+s.p.y+' m':'IN TRANSIT') +
      '</small><h2>' +
      escape(land ? t.name : landing(s.p)?.name||'In transit') +
      '</h2></div>' +
      btn('Resume', 'close');
    el('nav').innerHTML = Object.entries(tabs)
      .map(([k, v]) => btn(v, 'page ' + k, page === k || (k === 'people' && page === 'talk') ? 'active' : ''))
      .join('');
    el('footer').textContent =
      notice ||
      'Lv. ' +
        p.level +
        '   ·   ' +
        p.xp +
        ' / ' +
        p.level * 100 +
        ' XP   ·   ' +
        p.coins +
        ' coins   ·   ' +
        p.points +
        ' skill points';
    const heading = (x) => '<h3>' + escape(x) + '</h3>';
    const message = (x) => '<p>' + escape(x) + '</p>';
    const midair =
      message('Land on a deck for access to its workshops, residents and cable line.') +
      btn('Recover to last safe deck', 'rescue');
    const surveyStop=landing(s.p);
    const survey=heading('Survey line · '+s.records.length+' / 9')+
      message('Ride from Stonewake for free. Cross the lamp walk at each stop and read the brass bell to restore its light.')+
      (surveyStop?btn('Return to Stonewake','survey 9','primary'):'')+
      strata.map(b=>row(b.name,b.y+' m · '+b.ruin+' · '+phases[growthPhase(s.day,b.id)]+(s.records.includes(b.id)?' · Lit':''),surveyStop===b?'Here':btn('Go','survey '+b.id))).join('');
    let h = '';
    if (tab === 'town') {
      const project = projects[i];
      const trade = offer(s, i), mill = millReport(s, i);
      const keeper = resident(i, crewIndex(i, 5, s.day));
      h = land
        ? message(t.detail) + (atCounter(s.p,t)?heading('At the counter · '+keeper.name):'')+
          goal +
          row(mill.name, 'Shift ' + s.day + ' · ' + mill.status + (mill.waiting ? ' · Wages overdue' : ''), btn('Supply line','page industry')) +
          row(
            keeper.name + ' · Market',
            trade.cost +
              ' ' +
              items[trade.give].name +
              ' → 1 ' +
              items[trade.take].name +
              ' · ' +
              (trade.total >= 3 ? 'Cooperative rate' : trade.total + '/3 shifts to open a second stall'),
            (exchangeIssue(s,i)?'<small>'+escape(exchangeIssue(s,i))+'</small>':'')+
            (trade.complete?'<button disabled>Restock tomorrow</button>':btn('Barter', 'exchange')),

          ) +
          heading(t.tech+' · '+carriedWeight(p).toFixed(1)+' / '+capacity(p)+' weight') +
          stockHere
            .map((k) =>
              row(
                items[k].name,
                amount(k) + ' carried · ' + items[k].price + ' coins',
                btn('Gather', 'gather ' + k) +
                  btn('Buy', 'buy ' + k) +
                  (amount(k) ? btn('Sell', 'sell ' + k) : ''),
              ),
            )
            .join('') +
          heading('Community work') +
          row(
            project.name,
            project.benefit +
              (s.works.includes(i)
                ? ''
                : ' ' +
                  Object.entries(project.items)
                    .map(([k, n]) => items[k].name + ' ' + amount(k) + '/' + n)
                    .join(' · ')),
            s.works.includes(i) ? 'Built' : btn('Build', 'build'),
          ) +
          heading('Freight & shelter') +
          freight()+row('Freight run '+(s.runs+1),job?'One crate · one outside strap · unload at origin for refund.':'Carry loose, strap a crate or pay the cable.',
            btn(job?'Deliver':'Take job','cargo')+(job?btn('Cancel','cancel'):'')+
            (job&&job.from===i?(job.mode?btn('Unload','unload'):btn('Strap +4','sling')+btn('Send · 3 coins','line')):''))+
          row('Bunkhouse', 'Rest until the next shift', btn('Rest', 'rest'))
        : midair;
    } else if (tab === 'survey') {
      h=survey;
    } else if (tab === 'map') {
      h =
        (surveyStop?survey:land&&i===0?btn('Survey line · nine heights','page survey','primary'):message('Survey lift departs Stonewake.'))+sketch(s,sites)+message('Walk the plank bridges, glide down, or ride the cable. Check the fare before boarding.') +
        sites
          .slice()
          .reverse()
          .map((site) =>
            row(
              chapter[site.id] + '  ' + site.name,
              site.tech + ' · ' + site.y + ' m' + (site.id === q?.site ? ' · Current objective' : ''),
              !land ? '' : site.id === i ? 'Here' : btn('Ride · ' + destination(site), 'ride ' + site.id),
            ),
          )
          .join('') +
        (!land ? midair : '');
    } else if (tab === 'journal') {
      h =
        (q ? goal + message(q.hint) : heading('Charter signed')) +
        (job?freight():'')+
        sketch(s,sites)+
        heading('Field notes · '+s.seen.length+' / 5 decks')+
        message(s.seen.map(i=>sites[i].name).join('   •   '))+
        message(s.knot?'Double knot · a lost basket saved. Ask Stonewake’s workers about the repair.':'Follow the lamps west of Stonewake market. Who tied the fresh knot?')+
        heading(c.done.length + ' of ' + quests.length + ' chapters') +
        quests
          .filter((a) => c.done.includes(a.id))
          .reverse()
          .map((a) => row(a.title, sites[a.site].name + ' · ' + a.goal))
          .join('') +
        (c.ending ? btn('Read ending', 'page ending') : '');
    } else if (tab === 'people') {
      const start = directory * 10;
      const displayPerson = (n) => {
        let r = resident(i, n);
        return row(
          r.name,
          r.role + ' · ' + (shiftRole(i, n, s.day) || 'Off shift') + ' · ' + r.socialClass,
          btn(q?.site === i && n === q.npc ? 'Quest' : 'Talk', 'talk ' + n),
        );
      };
      h = land
        ? heading('Deck crew') +
          [0, 1, 2, 3, 4, 5].map((n) => displayPerson(crewIndex(i, n, s.day))).join('') +
          heading('Shift ' + s.day + ' · household register') +
          btn('Previous', 'prev') +
          btn(start + 1 + '–' + (start + 10) + ' / 1,000', 'next') +
          btn('Next', 'next') +
          Array.from({ length: 10 }, (_, j) => displayPerson(start + j)).join('')
        : midair;
    } else if (tab === 'talk') {
      const who = resident(i, person);
      h = heading(who.name+' · '+who.role) + message(speech) + btn('Ask more', 'talk ' + person);
      if (q && person === q.npc && q.site === i) {
        h +=
          heading(q.title) +
          message(q.text) +
          message(q.goal) +
          (q.costs
            ? message(
                'Required · ' +
                  Object.entries(q.costs)
                    .map(([k, v]) => items[k].name + ' ' + amount(k) + '/' + v)
                    .join(' · '),
              )
            : '') +
          (q.finalChoices
            ? q.finalChoices.map((a, n) => btn(a.label, 'quest ' + q.id + ' ' + n, 'primary')).join('')
            : btn('Complete task', 'quest ' + q.id, 'primary')) +
          message(q.hint);
      }
      const mill = millReport(s, i), duty = shiftRole(i, person, s.day);
      h += row(duty || 'Off shift', who.socialClass + ' · ' + who.access) +
        row(mill.ally === person ? 'Your sponsor · ' + mill.status : mill.status,
          mill.aided === s.day ? 'The shift is covered.' : duty ?
            'Give 1 ' + items[mill.output].name + ' for unpaid hands. Two shifts earn warehouse access.' :
            'Visit the deck crew to support today’s shift.',
          duty && mill.aided !== s.day ? btn('Give 1 · '+items[mill.output].name, 'sponsor ' + person) : '');
    } else if (tab === 'industry') {
      const r = millReport(s, i);
      h = land ?
        heading(r.name + ' · Shift ' + s.day) + message(r.task + '.') +
        row(items[r.input].name + ' from ' + r.source, r.feed + ' in stores · ' + amount(r.input) + ' carried',
          r.demand ? btn('Supply 1 · +' + r.bid + ' coins', 'supply') : 'Stocked') +
        row(items[r.output].name + ' for ' + r.destination, r.supply + ' for sale · ' + r.sent + ' sent · ' + r.made + ' made last dawn',
          r.supply ? btn('Buy 1 · ' + r.ask + ' coins', 'wholesale') : 'Sold out') +
        message('Each dawn the cable moves stock one stop. Cold vents halt salt production. Carry shortages yourself to earn a premium.') +
        row(r.status + ' · ' + r.foreman.name, r.shared ? 'Public line · wage protection' :
          (r.priority ? 'One crate reserved by the houses.' : 'Open allotment.') +
          (r.waiting ? ' Workers unpaid for ' + r.waiting + ' shift(s).' : '') + ' Help two shifts for preferred rates.',
          btn('Meet crew', 'talk ' + crewIndex(i, 5, s.day))) +
        (r.harvest?message(i===0?'The graft nursery sends fallen timber this shift.':'The spore pens send shelf fibre this shift.'):'') +
        heading('Freight circuit · ' + r.pressure + ' vents') +
        sites.map(site => {
          const other = millReport(s, site.id);
          return row(site.name + ' · ' + other.name, other.demand ?
            'Needs ' + items[other.input].name + ' · pays ' + other.bid + ' coins each' : 'Supplied');
        }).join('') + btn('Back to deck', 'page town') : midair;
    } else if (tab === 'bag') {
      h =
        (job?freight():'')+heading('Satchel · ' + carriedWeight(p).toFixed(1) + ' / ' + capacity(p) + ' weight · ' + p.health + ' health') +
        Object.keys(items)
          .filter(amount)
          .map((k) =>
            row(
              items[k].name + ' × ' + amount(k),
              items[k].category,
              (items[k].slot ? btn('Equip', 'equip ' + k) : k === 'fruit' ? btn('Eat', 'use ' + k) : '') +
                btn('Drop 1', 'drop ' + k),
            ),
          )
          .join('') +
        (!Object.keys(items).some(amount) ? message('Gather supplies in Deck, or buy local goods.') : '') +
        heading('Worn gear') +
        ['boots', 'charm']
          .map((slot) =>
            row(
              slot,
              p.equipment[slot] ? items[p.equipment[slot]].name : 'Empty',
              p.equipment[slot] ? btn('Remove', 'unequip ' + slot) : '',
            ),
          )
          .join('');
    } else if (tab === 'craft') {
      h = Object.entries(recipes)
        .map(([k, v]) =>
          row(
            v.name,
            Object.entries(v.inputs)
              .map(([id, n]) => items[id].name + ' ' + amount(id) + '/' + n)
              .join(' · '),
            btn(
              'Craft · ' +
                sites[['salvage', 'cultivation', 'mills', 'steam', 'charter'].indexOf(v.station)].name,
              'craft ' + k,
            ),
          ),
        )
        .join('');
    } else if (tab === 'skills') {
      h =
        row(
          standing(s).name,
          'Complete community work, freight runs and hearings to gain standing. Delivery bonus +' +
            standing(s).extra +
            ' coins. Projects built ' +
            s.works.length +
            '/5.',
        ) +
        heading(p.points + ' unspent points') +
        Object.entries(skills)
          .map(([k, v]) =>
            row(
              v.name,
              v.description +
                (v.requires ? ' Needs ' + v.requires.map((a) => skills[a].name).join(', ') : ''),
              p.skills.includes(k) ? 'Learned' : btn('Learn · ' + v.cost, 'learn ' + k),
            ),
          )
          .join('');
    } else if (tab === 'ending') {
      h =
        '<small>THE COMMON LIFT　 /　 EPILOGUE</small><h2>' +
        (c.ending === 'commons' ? 'An open line' : 'The night charter') +
        '</h2>' +
        message(
          c.ending === 'commons'
            ? 'The houses take down their fare boards. From now on every passenger rides free, and every deck sends a keeper to the line.'
            : 'The houses keep their freight rights. A red bell now guarantees passage down to Stonewake. The first emergency sling carries a midwife.',
        ) +
        message('The Common Lift is complete. The five decks remain open for travel, trade and new work.') +
        btn('Keep exploring', 'close', 'primary');
    } else if(tab==='lost'){
      h=heading('Rendering interrupted')+message('Reload to try this expedition again.')+btn('Retry','retry');
    } else if(tab==='settings'){
      h=heading('Field settings')+Object.entries({touch:'Touch controls',scale:'Large HUD',contrast:'High contrast',fade:'Translucent HUD',still:'Reduced motion',mute:'Mute all',ambient:'Wind ambience',effects:'Action sounds'}).map(([k,v])=>row(v,'',btn(options.prefs[k]?'On':'Off','opt '+k,options.prefs[k]?'active':''))).join('');
    } else if (tab === 'reset') {
      h =
        message('Erase this expedition and start again?') +
        btn('Erase expedition', 'reset') +
        btn('Cancel', 'page help');
    } else {
      h =
        heading('Across the Canopy') +btn('Settings','page settings','primary')+btn('Switch view','view')+
        message('Touch · steer with the left pad, drag the view, hold Climb at the rail. Hold Glide to jump and fly. Brake slows descent.')+
        message(
          'WASD to walk · Shift to run · drag to look · V to change view. Jump with Space and hold it to glide. Hold F at the ladder to climb, then hold Space to launch. Hold B to brake. Jump in the golden updraft at the east side of a deck for lift.',
        ) +
        message(
          'E opens the local deck. M travel · I pack · K skills · J journal · R recover · Esc menu. Progress saves here in this browser.',
        ) +
        btn('Save now', 'save') +
        btn('Recover', 'rescue') +
        btn('New game', 'page reset');
    }
    if(tab==='town'&&surveyStop)h=heading(surveyStop.ruin)+(s.records.includes(surveyStop.id)?message(surveyStop.text)+message(s.relays.includes(surveyStop.id)?surveyStop.spur.effect:'Return to the lift. Follow the turquoise lamps west to '+surveyStop.spur.name+' to supply '+sites[surveyStop.spur.mill].name+' and earn crew trust.'):message('Follow the lamp walk to the bell.')+btn('Read bell','read','primary'))+survey;
    if(tab==='town'&&surveyStop)h+=row('East grove',phases[growthPhase(s.day,surveyStop.id)]+' · Rest at a settlement to advance the forest cycle.');
    if(tab==='town'&&land&&i===0)h=btn('Survey line · nine heights','page survey')+h;
    if(tab==='journal')h+=heading('Survey log · '+s.records.length+' / 9')+s.records.map(i=>row(strata[i].ruin,strata[i].text+' '+(s.relays.includes(i)?strata[i].spur.effect:'West trail · '+strata[i].spur.name))).join('');
    body.innerHTML = (s.receipts.length&&['bag','journal','town'].includes(tab)?'<div class="receipt">'+stamp('freight')+'<div>'+escape(s.receipts[0])+'</div>'+btn('File ('+s.receipts.length+')','dismiss')+'</div>':'')+h;
    for(const button of panel.querySelectorAll('[data-cmd="cargo"]'))button.dataset.order=s.runs+(job?'in':'out');
    const focus=previousFocus&&Array.from(panel.querySelectorAll('button')).find(b=>b.dataset.cmd===previousFocus);
    (focus||el('nav .active')||el('header button')).focus({preventScroll:true});
    if(!keep)el('nav .active')?.scrollIntoView({block:'nearest',inline:'nearest'});
    el('footer').setAttribute('role','status');
    body.scrollTop = previous;
  }
  function command(cmd) {
    let [verb, id, n] = cmd.split(' ');
    if(verb==='opt'){options.toggle(id);return show('settings',true);}
    if(verb==='retry')return location.reload();
    if(verb==='view'){view();return show('');}
    if (verb === 'page') return show(id);
    if (verb === 'close') return show('');
    if (verb === 'next' || verb === 'prev') {
      directory = (directory + (verb === 'next' ? 1 : 99)) % 100;
      return show('people');
    }
    if (verb === 'save') {
      notice = save() ? 'Saved on this device.' : 'Storage unavailable.';
      return show(page, true);
    }
    if (verb === 'reset') {
      game.reset();restart();queue.length=0;clearTimeout(timer);nextNotice();directory=0;
      save();
      return show('');
    }
    const count=game.read().receipts.length;
    const result = game.act(verb, id, Number(n || 0));
    save();
    if(game.read().receipts.length>count)audio.cue(verb==='cargo'?'freight':'exchange');
    if(verb==='rescue')audio.cue('rescue');
    if (verb==='survey'||verb === 'ride' || verb === 'rescue') {
      notify(result);
      return show('');
    }
    if (verb === 'talk') {
      person = Number(id);
      speech = result;
      return show('talk');
    }
    if (verb === 'rest') directory = (game.read().day - 1) % 100;
    if (verb === 'quest' && game.read().campaign.ending) return show('ending');
    notice = result;
    show(verb === 'quest' && game.read().campaign.done.includes(id) ? 'journal' : page, true);
  }
  div.addEventListener('click', (e) => {
    let cmd = e.target.closest('[data-cmd]')?.dataset.cmd;
    if(e.detail>1&&cmd==='cargo')return;
    if(cmd==='cargo')cmd+=' '+e.target.closest('button').dataset.order;
    if (cmd) command(cmd);
  });
  let compact=false;
  el('.hint').addEventListener('click',e=>{
    if(e.target.closest('[data-fold]')){compact=!compact;key='';}
  });
  function update(project,brake){
    if(page)return;
    const s=game.read(),p=s.p,t=nearest(p),a=service(t),q=available(s.campaign)[0];
    const altitude=Math.round(p.y),distance=Math.hypot(p.x-a.x,p.z-a.z);
    const onRail=p.climbing||distance<1.55||p.grounded&&p.y===a.top;
    const air=!p.grounded&&!p.climbing;
    const inLift=Math.hypot(p.x-a.ventX,p.z-a.ventZ)<=4.5;
    const next=a.next,upper=next?next.name+' '+next.y+' m':'Summit';
    const b=landing(p),zone=band(p.y),atBell=b&&Math.hypot(p.x+40,p.z-33)<3.5;
    const title=s.car?'Survey lift · '+(strata[s.car.to]?.name||'Stonewake'):b?(s.relays.includes(b.id)?'Supplied · '+sites[b.spur.mill].name:s.records.includes(b.id)?'West of lift · '+b.spur.name:atBell?'Deck · Read bell':'Follow lamps to bell'):air?(p.gliding?(brake?'Braking':inLift?'Rising air':'Gliding'):'Falling') :
      onRail?'Launch · '+upper : atCounter(p,t)?'Market · open Deck':
      p.x<-14&&t.id===0?'Repair walk · east to safety':
      s.job?'1 '+items[s.job.item].name+' → '+sites[s.job.dest].name:q?.title||'Free exploration';
    const note=b||s.car?zone.name:air?(options.prefs.touch?'Hold Glide · Rescue':'Space · glide / R · rescue'):onRail?(altitude===a.top?'Thermal east · bridge safe':options.prefs.touch?'Hold Climb':'Hold F · climb'):s.job?'Consignment':q?sites[q.site].name+' · '+(s.campaign.done.length+1)+' / 11':'Charter signed';
    const current=[title,note,t.id,altitude,s.pack.coins,compact,s.pack.level].join();
    if(current!==key){
      key=current;
      if(!el('.top').firstChild||el('.top').dataset.status!==[t.id,s.pack.level,s.pack.coins].join()){el('.top').dataset.status=[t.id,s.pack.level,s.pack.coins].join();el('.top').innerHTML=`<a class="sign" href="?world=regions" aria-label="Explore the open world">${stamp('leaf')}<div><small>OPEN WORLD ↗ · ${altitude} m</small><b>${t.name}</b></div></a>`+
        btn('Lv '+s.pack.level, 'page skills','wide')+btn(''+s.pack.coins,'page bag','wide')+btn('Travel','page map','wide')+
        btn('Deck','page town','primary')+btn('Journal','page journal')+btn('Menu','page help');}
      el('.sign b').textContent=b||s.car?zone.name:t.name;
      el('.sign small').textContent='COMMON LIFT · '+altitude+' m';
      el('.hint').innerHTML=`<button data-fold aria-expanded="${!compact}" aria-label="Toggle objective">${stamp(s.job?'freight':'compass')}${compact&&!air?'':'<div><small>'+escape(note)+'</small><strong>'+escape(title)+'</strong></div>'}</button>`;
    }
    div.classList.toggle('alert',air||onRail);
    if(s.p.vy< -7&&!p.gliding)div.dataset.danger='fall';else delete div.dataset.danger;
    const marks=[];
    function pin(x,y,z,label,cmd,kind){
      const xy=project(x,y,z);if(!xy)return;
      const [u,v]=xy,w=innerWidth*u/100,h=innerHeight*v/100;
      const width=label.length*8+32;
      if(w<width/2+12||w>innerWidth-width/2-12||h<99||h>innerHeight-115||
        (Math.abs(u-50)<14&&v>42&&v<83)||marks.some(m=>Math.abs(m.w-w)<(width+m.width)/2+12&&Math.abs(h-m.h)<52))return;
      const tag=cmd?'button':'span';
      marks.push({w,h,width,html:`<${tag} class="${kind}" style="left:${u}%;top:${v}%" ${cmd?'data-cmd="'+cmd+'"':''}>${escape(label)}</${tag}>`});
    }
    if(onDeck(p,t)&&!air&&!onRail){
      if(q?.site===t.id){
        const [x,z]=spots[q.npc];
        pin(t.x+x,t.y+2.83,t.z+z,'◆ '+resident(t.id,q.npc).name.split(' ')[0],'talk '+q.npc,'quest');
      }
      pin(a.marketX,t.y+4.32,a.marketZ,'Market','page town','market');
      pin(a.x,t.y+3.1,a.z,'Climb · '+a.top+' m','','rail');
      pin(a.ventX,t.y+1.24,a.ventZ,'↑ Lift','','warm');
    }
    if(b)pin(-40,b.y+4.8,32,b.ruin,'page town','quest');
    if(next&&!air&&!b)pin(next.x,next.y+3,next.z,'Bridge · '+upper,'','path');
    const html=marks.map(m=>m.html).join(''),pins=el('.pins');
    if(pins.dataset.markers!==html){pins.dataset.markers=html;pins.innerHTML=html;}
  }
  return {show,notify,update,command,get page(){return page;}};
}
