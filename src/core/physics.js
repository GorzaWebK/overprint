// Fixed-step platformer physics for one ink blot against a tile grid.
// Pure: it only sees the grid through q.cell(cx, cy) -> 0 empty, 1 solid, 2 one-way,
// and q.wet(body) -> true when standing on slippery ink. The game and the solver
// both run this exact code, so the solver's answers hold in the real game.

import { PHYS } from './constants.js';

const E = 1e-4;

export function makeBody(cx, cy) {
  // Stand in tile (cx, cy): centred, feet on the bottom of the tile.
  return {
    x: cx + 0.5 - PHYS.w / 2, y: cy + 1 - PHYS.h, w: PHYS.w, h: PHYS.h,
    vx: 0, vy: 0, grounded: false, facing: 1,
    coyote: 0, buffer: 0, jumpHeld: false,
  };
}

export function overlapsSolid(b, q) {
  const x0 = Math.floor(b.x + E), x1 = Math.floor(b.x + b.w - E);
  const y0 = Math.floor(b.y + E), y1 = Math.floor(b.y + b.h - E);
  for (let cy = y0; cy <= y1; cy++) for (let cx = x0; cx <= x1; cx++) if (q.cell(cx, cy) === 1) return true;
  return false;
}

function approach(v, target, amount) {
  if (v < target) return Math.min(target, v + amount);
  if (v > target) return Math.max(target, v - amount);
  return v;
}

function moveX(b, dx, q) {
  if (!dx) return;
  b.x += dx;
  const y0 = Math.floor(b.y + E), y1 = Math.floor(b.y + b.h - E);
  if (dx > 0) {
    const cx = Math.floor(b.x + b.w - E);
    for (let cy = y0; cy <= y1; cy++) if (q.cell(cx, cy) === 1) { b.x = cx - b.w; b.vx = 0; return; }
  } else {
    const cx = Math.floor(b.x + E);
    for (let cy = y0; cy <= y1; cy++) if (q.cell(cx, cy) === 1) { b.x = cx + 1; b.vx = 0; return; }
  }
}

function moveY(b, dy, q, ev) {
  if (!dy) return;
  const prevBottom = b.y + b.h;
  b.y += dy;
  const x0 = Math.floor(b.x + E), x1 = Math.floor(b.x + b.w - E);
  if (dy > 0) {
    const cy = Math.floor(b.y + b.h - E);
    for (let cx = x0; cx <= x1; cx++) {
      const t = q.cell(cx, cy);
      if (t === 1 || (t === 2 && prevBottom <= cy + 0.02)) {
        if (b.vy > 6) ev.land = b.vy;
        b.y = cy - b.h; b.vy = 0; return;
      }
    }
  } else {
    const cy = Math.floor(b.y + E);
    for (let cx = x0; cx <= x1; cx++) if (q.cell(cx, cy) === 1) { b.y = cy + 1; b.vy = 0; ev.bump = true; return; }
  }
}

export function isGrounded(b, q) {
  const bottom = b.y + b.h;
  if (Math.abs(bottom - Math.round(bottom)) > 0.01) return false;
  const cy = Math.round(bottom);
  const x0 = Math.floor(b.x + E), x1 = Math.floor(b.x + b.w - E);
  for (let cx = x0; cx <= x1; cx++) { const t = q.cell(cx, cy); if (t === 1 || t === 2) return true; }
  return false;
}

// inp: { left, right, jump, jumpPressed }
export function stepBody(b, inp, q, dt) {
  const P = PHYS, ev = {};
  b.coyote = b.grounded ? P.coyote : Math.max(0, b.coyote - dt);
  b.buffer = inp.jumpPressed ? P.buffer : Math.max(0, b.buffer - dt);
  const dir = (inp.right ? 1 : 0) - (inp.left ? 1 : 0);
  const wet = b.grounded && q.wet ? q.wet(b) : false;
  let acc, dec;
  if (b.grounded) { acc = wet ? P.wetAccel : P.accel; dec = wet ? P.wetDecel : P.decel; }
  else { acc = P.airAccel; dec = P.airDecel; }
  if (dir !== 0) {
    b.facing = dir;
    const reversing = Math.sign(b.vx) === -dir;
    b.vx = approach(b.vx, dir * P.run, (reversing ? acc + dec : acc) * dt);
  } else {
    b.vx = approach(b.vx, 0, dec * dt);
  }
  if (b.buffer > 0 && b.coyote > 0) {
    b.vy = -P.jumpV; b.buffer = 0; b.coyote = 0; b.grounded = false; b.jumpHeld = true; ev.jump = true;
  }
  if (b.jumpHeld && !inp.jump && b.vy < 0) { b.vy *= P.jumpCut; b.jumpHeld = false; }
  if (b.vy >= 0) b.jumpHeld = false;
  b.vy = Math.min(P.maxFall, b.vy + P.gravity * dt);
  moveX(b, b.vx * dt, q);
  moveY(b, b.vy * dt, q, ev);
  const was = b.grounded;
  b.grounded = isGrounded(b, q);
  if (b.grounded && b.vy > 0) b.vy = 0;
  if (b.grounded && !was) ev.landed = true;
  return ev;
}

// After a registration shift a blot might find itself inside fresh ink.
// Pop it up onto the nearest free spot (up to 3 tiles), or sideways one tile.
// Returns true if it's free.
export function unstick(b, q) {
  if (!overlapsSolid(b, q)) return true;
  const ox = b.x, oy = b.y;
  const bottomRow = Math.ceil(b.y + b.h - E);
  for (let k = 1; k <= 3; k++) {
    b.x = ox; b.y = bottomRow - k - b.h;
    if (!overlapsSolid(b, q)) { b.vy = 0; return true; }
  }
  for (const sx of [1, -1]) {
    const cx = Math.floor(ox + b.w / 2) + sx;
    b.x = cx + 0.5 - b.w / 2; b.y = oy;
    if (!overlapsSolid(b, q)) return true;
  }
  b.x = ox; b.y = oy;
  return false;
}
