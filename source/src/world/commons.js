// Each public work pools local materials with a different crew's expertise.
export const projects = [
  {
    name: 'Roof the sling houses',
    items: { stone: 3, wood: 4, fiber: 3 },
    benefit: 'Tenant bunks pay 3 coins per completed delivery.',
  },
  {
    name: 'Open a free orchard',
    items: { fruit: 3, resin: 1, fiber: 3 },
    benefit: 'A day’s rest includes a sunfruit.',
  },
  {
    name: 'Buy back the freight line',
    items: { gear: 2, ore: 4 },
    benefit: 'New routes carry you without a fare.',
  },
  { name: 'Fit pressure vanes', items: { salt: 4, rope: 2 }, benefit: 'Glide range improves by 15%.' },
  {
    name: 'Found a lens school',
    items: { lens: 3, cloth: 2 },
    benefit: 'Train with the opticians for 3 skill points.',
  },
];
export function crewIndex(site, slot, day) {
  // Campaign witnesses stay on duty while other shifts rotate.
  if (slot < 3 || (slot === 3 && site === 0)) return slot;
  if (day === 1) return slot;
  return 5 + (((day - 2) * 2 + slot - 3) % 995);
}
export function contribute(state, site) {
  const project = projects[site],
    { pack } = state;
  if (state.works.includes(site)) return 'The crew has finished this project.';
  if (!Object.keys(state.met).some((k) => k.startsWith('resident:' + site + ':')))
    return 'Meet a local crew member first.';
  const needs = Object.entries(project.items);
  if (needs.some(([k, n]) => pack.items[k].count < n))
    return 'Gather all the materials before commissioning work.';
  for (const [k, n] of needs) pack.items[k].count -= n;
  state.works.push(site);
  if (site === 4) pack.points += 3;
  return project.benefit;
}

// Civic standing grows through service independently of inherited household status.
export function standing(s) {
  const service = s.works.length * 2 + s.runs + s.campaign.done.length;
  if (service >= 15) return { name: 'Commons steward', fare: 0, extra: 6 };
  if (service >= 8) return { name: 'Guild delegate', fare: 0, extra: 3 };
  if (service >= 3) return { name: 'Licensed courier', fare: 1, extra: 2 };
  return { name: 'Sling tenant', fare: 2, extra: 0 };
}
export function ticket(s, from, to) {
  if (s.works.includes(2) || s.campaign.ending === 'commons') return 0;
  if (s.campaign.ending === 'charter') return to === 0 || from === 0 ? 0 : 1;
  return s.seen.includes(to) ? 0 : standing(s).fare;
}

export const reward=s=>(s.works.includes(0)?19:16)+standing(s).extra;
