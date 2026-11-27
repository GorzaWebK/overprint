// Two spot inks plus black, on recycled paper. That's the whole palette.
// The overlap colour is never picked by hand: it's what multiply gives.

export const PAGE_W = 1120, PAGE_H = 630;   // the whole printed sheet (16:9)
export const GRID_X = 80, GRID_Y = 45;      // where the 32x18 play area sits on it

const NORMAL = {
  name: 'normal',
  paper: '#f1ece0', paperDark: '#d9d1bf', fibre: '#b8ad96',
  pink: '#f2589e', teal: '#4aa8b3', key: '#24211f',
  pattern: false,
};

// For colour-blind players: a yellow / blue pair that stays apart for every
// common kind of colour blindness, plus a pattern in each ink.
const SAFE = {
  name: 'safe',
  paper: '#f1ece0', paperDark: '#d9d1bf', fibre: '#b8ad96',
  pink: '#f0b81c', teal: '#2f6fd6', key: '#24211f',
  pattern: true,
};

let current = NORMAL;
export function palette() { return current; }
export function setColourSafe(on) { current = on ? SAFE : NORMAL; }

export function hexToRgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function multiply(a, b) {
  const A = hexToRgb(a), B = hexToRgb(b);
  return '#' + A.map((v, i) => Math.round((v * B[i]) / 255).toString(16).padStart(2, '0')).join('');
}

export function rgba(hex, a) {
  const [r, g, b] = hexToRgb(hex);
  return `rgba(${r},${g},${b},${a})`;
}

// Small seeded random number generator so the print looks the same every time.
export function rng(seed) {
  let s = (seed >>> 0) || 1;
  return () => {
    s ^= s << 13; s >>>= 0;
    s ^= s >>> 17;
    s ^= s << 5; s >>>= 0;
    return s / 4294967296;
  };
}

export function hashStr(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
