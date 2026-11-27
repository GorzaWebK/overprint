// Printing the plates: each ink layer is drawn once to its own canvas (with
// halftone shading, ragged edges and speckle), then laid onto the page every
// frame with a multiply blend, a touch off-register.

import { TILE } from '../core/constants.js';
import { K_INK, K_HALF, K_WET } from '../core/level.js';
import { palette, rng, rgba } from './palette.js';
import { makeCanvas } from './paper.js';

// Ragged block of ink covering one tile, with exposed edges roughened.
function inkTile(ctx, x, y, s, r, exposed) {
  ctx.fillRect(x - 0.3, y - 0.3, s + 0.6, s + 0.6);
  const step = 3;
  for (const side of ['t', 'b', 'l', 'r']) {
    if (!exposed[side]) continue;
    for (let i = 0; i < s; i += step) {
      const d = (r() - 0.45) * 1.8;
      if (d > 0) {
        if (side === 't') ctx.fillRect(x + i, y - d, step, d);
        if (side === 'b') ctx.fillRect(x + i, y + s, step, d);
        if (side === 'l') ctx.fillRect(x - d, y + i, d, step);
        if (side === 'r') ctx.fillRect(x + s, y + i, d, step);
      } else {
        ctx.clearRect(side === 'l' ? x : side === 'r' ? x + s + d : x + i, side === 't' ? y : side === 'b' ? y + s + d : y + i,
          side === 't' || side === 'b' ? step : -d, side === 't' || side === 'b' ? -d : step);
      }
    }
  }
}

// Halftone body: a solid lip on top surfaces, dots fading lighter below.
// Dots sit on one grid for the whole page, so neighbouring tiles join seamlessly.
function halftoneBody(ctx, x, y, s, depth) {
  const cell = 4.2;
  ctx.save();
  ctx.globalCompositeOperation = 'destination-out';
  ctx.beginPath();
  ctx.rect(x - 0.3, y - 0.3, s + 0.6, s + 0.6);
  ctx.clip();
  ctx.beginPath();
  const r0 = Math.floor(y / cell), r1 = Math.ceil((y + s) / cell);
  for (let row = r0; row <= r1; row++) {
    const cy = row * cell + cell / 2;
    const gy = depth * s + (cy - y);
    const lightness = Math.min(0.9, Math.max(0, (gy - 7) / (s * 2.2)));
    if (lightness <= 0.02) continue;
    const rad = cell * 0.62 * Math.sqrt(lightness);
    const off = (row & 1) ? cell / 2 : 0;
    const c0 = Math.floor((x - off) / cell) - 1, c1 = Math.ceil((x + s - off) / cell);
    for (let col = c0; col <= c1; col++) {
      const cx = col * cell + off + cell / 2;
      ctx.moveTo(cx + rad, cy);
      ctx.arc(cx, cy, rad, 0, Math.PI * 2);
    }
  }
  ctx.fill();
  ctx.restore();
}

function crumbleDots(ctx, x, y, s, colour, r) {
  ctx.fillStyle = colour;
  const cell = s / 4;
  for (let yy = 0; yy < 4; yy++) for (let xx = 0; xx < 4; xx++) {
    const big = yy === 0 ? 0.48 : 0.4 - yy * 0.04;
    ctx.beginPath();
    ctx.arc(x + (xx + 0.5 + (yy % 2) * 0.25) * cell, y + (yy + 0.5) * cell, cell * big * (0.9 + r() * 0.2), 0, Math.PI * 2);
    ctx.fill();
  }
}

function pattern(ctx, x, y, s, kind) {
  ctx.save();
  ctx.globalCompositeOperation = 'destination-out';
  ctx.fillStyle = 'rgba(0,0,0,0.85)';
  if (kind === 'dots') {
    for (let yy = 3; yy < s; yy += 7.5) for (let xx = 3 + (Math.round(yy) % 2) * 3.5; xx < s; xx += 7.5) {
      ctx.beginPath(); ctx.arc(x + xx, y + yy, 1.7, 0, Math.PI * 2); ctx.fill();
    }
  } else {
    ctx.beginPath();
    ctx.rect(x, y, s, s);
    ctx.clip();
    ctx.lineWidth = 2;
    ctx.strokeStyle = 'rgba(0,0,0,0.85)';
    for (let k = -s; k < s * 2; k += 7) {
      ctx.beginPath(); ctx.moveTo(x + k, y); ctx.lineTo(x + k + s, y + s); ctx.stroke();
    }
  }
  ctx.restore();
}

// Render one plate (plate-local tile kinds) printed in `colour` ('pink'|'teal' slot).
// gone: Float32Array of crumbled halftone; patternKind: 'dots' | 'stripes' | null
export function renderPlate(level, kinds, gone, colourSlot, scale, seed, gridX, gridY, pageW, pageH) {
  const P = palette();
  const col = P[colourSlot];
  const c = makeCanvas(pageW * scale, pageH * scale);
  const ctx = c.getContext('2d');
  ctx.scale(scale, scale);
  const r = rng(seed);
  const { w, h } = level;
  const at = (x, y) => (x < 0 || y < 0 || x >= w || y >= h) ? 0 : kinds[y * w + x];
  const isOn = (x, y) => { const k = at(x, y); return k && !(k === K_HALF && gone && gone[y * w + x] > 0); };
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const k = at(x, y);
    if (!k) continue;
    const px = gridX + x * TILE, py = gridY + y * TILE;
    if (k === K_HALF) {
      if (gone && gone[y * w + x] > 0) continue;
      crumbleDots(ctx, px, py, TILE, col, r);
      continue;
    }
    ctx.fillStyle = col;
    inkTile(ctx, px, py, TILE, r, { t: !isOn(x, y - 1), b: !isOn(x, y + 1), l: !isOn(x - 1, y), r: !isOn(x + 1, y) });
  }
  // second pass: halftone fades and wet gloss, after every block is down
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const k = at(x, y);
    if (!k || k === K_HALF) continue;
    const px = gridX + x * TILE, py = gridY + y * TILE;
    let depth = 0;
    while (depth < 6 && at(x, y - depth - 1) && at(x, y - depth - 1) !== K_HALF) depth++;
    halftoneBody(ctx, px, py, TILE, depth);
    ctx.fillStyle = col;
    if (k === K_WET) wetGloss(ctx, px, py, TILE, r, !isOn(x, y + 1));
  }
  // speckle and a few dropouts
  ctx.save();
  ctx.globalCompositeOperation = 'destination-out';
  const n = Math.floor(w * h * 3);
  for (let i = 0; i < n; i++) {
    ctx.fillStyle = `rgba(0,0,0,${0.3 + r() * 0.6})`;
    ctx.fillRect(gridX + r() * w * TILE, gridY + r() * h * TILE, 0.7 + r() * 1.3, 0.7 + r() * 1.3);
  }
  ctx.restore();
  if (P.pattern) {
    const kind = colourSlot === 'pink' ? 'dots' : 'stripes';
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      if (at(x, y) && at(x, y) !== K_HALF) pattern(ctx, gridX + x * TILE, gridY + y * TILE, TILE, kind);
    }
  }
  return c;
}

function wetGloss(ctx, x, y, s, r, drip) {
  ctx.save();
  ctx.globalCompositeOperation = 'destination-out';
  ctx.fillStyle = 'rgba(0,0,0,0.75)';
  ctx.fillRect(x + 4 + r() * 4, y + 4, 9 + r() * 6, 2);
  ctx.fillRect(x + 16 + r() * 4, y + 9, 5, 1.5);
  ctx.restore();
  if (drip) {
    const dx = x + 6 + r() * (s - 12);
    ctx.beginPath();
    ctx.ellipse(dx, y + s + 3, 2.2, 4 + r() * 3, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}

// The black key plate: frame, floors, ledges and folds.
export function renderKey(level, scale, seed, gridX, gridY, pageW, pageH) {
  const P = palette();
  const c = makeCanvas(pageW * scale, pageH * scale);
  const ctx = c.getContext('2d');
  ctx.scale(scale, scale);
  const r = rng(seed);
  const { w, h } = level;
  const at = (x, y) => (x < 0 || y < 0 || x >= w || y >= h) ? 1 : level.key[y * w + x];
  ctx.fillStyle = P.key;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (at(x, y) !== 1) continue;
    const px = gridX + x * TILE, py = gridY + y * TILE;
    inkTile(ctx, px, py, TILE, r, {
      t: at(x, y - 1) !== 1, b: at(x, y + 1) !== 1, l: at(x - 1, y) !== 1, r: at(x + 1, y) !== 1,
    });
  }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (at(x, y) !== 1) continue;
    const px = gridX + x * TILE, py = gridY + y * TILE;
    // distance to the nearest open cell: solid near surfaces, halftone deeper in
    let d = 9;
    for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) {
      const xx = x + dx, yy = y + dy;
      if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue;
      if (level.key[yy * w + xx] !== 1) d = Math.min(d, Math.max(Math.abs(dx), Math.abs(dy)));
    }
    if (d >= 2) halftoneBody(ctx, px, py, TILE, d - 1.2);
  }
  // the inner edge of the frame gets a thin printed rule, like a page border
  // folds: one-way paper creases
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (at(x, y) !== 2) continue;
    const px = gridX + x * TILE, py = gridY + y * TILE;
    ctx.fillStyle = P.key;
    ctx.fillRect(px, py, TILE, 3);
    ctx.fillStyle = rgba(P.key, 0.18);
    ctx.beginPath(); ctx.moveTo(px, py + 3); ctx.lineTo(px + TILE, py + 3); ctx.lineTo(px + TILE, py + 12); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = P.key; ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.moveTo(px + 9, py + 12); ctx.lineTo(px + 15, py + 7); ctx.lineTo(px + 21, py + 12); ctx.stroke();
  }
  // worn speckle in the black too
  ctx.save();
  ctx.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < w * h * 2; i++) {
    ctx.fillStyle = `rgba(0,0,0,${0.2 + r() * 0.5})`;
    ctx.fillRect(gridX + r() * w * TILE, gridY + r() * h * TILE, 0.6 + r(), 0.6 + r());
  }
  ctx.restore();
  return c;
}
