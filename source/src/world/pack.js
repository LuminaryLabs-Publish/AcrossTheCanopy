/**
 * Deterministic economy and progression rules for The Common Lift.
 * Inventory entries carry their catalog data so a serialized pack is self describing.
 */

const catalog = {
  fiber: {
    name: 'Forest fiber',
    category: 'material',
    price: 2,
    source: 'salvage',
    weight: 0.2,
    maxStack: 99,
  },
  stone: { name: 'Canopy stone', category: 'material', price: 3, source: 'salvage', weight: 1, maxStack: 99 },
  fruit: {
    name: 'Sunfruit',
    category: 'food',
    price: 5,
    source: 'cultivation',
    weight: 0.5,
    maxStack: 20,
    heal: 18,
  },
  resin: {
    name: 'Amber resin',
    category: 'material',
    price: 5,
    source: 'cultivation',
    weight: 0.4,
    maxStack: 99,
  },
  ore: { name: 'Brass ore', category: 'material', price: 7, source: 'mills', weight: 1.2, maxStack: 99 },
  cloth: {
    name: 'Liftcloth',
    category: 'material',
    price: 7,
    source: 'cultivation',
    weight: 0.5,
    maxStack: 99,
  },
  gear: {
    name: 'Counterweight gear',
    category: 'material',
    price: 10,
    source: 'mills',
    weight: 1.5,
    maxStack: 99,
  },
  lens: {
    name: 'Signal lens',
    category: 'material',
    price: 12,
    source: 'charter',
    weight: 0.3,
    maxStack: 99,
  },
  wood: { name: 'Branchwood', category: 'material', price: 3, source: 'salvage', weight: 1, maxStack: 99 },
  rope: {
    name: 'Braided rope',
    category: 'material',
    price: 6,
    source: 'cultivation',
    weight: 0.6,
    maxStack: 99,
  },
  salt: { name: 'Vent salt', category: 'material', price: 6, source: 'steam', weight: 0.25, maxStack: 40 },
  lift_kit: { name: 'Common lift kit', category: 'quest', price: 0, source: 'craft', maxStack: 9 },
  wind_charm: {
    name: 'Wind charm',
    category: 'gear',
    price: 0,
    source: 'craft',
    maxStack: 1,
    slot: 'charm',
    bonus: { glide: 1.18 },
  },
  canopy_boots: {
    name: 'Canopy boots',
    category: 'gear',
    price: 0,
    source: 'craft',
    maxStack: 1,
    slot: 'boots',
    bonus: { speed: 1.12, jump: 1.08 },
  },
};

export const items = Object.freeze(
  Object.fromEntries(Object.entries(catalog).map(([id, value]) => [id, Object.freeze({ ...value })])),
);

export const recipes = Object.freeze({
  rope: { name: 'Braided rope', inputs: { fiber: 3 }, output: { rope: 1 }, station: 'cultivation', xp: 4 },
  cloth: {
    name: 'Woven liftcloth',
    inputs: { fiber: 2, rope: 1 },
    output: { cloth: 1 },
    station: 'cultivation',
    xp: 6,
  },
  wind_charm: {
    name: 'Wind charm',
    inputs: { cloth: 2, resin: 1, lens: 1 },
    output: { wind_charm: 1 },
    station: 'steam',
    xp: 14,
  },
  canopy_boots: {
    name: 'Canopy boots',
    inputs: { cloth: 2, resin: 1, rope: 1 },
    output: { canopy_boots: 1 },
    station: 'cultivation',
    xp: 12,
  },
  lift_kit: {
    name: 'Common lift kit',
    inputs: { wood: 3, stone: 2, rope: 2, gear: 1 },
    output: { lift_kit: 1 },
    station: 'mills',
    xp: 20,
  },
});

export const skills = Object.freeze({
  sure_footing: {
    name: 'Sure Footing',
    description: 'Move faster across the canopy.',
    cost: 1,
    bonus: { speed: 1.06 },
  },
  thermal_reading: {
    name: 'Thermal Reading',
    description: 'Catch rising air and glide farther.',
    cost: 1,
    bonus: { glide: 1.1 },
  },
  spring_step: {
    name: 'Spring Step',
    description: 'Jump higher from branches and decks.',
    cost: 1,
    bonus: { jump: 1.12 },
  },
  pack_mule: {
    name: 'Pack Mule',
    description: 'Carry more gathered materials.',
    cost: 1,
    bonus: { capacity: 1 },
  },
  master_rigger: {
    name: 'Master Rigger',
    description: 'Improve lift-assisted movement.',
    cost: 2,
    requires: ['sure_footing', 'thermal_reading'],
    bonus: { speed: 1.05, glide: 1.08 },
  },
});

const sites = [
  { name: 'Stonewake', tech: 'salvage' },
  { name: 'Reedbank', tech: 'cultivation' },
  { name: 'Brassmarket', tech: 'mills' },
  { name: 'Ventworks', tech: 'steam' },
  { name: 'Crown Hall', tech: 'charter' },
];
const xpForNext = (level) => level * 100;
const isSite = (site) => Number.isInteger(site) && site >= 0 && site < sites.length;
const count = (pack, id) => pack.items?.[id]?.count ?? 0;
const fail = (message) => ({ ok: false, message });
const success = (message) => ({ ok: true, message });

function ensureItem(pack, id) {
  if (!catalog[id]) return null;
  pack.items ??= {};
  pack.items[id] ??= { ...catalog[id], count: 0 };
  return pack.items[id];
}

function addItem(pack, id, amount) {
  if (!Number.isInteger(amount) || amount < 0 || !catalog[id]) return false;
  const entry = ensureItem(pack, id);
  if (entry.count + amount > entry.maxStack) return false;
  if (carriedWeight(pack) + (entry.weight ?? 0) * amount > capacity(pack)) return false;
  entry.count += amount;
  return true;
}

export function carriedWeight(pack) {
  return (pack?.strapped||0)+Object.values(pack?.items ?? {}).reduce(
    (sum, entry) => sum + (entry.count ?? 0) * (entry.weight ?? 0),
    0,
  );
}

export function capacity(pack) {
  return 30 + ((pack?.skills ?? []).includes('pack_mule') ? 12 : 0);
}

export function stock(site) {
  if (!isSite(site)) return [];
  return Object.keys(catalog).filter(
    (id) => ['material', 'food'].includes(catalog[id].category) && catalog[id].source === sites[site].tech,
  );
}

export function resources(site) {
  return stock(site);
}

function removeItem(pack, id, amount) {
  const entry = pack.items?.[id];
  if (!entry || !Number.isInteger(amount) || amount < 0 || entry.count < amount) return false;
  entry.count -= amount;
  return true;
}

function awardXp(pack, amount) {
  pack.xp += amount;
  while (pack.xp >= xpForNext(pack.level)) {
    pack.xp -= xpForNext(pack.level);
    pack.level += 1;
    pack.points += 1;
  }
}

export function newPack() {
  const pack = {
    items: {},
    coins: 24,
    xp: 0,
    level: 1,
    points: 0,
    skills: [],
    equipment: {},
    health: 100,
    maxHealth: 100,
  };
  for (const id of Object.keys(catalog)) ensureItem(pack, id);
  return pack;
}

/** Add quest rewards. Valid rewards are applied independently; this operation always succeeds. */
export function grant(pack, { xp = 0, coins = 0, items: rewards = {} } = {}) {
  pack.xp ??= 0;
  pack.level ??= 1;
  pack.points ??= 0;
  pack.coins ??= 0;
  if (Number.isFinite(xp) && xp > 0) awardXp(pack, Math.floor(xp));
  if (Number.isFinite(coins)) pack.coins = Math.max(0, pack.coins + Math.floor(coins));
  for (const [id, rawAmount] of Object.entries(rewards ?? {})) {
    const amount = Number.isFinite(rawAmount) ? Math.max(0, Math.floor(rawAmount)) : 0;
    if (amount && catalog[id]) {
      const entry = ensureItem(pack, id);
      entry.count = Math.min(entry.maxStack, entry.count + amount);
    }
  }
  return pack;
}

/** Mutates pack. `verb` is one of buy, sell, use, equip, drop, craft, learn, gather. */
export function transact(pack, verb, id, site = 0) {
  if (!pack || typeof pack !== 'object') return fail('A valid pack is required.');
  pack.items ??= {};
  pack.equipment ??= {};
  pack.skills ??= [];
  if (!isSite(site)) return fail('That is not a known settlement.');

  if (verb === 'buy' || verb === 'sell') {
    const item = catalog[id];
    if (!item || item.category === 'quest' || item.category === 'gear')
      return fail('That item is not traded here.');
    if (item.source !== sites[site].tech) return fail(`${sites[site].name} does not trade ${item.name}.`);
    const amount = arguments.length > 4 ? arguments[4] : 1;
    if (!Number.isInteger(amount) || amount < 1) return fail('Trade amount must be a positive whole number.');
    if (verb === 'buy') {
      const cost = item.price * amount;
      if (pack.coins < cost) return fail('Not enough coins.');
      if (!addItem(pack, id, amount)) return fail('There is not enough room in that stack.');
      pack.coins -= cost;
      return success(`Bought ${amount} ${item.name}${amount === 1 ? '' : 's'}.`);
    }
    if (!removeItem(pack, id, amount))
      return fail(`You do not have ${amount} ${item.name}${amount === 1 ? '' : 's'}.`);
    pack.coins += Math.floor(item.price * 0.6) * amount;
    return success(`Sold ${amount} ${item.name}${amount === 1 ? '' : 's'}.`);
  }

  if (verb === 'gather') {
    const item = catalog[id];
    if (!item || item.source !== sites[site].tech || !['material', 'food'].includes(item.category))
      return fail('That resource is not gathered here.');
    const amount = arguments.length > 4 ? arguments[4] : 1;
    if (!Number.isInteger(amount) || amount < 1 || amount > 10)
      return fail('Gather between 1 and 10 at a time.');
    if (!addItem(pack, id, amount)) return fail('There is not enough room in that stack.');
    awardXp(pack, amount * 2);
    return success(`Gathered ${amount} ${item.name}${amount === 1 ? '' : 's'}.`);
  }

  if (verb === 'craft') {
    const recipe = recipes[id];
    if (!recipe) return fail('There is no recipe for that item.');
    if (recipe.station !== sites[site].tech)
      return fail(`${recipe.name} requires a ${recipe.station} workshop.`);
    for (const [material, amount] of Object.entries(recipe.inputs))
      if (count(pack, material) < amount) return fail(`Requires ${amount} ${catalog[material].name}.`);
    const candidate = structuredClone(pack);
    for (const [material, amount] of Object.entries(recipe.inputs)) removeItem(candidate, material, amount);
    for (const [output, amount] of Object.entries(recipe.output))
      if (!addItem(candidate, output, amount))
        return fail('Make space for the finished item before crafting.');
    pack.items = candidate.items;
    awardXp(pack, recipe.xp);
    return success(`Crafted ${recipe.name}.`);
  }

  if (verb === 'use') {
    if (id !== 'fruit' || !count(pack, id)) return fail('That item cannot be used right now.');
    if ((pack.health ?? 100) >= (pack.maxHealth ?? 100)) return fail('Health is already full.');
    removeItem(pack, id, 1);
    pack.health = Math.min(pack.maxHealth ?? 100, (pack.health ?? 100) + catalog.fruit.heal);
    return success('A sunfruit restores your health.');
  }

  if (verb === 'equip') {
    const item = catalog[id];
    if (!item?.slot || !count(pack, id)) return fail('You do not have wearable gear of that kind.');
    const previous = pack.equipment[item.slot];
    if (previous === id) return success(`${item.name} is already equipped.`);
    removeItem(pack, id, 1);
    if (previous && !addItem(pack, previous, 1)) {
      addItem(pack, id, 1);
      return fail('Free up room for the old gear.');
    }
    pack.equipment[item.slot] = id;
    return success(`Equipped ${item.name}.`);
  }

  if (verb === 'unequip') {
    const slot = pack.equipment[id] ? id : catalog[id]?.slot;
    const equipped = slot && pack.equipment[slot];
    if (!equipped) return fail('That gear is not equipped.');
    if (!addItem(pack, equipped, 1)) return fail('There is not enough room to carry that gear.');
    delete pack.equipment[slot];
    return success(`Unequipped ${catalog[equipped].name}.`);
  }

  if (verb === 'drop') {
    const amount = arguments.length > 4 ? arguments[4] : 1;
    if (!Number.isInteger(amount) || amount < 1 || !removeItem(pack, id, amount))
      return fail('You do not have that many to drop.');
    return success(`Dropped ${amount} ${catalog[id]?.name ?? id}.`);
  }

  if (verb === 'learn') {
    const skill = skills[id];
    if (!skill) return fail('That skill is not known.');
    if (pack.skills.includes(id)) return fail('That skill is already learned.');
    if ((pack.points ?? 0) < skill.cost) return fail('You need more skill points.');
    if ((skill.requires ?? []).some((required) => !pack.skills.includes(required)))
      return fail('Learn the prerequisite skills first.');
    pack.points -= skill.cost;
    pack.skills.push(id);
    return success(`Learned ${skill.name}.`);
  }

  return fail('Unknown transaction.');
}

export function bonuses(pack) {
  const result = { speed: 1, glide: 1, jump: 1 };
  for (const id of pack?.skills ?? [])
    for (const key of Object.keys(result)) result[key] *= skills[id]?.bonus?.[key] ?? 1;
  for (const id of Object.values(pack?.equipment ?? {}))
    for (const key of Object.keys(result)) result[key] *= catalog[id]?.bonus?.[key] ?? 1;
  return result;
}

export const progression = Object.freeze({ xpForNextLevel: xpForNext });

// Optional sling takes one outside strap. Hand-carried jobs remain compatible.
export const crateWeight=4;
export function transfer(s,mode,site){
  const {job,pack}=s;
  if(!job||job.from!==site)return 'Return to the dispatch deck.';
  const goods=pack.items[job.item];
  if(job.mode)return 'Unload the existing shipment first.';
  if(!goods.count)return 'Gather one '+items[job.item].name+' first.';
  if(mode==='line'&&pack.coins<3)return 'Freight needs 3 coins.';
  if(mode==='sling'&&carriedWeight(pack)+crateWeight>capacity(pack))return 'Make room for 4 more weight.';
  if(!['line','sling'].includes(mode))return 'Choose a carrier.';
  goods.count--;
  job.mode=mode;
  if(mode==='line')pack.coins-=3;
  else pack.strapped=crateWeight+items[job.item].weight;
  return mode==='line'?'Sent by cable · 3 coins paid.':'Crate secured · outside strap occupied.';
}
export function unload(s,site){
  const {job,pack}=s;
  if(!job?.mode||job.from!==site)return 'Unload at the dispatch deck.';
  const goods=pack.items[job.item];
  if(goods.count>=goods.maxStack || (job.mode==='line'&&carriedWeight(pack)+goods.weight>capacity(pack)))return 'Make room before unloading.';
  goods.count++;
  if(job.mode==='line')pack.coins+=3;
  delete pack.strapped;
  delete job.mode;
  return 'Goods returned · any unused fare refunded.';
}
