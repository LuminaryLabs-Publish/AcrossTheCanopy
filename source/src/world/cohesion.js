import { fly, spawn } from './flight.js';
import { resident } from './people.js';
import { available, newCampaign, quests, resolve } from './campaign.js';
import { newPack, recipes, stock, transact } from './pack.js';

const EPSILON = 1e-5;
const TICK = 1 / 60;
const nameOf = (value) => value?.name ?? String(value?.id ?? value);
const siteIndex = (site, sites) => (Number.isInteger(site) ? site : sites.indexOf(site));
const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const fail = (message) => {
  throw new Error(message);
};

function bridgeEnds(bridge, sites, index) {
  const aIndex = siteIndex(bridge?.a, sites);
  const bIndex = siteIndex(bridge?.b, sites);
  if (!Number.isInteger(aIndex) || !sites[aIndex] || !Number.isInteger(bIndex) || !sites[bIndex]) {
    fail(`Bridge ${index} references a site outside the supplied route.`);
  }
  if (aIndex === bIndex) fail(`Bridge ${index} connects a site to itself.`);
  if (!Number.isFinite(bridge.width) || bridge.width <= 0)
    fail(`Bridge ${index} needs a positive finite width.`);
  if (distance(sites[aIndex], sites[bIndex]) <= EPSILON) fail(`Bridge ${index} has coincident endpoints.`);
  return [aIndex, bIndex];
}

function assertSiteDeck(site, index, sites, bridges) {
  if (![site.x, site.y, site.z, site.r].every(Number.isFinite) || site.r <= 0) {
    fail(`Site ${nameOf(site)} (${index}) needs finite coordinates and a positive radius.`);
  }
  const player = spawn(site);
  // Spawn includes the authored five metre offset. It must still stand on the
  // circular deck when advanced through the actual movement solver.
  fly(player, {}, TICK, sites, bridges);
  if (!player.grounded || Math.abs(player.y - site.y) > 0.12) {
    fail(`Site ${nameOf(site)} (${index}) is not walkable at its spawn point.`);
  }
}

function walkBridge(fromIndex, toIndex, bridgeIndex, sites, bridges) {
  const from = sites[fromIndex],
    to = sites[toIndex];
  const player = spawn(from);
  // Test the public bridge centerline from the center of each deck. This
  // isolates the advertised straight route from the spawn's fixed z offset.
  player.x = from.x;
  player.z = from.z;
  player.y = from.y;
  const length = distance(from, to);
  const direction = { dx: (to.x - from.x) / length, dz: (to.z - from.z) / length };
  const maxSteps = Math.ceil(((length + to.r + 8) / 4.2 / TICK) * 2);
  let arrived = false;

  for (let step = 0; step < maxSteps; step += 1) {
    fly(player, direction, TICK, sites, bridges);
    if (!player.grounded) {
      fail(
        `Bridge ${bridgeIndex} is not continuously walkable ${nameOf(from)} → ${nameOf(to)} at step ${step}.`,
      );
    }
    if (![player.x, player.y, player.z].every(Number.isFinite)) {
      fail(`Bridge ${bridgeIndex} produced a non-finite player position ${nameOf(from)} → ${nameOf(to)}.`);
    }
    if (distance(player, to) <= Math.max(0, to.r - 1)) {
      arrived = true;
      break;
    }
  }
  if (!arrived)
    fail(`Bridge ${bridgeIndex} cannot reach ${nameOf(to)} from ${nameOf(from)} along its centerline.`);
  if (Math.abs(player.y - to.y) > 0.12) {
    fail(`Bridge ${bridgeIndex} reaches ${nameOf(to)} at the wrong deck height.`);
  }
}

/** Validate graph connectivity, site deck support, and both physical bridge directions. */
export function validateRoutes(sites, bridges) {
  if (!Array.isArray(sites) || sites.length === 0) fail('At least one site is required.');
  if (!Array.isArray(bridges)) fail('Bridges must be supplied as an array.');
  const ids = sites.map((site) => site?.id);
  if (ids.some((id, i) => id !== i)) fail('Site IDs must match their zero-based route positions.');

  for (let i = 0; i < sites.length; i += 1) assertSiteDeck(sites[i], i, sites, bridges);
  const adjacency = sites.map(() => []);
  const endpoints = bridges.map((bridge, index) => bridgeEnds(bridge, sites, index));
  endpoints.forEach(([a, b], index) => {
    adjacency[a].push(b);
    adjacency[b].push(a);
    walkBridge(a, b, index, sites, bridges);
    walkBridge(b, a, index, sites, bridges);
  });

  const reached = new Set([0]);
  const queue = [0];
  while (queue.length) {
    for (const next of adjacency[queue.shift()]) {
      if (!reached.has(next)) {
        reached.add(next);
        queue.push(next);
      }
    }
  }
  const disconnected = sites.filter((_, index) => !reached.has(index)).map(nameOf);
  if (disconnected.length) fail(`Disconnected walkable sites: ${disconnected.join(', ')}.`);
  return true;
}

function siteForStation(station) {
  const index = ['salvage', 'cultivation', 'mills', 'steam', 'charter'].indexOf(station);
  if (index < 0) fail(`No settlement has the ${station} workshop.`);
  return index;
}

function acquire(pack, itemId, amount, trail = []) {
  const missing = amount - (pack.items?.[itemId]?.count ?? 0);
  if (missing <= 0) return;
  if (trail.includes(itemId)) fail(`Cyclic recipe dependency while acquiring ${itemId}.`);
  const sourceSites = [0, 1, 2, 3, 4].filter((site) => stock(site).includes(itemId));
  if (sourceSites.length) {
    let left = missing;
    while (left > 0) {
      const batch = Math.min(10, left);
      const result = transact(pack, 'gather', itemId, sourceSites[0], batch);
      if (!result.ok) fail(`Cannot gather ${itemId}: ${result.message}`);
      left -= batch;
    }
    return;
  }
  const recipe = recipes[itemId];
  if (!recipe) fail(`Quest needs ${itemId}, but no settlement stock or recipe can provide it.`);
  const station = siteForStation(recipe.station);
  for (let count = 0; count < missing; count += 1) {
    for (const [input, quantity] of Object.entries(recipe.inputs))
      acquire(pack, input, quantity, [...trail, itemId]);
    const result = transact(pack, 'craft', itemId, station);
    if (!result.ok) fail(`Cannot craft ${itemId} at ${recipe.station}: ${result.message}`);
  }
}

/** Cross-check people assignments and prove every sequential quest cost is obtainable. */
export function validateCampaignCohesion() {
  if (!quests.length) fail('The campaign has no quests.');
  const byId = new Map(quests.map((quest) => [quest.id, quest]));
  if (byId.size !== quests.length) fail('Campaign quest IDs must be unique.');

  for (const quest of quests) {
    if (!Number.isInteger(quest.site) || quest.site < 0 || quest.site > 4)
      fail(`${quest.id} assigns an invalid settlement.`);
    if (!Number.isInteger(quest.npc) || quest.npc < 0 || quest.npc > 4)
      fail(`${quest.id} assigns an invalid resident slot.`);
    const person = resident(quest.site, quest.npc);
    if (person.site !== quest.site || person.id !== `resident:${quest.site}:${quest.npc}`)
      fail(`${quest.id} is assigned to the wrong settlement resident.`);
    if (!person.role || !person.crew || !person.name || quest.speaker !== person.name)
      fail(`${quest.id} has a missing or stale assigned-person role/speaker.`);
    if ((quest.requires ?? []).some((id) => !byId.has(id))) fail(`${quest.id} depends on an unknown quest.`);
  }

  const pack = newPack();
  const campaign = newCampaign();
  for (const quest of quests) {
    if (!available(campaign).some((next) => next.id === quest.id))
      fail(`${quest.id} is not reachable in campaign order.`);
    for (const [itemId, quantity] of Object.entries(quest.costs ?? {})) acquire(pack, itemId, quantity);
    const outcome = resolve(campaign, pack, quest.id, 0);
    if (!outcome.ok) fail(`${quest.id} cannot resolve with available stock and recipes: ${outcome.message}`);
  }
  if (available(campaign).length) fail('Campaign completion leaves unresolved quests.');
  return true;
}

/** Validate traversal and the content/economy links that depend on it. */
export function validateCohesion(sites, bridges) {
  validateRoutes(sites, bridges);
  validateCampaignCohesion();
  return true;
}
