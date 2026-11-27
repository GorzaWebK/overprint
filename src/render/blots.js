// Pinky and Teal: little ink blots with stubby legs. They squash and stretch,
// blink, and leave footprints that fade.

import { TILE } from '../core/constants.js';
import { palette, rgba } from './palette.js';

export function makeLook() {
  return { sx: 1, sy: 1, blink: 2 + Math.random() * 3, blinkT: 0, walk: 0, lastStep: 0, wob: Math.random() * 10 };
}

// Advance the look of a blot (visual only).
export function animate(look, b, dt, events) {
  // target squash from speed
  let tx = 1, ty = 1;
  if (!b.grounded) {
    const s = Math.min(1, Math.abs(b.vy) / 18);
    ty = 1 + s * 0.22; tx = 1 - s * 0.14;
  }
  look.sx += (tx - look.sx) * Math.min(1, dt * 14);
  look.sy += (ty - look.sy) * Math.min(1, dt * 14);
  if (events.land) { look.sx = 1.32; look.sy = 0.7; }
  if (events.jump) { look.sx = 0.78; look.sy = 1.25; }
  look.blink -= dt;
  if (look.blink <= 0) { look.blinkT = 0.13; look.blink = 2.5 + Math.random() * 3.5; }
  look.blinkT = Math.max(0, look.blinkT - dt);
  if (b.grounded && Math.abs(b.vx) > 0.4) look.walk += dt * Math.abs(b.vx) * 2.2;
  else look.walk *= 0.85;
  look.wob += dt;
}

// Ink body path: a wobbly round blob.
function blobPath(ctx, cx, cy, rx, ry, t, seed) {
  ctx.beginPath();
  const n = 14;
  for (let i = 0; i <= n; i++) {
    const a = (i / n) * Math.PI * 2;
    const k = 1 + Math.sin(a * 3 + seed) * 0.05 + Math.sin(a * 5 + t * 2.3 + seed) * 0.03;
    const x = cx + Math.cos(a) * rx * k, y = cy + Math.sin(a) * ry * k;
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  ctx.closePath();
}

// Draw at page pixel coords. b is the physics body (tiles).
export function drawBlot(ctx, who, b, look, gx, gy, opts = {}) {
  const P = palette();
  const col = who === 'pinky' ? P.pink : P.teal;
  const cx = gx + (b.x + b.w / 2) * TILE;
  const footY = gy + (b.y + b.h) * TILE;
  const R = b.w * TILE * 0.7;
  const rx = R * look.sx, ry = R * 0.92 * look.sy;
  const cy = footY - ry - 4;
  const seed = who === 'pinky' ? 1.3 : 4.1;
  ctx.save();
  if (opts.alpha != null) ctx.globalAlpha = opts.alpha;
  // legs (key ink)
  ctx.strokeStyle = P.key;
  ctx.lineWidth = 3.2;
  ctx.lineCap = 'round';
  const ph = Math.sin(look.walk * Math.PI);
  const air = !b.grounded;
  for (const side of [-1, 1]) {
    const lx = cx + side * rx * 0.42;
    const lift = air ? -1.5 : Math.max(0, side * ph) * 3.5;
    ctx.beginPath();
    ctx.moveTo(lx, cy + ry * 0.7);
    ctx.lineTo(lx + side * (air ? 1.5 : 0.5) + (b.facing * ph * side * 1.2), footY - 0.5 - lift);
    ctx.stroke();
  }
  // body in ink, multiplied over whatever it stands in front of
  ctx.globalCompositeOperation = 'multiply';
  ctx.fillStyle = col;
  blobPath(ctx, cx, cy, rx, ry, look.wob, seed);
  ctx.fill();
  // halftone shadow on the lower body
  ctx.save();
  ctx.clip();
  ctx.fillStyle = rgba(P.key, 0.22);
  for (let yy = cy + ry * 0.2; yy < cy + ry * 1.1; yy += 3.4) {
    for (let xx = cx - rx; xx < cx + rx; xx += 3.4) {
      const k = (yy - (cy + ry * 0.2)) / (ry * 0.9);
      ctx.beginPath(); ctx.arc(xx + ((yy | 0) % 2) * 1.7, yy, 1.5 * k, 0, Math.PI * 2); ctx.fill();
    }
  }
  ctx.restore();
  ctx.globalCompositeOperation = 'source-over';
  // a paper-coloured shine knocked out of the ink
  ctx.fillStyle = rgba(P.paper, 0.75);
  ctx.beginPath();
  ctx.ellipse(cx - rx * 0.38, cy - ry * 0.42, rx * 0.17, ry * 0.11, -0.6, 0, Math.PI * 2);
  ctx.fill();
  // eyes
  const ex = cx + b.facing * rx * 0.22;
  const ey = cy - ry * 0.12;
  ctx.fillStyle = P.key;
  for (const s of [-1, 1]) {
    const x = ex + s * rx * 0.24;
    if (look.blinkT > 0) ctx.fillRect(x - 2.6, ey, 5.2, 1.8);
    else { ctx.beginPath(); ctx.ellipse(x, ey, 2.3, 3.4, 0, 0, Math.PI * 2); ctx.fill(); }
  }
  ctx.restore();
}

// A little "you're this one" tab above the controlled blot in one-player mode.
export function drawActiveTab(ctx, b, gx, gy, t) {
  const P = palette();
  const cx = gx + (b.x + b.w / 2) * TILE;
  const top = gy + b.y * TILE - 16 + Math.sin(t * 5) * 1.5;
  ctx.save();
  ctx.fillStyle = P.key;
  ctx.beginPath();
  ctx.moveTo(cx - 6, top - 7); ctx.lineTo(cx + 6, top - 7); ctx.lineTo(cx, top); ctx.closePath();
  ctx.fill();
  ctx.restore();
}

// Footprints: tiny ink dabs that fade.
export class Footprints {
  constructor() { this.list = []; }
  add(x, y, col, side) { this.list.push({ x, y, col, side, t: 2.6 }); if (this.list.length > 120) this.list.shift(); }
  update(dt) { for (const f of this.list) f.t -= dt; this.list = this.list.filter((f) => f.t > 0); }
  draw(ctx) {
    ctx.save();
    ctx.globalCompositeOperation = 'multiply';
    for (const f of this.list) {
      ctx.fillStyle = rgba(f.col, Math.min(0.55, f.t / 2.6 * 0.55));
      ctx.beginPath();
      ctx.ellipse(f.x, f.y - 1, 2.6, 1.3, f.side * 0.2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}
