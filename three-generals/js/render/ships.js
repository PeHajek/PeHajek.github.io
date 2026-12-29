// Modely lodí a ponorek. Výška 0 je hladina, příď míří dopředu (+z). Doplní se do seznamu modelů v models.js.
import * as THREE from 'three';
import { Builder, MODELS, LOOK, F, hatch, lamp, grille, antenna } from './models.js';

const TEAM = 'team', V = (x, y, z) => new THREE.Vector3(x, y, z), both = (fn) => { fn(-1); fn(1); };
function face(b, p, color, mid) {
  const n = V(0, 0, 0).crossVectors(p[1].clone().sub(p[0]), p[2].clone().sub(p[0])).normalize(), c = p.reduce((a, q) => a.add(q), V(0, 0, 0)).divideScalar(p.length); c.sub(mid);
  if (n.dot(c) < 0) { p = [...p].reverse(); n.negate(); } for (let i = 2; i < p.length; i++) b.tri([p[0], p[i - 1], p[i]], [n, n, n], color);
}
// Trup: obrys paluby zužovaný směrem ke kýlu. H = výška paluby, sheer = o kolik se zvedá příď.
const LINE = [[0, 0.5], [0.17, 0.42], [0.33, 0.3], [0.45, 0.14], [0.5, -0.05], [0.49, -0.3], [0.41, -0.5]], ROUGH = [[0, 0.5], [0.33, 0.3], [0.5, 0], [0.42, -0.5]];
function hull(b, lod, L, W, H, { body, deck, sheer = 0.35, stripe = 0.3 }) {
  const R = lod > 1 ? ROUGH : LINE, ring = [...R, ...R.slice(1).reverse().map(([x, z]) => [-x, z])], up = (z) => sheer * Math.max(0, z * 2) ** 2;
  const at = ([x, z], [y, sx, sz]) => V(x * W * sx, y + (y > 0.2 ? up(z) : 0), z * L * sz), rows = [[-1.1, 0.5, 0.88, ''], [0.12, 0.86, 0.96, '#5e2620'], [H - stripe, 0.97, 0.995, body], [H, 1, 1, TEAM]];
  for (let r = 1; r < rows.length; r++) for (let i = 0; i < ring.length; i++) { const p = ring[i], q = ring[(i + 1) % ring.length]; face(b, [at(p, rows[r - 1]), at(q, rows[r - 1]), at(q, rows[r]), at(p, rows[r])], rows[r][3], V(0, 0, (p[1] + q[1]) * L * 0.4)); }
  for (let i = 0; i < ring.length; i++) { const p = at(ring[i], rows[3]), q = at(ring[(i + 1) % ring.length], rows[3]); for (const v of [p, q]) v.y -= 0.12; face(b, [p, q, V(0, H - 0.12, 0)], deck, V(0, -9, 0)); }
  // Zábradlí a kotva
  if (lod === 0) { for (let i = 0; i < ring.length; i++) { const p = at(ring[i], rows[3]); b.cyl(0.02, 0.02, 0.4, 4, p.x * 0.95, p.y + 0.18, p.z * 0.97, '#8d9196'); } both((s) => { b.box(0.08, 0.34, 0.3, s * W * 0.33, H - 0.15 + sheer * 0.4, L * 0.33, '#26282c', { rz: s * 0.3 }); }); }
  return up;
}
const DECK = { unie: '#8d9aa6', dynastie: '#6d6650', duna: '#8a6a42', imperium: '#303237' };
const mast = (b, x, y, z, h, c, lod) => { b.cyl(0.09, 0.05, h, 5, x, y + h / 2, z, c); if (lod === 0) { for (const k of [0.45, 0.7]) b.box(0.9 - k * 0.6, 0.05, 0.05, x, y + h * k, z, c, F); b.moving([3, x, z, 2.2], () => b.box(0.9, 0.2, 0.06, x, y + h * 0.88, z, '#8d9196')); b.ball(0.06, x, y + h + 0.03, z, '#ff5a3c'); } };

for (const f of Object.keys(LOOK)) {
  const st = LOOK[f], deck = DECK[f];
  // Hlídkový člun: nízký rychlý trup, kabina a dvojité dělo na přídi
  MODELS['clun_' + f] = (lod) => {
    const h = new Builder(), t = new Builder(), H = 0.8; hull(h, lod, 6.8, 2.1, H, { body: st.body, deck, sheer: 0.45, stripe: 0.24 });
    h.box(1.35, 0.85, 1.9, 0, H + 0.3, -0.35, st.body, { tx: 0.82, tz: 0.72, sz: -0.12 }); h.box(1.22, 0.3, 0.1, 0, H + 0.45, 0.48, '#1d2a30', { rx: -0.45 }); h.box(1.1, 0.12, 1.15, 0, H + 0.76, -0.5, TEAM);
    h.box(1.3, 0.3, 1.0, 0, H + 0.05, -2.35, st.dark); mast(h, 0, H + 0.8, -0.75, 1.5, st.metal, lod);
    if (lod === 0) { both((s) => { lamp(h, s * 0.4, H + 0.86, 0.05, 0.08); h.box(0.05, 0.34, 0.6, s * 0.62, H + 0.4, -0.4, '#1d2a30', { rz: s * 0.12 }); for (let i = 0; i < 3; i++) h.cyl(0.13, 0.13, 0.42, 7, s * 0.38, H + 0.28, -2.0 - i * 0.32, '#5b6148', { axis: 'x' }); h.cyl(0.24, 0.24, 0.09, 10, s * 0.95, H + 0.1, 0.1, '#d9703a', { axis: 'x' }); }); hatch(h, 0, H - 0.1, 1.2, 0.18); antenna(h, 0.4, H + 0.8, -0.9, 1.4); }
    if (f === 'unie') both((s) => h.box(0.08, 0.7, 0.7, s * 0.8, H + 0.35, -2.7, TEAM, { tz: 0.5, sz: -0.2, rz: -s * 0.3 })); if (f === 'dynastie') h.box(1.45, 0.1, 0.12, 0, H + 0.72, 0.28, st.metal); if (f === 'duna') h.box(1.7, 0.08, 1.4, 0, H + 1.0, -2.1, '#d2b48a', { rx: 0.06 }); if (f === 'imperium') both((s) => h.box(0.18, 0.55, 2.4, s * 0.98, H + 0.15, 0.2, st.metal, { rz: s * 0.16 }));
    t.cyl(0.42, 0.34, 0.3, lod ? 6 : 10, 0, 0.12, 0, st.dark); t.box(0.62, 0.4, 0.7, 0, 0.42, -0.02, st.body, { tx: 0.8, tz: 0.8 }); both((s) => t.cyl(0.055, 0.045, 1.2, lod ? 4 : 7, s * 0.13, 0.48, 0.85, st.dark, { axis: 'z' }));
    return { hull: h, turret: t, at: [0, H + 0.02, 1.75], muzzle: [0, 0.5, 1.5], sea: true };
  };
  // Ponorka: doutníkový trup, věž s periskopem
  MODELS['ponorka_' + f] = (lod) => {
    const h = new Builder(), t = new Builder(), k = f === 'imperium' ? 1.12 : f === 'duna' ? 0.84 : 1, body = f === 'unie' ? '#7b8894' : st.body;
    h.ball(1, 0, -0.1, 0, body, { x: 0.92 * k, y: 0.72 * k, z: 4.2 * k }); h.box(0.62 * k, 0.14, 5.4 * k, 0, 0.58 * k, -0.1, st.dark, { tz: 0.9 }); h.box(0.7 * k, 1.05, 1.9 * k, 0, 1.0 * k, 0.55, body, { tx: 0.75, tz: 0.82, sz: 0.05 }); h.box(0.56 * k, 0.14, 1.4 * k, 0, 1.0 * k + 0.55, 0.58, TEAM);
    both((s) => { h.box(1.0, 0.08, 0.5, s * 0.75 * k, 1.0 * k, 0.75, TEAM, { tz: 0.6 }); h.box(1.1, 0.08, 0.6, s * 0.65 * k, 0.05, -3.6 * k, st.dark, { tz: 0.6 }); }); h.box(0.09, 1.3, 0.7, 0, 0.35, -3.7 * k, TEAM, { tz: 0.6, sz: -0.15 });
    if (lod === 0) { for (let i = 0; i < 7; i++) both((s) => h.box(0.18, 0.05, 0.3, s * 0.2, 0.66 * k, 2.4 * k - i * 0.75, '#1c1d1f', F)); hatch(h, 0, 0.64 * k, 2.2 * k, 0.2); hatch(h, 0, 0.64 * k, -1.4 * k, 0.2); h.cyl(0.04, 0.03, 1.1, 5, 0.12, 1.0 * k + 1.0, 0.2, st.metal); lamp(h, 0, 1.0 * k + 0.3, 1.42 * k, 0.07); both((s) => { for (const y of [-0.1, -0.36]) h.cyl(0.11, 0.11, 0.12, 8, s * 0.26, y, 3.95 * k, '#1c1d1f', { axis: 'z' }); }); if (f === 'dynastie') h.box(0.74, 0.08, 1.6, 0, 1.28, 0.58, st.metal); }
    t.cyl(0.055, 0.05, 0.9, 6, 0, 0.45, 0, st.metal); t.box(0.14, 0.14, 0.3, 0, 0.92, 0.08, st.dark); t.box(0.1, 0.08, 0.02, 0, 0.92, 0.24, st.glow, F);
    return { hull: h, turret: t, at: [0, 1.0 * k + 0.5, 0.75], muzzle: [0, -1.6, 3.2], sea: true };
  };
}

// Raketový křižník Unie: hladké šikmé stěny a odpalovací šachty
MODELS.lod_unie = (lod) => {
  const st = LOOK.unie, h = new Builder(), t = new Builder(), H = 1.25; hull(h, lod, 11.6, 2.9, H, { body: st.body, deck: DECK.unie, sheer: 0.5 });
  h.box(2.2, 1.3, 3.6, 0, H + 0.55, -0.4, st.body, { tx: 0.68, tz: 0.8 }); h.box(1.6, 0.28, 0.12, 0, H + 0.85, 1.15, '#1d2a30', { rx: -0.35 }); h.box(1.3, 0.12, 2.3, 0, H + 1.22, -0.4, TEAM); h.box(1.0, 1.5, 1.1, 0, H + 1.9, -0.7, st.body, { tx: 0.45, tz: 0.45 }); mast(h, 0, H + 2.5, -0.7, 1.4, st.metal, lod);
  h.box(1.7, 0.9, 1.5, 0, H + 0.35, -3.0, st.body, { tx: 0.8, tz: 0.8 }); h.cyl(0.95, 0.95, 0.05, lod ? 8 : 18, 0, H - 0.06, -4.7, '#4a4f55'); h.cyl(0.7, 0.7, 0.05, lod ? 8 : 18, 0, H - 0.04, -4.7, TEAM);
  if (lod < 2) for (let i = 0; i < 3; i++) both((s) => { h.box(0.5, 0.08, 0.4, s * 0.32, H + 0.04 + i * 0.05, 3.6 + i * 0.5, st.dark); });
  if (lod === 0) { both((s) => { h.box(0.06, 0.6, 0.9, s * 0.72, H + 1.9, -0.75, st.glow, { rz: s * 0.3 }); for (let i = 0; i < 5; i++) h.box(0.06, 0.2, 0.3, s * 1.0, H + 0.6, 0.6 - i * 0.55, '#1d2a30', { rz: s * 0.24 }); h.box(0.5, 0.36, 1.1, s * 1.1, H + 0.08, -2.0, '#d9703a', { tx: 0.8, tz: 0.8 }); lamp(h, s * 0.5, H + 1.26, 1.0, 0.09); }); grille(h, 0, H + 0.82, -3.0, 1.0, 0.8); h.cyl(0.3, 0.25, 0.5, 8, 0, H + 1.05, -3.0, st.dark); antenna(h, 0.5, H + 1.2, -1.8, 2); h.box(0.5, 0.04, 0.16, 0, H - 0.01, -4.7, '#f1ede2', F); }
  t.cyl(0.7, 0.6, 0.35, lod ? 7 : 14, 0, 0.12, 0, st.dark); t.box(1.5, 0.75, 1.5, 0, 0.7, 0, st.body, { rx: -0.22, tx: 0.95 }); both((s) => { t.box(0.62, 0.62, 0.06, s * 0.37, 0.88, 0.76, st.dark, { rx: -0.22 }); if (lod < 2) for (const x of [-0.15, 0.15]) for (const y of [-0.15, 0.15]) t.cyl(0.11, 0.11, 0.08, 6, s * 0.37 + x, 0.88 + y, 0.8, st.glow, { axis: 'z' }); }); t.box(1.3, 0.1, 1.2, 0, 1.1, -0.08, TEAM, { rx: -0.22 });
  return { hull: h, turret: t, at: [0, H + 0.02, 2.4], muzzle: [0, 1.0, 1.0], sea: true };
};
// Bitevní loď Dynastie: dvě dělové věže a vysoká zlatem zdobená nástavba
MODELS.lod_dynastie = (lod) => {
  const st = LOOK.dynastie, h = new Builder(), t = new Builder(), H = 1.35, n = lod ? 6 : 10; hull(h, lod, 12.6, 3.3, H, { body: st.body, deck: DECK.dynastie, sheer: 0.55 });
  h.box(2.5, 0.8, 4.4, 0, H + 0.3, -0.5, st.body, { tx: 0.92, tz: 0.94 }); h.box(1.9, 1.1, 1.8, 0, H + 1.2, 0.5, st.body, { tx: 0.85, tz: 0.85 }); h.box(2.2, 0.14, 2.0, 0, H + 1.8, 0.5, st.metal); h.box(1.4, 0.7, 1.2, 0, H + 2.2, 0.4, st.body); h.box(1.9, 0.4, 1.7, 0, H + 2.75, 0.4, TEAM, { tx: 0.45, tz: 0.45 }); h.box(1.42, 0.22, 0.08, 0, H + 2.25, 1.02, st.glow, F); mast(h, 0, H + 2.9, 0.4, 1.5, st.dark, lod);
  for (const z of [-0.9, -1.95]) { h.cyl(0.42, 0.36, 1.7, n, 0, H + 1.45, z, st.dark, { rx: -0.08 }); h.cyl(0.42, 0.42, 0.22, n, 0, H + 1.95, z - 0.03, TEAM, { rx: -0.08 }); }
  h.cyl(0.95, 0.85, 0.35, n, 0, H + 0.05, -4.2, st.dark); h.box(1.7, 0.65, 1.5, 0, H + 0.55, -4.1, st.body, { tx: 0.8, tz: 0.8, sz: 0.1 }); both((s) => h.cyl(0.13, 0.1, 1.9, lod ? 5 : 8, s * 0.36, H + 0.62, -5.4, st.dark, { axis: 'z' }));
  if (lod === 0) { both((s) => { for (let i = 0; i < 5; i++) h.cyl(0.1, 0.1, 0.05, 7, s * 1.22, H + 0.4, 0.9 - i * 0.7, '#1d2a30', { axis: 'x' }); for (const z of [0.3, -1.4]) { h.box(0.5, 0.4, 0.6, s * 1.25, H + 0.75, z, st.body); h.cyl(0.05, 0.04, 0.9, 6, s * 1.6, H + 0.85, z, st.dark, { axis: 'x' }); } lamp(h, s * 0.8, H + 1.9, 1.4, 0.1); h.box(0.45, 0.32, 1.3, s * 1.15, H + 0.75, -2.4, '#8a7c58', { tx: 0.8 }); h.box(0.1, 0.5, 0.1, s * 0.95, H + 2.05, 1.35, st.metal); }); hatch(h, 0, H - 0.1, 4.6, 0.22); antenna(h, 0.6, H + 1.8, -0.2, 2.2); }
  t.cyl(1.05, 0.95, 0.4, lod ? 7 : 14, 0, 0.15, 0, st.dark); t.box(2.0, 0.8, 1.9, 0, 0.72, -0.1, st.body, { tx: 0.8, tz: 0.76, sz: -0.1 }); t.box(1.4, 0.1, 1.1, 0, 1.15, -0.2, TEAM); for (const x of [-0.55, 0, 0.55]) { t.cyl(0.15, 0.11, 2.6, lod ? 5 : 9, x, 0.9, 2.0, st.dark, { axis: 'z', rx: -0.12 }); if (lod === 0) { t.cyl(0.17, 0.17, 0.25, 9, x, 1.06, 3.25, st.metal, { axis: 'z', rx: -0.12 }); t.cyl(0.22, 0.2, 0.4, 9, x, 0.78, 0.85, st.body, { axis: 'z', rx: -0.12 }); } }
  return { hull: h, turret: t, at: [0, H + 0.06, 3.1], muzzle: [0, 1.1, 3.5], sea: true };
};
// Raketový člun Duny: nízká rychlá loď se dvěma velkými raketnicemi
MODELS.lod_duna = (lod) => {
  const st = LOOK.duna, h = new Builder(), t = new Builder(), H = 0.95; hull(h, lod, 9.0, 2.5, H, { body: st.body, deck: DECK.duna, sheer: 0.55, stripe: 0.28 });
  h.box(1.5, 1.0, 1.9, 0, H + 0.38, 1.0, st.body, { tx: 0.8, tz: 0.7, sz: -0.15 }); h.box(1.3, 0.32, 0.1, 0, H + 0.6, 1.8, '#1d2a30', { rx: -0.5 }); h.box(1.15, 0.12, 1.2, 0, H + 0.93, 0.85, TEAM); mast(h, 0, H + 0.95, 0.5, 1.4, st.metal, lod);
  both((s) => { h.cyl(0.32, 0.32, 1.9, lod ? 6 : 10, s * 0.75, H + 0.2, -3.5, st.metal, { axis: 'z' }); h.cyl(0.24, 0.24, 0.1, lod ? 6 : 10, s * 0.75, H + 0.2, -4.48, '#1c1d1f', { axis: 'z' }); });
  if (lod === 0) { h.box(1.9, 0.07, 1.6, 0, H + 1.15, -2.6, '#d2b48a', { rx: 0.05 }); both((s) => { for (const z of [-1.9, -3.3]) h.cyl(0.04, 0.04, 1.1, 5, s * 0.85, H + 0.55, z, st.dark); h.box(0.42, 0.4, 0.5, s * 0.85, H + 0.1, -0.2, '#6b5a3a'); lamp(h, s * 0.45, H + 1.0, 1.35, 0.08); h.cyl(0.22, 0.22, 0.6, 8, s * 1.0, H + 0.15, 2.4, '#7a5426'); }); h.cyl(0.26, 0.26, 0.1, 10, 0.98, H + 0.35, 0.8, '#d9703a', { axis: 'x' }); antenna(h, -0.4, H + 0.95, 0.4, 2); }
  t.cyl(0.6, 0.5, 0.3, lod ? 7 : 12, 0, 0.12, 0, st.dark); both((s) => { t.box(0.62, 0.66, 2.3, s * 0.52, 0.72, 0.05, TEAM, { rx: -0.24 }); t.box(0.5, 0.52, 0.06, s * 0.52, 1.0, 1.2, st.dark, { rx: -0.24 }); if (lod < 2) t.cyl(0.2, 0.06, 0.3, 8, s * 0.52, 1.03, 1.28, st.glow, { axis: 'z', rx: -0.24 }); }); t.box(0.3, 0.5, 1.2, 0, 0.5, -0.1, st.metal);
  return { hull: h, turret: t, at: [0, H, -1.15], muzzle: [0.5, 1.0, 1.4], sea: true };
};
// Obrněná loď Impéria: těžký hranol s klounem na přídi a dvojicí obřích děl
MODELS.lod_imperium = (lod) => {
  const st = LOOK.imperium, h = new Builder(), t = new Builder(), H = 1.5, n = lod ? 6 : 10; hull(h, lod, 12.8, 3.8, H, { body: st.body, deck: DECK.imperium, sheer: 0.25, stripe: 0.22 });
  h.box(0.7, 1.5, 1.6, 0, H - 0.5, 6.0, st.dark, { tx: 0.5, tz: 0.6, sz: -0.3 }); both((s) => { h.box(0.25, 0.9, 7.2, s * 1.85, H - 0.2, -0.6, st.metal, { rz: s * 0.14 }); });
  h.box(2.8, 1.2, 4.6, 0, H + 0.5, -1.2, st.body, { tx: 0.84, tz: 0.88 }); h.box(1.9, 1.3, 2.0, 0, H + 1.7, -0.5, st.body, { tx: 0.76, tz: 0.76 }); h.box(1.7, 0.18, 0.1, 0, H + 1.8, 0.4, st.glow, { rx: -0.2, flat: 1 }); h.box(1.3, 0.14, 1.3, 0, H + 2.4, -0.5, TEAM); mast(h, 0, H + 2.4, -0.7, 1.2, st.metal, lod);
  both((s) => { h.cyl(0.4, 0.34, 1.9, n, s * 0.7, H + 1.9, -2.5, st.dark); h.cyl(0.42, 0.42, 0.2, n, s * 0.7, H + 2.6, -2.5, TEAM); });
  if (lod === 0) { both((s) => { for (let i = 0; i < 6; i++) h.box(0.1, 0.32, 0.32, s * 2.0, H - 0.1, 2.2 - i * 1.1, st.dark, { rz: s * 0.14 }); for (const z of [0.6, -2.6]) { h.box(0.6, 0.5, 0.8, s * 1.45, H + 0.55, z, st.metal); h.cyl(0.07, 0.06, 1.1, 6, s * 1.6, H + 0.6, z + 0.8, st.dark, { axis: 'z' }); } lamp(h, s * 0.9, H + 1.15, 1.1, 0.13); }); grille(h, 0, H + 1.14, -3.0, 0.7, 0.6); hatch(h, 0.6, H - 0.1, -4.6, 0.3); hatch(h, -0.6, H - 0.1, -4.6, 0.3); antenna(h, 0.7, H + 2.3, -1.0, 2.2); }
  t.cyl(1.25, 1.1, 0.45, lod ? 7 : 14, 0, 0.18, 0, st.dark); t.box(2.5, 1.05, 2.2, 0, 0.9, -0.15, st.body, { tx: 0.76, tz: 0.76 }); t.box(1.7, 0.14, 1.4, 0, 1.46, -0.2, TEAM); t.box(1.5, 0.16, 0.1, 0, 1.1, 0.86, st.glow, F); both((s) => { t.cyl(0.24, 0.2, 2.9, lod ? 6 : 10, s * 0.55, 0.95, 2.1, st.dark, { axis: 'z', rx: -0.1 }); t.cyl(0.29, 0.29, 0.4, lod ? 6 : 10, s * 0.55, 1.08, 3.35, st.metal, { axis: 'z', rx: -0.1 }); });
  return { hull: h, turret: t, at: [0, H + 0.05, 3.0], muzzle: [0, 1.15, 3.7], sea: true };
};
