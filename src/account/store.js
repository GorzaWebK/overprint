// Saved progress, settings and key bindings, kept in localStorage (when the
// browser allows it: private windows and locked-down school laptops may not).

const KEY = 'overprint.save.v1';

export function defaultSave() {
  return {
    nick: '',
    progress: {},          // { '1-1': { done: true, marks: [true,false,true] } }
    settings: { muted: false, volume: 0.8, hum: 0.5, safeInks: false, hints: true, players: 2 },
    binds: null,           // null = defaults
  };
}

const ID = /^[0-9]-(?:[0-9]|x)$/;

// Make any loaded object safe to use: unknown keys dropped, types checked.
export function cleanSave(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const s = defaultSave();
  if (typeof raw.nick === 'string') s.nick = raw.nick.replace(/[^\p{L}\p{N} _.-]/gu, '').slice(0, 16);
  if (raw.progress && typeof raw.progress === 'object') {
    for (const [id, p] of Object.entries(raw.progress)) {
      if (!ID.test(id) || !p || typeof p !== 'object') continue;
      const marks = Array.isArray(p.marks) ? [0, 1, 2].map((i) => !!p.marks[i]) : [false, false, false];
      s.progress[id] = { done: !!p.done, marks };
    }
  }
  const st = raw.settings;
  if (st && typeof st === 'object') {
    if (typeof st.muted === 'boolean') s.settings.muted = st.muted;
    if (typeof st.safeInks === 'boolean') s.settings.safeInks = st.safeInks;
    if (typeof st.hints === 'boolean') s.settings.hints = st.hints;
    if (st.players === 1 || st.players === 2) s.settings.players = st.players;
    for (const k of ['volume', 'hum']) if (typeof st[k] === 'number' && st[k] >= 0 && st[k] <= 1) s.settings[k] = st[k];
  }
  if (raw.binds && typeof raw.binds === 'object') {
    const b = {};
    let ok = true;
    for (const g of ['p1', 'p2', 'any']) {
      if (!raw.binds[g] || typeof raw.binds[g] !== 'object') { ok = false; break; }
      b[g] = {};
      for (const [a, keys] of Object.entries(raw.binds[g])) {
        if (!Array.isArray(keys)) continue;
        b[g][a] = keys.filter((k) => typeof k === 'string' && k.length < 24).slice(0, 2);
      }
    }
    if (ok) s.binds = b;
  }
  return s;
}

export function load() {
  try {
    const txt = localStorage.getItem(KEY);
    if (!txt) return defaultSave();
    return cleanSave(JSON.parse(txt)) || defaultSave();
  } catch {
    return defaultSave();
  }
}

export function save(s) {
  try { localStorage.setItem(KEY, JSON.stringify(s)); return true; } catch { return false; }
}

// Merge two saves (keep the best of each page) when loading a code.
export function mergeSaves(a, b) {
  const out = cleanSave(JSON.parse(JSON.stringify(b))) || defaultSave();
  for (const [id, p] of Object.entries(a.progress || {})) {
    const q = out.progress[id];
    if (!q) { out.progress[id] = p; continue; }
    q.done = q.done || p.done;
    q.marks = q.marks.map((m, i) => m || p.marks[i]);
  }
  if (!out.nick) out.nick = a.nick;
  return out;
}
