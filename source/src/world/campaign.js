import { grant } from './pack.js';
import { resident } from './people.js';

/** The Common Lift: a portable, data-only civic expedition across five layers. */
export const quests = [
  {
    id: 'common-lift-01',
    title: 'A Place on the Sling',
    site: 0,
    npc: 0,
    text: 'The Stonewake lift runs, but its sling carries toll-house crates before people. A crew has waited since dawn.',
    goal: 'Meet the Stonewake lift crew and learn who gets to ride.',
    hint: 'Start with Deni beside the shared sling. Ask who is still waiting.',
    reward: { xp: 12, coins: 3 },
  },
  {
    id: 'common-lift-02',
    title: 'The Uncounted Shift',
    site: 0,
    npc: 3,
    text: 'Lio has balanced the counterweight all night, but the charter records list no crew hours and no crew housing.',
    goal: 'Hear Lio’s account and record the missing labor.',
    hint: 'The lift cannot be fair if the crew’s work stays invisible.',
    requires: ['common-lift-01'],
    reward: { xp: 14, items: { rope: 1 } },
  },
  {
    id: 'common-lift-03',
    title: 'A Roof That Holds',
    site: 1,
    npc: 0,
    text: 'At Reedbank, Miko waters the roof gardens. The charter lets the lift pass overhead, yet gives tenants no claim to repair shelter below it.',
    goal: 'Agree a repair rota with the garden tenants.',
    hint: 'Speak with Miko at the planted edge; shared upkeep is a form of access.',
    requires: ['common-lift-02'],
    reward: { xp: 14, items: { fiber: 2 } },
  },
  {
    id: 'common-lift-04',
    title: 'The Woven Line',
    site: 1,
    npc: 1,
    text: 'Brin can splice a safer sling line, but mill schedules have kept loom crews from inspecting it together.',
    goal: 'Bring the loom crews and lift hands into one inspection.',
    hint: 'Gather 2 fiber at Stonewake and bring the rope Lio earned for the shift. At the Reedbank loom, craft 1 cloth, then inspect the line together.',
    requires: ['common-lift-03'],
    costs: { cloth: 1 },
    reward: { xp: 16, items: { cloth: 1 } },
  },
  {
    id: 'common-lift-05',
    title: 'Freight Before Fare',
    site: 2,
    npc: 1,
    text: 'The Brassmarket freight board gives mill owners first call on every ascent. Freight caller Toma has a safer loading order that leaves room for passengers.',
    goal: 'Record the porters’ loading order on the public board.',
    hint: 'Toma is near the freight wheel. Ask how a loaded car can keep a place for people.',
    requires: ['common-lift-04'],
    reward: { xp: 16, coins: 4, items: { gear: 1 } },
  },
  {
    id: 'common-lift-06',
    title: 'The Fare Has Two Sides',
    site: 2,
    npc: 0,
    text: 'Millwright Sora says a free lift still needs maintenance. Porters answer that a fare chosen without them is another toll.',
    goal: 'Write a fare rule with mill and porter witnesses.',
    hint: 'A public maintenance kit makes the promise tangible: gather 3 wood and 2 stone at Stonewake. The first rope was woven into liftcloth, so gather 6 more fiber and craft 2 ropes at Reedbank. Then use Toma’s crew gear to craft a lift kit at Brassmarket; keep the kit as proof.',
    requires: ['common-lift-05'],
    costs: { lift_kit: 1 },
    reward: { xp: 18, coins: 5 },
  },
  {
    id: 'common-lift-07',
    title: 'Pressure in the Vent',
    site: 3,
    npc: 0,
    text: 'Vent engineer Venn keeps the updraft stable with a crew rotating through a leaking chamber. The charter names the chamber but not its workers.',
    goal: 'Inspect the chamber with Venn and list the crew’s safety needs.',
    hint: 'Gather or buy resin at Reedbank, then inspect the marked leak with the two-person crew.',
    requires: ['common-lift-06'],
    costs: { resin: 1 },
    reward: { xp: 18, items: { resin: 1 } },
  },
  {
    id: 'common-lift-08',
    title: 'A Valve for Everyone',
    site: 3,
    npc: 1,
    text: 'The valve can open for a strong private ascent or throttle for a slower public lift. Boiler steward Ari has never been asked to choose.',
    goal: 'Test the shared setting with Ari and the waiting riders.',
    hint: 'Bring a gear from Brassmarket and an ore sample; gather either at the mills. Test at working load, with riders ready to stop the lift.',
    requires: ['common-lift-07'],
    costs: { gear: 1, ore: 1 },
    reward: { xp: 20, items: { ore: 1 } },
  },
  {
    id: 'common-lift-09',
    title: 'The Charter’s Blank',
    site: 4,
    npc: 0,
    text: 'Crown Hall keeps the lift charter under glass. Its oldest page grants lift rights to inherited houses; a blank margin has room for a new clause.',
    goal: 'Ask charter keeper Davi who may write the next clause.',
    hint: 'Ask Davi whose signature the charter recognizes.',
    requires: ['common-lift-08'],
    reward: { xp: 20, coins: 6, items: { lens: 1 } },
  },
  {
    id: 'common-lift-10',
    title: 'Witnesses at the Crown',
    site: 4,
    npc: 1,
    text: 'Optician Edda has seen the warning lights from every layer. They will witness a public charter if the working crews and tenants stand with them.',
    goal: 'Gather the crews’ and tenants’ assent for a public hearing.',
    hint: 'The witness list needs people from every layer, especially those maintaining the route.',
    requires: ['common-lift-09'],
    reward: { xp: 24, coins: 8, items: { gear: 1, cloth: 1 } },
  },
  {
    id: 'common-lift-11',
    title: 'Who Owns the Ascent?',
    site: 4,
    npc: 2,
    text: 'The hearing is full. The lift can become a commons with a crew-elected schedule and shared repairs, or the houses can keep the charter and fund an emergency route for the lowest decks.',
    goal: 'Choose how the lift’s rights and responsibilities will be held.',
    hint: 'Both choices protect people differently. Choose the rule you will help maintain.',
    requires: ['common-lift-10'],
    finalChoices: [
      { id: 'commons', label: 'Make the lift a commons', ending: 'commons' },
      { id: 'charter', label: 'Keep the charter; guarantee an emergency route', ending: 'charter' },
    ],
    reward: { xp: 40, coins: 12 },
  },
];
for (const q of quests) q.speaker = resident(q.site, q.npc).name;
const byId = new Map(quests.map((q) => [q.id, q]));
const done = (c, id) => Array.isArray(c?.done) && c.done.includes(id);
export function newCampaign() {
  return { done: [], ending: null };
}
export function available(c) {
  if (!c || !Array.isArray(c.done) || c.ending) return [];
  return quests.filter((q) => !done(c, q.id) && (q.requires ?? []).every((id) => done(c, id)));
}
export function resolve(c, pack, questId, choice = 0) {
  const q = byId.get(questId);
  if (!q) return { ok: false, message: 'That lift record does not exist.' };
  if (!c || !Array.isArray(c.done))
    return { ok: false, message: 'Campaign record is missing; start a new expedition.' };
  if (done(c, questId)) return { ok: false, message: 'This part of the hearing is already recorded.' };
  if (!available(c).some((x) => x.id === questId))
    return { ok: false, message: 'The next step is not ready yet. Finish the open conversation first.' };
  const missing = Object.entries(q.costs ?? {}).filter(([id, n]) => (pack?.items?.[id]?.count ?? 0) < n);
  if (missing.length)
    return {
      ok: false,
      message: `Bring ${missing.map(([id, n]) => `${n} ${id.replaceAll('_', ' ')}`).join(' and ')}. Follow the quest hint to gather, trade, or craft them.`,
    };
  if (q.finalChoices) {
    if (!Number.isInteger(choice) || !q.finalChoices[choice])
      return { ok: false, message: 'Choose one of the two lift charters before confirming.' };
    c.ending = q.finalChoices[choice].ending;
  }
  for (const [id, n] of Object.entries(q.costs ?? {})) pack.items[id].count -= n;
  if (pack && typeof pack === 'object')
    grant(pack, {
      xp: q.reward?.xp ?? 0,
      coins: q.reward?.coins ?? 0,
      items: { ...(q.reward?.items ?? {}) },
    });
  c.done.push(questId);
  return {
    ok: true,
    message: q.finalChoices
      ? c.ending === 'commons'
        ? 'The crews and tenants sign the lift into common care.'
        : 'The charter houses keep the lift; an emergency route is written into law.'
      : `Recorded: ${q.title}.`,
  };
}
