import {forestYield} from './regrowth.js';
// The lift has a daily freight window. A shipment moves one stop per rest;
// use two phases so results don't depend on which site the simulation visits first.
import { items, capacity, carriedWeight, grant } from './pack.js';
import { sites } from './sites.js';
import { crewIndex } from './commons.js';
import { resident, shiftRole } from './people.js';

export const workshops = [
  { name: 'Beam yard', output: 'wood', task: 'Sight the high boughs and cut sound timber' },
  { name: 'Roof looms', output: 'cloth', task: 'Frame the looms and weave weatherproof liftcloth' },
  { name: 'Wheel mill', output: 'gear', task: 'Run the mill on woven drive belts' },
  { name: 'Evaporators', output: 'salt', task: 'Wind the vent shutters to dry brine' },
  { name: 'Lens house', output: 'lens', task: 'Polish the survey glass with vent salt' },
];
const prev = i => (i + workshops.length - 1) % workshops.length;
const next = i => (i + 1) % workshops.length;
const bounded = (x, max) => Number.isSafeInteger(x) && x >= 0 && x <= max;
const pressure = day => [2, 1, 0, 1, 3, 2][(day - 1) % 6];
const limit = 12;
export const newSociety = () => ({
  mills: workshops.map((_, i) => ({
    bins: 2 + i, feed: 1, sent: 0, made: 0, waiting: 0, aided: 0, bond: 0, ally: null,
  })),
});
export function validSociety(society, day) {
  if (society === undefined) return true; // pre-expansion v1 saves
  return Array.isArray(society?.mills) && society.mills.length === workshops.length &&
    society.mills.every(m => m && bounded(m.bins, limit) && bounded(m.feed, limit) &&
      bounded(m.sent, 2) && bounded(m.made, 4) && bounded(m.waiting, 4) &&
      bounded(m.aided, day) && bounded(m.bond, 3) && (m.ally === null || bounded(m.ally, 999)));
}
function publicLine(s, i) {
  return s.campaign.ending === 'commons' || s.works.includes(i);
}
function currentCrew(s, i) {
  return resident(i, crewIndex(i, 5, s.day));
}
export function millReport(s, i) {
  const m = s.society.mills[i], plant = workshops[i], { output } = plant;
  const input = workshops[prev(i)].output;
  const foreman = currentCrew(s, i);
  const shared = publicLine(s, i);
  // Shareholders reserve material for their own crews; visitors can earn sponsorship.
  const priority = !shared && foreman.holdsShare && m.bond < 2 ? 1 : 0;
  const supply = Math.max(0, m.bins - priority);
  const demand = Math.max(0, 3 - m.feed);
  const bid = items[input].price + 1 + demand + (m.bond === 3 ? 1 : 0);
  const ask = Math.max(1, items[output].price + (m.bins < 3 ? 1 : 0) -
    (m.bins >= 5 ? 1 : 0) - (m.bond >= 2 ? 1 : 0));
  return { ...m, ...plant, harvest:forestYield(s,i), ask, bid, supply, priority, shared, demand, input, foreman,
    status: ['Visitor', 'Known hand', 'Sponsored', 'Crew partner'][m.bond],
    source: sites[prev(i)].name, destination: sites[next(i)].name,
    pressure: ['Cold', 'Low', 'Steady', 'Surging'][pressure(s.day)],
  };
}
export function advanceIndustry(s) {
  const mills = s.society.mills;
  const shipments = mills.map((m, i) => {
    const to = mills[next(i)];
    return Math.min(s.works.includes(2) ? 2 : 1, m.bins, limit - to.feed);
  });
  mills.forEach((m, i) => {
    m.sent = shipments[i];
    m.bins -= m.sent;
    m.feed += shipments[prev(i)];
    const heat = i === 3 ? pressure(s.day) : 2;
    const production = heat === 0 || !m.feed ? 0 : Math.min(limit - m.bins, heat + Number(s.works.includes(i)));
    if (production) m.feed--;
    // Reopened outposts reclaim fallen wood and dry shelf fibre. Never
    // consume ordinary feed for this harvest or exceed a mill's capacity.
    const harvest=Math.min(limit-m.bins-production,forestYield(s,i));
    m.made = production+harvest;
    m.bins += m.made;
    // A public works fund covers a shift of day wages when the plant cannot.
    m.waiting = m.made || publicLine(s, i) || m.aided === s.day - 1 ? 0 : Math.min(4, m.waiting + 1);
  });
}
export function landedCargo(s, i, item) {
  const m = s.society.mills[i];
  if (item === workshops[prev(i)].output) m.feed = Math.min(limit, m.feed + 1);
  else if (item === workshops[i].output) m.bins = Math.min(limit, m.bins + 1);
}
export function millAction(s, i, verb, id) {
  const m = s.society.mills[i], r = millReport(s, i), p = s.pack;
  if (verb === 'supply') {
    if (!r.demand) return 'The input rack is full for this shift.';
    if (!p.items[r.input].count) return 'Bring ' + items[r.input].name + ' from ' + r.source + '.';
    p.items[r.input].count--;
    m.feed++;
    grant(p, { coins: r.bid, xp: 3 });
    return 'Mill supplied · +' + r.bid + ' coins';
  }
  if (verb === 'wholesale') {
    const item = items[r.output];
    if (!r.supply) return r.priority ? 'Reserved for the houses. Earn crew sponsorship.' : 'No stock. Check after rest.';
    if (p.coins < r.ask) return 'Short on coins.';
    if (p.items[r.output].count >= item.maxStack || carriedWeight(p) + item.weight > capacity(p))
      return 'Make room in your pack.';
    m.bins--;
    grant(p, { coins: -r.ask, items: { [r.output]: 1 } });
    return item.name + ' packed · −' + r.ask + ' coins';
  }
  const n = Number(id);
  if (!bounded(n, 999) || !s.met[resident(i, n).id] || !shiftRole(i, n, s.day))
    return 'Meet a crew member on duty first.';
  if (m.aided === s.day) return 'This shift is covered.';
  if (!p.items[r.output].count) return 'Bring one ' + items[r.output].name + ' for the crew.';
  p.items[r.output].count--;
  m.aided = s.day;
  m.waiting = 0;
  m.ally = n;
  m.bond = Math.min(3, m.bond + 1);
  grant(p, { xp: 8 });
  return 'Shift covered · ' + millReport(s, i).status + ' · +8 XP';
}
