// Modely a vykreslení budov, naleziští a trosek. Každá frakce staví vlastním slohem.
import * as THREE from 'three';
import { BUILDINGS, BUILDING_KEYS, FACTIONS } from '../sim/data.js';
import { Builder, teamMaterial, setDetail, F, hatch, lamp, grille, antenna, roll, cans } from './models.js';
import { SPECIAL } from './specials.js';
import { setWorn, stoneGeo } from './terrain.js';
import { tex } from './textures.js';
import { fogged } from './warfog.js';
import { WATER_Y, seaDir } from '../sim/map.js';

const T = 'team';
// Sloh frakce: barvy a tvar střechy
const STYLE = {
  // Unie: bílé čisté plochy a křídla
  unie: { wall: '#c9d0d6', dark: '#39434f', trim: '#a9b7c6', glow: '#7fdcff',
    roof(b, w, d, y, lod) { b.box(w * 0.98, 0.5, d * 0.98, 0, y + 0.25, 0, '#b4bec8', { tx: 0.86, tz: 0.86 }); b.box(w * 0.5, 0.16, d * 0.5, 0, y + 0.55, 0, T); if (lod < 2) for (const s of [-1, 1]) b.box(0.22, 1.9, d * 0.42, s * w * 0.44, y + 0.95, -d * 0.2, T, { tz: 0.45, sz: -0.5, rz: -s * 0.3 }); } },
  // Dynastie: dvoustupňová střecha se zlatými rohy
  dynastie: { wall: '#77806a', dark: '#1d211f', trim: '#d9a934', glow: '#ffcf5a',
    roof(b, w, d, y, lod) { b.box(w * 1.16, 0.75, d * 1.16, 0, y + 0.37, 0, T, { tx: 0.72, tz: 0.72 }); b.box(w * 0.62, 0.6, d * 0.62, 0, y + 1.0, 0, '#77806a'); b.box(w * 0.84, 0.7, d * 0.84, 0, y + 1.6, 0, T, { tx: 0.35, tz: 0.35 }); if (lod < 2) for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.box(0.3, 0.75, 0.3, sx * w * 0.56, y + 0.45, sz * d * 0.56, '#d9a934', { tx: 0.3, tz: 0.3, rz: -sx * 0.35, rx: sz * 0.35 }); } },
  // Duna: oblé kupole a tyrkysové pásy
  duna: { wall: '#c2a27a', dark: '#6d4a24', trim: '#2f9c93', glow: '#58e0d6',
    roof(b, w, d, y, lod) { const r = Math.min(w, d) * 0.46, n = lod === 0 ? 14 : 8; b.cyl(r * 1.06, r * 1.06, 0.3, n, 0, y + 0.15, 0, '#2f9c93'); b.cyl(r, r * 0.78, r * 0.42, n, 0, y + 0.3 + r * 0.21, 0, '#d2b48a'); b.cyl(r * 0.78, r * 0.12, r * 0.3, n, 0, y + 0.3 + r * 0.57, 0, T); if (lod < 2) b.cyl(0.08, 0.02, 1.5, 5, 0, y + r * 0.72 + 1, 0, '#6d4a24'); } },
  // Impérium: těžké hranoly s rudými průzory
  imperium: { wall: '#4b4e54', dark: '#26282c', trim: '#7b7f86', glow: '#ff3b30',
    roof(b, w, d, y, lod) { b.box(w * 1.06, 0.6, d * 1.06, 0, y + 0.3, 0, '#303237'); b.box(w * 0.7, 1.1, d * 0.7, 0, y + 1.1, 0, '#4b4e54', { tx: 0.8, tz: 0.8 }); b.box(w * 0.5, 0.2, d * 0.5, 0, y + 1.75, 0, T); if (lod < 2) for (const s of [-1, 1]) b.box(0.5, 1.7, 0.5, s * w * 0.45, y + 1.1, -d * 0.42, '#26282c', { tx: 0.7, tz: 0.7 }); } },
};
for (const f in STYLE) STYLE[f].id = f;
// ---- Stavební díly ----
const both = (fn) => { fn(-1); fn(1); };
const HAZ = '#d9a520', CON = '#7f7c74';
function slab(b, s, st, lod) {
  b.box(s, 1.6, s, 0, -0.62, 0, CON, { tx: 0.97, tz: 0.97 }); if (lod) return; const e = s / 2 - 0.22;
  for (const [x, z] of [[-e, -e], [e, -e], [-e, e], [e, e]]) { b.cyl(0.1, 0.08, 0.7, 6, x, 0.5, z, st.dark); b.cyl(0.13, 0.1, 0.12, 6, x, 0.9, z, st.glow); }
  b.box(s * 0.9, 0.03, 0.12, 0, 0.185, e - 0.25, HAZ, F); both((k) => b.box(0.12, 0.03, s * 0.9, k * (e - 0.25), 0.185, 0, HAZ, F));
}
function door(b, st, w, h, z, lod = 1) {
  b.box(w + 0.5, h + 0.3, 0.3, 0, h / 2 + 0.15, z, st.dark); b.box(w, h, 0.34, 0, h / 2, z + 0.02, st.trim); if (lod) return;
  for (let i = 1; i < h / 0.3; i++) b.box(w * 0.98, 0.05, 0.05, 0, i * 0.3, z + 0.2, st.dark, F); lamp(b, 0, h + 0.42, z + 0.2, 0.12); both((s) => b.box(0.16, h * 0.7, 0.16, s * (w / 2 + 0.45), h * 0.35 + 0.1, z + 0.4, HAZ)); b.box(w + 0.8, 0.12, 0.8, 0, 0.2, z + 0.5, '#5b5954', { tz: 0.6, sz: -0.15 });
}
// Řada oken; o.side = stěna vlevo/vpravo, o.back = vzadu
function win(b, st, n, w, h, x, y, z, lod, o = {}) {
  const T0 = o.side ? { ry: Math.PI / 2 } : {}; if (lod) { b.box(n * w * 1.25, h * 0.8, 0.12, x, y, z, '#1d2a30', T0); return; }
  for (let i = 0; i < n; i++) { const d = (i - (n - 1) / 2) * w * 1.35, X = x + (o.side ? 0 : d), Z = z + (o.side ? d : 0), on = (i * 7 + Math.round(y * 3 + x)) % 3 !== 0; b.box(w * 1.14, h * 1.16, 0.12, X, y, Z, st.dark, T0); b.box(w * 0.94, h * 0.94, 0.16, X, y, Z, on ? st.glow : '#1d2a30', { ...T0, flat: 1 }); b.box(0.05, h, 0.19, X, y, Z, st.dark, { ...T0, flat: 1 }); b.box(w * 1.3, 0.07, 0.24, X, y - h * 0.6, Z, st.trim, T0); }
}
const fan = (b, x, y, z, r = 0.45) => { b.box(r * 2.5, 0.4, r * 2.5, x, y + 0.2, z, '#8d9196'); b.cyl(r, r, 0.06, 10, x, y + 0.42, z, '#1c1d1f'); b.moving([3, x, z, 7], () => { for (let i = 0; i < 2; i++) b.box(r * 1.8, 0.04, r * 0.3, x, y + 0.47, z, '#55585e', { ry: (i * Math.PI) / 2, flat: 1 }); }); };
const pipe = (b, x, y, z, len, r = 0.13, c = '#8d9196', o = { axis: 'z' }) => { b.cyl(r, r, len, 7, x, y, z, c, o); for (const s of [-0.35, 0.35]) if (o.axis === 'z') b.cyl(r * 1.35, r * 1.35, 0.12, 7, x, y, z + s * len, '#55585e', o); else if (o.axis === 'x') b.cyl(r * 1.35, r * 1.35, 0.12, 7, x + s * len, y, z, '#55585e', o); };
const crate = (b, x, z, s = 0.6, c = '#6d6650', y = 0.18) => { b.box(s, s, s, x, y + s / 2, z, c); b.box(s * 1.04, 0.07, s * 1.04, x, y + s * 0.72, z, '#39352c'); };
const barrel = (b, x, z, c = '#7a5426', y = 0.18) => { b.cyl(0.24, 0.24, 0.66, 7, x, y + 0.33, z, c); b.cyl(0.255, 0.255, 0.05, 7, x, y + 0.45, z, '#26282c'); };
// Otáčivý radar
function radar(b, st, x, y, z, r, n, lod) {
  b.cyl(0.24, 0.16, 1.1, 7, x, y + 0.55, z, st.dark); const make = () => { b.cyl(0.12, r, r * 0.42, n, x, y + 1.3, z + r * 0.35, st.trim, { rx: 1.0 }); b.cyl(r * 0.9, r * 0.9, 0.05, n, x, y + 1.3 + Math.cos(1) * r * 0.22, z + r * 0.35 + Math.sin(1) * r * 0.22, '#26282c', { rx: 1.0 }); b.cyl(r * 0.55, r * 0.55, 0.05, n, x, y + 1.32 + Math.cos(1) * r * 0.22, z + r * 0.35 + Math.sin(1) * r * 0.24, st.trim, { rx: 1.0 }); if (!lod) { b.cyl(0.04, 0.04, r, 5, x, y + 1.3 + Math.cos(1) * r * 0.6, z + r * 0.35 + Math.sin(1) * r * 0.6, st.dark, { rx: 1.0 }); b.ball(0.12, x, y + 1.3 + Math.cos(1) * r * 1.1, z + r * 0.35 + Math.sin(1) * r * 1.1, st.glow); b.box(0.4, 0.5, 0.4, x, y + 1.15, z, st.dark); } };
  b.moving([3, x, z, 0.7], make);
}
// Drobnosti na ploché střeše
function clutter(b, st, w, d, y, seed) {
  const R = (i) => { const v = Math.sin(seed * 12.9 + i * 78.2) * 43758.5; return v - Math.floor(v); };
  for (let i = 0; i < 5; i++) { const x = (R(i) - 0.5) * w * 0.8, z = (R(i + 9) - 0.5) * d * 0.8, k = Math.floor(R(i + 20) * 4); if (k === 0) fan(b, x, y, z, 0.38); else if (k === 1) { b.box(0.9, 0.5, 0.6, x, y + 0.25, z, '#8d9196'); for (let q = 0; q < 4; q++) b.box(0.8, 0.05, 0.04, x, y + 0.1 + q * 0.1, z + 0.31, '#26282c', F); } else if (k === 2) { b.cyl(0.16, 0.16, 0.7, 7, x, y + 0.35, z, st.dark); b.cyl(0.26, 0.2, 0.16, 7, x, y + 0.75, z, '#8d9196'); } else hatch(b, x, y, z, 0.36); }
  pipe(b, w * 0.38, y + 0.12, 0, d * 0.7, 0.09); antenna(b, -w * 0.4, y, -d * 0.38, 2.4);
}
const rail = (b, w, d, y, c) => { both((s) => { b.box(w, 0.05, 0.05, 0, y + 0.55, (s * d) / 2, c, F); b.box(0.05, 0.05, d, (s * w) / 2, y + 0.55, 0, c, F); for (let i = 0; i <= 5; i++) { b.box(0.05, 0.55, 0.05, (i / 5 - 0.5) * w, y + 0.27, (s * d) / 2, c, F); b.box(0.05, 0.55, 0.05, (s * w) / 2, y + 0.27, (i / 5 - 0.5) * d, c, F); } }); };

const KIND = {
  velitelstvi(b, st, lod) {
    slab(b, 11.6, st, lod); b.box(9.4, 3.0, 8.2, 0, 1.6, -0.6, st.wall, { tx: 0.94, tz: 0.94 }); win(b, st, 3, 0.75, 0.6, -2.9, 2.2, 3.42, lod); win(b, st, 3, 0.75, 0.6, 2.9, 2.2, 3.42, lod); door(b, st, 2.4, 1.9, 3.5, lod);
    b.box(4.8, 2.6, 4.4, 0, 4.3, -1, st.wall, { tx: 0.9, tz: 0.9 }); st.roof(b, 4.8, 4.4, 5.6, lod); win(b, st, 4, 0.75, 0.6, 0, 4.6, 1.14, lod);
    for (const s of [-1, 1]) { b.box(1.7, 3.8, 1.7, s * 4.3, 1.9, 2.9, st.dark, { tx: 0.8, tz: 0.8 }); b.box(1.5, 0.3, 1.5, s * 4.3, 3.9, 2.9, T); }
    radar(b, st, 3.3, 3.1, -3.1, 1.15, lod ? 7 : 12, lod);
    if (lod === 0) { for (const s of [-1, 1]) { win(b, st, 4, 0.8, 0.7, s * 4.62, 1.5, -0.6, lod, { side: 1 }); win(b, st, 2, 0.6, 0.6, s * 2.42, 4.4, -1, lod, { side: 1 }); b.cyl(0.05, 0.05, 1.2, 5, s * 4.3, 4.6, 2.9, st.dark); b.ball(0.12, s * 4.3, 5.2, 2.9, '#ff5a3c'); b.box(0.5, 2.6, 0.5, s * 2.9, 1.5, 3.5, st.trim, { tz: 0.6 }); crate(b, s * 5.1, 0.2, 0.7); barrel(b, s * 5.2, -1.0); } fan(b, -3.4, 3.1, -3.0, 0.6); fan(b, -3.4, 3.1, -1.2, 0.6); grille(b, 3.4, 3.15, -0.2, 1.2, 1.6, 6); pipe(b, -4.1, 3.2, 0.6, 3.2, 0.12); rail(b, 9.0, 7.8, 3.1, st.dark); b.box(2.2, 0.5, 0.5, 0, 0.35, 4.6, CON); }
  },
  elektrarna(b, st, lod) {
    slab(b, 7.6, st, lod); b.box(6.6, 1.8, 3.0, 0, 1, 1.7, st.wall, { tx: 0.94, tz: 0.9 }); win(b, st, 6, 0.62, 0.5, 0, 1.3, 3.14, lod);
    const n = lod === 0 ? 14 : 8; for (const s of [-1, 1]) { b.cyl(1.55, 1.1, 2.6, n, s * 1.75, 1.4, -1.6, st.wall); b.cyl(1.1, 1.35, 1.7, n, s * 1.75, 3.5, -1.6, st.wall); b.cyl(1.4, 1.4, 0.35, n, s * 1.75, 4.4, -1.6, T); b.cyl(1.1, 1.1, 0.05, n, s * 1.75, 4.6, -1.6, st.glow); }
    b.box(1.8, 0.9, 1.6, 0, 2.3, 1.7, T, { tx: 0.8, tz: 0.8 }); if (lod === 0) { b.cyl(0.25, 0.25, 3.4, 7, 0, 2.6, -1.6, st.trim, { axis: 'x' }); for (const s of [-1, 1]) { for (const y of [0.7, 1.6, 2.4]) b.cyl(1.58 - y * 0.16, 1.56 - y * 0.16, 0.12, 14, s * 1.75, y, -1.6, st.dark); pipe(b, s * 1.75, 0.6, 0.4, 1.9, 0.2); b.box(0.9, 1.2, 0.7, s * 2.9, 0.75, 0.2, st.dark); for (let i = 0; i < 3; i++) { b.cyl(0.07, 0.07, 0.5, 5, s * (2.65 + i * 0.25), 1.6, 0.2, '#8d9196'); b.cyl(0.12, 0.12, 0.05, 6, s * (2.65 + i * 0.25), 1.7, 0.2, '#e6e0cc'); } b.cyl(0.06, 0.06, 3.0, 5, s * 3.35, 3.2, -1.6, '#8d9196'); } fan(b, -2.4, 1.9, 1.7, 0.42); fan(b, 2.4, 1.9, 1.7, 0.42); grille(b, 0, 2.78, 1.7, 1.2, 1.1, 5); barrel(b, 3.4, 3.3); barrel(b, 2.9, 3.4, '#3f5f7a'); }
  },
  zpracovna(b, st, lod) {
    slab(b, 9.6, st, lod); b.box(5.2, 3.0, 7.6, -1.9, 1.6, -0.4, st.wall, { tx: 0.95, tz: 0.95 }); b.box(5.3, 0.5, 7.7, -1.9, 2.5, -0.4, T);
    const n = lod === 0 ? 14 : 8; b.cyl(1.6, 1.6, 4.4, n, 2.7, 2.2, -2.5, st.trim); b.cyl(1.7, 1.7, 0.4, n, 2.7, 3.3, -2.5, T); b.cyl(1.6, 0.5, 0.9, n, 2.7, 4.85, -2.5, st.wall);
    b.box(3.4, 0.5, 3.6, 2.6, 0.45, 2.5, st.dark); b.box(2.6, 0.2, 2.8, 2.6, 0.78, 2.5, '#5fd6e8'); door(b, st, 2.6, 1.8, 3.4, lod);
    b.cyl(0.42, 0.36, 5.4, 8, -3.4, 4.0, -2.6, st.dark); if (lod === 0) { win(b, st, 3, 0.6, 0.5, -2.9, 2.0, 3.36, lod); win(b, st, 4, 0.8, 0.6, -4.5, 1.4, -0.4, lod, { side: 1 }); for (const y of [0.8, 1.7, 4.2]) b.cyl(1.66, 1.66, 0.1, 14, 2.7, y, -2.5, st.dark); for (let i = 0; i < 9; i++) b.box(0.5, 0.05, 0.05, 2.7, 0.5 + i * 0.45, -0.85, '#8d9196', F); both((s) => b.box(0.05, 4.2, 0.05, 2.7 + s * 0.25, 2.3, -0.85, '#8d9196', F)); pipe(b, 0.95, 0.9, -2.6, 2.4, 0.22, st.trim, { axis: 'x' }); pipe(b, -3.4, 3.3, 0.4, 5.6, 0.2); pipe(b, -2.9, 3.3, 0.4, 5.6, 0.14); fan(b, -1.2, 3.1, -2.6, 0.55); fan(b, -1.2, 3.1, 2.2, 0.55); for (let i = 0; i < 10; i++) b.box(0.42, 0.42, 0.42, 2.6 + ((i * 7) % 5 - 2) * 0.42, 1.0 + (i % 3) * 0.12, 2.5 + ((i * 3) % 5 - 2) * 0.45, '#5fd6e8', { rx: i, ry: i * 2, rz: i * 0.7 }); both((s) => { b.box(0.14, 1.6, 0.14, 2.6 + s * 1.6, 1.4, 4.1, HAZ); b.box(0.14, 1.6, 0.14, 2.6 + s * 1.6, 1.4, 0.9, HAZ); }); b.box(3.4, 0.14, 0.14, 2.6, 2.2, 4.1, HAZ); b.box(3.4, 0.14, 0.14, 2.6, 2.2, 0.9, HAZ); b.box(0.8, 0.8, 5, 1.1, 3.5, 0.2, st.dark, { rx: 0.35 }); b.cyl(0.46, 0.46, 0.3, 8, -3.4, 6.4, -2.6, T); }
  },
  tovarna(b, st, lod) {
    slab(b, 9.6, st, lod); b.box(8.8, 3.1, 8.2, 0, 1.65, -0.3, st.wall, { tx: 0.95, tz: 0.95 }); door(b, st, 4.6, 2.5, 3.85, lod); b.box(5.6, 0.35, 0.35, 0, 2.95, 3.95, st.trim);
    for (const z of [-2.9, 0, 2.6]) b.box(8.2, 1.1, 1.8, 0, 3.65, z - 0.4, T, { tz: 0.2, sz: -0.75 });
    if (lod < 2) for (const s of [-1, 1]) { b.box(0.7, 2.6, 6.8, s * 4.45, 1.5, -0.3, st.dark, { tx: 0.6 }); b.cyl(0.4, 0.34, 2.2, 8, s * 3.2, 5, -3.6, st.dark); }
    if (lod === 0) { for (let i = -4; i <= 4; i++) b.box(0.42, 0.04, 0.6, i * 0.5, 0.22, 4.45, i % 2 ? '#26282c' : HAZ, { flat: 1, ry: 0.5 }); for (const z of [-2.9, 0, 2.6]) { win(b, st, 7, 0.8, 0.55, 0, 3.75, z + 0.56, lod); } for (const s of [-1, 1]) { win(b, st, 2, 0.55, 0.5, s * 3.45, 1.9, 3.84, lod); for (const z of [-3, -1.2, 0.6, 2.4]) b.box(0.3, 2.9, 0.3, s * 4.9, 1.5, z, st.trim, { tx: 0.5 }); b.cyl(0.46, 0.46, 0.25, 8, s * 3.2, 6.0, -3.6, HAZ); crate(b, s * 4.3, 4.25, 0.6); lamp(b, s * 2.6, 2.6, 4.1, 0.14); } pipe(b, 0, 3.3, -4.35, 7.4, 0.2, '#8d9196', { axis: 'x' }); barrel(b, -3.6, 4.3); b.moving([3, 0, 4.0, 5], () => b.box(0.3, 0.2, 0.16, 0, 3.3, 4.0, '#ff5a3c')); }
  },
  vyzkum(b, st, lod) {
    slab(b, 7.6, st, lod); b.box(6.4, 2.4, 6.2, 0, 1.3, 0, st.wall, { tx: 0.86, tz: 0.86 }); for (const s of [-1, 1]) { win(b, st, 4, 0.85, 0.5, s * 2.95, 1.6, 0, lod, { side: 1 }); win(b, st, 2, 0.6, 0.5, s * 2.0, 1.6, 2.92, lod); } door(b, st, 1.8, 1.6, 2.95, lod); st.roof(b, 4.4, 4.2, 2.5, lod);
    radar(b, st, 2.3, 2.4, -2.1, 1.5, lod ? 7 : 12, lod);
    if (lod === 0) { b.ball(0.8, -2.4, 2.5, -2.2, '#e6e0cc', { half: 1 }); antenna(b, -2.4, 2.4, 2.2, 3); antenna(b, -2.0, 2.4, 2.4, 2.2); fan(b, 2.4, 2.45, 2.0, 0.4); b.box(1.2, 1.0, 0.8, -3.2, 0.7, 2.8, '#8d9196'); pipe(b, -3.2, 0.5, 0, 4.4, 0.12); crate(b, 3.2, 3.0, 0.55); }
  },
  kasarna(b, st, lod) {
    slab(b, 7.6, st, lod); for (const s of [-1, 1]) { b.box(2.8, 2.1, 6.2, s * 1.85, 1.15, -0.3, st.wall, { tx: 0.95 }); b.box(3.0, 1.0, 6.4, s * 1.85, 2.7, -0.3, T, { tx: 0.15 }); b.box(1.1, 1.5, 0.2, s * 1.85, 0.9, 2.85, st.dark); win(b, st, 4, 0.7, 0.55, s * 3.27, 1.25, -0.3, lod, { side: 1 }); }
    b.box(0.9, 1.5, 5.4, 0, 0.8, -0.5, st.dark); b.box(6.8, 0.5, 0.25, 0, 0.4, 3.5, st.trim); if (lod < 2) { b.cyl(0.09, 0.07, 4.6, 6, 0, 2.4, 3.0, st.dark); b.box(1.5, 0.85, 0.07, 0.8, 4.2, 3.0, T); }
    if (lod === 0) { for (const s of [-1, 1]) { for (let i = 0; i < 5; i++) for (let j = 0; j < 2 - (i % 2); j++) b.box(0.62, 0.26, 0.36, s * (1.2 + i * 0.55), 0.3 + j * 0.25, 3.2, '#8a7c58', { b: 0.08 }); for (let z = -3; z < 3; z += 1.2) b.box(3.05, 0.1, 0.12, s * 1.85, 2.24, z, st.dark); lamp(b, s * 1.85, 1.95, 2.95, 0.12); b.cyl(0.13, 0.13, 1.0, 6, s * 1.85, 3.5, -2.2, st.dark); b.box(0.9, 0.14, 0.7, s * 1.85, 0.22, 3.1, CON); } crate(b, -0.05, 2.6, 0.5); cans(b, -0.3, 1.8, 1.5, 3); fan(b, 0, 1.55, -1.6, 0.36); }
  },
  letiste(b, st, lod) {
    slab(b, 9.6, st, lod); const n = lod === 0 ? 24 : 12; b.cyl(3.1, 3.1, 0.2, n, 1.4, 0.32, 1.3, '#4a4f55'); b.cyl(2.5, 2.5, 0.06, n, 1.4, 0.46, 1.3, T); b.cyl(2.15, 2.15, 0.06, n, 1.4, 0.5, 1.3, '#4a4f55');
    for (const s of [-1, 1]) b.box(0.4, 0.05, 1.9, 1.4 + s * 0.6, 0.55, 1.3, '#f1ede2'); b.box(1.2, 0.05, 0.4, 1.4, 0.55, 1.3, '#f1ede2');
    b.box(8.6, 2.0, 2.7, 0, 1.15, -3.1, st.wall, { tx: 0.96, tz: 0.8 }); b.box(8.2, 0.35, 2.2, 0, 2.3, -3.1, T); b.box(1.5, 3.4, 1.5, -3.6, 1.8, 0.4, st.wall, { tx: 0.85, tz: 0.85 }); b.box(1.9, 0.8, 1.9, -3.6, 3.8, 0.4, '#1d2a30', { tx: 1.12, tz: 1.12 }); b.box(2.2, 0.2, 2.2, -3.6, 4.3, 0.4, T);
    if (lod === 0) { for (let i = 0; i < 12; i++) { const a = i * 0.5236; b.cyl(0.09, 0.07, 0.1, 6, 1.4 + Math.cos(a) * 2.9, 0.47, 1.3 + Math.sin(a) * 2.9, i % 2 ? '#ffcf5a' : '#7fdcff'); } for (const s of [-1, 1]) for (const z of [-1, 1]) b.box(0.1, 0.9, 0.1, -3.6 + s * 1.02, 3.8, 0.4 + z * 1.02, st.dark); win(b, st, 2, 0.5, 0.5, -3.6, 1.6, 1.2, lod); b.box(4.6, 1.5, 0.1, 1.2, 0.95, -1.72, st.dark); for (let i = 0; i < 9; i++) b.box(0.05, 1.45, 0.05, -0.9 + i * 0.53, 0.95, -1.66, st.trim, F); clutter(b, st, 7.6, 1.8, 2.45, 4); antenna(b, -3.6, 4.4, 0.4, 2.2); b.moving([3, -3.0, 0.4, 2], () => b.box(1.2, 0.16, 0.1, -3.0, 4.75, 0.4, '#8d9196')); b.cyl(0.05, 0.05, 0.45, 5, -3.0, 4.5, 0.4, st.dark); for (let i = 0; i < 3; i++) barrel(b, -4.2, 2.4 + i * 0.6, i % 2 ? '#7a5426' : '#8c2f22'); crate(b, -3.4, 2.7, 0.6); }
  },
  protiletadlova(b, st, lod) {
    const n = lod === 0 ? 10 : 6; b.box(3.5, 1.5, 3.5, 0, 0.05, 0, st.dark, { tx: 0.85, tz: 0.85 }); b.box(1.9, 2.5, 1.9, 0, 2.0, 0, st.wall, { tx: 0.75, tz: 0.75 }); b.cyl(1.3, 1.3, 0.3, n, 0, 3.25, 0, T); if (lod === 0) { both((s) => { win(b, st, 1, 0.6, 0.4, 0, 2.0, s * 0.86, lod); b.box(0.14, 1.9, 0.5, s * 1.0, 1.7, 0, st.dark); crate(b, s * 1.35, 1.2, 0.5, '#5b6148', 0.6); }); for (let i = 0; i < 6; i++) b.box(0.4, 0.04, 0.04, 0, 0.9 + i * 0.35, -0.95, '#8d9196', F); }
    const h = new Builder(); h.box(1.0, 0.8, 1.3, 0, 0.45, -0.1, st.wall); h.box(0.8, 0.12, 0.9, 0, 0.9, -0.1, T); if (lod < 2) h.cyl(0.1, 0.8, 0.35, n, 0, 1.35, -0.6, st.trim, { rx: 0.9 });
    for (const s of [-1, 1]) { h.box(0.5, 0.7, 1.0, s * 0.8, 0.5, 0, st.trim); for (const y of [0.35, 0.7]) h.cyl(0.08, 0.07, 1.9, lod ? 4 : 7, s * 0.8, y + 0.55, 1.15, st.dark, { axis: 'z', rx: -0.5 }); }
    return h;
  },
  // Ničivá zbraň: každá frakce má úplně jinou siluetu
  zbran(b, st, lod) {
    slab(b, 9.6, st, lod); const n = lod === 0 ? 18 : 9;
    if (st.id === 'unie') { b.cyl(3.4, 2.6, 2.2, n, 0, 1.3, 0, st.wall); b.cyl(2.7, 2.7, 0.35, n, 0, 2.5, 0, T); b.cyl(0.6, 0.4, 2.6, 8, 0, 3.8, 0, st.dark); b.cyl(0.6, 3.5, 1.7, n, 0, 5.7, 0, st.trim, { rx: 0.35 }); b.cyl(2.9, 2.9, 0.1, n, 0, 6.55, 0.3, T, { rx: 0.35 }); b.cyl(1.9, 1.9, 0.12, n, 0, 6.6, 0.32, st.dark, { rx: 0.35 }); b.cyl(0.12, 0.05, 3.2, 6, 0, 7.4, 0.8, st.glow, { rx: 0.35 }); } else if (st.id === 'dynastie') {
      b.box(8.4, 1.6, 8.4, 0, 0.9, 0, st.wall, { tx: 0.9, tz: 0.9 }); for (const [x, z] of [[-2, -2], [2, -2], [-2, 2], [2, 2]]) { b.cyl(1.35, 1.35, 0.5, n, x, 1.9, z, T); b.cyl(0.85, 0.85, 3.6, n, x, 3.6, z, '#e6e0cc'); b.cyl(0.85, 0.05, 1.5, n, x, 6.1, z, st.trim); b.cyl(0.88, 0.88, 0.3, n, x, 4.6, z, st.dark); }
    } else if (st.id === 'duna') { b.cyl(4.2, 3.2, 1.8, n, 0, 1.0, 0, st.wall); b.cyl(3.3, 3.3, 0.3, n, 0, 2.0, 0, T); for (let i = 0; i < 4; i++) { const a = (i * Math.PI) / 2 + 0.78; b.box(0.5, 7.2, 0.5, Math.cos(a) * 2.0, 4.6, Math.sin(a) * 2.0, st.dark, { rx: -Math.sin(a) * 0.28, rz: Math.cos(a) * 0.28 }); } b.cyl(0.95, 0.95, 2.4, n, 0, 5.2, 0, st.trim); b.cyl(0.05, 0.9, 2.6, n, 0, 2.9, 0, st.trim); b.box(2.2, 0.6, 2.2, 0, 8.2, 0, T); } else {
      b.box(8.8, 2.2, 8.8, 0, 1.2, 0, st.wall, { tx: 0.86, tz: 0.86 }); b.cyl(2.8, 2.4, 1.2, n, 0, 2.9, 0, st.dark); b.box(2.8, 2.2, 3.2, 0, 4.0, -0.6, st.wall); b.box(2.9, 0.4, 3.3, 0, 4.7, -0.6, T); b.cyl(0.85, 0.62, 8.2, n, 0, 6.2, 2.2, st.dark, { axis: 'z', rx: -0.7 }); b.cyl(0.95, 0.95, 0.9, n, 0, 8.6, 5.0, T, { axis: 'z', rx: -0.7 });
    }
    if (lod === 0) { both((s) => { pipe(b, s * 4.2, 0.45, 0, 6.4, 0.18); fan(b, s * 3.6, 0.2, 3.1, 0.4); b.moving([3, s * 4.2, 4.2, 6], () => b.box(0.5, 0.12, 0.12, s * 4.2, 2.25, 4.2, '#ff5a3c')); }); for (let i = 0; i < 9; i++) b.box(0.5, 0.05, 0.5, -4 + i, 0.2, -4.5, i % 2 ? '#26282c' : HAZ, F); }
    door(b, st, 1.8, 1.5, 4.45, lod); if (lod < 2) for (const [x, z] of [[-4.2, -4.2], [4.2, -4.2], [-4.2, 4.2], [4.2, 4.2]]) { b.box(0.5, 1.9, 0.5, x, 0.9, z, st.dark); b.box(0.36, 0.3, 0.36, x, 2.0, z, '#ff5a3c'); }
  },
  // Přístav: vzadu nábřeží s loděnicí, vpředu dvě mola a mezi nimi dok s jeřábem. Moře je ve směru +z.
  pristav(b, st, lod) {
    const n = lod === 0 ? 14 : 8; b.box(11.6, 6.4, 5.6, 0, -3.0, -3.0, CON, { tx: 0.99, tz: 0.99 }); both((s) => { b.box(2.7, 1.0, 6.4, s * 4.45, -0.3, 2.6, CON); b.box(2.9, 0.14, 6.5, s * 4.45, 0.24, 2.6, '#5b5954'); for (const z of [1.2, 3.4, 5.4]) for (const x of [-1, 1]) b.cyl(0.28, 0.28, 5.4, 7, s * 4.45 + x, -3.3, z, '#4a4742'); });
    b.box(7.6, 3.2, 3.9, -1.4, 1.75, -3.5, st.wall, { tx: 0.95, tz: 0.95 }); b.box(7.9, 0.3, 4.2, -1.4, 3.45, -3.5, st.dark); for (const x of [-3.6, -1.4, 0.8]) b.box(2.0, 1.1, 3.9, x, 4.05, -3.5, T, { tx: 0.25, sz: 0 }); if (lod < 2) both((s) => b.box(0.4, 3.6, 0.4, -1.4 + s * 3.7, 1.9, -1.65, st.trim)); b.box(4.6, 2.3, 0.3, -1.4, 1.25, -1.52, st.dark); b.box(4.1, 2.0, 0.34, -1.4, 1.15, -1.5, st.trim); b.box(5.6, 0.4, 0.4, -1.4, 2.75, -1.5, T);
    // Jeřáb na pravém molu
    b.box(1.5, 0.5, 1.5, 4.45, 0.5, 1.2, st.dark); b.box(0.55, 5.4, 0.55, 4.45, 3.2, 1.2, HAZ); b.box(1.2, 0.9, 1.1, 4.45, 5.6, 1.2, T); b.box(6.6, 0.34, 0.42, 2.6, 6.3, 1.2, HAZ); b.box(1.1, 0.7, 0.8, 6.0, 6.2, 1.2, st.dark); b.cyl(0.035, 0.035, 2.9, 4, 0.4, 4.8, 1.2, '#26282c'); b.box(0.5, 0.4, 0.5, 0.4, 3.3, 1.2, st.metal || st.trim);
    // Maják na levém molu
    b.cyl(0.62, 0.42, 3.2, n, -4.45, 1.9, 4.6, st.wall); b.cyl(0.64, 0.6, 0.6, n, -4.45, 1.3, 4.6, T); b.cyl(0.62, 0.62, 0.14, n, -4.45, 3.55, 4.6, st.dark); b.cyl(0.36, 0.36, 0.6, n, -4.45, 3.9, 4.6, st.glow); b.cyl(0.55, 0.06, 0.45, n, -4.45, 4.4, 4.6, T);
    if (lod === 0) {
      win(b, st, 4, 0.7, 0.55, -5.18, 2.0, -3.5, lod, { side: 1 }); for (const y of [1.2, 2.2, 3.2, 4.2, 5.2]) both((s) => b.box(0.62, 0.07, 0.1, 4.45, y + 0.5, 1.2 + s * 0.2, st.dark, { rz: s * 0.7, flat: 1 })); for (let i = 0; i < 6; i++) b.box(0.07, 0.36, 0.07, 5.4 - i * 1.0, 6.3, 1.42, st.dark, { rz: 0.7, flat: 1 });
      both((s) => { for (const z of [0.4, 2.4, 4.4]) { b.cyl(0.17, 0.13, 0.4, 7, s * 3.35, 0.5, z, '#26282c'); b.cyl(0.42, 0.42, 0.24, 9, s * 3.02, -0.1, z + 0.6, '#1c1d1f', { axis: 'x' }); } for (let i = 0; i < 5; i++) b.box(0.4, 0.03, 0.12, s * 4.45 + (i - 2) * 0.5, 0.33, 5.7, i % 2 ? '#26282c' : HAZ, F); lamp(b, s * 3.4 - 1.4, 2.6, -1.4, 0.1); });
      crate(b, 4.2, -1.4, 0.8, '#7a5426'); crate(b, 5.1, -1.7, 0.7); crate(b, 4.4, -1.5, 0.6, '#6d6650', 0.98); crate(b, 4.9, -3.0, 0.9, '#4a5a66'); crate(b, 4.6, -4.6, 1.0, '#7a3a2a'); barrel(b, -4.9, 1.4); barrel(b, -4.3, 1.7, '#39434f'); barrel(b, 5.2, 3.6); roll(b, -4.6, 0.45, 2.7, 1.1); pipe(b, -5.4, 0.45, -3.5, 3.8, 0.13); antenna(b, -4.9, 3.6, -5.0, 2.4);
    }
  },
  vez(b, st, lod) {
    if (st.id === 'duna') { b.box(2.2, 1.5, 1.8, 0, 0.55, 2.0, st.dark, { tx: 0.8 }); b.box(1.6, 1.1, 0.3, 0, 0.55, 2.85, '#120d08'); b.box(2.4, 0.25, 1.9, 0, 1.4, 2.0, T, { tx: 0.8 }); } // vchod do tunelu
    const n = lod === 0 ? 10 : 6; b.cyl(1.95, 1.75, 1.7, 8, 0, 0.1, 0, st.dark); b.cyl(1.25, 0.85, 2.4, n, 0, 2.1, 0, st.wall); b.cyl(1.35, 1.35, 0.35, n, 0, 3.2, 0, T); if (lod === 0) { for (let i = 0; i < 8; i++) { const a = i * 0.785 + 0.39; b.box(0.5, 0.7, 0.2, Math.sin(a) * 1.72, 0.75, Math.cos(a) * 1.72, st.trim, { ry: a, rx: -0.15 }); b.box(0.16, 1.7, 0.16, Math.sin(a) * 1.05, 2.0, Math.cos(a) * 1.05, st.dark, { ry: a }); } b.cyl(1.42, 1.42, 0.08, 14, 0, 2.95, 0, HAZ); }
    const h = new Builder(); h.box(1.7, 0.95, 1.9, 0, 0.5, -0.1, st.wall, { tx: 0.78, tz: 0.8 }); h.box(1.2, 0.12, 1.2, 0, 1.03, -0.1, T); h.box(1.1, 0.18, 0.1, 0, 0.68, 0.82, st.glow);
    for (const s of [-1, 1]) { h.cyl(0.13, 0.11, 2.1, lod ? 5 : 8, s * 0.42, 0.45, 1.75, st.dark, { axis: 'z' }); if (lod === 0) { h.cyl(0.19, 0.19, 0.35, 8, s * 0.42, 0.45, 2.65, st.trim, { axis: 'z' }); h.cyl(0.2, 0.2, 0.5, 8, s * 0.42, 0.45, 0.98, st.dark, { axis: 'z' }); h.box(0.2, 0.5, 0.9, s * 0.9, 0.42, -0.2, st.dark); } } if (lod === 0) { hatch(h, -0.3, 1.08, -0.4, 0.26); antenna(h, 0.5, 1.0, -0.7, 1.4); h.box(0.7, 0.4, 0.3, 0, 0.45, -1.1, st.dark); }
    return h;
  },
  ...SPECIAL,
};
// Výška otočné věže nad zemí a ústí hlavně; výsuvná věž zajíždí pod písek.
const HEAD = { minomet: 1.1, vysuvna: 3.3 }, MUZ = { minomet: [0, 2.1, 0.9], vysuvna: [0, -0.74, 3.3] };

const CAP = 48;
export class BuildingsView {
  constructor(scene, map, units) {
    this.scene = scene; this.map = map; this.units = units; this.sets = {}; this.mat = fogged(teamMaterial('zed')); this.M = new THREE.Matrix4(); this.T = new THREE.Matrix4(); this.q = new THREE.Quaternion(); this.q2 = new THREE.Quaternion(); this.p = new THREE.Vector3(); this.s = new THREE.Vector3(); this.up = new THREE.Vector3(0, 1, 0);
    this.fr = new THREE.Frustum(); this.pm = new THREE.Matrix4(); this.sph = new THREE.Sphere(new THREE.Vector3(), 9); this.time = 0; this.falling = []; this.rubbleN = -1;
    this.ground = {}; // výška základů
    this.buildOre(); this.buildRubble(); this.buildGhost();
  }
  inst(geo, mat, n, shadow = true) { const i = new THREE.InstancedMesh(geo, mat, n); i.count = 0; i.frustumCulled = false; i.castShadow = i.receiveShadow = shadow; this.scene.add(i); return i; }
  // Modely se skládají, až když jsou poprvé potřeba.
  set(faction, kind) {
    const key = faction + kind; if (this.sets[key]) return this.sets[key];
    const lods = [0, 1, 2].map((lod) => {
      setDetail(lod, lod); const b = new Builder(1 / 6), head = KIND[kind](b, STYLE[faction], lod), o = { body: this.inst(b.build(0), this.mat, CAP), n: 0 };
      o.body.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(CAP * 3), 3);
      if (head) { o.head = this.inst(head.build(3.4), this.mat, CAP); o.head.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(CAP * 3), 3); }
      return o;
    });
    return (this.sets[key] = lods);
  }
  setPlayers(players) { this.faction = {}; for (const p of players) this.faction[p.slot] = p.faction; this.falling = []; this.rubbleN = -1; }
  baseY(b) {
    if (b.y !== undefined) return b.y; if (b.def.coast) return (b.y = WATER_Y + 1.15); const r = b.def.radius * 0.7, H = this.map.heightAt;
    return (b.y = Math.max(H(b.x, b.z), (H(b.x - r, b.z - r) + H(b.x + r, b.z - r) + H(b.x - r, b.z + r) + H(b.x + r, b.z + r)) / 4));
  }

  // Budova se zřítí: ještě chvíli se kreslí, jak se propadá.
  collapse(b, sold) { this.falling.push({ ...b, t: 0, sold }); }

  update(list, camera, dt, { selB, hoverB }, fx, paused) {
    this.time += dt; this.fr.setFromProjectionMatrix(this.pm.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    for (const k in this.sets) for (const l of this.sets[k]) l.n = 0;
    const draw = (b, rise, tilt, sink) => {
      const y = this.baseY(b); this.sph.center.set(b.x, y + 2, b.z); b.vis = this.fr.intersectsSphere(this.sph); if (!b.vis) return;
      const f = this.faction[b.owner]; if (!f) return; const d = camera.position.distanceTo(this.sph.center), l = this.set(f, b.kind)[d < 108 ? 0 : d < 165 ? 1 : 2]; if (l.n >= CAP) return;
      this.q.setFromAxisAngle(this.p.set(1, 0, 0.6).normalize(), tilt); if (b.def.coast) this.q.multiply(this.q2.setFromAxisAngle(this.up, (b.yaw ??= seaDir(b.x, b.z)))); this.M.compose(this.p.set(b.x, y - sink, b.z), this.q, this.s.set(1, rise, 1)); l.body.setMatrixAt(l.n, this.M);
      const col = this.units.colors[b.owner]; if (col) l.body.setColorAt(l.n, col);
      if (l.head) { this.q.setFromAxisAngle(this.up, b.th || 0); this.M.compose(this.p.set(b.x, y - sink + (HEAD[b.kind] ?? 3.4) * rise - (b.def.popup ? (1 - (b.up ?? 1)) * 3.05 : 0), b.z), this.q, this.s.set(1, rise, 1)); l.head.setMatrixAt(l.n, this.M); if (col) l.head.setColorAt(l.n, col); b.view = b.view || { m: new THREE.Vector3(), kick: 0 }; b.view.m.set(...(MUZ[b.kind] || [0, 0.45, 2.8])).applyMatrix4(this.M); }
      l.n++;
    };
    const key = list.reduce((a, b) => a + b.id * 31 + Math.round(b.x), list.length); if (key !== this.wornKey) { this.wornKey = key; setWorn(list); }
    for (const b of list) {
      if (b.def.popup && b.prog >= 1) { if (b.st && b.wasUp === 0) { fx.noise?.('vysun', b.x, b.z); for (let i = 0; i < 12; i++) fx.dust(b.x + (Math.random() - 0.5) * 4, b.z + (Math.random() - 0.5) * 4); } b.wasUp = b.st; }
      if (b.def.popup) { const w = b.prog < 1 ? 1 : (b.st ?? 10) / 10; b.up = b.up === undefined ? w : b.up + Math.max(-dt * 1.4, Math.min(dt * 1.6, w - b.up)); }
      const p = b.prog < 1 ? 0.12 + 0.88 * b.prog : 1; draw(b, p, 0, 0); if (!b.vis) continue;
      const y = this.baseY(b), tall = b.def.popup ? 0.8 + 2.7 * (b.up ?? 1) : b.def.tall;
      if (fx.lit && !fx.lit(b.x, b.z) && b.id !== hoverB) continue; // v mlze nevíme, co se s budovou děje
      if (b.prog < 1 || b.hp < b.maxHp || b.id === selB || b.id === hoverB) this.units.addBar(b.x, y + tall + 0.8, b.z, b.prog < 1 ? b.prog : b.hp / b.maxHp, this.units.colors[b.owner]);
      if (paused) continue; b.fxT = (b.fxT || 0) - dt; if (b.fxT > 0) continue; b.fxT = 0.16; const r = b.def.radius, R = () => (Math.random() - 0.5) * r * 1.5, k = b.hp / b.maxHp;
      if (b.prog < 1) { if (performance.now() - (b.busy || -1e9) < 1500) fx.dust(b.x + R() * 1.3, b.z + R() * 1.3); }
      else if (k < 0.3) { fx.fire(b.x + R(), y + tall * 0.5, b.z + R()); fx.smoke(b.x + R(), y + tall * 0.8, b.z + R(), true); } else if (k < 0.6 && Math.random() < 0.6) fx.smoke(b.x + R(), y + tall * 0.7, b.z + R(), true); else if (b.kind === 'elektrarna' && Math.random() < 0.3) fx.smoke(b.x + (Math.random() < 0.5 ? -1.75 : 1.75), y + 4.8, b.z - 1.6, false);
    }
    this.falling = this.falling.filter((b) => (b.t += dt) < 1.3); for (const b of this.falling) { const k = (b.t / 1.3) ** 2; draw(b, 1 - k * 0.55, b.sold ? 0 : k * 0.16, k * b.def.tall * 0.75); }
    for (const k in this.sets) for (const l of this.sets[k]) for (const m of [l.body, l.head]) if (m) { m.count = l.n; m.visible = l.n > 0; if (l.n) { m.instanceMatrix.needsUpdate = true; m.instanceColor.needsUpdate = true; } }
    const sb = selB && list.find((b) => b.id === selB); this.frame.visible = !!sb; if (sb) { const s = sb.def.radius * 2 + 1; this.frame.position.set(sb.x, this.baseY(sb) + 0.3, sb.z); this.frame.scale.set(s, 1, s); }
  }

  // ---- Naleziště krystalů ----
  buildOre() {
    // Krystaly: šestiboké hranoly se špičkou, uvnitř slabě svítí
    const cg = (() => { const p = [], n = [], V = (r, y, i) => { const a = (i / 6) * 6.283; return new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r); }, t = (a, b, c) => { const m = new THREE.Vector3().crossVectors(b.clone().sub(a), c.clone().sub(a)).normalize(); for (const q of [a, b, c]) { p.push(q.x, q.y, q.z); n.push(m.x, m.y, m.z); } }; for (let i = 0; i < 6; i++) { const a = V(0.26, -0.5, i), b = V(0.26, -0.5, i + 1), c = V(0.36, 0.55, i), d = V(0.36, 0.55, i + 1), e = new THREE.Vector3(0.06, 1.15, 0.03); t(a, c, b); t(b, c, d); t(c, e, d); } const g0 = new THREE.BufferGeometry(); g0.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g0.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); return g0; })();
    const cm = new THREE.MeshStandardMaterial({ color: '#2fb4d8', roughness: 0.12, metalness: 0.2, envMapIntensity: 1.6, emissive: '#1590b8' }); cm.onBeforeCompile = (q) => { q.vertexShader = q.vertexShader.replace('#include <common>', '#include <common>\nvarying float vY;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvY=position.y;'); q.fragmentShader = q.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vY;').replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance *= smoothstep(-.4,1.1,vY)*.95+.06; diffuseColor.rgb*=mix(.35,1.1,smoothstep(-.4,.8,vY));'); };
    const g = new THREE.InstancedMesh(cg, fogged(cm), this.map.deposits.length * 26);
    const rock = new THREE.InstancedMesh(stoneGeo(3), fogged(new THREE.MeshStandardMaterial({ map: tex.skala, normalMap: tex.nSkala, roughness: 0.95, color: '#a8a4a0' })), this.map.deposits.length * 6);
    g.castShadow = rock.castShadow = rock.receiveShadow = true; g.frustumCulled = rock.frustumCulled = false; this.ore = g; this.oreLeft = new Map(); this.scene.add(g, rock);
    this.map.deposits.forEach((d, n) => { for (let i = 0; i < 6; i++) { const a = i * 1.05 + n, r = i ? 2 + (i % 2) * 0.7 : 0, x = d.x + Math.cos(a) * r, z = d.z + Math.sin(a) * r, s = i ? 0.75 : 1.25; rock.setMatrixAt(n * 6 + i, this.M.compose(this.p.set(x, this.map.heightAt(x, z) + 0.15, z), this.q.setFromAxisAngle(this.up, a * 3), this.s.set(s, s * 0.7, s))); } });
    for (const d of this.map.deposits) this.setOre(d, 100);
  }
  setOre(d, pct) {
    if (this.oreLeft.get(d.id) === pct) return; this.oreLeft.set(d.id, pct); const n = this.map.deposits.indexOf(d), show = pct <= 0 ? 0 : Math.max(2, Math.ceil(pct * 0.26));
    for (let i = 0; i < 26; i++) { const a = i * 2.4 + n, r = 0.5 + Math.sqrt(i) * 0.72, x = d.x + Math.cos(a) * r, z = d.z + Math.sin(a) * r, s = i < show ? 0.85 + ((i * 7) % 5) * 0.2 : 0; this.ore.setMatrixAt(n * 26 + i, this.M.compose(this.p.set(x, this.map.heightAt(x, z) + 0.75 - r * 0.12, z), this.q.setFromAxisAngle(this.p.clone().set(Math.cos(a), 0.4, Math.sin(a)).normalize(), 0.5 + (i % 4) * 0.3), this.s.set(s, s, s))); }
    this.ore.instanceMatrix.needsUpdate = true;
  }
  ores(deposits) { for (const d of this.map.deposits) this.setOre(d, deposits.get(d.id) ?? 100); }

  // ---- Trosky ----
  buildRubble() { this.rub = this.inst(stoneGeo(8).scale(0.55, 0.7, 0.55), fogged(new THREE.MeshStandardMaterial({ map: tex.zed, normalMap: tex.nZed, roughness: 0.95, color: '#7a7068' })), 60 * 14); }
  setRubble(list) {
    if (list.length === this.rubbleN) return; this.rubbleN = list.length; let n = 0;
    for (const r of list.slice(-60)) for (let i = 0; i < 14; i++) { const a = i * 2.4 + r.x, q = Math.sqrt(i / 14) * r.size * 0.95, x = r.x + Math.cos(a) * q, z = r.z + Math.sin(a) * q, s = r.size * (0.12 + ((i * 5) % 7) * 0.035); this.rub.setMatrixAt(n++, this.M.compose(this.p.set(x, this.map.heightAt(x, z) + s * 0.2, z), this.q.setFromEuler(new THREE.Euler(i * 0.7, a, i * 0.4)), this.s.set(s * 1.5, s * 0.6, s))); }
    this.rub.count = n; this.rub.instanceMatrix.needsUpdate = true;
  }

  // ---- Náhled stavby a rámeček výběru ----
  buildGhost() {
    this.ghostMat = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.45, depthWrite: false }); this.ghost = new THREE.Mesh(new THREE.BufferGeometry(), this.ghostMat); this.ghost.visible = false; this.ghost.renderOrder = 6;
    this.pad = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.35, depthTest: false })); this.pad.visible = false; this.pad.renderOrder = 5;
    this.frame = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2)), new THREE.LineBasicMaterial({ color: '#b8ff8a' })); this.frame.visible = false;
    this.flag = new THREE.Mesh(new Builder().box(0.12, 3.4, 0.12, 0, 1.7, 0, '#e8e4d8').box(1.5, 0.9, 0.08, 0.8, 2.9, 0, '#b8ff8a').build(), new THREE.MeshBasicMaterial({ vertexColors: true })); this.flag.visible = false; this.scene.add(this.ghost, this.pad, this.frame, this.flag);
  }
  // spot = výsledek pravidel umístění nebo null
  setGhost(faction, kind, spot) {
    this.ghost.visible = this.pad.visible = !!spot; if (!spot) return;
    const key = faction + kind; if (this.ghostKey !== key) { this.ghostKey = key; this.ghost.geometry = this.set(faction, kind)[1].body.geometry; }
    const coast = BUILDINGS[kind].coast, y = coast ? WATER_Y + 1.15 : this.map.heightAt(spot.x, spot.z), c = spot.ok ? '#7dff7a' : '#ff5a48', s = BUILDINGS[kind].size * 2; this.ghost.position.set(spot.x, y, spot.z); this.ghost.rotation.y = coast ? seaDir(spot.x, spot.z) : 0; this.ghostMat.color.set(c); this.pad.material.color.set(c); this.pad.position.set(spot.x, y + 0.25, spot.z); this.pad.scale.set(s, 1, s);
  }
  setFlag(p) { this.flag.visible = !!p; if (p) this.flag.position.set(p.x, this.map.topAt(p.x, p.z), p.z); }
}
export { BUILDING_KEYS, FACTIONS };
