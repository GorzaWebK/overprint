// One page being played: the world plus Pinky and Teal, stepped at a fixed rate.
// No DOM in here, so the tests and the solver can drive it too.

import { DT, SHIFT_TIME, CHARS } from './constants.js';
import { World } from './world.js';
import { makeBody, stepBody, unstick, overlapsSolid } from './physics.js';

const NO_INPUT = { left: false, right: false, jump: false, jumpPressed: false, usePressed: false };

export class Game {
  constructor(level) {
    this.L = level;
    this.world = new World(level);
    this.restart();
  }

  restart() {
    this.world.reset();
    this.time = 0;
    this.chars = {};
    for (const who of CHARS) {
      const s = this.L.starts[who];
      const b = makeBody(s.x, s.y);
      b.who = who;
      b.spawn = { x: s.x, y: s.y };
      b.facing = who === 'pinky' ? 1 : -1;
      this.chars[who] = b;
    }
    this.marks = this.L.marks.map(() => false);
    this.shift = null;      // { t, device, from, to } while a plate is sliding
    this.events = [];
    this.done = false;
    this.doneT = 0;
    this.moves = 0;
    this.updateStaples();
    for (const who of CHARS) {
      const b = this.chars[who];
      b.grounded = false;
      unstick(b, this.world.query(who));
    }
  }

  emit(e) { this.events.push(e); }

  cellOf(b) { return { x: Math.floor(b.x + b.w / 2), y: Math.floor(b.y + b.h - 0.01) }; }

  updateStaples() {
    const W = this.world;
    W.held.clear();
    for (const s of this.L.staples) {
      for (const who of CHARS) {
        const b = this.chars[who];
        const c = this.cellOf(b);
        if (b.grounded && c.x === s.x && c.y === s.y) W.held.add(s.ch);
      }
    }
    // A gate never shuts on top of someone.
    W.forcedOpen.clear();
    for (const g of Object.values(this.L.gates)) {
      for (const who of CHARS) {
        const b = this.chars[who];
        if (g.cells.some((c) => b.x < c.x + 1 && b.x + b.w > c.x && b.y < c.y + 1 && b.y + b.h > c.y)) W.forcedOpen.add(g.id);
      }
    }
    W.refreshGates();
  }

  occupied(x, y) {
    for (const who of CHARS) {
      const b = this.chars[who];
      if (b.x < x + 1 && b.x + b.w > x && b.y < y + 1 && b.y + b.h > y) return true;
    }
    return false;
  }

  canUndo() { return this.world.history.length > 0 && !this.shift && !this.done; }

  // Use the device at index i (from whoever is standing on it)
  activate(i, who) {
    const W = this.world;
    const from = { pink: { ...W.off.pink }, teal: { ...W.off.teal }, turned: W.turned };
    const d = W.activate(i);
    if (!d) return;
    this.moves++;
    this.shift = { t: 0, device: d, who, from, undo: false };
    this.emit({ type: d.type === 'turn' ? 'turn' : 'shift', device: d, who });
  }

  undo() {
    if (!this.canUndo()) return false;
    const W = this.world;
    const from = { pink: { ...W.off.pink }, teal: { ...W.off.teal }, turned: W.turned };
    W.undo();
    this.shift = { t: 0, device: null, from, undo: true };
    this.emit({ type: 'undo' });
    return true;
  }

  finishShift() {
    this.shift = null;
    this.updateStaples();
    for (const who of CHARS) {
      const b = this.chars[who];
      if (!unstick(b, this.world.query(who))) b.ghost = true;
      b.grounded = false;
    }
  }

  snip(b) {
    this.emit({ type: 'snip', who: b.who, x: b.x + b.w / 2, y: b.y + b.h / 2 });
    const s = b.spawn;
    const nb = makeBody(s.x, s.y);
    Object.assign(b, { x: nb.x, y: nb.y, vx: 0, vy: 0, grounded: false, ghost: false });
    unstick(b, this.world.query(b.who));
  }

  // inputs: { pinky: {...}, teal: {...} }
  step(inputs = {}) {
    this.events = [];
    this.time += DT;
    if (this.done) { this.doneT += DT; return this.events; }
    const W = this.world;
    if (this.shift) {
      this.shift.t += DT;
      if (this.shift.t >= SHIFT_TIME) this.finishShift();
      return this.events;
    }
    W.tick(DT, (x, y) => this.occupied(x, y));
    for (const who of CHARS) {
      const b = this.chars[who];
      const inp = inputs[who] || NO_INPUT;
      const q = W.query(who);
      if (b.ghost) {
        // Stuck inside ink after a shift: drift free without colliding until clear.
        if (!overlapsSolid(b, q)) b.ghost = false;
      }
      const ev = b.ghost ? ghostStep(b, inp) : stepBody(b, inp, q, DT);
      if (ev.jump) this.emit({ type: 'jump', who });
      if (ev.landed) this.emit({ type: 'land', who, hard: ev.land || 0, x: b.x + b.w / 2, y: b.y + b.h });
      if (ev.bump) this.emit({ type: 'bump', who });
      if (b.grounded) W.touch(who, b, DT, this.events);
      if (b.y > this.L.h + 2) { this.snip(b); continue; }
      // the paper cutter
      if (this.touchesBlade(b)) { this.snip(b); continue; }
      // registration marks
      this.L.marks.forEach((m, i) => {
        if (this.marks[i]) return;
        const cx = m.x + 0.5, cy = m.y + 0.5;
        const nx = Math.max(b.x, Math.min(cx, b.x + b.w)), ny = Math.max(b.y, Math.min(cy, b.y + b.h));
        if ((nx - cx) ** 2 + (ny - cy) ** 2 < 0.4 * 0.4) {
          this.marks[i] = true;
          this.emit({ type: 'mark', who, i, x: cx, y: cy });
        }
      });
      if (inp.usePressed) this.use(who);
      if (this.shift) break;
    }
    this.updateStaples();
    // both on the spine at once
    if (!this.shift && CHARS.every((who) => this.onSpine(this.chars[who]))) {
      this.done = true;
      this.emit({ type: 'done' });
    }
    return this.events;
  }

  onSpine(b) {
    const c = this.cellOf(b);
    return this.world.isSpine(c.x, c.y) || this.world.isSpine(c.x, Math.floor(b.y + 0.1));
  }

  touchesBlade(b) {
    const x0 = Math.floor(b.x + 0.12), x1 = Math.floor(b.x + b.w - 0.12);
    const y0 = Math.floor(b.y + 0.15), y1 = Math.floor(b.y + b.h - 0.05);
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (this.world.isBlade(x, y)) return true;
    return false;
  }

  // What would "use" do for this character right now? (for prompts & touch button)
  useTarget(who) {
    const b = this.chars[who];
    if (!b.grounded || this.shift) return null;
    const c = this.cellOf(b);
    const di = this.world.deviceAt(c.x, c.y);
    if (di >= 0) return { kind: 'device', i: di, device: this.L.devices[di] };
    if (this.world.stampsLeft[who] > 0) {
      const t = this.world.stampTarget(who, c.x, c.y, b.facing, (x, y) => this.occupied(x, y));
      if (t) return { kind: 'stamp', ...t };
    }
    return null;
  }

  use(who) {
    const t = this.useTarget(who);
    if (!t) { this.emit({ type: 'nouse', who }); return; }
    if (t.kind === 'device') this.activate(t.i, who);
    else if (t.kind === 'stamp') {
      this.world.stamp(who, t.x, t.y);
      this.moves++;
      this.emit({ type: 'stamp', who, x: t.x, y: t.y });
    }
  }
}

function ghostStep(b, inp) {
  const dir = (inp.right ? 1 : 0) - (inp.left ? 1 : 0);
  b.vx = dir * 3; b.vy = -2.5;
  b.x += b.vx * DT; b.y += b.vy * DT;
  b.grounded = false;
  return {};
}
