// Level files: plain data, one object per page. See README "Adding levels".
//
// map: 18 strings of 32 characters. The legend:
//   .  bare paper (empty)          #  key plate (black, solid for both)
//   P  pink ink                    T  teal ink
//   B  both inks (purple)          =  paper fold (one-way: jump up through it)
//   p  pink halftone (crumbles)    t  teal halftone (crumbles)
//   w  wet pink ink (slippery)     v  wet teal ink (slippery)
//   |  stapled spine (the goal)    +  registration mark (collect all 3!)
//   1  Pinky starts here           2  Teal starts here
//   ^  paper cutter blade (snips you back to your start)
//   %  black key with pink ink hidden under it   &  ... teal under it   @  ... both
//      (the ink shows when a lever slides its plate out from under the black)
//   any other character: a part, described in `parts`, e.g.
//     a: { type: 'lever',  plate: 'teal', dx: 3, dy: 0 }   two positions
//     c: { type: 'cord',   plate: 'pink', dx: 0, dy: -2 }  two positions
//     r: { type: 'roller', plate: 'pink', dx: 1, dy: 0, steps: 3 } cycles
//     d: { type: 'turn' }                                   page-turn door
//     s: { type: 'staple', opens: 'G' }  held down by standing on it
//     G: { type: 'gate' }    black ink block while closed (all G cells)
//     K: { type: 'cutter' }  a blade, lifted while its staple is held
// stamps: { pinky: n, teal: n }  rubber stamps each player can press

import { COLS, ROWS } from './constants.js';

export const LEGEND = {
  '.': 'paper', '#': 'key', 'P': 'pink', 'T': 'teal', 'B': 'purple', '=': 'fold',
  'p': 'pink halftone', 't': 'teal halftone', 'w': 'wet pink', 'v': 'wet teal',
  '|': 'spine', '+': 'mark', '1': 'Pinky start', '2': 'Teal start', '^': 'cutter blade',
  '%': 'key over pink', '&': 'key over teal', '@': 'key over both',
};

export const PART_TYPES = ['lever', 'cord', 'roller', 'turn', 'staple', 'gate', 'cutter'];
export const SHIFTERS = ['lever', 'cord', 'roller'];
export const DEVICE_TYPES = ['lever', 'cord', 'roller', 'turn'];

// Plate cell kinds
export const K_NONE = 0, K_INK = 1, K_HALF = 2, K_WET = 3;

const PINK_KIND = { P: K_INK, B: K_INK, p: K_HALF, w: K_WET, '%': K_INK, '@': K_INK };
const TEAL_KIND = { T: K_INK, B: K_INK, t: K_HALF, v: K_WET, '&': K_INK, '@': K_INK };

export function validateLevel(data) {
  const errs = [];
  if (!data || typeof data !== 'object') return ['Level is not an object'];
  if (!data.id || typeof data.id !== 'string') errs.push('Missing id');
  if (!data.title || typeof data.title !== 'string') errs.push('Missing title');
  if (!Array.isArray(data.map)) { errs.push('map must be an array of strings'); return errs; }
  if (data.map.length !== ROWS) errs.push(`map must have ${ROWS} rows (has ${data.map.length})`);
  const parts = data.parts || {};
  for (const [ch, p] of Object.entries(parts)) {
    if (ch.length !== 1) errs.push(`Part key "${ch}" must be one character`);
    if (LEGEND[ch]) errs.push(`Part key "${ch}" clashes with the legend`);
    if (!p || !PART_TYPES.includes(p.type)) { errs.push(`Part "${ch}" has unknown type ${p && p.type}`); continue; }
    if (SHIFTERS.includes(p.type)) {
      if (p.plate !== 'pink' && p.plate !== 'teal') errs.push(`Part "${ch}" needs plate "pink" or "teal"`);
      if (!Number.isInteger(p.dx ?? 0) || !Number.isInteger(p.dy ?? 0)) errs.push(`Part "${ch}" dx/dy must be whole tiles`);
      if (!(p.dx || p.dy)) errs.push(`Part "${ch}" doesn't move anything (dx and dy are 0)`);
      if (p.type === 'roller' && !(Number.isInteger(p.steps) && p.steps >= 2 && p.steps <= 6)) errs.push(`Roller "${ch}" needs steps 2-6`);
    }
    if (p.type === 'staple') {
      const t = parts[p.opens];
      if (!t || (t.type !== 'gate' && t.type !== 'cutter')) errs.push(`Staple "${ch}" opens "${p.opens}", which isn't a gate or cutter`);
    }
  }
  const counts = {};
  data.map.forEach((row, y) => {
    if (typeof row !== 'string') { errs.push(`Row ${y} is not a string`); return; }
    if (row.length !== COLS) errs.push(`Row ${y} must be ${COLS} characters (has ${row.length})`);
    for (const ch of row) {
      if (!LEGEND[ch] && !parts[ch]) errs.push(`Unknown map character "${ch}" in row ${y}`);
      counts[ch] = (counts[ch] || 0) + 1;
    }
  });
  if (counts['1'] !== 1) errs.push('Map needs exactly one Pinky start (1)');
  if (counts['2'] !== 1) errs.push('Map needs exactly one Teal start (2)');
  if (!counts['|']) errs.push('Map needs a spine (|)');
  if (counts['+'] !== 3) errs.push(`Map needs exactly 3 registration marks (+), has ${counts['+'] || 0}`);
  for (const [ch, p] of Object.entries(parts)) {
    if (!counts[ch]) errs.push(`Part "${ch}" isn't placed on the map`);
    else if (DEVICE_TYPES.includes(p.type) || p.type === 'staple') {
      if (counts[ch] !== 1) errs.push(`Part "${ch}" (${p.type}) must appear once`);
    }
  }
  const st = data.stamps || {};
  for (const who of ['pinky', 'teal']) {
    if (st[who] != null && !(Number.isInteger(st[who]) && st[who] >= 0 && st[who] <= 9)) errs.push(`stamps.${who} must be 0-9`);
  }
  return errs;
}

// Turn level data into flat arrays the world can use quickly.
export function parseLevel(data) {
  const errs = validateLevel(data);
  if (errs.length) throw new Error(`Level ${data && data.id}: ${errs.join('; ')}`);
  const w = COLS, h = ROWS, n = w * h;
  const parts = data.parts || {};
  const L = {
    id: data.id, title: data.title, note: data.note || '', hint: data.hint || '',
    issue: data.issue || 0, page: data.page || 0, bonus: !!data.bonus,
    w, h,
    key: new Uint8Array(n),     // 1 solid, 2 fold (one-way)
    pink: new Uint8Array(n),    // plate kinds, in the plate's own coordinates
    teal: new Uint8Array(n),
    spine: new Uint8Array(n),
    blade: new Uint8Array(n),   // static cutter blades
    marks: [], starts: {}, devices: [], staples: [], gates: {},
    stamps: { pinky: (data.stamps && data.stamps.pinky) || 0, teal: (data.stamps && data.stamps.teal) || 0 },
    source: data,
  };
  data.map.forEach((row, y) => {
    for (let x = 0; x < w; x++) {
      const ch = row[x], i = y * w + x;
      if (ch === '#' || ch === '%' || ch === '&' || ch === '@') L.key[i] = 1;
      else if (ch === '=') L.key[i] = 2;
      else if (ch === '|') L.spine[i] = 1;
      else if (ch === '^') L.blade[i] = 1;
      else if (ch === '+') L.marks.push({ x, y });
      else if (ch === '1') L.starts.pinky = { x, y };
      else if (ch === '2') L.starts.teal = { x, y };
      if (PINK_KIND[ch]) L.pink[i] = PINK_KIND[ch];
      if (TEAL_KIND[ch]) L.teal[i] = TEAL_KIND[ch];
      const p = parts[ch];
      if (!p) continue;
      if (DEVICE_TYPES.includes(p.type)) {
        L.devices.push({
          ch, type: p.type, x, y,
          plate: p.plate || null, dx: p.dx || 0, dy: p.dy || 0,
          steps: p.type === 'roller' ? p.steps : 2,
          label: p.label || '',
        });
      } else if (p.type === 'staple') {
        L.staples.push({ ch, x, y, opens: p.opens });
      } else {
        if (!L.gates[ch]) L.gates[ch] = { id: ch, kind: p.type, cells: [] };
        L.gates[ch].cells.push({ x, y });
      }
    }
  });
  // Spines and starts sit in the order they're read, which is stable.
  L.devices.sort((a, b) => a.ch.localeCompare(b.ch));
  return L;
}
