// Level files: every shipped page is valid, and the validator catches mistakes.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ISSUES, ALL_LEVELS } from '../src/levels/index.js';
import { validateLevel, parseLevel } from '../src/core/level.js';
import { blankMap, put } from './helpers.js';

test('four issues of eight pages plus a misprint page each', () => {
  assert.equal(ISSUES.length, 4);
  for (const is of ISSUES) {
    assert.equal(is.pages.filter((p) => !p.bonus).length, 8, `issue ${is.n}`);
    assert.equal(is.pages.filter((p) => p.bonus).length, 1, `issue ${is.n} misprint`);
    is.pages.forEach((p) => assert.equal(p.issue, is.n, p.id));
  }
  assert.equal(ALL_LEVELS.length, 36);
});

test('every shipped page passes validation', () => {
  const ids = new Set();
  for (const l of ALL_LEVELS) {
    assert.deepEqual(validateLevel(l), [], `${l.id} ${l.title}`);
    assert.ok(!ids.has(l.id), `duplicate id ${l.id}`);
    ids.add(l.id);
    const L = parseLevel(l);
    assert.equal(L.marks.length, 3);
    assert.ok(L.starts.pinky && L.starts.teal);
  }
});

test('page ids follow N-P or N-x', () => {
  for (const l of ALL_LEVELS) assert.match(l.id, /^[1-9]-(?:[1-8]|x)$/);
});

test('the validator explains what is wrong', () => {
  const ok = { id: 't-1', title: 'T', map: blankMap() };
  assert.deepEqual(validateLevel(ok), []);
  assert.match(validateLevel({ ...ok, map: ok.map.slice(1) }).join(), /18 rows/);
  const short = ok.map.slice(); short[3] = short[3].slice(1);
  assert.match(validateLevel({ ...ok, map: short }).join(), /32 characters/);
  const noStart = ok.map.map((r) => r.replace('1', '.'));
  assert.match(validateLevel({ ...ok, map: noStart }).join(), /Pinky start/);
  const oneMark = ok.map.map((r) => r.replace('+', '.').replace('+', '.'));
  assert.match(validateLevel({ ...ok, map: oneMark }).join(), /3 registration marks/);
  const odd = put(ok.map.slice(), 5, 5, 'Z');
  assert.match(validateLevel({ ...ok, map: odd }).join(), /Unknown map character "Z"/);
  const lever = put(ok.map.slice(), 5, 15, 'a');
  assert.match(validateLevel({ ...ok, map: lever, parts: { a: { type: 'lever', plate: 'blue', dx: 1 } } }).join(), /plate/);
  assert.match(validateLevel({ ...ok, map: lever, parts: { a: { type: 'lever', plate: 'pink', dx: 0, dy: 0 } } }).join(), /doesn't move/);
  assert.match(validateLevel({ ...ok, map: lever, parts: { a: { type: 'staple', opens: 'Q' } } }).join(), /isn't a gate/);
  assert.match(validateLevel({ ...ok, parts: { P: { type: 'gate' } } }).join(), /clashes/);
  assert.match(validateLevel({ ...ok, stamps: { pinky: 12 } }).join(), /stamps.pinky/);
  assert.throws(() => parseLevel({ ...ok, map: noStart }), /Pinky start/);
});
