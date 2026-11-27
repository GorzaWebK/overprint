// Draws a page being played: paper, the black key plate, the two ink plates
// (multiplied, slightly off-register), parts, blots, effects and the print-mark HUD.

import { TILE, SHIFT_TIME, CHARS, INK_OF } from '../core/constants.js';
import { palette, rgba, rng, hashStr, PAGE_W, PAGE_H, GRID_X, GRID_Y } from './palette.js';
import { makeCanvas, drawPaper } from './paper.js';
import { renderPlate, renderKey } from './inkplates.js';
import { drawLetters, measure } from './letters.js';
import { makeLook, animate, drawBlot, drawActiveTab, Footprints } from './blots.js';

const ease = (t) => { const c = 1.5; t = Math.min(1, Math.max(0, t)); return 1 + (c + 1) * (t - 1) ** 3 + c * (t - 1) ** 2; };
const MONO = '"Courier New", Cousine, "Liberation Mono", ui-monospace, monospace';

export class PageView {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.scale = 1;
    this.game = null;
    this.paper = null;
    this.looks = {};
    this.prints = new Footprints();
    this.fx = [];
    this.misreg = { pink: { x: 0, y: 0 }, teal: { x: 0, y: 0 } };
    this.t = 0;
    this.hints = [];
    this.active = null;
    this.turnSnap = null;
  }

  resize(cssW, cssH, dpr) {
    const s = Math.min(2.5, (cssW / PAGE_W) * dpr);
    const w = Math.round(PAGE_W * s), h = Math.round(PAGE_H * s);
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w; this.canvas.height = h;
      this.scale = s;
      this.paper = null;
      this.invalidate();
    }
  }

  setGame(game) {
    this.game = game;
    this.looks = { pinky: makeLook(), teal: makeLook() };
    this.prints = new Footprints();
    this.fx = [];
    const r = rng(hashStr(game.L.id));
    // each plate sits a pixel or two off, differently on every page
    this.misreg = {
      pink: { x: (r() - 0.5) * 3, y: (r() - 0.5) * 2.4, p: r() * 6 },
      teal: { x: (r() - 0.5) * 3, y: (r() - 0.5) * 2.4, p: r() * 6 },
    };
    this.invalidate();
  }

  invalidate() { this.keyCanvas = null; this.plates = null; this.paper = null; }

  ensure() {
    const s = this.scale;
    if (!this.paper) {
      this.paper = makeCanvas(PAGE_W * s, PAGE_H * s);
      const pc = this.paper.getContext('2d');
      pc.scale(s, s);
      drawPaper(pc, PAGE_W, PAGE_H, this.game ? hashStr(this.game.L.id) : 3);
      if (this.game) this.drawShowThrough(pc, this.game.L);
      this.drawStaticMarks(pc);
    }
    if (!this.game) return;
    const L = this.game.L, W = this.game.world;
    if (!this.keyCanvas) this.keyCanvas = renderKey(L, s, hashStr(L.id) ^ 99, GRID_X, GRID_Y, PAGE_W, PAGE_H);
    if (!this.plates || this.plates.turned !== W.turned) {
      this.plates = {
        turned: W.turned,
        pink: renderPlate(L, L.pink, W.gone.pink, W.turned ? 'teal' : 'pink', s, hashStr(L.id) ^ 1, GRID_X, GRID_Y, PAGE_W, PAGE_H),
        teal: renderPlate(L, L.teal, W.gone.teal, W.turned ? 'pink' : 'teal', s, hashStr(L.id) ^ 2, GRID_X, GRID_Y, PAGE_W, PAGE_H),
      };
    }
  }

  refreshPlate(plate) {
    if (!this.plates || !this.game) return;
    const L = this.game.L, W = this.game.world;
    const slot = W.turned ? (plate === 'pink' ? 'teal' : 'pink') : plate;
    this.plates[plate] = renderPlate(L, L[plate], W.gone[plate], slot, this.scale, hashStr(L.id) ^ (plate === 'pink' ? 1 : 2), GRID_X, GRID_Y, PAGE_W, PAGE_H);
  }

  // Faint, mirrored print from the other side of the sheet showing through,
  // like any well-thumbed photocopied zine. Grey only, so it never looks like ink you can stand on.
  drawShowThrough(ctx, L) {
    const r = rng(hashStr(L.id) ^ 0x77);
    ctx.save();
    ctx.translate(PAGE_W, 0);
    ctx.scale(-1, 1);
    const col = 'rgba(70,60,50,0.035)';
    const word = (L.title || 'OVERPRINT').toUpperCase().slice(0, 14);
    const size = 64;
    const w = measure(word, size);
    drawLetters(ctx, word, 120 + r() * Math.max(10, 700 - w), 90 + r() * 60, size, col, 5);
    // columns of 'body text'
    ctx.fillStyle = col;
    const cols = [[150 + r() * 80, 260], [560 + r() * 120, 230]];
    for (const [x0, y0] of cols) {
      for (let i = 0; i < 9; i++) {
        let x = x0;
        const y = y0 + i * 15;
        const end = x0 + 230 - (i === 8 ? 120 : r() * 30);
        while (x < end) { const ww = 8 + r() * 30; ctx.fillRect(x, y, Math.min(ww, end - x), 6); x += ww + 6; }
      }
    }
    ctx.restore();
  }

  // Crop marks, colour bars and the folio: printed once onto the paper.
  drawStaticMarks(ctx) {
    const P = palette();
    ctx.save();
    ctx.strokeStyle = P.key; ctx.lineWidth = 0.8;
    const m = 14;
    for (const [x, y, sx, sy] of [[GRID_X, GRID_Y, -1, -1], [GRID_X + 960, GRID_Y, 1, -1], [GRID_X, GRID_Y + 540, -1, 1], [GRID_X + 960, GRID_Y + 540, 1, 1]]) {
      ctx.beginPath();
      ctx.moveTo(x + sx * 4, y); ctx.lineTo(x + sx * (4 + m), y);
      ctx.moveTo(x, y + sy * 4); ctx.lineTo(x, y + sy * (4 + m));
      ctx.stroke();
    }
    // colour bars down the right margin
    ctx.globalCompositeOperation = 'multiply';
    const bx = GRID_X + 960 + 26, by = GRID_Y + 400;
    const steps = [1, 0.7, 0.45, 0.2];
    steps.forEach((a, i) => {
      ctx.fillStyle = rgba(P.pink, a); ctx.fillRect(bx, by + i * 16, 12, 14);
      ctx.fillStyle = rgba(P.teal, a); ctx.fillRect(bx + 14, by + i * 16, 12, 14);
    });
    ctx.fillStyle = P.pink; ctx.fillRect(bx, by + 70, 26, 14);
    ctx.fillStyle = P.teal; ctx.fillRect(bx, by + 70, 26, 14);
    ctx.fillStyle = P.key; ctx.fillRect(bx, by + 88, 26, 14);
    ctx.restore();
  }

  // ---- effects ----
  onEvents(events) {
    const P = palette();
    for (const e of events) {
      if (e.type === 'land' && e.hard > 8) {
        const col = e.who === 'pinky' ? P.pink : P.teal;
        for (let i = 0; i < 6; i++) this.fx.push({ k: 'dot', x: GRID_X + e.x * TILE + (Math.random() - 0.5) * 16, y: GRID_Y + e.y * TILE - 2, vx: (Math.random() - 0.5) * 60, vy: -40 - Math.random() * 50, t: 0.5, col, r: 1.5 + Math.random() * 1.5 });
      }
      if (e.type === 'mark') this.fx.push({ k: 'ring', x: GRID_X + e.x * TILE, y: GRID_Y + e.y * TILE, t: 0.6, max: 0.6 });
      if (e.type === 'stamp') {
        this.fx.push({ k: 'stampring', x: GRID_X + (e.x + 0.5) * TILE, y: GRID_Y + (e.y + 0.5) * TILE, t: 0.35, max: 0.35 });
      }
      if (e.type === 'snip') {
        for (let i = 0; i < 14; i++) this.fx.push({ k: 'confetti', x: GRID_X + e.x * TILE, y: GRID_Y + e.y * TILE, vx: (Math.random() - 0.5) * 220, vy: -80 - Math.random() * 140, t: 1.1, a: Math.random() * 6, col: Math.random() < 0.5 ? P.paper : P.key });
        this.fx.push({ k: 'word', text: 'SNIP!', x: GRID_X + e.x * TILE, y: GRID_Y + e.y * TILE - 20, t: 0.9, max: 0.9 });
      }
      if (e.type === 'crumble') {
        const plate = e.plate;
        this.refreshPlate(plate);
        const col = palette()[this.game.world.turned ? (plate === 'pink' ? 'teal' : 'pink') : plate];
        for (let i = 0; i < 10; i++) this.fx.push({ k: 'dot', x: GRID_X + (e.x + Math.random()) * TILE, y: GRID_Y + (e.y + Math.random() * 0.5) * TILE, vx: (Math.random() - 0.5) * 30, vy: Math.random() * 30, t: 0.8, col, r: 2 + Math.random() * 2, g: 300 });
      }
      if (e.type === 'turn') {
        this.turnSnap = this.plates ? { pink: this.plates.pink, teal: this.plates.teal } : null;
      }
      if (e.type === 'done') this.fx.push({ k: 'word', text: 'BOUND!', x: GRID_X + 480, y: GRID_Y + 250, t: 99, max: 99, big: true });
    }
  }

  // ---- the frame ----
  draw(dt, frameEvents = {}) {
    const g = this.game;
    this.t += dt;
    this.ensure();
    const ctx = this.ctx, s = this.scale, P = palette();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(this.paper, 0, 0);
    if (!g) return;
    ctx.setTransform(s, 0, 0, s, 0, 0);
    const W = g.world, L = g.L;

    // crumbled halftone reforming? keep the plate canvases in step
    if (!this._goneSig) this._goneSig = { pink: 0, teal: 0 };
    for (const plate of ['pink', 'teal']) {
      let sig = 0; const gone = W.gone[plate];
      for (let i = 0; i < gone.length; i++) if (gone[i] > 0) sig += i + 1;
      if (sig !== this._goneSig[plate]) { this._goneSig[plate] = sig; this.refreshPlate(plate); }
    }

    // stapled spine and gates/devices on the paper first (under the ink)
    this.drawSpine(ctx, L);

    // the ink plates
    ctx.save();
    ctx.beginPath();
    ctx.rect(GRID_X, GRID_Y, 960, 540);
    ctx.clip();
    ctx.globalCompositeOperation = 'multiply';
    const sh = g.shift;
    const k = sh ? ease(sh.t / SHIFT_TIME) : 1;
    for (const plate of ['teal', 'pink']) {
      const to = W.off[plate];
      const from = sh ? sh.from[plate] : to;
      const ox = (from.x + (to.x - from.x) * k) * TILE;
      const oy = (from.y + (to.y - from.y) * k) * TILE;
      const m = this.misreg[plate];
      const wob = Math.sin(this.t * 0.7 + m.p) * 0.5;
      let img = this.plates[plate];
      let sx = 1;
      if (sh && sh.device && sh.device.type === 'turn' || (sh && sh.undo && sh.from.turned !== W.turned)) {
        const tt = sh.t / SHIFT_TIME;
        sx = Math.abs(Math.cos(tt * Math.PI));
        if (tt < 0.5 && this.turnSnap) img = this.turnSnap[plate];
      }
      ctx.save();
      ctx.globalAlpha = 0.94;
      if (sx !== 1) { ctx.translate(GRID_X + 480, 0); ctx.scale(Math.max(0.02, sx), 1); ctx.translate(-(GRID_X + 480), 0); }
      ctx.drawImage(img, 0, 0, img.width, img.height, ox + m.x + wob, oy + m.y + wob * 0.6, PAGE_W, PAGE_H);
      ctx.restore();
    }
    // stamps (fixed, pressed on top)
    for (const st of W.stampOrder) {
      const col = INK_OF[st.who];
      this.drawStamp(ctx, st.x, st.y, P[col], W.stampWet[col][st.y * W.w + st.x] > 0);
    }
    ctx.restore();

    // black key plate over the inks
    ctx.save();
    ctx.globalCompositeOperation = 'multiply';
    ctx.drawImage(this.keyCanvas, 0, 0, this.keyCanvas.width, this.keyCanvas.height, 0, 0, PAGE_W, PAGE_H);
    ctx.restore();

    this.drawParts(ctx, g);
    this.drawMarks(ctx, g);

    // blots
    this.prints.update(dt);
    this.prints.draw(ctx);
    for (const who of CHARS) {
      const b = g.chars[who];
      const look = this.looks[who];
      animate(look, b, dt, frameEvents[who] || {});
      if (b.grounded && Math.abs(b.vx) > 1) {
        const step = Math.floor(look.walk);
        if (step !== look.lastStep) {
          look.lastStep = step;
          const col = P[INK_OF[who]];
          this.prints.add(GRID_X + (b.x + b.w / 2 + (step % 2 ? 0.16 : -0.16)) * TILE, GRID_Y + (b.y + b.h) * TILE, col, step % 2 ? 1 : -1);
        }
      }
      drawBlot(ctx, who, b, look, GRID_X, GRID_Y, { alpha: b.ghost ? 0.5 : 1 });
    }
    if (this.active && !g.done) drawActiveTab(ctx, g.chars[this.active], GRID_X, GRID_Y, this.t);
    this.drawPrompts(ctx, g);
    this.drawFx(ctx, dt);
    this.drawHud(ctx, g);
  }

  drawStamp(ctx, x, y, col, wet) {
    const px = GRID_X + x * TILE, py = GRID_Y + y * TILE;
    const r = rng(x * 31 + y * 7 + 1);
    ctx.fillStyle = col;
    ctx.fillRect(px + 1, py + 1, TILE - 2, TILE - 2);
    // rubber-stamp texture: a border and a little star
    ctx.save();
    ctx.globalCompositeOperation = 'destination-out';
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = rgba(palette().paper, 0.55);
    ctx.fillRect(px + 4, py + 4, TILE - 8, 2); ctx.fillRect(px + 4, py + TILE - 6, TILE - 8, 2);
    ctx.fillRect(px + 4, py + 4, 2, TILE - 8); ctx.fillRect(px + TILE - 6, py + 4, 2, TILE - 8);
    for (let i = 0; i < 8; i++) ctx.fillRect(px + 2 + r() * (TILE - 4), py + 2 + r() * (TILE - 4), 1.2, 1.2);
    if (wet) { ctx.fillStyle = rgba(palette().paper, 0.8); ctx.fillRect(px + 8, py + 9, 10, 2); }
    ctx.restore();
  }

  drawSpine(ctx, L) {
    const P = palette();
    // find spine columns
    const cols = new Map();
    for (let i = 0; i < L.spine.length; i++) if (L.spine[i]) {
      const x = i % L.w, y = Math.floor(i / L.w);
      if (!cols.has(x)) cols.set(x, [y, y]);
      const c = cols.get(x); c[0] = Math.min(c[0], y); c[1] = Math.max(c[1], y);
    }
    const xs = [...cols.keys()].sort((a, b) => a - b);
    if (!xs.length) return;
    const x0 = xs[0], x1 = xs[xs.length - 1];
    let y0 = 99, y1 = 0;
    for (const [a, b] of cols.values()) { y0 = Math.min(y0, a); y1 = Math.max(y1, b); }
    const left = GRID_X + x0 * TILE, right = GRID_X + (x1 + 1) * TILE;
    const mid = (left + right) / 2;
    const top = GRID_Y + y0 * TILE - 20, bot = GRID_Y + (y1 + 1) * TILE;
    ctx.save();
    // the centre fold: a soft shadow and a dashed crease
    const gr = ctx.createLinearGradient(left, 0, right, 0);
    gr.addColorStop(0, 'rgba(60,40,20,0)'); gr.addColorStop(0.5, 'rgba(60,40,20,0.16)'); gr.addColorStop(1, 'rgba(60,40,20,0)');
    ctx.fillStyle = gr; ctx.fillRect(left, top, right - left, bot - top);
    ctx.strokeStyle = P.key; ctx.lineWidth = 1; ctx.setLineDash([4, 4]);
    ctx.beginPath(); ctx.moveTo(mid, top); ctx.lineTo(mid, bot); ctx.stroke();
    ctx.setLineDash([]);
    // two staples
    for (const yy of [top + 14, top + (bot - top) * 0.62]) {
      ctx.fillStyle = '#9b9a95'; ctx.fillRect(mid - 2, yy, 4, 16);
      ctx.strokeStyle = P.key; ctx.lineWidth = 1.2; ctx.strokeRect(mid - 2, yy, 4, 16);
      ctx.fillStyle = 'rgba(255,255,255,0.7)'; ctx.fillRect(mid - 1, yy + 2, 1, 12);
    }
    // a little "SPINE" tag in the margin above
    ctx.fillStyle = P.key;
    ctx.font = `bold 10px ${MONO}`;
    ctx.textAlign = 'center';
    ctx.fillText('SPINE', mid, top - 3);
    ctx.restore();
  }

  drawParts(ctx, g) {
    const P = palette(), W = g.world, L = g.L;
    // gates and cutters
    for (const gate of Object.values(L.gates)) {
      const closed = W.gateClosed(gate.id);
      for (const c of gate.cells) {
        const px = GRID_X + c.x * TILE, py = GRID_Y + c.y * TILE;
        if (gate.kind === 'gate') {
          if (closed) {
            ctx.fillStyle = P.key; ctx.fillRect(px + 1, py, TILE - 2, TILE);
            ctx.strokeStyle = rgba(P.paper, 0.5); ctx.lineWidth = 1;
            for (let k = 6; k < TILE; k += 8) { ctx.beginPath(); ctx.moveTo(px + 3, py + k); ctx.lineTo(px + TILE - 3, py + k); ctx.stroke(); }
          } else {
            ctx.strokeStyle = rgba(P.key, 0.45); ctx.setLineDash([3, 3]); ctx.lineWidth = 1;
            ctx.strokeRect(px + 2, py + 1, TILE - 4, TILE - 2); ctx.setLineDash([]);
          }
        } else this.drawBlade(ctx, px, py, closed, g.time);
      }
    }
    for (const c of iterBlade(L)) this.drawBlade(ctx, GRID_X + c.x * TILE, GRID_Y + c.y * TILE, true, g.time);
    // staples (switches)
    for (const st of L.staples) {
      const px = GRID_X + st.x * TILE, py = GRID_Y + st.y * TILE;
      const held = W.held.has(st.ch);
      ctx.strokeStyle = P.key; ctx.lineWidth = 3.5; ctx.lineCap = 'square';
      const h = held ? 3 : 9;
      ctx.beginPath();
      ctx.moveTo(px + 5, py + TILE - 1); ctx.lineTo(px + 5, py + TILE - h); ctx.lineTo(px + TILE - 5, py + TILE - h); ctx.lineTo(px + TILE - 5, py + TILE - 1);
      ctx.stroke();
      ctx.fillStyle = P.key; ctx.font = `bold 9px ${MONO}`; ctx.textAlign = 'center';
      ctx.fillText(st.opens, px + TILE / 2, py + TILE - h - 4);
    }
    // devices
    W.L.devices.forEach((d, i) => {
      const px = GRID_X + d.x * TILE, py = GRID_Y + d.y * TILE;
      const state = W.dev[i];
      const col = d.plate ? P[W.turned ? (d.plate === 'pink' ? 'teal' : 'pink') : d.plate] : P.key;
      ctx.save();
      ctx.lineCap = 'round';
      if (d.type === 'lever') {
        ctx.fillStyle = P.key;
        ctx.fillRect(px + 6, py + TILE - 7, TILE - 12, 7);
        const ang = (state ? 0.55 : -0.55) * (d.dx || d.dy);
        const a = state ? 0.6 : -0.6;
        ctx.strokeStyle = P.key; ctx.lineWidth = 3;
        const tx = px + TILE / 2 + Math.sin(a) * 17, ty = py + TILE - 6 - Math.cos(a) * 17;
        ctx.beginPath(); ctx.moveTo(px + TILE / 2, py + TILE - 6); ctx.lineTo(tx, ty); ctx.stroke();
        ctx.globalCompositeOperation = 'multiply';
        ctx.fillStyle = col; ctx.beginPath(); ctx.arc(tx, ty, 5, 0, Math.PI * 2); ctx.fill();
        void ang;
      } else if (d.type === 'cord') {
        const drop = state ? 8 : 0;
        ctx.strokeStyle = P.key; ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.moveTo(px + TILE / 2, py - TILE * 0.9); ctx.lineTo(px + TILE / 2, py + 6 + drop); ctx.stroke();
        ctx.globalCompositeOperation = 'multiply';
        ctx.fillStyle = col;
        ctx.beginPath(); ctx.moveTo(px + TILE / 2 - 5, py + 16 + drop); ctx.lineTo(px + TILE / 2 + 5, py + 16 + drop); ctx.lineTo(px + TILE / 2, py + 5 + drop); ctx.closePath(); ctx.fill();
        ctx.fillRect(px + TILE / 2 - 4, py + 16 + drop, 8, 3);
      } else if (d.type === 'roller') {
        ctx.fillStyle = P.key;
        ctx.fillRect(px + 3, py + TILE - 5, TILE - 6, 5);
        ctx.globalCompositeOperation = 'multiply';
        ctx.fillStyle = col;
        ctx.beginPath(); ctx.ellipse(px + TILE / 2, py + TILE - 13, 12, 8, 0, 0, Math.PI * 2); ctx.fill();
        ctx.globalCompositeOperation = 'source-over';
        ctx.strokeStyle = P.key; ctx.lineWidth = 1.2;
        const rot = state / d.steps * Math.PI * 2;
        for (let k = 0; k < 3; k++) {
          const xx = px + TILE / 2 + Math.cos(rot + k * 2.1) * 10;
          ctx.beginPath(); ctx.moveTo(xx, py + TILE - 20); ctx.lineTo(xx, py + TILE - 6); ctx.stroke();
        }
        for (let k = 0; k < d.steps; k++) {
          ctx.fillStyle = k === state ? P.key : rgba(P.key, 0.25);
          ctx.fillRect(px + 4 + k * 5, py + 1, 3.5, 3.5);
        }
      } else if (d.type === 'turn') {
        // a dog-eared page corner
        ctx.fillStyle = rgba(P.key, 0.12);
        ctx.fillRect(px + 2, py + 2, TILE - 4, TILE - 2);
        ctx.strokeStyle = P.key; ctx.lineWidth = 1.4;
        ctx.strokeRect(px + 2, py + 2, TILE - 4, TILE - 2);
        const f = state ? -1 : 1;
        ctx.fillStyle = P.paper;
        ctx.beginPath();
        if (f > 0) { ctx.moveTo(px + TILE - 2, py + 2); ctx.lineTo(px + TILE - 14, py + 2); ctx.lineTo(px + TILE - 2, py + 14); }
        else { ctx.moveTo(px + 2, py + 2); ctx.lineTo(px + 14, py + 2); ctx.lineTo(px + 2, py + 14); }
        ctx.closePath(); ctx.fill(); ctx.stroke();
        ctx.globalCompositeOperation = 'multiply';
        ctx.fillStyle = P.pink; ctx.fillRect(px + 7, py + 18, 7, 7);
        ctx.fillStyle = P.teal; ctx.fillRect(px + 12, py + 15, 7, 7);
      }
      ctx.restore();
      // direction arrow for shifters
      if (d.plate) {
        const sx = Math.sign(d.dx), sy = Math.sign(d.dy);
        const n = Math.abs(d.dx || d.dy);
        const fwd = d.type === 'roller' || state === 0;
        ctx.save();
        ctx.fillStyle = P.key; ctx.font = `bold 10px ${MONO}`; ctx.textAlign = 'center';
        const arrow = (fwd ? 1 : -1) * (sx || sy) > 0 ? (sx ? '→' : '↓') : (sx ? '←' : '↑');
        ctx.fillText(`${arrow}${n}`, px + TILE / 2, py - 3);
        ctx.restore();
      }
    });
  }

  drawBlade(ctx, px, py, closed, t) {
    const P = palette();
    ctx.save();
    if (!closed) {
      ctx.strokeStyle = rgba(P.key, 0.35); ctx.setLineDash([2, 3]); ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(px, py + TILE - 4); ctx.lineTo(px + TILE, py + TILE - 4); ctx.stroke();
      ctx.restore();
      return;
    }
    ctx.fillStyle = P.key;
    ctx.fillRect(px, py + TILE - 10, TILE, 10);
    // the blade's bright bevel
    ctx.fillStyle = '#c9c7c0';
    ctx.beginPath();
    ctx.moveTo(px, py + TILE - 10); ctx.lineTo(px + TILE, py + TILE - 10); ctx.lineTo(px + TILE, py + TILE - 16); ctx.lineTo(px, py + TILE - 13); ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = P.key; ctx.lineWidth = 1; ctx.stroke();
    // ruler ticks
    ctx.strokeStyle = rgba(P.paper, 0.7);
    for (let k = 3; k < TILE; k += 6) { ctx.beginPath(); ctx.moveTo(px + k, py + TILE - 9); ctx.lineTo(px + k, py + TILE - 5); ctx.stroke(); }
    void t;
    ctx.restore();
  }

  drawMarks(ctx, g) {
    const P = palette();
    g.L.marks.forEach((m, i) => {
      if (g.marks[i]) return;
      const x = GRID_X + (m.x + 0.5) * TILE, y = GRID_Y + (m.y + 0.5) * TILE + Math.sin(this.t * 2 + i) * 1.5;
      regMark(ctx, x, y, 8, P.key, 1.3);
    });
  }

  drawPrompts(ctx, g) {
    const P = palette();
    for (const who of CHARS) {
      if (this.active && this.active !== who) continue;
      const t = g.useTarget(who);
      if (!t || t.kind !== 'device') continue;
      const b = g.chars[who];
      const key = (this.keyLabel && this.keyLabel(who, 'use')) || 'USE';
      const x = GRID_X + (b.x + b.w / 2) * TILE, y = GRID_Y + b.y * TILE - 26;
      ctx.save();
      ctx.font = `bold 11px ${MONO}`;
      const w = ctx.measureText(key).width + 10;
      ctx.fillStyle = P.paper; ctx.strokeStyle = P.key; ctx.lineWidth = 1.3;
      ctx.fillRect(x - w / 2, y - 10, w, 15); ctx.strokeRect(x - w / 2, y - 10, w, 15);
      ctx.fillStyle = P.key; ctx.textAlign = 'center'; ctx.fillText(key, x, y + 1);
      ctx.restore();
    }
  }

  drawFx(ctx, dt) {
    const P = palette();
    for (const f of this.fx) {
      f.t -= dt;
      if (f.k === 'dot') {
        f.vy += (f.g || 200) * dt; f.x += f.vx * dt; f.y += f.vy * dt;
        ctx.save(); ctx.globalCompositeOperation = 'multiply';
        ctx.fillStyle = rgba(f.col, Math.min(1, f.t * 2)); ctx.beginPath(); ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
      } else if (f.k === 'ring') {
        const k = 1 - f.t / f.max;
        regMark(ctx, f.x, f.y, 8 + k * 22, rgba(P.key, 1 - k), 1.4);
      } else if (f.k === 'stampring') {
        const k = 1 - f.t / f.max;
        ctx.strokeStyle = rgba(P.key, 1 - k); ctx.lineWidth = 2;
        ctx.strokeRect(f.x - 15 - k * 10, f.y - 15 - k * 10, 30 + k * 20, 30 + k * 20);
      } else if (f.k === 'confetti') {
        f.vy += 260 * dt; f.vx *= 0.98; f.x += f.vx * dt; f.y += f.vy * dt; f.a += dt * 9;
        ctx.save(); ctx.translate(f.x, f.y); ctx.rotate(f.a);
        ctx.fillStyle = f.col; ctx.fillRect(-4, -2.5, 8, 5);
        ctx.strokeStyle = P.key; ctx.lineWidth = 0.6; ctx.strokeRect(-4, -2.5, 8, 5);
        ctx.restore();
      } else if (f.k === 'word') {
        const k = Math.min(1, (f.max - f.t) / 0.18);
        const size = f.big ? 70 : 22;
        const sc = 1 + (1 - k) * 0.6;
        ctx.save();
        ctx.translate(f.x, f.y);
        ctx.rotate(-0.08);
        ctx.scale(sc, sc);
        ctx.globalAlpha = f.big ? 1 : Math.min(1, f.t * 2);
        const w = measure(f.text, size);
        ctx.globalCompositeOperation = 'multiply';
        if (f.big) {
          ctx.strokeStyle = P.key; ctx.lineWidth = 5;
          ctx.strokeRect(-w / 2 - 18, -size / 2 - 14, w + 36, size + 28);
        }
        drawLetters(ctx, f.text, -w / 2 - 2, -size / 2 - 1, size, P.pink, 3);
        drawLetters(ctx, f.text, -w / 2 + 2, -size / 2 + 1, size, P.teal, 4);
        ctx.restore();
      }
    }
    this.fx = this.fx.filter((f) => f.t > 0);
  }

  // Minimal HUD: the three registration marks in the page corners, the title in
  // the top margin, the folio, and control hints in the bottom margin.
  drawHud(ctx, g) {
    const P = palette(), L = g.L;
    const corners = [[GRID_X - 40, GRID_Y - 22], [GRID_X + 960 + 40, GRID_Y - 22], [GRID_X - 40, GRID_Y + 540 + 22]];
    corners.forEach(([x, y], i) => {
      const got = g.marks[i];
      ctx.save();
      if (got) {
        ctx.globalCompositeOperation = 'multiply';
        ctx.fillStyle = P.pink; ctx.beginPath(); ctx.arc(x - 1, y - 1, 9, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = P.teal; ctx.beginPath(); ctx.arc(x + 1, y + 1, 9, 0, Math.PI * 2); ctx.fill();
        ctx.globalCompositeOperation = 'source-over';
      }
      regMark(ctx, x, y, 11, got ? P.key : rgba(P.key, 0.35), 1.3);
      ctx.restore();
    });
    ctx.save();
    ctx.fillStyle = P.key;
    ctx.font = `bold 14px ${MONO}`;
    ctx.textAlign = 'left';
    const label = L.bonus ? `MISPRINT ${L.issue}` : `ISSUE ${L.issue} · PAGE ${L.page}`;
    ctx.fillText(`${label} — ${L.title.toUpperCase()}`, GRID_X + 4, GRID_Y - 17);
    ctx.font = `12px ${MONO}`;
    if (L.note) wrapText(ctx, L.note, GRID_X + 4, GRID_Y - 4, 700, 0);
    ctx.textAlign = 'right';
    ctx.font = `bold 13px ${MONO}`;
    ctx.fillText(`p.${L.bonus ? 'x' : (L.issue - 1) * 8 + L.page}`, GRID_X + 960 + 60, GRID_Y + 540 + 27);
    // stamps left
    const W = g.world;
    if (L.stamps.pinky || L.stamps.teal) {
      ctx.textAlign = 'right';
      ctx.font = `bold 12px ${MONO}`;
      ctx.fillText(`STAMPS  Pinky ${'■'.repeat(W.stampsLeft.pinky)}${'□'.repeat(L.stamps.pinky - W.stampsLeft.pinky)}  Teal ${'■'.repeat(W.stampsLeft.teal)}${'□'.repeat(L.stamps.teal - W.stampsLeft.teal)}`, GRID_X + 956, GRID_Y - 17);
    }
    // control hints
    if (this.hints.length) {
      ctx.textAlign = 'left';
      ctx.font = `bold 12px ${MONO}`;
      let x = GRID_X + 4;
      for (const h of this.hints) {
        const w = ctx.measureText(h).width;
        ctx.fillText(h, x, GRID_Y + 540 + 26);
        x += w + 26;
      }
    }
    ctx.restore();
  }
}

function* iterBlade(L) {
  for (let i = 0; i < L.blade.length; i++) if (L.blade[i]) yield { x: i % L.w, y: Math.floor(i / L.w) };
}

export function regMark(ctx, x, y, r, col, lw = 1) {
  ctx.save();
  ctx.strokeStyle = col; ctx.lineWidth = lw;
  ctx.beginPath(); ctx.arc(x, y, r * 0.62, 0, Math.PI * 2); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(x - r, y); ctx.lineTo(x + r, y); ctx.moveTo(x, y - r); ctx.lineTo(x, y + r); ctx.stroke();
  ctx.restore();
}

function wrapText(ctx, text, x, y, maxW, lh) {
  // single line, trimmed to fit the margin
  let t = text;
  while (ctx.measureText(t).width > maxW && t.length > 4) t = t.slice(0, -2);
  if (t !== text) t = t.trimEnd() + '…';
  ctx.fillText(t, x, y);
  void lh;
}
