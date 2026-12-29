// Hladké tvary pro modely jednotek: zaoblené desky, odlitky, trubky a soustružené díly.
// Každý tvar má podrobnost podle vzdálenosti: 0 zblízka až 3 z velké dálky.
import * as THREE from 'three';
import { F, level, hatch } from './models.js';

export const TEAM = 'team', V = (x, y, z) => new THREE.Vector3(x, y, z), both = (fn) => { fn(-1); fn(1); }, D = level;
export const mat = (x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), V(1, 1, 1));
const ID = new THREE.Matrix4(), P = V(0, 0, 0), Q = V(0, 0, 0);
function face(b, p, color) { for (let i = 2; i < p.length; i++) { P.subVectors(p[i - 1], p[0]).cross(Q.subVectors(p[i], p[0])); if (P.lengthSq() < 1e-12) continue; const n = P.clone().normalize(); b.tri([p[0], p[i - 1], p[i]], [n, n, n], color); } }

// Zaoblí rohy půdorysu. Třetí číslo u bodu = vlastní poloměr.
export function round(pts, r, seg = [4, 2, 1, 1][D()]) {
  const out = [], n = pts.length; for (let i = 0; i < n; i++) {
    const [x, z, own] = pts[i], a = pts[(i + n - 1) % n], c = pts[(i + 1) % n], R = own ?? r, la = Math.hypot(a[0] - x, a[1] - z), lc = Math.hypot(c[0] - x, c[1] - z), k = Math.min(R, la * 0.48, lc * 0.48); if (k < 0.012 || D() > 2) { out.push([x, z]); continue; }
    const p = [x + ((a[0] - x) / la) * k, z + ((a[1] - z) / la) * k], q = [x + ((c[0] - x) / lc) * k, z + ((c[1] - z) / lc) * k]; for (let j = 0; j <= seg; j++) { const t = j / seg, u = 1 - t; out.push([u * u * p[0] + 2 * u * t * x + t * t * q[0], u * u * p[1] + 2 * u * t * z + t * t * q[1]]); }
  } return out;
}
// Hranol nad půdorysem [[x, z], …]. levels = [výška, odsazení dovnitř, posun z, barva pásu, měřítko x, měřítko z]. M = umístění, warp = ohnutí bodů.
export function prism(b, plan, levels, color, { M = ID, cap, bottom = false, crease = 34, warp } = {}) {
  let ar = 0; const n = plan.length; for (let i = 0; i < n; i++) { const [x, z] = plan[i], [u, w] = plan[(i + 1) % n]; ar += x * w - u * z; } if (ar > 0) plan = [...plan].reverse();
  const N = plan.map(([x, z], i) => { const a = plan[(i + n - 1) % n], c = plan[(i + 1) % n]; let e = [z - a[1], a[0] - x], f = [c[1] - z, x - c[0]]; const le = Math.hypot(...e) || 1, lf = Math.hypot(...f) || 1; e = [e[0] / le, e[1] / le]; f = [f[0] / lf, f[1] / lf]; const m = [e[0] + f[0], e[1] + f[1]], k = 2 / Math.max(0.6, m[0] ** 2 + m[1] ** 2); return [-m[0] * k, -m[1] * k]; });
  const at = levels.map(([y, i = 0, dz = 0, , sx = 1, sz = 1]) => plan.map(([x, z], j) => { const v = V((x - N[j][0] * i) * sx, y, (z - N[j][1] * i) * sz + dz); return (warp ? warp(v) || v : v).applyMatrix4(M); }));
  b.smooth(crease, () => { for (let r = 1; r < levels.length; r++) for (let i = 0; i < n; i++) { const j = (i + 1) % n; face(b, [at[r - 1][i], at[r - 1][j], at[r][j], at[r][i]], levels[r][3] || color); }
    const top = at.at(-1), c = top.reduce((a, q) => a.add(q), V(0, 0, 0)).divideScalar(n); for (let i = 0; i < n; i++) face(b, [top[i], top[(i + 1) % n], c], cap || color); if (bottom) { const lo = at[0], c0 = lo.reduce((a, q) => a.add(q), V(0, 0, 0)).divideScalar(n); for (let i = 0; i < n; i++) face(b, [lo[(i + 1) % n], lo[i], c0], color); } });
}
const SIDE = new THREE.Matrix4().set(0, 1, 0, 0, 0, 0, 1, 0, 1, 0, 0, 0, 0, 0, 0, 1);
// Deska s bočním obrysem [[z, y], …] a šířkou W: trupy, blatníky, kabiny. top = o kolik je nahoře užší.
export function slab(b, prof, W, color, { x = 0, e = 0.06, r = 0.08, top = 0, M = ID, warp } = {}) {
  const ys = prof.map((p) => p[1]), y0 = Math.min(...ys), H = Math.max(...ys) - y0 || 1, w = W / 2, k = Math.min(e, w * 0.45), bev = D() > 1 ? [[-w, 0], [w, 0]] : D() ? [[-w, k], [-w + k, 0], [w - k, 0], [w, k]] : [[-w, k], [-w + k * 0.3, k * 0.3], [-w + k, 0], [w - k, 0], [w - k * 0.3, k * 0.3], [w, k]];
  prism(b, round(prof, r), bev, color, { M: new THREE.Matrix4().makeTranslation(x, 0, 0).premultiply(M).multiply(SIDE), bottom: true, warp: top || warp ? (v) => { v.y *= 1 - top * ((v.z - y0) / H); return warp ? warp(v) || v : v; } : null });
}
// Zaoblený kvádr: rozměry a střed; tx, tz = zúžení nahoře, sz = posun horní strany
export function pad(b, w, h, d, x, y, z, color, { r = 0.12, e = 0.06, tx = 1, tz = 1, sz = 0, M, cap, crease } = {}) {
  const q = Math.min(e, h * 0.4), s = (t) => [0, 0, sz * t, undefined, 1 + (tx - 1) * t, 1 + (tz - 1) * t], L = (y0, i, t) => { const a = s(t); a[0] = y0; a[1] = i; return a; };
  prism(b, round([[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2]], Math.min(r, w * 0.45, d * 0.45)), D() > 1 ? [L(-h / 2, 0, 0), L(h / 2, 0, 1)] : D() ? [L(-h / 2, 0, 0), L(h / 2 - q, 0, 1 - q / h), L(h / 2, q, 1)] : [L(-h / 2, 0, 0), L(h / 2 - q, 0, 1 - q / h), L(h / 2 - q * 0.3, q * 0.3, 1), L(h / 2, q, 1)], color, { M: M ? mat(x, y, z).multiply(M) : mat(x, y, z), cap, crease });
}
// Trup z průřezů podél z: [z, poloviční šířka, výška nahoru, výška dolů, hranatost (2 = ovál, 6 = zaoblený kvádr), střed y]
export function loft(b, secs, color, { seg = [20, 12, 8, 6][D()], sub = [3, 2, 1, 1][D()], M = ID, crease = 48 } = {}) {
  const S = []; for (let i = 0; i < secs.length - 1; i++) { const a = secs[Math.max(0, i - 1)], p = secs[i], q = secs[i + 1], c = secs[Math.min(secs.length - 1, i + 2)]; for (let j = 0; j < sub; j++) { const t = j / sub; S.push([0, 1, 2, 3, 4, 5].map((k) => { const [A, B, C, E] = [a, p, q, c].map((s) => s[k] ?? (k === 4 ? 2 : 0)); if (k === 0 || k === 4 || sub === 1) return B + (C - B) * t; const v = 0.5 * (2 * B + (C - A) * t + (2 * A - 5 * B + 4 * C - E) * t * t + (3 * B - A - 3 * C + E) * t ** 3); return k > 0 && k < 4 ? Math.max(0.001, Math.min(Math.max(B, C) * 1.04, v)) : v; })); } } S.push([0, 1, 2, 3, 4, 5].map((k) => secs.at(-1)[k] ?? (k === 4 ? 2 : 0)));
  const pw = (v, p) => Math.sign(v) * Math.abs(v) ** (2 / p), R = S.map(([z, w, u, d, p, y]) => Array.from({ length: seg }, (_, i) => { const a = ((i + 0.5) / seg) * 6.2832, s = Math.sin(a), c = Math.cos(a); return V(w * pw(s, p), y + (c > 0 ? u : d) * pw(c, p), z).applyMatrix4(M); }));
  b.smooth(crease, () => { for (let r = 1; r < S.length; r++) for (let i = 0; i < seg; i++) { const j = (i + 1) % seg, a = (i + 1) / seg * 6.2832, zm = (S[r][0] + S[r - 1][0]) / 2; face(b, [R[r - 1][i], R[r][i], R[r][j], R[r - 1][j]], typeof color === 'function' ? color(zm, Math.cos(a), Math.sin(a)) : color); }
    for (const [ring, s, z] of [[R[0], 1, S[0][0]], [R.at(-1), -1, S.at(-1)[0]]]) { const c = ring.reduce((a, q) => a.add(q), V(0, 0, 0)).divideScalar(seg); for (let i = 0; i < seg; i++) { const j = (i + 1) % seg; face(b, s > 0 ? [ring[j], ring[i], c].reverse() : [ring[i], ring[j], c].reverse(), typeof color === 'function' ? color(z, 0, 0) : color); } } });
}
const AX = { y: ID, z: new THREE.Matrix4().makeRotationX(Math.PI / 2), x: new THREE.Matrix4().makeRotationZ(-Math.PI / 2) };
// Soustružený díl: prof = [poloměr, délka, barva pásu pod bodem]; axis = osa, sx/sz = zploštění
export function turn(b, prof, x, y, z, color, { axis = 'y', seg = 18, rx = 0, ry = 0, rz = 0, sx = 1, sz = 1, crease = 38, half = 6.2832, M } = {}) {
  const n = Math.max(D() > 2 ? 4 : 5, Math.round(seg * [1, 0.62, 0.42, 0.3][D()])), T = (M ? M.clone().multiply(mat(x, y, z, rx, ry, rz)) : mat(x, y, z, rx, ry, rz)).multiply(AX[axis]), R = prof.map(([r, h]) => Array.from({ length: n }, (_, i) => { const a = ((i + 0.5) / n) * half; return V(Math.sin(a) * r * sx, h, Math.cos(a) * r * sz).applyMatrix4(T); }));
  b.smooth(crease, () => { for (let r = 1; r < prof.length; r++) for (let i = 0; i < n; i++) { const j = (i + 1) % n; face(b, [R[r - 1][i], R[r - 1][j], R[r][j], R[r][i]], prof[r][2] || color); } });
}
// Trubka po křivce; r = číslo nebo poloměry v bodech; color i jako funkce (t 0–1)
export function tube(b, pts, r, color, { seg = [9, 6, 4, 3][D()], step = [4, 2, 1, 1][D()], caps = true, M } = {}) {
  const c = pts.length > 2 ? new THREE.CatmullRomCurve3(pts.map((p) => V(...p)), false, 'centripetal') : new THREE.LineCurve3(V(...pts[0]), V(...pts[1])), n = pts.length > 2 ? (pts.length - 1) * step : 1, R = []; let u = null;
  for (let i = 0; i <= n; i++) { const t = i / n, p = c.getPoint(t), d = c.getTangent(t); if (!u) u = Math.abs(d.y) > 0.9 ? V(1, 0, 0) : V(0, 1, 0); u.addScaledVector(d, -u.dot(d)).normalize(); const w = V(0, 0, 0).crossVectors(d, u), k = Array.isArray(r) ? r[Math.min(r.length - 1, Math.floor(t * (r.length - 1)))] + (r[Math.min(r.length - 1, Math.floor(t * (r.length - 1)) + 1)] - r[Math.min(r.length - 1, Math.floor(t * (r.length - 1)))]) * ((t * (r.length - 1)) % 1) : r; R.push(Array.from({ length: seg }, (_, j) => { const a = (j / seg) * 6.2832, v = p.clone().addScaledVector(u, Math.cos(a) * k).addScaledVector(w, Math.sin(a) * k); return M ? v.applyMatrix4(M) : v; })); }
  b.smooth(50, () => { for (let i = 1; i <= n; i++) for (let j = 0; j < seg; j++) { const q = (j + 1) % seg; face(b, [R[i - 1][j], R[i - 1][q], R[i][q], R[i][j]], typeof color === 'function' ? color((i - 0.5) / n) : color); } if (caps) { face(b, [...R[0]].reverse(), typeof color === 'function' ? color(0) : color); face(b, R[n], typeof color === 'function' ? color(1) : color); } });
}

// ---- Díly vozidel ----
export const RUBBER = '#23262a', STEEL = '#8d9196', BLACK = '#1c1d1f', GLASS = '#1d2a30', IRON = '#26282c';
// Kolo s oblou pneumatikou, vzorkem a diskem
export function wheel(b, x, y, z, r, w, hub, spin = true) {
  const s = Math.sign(x) || 1, a = w / 2, go = () => {
    turn(b, D() > 1 ? [[r, -a], [r, a], [0, a]] : [[r * 0.55, -a], [r * 0.86, -a], [r * 0.98, -a * 0.72], [r, 0], [r * 0.98, a * 0.72], [r * 0.86, a], [r * 0.6, a * 0.96]], x, y, z, RUBBER, { axis: 'x', seg: 22, ry: s > 0 ? 0 : Math.PI }); if (D() > 1) return;
    turn(b, [[r * 0.6, a * 0.96], [r * 0.56, a * 0.6], [r * 0.3, a * 0.55], [r * 0.26, a * 0.95], [r * 0.18, a * 1.05], [0, a * 1.05]], x, y, z, hub, { axis: 'x', seg: 14, ry: s > 0 ? 0 : Math.PI }); if (D()) return;
    for (let i = 0; i < 16; i++) { const q = (i / 16) * 6.283; both((k) => b.box(w * 0.42, r * 0.07, r * 0.17, x + k * w * 0.23, y + Math.cos(q + k * 0.1) * r * 1.0, z + Math.sin(q + k * 0.1) * r * 1.0, '#1c1d1f', { rx: q + k * 0.1, ry: k * 0.3, flat: 1 })); } for (let i = 0; i < 6; i++) { const q = i * 1.047; b.cyl(0.028, 0.028, 0.04, 5, x + s * a * 0.62, y + Math.cos(q) * r * 0.42, z + Math.sin(q) * r * 0.42, IRON, { axis: 'x' }); }
  }; if (spin) b.moving([2, y, z, 1 / r], go); else go();
}
// Blatník nad kolem: oblouk s tloušťkou
export function arch(b, x, y, z, r, w, color, { a0 = -1.25, a1 = 1.25, t = 0.055 } = {}) { if (D() > 2) return; const n = [10, 5, 3][D()], P0 = []; for (let i = 0; i <= n; i++) { const a = a0 + ((a1 - a0) * i) / n; P0.push([z + Math.sin(a) * r, y + Math.cos(a) * r]); } for (let i = n; i >= 0; i--) { const a = a0 + ((a1 - a0) * i) / n; P0.push([z + Math.sin(a) * (r - t), y + Math.cos(a) * (r - t)]); }
  const M = new THREE.Matrix4().makeTranslation(x, 0, 0).multiply(SIDE), at = (p, h) => V(p[0], h, p[1]).applyMatrix4(M), N = P0.length; b.smooth(40, () => { for (let i = 0; i < n; i++) { const o = [P0[i], P0[i + 1]], q = [P0[N - 1 - i], P0[N - 2 - i]]; face(b, [at(o[0], -w / 2), at(o[0], w / 2), at(o[1], w / 2), at(o[1], -w / 2)].reverse(), color); face(b, [at(q[0], -w / 2), at(q[0], w / 2), at(q[1], w / 2), at(q[1], -w / 2)], color); for (const s of [-1, 1]) { const f = [at(o[0], (s * w) / 2), at(o[1], (s * w) / 2), at(q[1], (s * w) / 2), at(q[0], (s * w) / 2)]; face(b, s > 0 ? f.reverse() : f, color); } } }); }
// Hlaveň podél z: plášť, odsavač kouře a úsťová brzda
export function gun(b, x, y, z, len, r, color, { rx = 0, sleeve, brake = 'plain', tip, evac = 0.55 } = {}) {
  const M = mat(x, y, z, rx), q = [[r * 1.45, 0], [r * 1.45, len * 0.12], [r * 1.12, len * 0.15], [r * 1.05, len * (evac - 0.07)]]; if (D() < 2) q.push([r * 1.5, len * (evac - 0.05), sleeve], [r * 1.5, len * (evac + 0.06), sleeve], [r * 1.02, len * (evac + 0.09)]);
  q.push([r * 0.92, len * 0.9]); if (brake === 'plain') q.push([r * 1.15, len * 0.905], [r * 1.15, len], [r * 0.7, len], [r * 0.6, len * 0.97, BLACK], [0, len * 0.97, BLACK]); else q.push([r * 1.6, len * 0.905, tip], [r * 1.6, len * 0.945, tip], [r * 1.15, len * 0.95, tip], [r * 1.15, len * 0.965, tip], [r * 1.6, len * 0.97, tip], [r * 1.6, len, tip], [r * 0.75, len, tip], [0, len * 0.97, BLACK]);
  turn(b, q, 0, 0, 0, color, { axis: 'z', seg: 16, M });
}
// Velitelská věžička s průzory a kulometem
export function cupola(b, x, y, z, r, color, mg) {
  if (D() > 1) return; turn(b, [[r, 0], [r, 0.1], [r * 0.88, 0.17], [r * 0.6, 0.17], [r * 0.55, 0.21], [0, 0.23]], x, y, z, color, { seg: 16 }); if (D()) return;
  for (let i = 0; i < 7; i++) { const a = (i / 7) * 6.283; b.box(0.1, 0.07, 0.05, x + Math.sin(a) * r * 0.95, y + 0.1, z + Math.cos(a) * r * 0.95, GLASS, { ry: a }); } b.box(r * 0.5, 0.03, 0.05, x, y + 0.24, z - r * 0.2, STEEL, F);
  if (mg) { b.cyl(0.035, 0.035, 0.22, 6, x, y + 0.28, z + r * 0.8, IRON); pad(b, 0.1, 0.13, 0.42, x, y + 0.41, z + r * 0.75, IRON, { r: 0.03, e: 0.02 }); turn(b, [[0.03, 0], [0.024, 0.55], [0.036, 0.56], [0.036, 0.64], [0, 0.64]], x, y + 0.43, z + r * 0.75 + 0.2, IRON, { axis: 'z', seg: 8 }); pad(b, 0.13, 0.12, 0.16, x + 0.12, y + 0.39, z + r * 0.72, '#5b6148', { r: 0.03, e: 0.02 }); }
}
// Pásy: zblízka jednotlivé články (models.js), z dálky oblý pás s koly
export function belt(b, { x, w, h, len, wheel: hub = '#4a4f55', wheels = 5, color = RUBBER }) {
  both((s) => { const X = s * x, r = h / 2, L = len / 2 - r, n = [8, 6, 4, 2][D()], p = []; for (const q of [1, -1]) for (let i = 0; i <= n; i++) { const a = (i / n) * Math.PI; p.push([q * (L + Math.sin(a) * r), r + q * Math.cos(a) * r]); } slab(b, p, w, color, { x: X, r: 0, e: 0.05 }); if (D() > 1) return;
    const R = Math.min(r * 0.74, ((2 * L) / wheels) * 0.52); for (let i = 0; i < wheels; i++) turn(b, [[R, 0], [R, 0.05], [R * 0.75, 0.07], [R * 0.3, 0.05], [0, 0.08]], X + s * w * 0.49, R + 0.08, ((i + 0.5) / wheels - 0.5) * 2 * L * 1.02, hub, { axis: 'x', seg: 14, ry: s > 0 ? 0 : Math.PI }); for (const q of [-1, 1]) turn(b, [[r * 0.72, 0], [r * 0.72, 0.05], [r * 0.4, 0.06], [0, 0.07]], X + s * w * 0.49, r, q * L, hub, { axis: 'x', seg: 14, ry: s > 0 ? 0 : Math.PI }); });
}
// Dýmovnice, lano, sud a bedna
export const smokes = (b, x, y, z, s) => { if (D()) return; for (let i = 0; i < 4; i++) turn(b, [[0.05, 0], [0.055, 0.2], [0.035, 0.2], [0, 0.15, BLACK]], x + s * (i % 2) * 0.12, y + (i > 1 ? 0.12 : 0), z, IRON, { axis: 'z', seg: 9, ry: s * 0.6, rx: -0.5 }); };
export const cable = (b, pts, c = '#55585e') => { if (!D()) tube(b, pts, 0.028, c, { seg: 5 }); };
export const drum = (b, x, y, z, r, len, color, axis = 'x') => { if (D() > 1) return; const a = len / 2; turn(b, [[0, -a], [r * 0.9, -a], [r, -a * 0.93], [r, -a * 0.36], [r * 1.05, -a * 0.33], [r, -a * 0.28], [r, a * 0.28], [r * 1.05, a * 0.33], [r, a * 0.36], [r, a * 0.93], [r * 0.9, a], [0, a]], x, y, z, color, { axis, seg: 16 }); };
export const lampy = (b, x, y, z, r = 0.1) => { if (D() > 1) return; turn(b, [[r * 0.7, -0.12], [r * 1.2, -0.03], [r * 1.2, 0.05], [r, 0.05], [r * 0.9, 0.03, '#fff3c4'], [0, 0.045, '#fff3c4']], x, y, z, IRON, { axis: 'z', seg: 14 }); };
export { hatch };
// Zdvojená zbraň proti letadlům na věži: hlavně míří šikmo vzhůru
export const flak = (b, x, y, z, color, tip, k = 1) => {
  const M = mat(x, y + 0.44 * k, z, -0.62), P = (q, w, h, d, py, pz, c) => slab(b, [[pz - d / 2, py - h / 2], [pz - d / 2, py + h / 2], [pz + d / 2, py + h / 2], [pz + d / 2, py - h / 2]], w, c, { x: q, r: 0.05, e: 0.03, M });
  turn(b, [[0.32 * k, -0.1], [0.28 * k, 0.12], [0.13 * k, 0.17], [0.13 * k, 0.4 * k]], x, y, z, IRON, { seg: 14 }); P(0, 0.34 * k, 0.32 * k, 0.72 * k, 0, 0, color); both((s) => { P(s * 0.3 * k, 0.2 * k, 0.4 * k, 0.44 * k, -0.02, -0.06, IRON); turn(b, [[0.075 * k, 0.3 * k], [0.06 * k, 1.35 * k], [0.095 * k, 1.38 * k, tip], [0.095 * k, 1.62 * k, tip], [0, 1.6 * k, BLACK]], s * 0.13 * k, 0.03, 0, IRON, { axis: 'z', seg: 10, M }); });
};
// Pár prohnutých rohů na věži; k = velikost
export const horns = (b, x, y, z, k, color) => both((s) => { tube(b, [[0, 0, 0], [0.5, 0.12, 0.12], [0.86, 0.5, 0.1], [0.92, 1.02, 0.22], [0.7, 1.5, 0.5]].map(([a, c, d]) => [s * (x + a * k), y + c * k, z + d * k]), [0.25 * k, 0.22 * k, 0.17 * k, 0.1 * k, 0.012], color, { seg: [12, 7, 4, 3][D()] }); if (D() < 2) turn(b, [[0.33 * k, -0.1 * k], [0.33 * k, 0.06 * k], [0.25 * k, 0.14 * k]], s * x, y, z, '#7a5426', { axis: 'x', ry: s > 0 ? 0 : Math.PI, seg: 14 }); });
