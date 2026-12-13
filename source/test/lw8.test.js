import assert from 'node:assert/strict';
import test from 'node:test';
import { validateCampaignCohesion, validateCohesion, validateRoutes } from '../src/world/cohesion.js';
import { bridges, sites } from '../src/world/sites.js';

test('LW8 validates walkable decks and every bridge centerline in both directions', () => {
  assert.equal(validateRoutes(sites, bridges), true);
  assert.equal(validateCohesion(sites, bridges), true);
});

test('LW8 rejects a disconnected authored site graph', () => {
  assert.throws(() => validateRoutes(sites, bridges.slice(0, -1)), /Disconnected walkable sites: Crown Hall/);
});

test('LW8 rejects malformed or non-route bridge endpoints', () => {
  assert.throws(
    () => validateRoutes(sites, [{ a: sites[0], b: { ...sites[1] }, width: 4 }]),
    /references a site outside/,
  );
  assert.throws(() => validateRoutes(sites, [{ a: 0, b: 0, width: 4 }]), /connects a site to itself/);
});

test('LW8 confirms every sequential quest speaker has a valid local role and feasible costs', () => {
  assert.equal(validateCampaignCohesion(), true);
});
