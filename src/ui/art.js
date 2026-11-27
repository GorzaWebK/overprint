// Cover art and little printed diagrams, all drawn in code.

import { palette, rng, rgba } from '../render/palette.js';
import { makeCanvas } from '../render/paper.js';
import { speckle, drawLetters } from '../render/letters.js';
import { drawBlot, makeLook } from '../render/blots.js';

function canvas(w, h, scale = 2) {
  const c = makeCanvas(w * scale, h * scale);
  c.style.width = w + 'px'; c.style.height = h + 'px';
  const ctx = c.getContext('2d');
  ctx.scale(scale, scale);
  return { c, ctx };
}

function halftoneDisc(ctx, cx, cy, R, col, cell = 7) {
  ctx.fillStyle = col;
  for (let y = cy - R; y < cy + R; y += cell) {
    for (let x = cx - R + ((Math.round((y - cy) / cell) & 1) ? cell / 2 : 0); x < cx + R; x += cell) {
      const d = Math.hypot(x - cx, y - cy) / R;
      if (d > 1) continue;
      const k = 1 - d * 0.75;
      ctx.beginPath(); ctx.arc(x, y, cell * 0.55 * k, 0, Math.PI * 2); ctx.fill();
    }
  }
}

// Two blots meeting on a purple step, with halftone suns behind.
export function coverArt() {
  const P = palette();
  const W = 460, H = 380;
  const { c, ctx } = canvas(W, H);
  ctx.globalCompositeOperation = 'multiply';
  halftoneDisc(ctx, 250, 160, 150, P.pink, 8);
  halftoneDisc(ctx, 268, 172, 128, P.teal, 9);
  // the two plates, slightly off-register, overlapping into purple
  ctx.fillStyle = P.pink; ctx.fillRect(40, 268, 270, 34);
  ctx.fillStyle = P.teal; ctx.fillRect(190, 274, 250, 34);
  ctx.fillStyle = P.key; ctx.fillRect(18, 330, 430, 26);
  // halftone body under the slabs
  ctx.fillStyle = rgba(P.pink, 0.9);
  for (let y = 306; y < 326; y += 5) for (let x = 42; x < 308; x += 5) { ctx.beginPath(); ctx.arc(x, y, 1.9 * (1 - (y - 306) / 26), 0, 7); ctx.fill(); }
  ctx.fillStyle = rgba(P.teal, 0.9);
  for (let y = 312; y < 330; y += 5) for (let x = 192; x < 438; x += 5) { ctx.beginPath(); ctx.arc(x + 2, y, 1.9 * (1 - (y - 312) / 24), 0, 7); ctx.fill(); }
  ctx.globalCompositeOperation = 'source-over';
  const big = (who, x, facing, lookMods) => {
    const look = Object.assign(makeLook(), lookMods);
    const b = { x: 0, y: 0, w: 0.66, h: 0.78, vx: 0, vy: 0, grounded: true, facing };
    ctx.save();
    ctx.translate(x, 268);
    ctx.scale(3.6, 3.6);
    b.x = -0.33; b.y = -0.78;
    drawBlot(ctx, who, b, look, 0, 0);
    ctx.restore();
  };
  big('pinky', 175, 1, { sx: 1.04, sy: 0.98, walk: 0.5 });
  big('teal', 300, -1, { sx: 0.97, sy: 1.04, walk: 1.5 });
  // registration marks in the corners of the art
  ctx.strokeStyle = P.key; ctx.lineWidth = 1.2;
  for (const [x, y] of [[22, 22], [W - 22, 22]]) {
    ctx.beginPath(); ctx.arc(x, y, 7, 0, 7); ctx.moveTo(x - 12, y); ctx.lineTo(x + 12, y); ctx.moveTo(x, y - 12); ctx.lineTo(x, y + 12); ctx.stroke();
  }
  speckle(ctx, W, H, 77, 0.6);
  return c;
}

// Small diagram of the ink rule for the "how to read" page.
export function inkRuleDiagram() {
  const P = palette();
  const W = 400, H = 210;
  const { c, ctx } = canvas(W, H);
  const cols = [
    { label: 'PAPER', ink: [] , p: '✕', t: '✕' },
    { label: 'PINK', ink: ['pink'], p: '✓', t: '✕' },
    { label: 'TEAL', ink: ['teal'], p: '✕', t: '✓' },
    { label: 'PURPLE', ink: ['pink', 'teal'], p: '✓', t: '✓' },
    { label: 'BLACK', ink: ['key'], p: '✓', t: '✓' },
  ];
  ctx.font = 'bold 12px "Courier New", Cousine, monospace';
  ctx.textAlign = 'center';
  cols.forEach((col, i) => {
    const x = 20 + i * 76;
    ctx.globalCompositeOperation = 'multiply';
    for (const ink of col.ink) { ctx.fillStyle = P[ink]; ctx.fillRect(x + (ink === 'teal' ? 3 : 0), 30 + (ink === 'teal' ? 2 : 0), 56, 40); }
    ctx.globalCompositeOperation = 'source-over';
    ctx.strokeStyle = P.key; ctx.lineWidth = 1; ctx.setLineDash(col.ink.length ? [] : [3, 3]);
    ctx.strokeRect(x, 30, 56, 40); ctx.setLineDash([]);
    ctx.fillStyle = P.key;
    ctx.fillText(col.label, x + 28, 20);
    ctx.font = 'bold 20px "Courier New", Cousine, monospace';
    ctx.fillText(col.p, x + 28, 120);
    ctx.fillText(col.t, x + 28, 178);
    ctx.font = 'bold 12px "Courier New", Cousine, monospace';
  });
  ctx.textAlign = 'left';
  ctx.globalCompositeOperation = 'multiply';
  ctx.fillStyle = P.pink; ctx.beginPath(); ctx.arc(8, 112, 6, 0, 7); ctx.fill();
  ctx.fillStyle = P.teal; ctx.beginPath(); ctx.arc(8, 170, 6, 0, 7); ctx.fill();
  ctx.globalCompositeOperation = 'source-over';
  ctx.fillStyle = P.key;
  ctx.fillText('Pinky can stand on it?', 20, 92);
  ctx.fillText('Teal can stand on it?', 20, 150);
  speckle(ctx, W, H, 5, 0.3);
  return c;
}

export function sealMark(text) {
  const P = palette();
  const { c, ctx } = canvas(140, 40);
  ctx.globalCompositeOperation = 'multiply';
  drawLetters(ctx, text, 4, 6, 26, P.pink, 9);
  drawLetters(ctx, text, 7, 8, 26, P.teal, 10);
  return c;
}

export { canvas, halftoneDisc, rng };
