// Every sound is synthesised with WebAudio: roller thunks, paper rustle, stamp
// thuds and the soft hum of the duplicator in the background. Nothing in the game
// depends on sound; muted, it plays exactly the same.

let ctx = null, master = null, humGain = null, noiseBuf = null;
let muted = false, volume = 0.8, humLevel = 0.5;
let humNodes = null;

function ensure() {
  if (ctx) return ctx;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  try { ctx = new AC(); } catch { return null; }
  master = ctx.createGain();
  master.gain.value = muted ? 0 : volume;
  master.connect(ctx.destination);
  noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 1.5, ctx.sampleRate);
  const d = noiseBuf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  return ctx;
}

export function unlock() {
  const c = ensure();
  if (c && c.state === 'suspended') c.resume().catch(() => {});
}

export function setMuted(m) {
  muted = m;
  if (master) master.gain.setTargetAtTime(m ? 0 : volume, ctx.currentTime, 0.03);
}
export function isMuted() { return muted; }
export function setVolume(v) { volume = v; if (master && !muted) master.gain.setTargetAtTime(v, ctx.currentTime, 0.03); }
export function setHum(v) { humLevel = v; if (humGain) humGain.gain.setTargetAtTime(v * 0.05, ctx.currentTime, 0.2); }

function noise(t, dur, { freq = 1200, q = 0.8, type = 'bandpass', gain = 0.3, attack = 0.005, decay } = {}) {
  const src = ctx.createBufferSource();
  src.buffer = noiseBuf;
  src.playbackRate.value = 0.8 + Math.random() * 0.4;
  const f = ctx.createBiquadFilter();
  f.type = type; f.frequency.value = freq; f.Q.value = q;
  const g = ctx.createGain();
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(gain, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0008, t + (decay || dur));
  src.connect(f); f.connect(g); g.connect(master);
  src.start(t, Math.random() * 0.5, dur + 0.1);
  return f;
}

function tone(t, f0, f1, dur, { type = 'sine', gain = 0.3, attack = 0.004 } = {}) {
  const o = ctx.createOscillator();
  o.type = type;
  o.frequency.setValueAtTime(f0, t);
  if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(gain, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
  o.connect(g); g.connect(master);
  o.start(t); o.stop(t + dur + 0.05);
}

const SFX = {
  jump(t) { tone(t, 330, 560, 0.12, { type: 'triangle', gain: 0.09 }); noise(t, 0.06, { freq: 3000, gain: 0.04 }); },
  land(t) { noise(t, 0.08, { freq: 500, type: 'lowpass', gain: 0.12 }); tone(t, 140, 70, 0.08, { gain: 0.08 }); },
  step(t) { noise(t, 0.03, { freq: 2400, q: 2, gain: 0.025 }); },
  // a whole plate sliding: drum thunk, then a dry paper slide
  shift(t) {
    tone(t, 90, 48, 0.28, { gain: 0.32 });
    noise(t, 0.05, { freq: 260, type: 'lowpass', gain: 0.3 });
    const f = noise(t + 0.03, 0.3, { freq: 900, q: 0.6, gain: 0.12, attack: 0.04 });
    f.frequency.linearRampToValueAtTime(2600, t + 0.3);
    tone(t + 0.29, 120, 70, 0.1, { gain: 0.18 });
  },
  undo(t) {
    const f = noise(t, 0.25, { freq: 2400, q: 0.6, gain: 0.1, attack: 0.03 });
    f.frequency.linearRampToValueAtTime(800, t + 0.25);
    tone(t + 0.22, 110, 60, 0.1, { gain: 0.2 });
  },
  // page turn: a long rustle with a flap at the end
  turn(t) {
    const f = noise(t, 0.4, { freq: 1500, q: 0.5, gain: 0.16, attack: 0.08 });
    f.frequency.linearRampToValueAtTime(4000, t + 0.3);
    noise(t + 0.32, 0.08, { freq: 700, gain: 0.2 });
  },
  stamp(t) {
    tone(t, 180, 55, 0.18, { gain: 0.38 });
    noise(t, 0.04, { freq: 1800, q: 1, gain: 0.25 });
    noise(t + 0.02, 0.12, { freq: 300, type: 'lowpass', gain: 0.2 });
  },
  mark(t) {
    [880, 1320, 1760].forEach((f, i) => tone(t + i * 0.05, f, f, 0.22, { type: 'triangle', gain: 0.06 }));
  },
  snip(t) {
    noise(t, 0.05, { freq: 5000, q: 3, gain: 0.2 });
    noise(t + 0.07, 0.05, { freq: 6000, q: 3, gain: 0.16 });
    tone(t + 0.1, 600, 300, 0.15, { type: 'triangle', gain: 0.06 });
  },
  crumble(t) { for (let i = 0; i < 5; i++) noise(t + i * 0.03, 0.04, { freq: 2000 + Math.random() * 3000, q: 4, gain: 0.05 }); },
  nouse(t) { tone(t, 200, 180, 0.06, { type: 'square', gain: 0.03 }); },
  click(t) { noise(t, 0.03, { freq: 3200, q: 1.5, gain: 0.08 }); tone(t, 700, 600, 0.03, { gain: 0.03 }); },
  rustle(t) {
    const f = noise(t, 0.35, { freq: 2200, q: 0.4, gain: 0.1, attack: 0.06 });
    f.frequency.linearRampToValueAtTime(3800, t + 0.3);
  },
  done(t) {
    SFX.stamp(t);
    [523, 659, 784, 1047].forEach((f, i) => tone(t + 0.2 + i * 0.09, f, f, 0.35, { type: 'triangle', gain: 0.07 }));
    SFX.rustle(t + 0.5);
  },
  gate(t) { tone(t, 220, 160, 0.1, { type: 'square', gain: 0.04 }); noise(t, 0.05, { freq: 800, gain: 0.06 }); },
};

export function play(name) {
  if (muted) return;
  const c = ensure();
  if (!c || c.state !== 'running' || !SFX[name]) return;
  try { SFX[name](c.currentTime + 0.005); } catch { /* ignore */ }
}

// The duplicator hum: a low, soft drone with a slow rotary "ka-chunk" swell.
// It's ambience only, at the same pace whatever is happening in the game.
export function startHum() {
  const c = ensure();
  if (!c || humNodes) return;
  humGain = c.createGain();
  humGain.gain.value = humLevel * 0.05;
  const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 420;
  const o1 = c.createOscillator(); o1.type = 'sawtooth'; o1.frequency.value = 55;
  const o2 = c.createOscillator(); o2.type = 'triangle'; o2.frequency.value = 110.6;
  const n = c.createBufferSource(); n.buffer = noiseBuf; n.loop = true;
  const nf = c.createBiquadFilter(); nf.type = 'bandpass'; nf.frequency.value = 900; nf.Q.value = 0.7;
  const ng = c.createGain(); ng.gain.value = 0.25;
  // drum rotation: tremolo at ~0.8 Hz
  const lfo = c.createOscillator(); lfo.frequency.value = 0.8;
  const lfoG = c.createGain(); lfoG.gain.value = 0.35;
  const amp = c.createGain(); amp.gain.value = 0.65;
  lfo.connect(lfoG); lfoG.connect(amp.gain);
  o1.connect(lp); o2.connect(lp); n.connect(nf); nf.connect(ng); ng.connect(lp);
  lp.connect(amp); amp.connect(humGain); humGain.connect(master);
  [o1, o2, n, lfo].forEach((x) => x.start());
  humNodes = [o1, o2, n, lfo];
}
