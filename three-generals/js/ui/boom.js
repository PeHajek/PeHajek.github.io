// Zvuky zbraní a výbuchů počítané předem do paměti. Každý výstřel skládají vrstvy jako ve skutečnosti:
// ostré prásknutí, tělo výstřelu, úder hlubokých tónů a doznívání. Každý zvuk má několik odlišných variant.
export const RATE = 44100;

class Mix {
  constructor(sec, rnd) { this.d = new Float32Array(Math.ceil(sec * RATE)); this.rnd = rnd; }
  // Šum přes filtr: typ (l, b, h), kmitočet od–do, rychlost poklesu kmitočtu, ostrost, doba doznění, síla, náběh
  noise(at, type, f0, f1, tf, q, tau, g, attack = 0.0006, rough = 0) {
    const d = this.d, n0 = Math.floor(at * RATE), k = 1 / q; let a = 0, b = 0, w = 1, c = 0;
    for (let i = Math.max(0, n0); i < d.length; i++) {
      const t = (i - n0) / RATE, e = Math.min(1, t / attack) * Math.exp(-Math.max(0, t - attack) / tau); if (t > attack && e < 0.0004) break;
      const x = (this.rnd() * 2 - 1), f = f1 + (f0 - f1) * Math.exp(-t / tf), G = Math.tan(Math.PI * Math.min(f, RATE * 0.45) / RATE), h = (x - (k + G) * a - b) / (1 + G * (G + k)), bp = a + G * h, lp = b + G * bp; a = bp + G * h; b = lp + G * bp;
      if (rough) { if (--c <= 0) { c = RATE * (0.002 + this.rnd() * 0.012); w = 1 - rough * this.rnd(); } } d[i] += (type === 'l' ? lp : type === 'b' ? bp * k : h) * e * g * w;
    }
    return this;
  }
  // Hluboký úder: tón, který rychle klesá
  thump(at, f0, f1, tf, tau, g, attack = 0.001) { const d = this.d, n0 = Math.floor(at * RATE); let p = 0; for (let i = n0; i < d.length; i++) { const t = (i - n0) / RATE, e = Math.min(1, t / attack) * Math.exp(-t / tau); if (t > attack && e < 0.0004) break; p += (6.2832 * (f1 + (f0 - f1) * Math.exp(-t / tf))) / RATE; d[i] += Math.sin(p) * e * g; } return this; }
  // Úlomky a hlína, které dopadají po výbuchu
  debris(from, to, n, g) { for (let i = 0; i < n; i++) { const t = from + (to - from) * this.rnd() ** 1.4, k = 1 - (t - from) / (to - from); this.noise(t, 'b', 500 + this.rnd() * 2600, 300, 0.02, 1.5, 0.006 + this.rnd() * 0.02, g * (0.25 + this.rnd() * 0.75) * (0.3 + k)); } return this; }
  // Nasycení dodá hlasitým zvukům plnost, konec se plynule ztlumí
  done(drive) { const d = this.d, n = d.length, cut = Math.floor(n * 0.82); let hp = 0, px = 0, h2 = 0, p2 = 0, top = 0; for (let i = 0; i < n; i++) { const x = Math.tanh(d[i] * drive); hp = 0.991 * (hp + x - px); px = x; h2 = 0.993 * (h2 + hp - p2); p2 = hp; const y = h2 * (i > cut ? 1 - (i - cut) / (n - cut) : 1); d[i] = y; top = Math.max(top, Math.abs(y)); } for (let i = 0; i < n; i++) d[i] /= top || 1; return d; }
}
// Jeden náboj z automatické zbraně; k = ráže
const round = (m, t, k, g) => m.noise(t, 'h', 2600 / k, 1800 / k, 0.01, 0.8, 0.005 * k, 1.5 * g).noise(t, 'b', 2400 / k, 900 / k, 0.02 * k, 0.7, 0.024 * k, 2.6 * g).noise(t, 'l', 5200 / k, 700 / k, 0.012 * k, 0.8, 0.024 * k, 1.5 * g).thump(t, 260 / k, 115 / k, 0.011 * k, 0.028 * k, 0.6 * g).noise(t + 0.004, 'b', 1100 / k, 500 / k, 0.05, 0.6, 0.08 * k, 0.55 * g).noise(t + 0.031 * k, 'b', 3400, 2600, 0.01, 4, 0.004, 0.1 * g);
const burst = (m, n, gap, k) => { for (let i = 0; i < n; i++) round(m, 0.002 + i * gap + (m.rnd() - 0.5) * gap * 0.12, k * (0.96 + m.rnd() * 0.08), 0.85 + m.rnd() * 0.3); return m; };
// Dělo; k = ráže (1 = tank)
const gun = (m, t, k, g = 1) => m.noise(t, 'h', 1500, 1200, 0.004, 0.7, 0.009 * k, 1.6 * g).noise(t, 'b', 1700 / k, 420 / k, 0.05 * k, 0.6, 0.08 * k, 3.2 * g).noise(t, 'l', 4200 / k, 260 / k, 0.05 * k, 0.75, 0.09 * k, 2 * g).thump(t, 170 / k, 62 / Math.sqrt(k), 0.03 * k, 0.1 * k, 0.9 * g).noise(t + 0.01, 'b', 420 / k, 190 / k, 0.2, 0.6, 0.26 * k, 1.3 * g, 0.012).noise(t + 0.02, 'b', 1500 / k, 1350 / k, 0.1, 14, 0.05, 0.25 * g);
// Odpal rakety: rána, syčivý rozjezd a slábnoucí hukot; k = velikost
const rocket = (m, k) => m.noise(0, 'l', 5000 / k, 300, 0.03, 0.8, 0.05 * k, 1.3).thump(0, 150 / k, 70, 0.03, 0.06 * k, 0.4).noise(0.01, 'b', 700 / k, 2300 / k, 0.22, 0.8, 0.2 * k, 3, 0.05, 0.55).noise(0.02, 'l', 900 / k, 260, 0.35, 0.8, 0.26 * k, 1, 0.04, 0.4).noise(0.02, 'h', 4200, 3000, 0.3, 0.7, 0.12 * k, 0.4, 0.03, 0.6);
const blast = (m, k) => m.noise(0, 'h', 1400, 900, 0.01, 0.7, 0.018 * k, 1.5).noise(0, 'b', 1500 / k, 300 / k, 0.1 * k, 0.6, 0.2 * k, 3.4, 0.002, 0.3).noise(0, 'l', 3600 / k, 220 / k, 0.09 * k, 0.75, 0.2 * k, 1.8, 0.002, 0.25).thump(0, 120 / k, 48, 0.07 * k, 0.22 * k, 0.9).noise(0.03, 'b', 360 / k, 130 / k, 0.4 * k, 0.6, 0.45 * k, 2, 0.03, 0.4).debris(0.09, 0.45 + 0.65 * k, Math.round(22 * k), 0.5);
const water = (m, k) => m.noise(0, 'l', 1800, 350, 0.06, 0.7, 0.09 * k, 1.2, 0.006).noise(0.03, 'b', 1300 / k, 800, 0.3, 0.7, 0.24 * k, 1.5, 0.06, 0.6).noise(0.1, 'h', 2600, 2000, 0.3, 0.7, 0.3 * k, 0.3, 0.12, 0.7);

// Recept, délka v sekundách, hlasitost, počet variant, podíl ozvěny, nejkratší odstup v ms, kolik smí znít najednou
export const BOOM = {
  kulky: [(m) => burst(m, 3, 0.088, 0.85).done(1.7), 0.62, 0.34, 4, 0.3, 75, 5], kulomet: [(m) => burst(m, 5, 0.074, 1.15).done(1.9), 0.85, 0.46, 4, 0.35, 110, 5],
  protiletadlo: [(m) => burst(m, 4, 0.098, 1.65).done(2), 1, 0.5, 3, 0.4, 120, 4], clunove: [(m) => burst(m, 3, 0.125, 1.95).done(2), 1.05, 0.55, 3, 0.45, 120, 4],
  granat: [(m) => gun(m, 0, 1).done(1.6), 1.2, 0.72, 4, 0.45, 55, 6], delo: [(m) => gun(m, 0, 0.85).done(1.6), 1.05, 0.66, 3, 0.45, 60, 5], obridelo: [(m) => { gun(m, 0, 1.5); return gun(m, 0.07, 1.6, 0.9).done(1.7); }, 1.9, 0.95, 3, 0.55, 90, 4],
  houfnice: [(m) => gun(m, 0, 1.75).done(1.7), 2.1, 0.92, 3, 0.65, 90, 4], lodnidelo: [(m) => { for (let i = 0; i < 3; i++) gun(m, i * (0.05 + m.rnd() * 0.02), 1.9 + i * 0.12, 0.85); return m.done(1.7); }, 2.6, 1.05, 3, 0.75, 120, 4],
  raketa: [(m) => rocket(m, 1).done(1.3), 1.1, 0.46, 3, 0.3, 80, 4], strela: [(m) => rocket(m, 0.85).done(1.3), 1, 0.46, 3, 0.3, 80, 4], lodniraketa: [(m) => rocket(m, 1.6).done(1.4), 1.8, 0.7, 3, 0.45, 110, 4],
  plazma: [(m) => { const f = 300 + m.rnd() * 40; return m.thump(0, f * 5, f, 0.05, 0.16, 0.7).thump(0, f * 7.5, f * 1.5, 0.05, 0.1, 0.35).noise(0, 'b', 4600, 700, 0.08, 1.4, 0.12, 1.6, 0.001, 0.4).thump(0, 170, 52, 0.05, 0.16, 1).noise(0.04, 'b', 520, 240, 0.2, 0.7, 0.2, 0.8, 0.02, 0.4).done(1.5); }, 1.1, 0.6, 3, 0.45, 80, 4],
  salva: [(m) => { rocket(m, 0.95); m.noise(0.16, 'l', 5000, 300, 0.03, 0.8, 0.05, 1.2).noise(0.17, 'b', 700, 2400, 0.22, 0.8, 0.2, 2.6, 0.05, 0.55); return m.done(1.3); }, 1.3, 0.5, 3, 0.32, 110, 4],
  odstrelovac: [(m) => { round(m, 0, 1.9, 1.2); return m.noise(0.02, 'b', 900, 380, 0.3, 0.7, 0.4, 0.9, 0.01, 0.2).done(1.9); }, 1.6, 0.8, 3, 0.75, 120, 3],
  torpedo: [(m) => { water(m, 0.8); for (let i = 0; i < 9; i++) { const f = 240 + m.rnd() * 420; m.thump(0.06 + m.rnd() * 0.6, f, f * 1.7, 0.05, 0.03, 0.16, 0.008); } return m.done(1.1); }, 1.1, 0.42, 2, 0.2, 150, 3], voda: [(m) => water(m, 1.3).done(1.2), 1.6, 0.5, 3, 0.25, 90, 3],
  tik: [(m, i) => { m.noise(0, 'b', 3000, 1600, 0.01, 1.2, 0.007, 1.4).noise(0, 'l', 900, 260, 0.02, 0.8, 0.018, 1.2); if (i % 3 === 0) m.thump(0.004, 3300, 1500, 0.09, 0.07, 0.16, 0.01); return m.done(1.3); }, 0.4, 0.13, 6, 0.2, 60, 4],
  zasah: [(m) => m.noise(0, 'l', 9000, 1800, 0.008, 0.7, 0.009, 1.3).noise(0, 'b', 1500, 350, 0.05, 0.6, 0.09, 3).thump(0, 140, 60, 0.035, 0.07, 0.7).noise(0.003, 'b', 900 + m.rnd() * 500, 800, 0.2, 16, 0.07, 0.5).debris(0.05, 0.45, 10, 0.4).done(1.5), 0.9, 0.5, 4, 0.35, 70, 5],
  // Zvláštní obrana a schopnosti
  minomet: [(m) => { for (let i = 0; i < 3; i++) { const t = i * 0.17 + m.rnd() * 0.02; m.noise(t, 'h', 1400, 900, 0.01, 0.7, 0.01, 0.8).noise(t, 'l', 1500, 220, 0.04, 1.6, 0.09, 2.2).thump(t, 240, 78, 0.04, 0.13, 1).noise(t + 0.01, 'b', 340, 160, 0.2, 0.8, 0.2, 1.2, 0.01); } return m.done(1.5); }, 1.7, 0.85, 3, 0.6, 200, 3],
  stit: [(m) => { const f = 620 + m.rnd() * 260; return m.thump(0, f * 2.4, f, 0.03, 0.11, 0.5).thump(0, f * 3.7, f * 1.51, 0.04, 0.08, 0.25).noise(0, 'b', 3800, 1100, 0.05, 2.5, 0.07, 1.2, 0.001, 0.5).thump(0, 150, 90, 0.05, 0.12, 0.6).done(1.3); }, 0.6, 0.34, 4, 0.35, 70, 4],
  stitpad: [(m) => { for (let i = 0; i < 4; i++) m.thump(i * 0.03, 900 * (1 + i * 0.52), 70 * (1 + i * 0.5), 0.28, 0.45, 0.4 / (1 + i * 0.6)); return m.noise(0, 'b', 4200, 400, 0.25, 1.2, 0.35, 1.8, 0.002, 0.8).thump(0.02, 120, 42, 0.12, 0.4, 0.9).done(1.5); }, 1.8, 0.8, 2, 0.6, 300, 2],
  vypadek: [(m) => { m.noise(0, 'b', 500, 4200, 0.2, 2.2, 0.3, 0.9, 0.24, 0.5).thump(0, 90, 760, 0.2, 0.2, 0.4, 0.2); m.thump(0.27, 210, 34, 0.12, 0.5, 1.3).noise(0.27, 'b', 5200, 300, 0.18, 1, 0.3, 2.4, 0.001, 0.75); for (let i = 0; i < 16; i++) m.noise(0.32 + m.rnd() * 0.9, 'h', 3000, 2400, 0.01, 1, 0.008, 0.5 * m.rnd()); return m.done(1.6); }, 2, 0.95, 2, 0.7, 300, 2],
  povel: [(m) => { const tone = (t, f, len, g) => { for (let h = 1; h < 9; h++) m.thump(t, f * h * (0.985 + m.rnd() * 0.004), f * h, 0.05, len, (g * [0, 1, 0.9, 0.75, 0.5, 0.34, 0.2, 0.12, 0.07][h]) / 2.4, 0.03 + h * 0.004); }; tone(0, 196, 0.13, 0.8); tone(0.17, 196, 0.08, 0.7); tone(0.29, 293.7, 0.55, 1); tone(0.3, 220, 0.5, 0.4); return m.noise(0.29, 'b', 900, 700, 0.3, 0.8, 0.12, 0.2, 0.02).done(1.1); }, 1.9, 0.62, 2, 0.8, 400, 2],
  vrtak: [(m) => { m.noise(0, 'b', 300, 240, 1, 1.4, 1.1, 2.4, 0.12, 0.85).noise(0, 'l', 170, 120, 1, 1, 1.1, 2.4, 0.1, 0.6); for (let i = 0; i < 34; i++) m.noise(i * 0.05 + m.rnd() * 0.02, 'b', 900 + m.rnd() * 900, 600, 0.02, 2, 0.014, 0.8 * (0.4 + m.rnd())); return m.done(1.3); }, 1.7, 0.6, 3, 0.35, 900, 3],
  otres: [(m) => { for (let i = 0; i < 9; i++) m.thump(i * 0.13 + m.rnd() * 0.05, 74 + m.rnd() * 20, 38, 0.08, 0.13, 0.7 + m.rnd() * 0.4, 0.01); return m.noise(0, 'l', 240, 130, 0.8, 0.9, 1, 3, 0.15, 0.7).debris(0.1, 1.4, 26, 0.5).done(1.5); }, 1.8, 0.85, 2, 0.5, 850, 2],
  kovarna: [(m) => { for (let i = 0; i < 3; i++) { const t = i * 0.36, f = 540 + m.rnd() * 50; m.noise(t, 'h', 3000, 2000, 0.01, 0.8, 0.01, 1.4).thump(t, 190, 70, 0.03, 0.08, 0.9); [1, 2.76, 5.4, 8.93].forEach((k, j) => m.thump(t, f * k * 1.01, f * k, 0.02, 0.34 / (1 + j * 0.8), 0.5 / (1 + j))); } return m.noise(0.72, 'b', 2600, 1500, 0.5, 0.8, 0.3, 0.7, 0.05, 0.6).done(1.4); }, 2.1, 0.62, 2, 0.55, 700, 2],
  magnet: [(m) => { for (const [f, g] of [[55, 1], [110, 0.6], [165.5, 0.35], [221, 0.2]]) m.thump(0, f * 0.9, f, 0.2, 0.7, g, 0.3); return m.noise(0, 'b', 420, 520, 0.6, 5, 0.6, 0.5, 0.3, 0.6).done(1); }, 1.8, 0.3, 2, 0.3, 1500, 1],
  vysun: [(m) => m.noise(0, 'b', 500, 1700, 0.35, 2, 0.4, 1.4, 0.05, 0.4).noise(0, 'l', 260, 180, 0.4, 1, 0.4, 1.4, 0.03, 0.5).thump(0.55, 180, 80, 0.03, 0.09, 1).noise(0.55, 'b', 1500, 600, 0.03, 1.2, 0.04, 1.6).debris(0.05, 0.6, 14, 0.4).done(1.4), 1.1, 0.6, 2, 0.4, 250, 3],
  vybuch: [(m) => blast(m, 1).done(1.7), 2.1, 0.9, 4, 0.6, 80, 5], obri: [(m) => { blast(m, 2); return m.noise(0.16, 'b', 600, 130, 0.8, 0.6, 1.1, 2, 0.2, 0.4).done(1.9); }, 4.2, 1.2, 2, 0.85, 130, 3],
};

const random = (s) => () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
export function render(kind, i) { const [make, sec] = BOOM[kind]; return make(new Mix(sec, random(kind.length * 977 + kind.charCodeAt(0) * 31 + i * 7919)), i); }
// Ozvěna otevřené krajiny: pár odrazů od skal a tlumené doznívání
export function echo(side, RATE) { const n = Math.floor(RATE * 1.9), d = new Float32Array(n), r = random(5 + side); let a = 0; for (let i = 0; i < n; i++) { const t = i / RATE, c = 0.34 * Math.exp(-t * 2.6) + 0.035; a += ((r() * 2 - 1) - a) * c; d[i] = a * Math.exp(-t * 3.4) * Math.min(1, t / 0.03) * 0.5; } for (let k = 0; k < 9; k++) { const at = Math.floor((0.05 + r() * 0.42) * RATE), g = 0.5 * Math.exp((-at / RATE) * 4); let b = 0; for (let j = 0; j < 260; j++) { b += ((r() * 2 - 1) - b) * 0.35; d[at + j] += b * g * (1 - j / 260); } }
  let z = 0, p = 0, e = 0; for (let i = 0; i < n; i++) { const x = d[i]; z = 0.97 * (z + x - p); p = x; d[i] = z; e += z * z; } const k = 1 / Math.sqrt(e); for (let i = 0; i < n; i++) d[i] *= k; return d; } // bez dunění, stálá síla
