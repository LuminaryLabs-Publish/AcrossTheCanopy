import test from 'node:test';
import assert from 'node:assert/strict';
import { resident, talk } from '../src/world/people.js';

test('each settlement generates a stable thousand-person roster with local identities', () => {
  const settlementNames = ['Stonewake', 'Reedbank', 'Brassmarket', 'Ventworks', 'Crown Hall'];
  const craftTerms = ['salvage', 'cultivation', 'mills', 'steam', 'charter'];
  for (let site = 0; site < 5; site += 1) {
    const people = Array.from({ length: 1000 }, (_, index) => resident(site, index));
    assert.equal(new Set(people.map((person) => person.id)).size, 1000);
    assert.equal(
      new Set(people.map((person) => person.name)).size,
      1000,
      `${settlementNames[site]} names should be distinct`,
    );
    assert.ok(people.every((person) => person.settlement === settlementNames[site]));
    assert.ok(people.every((person) => person.settlementCraft.includes(craftTerms[site])));
    assert.ok(new Set(people.map((person) => person.role)).size >= 5);
    assert.ok(new Set(people.map((person) => person.socialClass)).size >= 3);
    assert.ok(new Set(people.map((person) => person.access)).size >= 3);
  }
  assert.deepEqual(resident(2, 184), resident(2, 184));
  assert.notEqual(resident(2, 184, 73).name, resident(2, 184, 74).name);
  assert.notEqual(resident(0, 0).name, resident(1, 0).name);
});

test('resident records encode production, mobility, housing and charter responsibilities', () => {
  const residents = Array.from({ length: 5 }, (_, site) => resident(site, 0));
  for (const person of residents) {
    assert.equal(typeof person.trade, 'string');
    assert.ok(person.goods.length > 0);
    assert.equal(typeof person.look, 'number');
    assert.equal(typeof person.access, 'string');
    assert.equal(typeof person.housing, 'string');
    assert.ok(person.charter.length > 30);
    assert.ok(person.crew.startsWith(person.settlement));
  }
  assert.match(residents[0].charter, /recovered material/i);
  assert.match(residents[3].charter, /pressure schedules/i);
  assert.match(residents[4].charter, /inherited lift obligations/i);
});

test('dialogue progresses from greeting to trade, household and civic context', () => {
  const person = resident(4, 36);
  const first = talk(person, 0);
  assert.match(first, new RegExp(person.name));
  assert.match(talk(person, 1), /trade|make/i);
  assert.match(talk(person, 2), /household|live in/i);
  assert.match(talk(person, 3), /charter|Crown/i);
  assert.match(talk(person, 8), /Good to see you again/);
  assert.equal(talk(person, 2), talk(resident(4, 36), 2));
});

test('invalid roster positions and dialogue counts fail with useful errors', () => {
  assert.throws(() => resident(-1, 0), /site must be an integer/);
  assert.throws(() => resident(5, 0), /site must be an integer/);
  assert.throws(() => resident(0, 1000), /index must be an integer/);
  assert.throws(() => resident(0, 1.5), /index must be an integer/);
  assert.throws(() => talk(resident(0, 0), -1), /metCount must be a non-negative integer/);
  assert.throws(() => talk(null, 0), /person must be a resident record/);
});
