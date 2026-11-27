// Chunky condensed block lettering, drawn in code (no font files). Each glyph is
// a 7-row grid; every filled cell is a slightly ragged block of ink, so headlines
// look cut from lino and printed a little off-register.

import { palette, rng, hashStr } from './palette.js';
import { makeCanvas } from './paper.js';

const G = {
  A: ['.##.', '#..#', '#..#', '####', '#..#', '#..#', '#..#'],
  B: ['###.', '#..#', '#..#', '###.', '#..#', '#..#', '###.'],
  C: ['.###', '#...', '#...', '#...', '#...', '#...', '.###'],
  D: ['###.', '#..#', '#..#', '#..#', '#..#', '#..#', '###.'],
  E: ['####', '#...', '#...', '###.', '#...', '#...', '####'],
  F: ['####', '#...', '#...', '###.', '#...', '#...', '#...'],
  G: ['.###', '#...', '#...', '#.##', '#..#', '#..#', '.###'],
  H: ['#..#', '#..#', '#..#', '####', '#..#', '#..#', '#..#'],
  I: ['###', '.#.', '.#.', '.#.', '.#.', '.#.', '###'],
  J: ['..##', '...#', '...#', '...#', '...#', '#..#', '.##.'],
  K: ['#..#', '#..#', '#.#.', '##..', '#.#.', '#..#', '#..#'],
  L: ['#...', '#...', '#...', '#...', '#...', '#...', '####'],
  M: ['#...#', '##.##', '#.#.#', '#.#.#', '#...#', '#...#', '#...#'],
  N: ['#..#', '##.#', '##.#', '#.##', '#.##', '#..#', '#..#'],
  O: ['.##.', '#..#', '#..#', '#..#', '#..#', '#..#', '.##.'],
  P: ['###.', '#..#', '#..#', '###.', '#...', '#...', '#...'],
  Q: ['.##.', '#..#', '#..#', '#..#', '#..#', '#.#.', '.#.#'],
  R: ['###.', '#..#', '#..#', '###.', '#.#.', '#..#', '#..#'],
  S: ['.###', '#...', '#...', '.##.', '...#', '...#', '###.'],
  T: ['###', '.#.', '.#.', '.#.', '.#.', '.#.', '.#.'],
  U: ['#..#', '#..#', '#..#', '#..#', '#..#', '#..#', '.##.'],
  V: ['#..#', '#..#', '#..#', '#..#', '#..#', '.##.', '.##.'],
  W: ['#...#', '#...#', '#...#', '#.#.#', '#.#.#', '##.##', '#...#'],
  X: ['#..#', '#..#', '.##.', '.##.', '.##.', '#..#', '#..#'],
  Y: ['#.#', '#.#', '#.#', '.#.', '.#.', '.#.', '.#.'],
  Z: ['####', '...#', '..#.', '.##.', '.#..', '#...', '####'],
  0: ['.##.', '#..#', '#.##', '##.#', '#..#', '#..#', '.##.'],
  1: ['.#.', '##.', '.#.', '.#.', '.#.', '.#.', '###'],
  2: ['.##.', '#..#', '...#', '..#.', '.#..', '#...', '####'],
  3: ['###.', '...#', '...#', '.##.', '...#', '...#', '###.'],
  4: ['#..#', '#..#', '#..#', '####', '...#', '...#', '...#'],
  5: ['####', '#...', '#...', '###.', '...#', '...#', '###.'],
  6: ['.##.', '#...', '#...', '###.', '#..#', '#..#', '.##.'],
  7: ['####', '...#', '...#', '..#.', '..#.', '.#..', '.#..'],
  8: ['.##.', '#..#', '#..#', '.##.', '#..#', '#..#', '.##.'],
  9: ['.##.', '#..#', '#..#', '.###', '...#', '...#', '.##.'],
  '!': ['#', '#', '#', '#', '#', '.', '#'],
  '?': ['.##.', '#..#', '...#', '..#.', '.#..', '....', '.#..'],
  '.': ['.', '.', '.', '.', '.', '.', '#'],
  ',': ['.', '.', '.', '.', '.', '#', '#'],
  "'": ['#', '#', '.', '.', '.', '.', '.'],
  '-': ['...', '...', '...', '###', '...', '...', '...'],
  ':': ['.', '#', '.', '.', '.', '#', '.'],
  '/': ['..#', '..#', '.#.', '.#.', '.#.', '#..', '#..'],
  '+': ['...', '...', '.#.', '###', '.#.', '...', '...'],
  '#': ['.#.#', '####', '.#.#', '.#.#', '####', '.#.#', '....'],
  ' ': ['..', '..', '..', '..', '..', '..', '..'],
};

export function measure(text, size, cond = 0.82) {
  const ch = size / 7, cw = ch * cond;
  let w = 0;
  for (const c of text.toUpperCase()) w += ((G[c] || G[' '])[0].length + 1) * cw;
  return Math.max(0, w - cw);
}

// Draw lettering in one colour. size = cap height in px.
export function drawLetters(ctx, text, x, y, size, colour, seed = 1, cond = 0.82) {
  const r = rng(seed);
  const ch = size / 7, cw = ch * cond;
  ctx.fillStyle = colour;
  ctx.beginPath();
  let cx = x;
  for (const c of text.toUpperCase()) {
    const g = G[c] || G[' '];
    for (let row = 0; row < 7; row++) {
      for (let col = 0; col < g[row].length; col++) {
        if (g[row][col] !== '#') continue;
        const j = ch * 0.05;
        ctx.rect(cx + col * cw - (r() * j), y + row * ch - (r() * j), cw + r() * j * 2 + 0.6, ch + r() * j * 2 + 0.6);
      }
    }
    cx += (g[0].length + 1) * cw;
  }
  ctx.fill('nonzero');
}

// Two-ink, misregistered headline on its own canvas, for menus.
// opts: { size, inks: ['pink','teal'] | ['key'], shift: px, pad, scale, cond }
export function headline(text, opts = {}) {
  const P = palette();
  const size = opts.size || 64, scale = opts.scale || 2, cond = opts.cond || 0.82;
  const shift = opts.shift ?? Math.max(2, size * 0.05);
  const pad = opts.pad ?? Math.ceil(shift + 4);
  const w = measure(text, size, cond) + pad * 2, h = size + pad * 2;
  const c = makeCanvas(w * scale, h * scale);
  c.style.width = w + 'px'; c.style.height = h + 'px';
  c.className = 'lettering';
  c.setAttribute('role', 'img');
  c.setAttribute('aria-label', text);
  const ctx = c.getContext('2d');
  ctx.scale(scale, scale);
  const seed = hashStr(text);
  const inks = opts.inks || ['pink', 'teal'];
  ctx.globalCompositeOperation = 'multiply';
  inks.forEach((ink, i) => {
    const col = P[ink] || ink;
    const dx = inks.length > 1 ? (i === 0 ? -shift / 2 : shift / 2) : 0;
    const dy = inks.length > 1 ? (i === 0 ? -shift / 3 : shift / 3) : 0;
    drawLetters(ctx, text, pad + dx, pad + dy, size, col, seed + i * 17, cond);
  });
  speckle(ctx, w, h, seed);
  return c;
}

// Knock tiny holes out of the ink, like a worn screen.
export function speckle(ctx, w, h, seed, density = 1) {
  const r = rng(seed ^ 0x5bd1e995);
  ctx.save();
  ctx.globalCompositeOperation = 'destination-out';
  const n = Math.floor(w * h / 90 * density);
  for (let i = 0; i < n; i++) {
    ctx.fillStyle = `rgba(0,0,0,${0.35 + r() * 0.6})`;
    ctx.fillRect(r() * w, r() * h, 0.6 + r() * 1.1, 0.6 + r() * 1.1);
  }
  ctx.restore();
}
