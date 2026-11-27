// The zine itself: cover, contents, colophon, account card, sticky-note pause,
// and the page you're playing. Screens are sheets of paper that turn or slide.

import { ISSUES, BONUS_COST } from '../levels/index.js';
import { parseLevel } from '../core/level.js';
import { Game } from '../core/game.js';
import { DT, CHARS } from '../core/constants.js';
import { PageView } from '../render/view.js';
import { headline } from '../render/letters.js';
import { setColourSafe, PAGE_W, PAGE_H } from '../render/palette.js';
import { paperDataURL, clearPaperCache } from '../render/paper.js';
import { Input, ACTION_NAMES, DEFAULT_BINDS, cloneBinds, keyLabel } from '../input/input.js';
import * as sound from '../audio/sound.js';
import * as store from '../account/store.js';
import { exportCode, parseCode } from '../account/code.js';
import { coverArt, inkRuleDiagram } from './art.js';

const $ = (sel, root = document) => root.querySelector(sel);
function el(tag, attrs = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'class') e.className = v;
    else if (k === 'text') e.textContent = v;
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (v === true) e.setAttribute(k, '');
    else if (v !== false && v != null) e.setAttribute(k, v);
  }
  for (const k of kids.flat()) if (k != null) e.append(k.nodeType ? k : document.createTextNode(k));
  return e;
}

// Reading order: each issue's 8 pages, then its misprint page.
export function readingOrder() {
  const out = [];
  for (const is of ISSUES) for (const p of is.pages) out.push(p);
  return out;
}

export class App {
  constructor() {
    this.stage = $('#stage');
    this.ui = $('#ui');
    this.canvas = $('#game');
    this.hudbar = $('#hudbar');
    this.touchEl = $('#touch');
    this.save = store.load();
    this.input = new Input();
    if (this.save.binds) this.applyBinds(this.save.binds);
    this.view = new PageView(this.canvas);
    this.view.keyLabel = (who, a) => this.keyFor(who, a);
    this.order = readingOrder();
    this.levels = new Map(this.order.map((d) => [d.id, d]));
    this.game = null;
    this.paused = false;
    this.active = 'pinky';
    this.acc = 0;
    this.last = performance.now();
    this.screen = null;
    this.isTouch = matchMedia('(pointer: coarse)').matches || ('ontouchstart' in window && navigator.maxTouchPoints > 0);
    this.applySettings();
    this.input.onAny = (e) => this.onKey(e);
    window.addEventListener('resize', () => this.layout());
    document.addEventListener('fullscreenchange', () => this.layout());
    window.addEventListener('pointerdown', () => { sound.unlock(); sound.startHum(); }, { once: false });
    window.addEventListener('keydown', () => { sound.unlock(); sound.startHum(); });
    this.layout();
    this.buildTouch();
    this.buildHud();
    this.showCover(false);
    const params = new URLSearchParams(location.search);
    if (params.get('play') === 'editor') {
      // a page sent over from the level editor
      try {
        const d = JSON.parse(localStorage.getItem('overprint.editor.v1'));
        if (d) { d.id = 'ed'; this.levels.set('ed', d); this.playLevel('ed'); }
      } catch { /* nothing saved */ }
    } else if (params.get('page') && this.levels.has(params.get('page'))) {
      this.playLevel(params.get('page'));
    }
    requestAnimationFrame((t) => this.frame(t));
  }

  // ---------- settings ----------
  get settings() { return this.save.settings; }
  persist() { store.save(this.save); }

  applySettings() {
    const s = this.settings;
    setColourSafe(s.safeInks);
    document.documentElement.classList.toggle('safe', s.safeInks);
    clearPaperCache();
    document.documentElement.style.setProperty('--paper-img', `url(${paperDataURL()})`);
    sound.setMuted(s.muted);
    sound.setVolume(s.volume);
    sound.setHum(s.hum);
    this.view.invalidate();
  }

  applyBinds(b) {
    const out = cloneBinds(DEFAULT_BINDS);
    for (const g of Object.keys(out)) for (const a of Object.keys(out[g])) {
      if (b[g] && Array.isArray(b[g][a])) out[g][a] = b[g][a].slice(0, 2);
    }
    this.input.binds = out;
  }

  keyFor(who, a) {
    const solo = this.settings.players === 1;
    if (this.input.lastDevice === 'touch') return a === 'use' ? 'USE' : a.toUpperCase();
    if (this.input.lastDevice === 'gamepad') return a === 'use' ? 'X' : 'A';
    if (solo) return `${this.input.bindText('p1', a)}`;
    return this.input.bindText(who === 'pinky' ? 'p1' : 'p2', a);
  }

  layout() {
    const vw = window.innerWidth, vh = window.innerHeight;
    const s = Math.min(vw / PAGE_W, vh / PAGE_H) * 0.985;
    this.stage.style.transform = `translate(${-PAGE_W * s / 2}px, ${-PAGE_H * s / 2}px) scale(${s})`;
    this.view.resize(PAGE_W * s, PAGE_H * s, Math.min(2, window.devicePixelRatio || 1));
    this.stageScale = s;
  }

  // ---------- progress ----------
  prog(id) { return this.save.progress[id] || { done: false, marks: [false, false, false] }; }
  issueMarks(issue) {
    let n = 0;
    for (const p of issue.pages) if (!p.bonus) n += this.prog(p.id).marks.filter(Boolean).length;
    return n;
  }
  totalMarks() { return this.order.reduce((n, p) => n + this.prog(p.id).marks.filter(Boolean).length, 0); }
  unlocked(id) {
    const d = this.levels.get(id);
    if (!d) return false;
    if (new URLSearchParams(location.search).has('all')) return true;
    if (d.bonus) {
      const is = ISSUES.find((i) => i.n === d.issue);
      return this.issueMarks(is) >= BONUS_COST;
    }
    const main = this.order.filter((p) => !p.bonus);
    const i = main.findIndex((p) => p.id === id);
    return i <= 0 || this.prog(main[i - 1].id).done;
  }

  // ---------- screens ----------
  sheet(cls, ...kids) { return el('section', { class: `sheet ${cls}` }, ...kids); }

  // Swap the current sheet for a new one: 'turn' (page turn), 'slide' (paper slides in), or none.
  go(newSheet, how = 'turn') {
    const old = this.screen;
    if (old && old.classList.contains('playing') && how === 'turn') {
      // freeze the printed page onto the sheet so it can turn away
      try { old.style.backgroundImage = `url(${this.canvas.toDataURL('image/jpeg', 0.85)})`; old.style.backgroundSize = '100% 100%'; } catch { /* ignore */ }
    }
    this.ui.append(newSheet);
    this.screen = newSheet;
    if (old && how === 'turn') {
      this.ui.append(old); // keep the old page on top while it turns away
      old.classList.add('turn-out');
      newSheet.classList.add('turn-in-back');
      sound.play('rustle');
      setTimeout(() => old.remove(), 640);
    } else if (how === 'slide') {
      newSheet.classList.add('slide-in');
      sound.play('rustle');
      if (old) setTimeout(() => old.remove(), 520);
    } else if (old) old.remove();
    setTimeout(() => {
      const f = newSheet.querySelector('[autofocus], .btn, button, .toc-row:not(.locked)');
      if (f && !this.isTouch) f.focus({ preventScroll: true });
    }, how ? 80 : 0);
    if (!newSheet.classList.contains('playing')) { this.hudbar.hidden = true; this.touchEl.hidden = true; }
  }

  stampTitle(text, size = 64, rot = '-2deg') {
    const c = headline(text, { size });
    const w = el('div', { class: 'title stampin', style: `--rot:${rot}` }, c);
    return w;
  }

  showCover(animate = true) {
    this.endGame();
    const head = el('div', { class: 'head' }, headline('OVER', { size: 150, shift: 9 }), headline('PRINT', { size: 150, shift: 9 }));
    const mode = (n, label) => el('button', {
      class: 'tick', role: 'radio', 'aria-checked': String(this.settings.players === n),
      onclick: (e) => { this.settings.players = n; this.persist(); sound.play('click'); for (const b of e.currentTarget.parentNode.children) b.setAttribute('aria-checked', String(b === e.currentTarget)); },
    }, el('span', { class: 'box' }), label);
    const next = this.order.find((p) => !p.bonus && this.unlocked(p.id) && !this.prog(p.id).done) || this.order[0];
    const s = this.sheet('cover',
      el('div', { class: 'staple', 'aria-hidden': 'true' }),
      el('div', { class: 'masthead' }, el('span', { text: 'A two-ink zine' }), el('span', { text: 'Issues 1–4' }), el('span', { text: 'Free · take one' })),
      head,
      el('div', { class: 'art' }, coverArt()),
      el('div', { class: 'sticker', style: 'right:44px;top:462px' }, el('div', {}, el('b', { text: 'FREE' }), 'for two', el('br'), 'blots')),
      el('p', { class: 'tagline' }, 'Pinky stands on ', el('em', { text: 'pink' }), '. Teal stands on ', el('em', { text: 'teal' }), '. Where the inks overprint, purple holds you both.'),
      el('div', { class: 'menu' },
        el('button', { class: 'btn', autofocus: true, onclick: () => this.playLevel(next.id) }, this.prog(this.order[0].id).done ? 'Keep reading' : 'Start reading', el('span', { text: '▸' })),
        el('button', { class: 'btn small', onclick: () => this.showContents() }, 'Contents'),
        el('button', { class: 'btn small', onclick: () => this.showHowTo() }, 'How to read'),
        el('button', { class: 'btn small', onclick: () => this.showColophon() }, 'Colophon'),
        el('div', { class: 'modes', role: 'radiogroup', 'aria-label': 'Players' }, mode(2, 'Two players'), mode(1, 'One player')),
      ),
      el('div', { class: 'footer-line', text: 'Printed in fluorescent pink & teal on recycled paper · photocopy freely' }),
    );
    this.go(s, animate ? 'turn' : null);
  }

  showContents() {
    this.endGame();
    const cols = el('div', { class: 'cols' });
    const left = el('div'), right = el('div');
    cols.append(left, right);
    ISSUES.forEach((is, k) => {
      const block = el('div', { class: 'issue-block' },
        el('h3', {}, el('span', { class: 'no', text: `No.${is.n}` }), el('span', { text: is.title }), el('span', { class: 'mono-sm', style: 'margin-left:auto', text: `⊕ ${this.issueMarks(is)}/24` })));
      is.pages.forEach((p) => {
        const pr = this.prog(p.id);
        const open = this.unlocked(p.id);
        const marks = pr.marks.map((m) => (m ? '⊕' : '○')).join('');
        const row = el('button', {
          class: `toc-row${pr.done ? ' done' : ''}${open ? '' : ' locked'}${p.bonus ? ' bonus' : ''}`,
          'aria-disabled': String(!open),
          'aria-label': `${p.bonus ? 'Misprint' : 'Page ' + p.page}: ${p.title}${pr.done ? ', finished' : ''}${open ? '' : ', locked'}`,
          onclick: () => { if (open) this.playLevel(p.id); else sound.play('nouse'); },
        },
          el('span', { class: 'n', text: p.bonus ? '✕' : String(p.page).padStart(2, '0') }),
          el('span', { class: 't', text: open ? p.title : (p.bonus ? `Misprint (needs ${BONUS_COST} ⊕)` : 'not yet printed') }),
          el('span', { class: 'dots' }),
          el('span', { class: 'marks', text: open ? marks : '' }),
          el('span', { class: 'pg', text: p.bonus ? 'x' : `p.${(is.n - 1) * 8 + p.page}` }));
        block.append(row);
      });
      (k < 2 ? left : right).append(block);
    });
    const s = this.sheet('contents',
      this.stampTitle('CONTENTS', 62),
      el('div', { class: 'total' }, `Registration marks ⊕ ${this.totalMarks()} / ${this.order.length * 3}`, el('br'), el('span', { class: 'mono-sm', text: `Misprint pages open at ${BONUS_COST} ⊕ in their issue` })),
      cols,
      el('div', { class: 'back-row' }, el('button', { class: 'btn small', onclick: () => this.showCover() }, '◂ Cover'), el('button', { class: 'btn small plain', onclick: () => this.showColophon() }, 'Colophon')),
    );
    this.go(s, 'turn');
  }

  showHowTo() {
    const s = this.sheet('howto',
      this.stampTitle('HOW TO READ', 58),
      el('div', { class: 'body' },
        el('div', {},
          el('h4', { text: 'The rule' }),
          el('p', {}, 'This zine is printed in two inks. Pinky can only stand on pink ink, and Teal can only stand on teal. You fall straight through the other colour. Where the two inks overlap they make purple, and purple holds you both. Black ink is solid for everyone.'),
          inkRuleDiagram(),
          el('h4', { style: 'margin-top:12px', text: 'The goal' }),
          el('p', {}, 'Both blots must stand on the stapled spine at the same time. Each page also hides 3 registration marks ⊕ to collect.'),
        ),
        el('div', {},
          el('h4', { text: 'Things on the page' }),
          el('ul', {},
            el('li', {}, el('b', { text: 'Levers, cords & rollers' }), ' slide a whole ink layer a few squares, like a wonky print run. Platforms appear, vanish or turn purple.'),
            el('li', {}, el('b', { text: 'Rubber stamps' }), ' press a square of your own ink in front of you.'),
            el('li', {}, el('b', { text: 'Wet ink' }), ' is slippery until it dries.'),
            el('li', {}, el('b', { text: 'Halftone dots' }), ' crumble if you stand on them, then grow back.'),
            el('li', {}, el('b', { text: 'Paper folds' }), ' can be jumped up through from below.'),
            el('li', {}, el('b', { text: 'Staples' }), ' open gates while someone stands on them.'),
            el('li', {}, el('b', { text: 'The paper cutter' }), ' snips you back to the start of the page. No harm done!'),
            el('li', {}, el('b', { text: 'Page corners' }), ' turn the page: pink becomes teal and teal becomes pink.'),
          ),
          el('p', {}, 'There\'s no clock. Restart (R) whenever you like, and undo (Z) the last shift.'),
          el('p', { class: 'smallprint' }, this.controlsText()),
        ),
      ),
      el('div', { class: 'back-row' }, el('button', { class: 'btn small', onclick: () => this.showCover() }, '◂ Cover'), el('button', { class: 'btn small', onclick: () => this.showContents() }, 'Contents')),
    );
    this.go(s, 'turn');
  }

  controlsText() {
    const b = (g, a) => this.input.bindText(g, a);
    return `Pinky: ${b('p1', 'left')} ${b('p1', 'right')} move, ${b('p1', 'jump')} jump, ${b('p1', 'use')} use. Teal: ${b('p2', 'left')} ${b('p2', 'right')} move, ${b('p2', 'jump')} jump, ${b('p2', 'use')} use. One player: either set of keys, ${b('any', 'swap')} swaps blot. ${b('any', 'pause')} pause · ${b('any', 'restart')} restart · ${b('any', 'undo')} undo. Gamepads: stick/d-pad, A jump, X use, Y swap, LB undo, Start pause.`;
  }

  showColophon(fromPause = false) {
    const st = this.settings;
    const tick = (label, on, fn) => el('button', { class: 'tick', role: 'checkbox', 'aria-checked': String(!!on), onclick: (e) => { const v = e.currentTarget.getAttribute('aria-checked') !== 'true'; e.currentTarget.setAttribute('aria-checked', String(v)); fn(v); sound.play('click'); this.persist(); } }, el('span', { class: 'box' }), label);
    const radio = (label, on, fn) => el('button', { class: 'tick', role: 'radio', 'aria-checked': String(!!on), onclick: (e) => { for (const b of e.currentTarget.parentNode.querySelectorAll('.tick')) b.setAttribute('aria-checked', String(b === e.currentTarget)); fn(); sound.play('click'); this.persist(); } }, el('span', { class: 'box' }), label);
    const slider = (label, v, fn) => el('label', { class: 'opt' }, label, el('input', { type: 'range', min: 0, max: 1, step: 0.05, value: v, oninput: (e) => { fn(+e.target.value); }, onchange: () => this.persist() }));
    const keysTable = el('table', { class: 'keys' });
    const renderKeys = () => {
      keysTable.innerHTML = '';
      keysTable.append(el('tr', {}, el('th', { text: 'Action' }), el('th', { text: 'Key' }), el('th', { text: 'Also' })));
      const rows = [['p1', 'Pinky'], ['p2', 'Teal'], ['any', 'Anyone']];
      for (const [g, who] of rows) {
        for (const a of Object.keys(this.input.binds[g])) {
          const cells = [0, 1].map((slot) => {
            const code = this.input.binds[g][a][slot];
            const btn = el('button', { class: 'keycap', 'aria-label': `${who} ${ACTION_NAMES[a]}, key ${slot + 1}: ${keyLabel(code)}. Press to change.` }, keyLabel(code));
            btn.addEventListener('click', () => {
              btn.classList.add('listening'); btn.textContent = 'press…';
              this.input.listen((newCode) => {
                const list = this.input.binds[g][a];
                if (newCode) {
                  // a key does one job: take it off anything else
                  for (const gg of Object.values(this.input.binds)) for (const keys of Object.values(gg)) { const i = keys.indexOf(newCode); if (i >= 0) keys.splice(i, 1); }
                  list[slot] = newCode;
                } else list.splice(slot, 1);
                this.input.binds[g][a] = list.filter(Boolean);
                this.save.binds = cloneBinds(this.input.binds);
                this.persist();
                renderKeys();
              });
            });
            return el('td', {}, btn);
          });
          keysTable.append(el('tr', {}, el('td', { text: `${who}: ${ACTION_NAMES[a]}` }), ...cells));
        }
      }
    };
    renderKeys();
    const s = this.sheet('colophon',
      this.stampTitle('COLOPHON', 58),
      el('div', { class: 'body' },
        el('div', {},
          el('p', { class: 'smallprint' }, 'Overprint was printed on a duplicator in two spot inks, fluorescent pink and teal, with a black key plate, on off-white recycled paper. Set in a typewriter face and hand-cut block letters. Every page, sound and smudge is made in code.'),
          el('div', { class: 'lbl', text: 'Readers' }),
          el('div', { class: 'opt', role: 'radiogroup' }, radio('Two players', st.players === 2, () => { st.players = 2; this.refreshMode(); }), radio('One player', st.players === 1, () => { st.players = 1; this.refreshMode(); })),
          el('div', { class: 'lbl', text: 'Inks' }),
          el('div', { class: 'opt', role: 'radiogroup' },
            radio('Pink & teal', !st.safeInks, () => { st.safeInks = false; this.applySettings(); this.rebuildAfterInk(fromPause); }),
            radio('Colour-blind safe (+ patterns)', st.safeInks, () => { st.safeInks = true; this.applySettings(); this.rebuildAfterInk(fromPause); })),
          el('div', { class: 'lbl', text: 'Sound' }),
          el('div', { class: 'opt' }, tick('Sound on', !st.muted, (v) => { st.muted = !v; sound.setMuted(st.muted); this.refreshHud(); })),
          slider('Volume ', st.volume, (v) => { st.volume = v; sound.setVolume(v); }),
          slider('Duplicator hum ', st.hum, (v) => { st.hum = v; sound.setHum(v); }),
          el('div', { class: 'lbl', text: 'Page' }),
          el('div', { class: 'opt' }, tick('Show controls on early pages', st.hints, (v) => { st.hints = v; })),
          el('div', { class: 'opt' }, el('button', { class: 'btn small', onclick: () => this.toggleFullscreen() }, 'Fullscreen'), el('button', { class: 'btn small', onclick: () => this.showAccount(fromPause) }, 'Account code')),
        ),
        el('div', {},
          el('div', { class: 'lbl', text: 'Keys (click one, then press a new key; Esc clears)' }),
          keysTable,
          el('div', { class: 'opt', style: 'margin-top:8px' }, el('button', { class: 'btn small plain', onclick: () => { this.input.binds = cloneBinds(DEFAULT_BINDS); this.save.binds = null; this.persist(); renderKeys(); } }, 'Reset keys')),
          el('p', { class: 'smallprint' }, 'Gamepads work too: plug in two and each player gets one. Stick or d-pad moves, A jumps, X uses, Y swaps blots, LB undoes, Start pauses.'),
        ),
      ),
      el('div', { class: 'back-row' }, fromPause
        ? el('button', { class: 'btn small', onclick: () => this.closeOverlay() }, '◂ Back to the page')
        : el('button', { class: 'btn small', onclick: () => this.showCover() }, '◂ Cover')),
    );
    if (fromPause) { this.openOverlay(s, 'slide'); return; }
    this.go(s, 'turn');
  }

  rebuildAfterInk(fromPause) {
    this.view.invalidate();
    if (!fromPause) setTimeout(() => this.showColophon(), 0);
  }

  showAccount(fromPause = false) {
    const nick = el('input', { class: 'field', maxlength: 16, value: this.save.nick, placeholder: 'e.g. Blot Fan 7', 'aria-label': 'Nickname', autocomplete: 'off', spellcheck: 'false' });
    nick.addEventListener('input', () => { this.save.nick = nick.value.replace(/[^\p{L}\p{N} _.-]/gu, '').slice(0, 16); this.persist(); });
    const codeOut = el('textarea', { class: 'field', readonly: true, 'aria-label': 'Your account code' });
    const codeIn = el('textarea', { class: 'field', placeholder: 'Paste an OP1. code here', 'aria-label': 'Paste an account code' });
    const status1 = el('div', { class: 'status', role: 'status' }), status2 = el('div', { class: 'status', role: 'status' });
    const make = async () => { codeOut.value = await exportCode(this.save); return codeOut.value; };
    const file = el('input', { type: 'file', accept: '.txt,text/plain', class: 'sr', 'aria-hidden': 'true' });
    file.addEventListener('change', async () => {
      const f = file.files && file.files[0];
      if (!f) return;
      codeIn.value = (await f.text()).trim();
      file.value = '';
      load();
    });
    const load = async () => {
      try {
        const incoming = await parseCode(codeIn.value);
        this.save = store.mergeSaves(this.save, incoming);
        if (this.save.binds) this.applyBinds(this.save.binds);
        this.persist();
        this.applySettings();
        nick.value = this.save.nick;
        status2.textContent = `Loaded! ${this.totalMarks()} ⊕ and ${Object.values(this.save.progress).filter((p) => p.done).length} pages finished.`;
        sound.play('stamp');
      } catch (e) {
        status2.textContent = e.message;
        sound.play('nouse');
      }
    };
    const s = this.sheet('account',
      this.stampTitle('SUBSCRIPTION CARD', 50),
      el('div', { class: 'body' },
        el('div', {},
          el('div', { class: 'lbl', text: 'Nickname' }),
          nick,
          el('div', { class: 'note-tape', text: "Don't use your real name. Make one up!" }),
          el('p', { class: 'smallprint' }, 'Your progress lives in this browser. To carry it to another computer, make an account code here and load it there. Nothing is sent anywhere: the code is the save.'),
          el('div', { class: 'row' },
            el('button', { class: 'btn small', onclick: async () => { await make(); status1.textContent = 'Here is your code.'; } }, 'Make my code'),
            el('button', { class: 'btn small', onclick: async () => {
              const c = codeOut.value || await make();
              try { await navigator.clipboard.writeText(c); status1.textContent = 'Copied!'; } catch { codeOut.select(); status1.textContent = 'Select the code and copy it (Ctrl+C).'; }
            } }, 'Copy'),
            el('button', { class: 'btn small', onclick: async () => {
              const c = codeOut.value || await make();
              const a = el('a', { href: URL.createObjectURL(new Blob([c + '\n'], { type: 'text/plain' })), download: `overprint-${(this.save.nick || 'reader').replace(/\s+/g, '-').toLowerCase()}.txt` });
              document.body.append(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
              status1.textContent = 'Saved as a .txt file.';
            } }, 'Download .txt'),
          ),
          codeOut, status1,
        ),
        el('div', {},
          el('div', { class: 'lbl', text: 'Load a code' }),
          codeIn,
          el('div', { class: 'row' },
            el('button', { class: 'btn small', onclick: load }, 'Load'),
            el('button', { class: 'btn small', onclick: () => file.click() }, 'Upload .txt'),
            file,
          ),
          status2,
          el('p', { class: 'smallprint' }, 'Loading keeps the best of both: any page finished or mark found on either copy counts.'),
        ),
      ),
      el('div', { class: 'back-row' }, el('button', { class: 'btn small', onclick: () => (fromPause ? this.showColophon(true) : this.showColophon()) }, '◂ Colophon')),
    );
    if (fromPause) { this.openOverlay(s, 'slide'); return; }
    this.go(s, 'turn');
  }

  toggleFullscreen() {
    try {
      if (document.fullscreenElement) document.exitFullscreen();
      else (document.documentElement.requestFullscreen || document.documentElement.webkitRequestFullscreen).call(document.documentElement).catch?.(() => {});
    } catch { /* not allowed here (e.g. iframe without allowfullscreen) */ }
  }

  // ---------- overlays during play ----------
  openOverlay(node, how) {
    this.closeOverlay(true);
    this.overlay = node;
    this.ui.append(node);
    if (how === 'slide') node.classList.add('slide-in');
    setTimeout(() => { const f = node.querySelector('.item, .btn, button'); if (f && !this.isTouch) f.focus({ preventScroll: true }); }, 60);
  }
  closeOverlay(silent) {
    if (this.overlay) { this.overlay.remove(); this.overlay = null; }
    if (!silent) { this.paused = false; this.input.capture = true; this.canvas.focus?.(); }
  }

  pause() {
    if (!this.game || this.game.done) return;
    this.paused = true;
    this.input.capture = false;
    sound.play('rustle');
    const k = (g, a) => this.input.bindText(g, a);
    const item = (label, key, fn) => el('button', { class: 'item', onclick: fn }, el('span', { text: label }), el('span', { class: 'k', text: key }));
    const node = el('div', { class: 'overlay', style: 'position:absolute;inset:0' },
      el('div', { class: 'dim', onclick: () => this.resume() }),
      el('div', { class: 'sticky', role: 'dialog', 'aria-label': 'Paused' },
        headline('PAUSED', { size: 40, inks: ['key'] }),
        item('Back to the page', k('any', 'pause'), () => this.resume()),
        item('Start page again', k('any', 'restart'), () => { this.resume(); this.restart(); }),
        item('Undo last shift', k('any', 'undo'), () => { this.resume(); this.undo(); }),
        item('Contents', '', () => { this.closeOverlay(true); this.showContents(); }),
        item('Colophon (settings)', '', () => this.showColophon(true)),
        item('Back to the cover', '', () => { this.closeOverlay(true); this.showCover(); }),
      ),
    );
    this.openOverlay(node);
  }
  resume() { this.closeOverlay(); }

  // ---------- playing ----------
  playLevel(id) {
    const data = this.levels.get(id);
    if (!data) return;
    let L;
    try { L = parseLevel(data); } catch (e) { console.error(e); return; }
    this.closeOverlay(true);
    this.levelId = id;
    this.game = new Game(L);
    this.view.setGame(this.game);
    this.active = 'pinky';
    this.paused = false;
    this.doneShown = false;
    this.input.capture = true;
    this.refreshMode();
    // the page we were on turns away to reveal the printed page
    const blank = this.sheet('playing');
    blank.style.background = 'transparent';
    blank.style.pointerEvents = 'none';
    this.go(blank, 'turn');
    this.hudbar.hidden = false;
    this.touchEl.hidden = !this.isTouch;
    this.refreshHud();
    this.updateHints();
    this.acc = 0;
  }

  endGame() {
    this.game = null;
    this.view.setGame && (this.view.game = null);
    this.paused = false;
    this.input.capture = false;
    this.closeOverlay(true);
  }

  refreshMode() {
    const solo = this.settings.players === 1;
    this.view.active = solo ? this.active : null;
    this.touchEl.querySelector('.t-swap')?.toggleAttribute('hidden', !solo);
    this.hudbar.querySelector('[data-a=swap]')?.toggleAttribute('hidden', !solo);
    this.updateHints();
  }

  updateHints() {
    const d = this.game && this.game.L;
    if (!d) return;
    const early = d.issue === 1 && !d.bonus && d.page <= 4;
    const show = this.settings.hints && (early || d.hint);
    const k = (g, a) => this.input.bindText(g, a);
    if (!show) { this.view.hints = []; return; }
    let hints;
    if (this.input.lastDevice === 'touch') hints = ['◀ ▶ move', 'JUMP', 'USE: levers & stamps', 'SWAP: other blot'];
    else if (this.settings.players === 1) hints = [`${k('p1', 'left')} ${k('p1', 'right')} or ${k('p2', 'left')} ${k('p2', 'right')} move · ${k('p1', 'jump')}/${k('p2', 'jump')} jump · ${k('p1', 'use')}/${k('p2', 'use')} use`, `${k('any', 'swap')} swap blot`, `${k('any', 'restart')} restart · ${k('any', 'undo')} undo`];
    else hints = [`PINKY ${k('p1', 'left')} ${k('p1', 'right')} ${k('p1', 'jump')} jump ${k('p1', 'use')} use`, `TEAL ${k('p2', 'left')} ${k('p2', 'right')} ${k('p2', 'jump')} jump ${k('p2', 'use')} use`, `${k('any', 'restart')} restart · ${k('any', 'undo')} undo · ${k('any', 'pause')} pause`];
    if (d.hint) hints = early ? [d.hint, ...hints.slice(0, 2)] : [d.hint];
    this.view.hints = hints;
  }

  restart() {
    if (!this.game) return;
    this.game.restart();
    this.view.setGame(this.game);
    this.doneShown = false;
    this.closeOverlay(true);
    this.paused = false;
    sound.play('rustle');
  }

  undo() {
    if (!this.game) return;
    if (this.game.undo()) sound.play('undo'); else sound.play('nouse');
  }

  swap() {
    if (this.settings.players !== 1 || !this.game) return;
    this.active = this.active === 'pinky' ? 'teal' : 'pinky';
    this.view.active = this.active;
    sound.play('click');
  }

  toggleMute() {
    this.settings.muted = !this.settings.muted;
    sound.setMuted(this.settings.muted);
    this.persist();
    this.refreshHud();
  }

  buildHud() {
    const b = (a, icon, label, fn) => el('button', { class: 'hb', 'data-a': a, 'aria-label': label, title: label, onclick: (e) => { e.currentTarget.blur(); fn(); } }, icon, el('small', { text: label.split(' ')[0] }));
    this.hudbar.append(
      b('pause', 'Ⅱ', 'Pause', () => this.pause()),
      b('undo', '↶', 'Undo shift', () => this.undo()),
      b('restart', '↻', 'Restart page', () => this.restart()),
      b('swap', '⇄', 'Swap blot', () => this.swap()),
      b('mute', '♪', 'Sound', () => this.toggleMute()),
      b('full', '⛶', 'Fullscreen', () => this.toggleFullscreen()),
    );
  }
  refreshHud() {
    const m = this.hudbar.querySelector('[data-a=mute]');
    if (m) m.classList.toggle('off', this.settings.muted);
    const u = this.hudbar.querySelector('[data-a=undo]');
    if (u) u.disabled = !(this.game && this.game.canUndo());
  }

  buildTouch() {
    const tab = (cls, a, label, sub) => {
      const t = el('div', { class: `tab ${cls}`, role: 'button', 'aria-label': sub || label }, el('div', {}, label, sub ? el('small', { text: sub }) : null));
      const on = (e) => { e.preventDefault(); sound.unlock(); t.classList.add('on'); if (a === 'swap') this.swap(); else this.input.setTouch(a, true); };
      const off = (e) => { e.preventDefault(); t.classList.remove('on'); if (a !== 'swap') this.input.setTouch(a, false); };
      t.addEventListener('pointerdown', on);
      t.addEventListener('pointerup', off);
      t.addEventListener('pointercancel', off);
      t.addEventListener('pointerleave', off);
      return t;
    };
    this.touchEl.append(
      tab('t-left', 'left', '◀'), tab('t-right', 'right', '▶'),
      tab('t-use', 'use', '✦', 'USE'), tab('t-jump', 'jump', '▲', 'JUMP'), tab('t-swap', 'swap', '⇄', 'SWAP'),
    );
  }

  onKey(e) {
    if (this.overlay && this.paused) {
      if (this.input.actionsFor(e.code).includes('any.pause')) { e.preventDefault(); this.resume(); }
      return;
    }
    if (!this.game) {
      if (e.code === 'Escape' && this.screen && !this.screen.classList.contains('cover')) this.showCover();
    }
  }

  showDone() {
    const g = this.game, L = g.L;
    const pr = this.prog(L.id);
    const marks = g.marks.map((m, i) => m || pr.marks[i]);
    this.save.progress[L.id] = { done: true, marks };
    this.persist();
    const idx = this.order.findIndex((p) => p.id === L.id);
    const next = this.order.slice(idx + 1).find((p) => this.unlocked(p.id));
    const got = g.marks.filter(Boolean).length;
    const node = el('div', { class: 'overlay', style: 'position:absolute;inset:0' },
      el('div', { class: 'slip', role: 'dialog', 'aria-label': 'Page bound' },
        el('div', { class: 'line' },
          el('span', { text: `${L.bonus ? 'Misprint' : 'Page ' + L.page} bound!` }),
          el('span', { class: 'marks', text: g.marks.map((m) => (m ? '⊕' : '○')).join(' ') }),
          el('span', { class: 'mono-sm', text: got === 3 ? 'every mark!' : `${got}/3 marks` })),
        el('div', { class: 'row', style: 'margin:0' },
          next ? el('button', { class: 'btn', onclick: () => this.playLevel(next.id) }, 'Next page ▸') : el('button', { class: 'btn', onclick: () => this.showContents() }, 'The end! Contents ▸'),
          el('button', { class: 'btn small', onclick: () => this.restart() }, 'Again'),
          el('button', { class: 'btn small', onclick: () => this.showContents() }, 'Contents')),
      ),
    );
    this.openOverlay(node);
  }

  // ---------- the loop ----------
  frame(now) {
    const dt = Math.min(0.1, (now - this.last) / 1000);
    this.last = now;
    const inp = this.input;
    inp.pollPads();
    if (this.game && !this.paused) {
      // global actions
      if (inp.globalPressed('pause')) { inp.endStep(); this.pause(); }
      else {
        if (inp.globalPressed('restart')) this.restart();
        if (inp.globalPressed('undo')) this.undo();
        if (inp.globalPressed('swap')) this.swap();
        if (inp.globalPressed('mute')) this.toggleMute();
      }
    } else if (this.game && this.paused && inp.padPressed(0, 'pause')) this.resume();
    if (!this.game || this.overlay) this.padMenu();
    let frameEv = { pinky: {}, teal: {} };
    if (this.game && !this.paused) {
      this.acc += dt;
      let steps = 0;
      const solo = this.settings.players === 1;
      while (this.acc >= DT && steps < 5) {
        const inputs = {};
        if (solo) inputs[this.active] = inp.read('p1', true);
        else { inputs.pinky = inp.read('p1', false); inputs.teal = inp.read('p2', false); }
        const evs = this.game.step(inputs);
        inp.endStep();
        this.handleEvents(evs, frameEv);
        this.acc -= DT; steps++;
      }
      if (steps === 5) this.acc = 0;
      if (this.game && this.game.done && !this.doneShown && this.game.doneT > 0.7) { this.doneShown = true; this.showDone(); }
      this.refreshHud();
    } else {
      inp.endStep();
    }
    if (this.game) this.view.draw(dt, frameEv);
    requestAnimationFrame((t) => this.frame(t));
  }

  handleEvents(evs, frameEv) {
    if (!evs.length) return;
    this.view.onEvents(evs);
    for (const e of evs) {
      if (e.who && frameEv[e.who]) {
        if (e.type === 'jump') frameEv[e.who].jump = true;
        if (e.type === 'land') frameEv[e.who].land = true;
      }
      const map = { jump: 'jump', land: 'land', shift: 'shift', turn: 'turn', undo: 'undo', stamp: 'stamp', mark: 'mark', snip: 'snip', crumble: 'crumble', nouse: 'nouse', done: 'done' };
      if (map[e.type]) sound.play(map[e.type]);
    }
  }

  // Basic gamepad menu navigation: up/down moves focus, A clicks, B goes back.
  padMenu() {
    const inp = this.input;
    const root = this.overlay || this.screen;
    if (!root) return;
    const items = [...root.querySelectorAll('button:not([disabled]):not([hidden]), input, textarea')].filter((e) => e.offsetParent !== null);
    if (!items.length) return;
    let i = items.indexOf(document.activeElement);
    if (inp.padPressed(0, 'down') || inp.padPressed(0, 'right')) { i = (i + 1) % items.length; items[i].focus(); }
    if (inp.padPressed(0, 'up') || inp.padPressed(0, 'left')) { i = (i - 1 + items.length) % items.length; items[i].focus(); }
    if (inp.padPressed(0, 'jump') && document.activeElement && document.activeElement.click) document.activeElement.click();
    if (inp.padPressed(0, 'use') && !this.game) this.showCover();
  }
}

export { CHARS };
