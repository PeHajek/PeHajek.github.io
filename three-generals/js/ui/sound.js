import { BOOM, RATE, render, echo } from './boom.js';
// Zvuky skládané v kódu (Web Audio), žádné nahrávky. Zbraně a výbuchy jsou v boom.js, tady jsou ostatní. Prohlížeč dovolí zvuk až po prvním kliknutí nebo stisku klávesy.
// Tvar zvuku: šum [délka, síla, filtr, kmitočet od, do] a tóny [začátek, délka, kmitočet od, do, síla, tvar]
const S = {
  paprsek: { n: [[0, 0.45, 0.5, 'bandpass', 2600, 1800]], t: [[0, 0.42, 620, 560, 0.22, 'sawtooth'], [0, 0.42, 62, 55, 0.7, 'sine']] }, prach: { n: [[0, 0.35, 0.3, 'lowpass', 600, 150]] }, prelet: { n: [[0, 1.5, 0.7, 'bandpass', 300, 1500]], t: [[0, 1.4, 210, 90, 0.2, 'sawtooth']] },
  penize: { t: [[0, 0.07, 1300, 1300, 0.2, 'triangle'], [0.07, 0.12, 1750, 1750, 0.2, 'triangle']] }, hodnost: { t: [[0, 0.1, 660, 660, 0.25, 'triangle'], [0.1, 0.1, 880, 880, 0.25, 'triangle'], [0.2, 0.22, 1320, 1320, 0.25, 'triangle']] },
  pumy: { n: [[0, 0.9, 0.14, 'bandpass', 1100, 420]], t: [[0, 1, 1350, 430, 0.1, 'sine']] }, obsazeno: { n: [[0, 0.09, 0.5, 'bandpass', 2400, 900], [0.16, 0.07, 0.4, 'bandpass', 3200, 1500]], t: [[0, 0.1, 210, 120, 0.4, 'triangle'], [0.3, 0.11, 523, 523, 0.26, 'triangle'], [0.42, 0.11, 698, 698, 0.26, 'triangle'], [0.54, 0.26, 1047, 1047, 0.26, 'triangle']] },
  klik: { t: [[0, 0.035, 520, 380, 0.16, 'triangle']] }, rozkaz: { t: [[0, 0.05, 420, 620, 0.18, 'triangle']] }, utok: { t: [[0, 0.06, 330, 250, 0.22, 'square']] }, signal: { t: [[0, 0.09, 700, 700, 0.2, 'triangle'], [0.12, 0.12, 700, 700, 0.2, 'triangle']] },
  hotovo: { t: [[0, 0.1, 520, 520, 0.28, 'triangle'], [0.11, 0.2, 780, 780, 0.28, 'triangle']] }, chyba: { t: [[0, 0.12, 200, 150, 0.22, 'square']] }, poplach: { t: [[0, 0.16, 880, 660, 0.25, 'square'], [0.22, 0.16, 880, 660, 0.25, 'square']] },
  sirena: { t: [[0, 0.7, 380, 760, 0.3, 'sawtooth'], [0.7, 0.7, 760, 380, 0.3, 'sawtooth'], [1.4, 0.7, 380, 760, 0.3, 'sawtooth'], [2.1, 0.7, 760, 380, 0.3, 'sawtooth']] }, vyhra: { t: [[0, 0.18, 523, 523, 0.3, 'triangle'], [0.18, 0.18, 659, 659, 0.3, 'triangle'], [0.36, 0.18, 784, 784, 0.3, 'triangle'], [0.54, 0.6, 1047, 1047, 0.3, 'triangle']] }, prohra: { t: [[0, 0.3, 392, 392, 0.3, 'triangle'], [0.3, 0.3, 330, 330, 0.3, 'triangle'], [0.6, 0.8, 262, 247, 0.3, 'triangle']] },
};
const GAP = { prach: 90, prelet: 1600, pumy: 60, paprsek: 200, hotovo: 900, poplach: 3000, sirena: 3000, chyba: 200, rozkaz: 60, utok: 60, penize: 150 }, MAX = 26;

export class Sound {
  constructor(volume = 1) {
    this.volume = volume; this.ctx = null; this.last = {}; this.live = 0; this.bufs = {}; this.on = {};
    const wake = () => { this.start(); if (this.ctx && this.ctx.state !== 'running' && this.volume) this.ctx.resume().catch(() => {}); };
    for (const e of ['pointerdown', 'pointerup', 'click', 'keydown', 'touchend']) addEventListener(e, wake, { capture: true, passive: true });
  }
  start() {
    if (this.ctx || !this.volume) return; const A = window.AudioContext || window.webkitAudioContext; if (!A) return;
    try { this.ctx = new A(); } catch { return; } const c = this.ctx, comp = c.createDynamicsCompressor(), lim = c.createDynamicsCompressor(); comp.threshold.value = -15; comp.ratio.value = 4; comp.attack.value = 0.009; comp.release.value = 0.2; lim.threshold.value = -3; lim.knee.value = 0; lim.ratio.value = 20; lim.attack.value = 0.001; lim.release.value = 0.08;
    this.out = c.createGain(); this.out.gain.value = this.volume * 0.7; this.out.connect(comp); comp.connect(lim); lim.connect(c.destination); this.meter = c.createAnalyser(); lim.connect(this.meter);
    // Ozvěna krajiny pro střelbu a výbuchy
    const e = [0, 1].map((k) => echo(k, c.sampleRate)), ir = c.createBuffer(2, e[0].length, c.sampleRate); e.forEach((d, k) => ir.copyToChannel(d, k)); this.room = c.createConvolver(); this.room.normalize = false; this.room.buffer = ir; this.room.connect(this.out); this.prepare();
    const b = (this.buf = c.createBuffer(1, c.sampleRate * 3, c.sampleRate)), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  // Když mluví hlasatel, ostatní zvuky se na chvíli ztiší.
  duck(on) { if (this.out) this.out.gain.setTargetAtTime(this.volume * (on ? 0.4 : 0.7), this.ctx.currentTime, 0.08); }
  setVolume(v) { this.volume = v; if (!this.ctx) this.start(); if (this.out) { this.out.gain.cancelScheduledValues(0); this.out.gain.value = v * 0.7; } }
  // Zvuky počítá samostatné vlákno; když ho prohlížeč nemá, počítají se postupně po jednom tady.
  prepare() {
    const todo = Object.entries(BOOM).flatMap(([k, b]) => Array.from({ length: b[3] }, (_, i) => [k, i])), next = () => { const t = todo.shift(); if (!t) return; this.sample(...t); setTimeout(next, 30); };
    try { const w = new Worker(new URL('./boomWorker.js', import.meta.url), { type: 'module' }); w.onmessage = ({ data: m }) => { if (m) this.store(...m); else w.terminate(); }; w.onerror = () => { w.terminate(); next(); }; w.postMessage(todo); } catch { setTimeout(next, 60); }
  }
  store(kind, i, d) { const l = (this.bufs[kind] ||= []); if (!l[i]) { l[i] = this.ctx.createBuffer(1, d.length, RATE); l[i].copyToChannel(d, 0); } return l[i]; }
  sample(kind, i) { return this.bufs[kind]?.[i] || this.store(kind, i, render(kind, i)); }
  // far 0 až 1: vzdálený výstřel ztratí výšky a víc se rozléhá
  boom(kind, gain, pan, far, at) {
    const c = this.ctx, [, , vol, n, wet] = BOOM[kind], src = c.createBufferSource(), lp = c.createBiquadFilter(), g = c.createGain(), w = c.createGain(), i = ((this.last['#' + kind] ?? -1) + 1 + Math.floor(Math.random() * (n - 1))) % n; this.last['#' + kind] = i;
    src.buffer = this.sample(kind, i); src.playbackRate.value = 0.94 + Math.random() * 0.12; lp.type = 'lowpass'; lp.Q.value = 0.3; lp.frequency.value = 900 + 17000 * (1 - far) ** 2.2; g.gain.value = Math.min(1.3, gain) * vol * (0.9 + Math.random() * 0.2); w.gain.value = wet * (0.28 + far * 0.5);
    src.connect(lp); lp.connect(g); let o = g; if (c.createStereoPanner) { o = c.createStereoPanner(); o.pan.value = Math.max(-0.8, Math.min(0.8, pan)); g.connect(o); } o.connect(this.out); g.connect(w); w.connect(this.room); src.start(at); this.live++; this.on[kind] = (this.on[kind] || 0) + 1;
    src.onended = () => { this.live--; this.on[kind]--; o.disconnect(); w.disconnect(); };
  }
  play(kind, gain = 1, pan = 0, far = 0) {
    if (kind === 'obranaletadel') kind = 'protiletadlo'; const s = S[kind], c = this.ctx, B = BOOM[kind];
    if (B) { const n = performance.now(); if (!c || c.state !== 'running' || !this.volume || gain < 0.02 || n - (this.last[kind] || 0) < B[5] || this.live >= MAX || (this.on[kind] || 0) >= B[6]) return; this.last[kind] = n; this.boom(kind, gain, pan, far, c.currentTime + 0.003); return; }
    if (!s || !c || c.state !== 'running' || !this.volume || gain < 0.02) return; const now = performance.now();
    if (now - (this.last[kind] || 0) < (GAP[kind] || 30) || this.live >= MAX) return; this.last[kind] = now;
    const t = c.currentTime + 0.005, g = c.createGain(), v = 0.92 + Math.random() * 0.16; g.gain.value = Math.min(1.3, gain); if (c.createStereoPanner) { const p = c.createStereoPanner(); p.pan.value = Math.max(-0.8, Math.min(0.8, pan)); g.connect(p); p.connect(this.out); } else g.connect(this.out);
    const env = (node, at, len, k, stop) => { const e = c.createGain(); e.gain.setValueAtTime(0.0001, at); e.gain.linearRampToValueAtTime(k, at + Math.min(0.012, len * 0.2)); e.gain.exponentialRampToValueAtTime(0.0008, at + len); node.connect(e); e.connect(g); stop.start(at, ...(stop.buffer ? [Math.random() * 1.2] : [])); stop.stop(at + len + 0.02); this.live++; stop.onended = () => { this.live--; e.disconnect(); }; };
    for (const [o, len, k, type, f0, f1] of s.n || []) { const n = c.createBufferSource(), f = c.createBiquadFilter(); n.buffer = this.buf; f.type = type; f.frequency.setValueAtTime(f0 * v, t + o); f.frequency.exponentialRampToValueAtTime(f1 * v, t + o + len); n.connect(f); env(f, t + o, len, k, n); }
    for (const [o, len, f0, f1, k, type] of s.t || []) { const n = c.createOscillator(); n.type = type; n.frequency.setValueAtTime(f0, t + o); n.frequency.exponentialRampToValueAtTime(f1, t + o + len); env(n, t + o, len, k, n); }
  }
}
