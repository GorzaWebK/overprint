// Breadth-first search over a page's lever/shift states to prove it can be finished.
//
// The search never guesses about movement: every move is a short scripted input
// (walk, walk off, jump and steer...) played through the game's real physics from a
// standing start. So if the solver finds a route, a player can do the same thing.
// It is conservative: it moves one blot at a time while the other waits, and
// treats wet ink as dry and halftone as solid (both only need patience in-game).
//
// A search state is: device states, stamps pressed so far, and where each blot is
// parked. Blots park only at interesting places: levers, staples, the spine, or
// wherever they pressed a stamp.

import { CHARS, DT } from './constants.js';
import { World } from './world.js';
import { makeBody, stepBody, isGrounded, overlapsSolid, unstick } from './physics.js';

const OTHER = { pinky: 'teal', teal: 'pinky' };
const MAX_FRAMES = 150;

function scripts() {
  const list = [];
  for (const d of [-1, 1]) {
    const L = d < 0, R = d > 0;
    list.push({ walk: d });
    for (const n of [5, 10, 16, 24, 34]) list.push({ f: (t) => ({ left: L && t < n, right: R && t < n }) });
    for (const k of [0, 3, 6, 9, 12, 16, 20, 25, 30, 38, 48, 999]) {
      list.push({ f: (t) => ({ left: L && t < k, right: R && t < k, jump: true, jumpPressed: t === 0 }) });
    }
    for (const w of [6, 12, 18, 24]) {
      list.push({ f: (t) => ({ left: L && t >= w, right: R && t >= w, jump: true, jumpPressed: t === 0 }) });
    }
    for (const w of [6, 10]) {
      list.push({ f: (t) => ({ left: L && t >= w, right: R && t >= w, jump: t < 8, jumpPressed: t === 0 }) });
    }
    list.push({ f: (t) => ({ left: L, right: R, jump: t < 6, jumpPressed: t === 0 }) });
  }
  return list;
}
const SCRIPTS = scripts();

export class Solver {
  constructor(level, opts = {}) {
    this.L = level;
    this.W = new World(level);
    this.graphs = new Map();
    this.maxStates = opts.maxStates || 40000;
    this.w = level.w; this.h = level.h;
  }

  // ---- building the walkable grid for one blot ----
  setup(dev, stamps, other, otherCell) {
    const W = this.W;
    W.setConfig(dev);
    W.stamps.pink.fill(0); W.stamps.teal.fill(0);
    for (const s of stamps) W.stamps[s.c][s.y * this.w + s.x] = 1;
    W.held.clear(); W.forcedOpen.clear();
    if (otherCell) {
      const st = W.stapleAt(otherCell.x, otherCell.y);
      if (st) W.held.add(st.ch);
      const g = W.gateAt(otherCell.x, otherCell.y);
      if (g) W.forcedOpen.add(g.id);
    }
    W.refreshGates();
  }

  gridFor(who) {
    const n = this.w * this.h, g = new Uint8Array(n), blade = new Uint8Array(n);
    for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) {
      g[y * this.w + x] = this.W.cellFor(who, x, y);
      blade[y * this.w + x] = this.W.isBlade(x, y) ? 1 : 0;
    }
    return { g, blade, key: who + ':' + g.join('') + blade.join('') };
  }

  q(grid) {
    const { w, h } = this;
    return {
      cell: (x, y) => (x < 0 || x >= w || y >= h) ? 1 : (y < 0 ? 0 : grid.g[y * w + x]),
      wet: () => false,
    };
  }

  graph(grid) {
    let G = this.graphs.get(grid.key);
    if (!G) { G = { grid, edges: new Map() }; this.graphs.set(grid.key, G); }
    return G;
  }

  standable(grid, x, y) {
    if (x < 0 || x >= this.w || y < 0 || y >= this.h - 1) return false;
    const b = makeBody(x, y);
    const q = this.q(grid);
    return !overlapsSolid(b, q) && isGrounded(b, q);
  }

  bladeHit(grid, b) {
    const x0 = Math.floor(b.x + 0.12), x1 = Math.floor(b.x + b.w - 0.12);
    const y0 = Math.floor(b.y + 0.15), y1 = Math.floor(b.y + b.h - 0.05);
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      if (x >= 0 && y >= 0 && x < this.w && y < this.h && grid.blade[y * this.w + x]) return true;
    }
    return false;
  }

  // Where does a falling/standing body come to rest? -> cell or null
  settle(grid, b, touched) {
    const q = this.q(grid);
    for (let t = 0; t < MAX_FRAMES; t++) {
      if (t > 0 && b.grounded && Math.abs(b.vx) < 0.05) return this.snap(grid, b);
      stepBody(b, {}, q, DT);
      if (touched) this.touchCells(b, touched);
      if (this.bladeHit(grid, b) || b.y > this.h) return null;
    }
    return null;
  }

  snap(grid, b) {
    const q = this.q(grid);
    const row = Math.round(b.y + b.h) - 1;
    const cxs = [Math.floor(b.x + b.w / 2), Math.floor(b.x + 1e-4), Math.floor(b.x + b.w - 1e-4)];
    for (const cx of cxs) {
      const t = q.cell(cx, row + 1);
      if ((t === 1 || t === 2) && this.standable(grid, cx, row)) return { x: cx, y: row };
    }
    return null;
  }

  touchCells(b, set) {
    const x0 = Math.floor(b.x + 0.15), x1 = Math.floor(b.x + b.w - 0.15);
    const y0 = Math.floor(b.y + 0.15), y1 = Math.floor(b.y + b.h - 0.15);
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) set.add(y * this.w + x);
  }

  edges(G, x, y) {
    const k = y * this.w + x;
    let E = G.edges.get(k);
    if (E) return E;
    E = [];
    E.extra = new Set(); // marks grabbed on the way to a fall or a snip still count
    const q = this.q(G.grid);
    const seen = new Set();
    for (const s of SCRIPTS) {
      const b = makeBody(x, y);
      b.grounded = true;
      const touched = new Set();
      let end = null, ok = true, air = false, rest = false;
      for (let t = 0; t < MAX_FRAMES; t++) {
        let inp;
        if (rest) inp = {};
        else if (s.walk) {
          const target = x + 0.5 + s.walk;
          const c = b.x + b.w / 2;
          const go = s.walk > 0 ? c < target - 0.02 : c > target + 0.02;
          inp = { left: go && s.walk < 0, right: go && s.walk > 0 };
        } else inp = s.f(t);
        stepBody(b, inp, q, DT);
        this.touchCells(b, touched);
        if (this.bladeHit(G.grid, b) || b.y > this.h) { ok = false; break; }
        if (!b.grounded) air = true;
        // once it lands (or stops steering on the ground), let go and come to rest
        if (!rest && b.grounded && (air || (!inp.left && !inp.right && !inp.jump))) rest = true;
        if (rest && b.grounded && Math.abs(b.vx) < 0.05) { end = this.snap(G.grid, b); break; }
      }
      if (!ok || !end) { for (const c of touched) E.extra.add(c); continue; }
      const ek = end.y * this.w + end.x;
      if (ek === k) continue;
      if (seen.has(ek)) {
        const e = E.find((e) => e.to === ek);
        for (const c of touched) e.touched.add(c);
        continue;
      }
      seen.add(ek);
      E.push({ to: ek, touched });
    }
    G.edges.set(k, E);
    return E;
  }

  // All standing cells `who` can get to from cell (x, y)
  reach(grid, x, y, touchedOut) {
    const G = this.graph(grid);
    const start = y * this.w + x;
    const seen = new Set([start]);
    const queue = [start];
    while (queue.length) {
      const k = queue.shift();
      const E = this.edges(G, k % this.w, Math.floor(k / this.w));
      if (touchedOut) for (const c of E.extra) touchedOut.add(c);
      for (const e of E) {
        if (touchedOut) for (const c of e.touched) touchedOut.add(c);
        if (!seen.has(e.to)) { seen.add(e.to); queue.push(e.to); }
      }
    }
    return seen;
  }

  // ---- the search ----
  solve() {
    const L = this.L, w = this.w;
    const start = { dev: L.devices.map(() => 0), stamps: [], left: { ...L.stamps }, pos: {} };
    for (const who of CHARS) {
      this.setup(start.dev, start.stamps, OTHER[who], null);
      const grid = this.gridFor(who);
      const b = makeBody(L.starts[who].x, L.starts[who].y);
      unstick(b, this.q(grid));
      const c = this.settle(grid, b);
      if (!c) return { solved: false, reason: `${who} can't stand at the start` };
      start.pos[who] = c;
    }
    const keyOf = (s) => `${s.dev.join(',')}|${s.stamps.map((t) => `${t.c}${t.x},${t.y}`).sort().join(';')}|${s.pos.pinky.x},${s.pos.pinky.y}|${s.pos.teal.x},${s.pos.teal.y}`;
    const seen = new Map([[keyOf(start), null]]);
    const queue = [start];
    const touchedAll = { pinky: new Set(), teal: new Set() };
    let found = null, expanded = 0;
    const isSpine = (c) => !!L.spine[c.y * w + c.x];
    // Plates that something slides up or down: blots may ride their thick parts.
    const liftPlates = ['pink', 'teal'].filter((p) => L.devices.some((d) => d.plate === p && d.dy));
    const fixed = [];
    L.devices.forEach((d) => fixed.push({ x: d.x, y: d.y }));
    L.staples.forEach((s) => fixed.push({ x: s.x, y: s.y }));
    for (let i = 0; i < L.spine.length; i++) if (L.spine[i]) fixed.push({ x: i % w, y: Math.floor(i / w) });
    const interesting = () => {
      const out = fixed.slice();
      for (const plate of liftPlates) {
        const o = this.W.off[plate], k = L[plate];
        for (let ly = 0; ly < L.h - 1; ly++) for (let lx = 0; lx < w; lx++) {
          if (k[ly * w + lx] && k[(ly + 1) * w + lx] && !(ly > 0 && k[(ly - 1) * w + lx])) {
            const x = lx + o.x, y = ly + o.y - 1;
            if (x >= 0 && x < w && y >= 0 && y < L.h) out.push({ x, y });
          }
        }
      }
      return out;
    };

    const push = (s, from, how) => {
      const k = keyOf(s);
      if (seen.has(k)) return;
      seen.set(k, { from, how });
      s.key = k;
      queue.push(s);
      if (!found && isSpine(s.pos.pinky) && isSpine(s.pos.teal)) found = s;
    };
    start.key = keyOf(start);
    if (isSpine(start.pos.pinky) && isSpine(start.pos.teal)) found = start;

    const marksDone = () => L.marks.every((m) => touchedAll.pinky.has(m.y * w + m.x) || touchedAll.teal.has(m.y * w + m.x));
    // keep looking after the finish is found until every mark has been seen too
    while (queue.length && expanded < this.maxStates && !(found && marksDone())) {
      const s = queue.shift();
      expanded++;
      for (const who of CHARS) {
        const other = OTHER[who];
        this.setup(s.dev, s.stamps, other, s.pos[other]);
        const grid = this.gridFor(who);
        const touched = touchedAll[who];
        const R = this.reach(grid, s.pos[who].x, s.pos[who].y, touched);
        for (const c of interesting()) {
          const ck = c.y * w + c.x;
          if (!R.has(ck)) continue;
          // park here
          if (ck !== s.pos[who].y * w + s.pos[who].x) {
            push({ ...s, pos: { ...s.pos, [who]: c } }, s.key, `${who} goes to ${c.x},${c.y}`);
          }
          // use a device here
          const di = this.W.deviceAt(c.x, c.y);
          if (di >= 0) {
            const dev = s.dev.slice();
            dev[di] = (dev[di] + 1) % L.devices[di].steps;
            const ns = this.normalise({ ...s, dev, pos: { ...s.pos, [who]: c } });
            if (ns) push(ns, s.key, `${who} uses ${L.devices[di].type} "${L.devices[di].ch}"`);
          }
        }
        // press a stamp
        if (s.left[who] > 0) {
          const tried = new Set();
          for (const ck of R) {
            const x = ck % w, y = Math.floor(ck / w);
            for (const f of [-1, 1]) {
              const t = this.W.stampTarget(who, x, y, f, (tx, ty) => tx === s.pos[other].x && ty === s.pos[other].y);
              if (!t) continue;
              const tk = `${t.x},${t.y}`;
              if (tried.has(tk)) continue;
              tried.add(tk);
              const col = who === 'pinky' ? 'pink' : 'teal';
              const ns = this.normalise({
                ...s,
                stamps: [...s.stamps, { c: col, x: t.x, y: t.y }],
                left: { ...s.left, [who]: s.left[who] - 1 },
                pos: { ...s.pos, [who]: { x, y } },
              });
              if (ns) push(ns, s.key, `${who} stamps at ${t.x},${t.y}`);
            }
          }
          // restore the setup the stamp test used
          this.setup(s.dev, s.stamps, other, s.pos[other]);
        }
      }
    }

    // registration marks: reachable in any explored state?
    const marks = L.marks.map((m) => {
      const k = m.y * w + m.x;
      return touchedAll.pinky.has(k) || touchedAll.teal.has(k);
    });
    if (!found) return { solved: false, expanded, marks, reason: expanded >= this.maxStates ? 'search limit' : 'no route' };
    const steps = [];
    let k = found.key;
    while (seen.get(k)) { const e = seen.get(k); steps.unshift(e.how); k = e.from; }
    return { solved: true, expanded, steps, marks };
  }

  // After the page changes, let both blots pop free and fall to rest.
  normalise(s) {
    const pos = {};
    for (const who of CHARS) {
      const other = OTHER[who];
      this.setup(s.dev, s.stamps, other, s.pos[other]);
      const grid = this.gridFor(who);
      const b = makeBody(s.pos[who].x, s.pos[who].y);
      const q = this.q(grid);
      if (!unstick(b, q)) return null;
      b.grounded = isGrounded(b, q);
      const c = this.settle(grid, b);
      if (!c) return null;
      pos[who] = c;
    }
    return { ...s, pos };
  }
}

export function solveLevel(level, opts) {
  return new Solver(level, opts).solve();
}
