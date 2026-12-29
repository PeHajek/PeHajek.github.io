// Zvuky skládané v kódu (Web Audio), žádné nahrávky. Prohlížeč dovolí zvuk až po prvním kliknutí nebo stisku klávesy.
// Tvar zvuku: šum [délka, síla, filtr, kmitočet od, do] a tóny [začátek, délka, kmitočet od, do, síla, tvar]
const S = {
  kulky: { n: [[0, 0.06, 0.35, 'highpass', 1500, 900], [0.09, 0.06, 0.3, 'highpass', 1500, 900]] },
  kulomet: { n: [[0, 0.06, 0.5, 'bandpass', 1300, 500], [0.08, 0.06, 0.5, 'bandpass', 1300, 500], [0.16, 0.07, 0.5, 'bandpass', 1300, 500]] },
  protiletadlo: { n: [[0, 0.07, 0.55, 'bandpass', 900, 300], [0.07, 0.07, 0.55, 'bandpass', 900, 300]] },
  granat: { n: [[0, 0.32, 0.9, 'lowpass', 1500, 120]], t: [[0, 0.22, 150, 42, 0.7, 'sine']] },
  delo: { n: [[0, 0.3, 0.9, 'lowpass', 1800, 160]], t: [[0, 0.2, 170, 50, 0.6, 'sine']] },
  houfnice: { n: [[0, 0.7, 1.2, 'lowpass', 900, 70]], t: [[0, 0.5, 110, 28, 1, 'sine']] },
  obridelo: { n: [[0, 0.6, 1.2, 'lowpass', 1000, 80]], t: [[0, 0.45, 120, 30, 1, 'sine']] },
  raketa: { n: [[0, 0.55, 0.5, 'bandpass', 500, 2400]] }, strela: { n: [[0, 0.5, 0.5, 'bandpass', 600, 2600]] },
  clunove: { n: [[0, 0.09, 0.6, 'bandpass', 800, 260], [0.09, 0.09, 0.55, 'bandpass', 800, 260]], t: [[0, 0.09, 190, 90, 0.25, 'sine']] }, lodnidelo: { n: [[0, 1.0, 1.4, 'lowpass', 800, 55]], t: [[0, 0.8, 90, 22, 1.2, 'sine']] }, lodniraketa: { n: [[0, 0.8, 0.7, 'bandpass', 380, 2200]], t: [[0, 0.25, 120, 60, 0.4, 'sine']] },
  torpedo: { n: [[0, 0.7, 0.5, 'lowpass', 500, 1400]], t: [[0, 0.3, 240, 120, 0.18, 'sine']] }, voda: { n: [[0, 1.0, 0.7, 'bandpass', 900, 260]] },
  tik: { n: [[0, 0.03, 0.18, 'highpass', 3000, 2000]] }, zasah: { n: [[0, 0.22, 0.6, 'lowpass', 900, 120]] },
  vybuch: { n: [[0, 1.1, 1.3, 'lowpass', 1100, 60]], t: [[0, 0.6, 95, 26, 1, 'sine']] }, obri: { n: [[0, 2.6, 1.7, 'lowpass', 700, 40], [0.12, 0.8, 0.6, 'bandpass', 1500, 200]], t: [[0, 1.8, 70, 18, 1.3, 'sine']] },
  paprsek: { n: [[0, 0.45, 0.5, 'bandpass', 2600, 1800]], t: [[0, 0.42, 620, 560, 0.22, 'sawtooth'], [0, 0.42, 62, 55, 0.7, 'sine']] }, prach: { n: [[0, 0.35, 0.3, 'lowpass', 600, 150]] }, prelet: { n: [[0, 1.5, 0.7, 'bandpass', 300, 1500]], t: [[0, 1.4, 210, 90, 0.2, 'sawtooth']] },
  penize: { t: [[0, 0.07, 1300, 1300, 0.2, 'triangle'], [0.07, 0.12, 1750, 1750, 0.2, 'triangle']] }, hodnost: { t: [[0, 0.1, 660, 660, 0.25, 'triangle'], [0.1, 0.1, 880, 880, 0.25, 'triangle'], [0.2, 0.22, 1320, 1320, 0.25, 'triangle']] },
  klik: { t: [[0, 0.035, 520, 380, 0.16, 'triangle']] }, rozkaz: { t: [[0, 0.05, 420, 620, 0.18, 'triangle']] }, utok: { t: [[0, 0.06, 330, 250, 0.22, 'square']] }, signal: { t: [[0, 0.09, 700, 700, 0.2, 'triangle'], [0.12, 0.12, 700, 700, 0.2, 'triangle']] },
  hotovo: { t: [[0, 0.1, 520, 520, 0.28, 'triangle'], [0.11, 0.2, 780, 780, 0.28, 'triangle']] }, chyba: { t: [[0, 0.12, 200, 150, 0.22, 'square']] }, poplach: { t: [[0, 0.16, 880, 660, 0.25, 'square'], [0.22, 0.16, 880, 660, 0.25, 'square']] },
  sirena: { t: [[0, 0.7, 380, 760, 0.3, 'sawtooth'], [0.7, 0.7, 760, 380, 0.3, 'sawtooth'], [1.4, 0.7, 380, 760, 0.3, 'sawtooth'], [2.1, 0.7, 760, 380, 0.3, 'sawtooth']] }, vyhra: { t: [[0, 0.18, 523, 523, 0.3, 'triangle'], [0.18, 0.18, 659, 659, 0.3, 'triangle'], [0.36, 0.18, 784, 784, 0.3, 'triangle'], [0.54, 0.6, 1047, 1047, 0.3, 'triangle']] }, prohra: { t: [[0, 0.3, 392, 392, 0.3, 'triangle'], [0.3, 0.3, 330, 330, 0.3, 'triangle'], [0.6, 0.8, 262, 247, 0.3, 'triangle']] },
};
const GAP = { kulky: 55, kulomet: 80, protiletadlo: 70, tik: 60, zasah: 70, granat: 45, raketa: 60, vybuch: 70, prach: 90, paprsek: 200, obri: 120, hotovo: 900, poplach: 3000, sirena: 3000, chyba: 200, rozkaz: 60, utok: 60, penize: 150 }, MAX = 26;

export class Sound {
  constructor(volume = 1) {
    this.volume = volume; this.ctx = null; this.last = {}; this.live = 0;
    const wake = () => { this.start(); if (this.ctx && this.ctx.state !== 'running' && this.volume) this.ctx.resume().catch(() => {}); };
    for (const e of ['pointerdown', 'pointerup', 'click', 'keydown', 'touchend']) addEventListener(e, wake, { capture: true, passive: true });
  }
  start() {
    if (this.ctx || !this.volume) return; const A = window.AudioContext || window.webkitAudioContext; if (!A) return;
    try { this.ctx = new A(); } catch { return; } const c = this.ctx, comp = c.createDynamicsCompressor(); comp.threshold.value = -16; comp.ratio.value = 6;
    this.out = c.createGain(); this.out.gain.value = this.volume * 0.7; this.out.connect(comp); comp.connect(c.destination); this.meter = c.createAnalyser(); comp.connect(this.meter);
    const b = (this.buf = c.createBuffer(1, c.sampleRate * 3, c.sampleRate)), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  setVolume(v) { this.volume = v; if (!this.ctx) this.start(); if (this.out) this.out.gain.value = v * 0.7; }
  play(kind, gain = 1, pan = 0) {
    const s = S[kind], c = this.ctx; if (!s || !c || c.state !== 'running' || !this.volume || gain < 0.02) return; const now = performance.now();
    if (now - (this.last[kind] || 0) < (GAP[kind] || 30) || this.live >= MAX) return; this.last[kind] = now;
    const t = c.currentTime + 0.005, g = c.createGain(), v = 0.92 + Math.random() * 0.16; g.gain.value = Math.min(1.3, gain); if (c.createStereoPanner) { const p = c.createStereoPanner(); p.pan.value = Math.max(-0.8, Math.min(0.8, pan)); g.connect(p); p.connect(this.out); } else g.connect(this.out);
    const env = (node, at, len, k, stop) => { const e = c.createGain(); e.gain.setValueAtTime(0.0001, at); e.gain.linearRampToValueAtTime(k, at + Math.min(0.012, len * 0.2)); e.gain.exponentialRampToValueAtTime(0.0008, at + len); node.connect(e); e.connect(g); stop.start(at, ...(stop.buffer ? [Math.random() * 1.2] : [])); stop.stop(at + len + 0.02); this.live++; stop.onended = () => { this.live--; e.disconnect(); }; };
    for (const [o, len, k, type, f0, f1] of s.n || []) { const n = c.createBufferSource(), f = c.createBiquadFilter(); n.buffer = this.buf; f.type = type; f.frequency.setValueAtTime(f0 * v, t + o); f.frequency.exponentialRampToValueAtTime(f1 * v, t + o + len); n.connect(f); env(f, t + o, len, k, n); }
    for (const [o, len, f0, f1, k, type] of s.t || []) { const n = c.createOscillator(); n.type = type; n.frequency.setValueAtTime(f0, t + o); n.frequency.exponentialRampToValueAtTime(f1, t + o + len); env(n, t + o, len, k, n); }
  }
}
