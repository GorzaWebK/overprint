// A small level editor at ?editor: paint inks, key plate and parts onto the
// 32x18 grid, describe parts, check the page with the solver, try it, and copy
// out a level object to paste into src/levels/.

import { COLS, ROWS } from '../core/constants.js';
import { LEGEND, validateLevel, parseLevel } from '../core/level.js';
import { solveLevel } from '../core/solver.js';
import { ALL_LEVELS } from '../levels/index.js';
import { palette, multiply } from '../render/palette.js';
import { paperDataURL } from '../render/paper.js';

const KEY = 'overprint.editor.v1';
const T = 26;

const BRUSHES = [
  ['.', 'Paper (erase)'], ['#', 'Black key'], ['P', 'Pink'], ['T', 'Teal'], ['B', 'Purple (both)'],
  ['=', 'Fold (one-way)'], ['p', 'Pink halftone'], ['t', 'Teal halftone'], ['w', 'Wet pink'], ['v', 'Wet teal'],
  ['%', 'Black over pink'], ['&', 'Black over teal'], ['@', 'Black over both'],
  ['|', 'Spine (goal)'], ['+', 'Reg. mark'], ['1', 'Pinky start'], ['2', 'Teal start'], ['^', 'Cutter blade'],
];

function blank() {
  const map = [];
  for (let y = 0; y < ROWS; y++) {
    let row = '';
    for (let x = 0; x < COLS; x++) row += (x === 0 || y === 0 || x === COLS - 1 || y >= ROWS - 2) ? '#' : '.';
    map.push(row);
  }
  return { id: '9-1', issue: 9, page: 1, title: 'My Page', note: '', hint: '', stamps: { pinky: 0, teal: 0 }, parts: {}, map };
}

export function startEditor() {
  document.title = 'Overprint · level editor';
  let level;
  try { level = JSON.parse(localStorage.getItem(KEY)) || blank(); } catch { level = blank(); }
  let brush = '#';
  const P = palette();
  document.body.innerHTML = '';
  document.body.style.cssText = `overflow:auto;touch-action:auto;background:#2b2825;user-select:auto`;
  const style = document.createElement('style');
  style.textContent = `
    .ed{display:grid;grid-template-columns:auto 360px;gap:18px;padding:18px;font:13px "Courier New",Cousine,monospace;color:#24211f}
    .ed .pane{background:${P.paper} url(${paperDataURL()});background-size:560px 315px;padding:14px;box-shadow:0 8px 24px rgba(0,0,0,.4)}
    .ed h1{margin:0 0 8px;font-size:20px;letter-spacing:.1em}
    .ed button{font:bold 12px "Courier New",monospace;border:2px solid #24211f;background:${P.paper};padding:5px 8px;cursor:pointer;margin:2px}
    .ed button.on{background:#24211f;color:${P.paper}}
    .ed input,.ed textarea,.ed select{font:12px "Courier New",monospace;border:1.5px solid #24211f;background:transparent;padding:3px;width:100%;box-sizing:border-box}
    .ed textarea{height:130px}
    .ed label{display:block;margin:6px 0 2px;font-weight:bold}
    .ed .out{white-space:pre-wrap;font-size:12px;max-height:180px;overflow:auto;border-top:1px dashed #24211f;margin-top:8px;padding-top:6px}
    .ed canvas{cursor:crosshair;display:block}
  `;
  document.head.append(style);
  const root = document.createElement('div');
  root.className = 'ed';
  root.innerHTML = `
    <div class="pane">
      <h1>OVERPRINT · LEVEL EDITOR</h1>
      <div id="brushes"></div>
      <canvas id="grid" width="${COLS * T}" height="${ROWS * T}"></canvas>
      <div style="margin-top:8px">Left-drag paints, right-click erases. Letters not in the legend are parts: add a part below, then paint with its letter.</div>
    </div>
    <div class="pane">
      <label>Load an existing page</label>
      <select id="load"><option value="">—</option>${ALL_LEVELS.map((l) => `<option>${l.id}</option>`).join('')}</select>
      <label>id / title</label>
      <div style="display:flex;gap:6px"><input id="id" style="width:70px"><input id="title"></div>
      <label>Note printed at the top</label><input id="note">
      <label>Control hint (bottom margin)</label><input id="hint">
      <label>Stamps: Pinky / Teal</label>
      <div style="display:flex;gap:6px"><input id="sp" type="number" min="0" max="9"><input id="st" type="number" min="0" max="9"></div>
      <label>Parts (JSON). e.g. {"a":{"type":"lever","plate":"teal","dx":3,"dy":0}}</label>
      <textarea id="parts"></textarea>
      <div>
        <button id="check">Check with solver</button>
        <button id="play">Try it</button>
        <button id="copy">Copy as JS</button>
        <button id="new">New page</button>
      </div>
      <div class="out" id="out"></div>
    </div>`;
  document.body.append(root);
  const $ = (id) => root.querySelector('#' + id);
  const cv = $('grid'), ctx = cv.getContext('2d');

  const fields = () => {
    $('id').value = level.id; $('title').value = level.title; $('note').value = level.note || ''; $('hint').value = level.hint || '';
    $('sp').value = (level.stamps && level.stamps.pinky) || 0; $('st').value = (level.stamps && level.stamps.teal) || 0;
    $('parts').value = JSON.stringify(level.parts || {}, null, 1);
  };
  const readFields = () => {
    level.id = $('id').value.trim(); level.title = $('title').value; level.note = $('note').value; level.hint = $('hint').value;
    level.stamps = { pinky: +$('sp').value || 0, teal: +$('st').value || 0 };
    try { level.parts = JSON.parse($('parts').value || '{}'); $('parts').style.outline = ''; } catch { $('parts').style.outline = '2px solid red'; }
    const [a, b] = level.id.split('-');
    level.issue = +a || 9; level.page = +b || 1;
    persist(); renderBrushes();
  };
  const persist = () => { try { localStorage.setItem(KEY, JSON.stringify(level)); } catch { /* full or blocked */ } };

  function renderBrushes() {
    const box = $('brushes');
    box.innerHTML = '';
    const all = [...BRUSHES, ...Object.entries(level.parts || {}).map(([k, p]) => [k, `${p.type}${p.plate ? ' ' + p.plate : ''}`])];
    for (const [ch, name] of all) {
      const b = document.createElement('button');
      b.textContent = `${ch} ${name}`;
      if (ch === brush) b.className = 'on';
      b.onclick = () => { brush = ch; renderBrushes(); };
      box.append(b);
    }
  }

  function draw() {
    const pk = P.pink, tl = P.teal, pu = multiply(P.pink, P.teal);
    ctx.fillStyle = P.paper; ctx.fillRect(0, 0, cv.width, cv.height);
    ctx.font = `bold 13px "Courier New", monospace`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    level.map.forEach((row, y) => [...row].forEach((ch, x) => {
      const px = x * T, py = y * T;
      const col = { '#': P.key, '%': P.key, '&': P.key, '@': P.key, P: pk, T: tl, B: pu, p: pk, t: tl, w: pk, v: tl }[ch];
      const hidden = { '%': pk, '&': tl, '@': pu }[ch];
      if (hidden) { ctx.fillStyle = P.key; ctx.fillRect(px, py, T, T); ctx.fillStyle = hidden; ctx.fillRect(px + 8, py + 8, T - 16, T - 16); return; }
      if (col) {
        ctx.fillStyle = col;
        if (ch === 'p' || ch === 't') { for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { ctx.beginPath(); ctx.arc(px + 3 + i * 6.5, py + 3 + j * 6.5, 2.6, 0, 7); ctx.fill(); } }
        else ctx.fillRect(px, py, T, T);
      }
      if (ch === '=') { ctx.fillStyle = P.key; ctx.fillRect(px, py, T, 4); }
      if (ch === 'w' || ch === 'v') { ctx.fillStyle = P.paper; ctx.fillText('~', px + T / 2, py + T / 2); }
      const label = { '|': '|', '+': '⊕', 1: '1', 2: '2', '^': '▲' }[ch] || (level.parts && level.parts[ch] ? ch : '');
      if (label) { ctx.fillStyle = P.key; ctx.fillText(label, px + T / 2, py + T / 2 + 1); }
    }));
    ctx.strokeStyle = 'rgba(0,0,0,0.08)';
    for (let x = 0; x <= COLS; x++) { ctx.beginPath(); ctx.moveTo(x * T + 0.5, 0); ctx.lineTo(x * T + 0.5, cv.height); ctx.stroke(); }
    for (let y = 0; y <= ROWS; y++) { ctx.beginPath(); ctx.moveTo(0, y * T + 0.5); ctx.lineTo(cv.width, y * T + 0.5); ctx.stroke(); }
  }

  function paint(e, erase) {
    const r = cv.getBoundingClientRect();
    const x = Math.floor((e.clientX - r.left) / r.width * COLS), y = Math.floor((e.clientY - r.top) / r.height * ROWS);
    if (x < 0 || y < 0 || x >= COLS || y >= ROWS) return;
    const ch = erase ? '.' : brush;
    const row = level.map[y];
    if (row[x] === ch) return;
    level.map[y] = row.slice(0, x) + ch + row.slice(x + 1);
    persist(); draw();
  }
  let painting = 0;
  cv.addEventListener('contextmenu', (e) => e.preventDefault());
  cv.addEventListener('pointerdown', (e) => { painting = e.button === 2 ? 2 : 1; paint(e, painting === 2); });
  window.addEventListener('pointerup', () => { painting = 0; });
  cv.addEventListener('pointermove', (e) => { if (painting) paint(e, painting === 2); });

  for (const id of ['id', 'title', 'note', 'hint', 'sp', 'st', 'parts']) $(id).addEventListener('change', readFields);
  $('load').onchange = (e) => {
    const l = ALL_LEVELS.find((x) => x.id === e.target.value);
    if (l) { level = JSON.parse(JSON.stringify(l)); level.parts ||= {}; level.stamps ||= { pinky: 0, teal: 0 }; fields(); renderBrushes(); draw(); persist(); }
  };
  $('new').onclick = () => { level = blank(); fields(); renderBrushes(); draw(); persist(); };
  $('check').onclick = () => {
    readFields();
    const errs = validateLevel(level);
    if (errs.length) { $('out').textContent = 'Problems:\n- ' + errs.join('\n- '); return; }
    $('out').textContent = 'Solving…';
    setTimeout(() => {
      const r = solveLevel(parseLevel(level));
      $('out').textContent = r.solved
        ? `Finishable in ${r.steps.length} moves (${r.expanded} states).\nMarks reachable: ${r.marks.map((m) => (m ? 'yes' : 'NO')).join(', ')}\n\n${r.steps.map((s, i) => `${i + 1}. ${s}`).join('\n')}`
        : `Not finishable (${r.reason}). Marks reachable: ${(r.marks || []).map((m) => (m ? 'yes' : 'NO')).join(', ')}`;
    }, 20);
  };
  $('play').onclick = () => {
    readFields();
    const errs = validateLevel(level);
    if (errs.length) { $('out').textContent = 'Fix these first:\n- ' + errs.join('\n- '); return; }
    persist();
    window.open(location.pathname + '?play=editor', '_blank');
  };
  $('copy').onclick = async () => {
    readFields();
    const js = toJS(level);
    try { await navigator.clipboard.writeText(js); $('out').textContent = 'Copied! Paste it into one of the src/levels/issueN.js files.\n\n' + js; } catch { $('out').textContent = js; }
  };
  fields(); renderBrushes(); draw();
}

export function toJS(l) {
  const parts = Object.keys(l.parts || {}).length ? `\n    parts: ${JSON.stringify(l.parts)},` : '';
  const stamps = (l.stamps && (l.stamps.pinky || l.stamps.teal)) ? `\n    stamps: ${JSON.stringify(l.stamps)},` : '';
  return `  {
    id: '${l.id}', issue: ${l.issue}, page: ${l.page}, title: ${JSON.stringify(l.title)},
    note: ${JSON.stringify(l.note || '')},${l.hint ? `\n    hint: ${JSON.stringify(l.hint)},` : ''}${stamps}${parts}
    map: [
${l.map.map((r) => `      '${r}',`).join('\n')}
    ],
  },`;
}

export { LEGEND };
