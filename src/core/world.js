// The printed page: which inks are where right now.
//
// Two plates (pink and teal) each hold their tiles in their own coordinates.
// Devices (levers, cords, rollers) slide a whole plate by whole tiles; a plate's
// offset is the sum of every device on it times that device's state. A page-turn
// door swaps which colour each plate is printed in. Stamps are pressed on top in a
// fixed spot and never move.

import { INK_OF, WET_TIME, STAMP_WET_TIME, CRUMBLE_TIME, REFORM_TIME } from './constants.js';
import { K_HALF, K_WET } from './level.js';

export class World {
  constructor(level) {
    this.L = level;
    this.w = level.w; this.h = level.h;
    this.reset();
  }

  reset() {
    const n = this.w * this.h;
    this.dev = this.L.devices.map(() => 0);
    this.history = [];
    this.stamps = { pink: new Uint8Array(n), teal: new Uint8Array(n) };
    this.stampWet = { pink: new Float32Array(n), teal: new Float32Array(n) };
    this.stampsLeft = { ...this.L.stamps };
    this.stampOrder = [];
    // per-plate, plate-local timers
    this.wet = { pink: new Float32Array(n).fill(-1), teal: new Float32Array(n).fill(-1) }; // -1 untouched, >0 drying, 0 dry
    this.crumble = { pink: new Float32Array(n), teal: new Float32Array(n) };
    this.gone = { pink: new Float32Array(n), teal: new Float32Array(n) };
    this.held = new Set();       // staple chars currently held down
    this.forcedOpen = new Set(); // gates kept open because someone's inside
    this.recompute();
  }

  // ---- registration ----
  recompute() {
    const off = { pink: { x: 0, y: 0 }, teal: { x: 0, y: 0 } };
    let turned = false;
    this.L.devices.forEach((d, i) => {
      const s = this.dev[i];
      if (d.type === 'turn') { if (s % 2) turned = !turned; return; }
      off[d.plate].x += d.dx * s;
      off[d.plate].y += d.dy * s;
    });
    this.off = off;
    this.turned = turned;
  }

  configKey() { return this.dev.join(','); }

  // Which plate is currently printed in this colour?
  plateFor(colour) {
    if (!this.turned) return colour;
    return colour === 'pink' ? 'teal' : 'pink';
  }

  canUse(i) { return i >= 0 && i < this.dev.length; }

  // Pull a lever / cord / roller or turn a page. Returns the device.
  activate(i) {
    if (!this.canUse(i)) return null;
    const d = this.L.devices[i];
    this.history.push(this.dev.slice());
    if (this.history.length > 64) this.history.shift();
    this.dev[i] = (this.dev[i] + 1) % d.steps;
    this.recompute();
    return d;
  }

  undo() {
    if (!this.history.length) return false;
    this.dev = this.history.pop();
    this.recompute();
    return true;
  }

  setConfig(states) {
    this.dev = states.slice();
    this.recompute();
  }

  // ---- reading the page ----
  inside(x, y) { return x >= 0 && y >= 0 && x < this.w && y < this.h; }

  // Kind of ink the plate shows at page cell (x, y), or 0.
  plateKind(plate, x, y) {
    const o = this.off[plate];
    const lx = x - o.x, ly = y - o.y;
    if (lx < 0 || ly < 0 || lx >= this.w || ly >= this.h) return 0;
    const i = ly * this.w + lx;
    const k = this.L[plate][i];
    if (!k) return 0;
    if (k === K_HALF && this.gone[plate][i] > 0) return 0;
    return k;
  }

  hasInk(colour, x, y) {
    if (!this.inside(x, y)) return false;
    if (this.stamps[colour][y * this.w + x]) return true;
    return this.plateKind(this.plateFor(colour), x, y) > 0;
  }

  gateClosed(id) {
    if (this.forcedOpen.has(id)) return false;
    for (const s of this.L.staples) if (s.opens === id && this.held.has(s.ch)) return false;
    return true;
  }

  gateAt(x, y) {
    for (const g of Object.values(this.L.gates)) {
      for (const c of g.cells) if (c.x === x && c.y === y) return g;
    }
    return null;
  }

  // 0 empty, 1 solid, 2 one-way, for character `who`
  cellFor(who, x, y) {
    if (!this.inside(x, y)) return y < 0 ? 0 : 1;
    const i = y * this.w + x;
    const k = this.L.key[i];
    if (k === 1) return 1;
    if (this.gateMask && this.gateMask[i]) return 1;
    if (this.hasInk(INK_OF[who], x, y)) return 1;
    if (k === 2) return 2;
    return 0;
  }

  // Rebuild the closed-gate mask (call when staples change)
  refreshGates() {
    const n = this.w * this.h;
    if (!this.gateMask) { this.gateMask = new Uint8Array(n); this.bladeMask = new Uint8Array(n); }
    this.gateMask.fill(0); this.bladeMask.fill(0);
    for (const g of Object.values(this.L.gates)) {
      const closed = this.gateClosed(g.id);
      if (!closed) continue;
      for (const c of g.cells) {
        if (g.kind === 'gate') this.gateMask[c.y * this.w + c.x] = 1;
        else this.bladeMask[c.y * this.w + c.x] = 1;
      }
    }
  }

  isBlade(x, y) {
    if (!this.inside(x, y)) return false;
    const i = y * this.w + x;
    return !!(this.L.blade[i] || (this.bladeMask && this.bladeMask[i]));
  }

  query(who) {
    return {
      cell: (x, y) => this.cellFor(who, x, y),
      wet: (b) => this.isWetUnder(who, b),
    };
  }

  // ---- wet ink & halftone ----
  cellsUnder(b) {
    const cy = Math.round(b.y + b.h);
    const x0 = Math.floor(b.x + 1e-4), x1 = Math.floor(b.x + b.w - 1e-4);
    const out = [];
    for (let cx = x0; cx <= x1; cx++) out.push([cx, cy]);
    return out;
  }

  isWetUnder(who, b) {
    const col = INK_OF[who];
    for (const [x, y] of this.cellsUnder(b)) {
      if (!this.inside(x, y)) continue;
      if (this.L.key[y * this.w + x] === 1) continue;
      if (this.stamps[col][y * this.w + x] && this.stampWet[col][y * this.w + x] > 0) return true;
      const plate = this.plateFor(col);
      if (this.plateKind(plate, x, y) === K_WET) {
        const li = this.localIndex(plate, x, y);
        if (li >= 0 && this.wet[plate][li] !== 0) return true;
      }
    }
    return false;
  }

  localIndex(plate, x, y) {
    const o = this.off[plate];
    const lx = x - o.x, ly = y - o.y;
    if (lx < 0 || ly < 0 || lx >= this.w || ly >= this.h) return -1;
    return ly * this.w + lx;
  }

  // A blot is standing on these cells this step: start wet ink drying,
  // and wear down halftone it's resting on.
  touch(who, b, dt, out) {
    const col = INK_OF[who];
    const plate = this.plateFor(col);
    for (const [x, y] of this.cellsUnder(b)) {
      if (!this.inside(x, y) || this.L.key[y * this.w + x] === 1) continue;
      const li = this.localIndex(plate, x, y);
      if (li < 0) continue;
      const k = this.plateKind(plate, x, y);
      if (k === K_WET && this.wet[plate][li] < 0) this.wet[plate][li] = WET_TIME;
      if (k === K_HALF && !this.stamps[col][y * this.w + x]) {
        this.crumble[plate][li] += dt * 2; // net +dt after the shared decay below
        if (this.crumble[plate][li] >= CRUMBLE_TIME) {
          this.crumble[plate][li] = 0;
          this.gone[plate][li] = REFORM_TIME;
          if (out) out.push({ type: 'crumble', x, y, plate });
        }
      }
    }
  }

  // Advance timers. `occupied(x, y)` says whether a blot overlaps a page cell,
  // so halftone doesn't reform inside someone.
  tick(dt, occupied) {
    for (const plate of ['pink', 'teal']) {
      const wet = this.wet[plate], cr = this.crumble[plate], gone = this.gone[plate];
      for (let i = 0; i < wet.length; i++) {
        if (wet[i] > 0) wet[i] = Math.max(0, wet[i] - dt);
        if (cr[i] > 0) cr[i] = Math.max(0, cr[i] - dt);
        if (gone[i] > 0) {
          const o = this.off[plate];
          const x = (i % this.w) + o.x, y = Math.floor(i / this.w) + o.y;
          const next = gone[i] - dt;
          if (next <= 0 && occupied && occupied(x, y)) gone[i] = 0.2;
          else gone[i] = Math.max(0, next);
        }
      }
      const sw = this.stampWet[plate];
      for (let i = 0; i < sw.length; i++) if (sw[i] > 0) sw[i] = Math.max(0, sw[i] - dt);
    }
  }

  // ---- stamps ----
  // Where would `who` standing in cell (cx, cy) facing `f` press a stamp?
  // In front and one down (a bridge) if that's empty for them, else in front.
  stampTarget(who, cx, cy, f, blocked) {
    for (const [x, y] of [[cx + f, cy + 1], [cx + f, cy]]) {
      if (!this.inside(x, y)) continue;
      const i = y * this.w + x;
      if (this.L.key[i] || this.L.spine[i] || this.L.blade[i] || this.gateAt(x, y)) continue;
      if (this.cellFor(who, x, y) === 1) continue;
      if (this.deviceAt(x, y) >= 0 || this.stapleAt(x, y)) continue;
      if (blocked && blocked(x, y)) return null;
      return { x, y };
    }
    return null;
  }

  stamp(who, x, y) {
    if (this.stampsLeft[who] <= 0) return false;
    const col = INK_OF[who];
    const i = y * this.w + x;
    this.stamps[col][i] = 1;
    this.stampWet[col][i] = STAMP_WET_TIME;
    this.stampsLeft[who]--;
    this.stampOrder.push({ who, x, y });
    return true;
  }

  deviceAt(x, y) {
    return this.L.devices.findIndex((d) => d.x === x && d.y === y);
  }

  stapleAt(x, y) {
    return this.L.staples.find((s) => s.x === x && s.y === y) || null;
  }

  isSpine(x, y) { return this.inside(x, y) && !!this.L.spine[y * this.w + x]; }

  // The colour a viewer sees at a cell: 'key' | 'purple' | 'pink' | 'teal' | 'paper'
  look(x, y) {
    if (!this.inside(x, y)) return 'key';
    if (this.L.key[y * this.w + x] === 1) return 'key';
    const p = this.hasInk('pink', x, y), t = this.hasInk('teal', x, y);
    if (p && t) return 'purple';
    if (p) return 'pink';
    if (t) return 'teal';
    return 'paper';
  }
}
