// Keyboard (rebindable, two players on one keyboard), up to two gamepads, and
// touch tabs. Everything is boiled down to per-player action states that the
// game samples once per fixed step.

export const ACTIONS = {
  p1: ['left', 'right', 'jump', 'use'],
  p2: ['left', 'right', 'jump', 'use'],
  any: ['pause', 'restart', 'undo', 'swap', 'mute'],
};

export const ACTION_NAMES = {
  left: 'Move left', right: 'Move right', jump: 'Jump', use: 'Use / stamp',
  pause: 'Pause', restart: 'Restart page', undo: 'Undo last shift', swap: 'Swap blot (1 player)', mute: 'Sound on/off',
};

export const DEFAULT_BINDS = {
  p1: { left: ['KeyA'], right: ['KeyD'], jump: ['KeyW'], use: ['KeyS'] },
  p2: { left: ['ArrowLeft'], right: ['ArrowRight'], jump: ['ArrowUp'], use: ['ArrowDown'] },
  any: { pause: ['Escape', 'KeyP'], restart: ['KeyR'], undo: ['KeyZ'], swap: ['Tab', 'KeyQ'], mute: ['KeyM'] },
};

export function cloneBinds(b) { return JSON.parse(JSON.stringify(b)); }

export function keyLabel(code) {
  if (!code) return '—';
  const map = {
    ArrowLeft: '←', ArrowRight: '→', ArrowUp: '↑', ArrowDown: '↓', Space: 'Space', Escape: 'Esc',
    Tab: 'Tab', Enter: 'Enter', ShiftLeft: 'L-Shift', ShiftRight: 'R-Shift', ControlLeft: 'L-Ctrl', ControlRight: 'R-Ctrl',
    Backspace: 'Bksp', Slash: '/', Period: '.', Comma: ',', Semicolon: ';', Quote: "'", BracketLeft: '[', BracketRight: ']',
    Minus: '-', Equal: '=', Backquote: '`', Backslash: '\\', AltLeft: 'L-Alt', AltRight: 'R-Alt',
  };
  if (map[code]) return map[code];
  if (code.startsWith('Key')) return code.slice(3);
  if (code.startsWith('Digit')) return code.slice(5);
  if (code.startsWith('Numpad')) return 'Num' + code.slice(6);
  return code;
}

export class Input {
  constructor() {
    this.binds = cloneBinds(DEFAULT_BINDS);
    this.down = new Set();
    this.pressed = new Set();     // codes pressed since last poll
    this.touch = { left: false, right: false, jump: false, use: false };
    this.touchPressed = new Set();
    this.padPrev = [{}, {}];
    this.padNow = [{}, {}];
    this.listening = null;        // rebind callback
    this.onAny = null;            // menu/global key callback
    this.lastDevice = 'keyboard';
    window.addEventListener('keydown', (e) => this.keydown(e));
    window.addEventListener('keyup', (e) => this.down.delete(e.code));
    window.addEventListener('blur', () => { this.down.clear(); });
  }

  keydown(e) {
    this.lastDevice = 'keyboard';
    if (this.listening) {
      e.preventDefault();
      const cb = this.listening; this.listening = null;
      cb(e.code === 'Escape' && !e.shiftKey ? null : e.code);
      return;
    }
    const inField = e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA');
    if (inField) return;
    const gameKey = this.isBound(e.code);
    if (gameKey && this.capture) e.preventDefault();
    if (!e.repeat) { this.down.add(e.code); this.pressed.add(e.code); }
    if (this.onAny) this.onAny(e);
  }

  isBound(code) {
    for (const g of Object.values(this.binds)) for (const keys of Object.values(g)) if (keys.includes(code)) return true;
    return false;
  }

  actionsFor(code) {
    const out = [];
    for (const [grp, g] of Object.entries(this.binds)) for (const [a, keys] of Object.entries(g)) if (keys.includes(code)) out.push(grp + '.' + a);
    return out;
  }

  // Poll gamepads (call once per frame)
  pollPads() {
    const pads = (navigator.getGamepads && navigator.getGamepads()) || [];
    const real = [];
    for (const p of pads) if (p && p.connected) real.push(p);
    for (let i = 0; i < 2; i++) {
      this.padPrev[i] = this.padNow[i];
      const p = real[i];
      if (!p) { this.padNow[i] = {}; continue; }
      const b = (n) => !!(p.buttons[n] && p.buttons[n].pressed);
      const ax = p.axes[0] || 0;
      const s = {
        left: b(14) || ax < -0.4, right: b(15) || ax > 0.4,
        jump: b(0), use: b(2) || b(1), swap: b(3), pause: b(9), restart: b(8), undo: b(4) || b(6),
        up: b(12) || (p.axes[1] || 0) < -0.5, down: b(13) || (p.axes[1] || 0) > 0.5,
      };
      if (Object.values(s).some(Boolean)) this.lastDevice = 'gamepad';
      this.padNow[i] = s;
    }
  }

  padCount() {
    const pads = (navigator.getGamepads && navigator.getGamepads()) || [];
    let n = 0; for (const p of pads) if (p && p.connected) n++;
    return n;
  }

  padPressed(i, a) { return !!(this.padNow[i][a] && !this.padPrev[i][a]); }

  keyHeld(group, a) { return this.binds[group][a].some((k) => this.down.has(k)); }
  keyPressed(group, a) { return this.binds[group][a].some((k) => this.pressed.has(k)); }

  // Read one player's controls. player: 'p1' | 'p2'. solo: any keys + pad 0 + touch.
  read(player, solo) {
    const pads = solo ? [0, 1] : [player === 'p1' ? 0 : 1];
    const groups = solo ? ['p1', 'p2'] : [player];
    const st = { left: false, right: false, jump: false, jumpPressed: false, usePressed: false };
    for (const g of groups) {
      st.left ||= this.keyHeld(g, 'left'); st.right ||= this.keyHeld(g, 'right'); st.jump ||= this.keyHeld(g, 'jump');
      st.jumpPressed ||= this.keyPressed(g, 'jump'); st.usePressed ||= this.keyPressed(g, 'use');
    }
    for (const i of pads) {
      const p = this.padNow[i];
      st.left ||= !!p.left; st.right ||= !!p.right; st.jump ||= !!p.jump;
      st.jumpPressed ||= this.padPressed(i, 'jump'); st.usePressed ||= this.padPressed(i, 'use');
    }
    if (solo || player === 'p1') {
      st.left ||= this.touch.left; st.right ||= this.touch.right; st.jump ||= this.touch.jump;
      st.jumpPressed ||= this.touchPressed.has('jump'); st.usePressed ||= this.touchPressed.has('use');
    }
    return st;
  }

  globalPressed(a) {
    if (this.keyPressed('any', a)) return true;
    for (let i = 0; i < 2; i++) if (this.padPressed(i, a)) return true;
    return this.touchPressed.has(a);
  }

  endStep() { this.pressed.clear(); this.touchPressed.clear(); }

  listen(cb) { this.listening = cb; }

  setTouch(a, on) {
    this.lastDevice = 'touch';
    if (on && !this.touch[a]) this.touchPressed.add(a);
    if (a in this.touch) this.touch[a] = on;
  }
  tapTouch(a) { this.lastDevice = 'touch'; this.touchPressed.add(a); }

  bindText(group, a) { return this.binds[group][a].map(keyLabel).join('/'); }
}
