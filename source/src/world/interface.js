import { crewIndex, projects, standing, ticket } from './commons.js';
import { sites, nearest, onDeck, spots } from './sites.js';
import { items, stock, skills, recipes, capacity, carriedWeight } from './pack.js';
import { resident } from './people.js';
import { quests, available } from './campaign.js';
const escape = (t) =>
  String(t)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
const btn = (text, cmd, css = '') =>
  '<button class="' + css + '" data-cmd="' + cmd + '">' + escape(text) + '</button>';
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
export function display(host, game, save) {
  const div = document.createElement('div');
  div.className = 'lift';
  div.innerHTML =
    '<div class="top"></div><div class="pins"></div><div class="hint"></div><div class="toast" role="status"></div><section hidden><header></header><nav></nav><main></main><footer></footer></section>';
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
  function notify(message) {
    if (!message) return;
    clearTimeout(timer);
    el('.toast').textContent = message;
    timer = setTimeout(() => (el('.toast').textContent = ''), 3400);
  }
  function show(tab, keep = false) {
    page = tab;
    panel.hidden = !tab;
    if (!tab) {
      key = '';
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
      '<div><small>THE COMMON LIFT　 /　 ' +
      (land ? 'DECK ' + chapter[i] : 'IN TRANSIT') +
      '</small><h2>' +
      escape(land ? t.name : 'Above the forest') +
      '</h2></div>' +
      btn('Resume ×', 'close');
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
    let h = '';
    if (tab === 'town') {
      const project = projects[i];
      h = land
        ? message(t.detail) +
          goal +
          heading(t.tech) +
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
          row(
            job ? 'Carry ' + items[job.item].name + ' to ' + sites[job.dest].name : 'Local deliveries',
            '' +
              ((s.works.includes(0) ? 19 : 16) + standing(s).extra) +
              ' coins · 55 XP each · ' +
              s.runs +
              ' delivered',
            btn(job ? 'Deliver' : 'Take job', 'cargo') + (job ? btn('Cancel', 'cancel') : ''),
          ) +
          row('Bunkhouse', 'Rest until the next shift', btn('Rest', 'rest'))
        : midair;
    } else if (tab === 'map') {
      h =
        message('Walk the plank bridges, glide down, or ride the cable. Check the fare before boarding.') +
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
        (job
          ? row(
              'Freight',
              items[job.item].name + ' from ' + sites[job.from].name + ' → ' + sites[job.dest].name,
            )
          : '') +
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
          r.role + ' · ' + r.socialClass,
          btn(q?.site === i && n === q.npc ? 'Quest' : 'Talk', 'talk ' + n),
        );
      };
      h = land
        ? heading('Deck crew') +
          [0, 1, 2, 3, 4].map((n) => displayPerson(crewIndex(i, n, s.day))).join('') +
          heading('Shift ' + s.day + ' · household register') +
          btn('Previous', 'prev') +
          btn(start + 1 + '–' + (start + 10) + ' / 1,000', 'next') +
          btn('Next', 'next') +
          Array.from({ length: 10 }, (_, j) => displayPerson(start + j)).join('')
        : midair;
    } else if (tab === 'talk') {
      const who = resident(i, person);
      h = heading(who.role) + message(speech) + btn('Ask more', 'talk ' + person);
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
    } else if (tab === 'bag') {
      h =
        heading('Pouch · ' + carriedWeight(p) + ' / ' + capacity(p) + ' weight · ' + p.health + ' health') +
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
        btn('Keep exploring', 'close', 'primary') +
        btn('Play The Upward Signal', 'signal');
    } else if (tab === 'reset') {
      h =
        message('Erase this expedition and start again? Your Upward Signal save is separate.') +
        btn('Erase expedition', 'reset') +
        btn('Cancel', 'page help');
    } else {
      h =
        heading('Across the Canopy') +
        message(
          'WASD to walk · Shift to run · drag to look · V to change view. Jump with Space and hold it to glide. Jump in the golden updraft at the east side of a deck for lift.',
        ) +
        message(
          'E opens the local deck. M travel · I pack · K skills · J journal · R recover · Esc menu. Progress saves here in this browser.',
        ) +
        btn('Save now', 'save') +
        btn('Recover', 'rescue') +
        btn('New game', 'page reset') +
        btn('Play The Upward Signal', 'signal');
    }
    body.innerHTML = h;
    body.scrollTop = previous;
  }
  function command(cmd) {
    let [verb, id, n] = cmd.split(' ');
    if (verb === 'page') return show(id);
    if (verb === 'close') return show('');
    if (verb === 'signal') {
      save();
      location.href = '?story=signal';
      return;
    }
    if (verb === 'next' || verb === 'prev') {
      directory = (directory + (verb === 'next' ? 1 : 99)) % 100;
      return show('people');
    }
    if (verb === 'save') {
      notice = save() ? 'Saved on this device.' : 'Storage unavailable.';
      return show(page, true);
    }
    if (verb === 'reset') {
      game.reset();
      save();
      return show('');
    }
    const result = game.act(verb, id, Number(n || 0));
    save();
    if (verb === 'ride' || verb === 'rescue') {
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
    if (cmd) command(cmd);
  });
  function update(project) {
    const s = game.read(),
      p = s.pack,
      t = nearest(s.p),
      q = available(s.campaign)[0];
    const current = [t.id, s.day, p.level, p.xp, p.coins, q?.id, s.p.gliding, onDeck(s.p)].join();
    if (key !== current) {
      key = current;
      el('.top').innerHTML =
        '<div><small>ACROSS THE CANOPY　 /　 ' +
        chapter[t.id] +
        '</small><b>' +
        t.name +
        '</b></div>' +
        btn('Lv ' + p.level + '　·　' + p.xp + ' XP', 'page skills') +
        btn('Pack　' + p.coins + ' ◇', 'page bag') +
        btn('Travel', 'page map') +
        btn('☰', 'page help');
      el('.hint').innerHTML =
        '<div><small>' +
        (s.p.gliding
          ? 'GLIDING'
          : q
            ? sites[q.site].name + '　/　' + (s.campaign.done.length + 1) + ' OF ' + quests.length
            : 'CHARTER SIGNED') +
        '</small><strong>' +
        escape(q?.title || 'Free exploration') +
        '</strong></div>' +
        btn('E　Deck', 'page town', 'primary') +
        btn('J　Journal', 'page journal');
    }
    const pins = el('.pins');
    const pos = (x, y, z) => {
      const point = project(x, y, z);
      return point && point[0] > 1 && point[0] < 99 && point[1] > 8 && point[1] < 88
        ? 'left:' + point[0] + '%;top:' + point[1] + '%'
        : null;
    };
    let markers = '';
    if (onDeck(s.p, t)) {
      for (const [slot, [x, z]] of spots.entries()) {
        if ((q?.site === t.id && q.npc === slot) || Math.hypot(t.x + x - s.p.x, t.z + z - s.p.z) > 4)
          continue;
        const id = crewIndex(t.id, slot, s.day),
          at = pos(t.x + x, t.y + 2.35, t.z + z);
        if (at)
          markers +=
            '<button style="' +
            at +
            '" data-cmd="talk ' +
            id +
            '">' +
            escape(resident(t.id, id).name.split(' ')[0]) +
            '</button>';
      }
    }
    if (onDeck(s.p, t) && q?.site === t.id) {
      const [x, z] = spots[q.npc];
      let style = pos(t.x + x, t.y + 2.5, t.z + z);
      if (style)
        markers +=
          '<button style="' +
          style +
          '" data-cmd="talk ' +
          q.npc +
          '">◆ ' +
          escape(resident(t.id, q.npc).name) +
          '</button>';
    }
    const vent = pos(t.x + 6, t.y + 0.75, t.z);
    if (vent) markers += '<span style="' + vent + '">↑ Thermal</span>';
    if (pins.dataset.markers !== markers) {
      pins.dataset.markers = markers;
      pins.innerHTML = markers;
    }
  }
  return {
    show,
    notify,
    update,
    command,
    get page() {
      return page;
    },
  };
}
