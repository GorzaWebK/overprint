// Shared numbers. Everything in the simulation is measured in tiles and seconds,
// and the page is always 32 x 18 tiles (16:9). The renderer turns tiles into pixels.

export const COLS = 32;
export const ROWS = 18;
export const TILE = 30;               // logical pixels per tile
export const VIEW_W = COLS * TILE;    // 960
export const VIEW_H = ROWS * TILE;    // 540
export const DT = 1 / 60;             // fixed physics step

// Movement. Tuned so a standing jump clears 3 tiles up and a running jump
// crosses a 4-tile gap, with coyote time and jump buffering to stay forgiving.
export const PHYS = {
  w: 0.66,
  h: 0.78,
  run: 6.2,
  accel: 70,
  decel: 85,
  airAccel: 48,
  airDecel: 34,
  wetAccel: 9,
  wetDecel: 1.6,
  gravity: 46,
  jumpV: 17.6,
  jumpCut: 0.45,
  maxFall: 19,
  coyote: 0.1,
  buffer: 0.12,
};

export const SHIFT_TIME = 0.34;       // how long a registration shift slides (sim pauses)
export const WET_TIME = 4;            // wet ink dries this long after it's first touched
export const STAMP_WET_TIME = 3;      // freshly stamped ink stays wet this long
export const CRUMBLE_TIME = 0.5;      // halftone crumbles after being stood on this long
export const REFORM_TIME = 4;         // and reforms after this long

export const CHARS = ['pinky', 'teal'];
export const INK_OF = { pinky: 'pink', teal: 'teal' };
