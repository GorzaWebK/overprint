// Registration shifts, page turns and undo.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseLevel } from '../src/core/level.js';
import { World } from '../src/core/world.js';
import { Game } from '../src/core/game.js';
import { SHIFT_TIME, DT } from '../src/core/constants.js';
import { blankMap, put } from './helpers.js';
import { makeBody } from '../src/core/physics.js';

function moveTo(g, who, x, y) { Object.assign(g.chars[who], makeBody(x, y), { who }); }

function page(extra = {}, edit = () => {}) {
  const map = blankMap();
  edit(map);
  return parseLevel({ id: 't-1', title: 'T', map, ...extra });
}

test('a lever slides a whole plate and back', () => {
  const L = page({ parts: { a: { type: 'lever', plate: 'teal', dx: 3, dy: 0 } } }, (m) => {
    put(m, 5, 10, 'T'); put(m, 6, 10, 'T'); put(m, 8, 15, 'a');
  });
  const W = new World(L);
  W.refreshGates();
  assert.ok(W.hasInk('teal', 5, 10));
  W.activate(0);
  assert.deepEqual(W.off.teal, { x: 3, y: 0 });
  assert.ok(!W.hasInk('teal', 5, 10));
  assert.ok(W.hasInk('teal', 8, 10) && W.hasInk('teal', 9, 10));
  W.activate(0);
  assert.deepEqual(W.off.teal, { x: 0, y: 0 }, 'levers have two positions');
});

test('shifting teal onto pink makes purple that holds both', () => {
  const L = page({ parts: { a: { type: 'lever', plate: 'teal', dx: 2, dy: 0 } } }, (m) => {
    put(m, 10, 12, 'P'); put(m, 8, 12, 'T'); put(m, 3, 15, 'a');
  });
  const W = new World(L);
  W.refreshGates();
  assert.equal(W.look(10, 12), 'pink');
  assert.equal(W.cellFor('teal', 10, 12), 0);
  W.activate(0);
  assert.equal(W.look(10, 12), 'purple');
  assert.equal(W.cellFor('teal', 10, 12), 1);
});

test('offsets add up across devices; rollers cycle', () => {
  const L = page({
    parts: {
      a: { type: 'lever', plate: 'pink', dx: 2, dy: 0 },
      b: { type: 'cord', plate: 'pink', dx: 0, dy: -3 },
      r: { type: 'roller', plate: 'pink', dx: 1, dy: 0, steps: 3 },
    },
  }, (m) => { put(m, 4, 15, 'a'); put(m, 6, 15, 'b'); put(m, 8, 15, 'r'); });
  const W = new World(L);
  W.activate(0); W.activate(1);
  assert.deepEqual(W.off.pink, { x: 2, y: -3 });
  W.activate(2); W.activate(2);
  assert.deepEqual(W.off.pink, { x: 4, y: -3 });
  W.activate(2);
  assert.deepEqual(W.off.pink, { x: 2, y: -3 }, 'roller wrapped back to its start');
});

test('undo restores the last shift, one step at a time', () => {
  const L = page({ parts: { a: { type: 'lever', plate: 'teal', dx: 2, dy: 0 }, b: { type: 'lever', plate: 'pink', dx: -1, dy: 0 } } },
    (m) => { put(m, 4, 15, 'a'); put(m, 6, 15, 'b'); });
  const W = new World(L);
  assert.equal(W.undo(), false, 'nothing to undo yet');
  W.activate(0);
  W.activate(1);
  assert.equal(W.configKey(), '1,1');
  assert.equal(W.undo(), true);
  assert.equal(W.configKey(), '1,0');
  assert.deepEqual(W.off.pink, { x: 0, y: 0 });
  assert.equal(W.undo(), true);
  assert.equal(W.configKey(), '0,0');
  assert.equal(W.undo(), false);
});

test('a page turn swaps which plate prints in which colour', () => {
  const L = page({ parts: { d: { type: 'turn' } } }, (m) => { put(m, 10, 12, 'P'); put(m, 4, 15, 'd'); });
  const W = new World(L);
  W.refreshGates();
  assert.equal(W.cellFor('pinky', 10, 12), 1);
  W.activate(0);
  assert.equal(W.turned, true);
  assert.equal(W.cellFor('pinky', 10, 12), 0);
  assert.equal(W.cellFor('teal', 10, 12), 1);
  W.undo();
  assert.equal(W.turned, false);
});

test('in play: use the lever, the plate slides, undo slides it back', () => {
  const L = page({ parts: { a: { type: 'lever', plate: 'teal', dx: 4, dy: 0 } } }, (m) => {
    put(m, 5, 15, 'a'); put(m, 20, 10, 'T');
  });
  const g = new Game(L);
  moveTo(g, 'pinky', 5, 15);
  for (let i = 0; i < 30; i++) g.step({});
  // Pinky stands on the lever's square
  const ev = g.step({ pinky: { usePressed: true } });
  assert.ok(ev.some((e) => e.type === 'shift'));
  assert.ok(g.shift, 'the plate is sliding');
  for (let t = 0; t < SHIFT_TIME + 2 * DT; t += DT) g.step({});
  assert.equal(g.shift, null);
  assert.deepEqual(g.world.off.teal, { x: 4, y: 0 });
  assert.ok(g.canUndo());
  assert.equal(g.undo(), true);
  for (let t = 0; t < SHIFT_TIME + 2 * DT; t += DT) g.step({});
  assert.deepEqual(g.world.off.teal, { x: 0, y: 0 });
  assert.equal(g.canUndo(), false);
});

test('a plate rising under a blot lifts it instead of trapping it', () => {
  const L = page({ parts: { r: { type: 'roller', plate: 'teal', dx: 0, dy: -2, steps: 3 } } }, (m) => {
    put(m, 10, 14, 'T'); put(m, 10, 15, 'T'); put(m, 10, 13, '2'); put(m, 5, 15, 'r');
  });
  const g = new Game(L);
  moveTo(g, 'pinky', 5, 15);
  for (let i = 0; i < 40; i++) g.step({});
  const before = g.chars.teal.y;
  g.step({ pinky: { usePressed: true } });
  for (let t = 0; t < SHIFT_TIME + 0.2; t += DT) g.step({});
  assert.ok(g.chars.teal.y < before - 1.5, 'Teal rode the lift up two squares');
  assert.equal(g.chars.teal.ghost, undefined);
});
