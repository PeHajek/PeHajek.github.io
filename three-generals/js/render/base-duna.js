// Budovy Duny: hranaté hliněné domy s cimbuřím, trámy a plachtami; kopuli, a to polygonální, má jen velitelství.
import * as THREE from 'three';
import { Builder, MODELS, detail, setDetail, F, level, antenna } from './models.js';
import { apron } from './base-unie.js';
import { TEAM, pad, round, tube, gun, drum, lampy, wheel, BLACK, IRON } from './shape.js';
import { both, near, mid, rect, ngon, mat, prism, turn, slab, crate, barrel } from './parts.js';

const M1 = '#c2a27a', M2 = '#b09266', SAND = '#b39a70', T = '#2f9c93', B = '#7a5426', K = '#2a2521', C = '#e0cda4', L = '#58e0d6';
// Udusaný písek s oblými okraji
const base = (b, w, d = w, seed = 0) => { const n = [22, 12, 8][level()] ?? 8, P = Array.from({ length: n }, (_, i) => { const a = (i / n) * 6.2832, k = 1 / Math.max(Math.abs(Math.sin(a)), Math.abs(Math.cos(a))) ** 0.62, j = 1 + Math.sin(i * 2.7 + seed) * 0.03; return [Math.sin(a) * (w / 2) * k * j * 0.94, Math.cos(a) * (d / 2) * k * j * 0.94]; }); prism(b, P, [[-1.4, -0.3], [0.02, 0], [0.16, 0.35]], SAND, { crease: 70 }); };
// Hranatý hliněný dům: zkosené stěny, římsa, pruh v barvě hráče, cimbuří a trámy ve zdi
const house = (b, w, d, h, x, z, { y = 0.05, c = M1, band = TEAM, beams = 1, teeth = 1, tap = 0.14, ry = 0 } = {}) => {
  const M = mat(x, y, z, 0, ry), P = round(rect(w, d), 0.07), W2 = w / 2 - tap - 0.17, D2 = d / 2 - tap - 0.17;
  prism(b, P, near() ? [[0, -0.14, 0, M2], [0.34, -0.1, 0, M2], [0.38, 0], [h, tap], [h, tap + 0.32], [h - 0.2, tap + 0.34, 0, M2]] : [[0, -0.1], [h, tap], [h, tap + 0.32], [h - 0.2, tap + 0.34, 0, M2]], c, { M, cap: M2, crease: 20 });
  if (band) prism(b, P, [[h - 0.62, tap - 0.07], [h - 0.3, tap - 0.06], [h - 0.3, tap + 0.3]], band, { M, crease: 20 });
  if (teeth && mid()) for (const s of [-1, 1]) for (const q of [-1, 1]) lump(b, M, 0.44, 0.36, 0.44, s * W2, h + 0.17, q * D2, c);
  if (!near()) return; const k = Math.max(2, Math.floor(w / 0.8)); if (teeth > 1) for (let i = 1; i < k; i++) for (const q of [-1, 1]) lump(b, M, 0.34, 0.24, 0.3, (i / k - 0.5) * 2 * W2, h + 0.11, q * D2, c); if (teeth > 1) { const n = Math.max(2, Math.floor(d / 0.8)); for (let i = 1; i < n; i++) for (const q of [-1, 1]) lump(b, M, 0.3, 0.24, 0.34, q * W2, h + 0.11, (i / n - 0.5) * 2 * D2, c); }
  if (beams) for (let i = 0; i < k; i++) { const t = (i - (k - 1) / 2) * ((w - 0.7) / k); tube(b, [[t, h - 0.85, -d / 2 - 0.1], [t, h - 0.85, d / 2 + 0.1]], 0.065, B, { M, seg: 6 }); }
};
const lump = (b, M, w, h, d, x, y, z, c) => pad(b, w, h, d, 0, 0, 0, c, { r: 0.05, e: 0.04, M: M.clone().multiply(mat(x, y, z)) });
// Opěrák u zdi: šikmý hliněný klín; ry = na které straně stojí
const prop = (b, x, z, h, ry = 0, w = 0.6) => { if (mid()) slab(b, [[-0.1, 0], [-0.1, h], [0.16, h], [0.62, 0.05]], w, M2, { r: 0.04, e: 0.05, M: mat(x, 0.05, z, 0, ry) }); };
// Vrata: tmavý otvor v trámovém rámu s překladem v barvě hráče
const gate = (b, w, h, x, z, { y = 0.05, ry = 0, lintel = TEAM } = {}) => { const M = mat(x, y, z, 0, ry), Q = (a, e, f, g, i, j, c) => pad(b, a, e, f, 0, 0, 0, c, { r: 0.04, e: 0.03, M: M.clone().multiply(mat(g, i, j)) }); Q(w, h, 0.3, 0, h / 2, 0, BLACK); both((s) => Q(0.26, h + 0.1, 0.46, s * (w / 2 + 0.1), h / 2, 0.04, B)); Q(w + 0.9, 0.34, 0.56, 0, h + 0.12, 0.06, lintel); };
// Pytle s pískem do obdélníku; vpředu zůstává mezera
const wall = (b, w, d, y, x = 0, z = 0, gap = 0) => { const C2 = '#a08a66'; if (!near()) { both((s) => { pad(b, w + 0.3, 0.46, 0.34, x, y + 0.1, z + (s * d) / 2, C2, { r: 0 }); pad(b, 0.34, 0.46, d, x + (s * w) / 2, y + 0.1, z, C2, { r: 0 }); }); return; } for (let j = 0; j < 2; j++) for (const [len, side] of [[w, 0], [d, 1]]) { const n = Math.round(len / 0.56); for (const s of [-1, 1]) for (let i = 0; i <= n; i++) { const t = ((i + (j ? 0.5 : 0)) / n - 0.5) * len; if (t > len / 2 + 0.05 || (!side && s > 0 && Math.abs(t) < gap / 2)) continue; pad(b, side ? 0.34 : 0.54, 0.26, side ? 0.54 : 0.34, x + (side ? (s * w) / 2 : t), y + j * 0.24, z + (side ? t : (s * d) / 2), (i + j) % 3 ? C2 : '#8a7350', { r: 0.11, e: 0.1 }); } } };
// Polygonální kopule: rovné trojúhelníkové plošky mezi trámky; n = počet stran, stejný i z dálky
const geodome = (b, r, h, x, y, z, c, c2, n = 8) => {
  const A = [0, 0.52, 1.02], P = A.map((a, j) => Array.from({ length: n }, (_, i) => { const q = ((i + 0.5 + j / 2) / n) * 6.2832; return new THREE.Vector3(x + Math.sin(q) * r * Math.cos(a), y + h * Math.sin(a), z + Math.cos(q) * r * Math.cos(a)); })), top = new THREE.Vector3(x, y + h, z);
  const tri = (p, q, o, col) => { const m = new THREE.Vector3().crossVectors(q.clone().sub(p), o.clone().sub(p)).normalize(), out = p.clone().add(q).add(o).divideScalar(3).sub(new THREE.Vector3(x, y, z)); if (m.dot(out) < 0) { m.negate(); [q, o] = [o, q]; } b.tri([p, q, o], [m, m, m], col); };
  const rib = (p, q) => { if (near()) tube(b, [p.toArray(), q.toArray()], 0.075, B, { seg: 5 }); };
  for (let i = 0; i < n; i++) { const k = (i + 1) % n; for (let j = 0; j < 2; j++) { const lo = P[j], up = P[j + 1]; tri(lo[i], lo[k], up[i], c); tri(up[i], up[k], lo[k], c2); rib(lo[i], up[i]); rib(lo[k], up[i]); rib(up[i], up[k]); } tri(P[2][i], P[2][k], top, i % 2 ? c2 : c); rib(P[2][i], top); }
};
const hole = (b, x, y, z, w, h, ry = 0) => { if (!mid()) return; const M = mat(x, y, z, 0, ry); pad(b, w + 0.24, h + 0.2, 0.12, 0, 0, 0, B, { r: 0.05, M }); pad(b, w, h, 0.18, 0, 0, 0, BLACK, { r: 0.05, M }); };
// Plachta mezi čtyřmi kůly
const awning = (b, w, d, h, x, z, ry = 0, c = TEAM) => { const M = mat(x, 0, z, 0, ry); prism(b, rect(w, d), [[h - 0.05, 0], [h + 0.02, 0]], c, { M, bottom: true, warp: (v) => { v.y += (Math.abs(v.x / w) * Math.abs(v.z / d)) * 1.2 - 0.12; } }); if (mid()) for (const s of [-1, 1]) for (const q of [-1, 1]) tube(b, [[(s * w) / 2, 0.05, (q * d) / 2], [(s * w) / 2, h + 0.3, (q * d) / 2]], 0.07, B, { M, seg: 5 }); };
// Větrný válec: dvě vypuklé lopatky kolem svislého sloupu
const mill = (b, x, y, z, r, h, sp) => { tube(b, [[x, 0.1, z], [x, y + h + 0.5, z]], [0.2, 0.09], B); if (mid()) for (let i = 0; i < 3; i++) { const a = i * 2.094; tube(b, [[x, y * 0.75, z], [x + Math.sin(a) * 0.9, 0.12, z + Math.cos(a) * 0.9]], 0.08, B); } b.moving([3, x, z, sp], () => { both((s) => { turn(b, [[r, 0], [r, h]], x + s * r * 0.8, y, z, s > 0 ? TEAM : C, { seg: 24, half: 3.1416, ry: s > 0 ? 0 : Math.PI, crease: 60 }); turn(b, [[r * 0.93, h], [r * 0.93, 0]], x + s * r * 0.8, y, z, s > 0 ? TEAM : C, { seg: 24, half: 3.1416, ry: s > 0 ? 0 : Math.PI, crease: 60 }); }); for (const q of [0, h]) pad(b, r * 3.6, 0.12, 0.4, x, y + q, z, B, { r: 0.05 }); }); };

export const DUNA = {
  // Raketová baterie: šikmý rošt se čtyřiadvaceti raketami na otočném kruhu, kolem pytle s pískem a zásoba střel
  zbran(b) {
    const RD = '#b5402f', W = '#e8dcc0'; base(b, 10, 10, 6); prism(b, round(rect(6.6, 5.6, 0, -0.3), 0.1), [[0, -0.1], [0.7, 0.05], [0.7, 0.3], [1.05, 0.36, 0, T], [1.05, 0.5, 0, T]], M1, { cap: M2, crease: 20 }); wall(b, 8.6, 7.4, 0.28, 0, -0.4, 5);
    // podpěry a rám
    const M = mat(0, 3.5, -0.3, -0.62), nx = 6, ny = 4, G2 = 0.86; both((s) => { slab(b, [[-1.5, 1.0], [-0.55, 3.9], [0.25, 3.9], [1.2, 1.0]], 0.4, B, { x: s * 2.75, r: 0.12, e: 0.06 }); turn(b, [[0.42, 0], [0.42, 0.16], [0.2, 0.22], [0, 0.22]], s * 2.95, 3.5, -0.3, IRON, { axis: 'x', ry: s > 0 ? 0 : Math.PI, seg: 14 }); if (mid()) { tube(b, [[s * 1.7, 1.0, 1.9], [s * 1.7, 2.9, 1.0]], [0.22, 0.22, 0.13], '#8d9196'); } });
    for (const z of [-1.7, 1.3]) { for (const y of [-1.85, 1.85]) slab(b, [[z - 0.17, y - 0.11], [z - 0.17, y + 0.11], [z + 0.17, y + 0.11], [z + 0.17, y - 0.11]], 5.5, TEAM, { r: 0.03, e: 0.03, M }); both((s) => slab(b, [[z - 0.17, -1.9], [z - 0.17, 1.9], [z + 0.17, 1.9], [z + 0.17, -1.9]], 0.22, TEAM, { x: s * 2.66, r: 0.03, e: 0.03, M })); }
    if (level() > 1) slab(b, [[-2.5, -1.7], [-2.5, 1.7], [2.2, 1.7], [2.2, -1.7]], 5.0, C, { r: 0, M });
    for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) { if (level() > 1 && (i % 2 || j % 2)) continue; const x = (i - (nx - 1) / 2) * G2, y = (j - (ny - 1) / 2) * G2; if (mid()) turn(b, near() ? [[0.3, -2.5, K], [0.39, -2.5], [0.39, 2.3], [0.33, 2.3, K], [0.31, 1.6, K]] : [[0.39, -2.5], [0.39, 2.3], [0.3, 2.3, K]], x, y, 0, C, { axis: 'z', seg: near() ? 14 : 9, M }); turn(b, near() ? [[0.24, 1.8], [0.24, 2.55], [0.2, 2.85, RD], [0.1, 3.1, RD], [0, 3.2, RD]] : [[0.26, 2.2], [0.24, 2.6], [0, 3.2, RD]], x, y, 0, W, { axis: 'z', seg: 10, M }); }
    // velín, dvě hromady střel a plachta
    house(b, 2.2, 2.0, 2.0, -3.6, 3.4, { teeth: 2 }); hole(b, -3.6, 0.75, 4.4, 0.7, 1.2); awning(b, 2.6, 2.2, 2.0, 3.6, 3.5); const pile = (x, z) => { for (let j = 0; j < 2; j++) for (let i = 0; i < 3 - j; i++) turn(b, [[0.18, -0.95], [0.22, -0.9], [0.22, 0.5], [0.14, 0.78, RD], [0, 0.95, RD]], x + (i - (2 - j) / 2) * 0.48, 0.36 + j * 0.4, z, W, { axis: 'z', seg: 10 }); }; pile(3.6, 3.5);
    if (mid()) { pile(3.9, -3.9); mill(b, -4.0, 1.6, -3.9, 0.42, 2.0, 1.8); b.moving([3, 0, 4.4, 6], () => b.box(0.5, 0.2, 0.18, 0, 0.5, 4.4, '#ff5a3c', F)); } if (near()) { crate(b, -2.0, 4.3, 0.6, B); barrel(b, 2.0, 4.4, T); barrel(b, -4.5, 1.6); for (const s of [-1, 1]) tube(b, [[s * 2.4, 1.0, -1.6], [s * 1.8, 1.8, -2.4], [s * 1.2, 2.2, -2.5]], 0.1, K); }
  },
  // Hranatá pevnost: zeď s cimbuřím, čtyři nárožní věže a osmihranná síň s polygonální kopulí
  velitelstvi(b) {
    base(b, 11.6); house(b, 9.6, 8.6, 2.2, 0, -0.7, { teeth: 2 }); const M = mat(0, 0, -0.7), O = (r) => ngon(r, 8, 0.3927);
    prism(b, O(3.75), [[1.9, 0], [3.0, 0.08], [3.0, 0.2]], M1, { M, cap: M2, crease: 14 }); prism(b, O(3.75), [[2.62, 0], [2.9, 0]], T, { M, crease: 14 }); geodome(b, 3.45, 2.75, 0, 3.0, -0.7, TEAM, C);
    prism(b, O(0.7), [[5.6, 0], [6.0, 0.06], [6.0, -0.12], [6.2, -0.12]], M1, { M, cap: T, crease: 14 }); tube(b, [[0, 6.1, -0.7], [0, 7.5, -0.7]], [0.07, 0.03], B);
    if (mid()) for (let i = 0; i < 8; i++) { const a = i * 0.7854; hole(b, Math.sin(a) * 3.46, 2.25, -0.7 + Math.cos(a) * 3.46, 0.7, 0.42, a); }
    // zadní věže jsou vyšší, přední hlídají bránu
    both((s) => { house(b, 1.9, 1.9, 5.0, s * 4.3, -4.2, { tap: 0.24, beams: 0 }); house(b, 2.3, 2.3, 3.2, s * 4.1, 3.3, { tap: 0.2, teeth: 2 }); if (mid()) { for (let i = 0; i < 4; i++) { const a = i * 1.5708; hole(b, s * 4.3 + Math.sin(a) * 0.8, 3.9, -4.2 + Math.cos(a) * 0.8, 0.5, 0.7, a); } hole(b, s * 4.1, 1.7, 4.37, 0.6, 0.7); hole(b, s * 5.17, 1.7, 3.3, 0.6, 0.7, s * 1.5708); for (const z of [-2.2, 0.4]) prop(b, s * 4.75, z, 1.6, s * 1.5708, 0.55); } });
    house(b, 3.6, 1.6, 2.7, 0, 3.5, { beams: 0 }); gate(b, 1.9, 1.7, 0, 4.24); awning(b, 3.0, 1.5, 2.45, 0, 5.2);
    b.moving([3, -2.7, 1.9, 0.8], () => { tube(b, [[-2.7, 2.0, 1.9], [-2.7, 3.3, 1.9]], 0.08, B); turn(b, [[0.001, 0], [0.8, 0.26], [0.62, 0.22, K], [0.001, 0.06, K]], -2.7, 3.2, 1.9, T, { seg: 8, rx: 1.0, crease: 12 }); });
    if (near()) { crate(b, 2.3, 5.2, 0.6, B); crate(b, 2.9, 5.4, 0.45); barrel(b, -2.3, 5.2, T); barrel(b, -2.9, 5.3); antenna(b, 2.7, 2.0, 1.9, 2.2); both((s) => lampy(b, s * 1.35, 1.75, 4.55, 0.11)); }
  },
  // Tři větrné válce kolem hliněné nádrže
  elektrarna(b) {
    base(b, 7.6, 7.6, 1); mill(b, -2.2, 1.9, -1.7, 0.72, 3.6, 1.6); mill(b, 2.2, 1.9, -1.7, 0.72, 3.6, -1.9); mill(b, 0, 2.4, 1.5, 0.6, 2.9, 2.3); house(b, 2.9, 2.5, 2.1, 0, -2.0, { teeth: 2 }); pad(b, 1.5, 0.5, 1.2, 0, 2.2, -2.0, T, { r: 0.05 }); house(b, 2.3, 2.0, 1.6, 2.2, 1.9); house(b, 2.0, 1.8, 1.3, -2.3, 1.9, { band: T }); hole(b, 2.2, 0.7, 2.92, 0.8, 1.1); if (mid()) both((s) => tube(b, [[s * 2.2, 0.4, -1.4], [s * 2.0, 0.5, 0], [s * 1.6, 0.4, 1.0]], 0.12, K)); if (near()) { for (let i = 0; i < 4; i++) { pad(b, 0.5, 0.5, 0.5, -3.0 + i * 0.6, 0.4, 3.4, i % 2 ? K : T, { r: 0.06 }); turn(b, [[0.05, 0], [0.05, 0.14], [0, 0.16]], -3.0 + i * 0.6, 0.65, 3.4, L, { seg: 6 }); } barrel(b, 3.3, 3.2); }
  },
  // Hranaté sýpky na krystaly s trámy, hala s vraty a dřevěný dopravník
  zpracovna(b) {
    base(b, 9.6, 9.6, 2); for (const [x, z, r, h] of [[2.7, -2.7, 2.7, 5.0], [-0.1, -3.2, 2.1, 3.8]]) { house(b, r, r, h, x, z, { tap: 0.3, teeth: 1, beams: 0 }); if (near()) for (let j = 0; j < 4; j++) for (const q of [-0.28, 0, 0.28]) { const y = h * (0.2 + j * 0.16), k = r / 2 + 0.12 - j * 0.045; tube(b, [[x + q * r, y, z - k], [x + q * r, y, z + k]], 0.055, B, { seg: 5 }); tube(b, [[x - k, y - 0.12, z + q * r], [x + k, y - 0.12, z + q * r]], 0.055, B, { seg: 5 }); } if (mid()) pad(b, r * 0.42, 0.3, r * 0.42, x, h + 0.02, z, B, { r: 0.04 }); }
    house(b, 4.2, 5.4, 2.7, -2.4, 0.6, { teeth: 2 }); house(b, 2.4, 2.4, 1.2, -2.6, -0.3, { y: 2.5, band: T, beams: 0 }); gate(b, 2.2, 1.7, -2.4, 3.26); both((s) => prop(b, -2.4 + s * 1.75, 3.3, 1.7, 0, 0.5));
    prism(b, round(rect(3.4, 2.8, 2.6, 2.6), 0.1), [[0, 0], [0.8, 0.05], [0.8, 0.35], [0.5, 0.45, 0, M2]], M1, { cap: '#2f8fb0', crease: 20 }); const n = near() ? 12 : 4; for (let i = 0; i < n; i++) turn(b, [[0.22, -0.2], [0.26, 0.15], [0, 0.65]], 2.6 + ((i * 7) % 5 - 2) * 0.45, 0.7, 2.6 + ((i * 3) % 3 - 1) * 0.6, '#5fd6e8', { seg: 6, rx: (i % 3 - 1) * 0.4, rz: (i % 5 - 2) * 0.3, crease: 5 });
    // dřevěný dopravník z výsypky do věže
    if (mid()) { slab(b, [[1.5, 0.8], [1.6, 1.1], [-1.9, 3.7], [-2.0, 3.4]], 0.8, B, { x: 2.7, r: 0.03 }); slab(b, [[1.3, 1.2], [1.3, 1.28], [-1.8, 3.6], [-1.8, 3.52]], 0.56, K, { x: 2.7, r: 0, e: 0.01 }); both((s) => tube(b, [[2.7 + s * 0.42, 0.1, -0.2], [2.7 + s * 0.42, 2.1, -0.2]], 0.07, B)); } if (near()) { crate(b, -4.3, -3.6, 0.7, B); crate(b, -3.5, -3.9, 0.5); barrel(b, 0.4, 4.2, T); barrel(b, 0.4, 3.5); for (const z of [-0.6, 0.8, 2.1]) hole(b, -4.45, 1.2, z, 0.5, 0.6, -Math.PI / 2); }
  },
  // Velká dílna: hliněná hala se světlíkem, dvoje vrata, ozubené kolo na průčelí, komín a jeřáb s tankovou věží
  tovarna(b) {
    base(b, 9.6, 9.6, 3); house(b, 8.0, 6.0, 3.3, -0.3, -1.6, { teeth: 2 }); house(b, 4.6, 4.4, 1.5, -0.9, -1.8, { y: 3.1, beams: 0, tap: 0.08 }); if (mid()) both((s) => { for (let i = 0; i < 3; i++) hole(b, -0.9 + s * 2.3, 3.75, -3.1 + i * 1.3, 0.8, 0.5, s * 1.5708); }); if (mid()) for (let i = 0; i < 4; i++) pad(b, 0.8, 0.12, 0.7, -2.4 + i * 1.0, 4.46, -1.8, i % 2 ? '#8d9196' : '#7c6a50', { r: 0.03, e: 0.02 });
    // dvoje vrata, v levých svítí výheň a pravá jsou pootevřená
    for (const x of [-2.3, 1.2]) gate(b, 2.7, 2.2, x, 1.45); pad(b, 1.7, 0.7, 0.1, -2.3, 0.5, 1.62, '#ff8a3c', { r: 0.1, e: 0.03 }); if (mid()) { for (let i = 0; i < 4; i++) pad(b, 0.3, 2.0, 0.1, 0.05 + i * 0.32, 1.08, 1.72, i % 2 ? B : '#8b5a36', { r: 0.03, e: 0.02 }); for (const y of [0.55, 1.6]) pad(b, 1.35, 0.14, 0.08, 0.52, y, 1.79, IRON, { r: 0.02, e: 0.01 }); for (const x of [-4.1, -0.55, 2.95]) prop(b, x, 1.45, 2.3, 0, 0.55); for (const z of [-3.6, -1.4]) { prop(b, -4.3, z, 2.4, -1.5708); } }
    // ozubené kolo na průčelí světlíku
    turn(b, [[0.62, -0.08], [0.62, 0.1], [0.3, 0.12], [0.26, 0.04, K], [0, 0.04, K]], -0.9, 3.85, 0.42, T, { axis: 'z', seg: 20 }); if (mid()) for (let i = 0; i < 8; i++) { const a = i * 0.7854; b.box(0.24, 0.26, 0.16, -0.9 + Math.sin(a) * 0.68, 3.85 + Math.cos(a) * 0.68, 0.43, T, { rz: -a }); }
    // kovárna s hranatým komínem
    house(b, 1.9, 3.2, 2.1, 4.0, -2.6, { band: T, beams: 0 }); house(b, 1.15, 1.15, 5.6, 4.0, -3.4, { tap: 0.16, beams: 0, teeth: 0 }); if (mid()) { pad(b, 0.5, 0.2, 0.5, 4.0, 5.56, -3.4, K, { r: 0.03 }); hole(b, 4.96, 0.8, -1.9, 0.9, 1.2, 1.5708); }
    // portálový jeřáb: na laně visí tanková věž
    both((s) => { tube(b, [[0.6 + s * 2.9, 0.05, 3.4], [0.6 + s * 2.9, 3.5, 3.4]], 0.17, B); if (mid()) { tube(b, [[0.6 + s * 2.9, 0.1, 4.3], [0.6 + s * 2.9, 1.9, 3.4]], 0.09, B); tube(b, [[0.6 + s * 2.9, 2.5, 3.4], [0.6 + s * 2.0, 3.5, 3.4]], 0.09, B); } }); pad(b, 6.6, 0.34, 0.4, 0.6, 3.6, 3.4, B, { r: 0.04 }); pad(b, 0.7, 0.4, 0.62, 1.7, 3.55, 3.4, TEAM, { r: 0.05 });
    if (mid()) { tube(b, [[1.7, 3.4, 3.4], [1.7, 2.5, 3.4]], 0.04, IRON); pad(b, 1.3, 0.5, 1.3, 1.7, 2.1, 3.4, '#9a8260', { r: 0.2, tx: 0.8, tz: 0.8 }); turn(b, [[0.09, 0], [0.08, 1.0], [0.12, 1.02], [0.12, 1.2], [0, 1.2]], 1.7, 2.1, 4.0, K, { axis: 'z', seg: 10 }); both((s) => tube(b, [[1.7, 2.7, 3.4], [1.7 + s * 0.45, 2.3, 3.4]], 0.025, IRON, { seg: 4 })); }
    if (near()) { for (const x of [-3.9, -0.55, 2.9]) lampy(b, x, 2.62, 1.8, 0.13); for (const [x, z] of [[-3.9, 3.6], [-3.3, 3.9], [-4.1, 4.1]]) turn(b, [[0.2, -0.13], [0.42, -0.13], [0.46, 0], [0.42, 0.13], [0.2, 0.13]], x, 0.32, z, '#23262a', { seg: 16 }); crate(b, 4.3, 4.2, 0.6, B); barrel(b, 4.3, 0.2, T); barrel(b, 4.0, 0.8); drum(b, -4.2, 0.45, 2.9, 0.28, 0.9, '#8c2f22', 'z'); for (let i = 0; i < 3; i++) pad(b, 0.5, 0.1, 1.5, -2.5 + i * 0.5, 0.2 + (i % 2) * 0.06, 3.9, '#8d9196', { r: 0.02, e: 0.02, M: mat(0, 0, 0, 0, i * 0.2) }); }
  },
  // Udusaná plocha, hliněný hangár s trojími vraty a hlídka na kůlech
  letiste(b) {
    base(b, 16.4, 16.4, 4); apron(b, '#8a7452', { line: '#f1ede2', lit: L }); if (near()) for (let i = 0; i < 26; i++) { const s = i % 2 ? 1 : -1, z = -3.4 + (i >> 1) * 0.86; if (z < 7.4) pad(b, 0.34, 0.26, 0.6, s * 7.75, 0.28, z, i % 3 ? '#a08a66' : '#8a7350', { r: 0.12, e: 0.1 }); }
    house(b, 9.2, 3.5, 2.5, 1.8, -5.9, { teeth: 2 }); house(b, 3.4, 2.2, 1.1, 1.8, -6.1, { y: 2.3, band: T, beams: 0 }); for (const x of [-1.1, 1.8, 4.7]) gate(b, 2.1, 1.5, x, -4.18); if (mid()) for (const x of [-2.55, 0.35, 3.25, 6.15]) prop(b, x, -4.2, 1.6, 0, 0.45);
    // hlídka na kůlech s rovnou stříškou
    const X = -5.5, Z = -5.6; for (const x of [-1, 1]) for (const z of [-1, 1]) tube(b, [[X + x * 1.1, 0.05, Z + z * 1.1], [X + x * 0.7, 4.0, Z + z * 0.7], [X + x * 0.7, 5.3, Z + z * 0.7]], 0.13, B); pad(b, 2.2, 0.22, 2.2, X, 4.0, Z, B, { r: 0.05 }); if (mid()) pad(b, 1.9, 0.66, 1.9, X, 4.4, Z, M2, { r: 0.1 }); prism(b, rect(2.9, 2.9), [[5.3, 0], [5.42, 0], [5.62, 0.1]], TEAM, { M: mat(X, 0, Z), bottom: true, crease: 14 }); if (mid()) pad(b, 1.5, 0.2, 1.5, X, 5.7, Z, B, { r: 0.05 }); if (near()) for (const y of [1.0, 2.0, 3.0]) b.box(2.0 - y * 0.2, 0.08, 0.08, X, y, Z + 1.05 - y * 0.1, B, F);
    if (mid()) { tube(b, [[7.2, 0.1, -3.9], [7.2, 3.4, -3.9]], 0.07, B); turn(b, [[0.36, 0], [0.26, 0.7, C], [0.18, 1.4]], 7.2, 3.3, -3.9, TEAM, { axis: 'z', seg: 12, rx: 0.2 }); } if (near()) { barrel(b, -7.0, -3.6); barrel(b, -6.4, -3.5, T); crate(b, -3.6, -4.6, 0.7, B); }
  },
  // Stupňovitá stavba s dalekohledem na vrcholu
  vyzkum(b) {
    base(b, 7.6, 7.6, 5); house(b, 5.6, 4.8, 1.9, 0.2, -0.8, { teeth: 2 }); house(b, 3.8, 3.4, 1.6, 0.2, -0.8, { y: 1.7, band: T }); prism(b, round(rect(2.2, 2.0, 0.2, -0.8), 0.06), [[3.0, 0], [3.7, 0.08], [3.7, 0.3]], C, { cap: M2, crease: 20 }); gate(b, 1.3, 1.35, 0.2, 1.62); both((s) => prop(b, 0.2 + s * 1.7, 1.6, 1.4, 0, 0.5));
    house(b, 1.7, 1.7, 2.7, -2.7, 2.2, { beams: 0 }); house(b, 1.5, 1.5, 1.5, 2.8, 2.3, { band: T, beams: 0 }); awning(b, 2.2, 1.5, 1.9, 0.2, 2.8); if (mid()) { hole(b, -2.7, 0.7, 3.06, 0.6, 1.1); both((s) => { for (const z of [-2.0, -0.6]) hole(b, 0.2 + s * 2.78, 0.95, z, 0.5, 0.6, s * 1.5708); hole(b, 0.2 + s * 1.05, 2.45, 0.9, 0.5, 0.5); }); }
    // dalekohled na otočném trámu
    b.moving([3, 0.2, -0.8, 0.3], () => { pad(b, 1.1, 0.3, 1.1, 0.2, 3.85, -0.8, B, { r: 0.05 }); both((s) => pad(b, 0.16, 0.9, 0.5, 0.2 + s * 0.52, 4.35, -0.8, B, { r: 0.04 })); turn(b, [[0.42, -0.9], [0.42, 1.0], [0.5, 1.05, T], [0.6, 2.0, T], [0.45, 2.0], [0.4, 1.7, L], [0, 1.7, L]], 0.2, 4.6, -0.7, B, { seg: 16, axis: 'z', rx: -0.7 }); });
    if (near()) { for (let i = 0; i < 4; i++) turn(b, [[0.16, 0], [0.2, 0.2], [0.08, 0.36], [0.1, 0.46]], 1.2 + i * 0.4, 0.15, 3.4, i % 2 ? T : B, { seg: 10 }); antenna(b, -2.7, 2.7, 2.2, 2.4); crate(b, -3.3, 0.6, 0.5, B); pad(b, 0.9, 0.06, 0.7, 2.8, 1.75, 2.3, '#1d2f4a', { r: 0.02, e: 0.01, M: mat(0, 0, 0, 0.4) }); }
  },
  // Pevnost: ubytovna s cimbuřím, strážní věž a zděný dvůr s ohništěm a terči
  kasarna(b) {
    base(b, 7.6, 7.6, 6); house(b, 6.6, 2.6, 2.6, 0.2, -2.1, { teeth: 2 }); gate(b, 1.1, 1.5, 0.4, -0.76); if (mid()) for (const x of [-2.2, -1.0, 1.8, 2.9]) hole(b, x, 1.2, -0.82, 0.5, 0.55); house(b, 2.0, 2.0, 4.4, -2.5, 1.0, { tap: 0.22, beams: 0 }); if (mid()) { for (let i = 0; i < 4; i++) { const a = i * 1.5708; hole(b, -2.5 + Math.sin(a) * 0.86, 3.35, 1.0 + Math.cos(a) * 0.86, 0.5, 0.5, a); } hole(b, -2.5, 0.75, 1.98, 0.6, 1.2); }
    // nízká zeď dvora s průchodem vpředu
    for (const [w, d, x, z] of [[2.5, 0.42, -2.1, 3.3], [2.0, 0.42, 2.3, 3.3], [0.42, 3.9, 3.35, 1.3]]) { pad(b, w, 0.95, d, x, 0.5, z, M1, { r: 0.05, e: 0.05 }); if (near()) for (let i = 0; i < Math.round(Math.max(w, d) / 0.8); i++) { const t = (i + 0.5) / Math.round(Math.max(w, d) / 0.8) - 0.5; pad(b, 0.36, 0.26, 0.36, x + (w > d ? t * w : 0), 1.08, z + (w > d ? 0 : t * d), M1, { r: 0.05, e: 0.04 }); } } both((s) => pad(b, 0.55, 1.6, 0.55, 0.22 + s * 1.05, 0.8, 3.3, M1, { r: 0.05, e: 0.05 })); if (mid()) pad(b, 2.9, 0.2, 0.4, 0.22, 1.7, 3.3, TEAM, { r: 0.04 });
    prism(b, rect(2.4, 1.7), [[0, 0], [0.07, 0]], TEAM, { M: mat(2.1, 1.75, 0.35, 0.16), bottom: true }); if (mid()) both((s) => tube(b, [[2.1 + s * 1.1, 0.05, 1.1], [2.1 + s * 1.1, 1.7, 1.1]], 0.06, B)); tube(b, [[-2.5, 4.2, 1.0], [-2.5, 6.6, 1.0]], 0.07, B); b.moving([8, -2.5, 1.0, 0.16], () => pad(b, 0.04, 0.8, 1.3, -2.5, 6.1, 0.35, TEAM, { r: 0, e: 0.005 }));
    if (near()) { turn(b, [[0.5, 0], [0.42, 0.18], [0.26, 0.1, K]], -0.2, 0.12, 1.4, '#8a7350', { seg: 9, crease: 10 }); turn(b, [[0.24, 0], [0.12, 0.35], [0, 0.6]], -0.2, 0.16, 1.4, '#ff5a3c', { seg: 7 }); for (const x of [1.5, 2.5]) { tube(b, [[x, 0.1, 2.6], [x, 1.1, 2.6]], 0.05, B, { seg: 5 }); pad(b, 0.6, 0.6, 0.1, x, 1.0, 2.54, C, { r: 0.04 }); pad(b, 0.24, 0.24, 0.12, x, 1.0, 2.53, '#b5402f', { r: 0.03 }); } for (let i = 0; i < 3; i++) tube(b, [[1.5 + i * 0.25, 0.1, -0.2], [1.5 + i * 0.25, 1.3, -0.5]], 0.035, K, { seg: 5 }); crate(b, 2.8, 0.2, 0.5, B); barrel(b, -3.3, -0.3, T); }
  },
  // Raketová střílna: zákop za pytli s pískem, v něm tři raketometčíci
  protiletadlova(b) {
    pit(b, 1, true); canopy(b, 4.3, 3.0, 0.5); return crew([[0, 0.62], [-0.72, -0.42], [0.72, -0.42]]);
  },
  // Vstup do tunelu: hranatý bunkr s dřevěným portálem, nahoře nízká věžička s dělem
  vez(b) {
    mound(b, 1); const h = new Builder(1 / 6); cap(h, 1); gun(h, 0, 0.34, 0.75, 1.9, 0.15, K, { sleeve: B, brake: 'muzzle', tip: T, evac: 0.4 }); if (near()) { both((s) => drum(h, s * 0.72, 0.42, -0.55, 0.16, 0.45, B, 'z')); antenna(h, 0.3, 0.55, -0.5, 1.4); } return Object.assign(h, { y: 1.78, muz: [0, 0.34, 2.7] });
  },
  // Hliněná loděnice s velkými vraty, jeřáb z klád a hranatá ohnivá věž
  pristav(b, st, quay) {
    quay(b, '#8a6a42', M2); house(b, 7.4, 4.2, 3.3, -1.6, -3.4, { y: 0.28, teeth: 2 }); house(b, 3.6, 2.6, 1.0, -1.6, -3.6, { y: 3.3, band: T, beams: 0 }); gate(b, 4.6, 2.3, -1.6, -1.26, { y: 0.28 }); house(b, 2.0, 2.4, 2.2, 4.4, -3.6, { y: 0.28, band: T }); if (mid()) hole(b, 4.4, 1.0, -2.36, 0.7, 1.2);
    both((s) => tube(b, [[4.45, 0.2, 1.2 + s * 0.9], [4.45, 4.2, 1.2]], 0.16, B)); tube(b, [[5.5, 0.2, 1.2], [4.45, 4.2, 1.2]], 0.14, B); tube(b, [[5.6, 3.4, 1.2], [4.45, 4.1, 1.2], [0.6, 6.1, 1.2]], [0.2, 0.2, 0.1], B); tube(b, [[0.65, 6.0, 1.2], [0.65, 3.4, 1.2]], 0.04, IRON); pad(b, 0.8, 0.5, 0.7, 0.65, 3.2, 1.2, C, { r: 0.12 }); pad(b, 0.9, 0.7, 0.8, 5.5, 3.2, 1.2, SAND, { r: 0.2 });
    house(b, 1.4, 1.4, 3.4, -4.45, 4.6, { y: 0.2, tap: 0.2, beams: 0, teeth: 0 }); turn(b, [[0.34, 0], [0.4, 0.3], [0.1, 0.8], [0, 0.9]], -4.45, 3.5, 4.6, '#ffcf5a', { seg: 9 }); if (near()) { for (let i = 0; i < 4; i++) tube(b, [[-4.45 + Math.sin(i * 1.57) * 0.55, 3.4, 4.6 + Math.cos(i * 1.57) * 0.55], [-4.45, 4.7, 4.6]], 0.05, B, { seg: 5 }); both((s) => { for (const z of [0.4, 2.4, 4.4]) tube(b, [[s * 3.3, -0.6, z], [s * 3.3, 0.8, z]], 0.16, B); }); barrel(b, 4.2, 5.0, T, 0.3); barrel(b, 4.8, 5.2, B, 0.3); crate(b, 5.1, -1.6, 0.8, B, 0.3); crate(b, -4.9, 0.6, 0.7, B, 0.3); }
  },
};
void wheel; void F;
// Hranatý bunkr nad tunelem: big = druhá úroveň
export function mound(b, k = 1, big) {
  const R = big ? 2.2 : 2.05, H = big ? 2.1 : 1.6, P = round(rect(R * 2, R * 1.8, 0, -0.35), 0.12); base(b, 4.6 * k, 4.6 * k, 8); prism(b, P, near() ? [[-1.2, -0.25], [0.3, -0.12, 0, M2], [0.34, 0], [H - 0.02, 0.32], [H, 0.6, 0, M2]] : [[-1.2, -0.2], [H - 0.02, 0.32], [H, 0.6, 0, M2]], M1, { cap: M2, crease: 20 }); prism(b, P, [[H - 0.5, 0.17], [H - 0.24, 0.21], [H - 0.24, 0.5]], TEAM, { crease: 20 });
  // portál s trámy a dřevěnou rampou
  pad(b, 2.7, 1.42, 1.1, 0, 0.62, 1.75, M1, { r: 0.07, tx: 0.94 }); gate(b, 1.7, 1.02, 0, 2.28, { y: -0.02 }); if (mid()) { for (let i = 0; i < 4; i++) pad(b, 1.7, 0.07, 0.2, 0, 0.17, 2.62 + i * 0.3, i % 2 ? B : '#8b5a36', { r: 0.03 }); both((s) => hole(b, s * (R - 0.1), 0.78, -0.2, 0.8, 0.24, s * 1.5708)); }
  wall(b, big ? 2.7 : 2.3, big ? 2.6 : 2.2, H + 0.06, 0, -0.35); if (!near()) return; both((s) => { lampy(b, s * 0.7, 0.92, 2.62, 0.09); for (let i = 0; i < 3; i++) pad(b, 0.54, 0.26, 0.38, s * 1.72, 0.2 + (i % 2) * 0.24, 1.95 + i * 0.3, i % 2 ? '#8a7350' : '#a08a66', { r: 0.12, e: 0.1 }); for (const z of [-1.7, 0.7]) prop(b, s * (R - 0.12), z, H * 0.6, s * 1.5708, 0.4); }); barrel(b, -1.95, 1.5, T);
}
// Nízká hranatá pancéřová věžička otočného děla
export function cap(h, k = 1) { const P = round([[-0.62 * k, -1.05], [0.62 * k, -1.05], [0.98 * k, -0.6], [0.98 * k, 0.45], [0.6 * k, 0.95], [-0.6 * k, 0.95], [-0.98 * k, 0.45], [-0.98 * k, -0.6]], 0.05); prism(h, P, near() ? [[-0.1, 0], [0.2, 0], [0.56, 0.26], [0.6, 0.32]] : [[-0.1, 0], [0.2, 0], [0.6, 0.3]], '#93794f', { crease: 14 }); prism(h, P, [[0.0, -0.05], [0.14, -0.05]], TEAM, { crease: 14 }); pad(h, 0.9 * k, 0.44, 0.5, 0, 0.34, 0.72, B, { r: 0.12, tz: 0.8 }); if (near()) { turn(h, [[0.24, 0], [0.24, 0.08], [0, 0.1]], -0.35, 0.54, -0.35, K, { seg: 12 }); for (let i = 0; i < 8; i++) { const a = i * 0.785 + 0.39; turn(h, [[0.045, 0], [0, 0.04]], Math.sin(a) * 0.8 * k, 0.36, Math.cos(a) * 0.8 - 0.05, IRON, { seg: 6 }); } } }
// Zákop: násep, pytle ve třech řadách, prkna a bedny s raketami
export function pit(b, k = 1, big) {
  base(b, 4.5, 4.5, 7); const P = round(rect(4.3, 4.3), 0.12); prism(b, P, [[-0.6, -0.05], [0.62, 0.16], [0.62, 0.56], [0.14, 0.6, 0, K]], M1, { cap: K, crease: 20 }); prism(b, P, [[0.24, 0.04], [0.44, 0.07], [0.44, 0.3]], TEAM, { crease: 20 }); wall(b, 3.55, 3.55, 0.74);
  if (mid()) { for (let i = 0; i < 5; i++) pad(b, 0.42, 0.06, 2.9 - Math.abs(i - 2) * 0.35, (i - 2) * 0.5, 0.17, 0, i % 2 ? B : '#8b5a36', { r: 0.03 }); for (let i = 0; i < 4; i++) { const a = i * 1.5708 + 0.785, s = Math.sin(a), c = Math.cos(a); tube(b, [[s * 1.98, -0.1, c * 1.98], [s * 1.94, big ? 3.1 : 1.5, c * 1.94]], 0.09, B); if (!big) turn(b, [[0.1, 0], [0.12, 0.05], [0, 0.24]], s * 1.94, 1.48, c * 1.94, T, { seg: 9 }); } tube(b, [[1.38, 1.3, -1.38], [1.38, 3.0, -1.38]], 0.05, B); b.moving([8, 1.38, -1.38, 0.16], () => pad(b, 0.03, 0.7, 1.1, 1.38, 2.6, -1.93, TEAM, { r: 0, e: 0.005 })); }
  if (near()) { for (const [x, z] of [[-2.05, 1.75], [2.05, 1.7]]) { pad(b, 0.95, 0.36, 0.5, x, 0.3, z, '#6b5a3a', { r: 0.04, M: mat(0, 0, 0, 0, x * 0.2) }); for (const q of [-0.13, 0.05, 0.2]) turn(b, [[0.07, 0], [0.07, 0.6], [0, 0.8, T]], x - 0.35, 0.53, z + q, '#5b6148', { axis: 'x', seg: 9 }); } }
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
