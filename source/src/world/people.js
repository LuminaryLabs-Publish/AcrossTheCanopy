import { crewIndex } from "./commons.js";
const SETTLEMENTS = [
  {
    name: 'Stonewake',
    craft: 'salvage, stone and cord',
    classes: ['rope-line household', 'salvage cooperative', 'stonewright family', 'unchartered tenant'],
    roles: [
      [
        'Rope-maker',
        'keeps the lift lines sound',
        ['hemp cord', 'spliced line'],
        'A sound splice is a promise you can lean your whole weight on.',
      ],
      [
        'Stone sorter',
        'grades recovered stone',
        ['cut stone', 'lime'],
        'The old stone is not free. Someone hauled it up here first.',
      ],
      [
        'Salvager',
        'recovers hardware from the lower boughs',
        ['salvaged fasteners', 'scrap iron'],
        'I mark every beam before we strip it; a neighbor may still need it.',
      ],
      [
        'Rigging hand',
        'maintains shared hauling lines',
        ['haulage', 'line repair'],
        'The public line runs at first bell. Leave room for the clinic basket.',
      ],
      [
        'Cookhouse keeper',
        'feeds the salvage crews',
        ['hot broth', 'dry fruit'],
        'Bring your own cup. The kettle is open to anyone on shift.',
      ],
    ],
    access: ['crew lift at shift change', 'public rope stair', 'borrowed counterweight pass'],
    housing: ['shared slung room', 'windward bunk', 'rope loft above the yard'],
    charter:
      'The Stonewake salvage charter assigns recovered material to the crew that raises it; the line and clinic stay common.',
    greetings: [
      'You need a line, a hand, or a hot cup?',
      'Mind the loose stone by the east cleat.',
      'We keep a place for anyone willing to take a safe shift.',
    ],
  },
  {
    name: 'Reedbank',
    craft: 'cultivation and weaving',
    classes: [
      'garden allotment holder',
      'weavers’ bench member',
      'seasonal water tenant',
      'unchartered hand',
    ],
    roles: [
      [
        'Reed grower',
        'tends the hanging reed beds',
        ['reed bundles', 'seedlings'],
        'We rotate the beds; even a good root needs a rest.',
      ],
      [
        'Weaver',
        'turns reed and fiber into cloth',
        ['woven cloth', 'woven straps'],
        'A tight edge saves a sleeve from the lift gears.',
      ],
      [
        'Water tender',
        'shares and schedules irrigation',
        ['water allotment', 'drip pots'],
        'The cistern ledger is public. Check it before you carry a bucket.',
      ],
      [
        'Seed keeper',
        'maintains seed commons',
        ['seed packets', 'graft slips'],
        'No one owns the wind that carries a seed. We do keep its name.',
      ],
      [
        'Dye worker',
        'makes color from canopy plants',
        ['plant dye', 'colored thread'],
        'The blue takes three rinses, and every rinse goes back to the reeds.',
      ],
    ],
    access: ['garden gangway during daylight', 'water-turn footbridge', 'weavers’ lift with a work token'],
    housing: ['reed-walled family pod', 'shared loomhouse loft', 'small pod beside the water run'],
    charter:
      'Reedbank allotments pass by use and care, not sale; water turns and seed stores are held in common.',
    greetings: [
      'The beds are thriving after last night’s mist.',
      'If you can mend a hem, there is always a bench open.',
      'Take a cutting only after you ask the seed keeper.',
    ],
  },
  {
    name: 'Brassmarket',
    craft: 'mills, freight and repair',
    classes: ['mill-share holder', 'licensed freight household', 'apprentice quarter', 'day-wage resident'],
    roles: [
      [
        'Millwright',
        'keeps the canopy mills turning',
        ['mill teeth', 'ground meal'],
        'A mill is only useful if its bearings are shared and kept clean.',
      ],
      [
        'Freight caller',
        'coordinates loads and lift slots',
        ['freight space', 'dispatch marks'],
        'The small lift is for people first when the weather turns.',
      ],
      [
        'Gear smith',
        'repairs gears and tools',
        ['brass gear', 'tool repair'],
        'Bring the broken part, not just the story of how it broke.',
      ],
      [
        'Market broker',
        'matches makers with buyers',
        ['trade credit', 'market stall'],
        'A fair price includes the return trip and the person who carries it.',
      ],
      [
        'Apprentice',
        'learns a trade on the public floor',
        ['odd jobs', 'careful measurements'],
        'My mentor says the second measurement is the one that counts.',
      ],
    ],
    access: [
      'freight lift after the morning rush',
      'market stair open to visitors',
      'mill catwalk with a crew escort',
    ],
    housing: ['mill-side apartment', 'apprentice bunkhouse', 'market eave room'],
    charter:
      'Brassmarket mill shares grant a voice in maintenance and a claim on output; freight priority never removes emergency access.',
    greetings: [
      'The freight board is current through noon.',
      'We can mend most things if you have the measure.',
      'Trade credit is written down where both sides can see it.',
    ],
  },
  {
    name: 'Ventworks',
    craft: 'steam and updraft engineering',
    classes: ['vent crew household', 'licensed boiler steward', 'engine apprentice', 'unchartered resident'],
    roles: [
      [
        'Vent engineer',
        'balances steam vents and lift pressure',
        ['pressure valve', 'vent schedule'],
        'Pressure is a common resource. A locked valve can strand a whole ring.',
      ],
      [
        'Boiler steward',
        'tends the shared heat plant',
        ['boiler hours', 'warmth allotment'],
        'The night watch gets first warmth; they keep the valves from freezing.',
      ],
      [
        'Gauge reader',
        'checks gauges and public safety marks',
        ['calibration', 'safety check'],
        'If the needle jumps, tell us before you tell the market.',
      ],
      [
        'Updraft guide',
        'teaches safe use of lift currents',
        ['air-route lesson', 'glide cloth'],
        'The updraft is a route, not a shortcut around another person’s right of way.',
      ],
      [
        'Valve apprentice',
        'learns pressure work under supervision',
        ['valve parts', 'inspection notes'],
        'I can do the test with my mentor beside me. No one learns safely alone.',
      ],
    ],
    access: [
      'crew lift during a pressure window',
      'public vent stair with a guide',
      'safety catwalk after inspection',
    ],
    housing: ['warm wall pod', 'crew dorm beside the condensers', 'quiet room above the gauge hall'],
    charter:
      'Ventworks charter requires open pressure schedules and two-person safety checks; technical credentials grant responsibility, not authority over residents.',
    greetings: [
      'Read the pressure board before you book a lift.',
      'That warm rail is safe; the copper one is not.',
      'The air is kind today, but still mind your landing.',
    ],
  },
  {
    name: 'Crown Hall',
    craft: 'charters, optics and lift design',
    classes: [
      'charter household',
      'licensed lens craft family',
      'lift guild apprentice',
      'resident without inherited rights',
    ],
    roles: [
      [
        'Charter archivist',
        'keeps public lift-right records',
        ['charter copy', 'appeal filing'],
        'A charter is a duty written down. Ask to see the obligations beside the privileges.',
      ],
      [
        'Lens grinder',
        'shapes optics for signals and navigation',
        ['polished lens', 'sighting glass'],
        'A clear view should help the whole forest find its way.',
      ],
      [
        'Lift designer',
        'plans safer counterweights and platforms',
        ['lift plan', 'counterweight test'],
        'Good design lets a stranger understand where they are allowed to stand.',
      ],
      [
        'House steward',
        'manages a charter house and its common rooms',
        ['guest room', 'meal voucher'],
        'The front stair carries visitors too. Our name does not own the air.',
      ],
      [
        'Rights advocate',
        'helps residents appeal access decisions',
        ['appeal advice', 'witness record'],
        'Inherited access can be challenged. Bring witnesses; the hearing is open.',
      ],
    ],
    access: [
      'visitor lift by posted schedule',
      'charter stair open during hearings',
      'optics gantry with a licensed guide',
    ],
    housing: [
      'charter apartment with a shared guest room',
      'lensmaker’s room above the workshop',
      'public-house bunk for visiting crews',
    ],
    charter:
      'Crown charters record inherited lift obligations and access rights; residents may inspect, contest and amend those records at open hearings.',
    greetings: [
      'The hearing room is open today; anyone may listen.',
      'The lift schedule is posted at the lower landing.',
      'A polished lens is useful only when someone else can read the signal.',
    ],
  },
];

const GIVEN = [
  'Ari',
  'Bea',
  'Cato',
  'Dara',
  'Eli',
  'Fara',
  'Gio',
  'Hana',
  'Ivo',
  'Jori',
  'Kavi',
  'Lio',
  'Mara',
  'Neri',
  'Omi',
  'Pavo',
  'Quin',
  'Rhea',
  'Sami',
  'Tavi',
  'Uma',
  'Venn',
  'Wren',
  'Yara',
  'Zev',
  'Anik',
  'Bela',
  'Ciro',
  'Deni',
  'Enna',
  'Fenn',
  'Gala',
  'Hollis',
  'Isen',
  'Juna',
  'Kellan',
  'Luma',
  'Miko',
  'Nima',
  'Orin',
  'Pela',
  'Rumi',
  'Sora',
  'Tarin',
  'Veya',
  'Wali',
  'Xavi',
  'Yuni',
  'Zola',
  'Aven',
  'Brin',
  'Celyn',
  'Davi',
  'Edda',
  'Fio',
  'Garen',
  'Hesh',
  'Ilia',
  'Jalen',
  'Kiri',
  'Letha',
  'Miro',
  'Noa',
  'Oren',
  'Piri',
  'Ravi',
  'Sella',
  'Toma',
  'Una',
  'Vira',
  'Wes',
  'Xena',
  'Yves',
  'Zuri',
];
const FAMILY = [
  'Alder',
  'Ash',
  'Bramble',
  'Cinder',
  'Dew',
  'Eaves',
  'Fern',
  'Gale',
  'Hearth',
  'Ivory',
  'Juniper',
  'Kite',
  'Lark',
  'Moss',
  'North',
  'Orris',
  'Pine',
  'Quarry',
  'Rain',
  'Sedge',
  'Thorn',
  'Umber',
  'Vale',
  'Wick',
  'Yew',
  'Zephyr',
  'Bell',
  'Cairn',
  'Dusk',
  'Elm',
  'Flint',
  'Green',
  'Hollow',
  'Indigo',
  'Kestrel',
  'Loom',
  'Morrow',
  'Nettle',
  'Ochre',
  'Pollen',
  'Reed',
  'Slate',
  'Tallow',
  'Vine',
  'Wattle',
  'Wool',
  'Bough',
  'Coppice',
  'Dovetail',
  'Fallow',
  'Glass',
  'Harbor',
  'Knot',
  'Lantern',
  'Mender',
  'Perch',
  'Rill',
  'Spindle',
  'Tern',
  'Wrenwood',
  'Yardley',
  'Sparrow',
  'Copper',
  'Dapple',
  'Loam',
  'Mica',
  'Rafter',
  'Trellis',
  'Wilder',
  'Windrow',
];

const ROLE_LINES = [
  [
    'A lift token opens a door, not a claim over the people waiting behind you.',
    'I trade fair when the work, wait and return journey all count.',
    'My crew keeps one place clear for urgent loads.',
  ],
  [
    'We pass useful skills hand to hand; nobody is born knowing the knot.',
    'If the schedule excludes you, ask who posted it and when it can be reviewed.',
    'A good neighbor leaves the tools better than they found them.',
  ],
  [
    'The safest route is the one whose rules everyone can understand.',
    'I have kin in another settlement; we share news, not permissions.',
    'There is room here for another pair of capable hands.',
  ],
];

function hash(value) {
  let h = 2166136261;
  for (let i = 0; i < value.length; i += 1) {
    h ^= value.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function pick(list, key) {
  return list[hash(key) % list.length];
}

function checkPersonArgs(site, index) {
  if (!Number.isInteger(site) || site < 0 || site >= SETTLEMENTS.length)
    throw new RangeError('site must be an integer from 0 to 4');
  if (!Number.isInteger(index) || index < 0 || index >= 1000)
    throw new RangeError('index must be an integer from 0 to 999');
}

/** Return one stable resident record for the settlement and roster position. */
export function resident(site, index, seed = 73) {
  checkPersonArgs(site, index);
  const settlement = SETTLEMENTS[site];
  const key = `${seed}:${site}:${index}`;
  const [role, trade, goods, quote] = settlement.roles[index % settlement.roles.length];
  const given = GIVEN[hash(`${key}:given`) % GIVEN.length];
  // Two surname roots encode the roster slot without repeating names in a
  // settlement's thousand-person population; the given name still varies by seed.
  const root = index % FAMILY.length;
  const house = (root + 1 + Math.floor(index / FAMILY.length) + site * 17) % FAMILY.length;
  const family = FAMILY[root] + '-' + FAMILY[house];
  const socialClass = settlement.classes[hash(`${key}:class`) % settlement.classes.length];
  const firstWork = index % settlement.roles.length;
  const look = hash(`${key}:look`) % 0x7fffffff;
  return {
    id: `resident:${site}:${index}`,
    name: `${given} ${family}`,
    role,
    trade,
    goods: [...goods],
    quote: `${pick(settlement.greetings, `${key}:greeting`)} ${quote}`,
    look,
    site,
    settlement: settlement.name,
    settlementCraft: settlement.craft,
    socialClass,
    holdsShare: settlement.classes.indexOf(socialClass) < 2,
    access: settlement.access[hash(`${key}:access`) % settlement.access.length],
    housing: settlement.housing[hash(`${key}:housing`) % settlement.housing.length],
    charter: settlement.charter,
    crew: `${settlement.name} ${settlement.roles[firstWork][0].toLowerCase()} crew`,
    voice: hash(`${key}:voice`) % ROLE_LINES.length,
  };
}

/** Dialogue advances from an introduction to useful local detail, then a concise farewell. */
export function talk(person, metCount) {
  if (!person || typeof person !== 'object' || typeof person.id !== 'string')
    throw new TypeError('person must be a resident record');
  if (!Number.isInteger(metCount) || metCount < 0)
    throw new RangeError('metCount must be a non-negative integer');
  if (metCount === 0) return `${person.name}: ${person.quote}`;
  if (metCount === 1) {
    const line = ROLE_LINES[person.voice ?? 0]?.[0] ?? ROLE_LINES[0][0];
    return `${person.name}: I work as a ${person.role.toLowerCase()} in ${person.settlement}. ${line} We make or trade ${person.goods.join(' and ')}.`;
  }
  if (metCount === 2)
    return `${person.name}: My household is ${person.socialClass}; we live in a ${person.housing}. Our usual way through is the ${person.access}.`;
  if (metCount === 3) return `${person.name}: ${person.charter}`;
  const line = ROLE_LINES[(person.voice ?? 0) % ROLE_LINES.length][metCount % ROLE_LINES[0].length];
  return `${person.name}: Good to see you again. ${line}`;
}

// Same rota as the physical workers on the deck. Campaign witnesses stay
// reachable even when day workers rotate to a different post.
export function shiftRole(site, index, day) {
  const posts = ['Line watch', 'Workshop', 'Stores', 'Yard', 'Dispatch', 'Market'];
  for (let n = 0; n < posts.length; n++)
    if (crewIndex(site, n, day) === index) return posts[n];
  return '';
}
