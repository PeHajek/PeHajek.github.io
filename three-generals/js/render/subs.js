// Modely ponorek: hladký oválný trup, profilovaná věž, kormidla a otáčivý šroub. Příď míří dopředu (+z), 0 je osa trupu.
import * as THREE from 'three';
import { MODELS, LOOK, F, Builder, hatch, detail } from './models.js';

const TEAM = 'team', V = (x, y, z) => new THREE.Vector3(x, y, z), both = (fn) => { fn(-1); fn(1); }, KEEL = '#6b2f27', SEAM = '#23272b', BRASS = '#b98d45';
// Podrobnost: 0 zblízka až 3 z dálky
const level = (lod) => (lod ? lod + 1 : detail() ? 1 : 0);
// Čtyřúhelník s hladkými normálami; pořadí bodů si srovná samo.
const A = V(0, 0, 0), B = V(0, 0, 0);
function quad(b, p, n, c) { for (const [i, j, k] of [[0, 1, 2], [0, 2, 3]]) { A.subVectors(p[j], p[i]).cross(B.subVectors(p[k], p[i])); if (A.lengthSq() < 1e-12) continue; const o = A.dot(n[i]) + A.dot(n[j]) + A.dot(n[k]) >= 0 ? [i, j, k] : [i, k, j]; b.tri(o.map((q) => p[q]), o.map((q) => n[q]), c); } }

// Poloměr trupu podél délky (0 = záď, 1 = příď): tupá zaoblená příď, rovný střed, štíhlá záď.
const shape = (nose, tail) => (t) => (t > 1 - nose ? Math.sqrt(Math.max(0, 1 - ((t - 1 + nose) / nose) ** 2)) : t < tail ? 1 - 0.88 * ((tail - t) / tail) ** 1.75 : 1);
// Trup. o: x, y = posun osy, bands = pruhy v barvě hráče [od, do], seams = tenké spáry, top/keel = barva hřbetu a dna
function body(b, lod, L, W, H, color, o = {}) {
  const nose = o.nose ?? 0.2, tail = o.tail ?? 0.42, r = shape(nose, tail), D = level(lod), n = [12, 7, 5, 4][D], seg = [22, 14, 10, 8][D], T = [], S = D ? [] : (o.seams || []), X = o.x || 0, Y = o.y || 0;
  for (let i = 0; i <= n; i++) T.push(((1 - nose) * i) / n); for (let i = 1, m = [7, 5, 4, 3][D]; i <= m; i++) T.push(1 - nose + nose * Math.sin((i / m) * 1.5708));
  for (const [a, c] of o.bands || []) T.push(a, c); for (const s of S) T.push(s, s + 0.035 / L); T.sort((a, c) => a - c);
  const pt = (t, a) => V(X + W * r(t) * Math.sin(a), Y + H * r(t) * Math.cos(a), (t - 0.5) * L), nor = (t, a) => { const e = 0.002, k = (r(Math.min(1, t + e)) - r(Math.max(0, t - e))) / (2 * e); return V(Math.sin(a) / W, Math.cos(a) / H, Math.max(-60, Math.min(60, -k / L))).normalize(); };
  for (let i = 1; i < T.length; i++) {
    const t0 = T[i - 1], t1 = T[i]; if (t1 - t0 < 1e-5) continue; const tm = (t0 + t1) / 2, seam = S.some((s) => tm > s && tm < s + 0.035 / L), band = (o.bands || []).some(([a, c]) => tm > a && tm < c);
    for (let j = 0; j < seg; j++) { const a0 = ((j - 0.5) / seg) * 6.2832, a1 = ((j + 0.5) / seg) * 6.2832, up = Math.cos((a0 + a1) / 2); quad(b, [pt(t0, a0), pt(t0, a1), pt(t1, a1), pt(t1, a0)], [nor(t0, a0), nor(t0, a1), nor(t1, a1), nor(t1, a0)], up < -0.42 ? o.keel || KEEL : seam ? SEAM : band ? TEAM : up > 0.93 && o.top ? o.top : color); }
  }
}
// Profilovaná ploutev (věž, kormidla): průřez jako křídlo. rows = [výška, délka, tloušťka, posun, barva pásu pod ní], M = otočení a poloha.
function fin(b, lod, rows, cap, M = new THREE.Matrix4()) {
  const n = [8, 5, 4, 3][lod === 9 ? 3 : level(lod)], half = [], N3 = new THREE.Matrix3().getNormalMatrix(M); for (let i = 0; i <= n; i++) { const t = (1 - Math.cos((i / n) * 3.1416)) / 2; half.push([10 * (0.2969 * Math.sqrt(t) - 0.126 * t - 0.3516 * t * t + 0.2843 * t ** 3 - 0.1015 * t ** 4), 0.5 - t]); }
  const ring = [...half, ...half.slice(1, -1).reverse().map(([x, z]) => [-x, z])], m = ring.length, at = (i, [y, c, w, dz]) => V(ring[i][0] * w * 0.5, y, ring[i][1] * c + dz).applyMatrix4(M);
  const nr = (i, [, c, w]) => { const p = ring[(i + m - 1) % m], q = ring[(i + 1) % m]; return V(-(q[1] - p[1]) * c, 0, (q[0] - p[0]) * w * 0.5).applyMatrix3(N3).normalize(); };
  for (let r = 1; r < rows.length; r++) for (let i = 0; i < m; i++) { const j = (i + 1) % m; quad(b, [at(i, rows[r - 1]), at(j, rows[r - 1]), at(j, rows[r]), at(i, rows[r])], [nr(i, rows[r - 1]), nr(j, rows[r - 1]), nr(j, rows[r]), nr(i, rows[r])], rows[r][4]); }
  const e = rows.at(-1), U = V(0, 1, 0).applyMatrix3(N3).normalize(); for (let i = 1; i < m - 1; i++) quad(b, [at(0, e), at(i, e), at(i + 1, e), at(i + 1, e)], [U, U, U, U], cap);
}
const place = (x, y, z, rz = 0, rx = 0) => new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, 0, rz)), V(1, 1, 1));
// Věž s patkou, která plynule přechází do trupu, a zaoblenou korunou
const sail = (b, lod, y, z, h, c, w, color, { rake = -0.12, top = 0.86, cap = TEAM } = {}) => fin(b, lod, [[y - 0.12, c * 1.34, w * 1.75, 0], [y + 0.04, c * 1.12, w * 1.22, 0, color], [y + 0.18, c, w, 0, color], [y + h * 0.72, c * (top + 0.05), w * 0.94, rake * 0.7, color], [y + h - 0.07, c * top, w * 0.9, rake, TEAM], [y + h, c * top * 0.92, w * 0.72, rake, color]], cap, place(0, 0, z));
// Ploutev s barevnou špičkou
const plane = (b, lod, M, len, c, w, color, tip = TEAM) => fin(b, lod, [[0, c, w, 0], [len * 0.72, c * 0.8, w * 0.8, -c * 0.1, color], [len, c * 0.68, w * 0.55, -c * 0.16, tip]], tip, M);
function screw(b, lod, x, y, z, R, blades) {
  if (lod > 1) return; b.moving([7, x, y, 1.1], () => { b.cyl(R * 0.1, R * 0.24, R * 0.8, lod ? 5 : 9, x, y, z, BRASS, { axis: 'z' }); for (let i = 0; i < blades; i++) { const a = (i / blades) * 6.2832, M = place(x, y, z, a).multiply(new THREE.Matrix4().makeRotationY(0.85)); fin(b, 9, [[R * 0.15, R * 0.3, 0.05, 0], [R * 0.6, R * 0.52, 0.05, 0, BRASS], [R, R * 0.26, 0.04, -R * 0.12, BRASS]], BRASS, M); } });
}
const ring = (b, x, y, z, r) => { if (detail()) return; b.cyl(r, r, 0.03, 12, x, y, z, '#dfe3df'); b.cyl(r * 0.78, r * 0.78, 0.045, 12, x, y, z, '#33383d'); };
// Torpédové šachty a sonar na přídi
const tubes = (b, x, z, r, ys) => both((s) => { for (const y of ys) { b.cyl(r * 1.25, r * 1.15, 0.12, 9, x + s * r * 2, y, z, '#33383d', { axis: 'z' }); b.cyl(r * 0.85, r * 0.85, 0.05, 9, x + s * r * 2, y, z + 0.07, '#0f1113', { axis: 'z' }); } });
// Výsuvné stožáry: periskop se otáčí s míření m
function masts(t, lod, st, h, extra) {
  t.cyl(0.06, 0.045, h, lod ? 5 : 9, 0, h / 2, 0.12, '#8d9196'); t.box(0.15, 0.17, 0.2, 0, h, 0.15, st.dark); t.box(0.1, 0.09, 0.03, 0, h, 0.26, st.glow, F); if (lod > 1) return;
  t.cyl(0.085, 0.085, h * 0.7, lod ? 5 : 8, 0.02, h * 0.35, -0.24, st.dark); t.ball(0.1, 0.02, h * 0.72, -0.24, '#3a3f45', { y: 0.8 }); if (extra) { t.cyl(0.03, 0.03, h * 0.82, 5, -0.05, h * 0.41, -0.48, st.metal); t.box(0.36, 0.08, 0.05, -0.05, h * 0.8, -0.48, st.metal); }
}
// Drobnosti na hřbetě: palubní nástavba, poklopy, odtokové otvory
function casing(b, lod, len, y, z, w, color, hatches) {
  body(b, lod, len, w, 0.2, color, { y, z, nose: 0.12, tail: 0.3, keel: color, top: '' }); if (lod || detail()) return;
  for (let i = 0, n = Math.floor(len / 0.42); i < n; i++) both((s) => b.box(0.05, 0.05, 0.2, s * w * 0.93, y + 0.05, (i - (n - 1) / 2) * 0.36, '#15181a', F)); for (const h of hatches) { ring(b, 0, y + 0.195, h, 0.25); hatch(b, 0, y + 0.19, h, 0.14); }
}
const model = (h, t, at) => ({ hull: h, turret: t, at, muzzle: [0, -2, 3.4], sea: true });

// Tichá ponorka Unie: kapkovitý trup, kormidla do X, krytý šroub
MODELS.ponorka_unie = (lod) => {
  const st = LOOK.unie, h = new Builder(), t = new Builder(), c = '#8f9da9', L = 9.6; body(h, lod, L, 0.94, 0.9, c, { nose: 0.22, tail: 0.46, bands: [[0.755, 0.785]], seams: [0.3, 0.44, 0.58, 0.7], top: '#75828d' });
  sail(h, lod, 0.84, 1.15, 0.95, 2.1, 0.62, c, { rake: -0.16 }); for (const a of [0.785, 2.356, -0.785, -2.356]) plane(h, lod, place(-Math.sin(a) * 0.3, Math.cos(a) * 0.3, -3.7, a), 0.95, 0.85, 0.13, '#5c6872');
  both((s) => plane(h, lod, place(s * 0.62, 0.42, 3.0, -s * 1.45), 0.8, 0.6, 0.11, '#5c6872')); screw(h, lod, 0, 0, -4.9, 0.52, 7);
  if (lod < 2) h.cyl(0.58, 0.64, 0.42, lod ? 9 : 18, 0, 0, -4.72, '#4d565e', { axis: 'z' });
  if (lod === 0 && !detail()) { ring(h, 0, 0.895, 2.75, 0.24); ring(h, 0, 0.895, -0.75, 0.24); ring(h, 0, 0.86, -1.9, 0.2); both((s) => { h.box(0.05, 0.2, 2.6, s * 0.93, 0.05, -0.3, '#59656f', { rz: s * 0.05 }); h.box(0.03, 0.12, 0.5, s * 0.285, 1.52, 1.55, st.glow, F); for (let i = 0; i < 4; i++) h.box(0.34, 0.02, 0.4, s * 0.24, 0.875, 0.06 - i * 0.0 - 0.0, '#75828d', F); }); tubes(h, 0, 4.42, 0.12, [0.1, -0.22]); }
  masts(t, lod, st, 1.4, true); return model(h, t, [0, 1.76, 0.95]);
};
// Útočná ponorka Dynastie: dlouhý trup, hřbet s raketovými šachtami, kormidla do kříže
MODELS.ponorka_dynastie = (lod) => {
  const st = LOOK.dynastie, h = new Builder(), t = new Builder(), c = '#66774b', L = 10.2; body(h, lod, L, 0.92, 0.88, c, { nose: 0.17, tail: 0.34, bands: [[0.8, 0.825], [0.2, 0.22]], seams: [0.34, 0.5, 0.66], keel: '#7a2f24' });
  casing(h, lod, 7.2, 0.82, 0, 0.46, '#4c5a39', [2.9]); body(h, lod, 3.7, 0.62, 0.42, '#5a6a42', { y: 0.72, nose: 0.16, tail: 0.3, keel: '#5a6a42' });
  sail(h, lod, 0.92, 2.0, 0.98, 1.75, 0.66, c, { rake: 0.02, top: 0.94 }); both((s) => { plane(h, lod, place(s * 0.24, 1.42, 2.1, -s * 1.5708), 0.85, 0.62, 0.11, '#4c5a39'); plane(h, lod, place(s * 0.25, 0, -4.05, -s * 1.5708), 1.0, 0.85, 0.13, '#4c5a39'); });
  plane(h, lod, place(0, 0.22, -4.05), 1.05, 0.95, 0.14, '#4c5a39'); plane(h, lod, place(0, -0.2, -4.05, 3.1416), 0.75, 0.8, 0.13, '#4c5a39', '#4c5a39'); screw(h, lod, 0, 0, -5.2, 0.62, 5);
  if (lod === 0 && !detail()) { for (let i = 0; i < 4; i++) both((s) => { const z = 0.95 - i * 0.56; h.cyl(0.19, 0.19, 0.05, 12, s * 0.24, 1.09, z, st.metal, { rz: -s * 0.18 }); h.cyl(0.15, 0.15, 0.07, 12, s * 0.24, 1.09, z, '#39432b', { rz: -s * 0.18 }); }); both((s) => { h.box(0.03, 0.05, 1.35, s * 0.325, 1.72, 2.0, st.metal, F); h.box(0.03, 0.11, 0.16, s * 0.3, 1.58, 2.45, st.glow, F); }); tubes(h, 0, 4.78, 0.12, [0.08, -0.24]); }
  masts(t, lod, st, 1.4, true); return model(h, t, [0, 1.88, 1.95]);
};
// Miniponorka Duny: krátký trup, dvě torpéda po stranách, skleněná kopule vpředu
MODELS.ponorka_duna = (lod) => {
  const st = LOOK.duna, h = new Builder(), t = new Builder(), c = '#bd9763', L = 7.0, n = lod ? 7 : 14; body(h, lod, L, 0.84, 0.88, c, { nose: 0.24, tail: 0.44, bands: [[0.6, 0.635]], seams: [0.36, 0.5, 0.72], keel: '#5a4630', top: '#a07c4d' });
  sail(h, lod, 0.82, 0.2, 0.86, 1.35, 0.62, c, { rake: -0.1 }); both((s) => { h.cyl(0.2, 0.2, 3.1, n, s * 1.02, -0.18, 0.3, '#4f5a55', { axis: 'z' }); h.ball(0.2, s * 1.02, -0.18, 1.85, '#c4553a', { z: 1.5 }); h.cyl(0.05, 0.2, 0.5, n, s * 1.02, -0.18, -1.5, '#3a423f', { axis: 'z' }); plane(h, lod, place(s * 0.2, 0, -2.75, -s * 1.5708), 0.85, 0.7, 0.12, '#7a5a36'); });
  plane(h, lod, place(0, 0.16, -2.75), 0.9, 0.75, 0.12, '#7a5a36'); plane(h, lod, place(0, -0.16, -2.75, 3.1416), 0.6, 0.65, 0.12, '#7a5a36', '#7a5a36'); screw(h, lod, 0, 0, -3.62, 0.48, 4);
  h.ball(0.4, 0, 0.5, 2.25, '#1d3a40', { y: 0.95, z: 1.15 }); if (lod < 2) { for (const z of [-0.7, 1.1]) both((s) => h.box(0.36, 0.09, 0.14, s * 0.86, -0.1, z, st.metal)); }
  if (lod === 0 && !detail()) { h.cyl(0.44, 0.44, 0.06, 14, 0, 0.62, 2.06, st.metal, { rx: 0.62 }); both((s) => { h.cyl(0.11, 0.11, 0.14, 8, s * 0.36, 0.12, 3.02, '#26282c', { axis: 'z' }); h.cyl(0.085, 0.085, 0.03, 8, s * 0.36, 0.12, 3.1, st.glow, { axis: 'z' }); h.cyl(0.025, 0.025, 2.6, 5, s * 0.42, 0.86, -0.7, st.metal, { axis: 'z' }); }); ring(h, 0, 0.875, -0.95, 0.24); hatch(h, 0, 0.88, -0.95, 0.14); }
  masts(t, lod, st, 1.4, false); return model(h, t, [0, 1.64, 0.15]);
};
// Těžká ponorka Impéria: dva trupy vedle sebe, široká věž a pancéřová žebra
MODELS.ponorka_imperium = (lod) => {
  const st = LOOK.imperium, h = new Builder(), t = new Builder(), c = '#5d6169', L = 10; both((s) => { body(h, lod, L, 0.78, 0.84, c, { x: s * 0.6, nose: 0.16, tail: 0.3, bands: [[0.79, 0.815]], seams: [0.32, 0.46, 0.68], keel: '#54211d', top: '#4a4d54' }); screw(h, lod, s * 0.6, 0, -5.1, 0.56, 6); });
  casing(h, lod, 7.4, 0.7, 0, 0.72, '#44474d', [2.8, -2.5]); sail(h, lod, 0.84, 0.55, 1.0, 2.6, 0.98, c, { rake: -0.05, top: 0.88 });
  both((s) => { plane(h, lod, place(s * 0.62, 0.2, -4.25), 1.05, 1.0, 0.16, '#3a3d43'); plane(h, lod, place(s * 0.8, 0, -4.2, -s * 1.5708), 0.95, 0.95, 0.15, '#3a3d43'); plane(h, lod, place(s * 1.2, 0.3, 3.2, -s * 1.5), 0.75, 0.7, 0.13, '#3a3d43'); });
  if (lod < 2) for (const z of [-2.4, -1.5, 2.2]) both((s) => h.box(0.14, 0.13, 0.22, s * 1.22, 0.5, z, st.metal, { rz: -s * 0.8 }));
  if (lod === 0 && !detail()) { both((s) => { h.box(0.03, 0.09, 1.1, s * 0.445, 1.5, 0.75, st.glow, F); for (let i = 0; i < 3; i++) { h.cyl(0.21, 0.21, 0.05, 12, s * 0.34, 0.9, -0.95 - i * 0.52, st.metal); h.cyl(0.17, 0.17, 0.07, 12, s * 0.34, 0.9, -0.95 - i * 0.52, '#2d3034'); } }); for (const x of [-0.6, 0.6]) tubes(h, x, 4.72, 0.1, [0.1, -0.18]); }
  masts(t, lod, st, 1.4, true); return model(h, t, [0, 1.83, 0.45]);
};
