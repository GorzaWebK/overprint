// Account codes: OP1.<payload>.<fnv>, round trips and damaged codes.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { exportCode, parseCode, fnv } from '../src/account/code.js';
import { defaultSave, cleanSave, mergeSaves } from '../src/account/store.js';

function sample() {
  const s = defaultSave();
  s.nick = 'Blot Fan 7';
  s.progress['1-1'] = { done: true, marks: [true, false, true] };
  s.progress['2-x'] = { done: true, marks: [true, true, true] };
  s.settings.safeInks = true;
  s.settings.players = 1;
  return s;
}

test('fnv-1a gives 8 hex digits and known values', () => {
  assert.equal(fnv(''), '811c9dc5');
  assert.equal(fnv('a'), 'e40c292c');
  assert.match(fnv('anything at all'), /^[0-9a-f]{8}$/);
});

test('compressed code round-trips', async () => {
  const s = sample();
  const code = await exportCode(s);
  assert.match(code, /^OP1\.z[A-Za-z0-9_-]+\.[0-9a-f]{8}$/);
  const back = await parseCode(code);
  assert.deepEqual(back, cleanSave(s));
});

test('the plain "j" fallback round-trips too', async () => {
  const s = sample();
  const code = await exportCode(s, { compress: false });
  assert.match(code, /^OP1\.j/);
  assert.deepEqual(await parseCode(code), cleanSave(s));
});

test('whitespace and line breaks from copying are ignored', async () => {
  const code = await exportCode(sample());
  const messy = `  ${code.slice(0, 10)}\n${code.slice(10, 30)} \n${code.slice(30)}  `;
  assert.equal((await parseCode(messy)).nick, 'Blot Fan 7');
});

test('damaged codes are rejected with a friendly message', async () => {
  const code = await exportCode(sample());
  const [pre, body, sum] = code.split('.');
  const flip = (c) => (c === 'A' ? 'B' : 'A');
  const tampered = `${pre}.${body.slice(0, 8)}${flip(body[8])}${body.slice(9)}.${sum}`;
  await assert.rejects(parseCode(tampered), /damaged/);
  await assert.rejects(parseCode(code.slice(0, -3)), /isn't an Overprint|damaged/);
  await assert.rejects(parseCode(`${pre}.${body.slice(0, body.length - 6)}.${fnv(body.slice(0, body.length - 6))}`), /damaged/);
  await assert.rejects(parseCode('WW1.zabc.12345678'), /isn't an Overprint/);
  await assert.rejects(parseCode(''), /Paste/);
});

test('a code with a valid checksum but junk inside is still rejected', async () => {
  const body = 'j' + Buffer.from('not json at all').toString('base64url');
  await assert.rejects(parseCode(`OP1.${body}.${fnv(body)}`), /damaged/);
  const wrongV = 'j' + Buffer.from(JSON.stringify({ v: 9, save: {} })).toString('base64url');
  await assert.rejects(parseCode(`OP1.${wrongV}.${fnv(wrongV)}`), /unknown version/);
});

test('loaded saves are cleaned: unknown pages and odd values dropped', () => {
  const s = cleanSave({
    nick: '<b>Hi</b>!!', progress: { '1-1': { done: 1, marks: [1] }, 'evil': { done: true } },
    settings: { volume: 7, players: 3, muted: true }, extra: 'nope',
  });
  assert.equal(s.nick, 'bHib');
  assert.deepEqual(Object.keys(s.progress), ['1-1']);
  assert.deepEqual(s.progress['1-1'], { done: true, marks: [true, false, false] });
  assert.equal(s.settings.volume, 0.8);
  assert.equal(s.settings.players, 2);
  assert.equal(s.settings.muted, true);
  assert.equal(s.extra, undefined);
});

test('merging keeps the best of both copies', () => {
  const a = defaultSave(); a.progress['1-1'] = { done: true, marks: [true, false, false] };
  const b = defaultSave(); b.progress['1-1'] = { done: false, marks: [false, true, false] }; b.progress['1-2'] = { done: true, marks: [false, false, true] };
  const m = mergeSaves(a, b);
  assert.deepEqual(m.progress['1-1'], { done: true, marks: [true, true, false] });
  assert.deepEqual(m.progress['1-2'], { done: true, marks: [false, false, true] });
});
