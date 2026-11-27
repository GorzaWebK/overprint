// The core ink rule, kept tiny and pure so it can be tested on its own.
//
//   bare paper   -> nobody can stand on it
//   pink ink     -> solid for Pinky only (Teal falls straight through)
//   teal ink     -> solid for Teal only (Pinky falls straight through)
//   purple       -> pink and teal printed on top of each other: solid for both
//   black (key)  -> the key plate: frame, floor and fixed ledges, solid for everyone
//
// Purple needs no special case: it simply has both inks in it.

import { INK_OF } from './constants.js';

export function inkOf(who) {
  const ink = INK_OF[who];
  if (!ink) throw new Error(`Unknown character "${who}"`);
  return ink;
}

// cell: { key, pink, teal } booleans
export function isSolidFor(who, cell) {
  if (cell.key) return true;
  return inkOf(who) === 'pink' ? !!cell.pink : !!cell.teal;
}

export function cellName(cell) {
  if (cell.key) return 'key';
  if (cell.pink && cell.teal) return 'purple';
  if (cell.pink) return 'pink';
  if (cell.teal) return 'teal';
  return 'paper';
}

export function otherInk(ink) {
  return ink === 'pink' ? 'teal' : 'pink';
}
