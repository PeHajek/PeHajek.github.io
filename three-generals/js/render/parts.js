// Společné stavební díly budov: okna, vrata, trubky, bedny, radary a tvary střech.
import { F, hatch, lamp, antenna, level } from './models.js';
import { mat, prism, turn, slab } from './shape.js';

// ---- Stavební díly ----
export const both = (fn) => { fn(-1); fn(1); };
export const HAZ = '#d9a520', CON = '#7f7c74';
export function plate(b, s, st, lod) {
  b.box(s, 1.6, s, 0, -0.62, 0, CON, { tx: 0.97, tz: 0.97 }); if (lod) return; const e = s / 2 - 0.22;
  for (const [x, z] of [[-e, -e], [e, -e], [-e, e], [e, e]]) { b.cyl(0.1, 0.08, 0.7, 6, x, 0.5, z, st.dark); b.cyl(0.13, 0.1, 0.12, 6, x, 0.9, z, st.glow); }
  b.box(s * 0.9, 0.03, 0.12, 0, 0.185, e - 0.25, HAZ, F); both((k) => b.box(0.12, 0.03, s * 0.9, k * (e - 0.25), 0.185, 0, HAZ, F));
}
export function door(b, st, w, h, z, lod = 1) {
  b.box(w + 0.5, h + 0.3, 0.3, 0, h / 2 + 0.15, z, st.dark); b.box(w, h, 0.34, 0, h / 2, z + 0.02, st.trim); if (lod) return;
  for (let i = 1; i < h / 0.3; i++) b.box(w * 0.98, 0.05, 0.05, 0, i * 0.3, z + 0.2, st.dark, F); lamp(b, 0, h + 0.42, z + 0.2, 0.12); both((s) => b.box(0.16, h * 0.7, 0.16, s * (w / 2 + 0.45), h * 0.35 + 0.1, z + 0.4, HAZ)); b.box(w + 0.8, 0.12, 0.8, 0, 0.2, z + 0.5, '#5b5954', { tz: 0.6, sz: -0.15 });
}
// Řada oken; o.side = stěna vlevo/vpravo, o.back = vzadu
export function win(b, st, n, w, h, x, y, z, lod, o = {}) {
  const T0 = o.side ? { ry: Math.PI / 2 } : {}; if (lod) { b.box(n * w * 1.25, h * 0.8, 0.12, x, y, z, '#1d2a30', T0); return; }
  for (let i = 0; i < n; i++) { const d = (i - (n - 1) / 2) * w * 1.35, X = x + (o.side ? 0 : d), Z = z + (o.side ? d : 0), on = (i * 7 + Math.round(y * 3 + x)) % 3 !== 0; b.box(w * 1.14, h * 1.16, 0.12, X, y, Z, st.dark, T0); b.box(w * 0.94, h * 0.94, 0.16, X, y, Z, on ? st.glow : '#1d2a30', { ...T0, flat: 1 }); b.box(0.05, h, 0.19, X, y, Z, st.dark, { ...T0, flat: 1 }); b.box(w * 1.3, 0.07, 0.24, X, y - h * 0.6, Z, st.trim, T0); }
}
export const fan = (b, x, y, z, r = 0.45) => { b.box(r * 2.5, 0.4, r * 2.5, x, y + 0.2, z, '#8d9196'); b.cyl(r, r, 0.06, 10, x, y + 0.42, z, '#1c1d1f'); b.moving([3, x, z, 7], () => { for (let i = 0; i < 2; i++) b.box(r * 1.8, 0.04, r * 0.3, x, y + 0.47, z, '#55585e', { ry: (i * Math.PI) / 2, flat: 1 }); }); };
export const pipe = (b, x, y, z, len, r = 0.13, c = '#8d9196', o = { axis: 'z' }) => { b.cyl(r, r, len, 7, x, y, z, c, o); for (const s of [-0.35, 0.35]) if (o.axis === 'z') b.cyl(r * 1.35, r * 1.35, 0.12, 7, x, y, z + s * len, '#55585e', o); else if (o.axis === 'x') b.cyl(r * 1.35, r * 1.35, 0.12, 7, x + s * len, y, z, '#55585e', o); };
export const crate = (b, x, z, s = 0.6, c = '#6d6650', y = 0.18) => { b.box(s, s, s, x, y + s / 2, z, c); b.box(s * 1.04, 0.07, s * 1.04, x, y + s * 0.72, z, '#39352c'); };
export const barrel = (b, x, z, c = '#7a5426', y = 0.18) => { b.cyl(0.24, 0.24, 0.66, 7, x, y + 0.33, z, c); b.cyl(0.255, 0.255, 0.05, 7, x, y + 0.45, z, '#26282c'); };
// Otáčivý radar
export function radar(b, st, x, y, z, r, n, lod) {
  b.cyl(0.24, 0.16, 1.1, 7, x, y + 0.55, z, st.dark); const make = () => { b.cyl(0.12, r, r * 0.42, n, x, y + 1.3, z + r * 0.35, st.trim, { rx: 1.0 }); b.cyl(r * 0.9, r * 0.9, 0.05, n, x, y + 1.3 + Math.cos(1) * r * 0.22, z + r * 0.35 + Math.sin(1) * r * 0.22, '#26282c', { rx: 1.0 }); b.cyl(r * 0.55, r * 0.55, 0.05, n, x, y + 1.32 + Math.cos(1) * r * 0.22, z + r * 0.35 + Math.sin(1) * r * 0.24, st.trim, { rx: 1.0 }); if (!lod) { b.cyl(0.04, 0.04, r, 5, x, y + 1.3 + Math.cos(1) * r * 0.6, z + r * 0.35 + Math.sin(1) * r * 0.6, st.dark, { rx: 1.0 }); b.ball(0.12, x, y + 1.3 + Math.cos(1) * r * 1.1, z + r * 0.35 + Math.sin(1) * r * 1.1, st.glow); b.box(0.4, 0.5, 0.4, x, y + 1.15, z, st.dark); } };
  b.moving([3, x, z, 0.7], make);
}
// Drobnosti na ploché střeše
export function clutter(b, st, w, d, y, seed) {
  const R = (i) => { const v = Math.sin(seed * 12.9 + i * 78.2) * 43758.5; return v - Math.floor(v); };
  for (let i = 0; i < 5; i++) { const x = (R(i) - 0.5) * w * 0.8, z = (R(i + 9) - 0.5) * d * 0.8, k = Math.floor(R(i + 20) * 4); if (k === 0) fan(b, x, y, z, 0.38); else if (k === 1) { b.box(0.9, 0.5, 0.6, x, y + 0.25, z, '#8d9196'); for (let q = 0; q < 4; q++) b.box(0.8, 0.05, 0.04, x, y + 0.1 + q * 0.1, z + 0.31, '#26282c', F); } else if (k === 2) { b.cyl(0.16, 0.16, 0.7, 7, x, y + 0.35, z, st.dark); b.cyl(0.26, 0.2, 0.16, 7, x, y + 0.75, z, '#8d9196'); } else hatch(b, x, y, z, 0.36); }
  pipe(b, w * 0.38, y + 0.12, 0, d * 0.7, 0.09); antenna(b, -w * 0.4, y, -d * 0.38, 2.4);
}
export const rail = (b, w, d, y, c) => { both((s) => { b.box(w, 0.05, 0.05, 0, y + 0.55, (s * d) / 2, c, F); b.box(0.05, 0.05, d, (s * w) / 2, y + 0.55, 0, c, F); for (let i = 0; i <= 5; i++) { b.box(0.05, 0.55, 0.05, (i / 5 - 0.5) * w, y + 0.27, (s * d) / 2, c, F); b.box(0.05, 0.55, 0.05, (s * w) / 2, y + 0.27, (i / 5 - 0.5) * d, c, F); } }); };

// ---- Hladké tvary budov ----
export const near = () => level() === 0, mid = () => level() < 2;
export const rect = (w, d, x = 0, z = 0) => [[x - w / 2, z - d / 2], [x + w / 2, z - d / 2], [x + w / 2, z + d / 2], [x - w / 2, z + d / 2]];
export const ngon = (r, n, a0 = 0, x = 0, z = 0) => Array.from({ length: n }, (_, i) => { const a = a0 + (i / n) * 6.2832; return [x + Math.sin(a) * r, z + Math.cos(a) * r]; });
// Kopule: poloměr r, výška h; o.half = jen část kruhu
export const dome = (b, r, h, x, y, z, c, o = {}) => { const n = [7, 4, 2][level()] ?? 2, p = []; for (let i = 0; i <= n; i++) { const a = (i / n) * 1.5708; p.push([r * Math.cos(a) + (i === n ? 0.001 : 0), h * Math.sin(a)]); } turn(b, p, x, y, z, c, { seg: 30, crease: 50, ...o }); };
// Valená střecha nebo tunel podél z (o.ry = natočení); šířka w, výška h, délka d
export const vault = (b, w, h, d, x, y, z, c, { ry = 0, e = 0.08, wall = 0 } = {}) => { const n = [12, 7, 4][level()] ?? 4, p = wall ? [[-w / 2, 0]] : []; for (let i = 0; i <= n; i++) { const a = Math.PI - (i / n) * Math.PI; p.push([(Math.cos(a) * w) / 2, wall + Math.sin(a) * h]); } if (wall) p.push([w / 2, 0]); slab(b, p, d, c, { r: 0, e, M: mat(x, y, z, 0, ry + Math.PI / 2, 0) }); };
// Prstenec kolem svislé osy
export const hoop = (b, r, w, h, x, y, z, c, o = {}) => turn(b, [[r - w, 0], [r, 0], [r, h], [r - w, h], [r - w, 0]], x, y, z, c, { seg: 30, ...o });
// Mnohoúhelník s dělenými stranami, aby šly prohnout okraje střechy
export const fine = (p, n = [6, 4, 2][level()] ?? 2) => p.flatMap((a, i) => { const q = p[(i + 1) % p.length]; return Array.from({ length: n }, (_, k) => [a[0] + ((q[0] - a[0]) * k) / n, a[1] + ((q[1] - a[1]) * k) / n]); });
export { mat, prism, turn, slab };
