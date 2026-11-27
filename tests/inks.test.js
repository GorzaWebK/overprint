// The ink collision rule: who can stand on what.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isSolidFor, cellName, inkOf } from '../src/core/inks.js';
import { parseLevel } from '../src/core/level.js';
import { World } from '../src/core/world.js';
import { Game } from '../src/core/game.js';
import { blankMap, put } from './helpers.js';

const PAPER = { key: false, pink: false, teal: false };
const PINK = { key: false, pink: true, teal: false };
const TEAL = { key: false, pink: false, teal: true };
const PURPLE = { key: false, pink: true, teal: true };
const KEY = { key: true, pink: false, teal: false };

test('bare paper holds nobody', () => {
  assert.equal(isSolidFor('pinky', PAPER), false);
  assert.equal(isSolidFor('teal', PAPER), false);
});

test('pink holds Pinky only, teal holds Teal only', () => {
  assert.equal(isSolidFor('pinky', PINK), true);
  assert.equal(isSolidFor('teal', PINK), false);
  assert.equal(isSolidFor('pinky', TEAL), false);
  assert.equal(isSolidFor('teal', TEAL), true);
});

test('purple (both inks) and black key hold both', () => {
  for (const who of ['pinky', 'teal']) {
    assert.equal(isSolidFor(who, PURPLE), true);
    assert.equal(isSolidFor(who, KEY), true);
  }
});

test('cell names', () => {
  assert.equal(cellName(PAPER), 'paper');
  assert.equal(cellName(PINK), 'pink');
  assert.equal(cellName(TEAL), 'teal');
  assert.equal(cellName(PURPLE), 'purple');
  assert.equal(cellName(KEY), 'key');
  assert.throws(() => inkOf('nobody'));
});

test('the world applies the rule cell by cell', () => {
  const map = blankMap();
  put(map, 5, 10, 'P'); put(map, 6, 10, 'T'); put(map, 7, 10, 'B'); put(map, 8, 10, '=');
  const W = new World(parseLevel({ id: 't-1', title: 'T', map }));
  W.refreshGates();
  assert.equal(W.cellFor('pinky', 5, 10), 1);
  assert.equal(W.cellFor('teal', 5, 10), 0);
  assert.equal(W.cellFor('pinky', 6, 10), 0);
  assert.equal(W.cellFor('teal', 6, 10), 1);
  assert.equal(W.cellFor('pinky', 7, 10), 1);
  assert.equal(W.cellFor('teal', 7, 10), 1);
  assert.equal(W.cellFor('pinky', 8, 10), 2, 'folds are one-way for everyone');
  assert.equal(W.cellFor('teal', 8, 10), 2);
  assert.equal(W.look(7, 10), 'purple');
});

test('in play, Teal falls through pink while Pinky stands on it', () => {
  const map = blankMap();
  // a pink shelf under both starts, black floor further down
  for (let x = 1; x <= 6; x++) put(map, x, 8, 'P');
  put(map, 2, 7, '1'); put(map, 4, 7, '2');
  const g = new Game(parseLevel({ id: 't-2', title: 'T', map }));
  for (let i = 0; i < 90; i++) g.step({});
  assert.ok(Math.abs(g.chars.pinky.y + g.chars.pinky.h - 8) < 0.01, 'Pinky rests on the pink shelf');
  assert.ok(g.chars.teal.y + g.chars.teal.h > 15, 'Teal fell through to the floor');
  assert.ok(g.chars.teal.grounded);
});

test('stamps add your own ink: a pink stamp on teal makes purple', () => {
  const map = blankMap();
  put(map, 10, 15, 'T');
  const W = new World(parseLevel({ id: 't-3', title: 'T', map, stamps: { pinky: 1, teal: 0 } }));
  W.refreshGates();
  assert.equal(W.cellFor('pinky', 10, 15), 0);
  assert.ok(W.stamp('pinky', 10, 15));
  assert.equal(W.cellFor('pinky', 10, 15), 1);
  assert.equal(W.look(10, 15), 'purple');
  assert.equal(W.stamp('pinky', 11, 15), false, 'no stamps left');
});
