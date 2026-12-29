// Budovy Duny: hliněné kopule, plachty na kůlech, větrné válce a dřevo.
import * as THREE from 'three';
import { Builder, MODELS, detail, setDetail, F, level, antenna } from './models.js';
import { apron } from './base-unie.js';
import { TEAM, pad, round, tube, gun, drum, lampy, wheel, BLACK, IRON } from './shape.js';
import { both, near, mid, rect, ngon, dome, vault, hoop, mat, prism, turn, crate, barrel } from './parts.js';

const M1 = '#c2a27a', M2 = '#b09266', SAND = '#b39a70', T = '#2f9c93', B = '#7a5426', K = '#2a2521', C = '#e0cda4', L = '#58e0d6';
// Udusaný písek s oblými okraji
const base = (b, w, d = w, seed = 0) => { const n = [22, 12, 8][level()] ?? 8, P = Array.from({ length: n }, (_, i) => { const a = (i / n) * 6.2832, k = 1 / Math.max(Math.abs(Math.sin(a)), Math.abs(Math.cos(a))) ** 0.62, j = 1 + Math.sin(i * 2.7 + seed) * 0.03; return [Math.sin(a) * (w / 2) * k * j * 0.94, Math.cos(a) * (d / 2) * k * j * 0.94]; }); prism(b, P, [[-1.4, -0.3], [0.02, 0], [0.16, 0.35]], SAND, { crease: 70 }); };
// Hliněný dům se zaoblenými rohy a trámy ve zdi
const hut = (b, w, d, h, x, z, { r = 0.7, y = 0.05, c = M1, beams = 1, ry = 0 } = {}) => { const M = mat(x, y, z, 0, ry); prism(b, round(rect(w, d), r), near() ? [[0, -0.12], [0.3, 0], [h * 0.8, 0.14], [h, 0.18], [h + 0.02, 0.4], [h - 0.18, 0.42, 0, M2]] : [[0, -0.1], [h, 0.18], [h - 0.12, 0.4, 0, M2]], c, { M, crease: 45, cap: M2 }); if (near() && beams) for (let i = 0; i < Math.floor(w / 0.7); i++) { const t = (i - (Math.floor(w / 0.7) - 1) / 2) * 0.62; tube(b, [[t, h * 0.78, -d / 2 - 0.12], [t, h * 0.78, d / 2 + 0.12]], 0.06, B, { M, seg: 6 }); } };
const hole = (b, x, y, z, w, h, ry = 0) => { if (!mid()) return; const M = mat(x, y, z, 0, ry); pad(b, w + 0.24, h + 0.2, 0.12, 0, 0, 0, B, { r: 0.05, M }); pad(b, w, h, 0.18, 0, 0, 0, BLACK, { r: 0.05, M }); };
// Oblouk vchodu: tmavá díra v hliněném lemu
const arch = (b, w, h, z, x = 0, ry = 0) => { vault(b, w + 0.7, w * 0.42 + 0.35, 0.5, x, 0.1, z, T, { wall: h * 0.62, ry }); vault(b, w, w * 0.42, 0.56, x, 0.1, z, BLACK, { wall: h * 0.62, ry }); };
// Plachta: špičatý stan s prohnutými stěnami a pruhy
export const tent = (b, r, h, x, y, z, { c = TEAM, n = 10, rim = 0.35 } = {}) => { turn(b, near() ? [[r * 0.97, -rim, C], [r, 0, C], [r * 0.72, h * 0.16], [r * 0.46, h * 0.38], [r * 0.24, h * 0.66], [0.05, h]] : [[r * 0.97, -rim, C], [r, 0, C], [r * 0.5, h * 0.34], [0.05, h]], x, y, z, c, { seg: near() ? n : 13, crease: 12 }); if (near()) for (let i = 0; i < n; i++) { const a = (i / n) * 6.2832, s = Math.sin(a), k = Math.cos(a), P = (q, yy) => [x + s * r * q, y + yy + 0.02, z + k * r * q]; tube(b, [P(1, 0), P(0.72, h * 0.16), P(0.46, h * 0.38), P(0.05, h)], 0.035, C, { seg: 4 }); tube(b, [P(1, 0), P(1.22, -y + 0.1)], 0.025, B, { seg: 4 }); } if (mid()) tube(b, [[x, y + h - 0.2, z], [x, y + h + 0.6, z]], [0.07, 0.03], B); };
// Plachta mezi čtyřmi kůly
const awning = (b, w, d, h, x, z, ry = 0, c = TEAM) => { const M = mat(x, 0, z, 0, ry); prism(b, rect(w, d), [[h - 0.05, 0], [h + 0.02, 0]], c, { M, bottom: true, warp: (v) => { v.y += (Math.abs(v.x / w) * Math.abs(v.z / d)) * 1.2 - 0.12; } }); if (mid()) for (const s of [-1, 1]) for (const q of [-1, 1]) tube(b, [[(s * w) / 2, 0.05, (q * d) / 2], [(s * w) / 2, h + 0.3, (q * d) / 2]], 0.07, B, { M, seg: 5 }); };
// Větrný válec: dvě vypuklé lopatky kolem svislého sloupu
const mill = (b, x, y, z, r, h, sp) => { tube(b, [[x, 0.1, z], [x, y + h + 0.5, z]], [0.2, 0.09], B); if (mid()) for (let i = 0; i < 3; i++) { const a = i * 2.094; tube(b, [[x, y * 0.75, z], [x + Math.sin(a) * 0.9, 0.12, z + Math.cos(a) * 0.9]], 0.08, B); } b.moving([3, x, z, sp], () => { both((s) => { turn(b, [[r, 0], [r, h]], x + s * r * 0.8, y, z, s > 0 ? TEAM : C, { seg: 24, half: 3.1416, ry: s > 0 ? 0 : Math.PI, crease: 60 }); turn(b, [[r * 0.93, h], [r * 0.93, 0]], x + s * r * 0.8, y, z, s > 0 ? TEAM : C, { seg: 24, half: 3.1416, ry: s > 0 ? 0 : Math.PI, crease: 60 }); }); for (const q of [0, h]) pad(b, r * 3.6, 0.12, 0.4, x, y + q, z, B, { r: 0.05 }); }); };
export const bags = (b, r, n, y, x = 0, z = 0, skip = 0) => { if (!near()) { hoop(b, r + 0.2, 0.4, 0.5, x, y - 0.1, z, '#a08a66'); return; } for (let j = 0; j < 2; j++) for (let i = 0; i < n; i++) { const a = ((i + j * 0.5) / n) * 6.2832; if (Math.cos(a) > 1 - skip) continue; pad(b, (6.2 * r) / n, 0.26, 0.36, x + Math.sin(a) * r, y + j * 0.24, z + Math.cos(a) * r, (i + j) % 3 ? '#a08a66' : '#8a7350', { r: 0.12, e: 0.1, M: mat(0, 0, 0, 0, a) }); } };

export const DUNA = {
  // Velká kopule v kruhové zdi, menší kopule a dvě větrné věže
  velitelstvi(b) {
    base(b, 11.6); turn(b, near() ? [[5.0, 0], [4.9, 0.6], [4.7, 1.6], [4.55, 1.75], [4.3, 1.75], [4.25, 1.4, M2], [3.4, 1.4, M2]] : [[5.0, 0], [4.7, 1.6], [4.3, 1.75], [3.4, 1.4, M2]], 0, 0.05, -0.2, M1, { seg: 34, crease: 40 }); turn(b, [[3.45, 1.3], [3.35, 2.5], [3.5, 2.6, T], [3.5, 2.85, T], [3.2, 2.9]], 0, 0, -0.4, M1, { seg: 32 }); dome(b, 3.2, 2.7, 0, 2.85, -0.4, TEAM); turn(b, [[0.6, 0], [0.55, 0.5], [0.75, 0.6, T], [0.3, 1.0, T], [0.05, 1.3], [0.03, 2.4], [0, 2.5]], 0, 5.35, -0.4, M1, { seg: 16 });
    if (mid()) for (let i = 0; i < 8; i++) { const a = i * 0.7854 + 0.39, s = Math.sin(a), c = Math.cos(a); hole(b, s * 3.38, 2.0, -0.4 + c * 3.38, 0.5, 0.6, a); if (near()) tube(b, [[s * 3.22, 2.9, -0.4 + c * 3.22], [s * 2.8, 4.25, -0.4 + c * 2.8], [s * 1.6, 5.25, -0.4 + c * 1.6]], 0.07, C, { seg: 5 }); }
    both((s) => { hut(b, 1.5, 1.5, 4.6, s * 4.1, -3.3, { r: 0.3, beams: 0 }); if (mid()) { for (let i = 0; i < 4; i++) { const a = i * 1.5708; for (const q of [-0.3, 0, 0.3]) pad(b, 0.18, 1.0, 0.12, s * 4.1 + Math.sin(a) * 0.62 + Math.cos(a) * q, 4.0, -3.3 + Math.cos(a) * 0.62 - Math.sin(a) * q, BLACK, { r: 0.04, M: mat(0, 0, 0, 0, a) }); } } dome(b, 0.7, 0.7, s * 4.1, 4.55, -3.3, T); turn(b, [[1.3, 0.05], [1.25, 1.9], [1.35, 2.0, T], [1.35, 2.15, T], [1.15, 2.2]], s * 4.0, 0, 3.1, M1, { seg: 20 }); dome(b, 1.15, 1.0, s * 4.0, 2.2, 3.1, TEAM); });
    arch(b, 1.8, 2.0, 4.65); awning(b, 3.0, 1.9, 2.5, 0, 5.4); b.moving([3, -1.9, -4.6, 0.8], () => { tube(b, [[-1.9, 1.4, -4.6], [-1.9, 3.9, -4.6]], 0.08, B); turn(b, [[0.001, 0], [0.9, 0.28], [0.7, 0.24, K], [0.001, 0.06, K]], -1.9, 3.8, -4.6, T, { seg: 18, rx: 1.0, crease: 60 }); }); if (near()) { crate(b, 2.3, 4.9, 0.6, B); crate(b, 2.9, 5.1, 0.45); barrel(b, -2.4, 5.0, T); barrel(b, -2.9, 5.2); antenna(b, 1.8, 4.9, -1.0, 2.2); }
  },
  // Tři větrné válce kolem hliněné nádrže
  elektrarna(b) {
    base(b, 7.6, 7.6, 1); mill(b, -2.2, 1.9, -1.7, 0.72, 3.6, 1.6); mill(b, 2.2, 1.9, -1.7, 0.72, 3.6, -1.9); mill(b, 0, 2.4, 1.5, 0.6, 2.9, 2.3); turn(b, [[1.7, 0], [1.6, 1.1], [1.7, 1.2, T], [1.7, 1.4, T], [1.4, 1.45]], 0, 0.05, -2.0, M1, { seg: 26 }); dome(b, 1.4, 0.9, 0, 1.45, -2.0, T); hut(b, 2.2, 1.8, 1.3, 2.2, 1.9); hut(b, 1.9, 1.6, 1.1, -2.3, 1.9); hole(b, 2.2, 0.75, 2.86, 0.8, 1.0); if (mid()) both((s) => tube(b, [[s * 2.2, 0.4, -1.4], [s * 2.0, 0.5, 0], [s * 1.6, 0.4, 1.0]], 0.12, K)); if (near()) { for (let i = 0; i < 4; i++) { pad(b, 0.5, 0.5, 0.5, -3.0 + i * 0.6, 0.4, 3.4, i % 2 ? K : T, { r: 0.06 }); turn(b, [[0.05, 0], [0.05, 0.14], [0, 0.16]], -3.0 + i * 0.6, 0.65, 3.4, L, { seg: 6 }); } barrel(b, 3.3, 3.2); }
  },
  // Homole na krystaly, plátěná stříška nad výsypkou a dřevěný dopravník
  zpracovna(b) {
    base(b, 9.6, 9.6, 2); for (const [x, z, r, h] of [[2.7, -2.7, 1.55, 5.4], [-0.3, -3.2, 1.15, 4.1]]) { turn(b, near() ? [[r, 0], [r * 1.02, h * 0.15], [r * 0.95, h * 0.45], [r * 0.72, h * 0.72], [r * 0.4, h * 0.92], [0.12, h]] : [[r, 0], [r * 0.95, h * 0.45], [r * 0.4, h * 0.9], [0.12, h]], x, 0.05, z, M1, { seg: 26, crease: 60 }); if (near()) for (let j = 0; j < 5; j++) for (let i = 0; i < 7; i++) { const a = (i / 7) * 6.283 + j * 0.45, q = [1.02, 0.99, 0.94, 0.82, 0.62][j]; tube(b, [[x + Math.sin(a) * r * (q - 0.15), h * (0.2 + j * 0.15), z + Math.cos(a) * r * (q - 0.15)], [x + Math.sin(a) * r * (q + 0.14), h * (0.2 + j * 0.15), z + Math.cos(a) * r * (q + 0.14)]], 0.05, B, { seg: 5 }); } hoop(b, r * 0.86, 0.2, 0.3, x, h * 0.58, z, TEAM); }
    hut(b, 4.2, 5.4, 2.0, -2.4, 0.6, { r: 1.0 }); dome(b, 1.6, 1.4, -2.4, 1.95, 0.6, TEAM); hoop(b, 1.7, 0.3, 0.2, -2.4, 1.9, 0.6, T); arch(b, 1.6, 1.7, 3.25, -2.4); prism(b, round(rect(3.4, 2.8, 2.6, 2.6), 0.9), [[0, 0], [0.8, 0.05], [0.8, 0.35], [0.5, 0.45, 0, M2]], M1, { cap: '#2f8fb0' }); const n = near() ? 12 : 4; for (let i = 0; i < n; i++) turn(b, [[0.22, -0.2], [0.26, 0.15], [0, 0.65]], 2.6 + ((i * 7) % 5 - 2) * 0.45, 0.7, 2.6 + ((i * 3) % 3 - 1) * 0.6, '#5fd6e8', { seg: 6, rx: (i % 3 - 1) * 0.4, rz: (i % 5 - 2) * 0.3, crease: 5 }); awning(b, 4.0, 3.4, 2.3, 2.6, 2.6, 0, C);
    if (mid()) { tube(b, [[2.6, 0.9, 1.2], [2.7, 3.2, -1.6]], 0.22, B); both((s) => tube(b, [[2.65 + s * 0.4, 0.1, -0.3], [2.65, 2.3, -0.4]], 0.07, B)); } if (near()) { crate(b, -4.3, -3.6, 0.7, B); crate(b, -3.5, -3.9, 0.5); barrel(b, 0.4, 4.2, T); barrel(b, 0.4, 3.5); hole(b, -4.45, 1.2, 0.6, 0.6, 0.5, Math.PI / 2); }
  },
  // Plátěná dílna na obloucích a hromada šrotu
  tovarna(b) {
    base(b, 9.6, 9.6, 3); vault(b, 7.8, 3.4, 7.6, 0, 0.05, -0.8, TEAM, { wall: 0.9, e: 0.2 }); for (const z of near() ? [-4.5, -2.7, -0.9, 0.9, 2.7] : mid() ? [-4.4, -0.8, 2.7] : [2.7]) { vault(b, 8.1, 3.55, 0.3, 0, 0.05, z, B, { wall: 0.9 }); } for (const z of near() ? [-3.6, -1.8, 0, 1.8] : []) vault(b, 7.88, 3.45, 0.5, 0, 0.05, z, C, { wall: 0.9 }); vault(b, 6.0, 2.6, 0.2, 0, 0.05, 2.98, K, { wall: 0.6 });
    both((s) => { hut(b, 1.3, 6.6, 1.5, s * 4.2, -0.8, { r: 0.4, beams: 0 }); pad(b, 0.5, 2.7, 0.5, s * 3.2, 1.4, 3.1, M1, { r: 0.15 }); if (near()) { lampy(b, s * 2.4, 2.2, 3.2, 0.14); for (let i = 0; i < 3; i++) tube(b, [[s * 3.2, 1.6, -3.6 + i * 2.4], [s * 4.9, 1.6, -3.6 + i * 2.4]], 0.07, B, { seg: 5 }); } });
    turn(b, [[0.7, 0], [0.6, 1.2], [0.4, 3.6], [0.55, 3.8], [0.55, 4.2], [0.35, 4.2], [0.3, 3.6, K], [0, 3.6, K]], -3.5, 0.9, -3.9, M1, { seg: 18 }); hoop(b, 0.62, 0.2, 0.3, -3.5, 3.9, -3.9, T); if (mid()) { tube(b, [[2.6, 0.1, 4.2], [2.6, 3.0, 4.2]], 0.12, B); b.moving([3, 2.6, 4.2, 0.25], () => { tube(b, [[2.6, 3.0, 4.2], [2.6, 3.6, 4.6], [2.6, 3.5, 5.6]], [0.13, 0.11, 0.07], B); tube(b, [[2.6, 3.5, 5.5], [2.6, 2.4, 5.5]], 0.03, IRON); pad(b, 0.3, 0.3, 0.3, 2.6, 2.3, 5.5, T, { r: 0.06 }); }); } if (near()) { for (const [x, z] of [[-3.6, 4.2], [-3.0, 4.5], [-3.9, 4.6]]) turn(b, [[0.2, -0.13], [0.42, -0.13], [0.46, 0], [0.42, 0.13], [0.2, 0.13]], x, 0.32, z, '#23262a', { seg: 16 }); crate(b, 3.8, 4.4, 0.6, B); barrel(b, 4.4, 4.0, T); drum(b, -4.3, 0.45, 3.6, 0.3, 0.9, '#8c2f22', 'z'); }
  },
  // Kruh z písku a kamenů, plátěný hangár a hlídka na kůlech
  letiste(b) {
    base(b, 16.4, 16.4, 4); apron(b, '#8a7452', { line: '#f1ede2', lit: L }); if (near()) for (let i = 0; i < 26; i++) { const s = i % 2 ? 1 : -1, z = -3.4 + (i >> 1) * 0.86; if (z < 7.4) pad(b, 0.34, 0.26, 0.6, s * 7.75, 0.28, z, i % 3 ? '#a08a66' : '#8a7350', { r: 0.12, e: 0.1 }); }
    vault(b, 3.9, 2.2, 9.0, 1.8, 0.05, -5.9, TEAM, { ry: Math.PI / 2, wall: 0.6, e: 0.15 }); for (const x of near() ? [-2.6, -0.4, 1.8, 4.0, 6.2] : mid() ? [-2.6, 1.8, 6.2] : []) vault(b, 4.1, 2.3, 0.26, x, 0.05, -5.9, B, { ry: Math.PI / 2, wall: 0.6 }); for (const x of [0.7, 2.9]) if (mid()) { pad(b, 1.9, 1.3, 0.3, x, 0.72, -3.98, BLACK, { r: 0.1 }); }
    // hlídka na kůlech pod stanovou střechou
    const X = -5.5, Z = -5.6; for (const x of [-1, 1]) for (const z of [-1, 1]) tube(b, [[X + x * 1.1, 0.05, Z + z * 1.1], [X + x * 0.7, 4.0, Z + z * 0.7], [X + x * 0.7, 5.3, Z + z * 0.7]], 0.13, B); pad(b, 2.2, 0.22, 2.2, X, 4.0, Z, B, { r: 0.05 }); if (mid()) pad(b, 1.9, 0.66, 1.9, X, 4.4, Z, M2, { r: 0.1 }); tent(b, 1.8, 1.5, X, 5.3, Z, { n: 8, rim: 0.2 }); if (near()) for (const y of [1.0, 2.0, 3.0]) b.box(2.0 - y * 0.2, 0.08, 0.08, X, y, Z + 1.05 - y * 0.1, B, F);
    if (mid()) { tube(b, [[7.2, 0.1, -3.9], [7.2, 3.4, -3.9]], 0.07, B); turn(b, [[0.36, 0], [0.26, 0.7, C], [0.18, 1.4]], 7.2, 3.3, -3.9, TEAM, { axis: 'z', seg: 12, rx: 0.2 }); } if (near()) { barrel(b, -7.0, -3.6); barrel(b, -6.4, -3.5, T); crate(b, -3.6, -4.6, 0.7, B); }
  },
  // Trs kopulí s dalekohledem
  vyzkum(b) {
    base(b, 7.6, 7.6, 5); turn(b, [[2.5, 0], [2.4, 1.6], [2.5, 1.7, T], [2.5, 1.95, T], [2.3, 2.0]], 0.3, 0.05, -0.5, M1, { seg: 28 }); dome(b, 2.3, 2.0, 0.3, 2.0, -0.5, C); for (const [x, z, r, h, c] of [[-2.4, 1.6, 1.15, 1.2, T], [2.6, 2.0, 0.95, 1.0, TEAM], [-2.5, -2.3, 0.95, 1.6, TEAM]]) { turn(b, [[r, 0], [r * 0.95, h]], x, 0.05, z, M1, { seg: 20 }); dome(b, r * 0.98, r * 0.85, x, h, z, c); } arch(b, 1.1, 1.5, 1.95, 0.3); awning(b, 2.2, 1.6, 1.9, 0.3, 2.9);
    b.moving([3, 0.3, -0.5, 0.3], () => { pad(b, 0.9, 0.5, 2.6, 0.3, 3.62, 0.2, K, { r: 0.1, M: mat(0, 0, 0, 0.55) }); turn(b, [[0.42, -0.9], [0.42, 1.0], [0.5, 1.05, T], [0.6, 2.0, T], [0.45, 2.0], [0.4, 1.7, L], [0, 1.7, L]], 0.3, 4.2, -0.3, B, { seg: 16, axis: 'z', rx: -0.7 }); }); if (near()) { for (let i = 0; i < 6; i++) { const a = i * 1.047 + 0.5; hole(b, 0.3 + Math.sin(a) * 2.42, 1.0, -0.5 + Math.cos(a) * 2.42, 0.4, 0.5, a); } for (let i = 0; i < 4; i++) { turn(b, [[0.16, 0], [0.2, 0.2], [0.08, 0.36], [0.1, 0.46]], 2.0 + i * 0.4, 0.15, 3.4, i % 2 ? T : B, { seg: 10 }); } antenna(b, -2.5, 2.4, -2.3, 2.4); crate(b, -3.2, 3.2, 0.5, B); }
  },
  // Tábor: tři stany kolem ohniště
  kasarna(b) {
    base(b, 7.6, 7.6, 6); tent(b, 2.0, 2.6, -1.7, 1.1, -1.7); turn(b, [[1.9, 0], [1.94, 1.1]], -1.7, 0, -1.7, C, { seg: 10, crease: 12 }); tent(b, 1.7, 2.2, 2.0, 1.0, -1.9, { c: T }); turn(b, [[1.62, 0], [1.66, 1.0]], 2.0, 0, -1.9, C, { seg: 10, crease: 12 }); tent(b, 1.55, 2.0, 2.2, 0.95, 1.7); turn(b, [[1.46, 0], [1.5, 0.95]], 2.2, 0, 1.7, C, { seg: 10, crease: 12 }); if (mid()) { pad(b, 0.8, 1.0, 0.2, -1.7, 0.55, 0.16, K, { r: 0.05 }); pad(b, 0.7, 0.9, 0.2, 2.0, 0.5, -0.3, K, { r: 0.05 }); pad(b, 0.2, 0.9, 0.7, 0.75, 0.5, 1.7, K, { r: 0.05 }); }
    hut(b, 2.4, 1.5, 1.2, -2.2, 2.7, { r: 0.35 }); hole(b, -2.2, 0.7, 3.5, 0.5, 0.9); tube(b, [[-0.4, 0.1, 3.2], [-0.4, 4.4, 3.2]], 0.08, B); b.box(1.3, 0.8, 0.06, 0.3, 3.9, 3.2, TEAM); if (near()) { turn(b, [[0.5, 0], [0.42, 0.18], [0.26, 0.1, K]], -0.1, 0.12, 1.1, '#8a7350', { seg: 9, crease: 10 }); turn(b, [[0.24, 0], [0.12, 0.35], [0, 0.6]], -0.1, 0.16, 1.1, '#ff5a3c', { seg: 7 }); for (let i = 0; i < 3; i++) tube(b, [[0.6 + i * 0.25, 0.1, 3.3], [0.66 + i * 0.25, 1.3, 3.1]], 0.035, K, { seg: 5 }); bags(b, 0.9, 9, 0.2, -3.0, 0.9, 0.9); crate(b, 1.7, 3.5, 0.5, B); }
  },
  // Dřevěná plošina na nohách, dole pytle s pískem, nahoře čtyřče
  // Raketová střílna: zákop za pytli s pískem, v něm tři raketometčíci
  protiletadlova(b) {
    pit(b, 1, true); canopy(b, 4.3, 3.0, 0.95); return crew([[0, 0.62], [-0.72, -0.42], [0.72, -0.42]]);
  },
  // Hliněná věž s trámy a vchodem do tunelu
  // Vstup do tunelu: navážka s dřevěným portálem, nahoře nízká kopule s dělem
  vez(b) {
    mound(b, 1); const h = new Builder(1 / 6); cap(h, 1); gun(h, 0, 0.34, 0.75, 1.9, 0.15, K, { sleeve: B, brake: 'muzzle', tip: T, evac: 0.4 }); if (near()) { both((s) => drum(h, s * 0.72, 0.42, -0.55, 0.16, 0.45, B, 'z')); antenna(h, 0.3, 0.55, -0.5, 1.4); } return Object.assign(h, { y: 1.78, muz: [0, 0.34, 2.7] });
  },
  // Dřevěná loděnice s plachtou, jeřáb z klád a ohnivá věž
  pristav(b, st, quay) {
    quay(b, '#8a6a42', M2); vault(b, 7.2, 2.6, 4.2, -1.6, 0.28, -3.4, TEAM, { wall: 1.0, e: 0.2 }); for (const z of near() ? [-5.4, -4.4, -3.4, -2.4, -1.4] : [-5.3, -1.4]) vault(b, 7.45, 2.72, 0.24, -1.6, 0.28, z, B, { wall: 1.0 }); vault(b, 5.4, 1.9, 0.2, -1.6, 0.28, -1.28, K, { wall: 0.7 }); hut(b, 2.0, 2.4, 2.0, 4.4, -3.6, { r: 0.4, y: 0.28 }); dome(b, 0.8, 0.7, 4.4, 2.2, -3.6, T);
    both((s) => tube(b, [[4.45, 0.2, 1.2 + s * 0.9], [4.45, 4.2, 1.2]], 0.16, B)); tube(b, [[5.5, 0.2, 1.2], [4.45, 4.2, 1.2]], 0.14, B); tube(b, [[5.6, 3.4, 1.2], [4.45, 4.1, 1.2], [0.6, 6.1, 1.2]], [0.2, 0.2, 0.1], B); tube(b, [[0.65, 6.0, 1.2], [0.65, 3.4, 1.2]], 0.04, IRON); pad(b, 0.8, 0.5, 0.7, 0.65, 3.2, 1.2, C, { r: 0.12 }); pad(b, 0.9, 0.7, 0.8, 5.5, 3.2, 1.2, SAND, { r: 0.2 });
    turn(b, [[0.8, 0.2], [0.6, 1.6], [0.45, 3.0], [0.7, 3.2, T], [0.7, 3.45, T], [0.5, 3.5]], -4.45, 0, 4.6, M1, { seg: 18 }); turn(b, [[0.34, 0], [0.4, 0.3], [0.1, 0.8], [0, 0.9]], -4.45, 3.5, 4.6, '#ffcf5a', { seg: 9 }); if (near()) { for (let i = 0; i < 4; i++) tube(b, [[-4.45 + Math.sin(i * 1.57) * 0.55, 3.4, 4.6 + Math.cos(i * 1.57) * 0.55], [-4.45, 4.7, 4.6]], 0.05, B, { seg: 5 }); both((s) => { for (const z of [0.4, 2.4, 4.4]) tube(b, [[s * 3.3, -0.6, z], [s * 3.3, 0.8, z]], 0.16, B); }); barrel(b, 4.2, 5.0, T, 0.3); barrel(b, 4.8, 5.2, B, 0.3); crate(b, 5.1, -1.6, 0.8, B, 0.3); crate(b, -4.9, 0.6, 0.7, B, 0.3); }
  },
};
void ngon; void wheel; void F;
// Navážka nad tunelem: big = druhá úroveň
export function mound(b, k = 1, big) {
  const R = big ? 2.5 : 2.25, H = big ? 2.1 : 1.6; base(b, 4.6 * k, 4.6 * k, 8); turn(b, near() ? [[R, -1.2], [R * 0.97, 0.1], [R * 0.88, H * 0.45], [R * 0.7, H * 0.78], [R * 0.5, H * 0.96], [0, H]] : [[R, -1.2], [R * 0.95, 0.1], [R * 0.66, H * 0.8], [0, H]], 0, 0, -0.15, M2, { seg: 26, crease: 60 });
  vault(b, 2.6, 1.2, 1.7, 0, -0.1, 1.6, M1, { wall: 0.75, e: 0.15 }); vault(b, 1.85, 0.86, 0.5, 0, -0.1, 2.28, BLACK, { wall: 0.72 }); vault(b, 2.8, 1.3, 0.22, 0, -0.08, 2.32, TEAM, { wall: 0.76 }); vault(b, 1.86, 0.87, 0.24, 0, -0.1, 2.36, BLACK, { wall: 0.72 });
  if (mid()) { both((s) => tube(b, [[s * 1.06, -0.2, 2.56], [s * 0.98, 1.22, 2.56]], 0.13, B)); tube(b, [[-1.35, 1.26, 2.56], [1.35, 1.26, 2.56]], 0.15, B); for (let i = 0; i < 4; i++) pad(b, 1.7, 0.07, 0.2, 0, 0.17, 2.62 + i * 0.3, i % 2 ? B : '#8b5a36', { r: 0.03 }); hole(b, -R * 0.86, 0.75, 0.2, 0.7, 0.22, -1.5708); hole(b, R * 0.86, 0.75, 0.2, 0.7, 0.22, 1.5708); }
  bags(b, big ? 1.5 : 1.25, big ? 13 : 11, H - 0.04, 0, -0.15); if (!near()) return; both((s) => { lampy(b, s * 0.62, 1.08, 2.62, 0.09); for (let i = 0; i < 3; i++) { pad(b, 0.54, 0.26, 0.38, s * 1.62, 0.2 + (i % 2) * 0.24, 2.1 + i * 0.32, i % 2 ? '#8a7350' : '#a08a66', { r: 0.12, e: 0.1, M: mat(0, 0, 0, 0, s * 0.2) }); } }); barrel(b, -1.9, -1.6, T); crate(b, 1.85, -1.5, 0.55, B);
  for (let i = 0; i < 9; i++) { const a = 1.3 + i * 0.47; pad(b, 0.4 + (i % 3) * 0.12, 0.3, 0.36, Math.sin(a) * R * 0.98, 0.16, Math.cos(a) * R * 0.98 - 0.15, i % 2 ? '#9a8260' : '#a89272', { r: 0.14, e: 0.1, M: mat(0, 0, 0, 0.2, a) }); }
}
// Nízká pancéřová kopule otočného děla
export function cap(h, k = 1) { turn(h, near() ? [[1.0, -0.1], [1.04, 0.1], [0.92, 0.36], [0.6, 0.56], [0.3, 0.62], [0, 0.63]] : [[1.02, -0.1], [0.92, 0.34], [0.4, 0.6], [0, 0.63]], 0, 0, -0.05, '#93794f', { seg: 20, crease: 50, sz: 1.08, sx: k }); hoop(h, 1.05 * k, 0.12, 0.12, 0, 0.06, -0.05, TEAM); pad(h, 0.9 * k, 0.44, 0.5, 0, 0.34, 0.72, B, { r: 0.12, tz: 0.8 }); if (near()) { turn(h, [[0.24, 0], [0.24, 0.08], [0, 0.1]], -0.35, 0.54, -0.35, K, { seg: 12 }); for (let i = 0; i < 8; i++) { const a = i * 0.785 + 0.39; turn(h, [[0.045, 0], [0, 0.04]], Math.sin(a) * 0.95 * k, 0.28, Math.cos(a) * 0.98 - 0.05, IRON, { seg: 6 }); } } }
// Zákop: násep, pytle ve třech řadách, prkna a bedny s raketami
export function pit(b, k = 1, big) {
  const R = 1.95; base(b, 4.5, 4.5, 7); turn(b, near() ? [[2.35, -0.6], [2.3, 0.1], [2.12, 0.52], [1.92, 0.66], [1.62, 0.62], [1.56, 0.12, K], [0, 0.1, K]] : [[2.35, -0.6], [2.1, 0.55], [1.62, 0.62], [1.56, 0.12, K], [0, 0.1, K]], 0, 0, 0, M2, { seg: 26, crease: 45 }); bags(b, 1.82, 14, 0.74); hoop(b, 2.3, 0.1, 0.12, 0, 0.22, 0, TEAM);
  if (mid()) { for (let i = 0; i < 5; i++) pad(b, 0.42, 0.06, 2.9 - Math.abs(i - 2) * 0.35, (i - 2) * 0.5, 0.17, 0, i % 2 ? B : '#8b5a36', { r: 0.03 }); for (let i = 0; i < 4; i++) { const a = i * 1.5708 + 0.785, s = Math.sin(a), c = Math.cos(a); tube(b, [[s * 1.98, -0.1, c * 1.98], [s * 1.94, big ? 3.1 : 1.5, c * 1.94]], 0.09, B); if (!big) turn(b, [[0.1, 0], [0.12, 0.05], [0, 0.24]], s * 1.94, 1.48, c * 1.94, T, { seg: 9 }); } tube(b, [[1.38, 1.3, -1.38], [1.38, 3.0, -1.38]], 0.05, B); b.moving([8, 1.38, -1.38, 0.16], () => pad(b, 0.03, 0.7, 1.1, 1.38, 2.6, -1.93, TEAM, { r: 0, e: 0.005 })); }
  if (near()) { for (const [x, z] of [[-2.05, 1.75], [2.05, 1.7]]) { pad(b, 0.95, 0.36, 0.5, x, 0.3, z, '#6b5a3a', { r: 0.04, M: mat(0, 0, 0, 0, x * 0.2) }); for (const q of [-0.13, 0.05, 0.2]) turn(b, [[0.07, 0], [0.07, 0.6], [0, 0.8, T]], x - 0.35, 0.53, z + q, '#5b6148', { axis: 'x', seg: 9 }); } void R; }
}
// Plátěná střecha napnutá na čtyřech kůlech: prohnuté stěny, lem v barvě hráče a provazy k zemi
export function canopy(b, w, y, up, two) {
  const lift = (v) => { v.y += (Math.abs(v.x * v.z) / (w * w * 0.25)) * 0.3 - 0.1; }, P = rect(w, w), C2 = '#c7ab7c', q = w / 2; prism(b, P, near() ? [[y - 0.3, 0.02], [y, 0], [y + 0.04, 0, 0, TEAM], [y + 0.12, 0.34, 0, TEAM], [y + up * 0.34, w * 0.2], [y + up * 0.62, w * 0.32], [y + up, w * 0.46]] : [[y - 0.3, 0.02], [y, 0], [y + 0.12, 0.34, 0, TEAM], [y + up * 0.5, w * 0.27], [y + up, w * 0.46]], C2, { bottom: true, crease: 14, warp: lift, cap: B });
  if (!mid()) return; tube(b, [[0, y + up - 0.15, 0], [0, y + up + 0.45, 0]], [0.09, 0.03], B); for (const s of [-1, 1]) for (const r of [-1, 1]) { tube(b, [[s * 1.38, 0.1, r * 1.38], [s * q * 0.96, y + 0.16, r * q * 0.96]], 0.075, B, { seg: 6 }); if (near()) tube(b, [[s * q * 0.98, y + 0.18, r * q * 0.98], [s * (q + 0.55), 0.12, r * (q + 0.35)]], 0.022, C, { seg: 4 }); }
  if (near()) both((s) => { for (const [d, z] of [[0, 0.7], [1, -0.4]]) { void d; prism(b, rect(0.62, 0.5, s * 0.95, z), [[0, 0], [0.04, 0]], s > 0 ? '#a8925f' : '#8b5a36', { warp: (v) => { const m = Math.max(Math.abs(v.x), Math.abs(v.z)); v.y += y + 0.07 + up * (1 - m / q) ** 1.35 * 1.02; } }); } });
  if (two) { prism(b, rect(w * 0.44, w * 0.44), [[y + up + 0.02, 0], [y + up + 0.12, 0, 0, TEAM], [y + up + 0.45, w * 0.13], [y + up + 0.75, w * 0.21]], C2, { bottom: true, crease: 14, warp: (v) => { v.y += Math.abs(v.x * v.z) / (w * w * 0.05) * 0.2; } }); tube(b, [[0, y + up, 0], [0, y + up + 1.1, 0]], 0.05, B); }
}
// Voják pro osádku; pro každou úroveň detailů se skládá jen jednou
const MEN = {};
function man() { const l = level(), d = detail(); if (MEN[l]) return MEN[l]; const t = MODELS.raketak_duna().turret; setDetail(0.5, 1); const h = l ? null : MODELS.raketak_duna().hull; setDetail(d, l); return (MEN[l] = [t, h]); }
// Osádka raketometčíků; skládá se z horních půlek modelu vojáka a otáčí se za cílem
export function crew(P, k = 1.12, tilt = -0.16) {
  const h = new Builder(1 / 6), [body, legs] = man(); for (const [x, z] of P) { const M = mat(x, 0, z, tilt).multiply(new THREE.Matrix4().makeScale(k, k, k)); join(h, body, M); if (near()) { join(h, legs, mat(x, -1.0 * k, z).multiply(new THREE.Matrix4().makeScale(k, k, k))); } } return Object.assign(h, { y: 0.82 + 0.35, muz: [P[0][0] + 0.45, 1.35, P[0][1] + 1.3] });
}
// Přidá do stavby hotový díl posunutý maticí
function join(b, o, M) {
  const p = new THREE.Vector3(), N = new THREE.Matrix3().getNormalMatrix(M), n = o.pos.length / 3; for (let i = 0; i < n; i++) { p.fromArray(o.pos, i * 3).applyMatrix4(M); b.pos.push(p.x, p.y, p.z); p.fromArray(o.nor, i * 3).applyMatrix3(N).normalize(); b.nor.push(p.x, p.y, p.z); b.rg.push(0, 0, 0, 0); }
  const add = (to, from) => { for (let i = 0; i < from.length; i++) to.push(from[i]); }; add(b.col, o.col); add(b.team, o.team); add(b.mat3, o.mat3); add(b.uv, o.uv);
}
