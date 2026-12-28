// Product rules for the regional world. The save owns the clock, equipment,
// receipts and changed settlements. Viewing a settlement never creates a save
// entry. Remote workshops catch up against the same weather on next visit.
import { airAt } from './soar-air.js';
import { growStand } from './growth.js';
import { community, DAY_SECONDS, roster } from './trade-community.js';

export function newBook() {
  return {
    clock: 0,
    day: 1,
    credits: 4,
    delivered: 0,
    serial: 0,
    receipt: null,
    rig: 'glider',
    tool: null,
    pouch: null,
    cargo: null,
    lead: null,
    sites: {},
  };
}

const address = /^-?\d+:-?\d+:-?\d+$/;
const label = (name) =>
  typeof name === 'string' && name.length > 0 && name.length <= 128 && !/[<>]/.test(name);
const count = (n) => Number.isSafeInteger(n) && n >= 0;
const toolId = (id) => id + '/spanner';
const validTool = (id) =>
  id === null ||
  (typeof id === 'string' && address.test(id.split('/')[0]) && id === toolId(id.split('/')[0]));
const validSite = (s) => s && address.test(s.id) && Number.isInteger(s.seed);
const belts = ['mill', 'hoist'];
const parcels = ['cord', 'cloth', 'gears', 'salt', 'lenses', 'meal', 'shelf caps', 'metal'];
const validShipment = (book, p) =>
  p &&
  p.id === book.serial &&
  p.id > (book.receipt?.id ?? 0) &&
  address.test(p.from) &&
  label(p.name) &&
  parcels.includes(p.goods) &&
  (p.bin === 'meal') === (p.goods === 'meal') &&
  (p.bin === 'metal') === (p.goods === 'metal') &&
  ['stock', 'meal', 'metal'].includes(p.bin) &&
  book.rig === 'frame';

function validOwner(b) {
  return (
    ['glider', 'frame'].includes(b.rig) &&
    validTool(b.tool) &&
    validTool(b.pouch) &&
    !(b.tool && b.pouch) &&
    count(b.serial) &&
    count(b.credits) &&
    count(b.delivered) &&
    (b.cargo === null || validShipment(b, b.cargo)) &&
    (b.receipt === null
      ? b.delivered === 0
      : count(b.receipt?.id) &&
        b.delivered > 0 &&
        b.delivered <= b.receipt.id &&
        b.receipt.id <= b.serial &&
        address.test(b.receipt.to) &&
        address.test(b.receipt.from) &&
        b.receipt.from !== b.receipt.to &&
        parcels.includes(b.receipt.goods) &&
        count(b.receipt.pay) &&
        count(b.receipt.day) &&
        b.receipt.day <= b.day)
  );
}

function validMetals(s, regional) {
  const hasMetal = 'metal' in s;
  if (regional !== undefined && hasMetal !== regional) return false;
  if (!hasMetal) return !['scrap', 'reserve', 'recovered', 'reinforced'].some((k) => k in s);
  return (
    [s.scrap, s.metal, s.reserve].every(count) &&
    typeof s.recovered === 'boolean' &&
    typeof s.reinforced === 'boolean'
  );
}

function validWorks(s, regional) {
  return (
    s &&
    typeof s === 'object' &&
    validMetals(s, regional) &&
    (s.through == null || (Number.isFinite(s.through) && s.through >= 0)) &&
    belts.includes(s.belt) &&
    [s.day, s.stock, s.food, s.meal, s.beams, s.received, s.made].every(count) &&
    [s.broken, s.planned, s.shelter, s.braced, s.declined, s.answered].every((v) => typeof v === 'boolean') &&
    !(s.planned && s.shelter) &&
    Number.isFinite(s.turn) &&
    s.turn >= 0 &&
    s.turn < 1
  );
}

// Run on hydration, not on every frame. A receipt high-water mark rejects
// a stale parcel replay without retaining a receipt per transaction forever.
export function validBook(b, regional) {
  return validState(b, regional) && validMetalRoute(b);
}

// Whole-slot checks require both endpoints. During a transaction, the
// local draft deliberately holds only the workshop being changed.
function validMetalRoute(b) {
  const recorded = (id) => count(b.sites[id]?.metal);
  return (
    (b.cargo?.goods !== 'metal' || recorded(b.cargo.from)) &&
    (b.receipt?.goods !== 'metal' || (recorded(b.receipt.from) && recorded(b.receipt.to)))
  );
}

function validState(b, regional) {
  return Boolean(
    b &&
    Number.isFinite(b.clock) &&
    b.clock >= 0 &&
    b.clock < Number.MAX_SAFE_INTEGER &&
    b.day === 1 + Math.floor(b.clock / DAY_SECONDS) &&
    validOwner(b) &&
    (regional !== false || (b.cargo?.goods !== 'metal' && b.receipt?.goods !== 'metal')) &&
    (b.lead === null ||
      (address.test(b.lead?.from) &&
        label(b.lead.writer) &&
        label(b.lead.name) &&
        (b.lead.reply === null || label(b.lead.reply)))) &&
    b.sites &&
    typeof b.sites === 'object' &&
    !Array.isArray(b.sites) &&
    Object.entries(b.sites).every(
      ([id, s]) =>
        address.test(id) && validWorks(s, regional) && s.day <= b.day && (s.through ?? 0) <= b.clock + 1e-6,
    ),
  );
}

function daily(s, day, village) {
  const elapsed = day - s.day;
  if (elapsed <= 0) return;
  s.day = day;
  s.meal = Math.max(0, s.meal - elapsed);
  s.food = Math.min(8, s.food + elapsed * (village.scores.food > 0.3 ? 2 : 1));
  s.stock = Math.min(6, s.stock + elapsed * (village.shipments ?? 1));
  if (village.material) s.recovered = false;
  s.beams = Math.min(4, s.beams + elapsed);
  s.received = 0;
}

function current(book, site, village) {
  const saved = book.sites[site.id];
  if (!saved)
    return {
      day: book.day,
      through: book.clock,
      ...(site.r8
        ? {
            scrap: 0,
            metal: 0,
            reserve: Math.floor(2 * village.routes),
            recovered: false,
            reinforced: false,
          }
        : {}),
      stock: 2 + Math.floor(village.scores.access * 2),
      food: 3 + Math.floor(4 * village.scores.food),
      meal: 0,
      beams: 4,
      belt: 'hoist',
      broken: false,
      turn: 0,
      made: 0,
      received: 0,
      planned: false,
      shelter: false,
      braced: false,
      declined: false,
      answered: false,
    };
  const local = { ...saved };
  settle(local, book.clock, site, village);
  return local;
}

const onShift = (clock) => clock % DAY_SECONDS < DAY_SECONDS / 2;
const grinding = (s, clock) => !s.broken && s.belt === 'mill' && onShift(clock) && s.food > 0 && s.meal < 8;
const cableLoad = (s) => 2 + (s.shelter ? 2 : 0) + (s.broken ? 3 : 0);
const rating = (s, village) => village.capacity + (s.braced ? 2 : 0) + (s.reinforced ? 2 : 0);

// The shaft and sail share a field. Sample each one-second wind interval
// once per mill, independent of how many frames the player spent nearby.
function intake(site, second) {
  return airAt(site, site.x + 7, site.y + 9, site.z - 7, second);
}
function settle(s, until, site, village, supplied) {
  const watch = DAY_SECONDS / 2;
  let t = s.through ?? (s.day - 1) * DAY_SECONDS;
  // No work when the brake is on. Bulk calendar advancement is O(1).
  if (s.belt === 'mill' && !s.broken) {
    // The breeze is periodic. Once food and output have reached the same
    // dawn state, fast-forward full days instead of simulating old frames.
    const seen = new Map();
    while (t < until) {
      daily(s, 1 + Math.floor(t / DAY_SECONDS), village);
      if (t % DAY_SECONDS === 0 && until - t >= DAY_SECONDS * 2) {
        const key = [s.food, s.meal, s.turn, s.stock, s.beams].join('/');
        const last = seen.get(key);
        if (last) {
          const days = Math.floor((until - t) / (t - last.t));
          if (days > 0) {
            s.made += (s.made - last.made) * days;
            t += (t - last.t) * days;
            s.day = 1 + Math.floor(t / DAY_SECONDS);
            continue;
          }
        }
        seen.set(key, { t, made: s.made });
      }
      if (!grinding(s, t)) {
        t = Math.min(until, (1 + Math.floor(t / watch)) * watch);
        continue;
      }
      const next = Math.min(until, Math.floor(t) + 1);
      const wind = supplied === undefined ? intake(site, Math.floor(t)) : supplied;
      const speed =
        wind?.x == null && wind?.z == null ? 1 : Math.min(4, Math.hypot(wind.x || 0, wind.z || 0));
      const work = s.turn + ((next - t) * speed) / 6;
      const made = Math.min(s.food, 8 - s.meal, Math.floor(work + 1e-9));
      s.made += made;
      s.food -= made;
      s.meal += made;
      s.turn = s.food && s.meal < 8 ? Math.max(0, work - made) : 0;
      t = next;
    }
  }
  daily(s, 1 + Math.floor(until / DAY_SECONDS), village);
  s.through = until;
}

export function advance(book, dt, air, site) {
  if (
    !Number.isFinite(dt) ||
    dt <= 0 ||
    dt > 86400 ||
    !Number.isFinite(book.clock) ||
    book.clock + dt >= Number.MAX_SAFE_INTEGER
  )
    return;
  const failed = air?.ventFailed === true || air?.y < -5;
  let s;
  if (validSite(site) && (book.sites[site.id] || failed)) {
    s = book.sites[site.id] ??= current(book, site, community(site));
    if (failed) s.broken = true;
  }
  book.clock += dt;
  book.day = 1 + Math.floor(book.clock / DAY_SECONDS);
  if (s) settle(s, book.clock, site, community(site), air);
}

const metalShortage = (s, v) => v.material && s.metal + s.reserve < v.metalTarget;

function quote(s, v, cargo) {
  if (cargo.goods === 'metal') {
    return 2 + (metalShortage(s, v) ? 4 : 0) + Math.round(2 * v.wealth) + Number(s.broken);
  }
  const relief = cargo.goods === 'meal' || cargo.goods === 'shelf caps';
  const needed = relief ? !s.meal : cargo.goods === v.wants;
  return 2 + (needed ? 3 : 0) + (s.broken ? 1 : 0) + (s.received === 0 ? 1 : 0);
}

function storyLine(book, site, s, writer) {
  const lead = book.lead;
  if (lead?.reply)
    return lead.reply + ' signed the return line. Take it back to ' + lead.writer + ' at ' + lead.name + '.';
  if (lead) return 'Carry ' + lead.writer + '’s roll call to any other deck. Ask the crew to sign.';
  if (s.answered) return writer + ' hangs the signed roll beside the bell. Both crews will answer at dusk.';
  if (s.declined) return writer + ' kept the roll. Trade and travel remain open.';
  return (
    writer +
    ' · “Since the fog came, we’ve heard no answer at dusk. Could you take our roll call to another crew?”'
  );
}

// Both the menu and dispatch use these same preconditions. Each handler runs
// against a local copy only after the player chooses a currently valid action.
function choices(book, site, s, v, people) {
  const options = [];
  function offer(group, verb, label, reason, run) {
    options.push({ group, verb, label, reason: reason || '', disabled: Boolean(reason), run });
  }
  const cargo = book.cargo,
    frame = book.rig === 'frame';
  const needTool = !book.tool && (book.pouch ? 'Equip the spanner.' : 'Take the spanner first.');
  const needBeam = !s.beams && 'Rest until the timber yard reopens.';
  const blocked = s.broken && 'Repair the vent joint first.';

  if (cargo) {
    const home = cargo.from === site.id;
    const pay = quote(s, v, cargo);
    offer(
      'Trade',
      'deliver',
      'Deliver ' + cargo.goods + ' · +' + pay,
      home && 'Carry it to a different deck.',
      () => {
        const food = cargo.goods === 'meal' || cargo.goods === 'shelf caps';
        // Imported fittings are held for local use. Only newly forged
        // stock can be loaded, so a delivery cannot earn a second fare.
        if (cargo.goods === 'metal') s.reserve++;
        else if (food) s.meal++;
        else if (cargo.goods === v.wants) s.beams++;
        s.received++;
        book.credits += pay;
        book.delivered++;
        book.receipt = {
          id: cargo.id,
          from: cargo.from,
          to: site.id,
          goods: cargo.goods,
          pay,
          day: book.day,
        };
        book.cargo = null;
        return people[0].name + ' signed for ' + cargo.goods + '. Earned ' + pay + ' marks.';
      },
    );
    if (home)
      offer('Trade', 'return', 'Unload at origin', '', () => {
        s[cargo.bin]++;
        book.serial++; // Retire the cancelled ticket, even when no receipt was issued.
        book.cargo = null;
        return 'The storekeeper took the load back. No fare charged.';
      });
  } else {
    const needsFrame = !frame && 'Fit the cargo frame first.';
    function load(bin, goods) {
      book.cargo = { id: ++book.serial, from: site.id, name: site.name, goods, bin };
      s[bin]--;
      return 'One crate of ' + goods + ' secured. Carry it to any other deck.';
    }
    const goods = v.fungi ? 'shelf caps' : v.goods;
    offer('Trade', 'load', 'Load ' + goods, needsFrame || (!s.stock && 'Next shipment at dawn.'), () =>
      load('stock', goods),
    );
    if (site.r8 && s.metal) offer('Trade', 'metal', 'Load metal', needsFrame, () => load('metal', 'metal'));
    if (s.meal) offer('Trade', 'meal', 'Load meal', needsFrame, () => load('meal', 'meal'));
  }

  if (frame)
    offer('Pack', 'glider', 'Fit glider', cargo && 'Unload or deliver the crate first.', () => {
      book.rig = 'glider';
      return 'Glider fitted. Cargo frame folded.';
    });
  else
    offer('Pack', 'frame', 'Fit cargo frame', '', () => {
      book.rig = 'frame';
      return 'Glider folded. One crate fits on your back.';
    });
  if (book.tool) {
    offer('Pack', 'stow', 'Stow spanner', '', () => {
      book.pouch = book.tool;
      book.tool = null;
      return 'Spanner in your belt pouch.';
    });
    if (book.tool === toolId(site.id))
      offer('Pack', 'rack', 'Return spanner', '', () => {
        book.tool = null;
        return 'Spanner returned to the rack.';
      });
  } else if (book.pouch)
    offer('Pack', 'equip', 'Equip spanner', '', () => {
      book.tool = book.pouch;
      book.pouch = null;
      return 'Spanner ready.';
    });
  else
    offer('Pack', 'tool', 'Take spanner', '', () => {
      book.tool = toolId(site.id);
      return 'Spanner equipped. Use it on a vent joint or a shelter frame.';
    });

  if (s.belt === 'hoist')
    offer('Works', 'mill', 'Power mill', blocked, () => {
      s.belt = 'mill';
      return 'Hoist braked. The mill runs until dusk when stocked.';
    });
  else
    offer('Works', 'hoist', 'Power hoist', blocked, () => {
      s.belt = 'hoist';
      return 'Belt on the hoist. The mill has stopped.';
    });
  if (s.broken)
    offer('Works', 'repair', 'Repair vent · 1 beam', needTool || needBeam, () => {
      s.broken = false;
      s.beams--;
      return 'Vent joint braced. Cable load reduced. Drive restored.';
    });
  else
    offer('Works', 'vent', 'Close vent for service', '', () => {
      s.broken = true;
      return 'Draft lost. Cables took the load. Brace the vent joint to restart.';
    });

  if (site.r8) {
    const yieldCount = v.salvageYield;
    const noHoist = s.belt !== 'hoist' && 'Switch the belt to the hoist.';
    if (yieldCount)
      offer(
        'Works',
        'recover',
        'Recover scrap · +' + yieldCount,
        (s.recovered && 'Check the catch nets at dawn.') || blocked || noHoist || needTool,
        () => {
          s.recovered = true;
          s.scrap += yieldCount;
          return 'Old fittings lifted from the catch nets. Scrap in store: ' + s.scrap + '.';
        },
      );
    if (yieldCount || s.scrap)
      offer(
        'Works',
        'forge',
        'Forge metal · ' + v.scrapCost + ' scrap',
        blocked || needTool || (s.scrap < v.scrapCost && 'Recover more fittings from the nets.'),
        () => {
          s.scrap -= v.scrapCost;
          s.metal++;
          return 'Forged one metal crate. Load it for trade or reinforce this deck.';
        },
      );

    const spendMetal = () => {
      if (s.reserve) s.reserve--;
      else s.metal--;
    };
    const noMetal =
      !(s.metal || s.reserve) &&
      (yieldCount ? 'Forge or deliver metal first.' : 'Bring metal from a deck with a forge.');
    if (s.broken)
      offer('Works', 'refit', 'Refit vent · 1 metal', noMetal || needTool, () => {
        spendMetal();
        s.broken = false;
        return 'Vent refitted. Drive restored.';
      });
    if (!s.reinforced)
      offer('Works', 'reinforce', 'Reinforce cables · 1 metal', noMetal || needTool, () => {
        spendMetal();
        s.reinforced = true;
        return 'Iron stays raise cable capacity by two.';
      });
  }

  if (!s.shelter) {
    if (!s.planned)
      offer('Works', 'plan', 'Mark shelter site', '', () => {
        s.planned = true;
        return 'Southeast fork marked. Check the cable rating before building.';
      });
    else {
      const weak = cableLoad(s) + 2 > rating(s, v);
      if (weak && !s.braced && !s.broken)
        offer('Works', 'brace', 'Brace fork · 1 beam', needTool || needBeam, () => {
          s.braced = true;
          s.beams--;
          return 'A second stay carries two extra units.';
        });
      offer(
        'Works',
        'build',
        'Build shelter · 2 beams',
        blocked ||
          (weak && 'Brace the fork first.') ||
          needTool ||
          (s.beams < 2 && 'Rest to replenish beams.'),
        () => {
          s.shelter = true;
          s.planned = false;
          s.beams -= 2;
          return 'Shelter built. You can sleep here free of charge.';
        },
      );
      offer('Works', 'cancel', 'Clear marker', '', () => {
        s.planned = false;
        return 'Marker removed. No beams spent.';
      });
    }
  }
  const cost = s.shelter ? 0 : 1;
  offer(
    'Works',
    'rest',
    cost ? 'Rest · 1 mark' : 'Rest free',
    book.credits < cost && 'Deliver a crate to earn marks.',
    () => {
      book.credits -= cost;
      book.sites[site.id] = s;
      advance(book, DAY_SECONDS - (book.clock % DAY_SECONDS), undefined, site);
      return 'Dawn on day ' + book.day + '. New stock is in.';
    },
  );

  const lead = book.lead;
  if (!lead && !s.answered && !s.declined) {
    offer('Story', 'accept', 'Take roll call', '', () => {
      book.lead = {
        from: site.id,
        name: site.name + ' (' + site.id + ')',
        writer: people[2].name,
        reply: null,
      };
      return 'Find a witness at any other deck.';
    });
    offer('Story', 'decline', 'Decline', '', () => {
      s.declined = true;
      return 'The crew will find another messenger.';
    });
  } else if (lead && !lead.reply) {
    offer(
      'Story',
      'reply',
      'Ask for a signature',
      lead.from === site.id && 'Find a witness on another deck.',
      () => {
        book.lead = { ...lead, reply: people[1].name };
        return people[1].name + ' signed. Return to ' + lead.name + '.';
      },
    );
  } else if (lead) {
    offer(
      'Story',
      'finish',
      'Return roll call · +4',
      lead.from !== site.id && 'Return to ' + lead.name + '.',
      () => {
        book.credits += 4;
        s.answered = true;
        book.lead = null;
        return lead.writer + ' rings twice. A second bell answers through the fog.';
      },
    );
  }
  return options;
}

export function act(book, site, verb) {
  if (!validSite(site) || !book?.sites || !validOwner(book) || !validMetalRoute(book))
    return 'Check the settlement or restore the last valid pack.';
  const v = community(site);
  const s = current(book, site, v);
  if (!validWorks(s, Boolean(site.r8))) return 'Workshop records conflict. Restore the last valid save.';
  const tx = { ...book, sites: { [site.id]: s } };
  const action = choices(tx, site, s, v, roster(site, v, tx.clock, s)).find((a) => a.verb === verb);
  if (!action) return 'That action is unavailable here.';
  if (action.disabled) return action.reason;
  if (verb === 'build') {
    // The village saddle is strapped to the first giant. Check the live host
    // as well as the southeast stay before spending the two beams.
    if (
      !Number.isInteger(site.profile) ||
      site.profile < 1 ||
      site.profile > 16 ||
      ['wind', 'age', 'moisture', 'density', 'light', 'gap'].some((k) => {
        const n = site[k];
        return !Number.isFinite(n) || n < 0 || n > 1;
      })
    )
      return 'Survey the fork before building.';
    const host = growStand(site, book.day).trees.find((tree) => tree.id === v.anchor);
    if (!host || host.capacity < host.load + cableLoad(s) + 2) return 'The host cannot bear this shelter.';
  }
  const message = action.run();
  if (!validState(tx, Boolean(site.r8))) return 'Trade interrupted. No goods changed hands.';
  tx.sites = book.sites;
  tx.sites[site.id] = s;
  Object.assign(book, tx);
  return message;
}

// Rendering only needs the live poses and workshop state. Avoid building
// dialogue, action closures and inventory strings for every background NPC.
export function workshopState(book, site) {
  if (!validSite(site)) throw new TypeError('A regional site is required');
  const v = community(site),
    s = current(book, site, v);
  const people = roster(site, v, book.clock, s);
  const a = intake(site, Math.floor(book.clock));
  const powered = Math.hypot(a.x, a.z) > 0.025;
  const mill = powered && grinding(s, book.clock),
    hoist = powered && !s.broken && s.belt === 'hoist';
  return {v,s,people,powered,mill,hoist,brake:!hoist,
    angle:(hoist?book.clock*(0.4+site.wind*1.75):s.turn*2*Math.PI)%(2*Math.PI)};
}
export function visitor(book, site) {
  const {v,s,people,powered,mill,hoist,brake,angle}=workshopState(book,site);
  const demand = (s.meal ? '' : 'meal or ') + v.wants + (metalShortage(s, v) ? ' or metal' : '');
  const technology = site.r8 ? 'T0' + v.level + ' ' + v.techName + ' · ' + v.material + ' · ' : '';
  const metals = site.r8
    ? ' · ' +
      s.scrap +
      ' scrap · ' +
      s.metal +
      ' forged · ' +
      s.reserve +
      ' imported metal' +
      (s.reinforced ? ' · iron stays' : '')
    : '';
  const product = v.fungi ? 'shelf caps' : v.goods;
  const fixture = s.broken
    ? 'Vent shut · brake set'
    : !powered
      ? 'Still air · use hand winch'
      : hoist
        ? 'Hoist running'
        : mill
          ? 'Milling · hoist braked'
          : !onShift(book.clock)
            ? 'Mill waits for dawn'
            : s.food
              ? 'Meal bins full'
              : 'Feed bin empty';
  const carrier = book.cargo
    ? book.cargo.goods + ' from ' + book.cargo.name
    : book.rig === 'frame'
      ? 'empty frame'
      : 'glider';
  const tool = book.tool ? 'spanner in hand' : book.pouch ? 'spanner stowed' : 'empty hands';
  return {
    ...v,
    ...s,
    people,
    mill,
    hoist,
    brake,
    angle,
    load: cableLoad(s),
    rating: rating(s, v),
    demand,
    title: technology + v.trade + ' · ' + (onShift(book.clock) ? 'Dawn' : 'Dusk') + ' shift',
    economy:
      s.stock +
      ' ' +
      product +
      ' · seeks ' +
      demand +
      (v.fungi ? ' · sheltered cap route' : '') +
      ' · ' +
      s.received +
      ' received today',
    inventory: book.credits + ' marks · ' + carrier + ' · ' + tool,
    works:
      fixture +
      ' · ' +
      s.food +
      ' ' +
      v.source +
      ' · ' +
      s.meal +
      ' meal · ' +
      s.beams +
      ' beams' +
      metals +
      ' · cables ' +
      cableLoad(s) +
      '/' +
      rating(s, v) +
      (s.shelter ? ' · shelter' : s.planned ? ' · marked' : ''),
    story: storyLine(book, site, s, people[2].name),
    actions: choices(book, site, s, v, people).map(({ run, ...action }) => action),
  };
}
