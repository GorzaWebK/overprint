// Recycled paper, made on the spot: base tone, grain, fibres, flecks, and faint
// roller streaks along the edges where the drum laid down a little stray ink.

import { palette, rng, rgba } from './palette.js';

export function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h));
  return c;
}

export function drawPaper(ctx, w, h, seed = 7, opts = {}) {
  const P = palette();
  const r = rng(seed);
  ctx.save();
  ctx.fillStyle = opts.tint || P.paper;
  ctx.fillRect(0, 0, w, h);
  // grain: per-pixel noise at a coarse resolution, scaled up softly
  const gs = 2;
  const gw = Math.ceil(w / gs), gh = Math.ceil(h / gs);
  const g = makeCanvas(gw, gh);
  const gx = g.getContext('2d');
  const img = gx.createImageData(gw, gh);
  for (let i = 0; i < img.data.length; i += 4) {
    const v = r();
    const d = v < 0.5 ? 0 : 255;
    img.data[i] = img.data[i + 1] = img.data[i + 2] = d;
    img.data[i + 3] = Math.floor(Math.abs(v - 0.5) * 2 * 22);
  }
  gx.putImageData(img, 0, 0);
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(g, 0, 0, w, h);
  // fibres
  const n = Math.floor((w * h) / 2600);
  ctx.lineCap = 'round';
  for (let i = 0; i < n; i++) {
    const x = r() * w, y = r() * h, len = 3 + r() * 12, a = r() * Math.PI * 2, bend = (r() - 0.5) * 6;
    ctx.strokeStyle = r() < 0.7 ? rgba(P.fibre, 0.12 + r() * 0.12) : 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 0.5 + r() * 0.7;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + Math.cos(a) * len / 2 + bend, y + Math.sin(a) * len / 2 - bend, x + Math.cos(a) * len, y + Math.sin(a) * len);
    ctx.stroke();
  }
  // flecks from the recycling
  for (let i = 0; i < n / 6; i++) {
    ctx.fillStyle = rgba('#6b6150', 0.15 + r() * 0.3);
    ctx.beginPath();
    ctx.arc(r() * w, r() * h, 0.4 + r() * 0.9, 0, Math.PI * 2);
    ctx.fill();
  }
  // soft darkening towards the edges, like a well-thumbed copy
  const grad = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.35, w / 2, h / 2, Math.max(w, h) * 0.75);
  grad.addColorStop(0, 'rgba(0,0,0,0)');
  grad.addColorStop(1, 'rgba(90,70,40,0.10)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);
  if (opts.streaks !== false) drawRollerStreaks(ctx, w, h, r);
  ctx.restore();
}

// Faint horizontal drags of ink near the top and bottom edges.
export function drawRollerStreaks(ctx, w, h, r) {
  const P = palette();
  ctx.save();
  ctx.globalCompositeOperation = 'multiply';
  for (const [col, y0, dir] of [[P.pink, 0, 1], [P.teal, h, -1]]) {
    for (let i = 0; i < 14; i++) {
      const y = y0 + dir * (r() * h * 0.05);
      const x = r() * w * 0.9, len = w * (0.05 + r() * 0.35);
      ctx.fillStyle = rgba(col, 0.04 + r() * 0.08);
      ctx.fillRect(x, y, len, 0.6 + r() * 1.8);
    }
  }
  ctx.restore();
}

let paperURLCache = null;
// A paper texture as a data URL, for the CSS of the menu pages.
export function paperDataURL() {
  if (paperURLCache) return paperURLCache;
  const c = makeCanvas(560, 315);
  drawPaper(c.getContext('2d'), 560, 315, 31, { streaks: false });
  paperURLCache = c.toDataURL('image/png');
  return paperURLCache;
}
export function clearPaperCache() { paperURLCache = null; }
