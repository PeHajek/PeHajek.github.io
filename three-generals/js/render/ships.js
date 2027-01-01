// Modely lodí (ponorky jsou v subs.js): plynulý trup s prohnutou přídí, šikmé nástavby a otočné dělové věže.
// Výška 0 je hladina, příď míří dopředu (+z).
import * as THREE from 'three';
import { Builder, MODELS, LOOK, level, hatch, grille, antenna } from './models.js';
import { TEAM, V, both, mat, slab, pad, prism, round, loft, turn, tube, gun, cupola, drum, lampy, smokes, STEEL, BLACK, GLASS, IRON } from './shape.js';

const near = () => level() === 0, mid = () => level() < 2, KEEL = '#5e2620', ORANGE = '#d9703a', WHITE = '#f1ede2';
const mirror = (half, r) => round([...half, ...[...half].reverse().map(([x, z]) => [-x, z])], r);
const LINE = [[0, 0.5], [0.09, 0.455], [0.2, 0.38], [0.33, 0.26], [0.45, 0.1], [0.5, -0.08], [0.49, -0.3], [0.44, -0.46], [0.36, -0.5]], ROUGH = [[0, 0.5], [0.2, 0.38], [0.45, 0.1], [0.5, -0.1], [0.42, -0.5]];
// Trup: obrys paluby zužovaný ke kýlu, příď zvednutá o sheer, nízká obruba a paluba
function hull(b, L, W, H, { body, deck, sheer = 0.35, stripe = 0.3 }) {
  let R = ROUGH; if (mid()) { const c = new THREE.CatmullRomCurve3(LINE.slice(0, -1).map(([x, z]) => V(x, 0, z)), false, 'centripetal'), n = near() ? 18 : 9; R = [...Array.from({ length: n + 1 }, (_, i) => { const p = c.getPoint(i / n); return [p.x, p.z]; }), LINE.at(-1)]; }
  const up = (z) => sheer * Math.max(0, (z / L) * 2) ** 2, plan = [...R, ...R.slice(1).reverse().map(([x, z]) => [-x, z])].map(([x, z]) => [x * W, z * L]), warp = (v) => { if (v.y > 0.2) v.y += up(v.z); };
  const rows = near() ? [[-1.1, 0.42, 0.86, KEEL], [-0.45, 0.7, 0.91, KEEL], [0.12, 0.85, 0.955, KEEL], [0.21, 0.875, 0.962, '#1c1d1f'], [H * 0.6, 0.935, 0.982, body], [H - stripe, 0.975, 0.995, body], [H, 1, 1, TEAM], [H + 0.04, 0.99, 0.997, TEAM], [H + 0.04, 0.95, 0.985, TEAM], [H - 0.1, 0.945, 0.983, body]] : [[-1.1, 0.42, 0.86, KEEL], [0.15, 0.86, 0.957, KEEL], [H - stripe, 0.97, 0.995, body], [H + 0.02, 1, 1, TEAM], [H - 0.1, 0.94, 0.983, TEAM]];
  prism(b, plan, rows.map(([y, sx, sz, c]) => [y, 0, 0, c, sx, sz]), body, { warp, cap: deck, crease: 40 });
  // paluba po pruzích, aby kopírovala prohnutí
  b.smooth(30, () => { const q = (i, s) => V(R[i][0] * W * 0.945 * s, H - 0.095 + up(R[i][1] * L * 0.983), R[i][1] * L * 0.983); for (let i = 1; i < R.length; i++) { const A = [q(i - 1, -1), q(i - 1, 1), q(i, 1), q(i, -1)], n = V(0, 1, 0); b.tri([A[0], A[1], A[2]], [n, n, n], deck); b.tri([A[0], A[2], A[3]], [n, n, n], deck); } });
  if (near()) {
    for (const s of [-1, 1]) { const P = R.slice(2, -1).map(([x, z]) => [x * W * 0.965 * s, H + 0.36 + up(z * L), z * L * 0.99]); tube(b, P, 0.016, STEEL, { seg: 4, step: 1 }); tube(b, P.map(([x, y, z]) => [x, y - 0.16, z]), 0.012, STEEL, { seg: 3, step: 1 }); P.forEach(([x, y, z], i) => { if (i % 2 === 0) tube(b, [[x, y - 0.36, z], [x, y, z]], 0.016, STEEL, { seg: 4 }); });
      const z = 0.39 * L; slab(b, [[-0.16, 0.3], [-0.1, -0.04], [0.1, -0.04], [0.16, 0.3]], 0.08, IRON, { r: 0.06, e: 0.025, M: mat(s * W * 0.2, H - 0.32 + up(z) * 0.6, z, 0, -s * 0.5) }); }
    for (const z of [0.36, -0.44]) both((s) => { for (const q of [-0.09, 0.09]) turn(b, [[0.045, 0], [0.045, 0.12], [0.065, 0.14], [0, 0.16]], s * W * 0.14, H - 0.1 + up(z * L), z * L + q, IRON, { seg: 9 }); }); turn(b, [[0.11, 0], [0.09, 0.05], [0.09, 0.12], [0.12, 0.16], [0, 0.18]], 0, H - 0.1 + up(0.33 * L), 0.33 * L, STEEL, { seg: 14 });
  }
}
const DECK = { unie: '#8d9aa6', dynastie: '#6d6650', duna: '#8a6a42', imperium: '#303237' };
// Nástavba: půdorys zúžený dopředu, levels jako u prism, okna = barevný pás
const house = (b, w, l, y, z, levels, color, { r = 0.18, nose = 0.7, cap, crease = 30, tail = 0.94 } = {}) => prism(b, mirror([[(w / 2) * nose, l / 2], [w / 2, l * 0.26], [w / 2, -l * 0.4], [(w / 2) * tail, -l / 2]], r), levels, color, { M: mat(0, y, z), cap, crease });
function mast(b, x, y, z, h, c, big) {
  if (level() > 2) return; if (!near()) { turn(b, [[0.09, 0], [0.05, h], [0, h]], x, y, z, c); return; }
  tube(b, [[x, y, z], [x, y + h, z]], [0.07, 0.035], c); both((s) => tube(b, [[x + s * 0.22, y, z - 0.28], [x, y + h * 0.72, z]], 0.028, c, { seg: 5 })); for (const k of [0.42, 0.66]) { tube(b, [[x - 0.42 + k * 0.3, y + h * k, z], [x + 0.42 - k * 0.3, y + h * k, z]], 0.022, c, { seg: 5 }); both((s) => turn(b, [[0.035, 0], [0.035, 0.1], [0, 0.12]], x + s * (0.4 - k * 0.3), y + h * k, z, STEEL, { seg: 7 })); }
  b.moving([3, x, z, 2.2], () => { const k = big ? 1.35 : 1; slab(b, [[z + 0.12, y + h * 0.8], [z + 0.05, y + h * 0.86], [z + 0.05, y + h * 0.96], [z + 0.12, y + h * 1.02], [z + 0.08, y + h * 1.03], [z, y + h * 0.97], [z, y + h * 0.85], [z + 0.08, y + h * 0.79]], 0.8 * k, STEEL, { x, r: 0.02, e: 0.015 }); turn(b, [[0.07, 0], [0.07, 0.1], [0, 0.12]], x, y + h * 0.84, z, IRON, { seg: 10 }); }); turn(b, [[0.05, 0], [0.05, 0.05], [0, 0.08]], x, y + h * 1.04, z, '#ff5a3c', { seg: 9 });
}
const buoy = (b, x, y, z) => { if (near()) turn(b, [[0.19, -0.045], [0.245, 0], [0.19, 0.045], [0.14, 0], [0.19, -0.045]], x, y, z, ORANGE, { axis: 'x', seg: 18, crease: 80 }); };
const port = (b, s, x, y, z, r = 0.09, rz = 0) => { if (near()) turn(b, [[r * 1.35, 0], [r * 1.35, 0.025], [r, 0.035], [r * 0.95, 0.015, GLASS], [0, 0.02, GLASS]], s * x, y, z, STEEL, { axis: 'x', ry: s > 0 ? 0 : Math.PI, rz, seg: 14 }); };
const funnel = (b, x, y, z, r, len, c, band, rake = 0.12) => turn(b, near() ? [[r * 1.1, 0], [r, 0.12], [r * 0.95, len * 0.68], [r * 1.02, len * 0.7, band], [r * 1.02, len * 0.88, band], [r * 0.95, len * 0.9], [r * 0.98, len], [r * 0.8, len], [r * 0.74, len * 0.8, BLACK], [0, len * 0.8, BLACK]] : [[r, 0], [r, len * 0.7], [r, len, band], [0, len, BLACK]], x, y, z, c, { seg: 20, sz: 1.3, rx: -rake });
// Člun s nafukovacími boky na jeřábku
const dinghy = (b, s, x, y, z, c = ORANGE) => { if (!mid()) return; loft(b, [[-0.62, 0.16, 0.08, 0.1, 2.4, 0], [-0.5, 0.23, 0.1, 0.16, 2.6, 0], [0.25, 0.23, 0.1, 0.17, 2.6, 0], [0.66, 0.04, 0.12, 0.02, 2, 0.04]], c, { M: mat(s * x, y, z) }); if (near()) for (const q of [-0.35, 0.3]) tube(b, [[s * (x - 0.24), y - 0.2, z + q], [s * (x - 0.22), y + 0.24, z + q], [s * x, y + 0.34, z + q], [s * x, y + 0.08, z + q]], 0.026, STEEL, { seg: 5 }); };
// Dělová věž: šikmý pancíř s hlavněmi
function turret(t, st, w, l, h, guns, len, r, { pitch = 0.1, tip = st.metal, glow } = {}) {
  turn(t, near() ? [[w * 0.52, -0.1], [w * 0.52, 0.12], [w * 0.47, 0.2], [w * 0.42, 0.3]] : [[w * 0.52, -0.06], [w * 0.45, 0.28]], 0, 0, 0, st.dark, { seg: 28 });
  const P = [[w * 0.36, -l * 0.55], [w * 0.5, -l * 0.36], [w * 0.5, l * 0.16], [w * 0.36, l * 0.5]]; prism(t, mirror(P, w * 0.1), near() ? [[0.24, w * 0.05], [0.24 + h * 0.14, 0], [0.24 + h * 0.62, w * 0.03], [0.24 + h * 0.74, w * 0.055], [0.24 + h * 0.96, w * 0.14], [0.24 + h, w * 0.18]] : [[0.24, 0], [0.24 + h * 0.65, w * 0.03], [0.24 + h, w * 0.16]], st.body);
  prism(t, mirror(P.map(([x, z]) => [x * 0.6, z * 0.62 - l * 0.04]), w * 0.07), [[0.2 + h, 0], [0.29 + h, 0.01], [0.32 + h, 0.05]], TEAM);
  for (const x of guns) { const y = 0.24 + h * 0.5, M = mat(x, y, l * 0.3, -pitch); if (mid()) loft(t, [[0, r * 1.9, r * 1.9, r * 1.7, 3.4, 0], [l * 0.22, r * 1.7, r * 1.7, r * 1.6, 3, 0], [l * 0.3, r * 1.25, r * 1.25, r * 1.25, 2.2, 0]], st.dark, { M }); gun(t, x, y + Math.sin(pitch) * l * 0.2, l * 0.5, len, r * 0.72, st.dark, { rx: -pitch, sleeve: st.dark, brake: 'muzzle', tip, evac: 0.42 }); }
  if (glow) slab(t, [[l * 0.42, 0.24 + h * 0.7], [l * 0.47, 0.24 + h * 0.72], [l * 0.42, 0.24 + h * 0.86], [l * 0.36, 0.24 + h * 0.88]], w * 0.52, glow, { r: 0.02, e: 0.03 });
  if (near()) { cupola(t, w * 0.22, 0.24 + h, -l * 0.3, w * 0.11, st.dark); both((s) => { turn(t, [[w * 0.055, 0], [w * 0.055, 0.1], [w * 0.04, 0.12], [0, 0.1, GLASS]], s * w * 0.49, 0.24 + h * 0.62, -l * 0.1, IRON, { axis: 'x', ry: s > 0 ? 0 : Math.PI, seg: 12 }); if (w > 1.2) smokes(t, s * w * 0.44, 0.24 + h * 0.55, l * 0.2, s); }); tube(t, [[-w * 0.3, 0.24 + h * 0.5, -l * 0.56], [-w * 0.3, 0.24 + h * 0.5, -l * 0.66], [w * 0.3, 0.24 + h * 0.5, -l * 0.66], [w * 0.3, 0.24 + h * 0.5, -l * 0.56]], 0.03, STEEL, { seg: 5 }); }
}

for (const f of Object.keys(LOOK)) {
  const st = LOOK[f], deck = DECK[f];
  // Hlídkový člun: nízký rychlý trup, kabina a dvojité dělo na přídi
  MODELS['clun_' + f] = () => {
    const h = new Builder(), t = new Builder(), H = 0.8; hull(h, 6.8, 2.1, H, { body: st.body, deck, sheer: 0.45, stripe: 0.24 });
    house(h, 1.4, 2.1, H - 0.1, -0.3, near() ? [[0, 0], [0.36, 0.02], [0.42, 0.05, -0.02], [0.68, 0.17, -0.08, GLASS], [0.72, 0.17, -0.09], [0.76, 0.1, -0.1, TEAM], [0.84, 0.12, -0.1, TEAM], [0.87, 0.18, -0.1, TEAM]] : [[0, 0], [0.4, 0.04], [0.7, 0.17, -0.08, GLASS], [0.86, 0.14, -0.1, TEAM]], st.body, { cap: TEAM, nose: 0.62 });
    pad(h, 1.2, 0.34, 1.05, 0, H + 0.05, -2.25, st.dark, { r: 0.14, tx: 0.9 }); mast(h, 0, H + 0.75, -0.75, 1.4, st.metal); if (mid()) both((s) => turn(h, [[0.13, 0], [0.13, 0.34], [0.1, 0.36], [0.09, 0.2, BLACK], [0, 0.2, BLACK]], s * 0.5, 0.42, -3.28, IRON, { axis: 'z', rx: Math.PI, seg: 14 }));
    if (near()) { both((s) => { lampy(h, s * 0.36, H + 0.86, 0.1, 0.08); buoy(h, s * 0.73, H + 0.16, -0.55); for (let i = 0; i < 2; i++) drum(h, s * 0.75, H + 0.08, -1.75 - i * 0.42, 0.14, 0.4, '#5b6148', 'z'); pad(h, 0.3, 0.26, 0.46, s * 0.62, H + 0.02, 0.98, '#6d6650', { r: 0.05 }); }); hatch(h, 0, H - 0.08, 1.05, 0.16); grille(h, 0, H + 0.24, -2.25, 0.8, 0.6, 5); antenna(h, 0.4, H + 0.76, -0.95, 1.4); tube(h, [[0, 0.95, -3.2], [0, 1.65, -3.35]], 0.02, STEEL, { seg: 5 }); slab(h, [[-3.36, 1.4], [-3.38, 1.64], [-3.72, 1.6], [-3.7, 1.38]], 0.02, TEAM, { r: 0.03, e: 0.005 }); }
    if (f === 'unie') both((s) => slab(h, [[-2.35, H], [-3.05, H + 0.78], [-2.8, H + 0.82], [-1.7, H]], 0.07, TEAM, { r: 0.08, e: 0.03, M: mat(s * 0.82, 0, 0, 0, 0, -s * 0.2) }));
    if (f === 'dynastie') { both((s) => tube(h, [[s * 0.5, H + 0.62, 0.35], [s * 0.72, H + 0.72, 0.5], [s * 0.8, H + 0.98, 0.52]], [0.06, 0.05, 0.008], st.metal)); slab(h, [[0.3, H + 0.56], [0.34, H + 0.66], [0.46, H + 0.64], [0.44, H + 0.54]], 0.95, st.metal, { r: 0.03, e: 0.03 }); }
    if (f === 'duna' && mid()) { loft(h, [[-3.0, 0.84, 0.03, 0.02, 2, H + 0.82], [-2.3, 0.86, 0.12, -0.05, 2, H + 0.82], [-1.4, 0.8, 0.06, 0.0, 2, H + 0.84]], '#d2b48a', { crease: 80 }); if (near()) both((s) => { for (const z of [-2.95, -1.45]) tube(h, [[s * 0.76, H - 0.1, z], [s * 0.76, H + 0.84, z]], 0.03, st.dark, { seg: 5 }); }); }
    if (f === 'imperium') both((s) => slab(h, [[-1.5, H - 0.12], [-1.4, H + 0.34], [1.0, H + 0.4], [1.5, H + 0.05], [1.3, H - 0.12]], 0.13, st.metal, { r: 0.08, e: 0.04, M: mat(s * 0.96, 0, 0, 0, s * -0.02, s * 0.14) }));
    turret(t, st, 0.86, 0.9, 0.42, [-0.13, 0.13], 1.15, 0.055, { pitch: 0.02, tip: IRON });
    return { hull: h, turret: t, at: [0, H + 0.02, 1.75], muzzle: [0, 0.5, 1.5], sea: true };
  };
}

// Přikoupený kulomet křižníku Unie: otočná věžička s dvojicí rotačních kulometů a radarem
const deckGun = () => {
  const b = new Builder(), W = LOOK.unie.body, D = LOOK.unie.dark; turn(b, [[0.5, -0.06], [0.48, 0.1], [0.36, 0.16], [0.34, 0.3]], 0, 0, 0, D, { seg: 20 }); slab(b, [[-0.5, 0.2], [-0.46, 0.74], [-0.3, 0.84], [0.1, 0.84], [0.4, 0.6], [0.44, 0.2]], 0.62, W, { r: 0.07, e: 0.06 });
  both((s) => { slab(b, [[-0.36, 0.28], [-0.34, 0.62], [0.24, 0.62], [0.32, 0.28]], 0.07, TEAM, { x: s * 0.34, r: 0.05, e: 0.03 }); turn(b, [[0.09, 0], [0.09, 0.5], [0.065, 0.53], [0.065, 1.1], [0.09, 1.12], [0.09, 1.28], [0, 1.27, BLACK]], s * 0.17, 0.42, 0.34, IRON, { axis: 'z', seg: 12 }); });
  turn(b, near() ? [[0.2, 0], [0.2, 0.2], [0.15, 0.32], [0, 0.38]] : [[0.2, 0], [0.18, 0.24], [0, 0.36]], 0, 0.82, -0.12, WHITE, { seg: 16 }); if (near()) pad(b, 0.16, 0.14, 0.05, 0, 0.7, 0.3, GLASS, { r: 0.03, e: 0.02 }); return b;
};

// Raketový křižník Unie: hladké šikmé stěny a odpalovací šachty
MODELS.lod_unie = () => {
  const st = LOOK.unie, h = new Builder(), t = new Builder(), H = 1.25, W = st.body; hull(h, 11.6, 2.9, H, { body: W, deck: DECK.unie, sheer: 0.5 });
  house(h, 2.45, 4.0, H - 0.12, -0.4, near() ? [[0, 0], [0.5, 0.06], [0.98, 0.26], [1.02, 0.28], [1.22, 0.38, -0.05, GLASS], [1.27, 0.38, -0.05], [1.32, 0.33, -0.06], [1.42, 0.36, -0.06], [1.46, 0.44, -0.06]] : [[0, 0], [1.0, 0.27], [1.24, 0.38, -0.05, GLASS], [1.44, 0.4, -0.06]], W, { nose: 0.55, r: 0.14 }); house(h, 1.1, 2.0, H + 1.32, -0.75, [[0, 0], [0.06, 0.01], [0.09, 0.05]], TEAM, { r: 0.12 });
  prism(h, mirror([[0.2, 0.66], [0.56, 0.3], [0.56, -0.4], [0.24, -0.66]], 0.08), near() ? [[0, 0], [0.42, 0.1], [0.46, 0.12], [1.02, 0.25, 0, GLASS], [1.06, 0.26], [1.5, 0.36]] : [[0, 0], [0.45, 0.11], [1.02, 0.25, 0, GLASS], [1.5, 0.36]], W, { M: mat(0, H + 1.34, -0.7) }); mast(h, 0, H + 2.8, -0.7, 1.2, st.metal, true);
  house(h, 1.9, 1.7, H - 0.12, -3.1, [[0, 0], [0.6, 0.08], [0.88, 0.2], [0.93, 0.26]], W, { nose: 0.9, r: 0.14 }); turn(h, [[0.34, 0], [0.34, 0.24], [0.3, 0.28], [0.27, 0.14, BLACK], [0, 0.14, BLACK]], 0, H + 0.8, -2.75, st.dark, { seg: 18, sz: 1.3 });
  turn(h, [[1.0, 0], [1.0, 0.03], [0.84, 0.035], [0.84, 0.04, TEAM], [0.72, 0.045, TEAM], [0, 0.045, '#4a4f55']], 0, H - 0.09, -4.75, '#4a4f55', { seg: 30, crease: 20 }); pad(h, 0.13, 0.03, 0.7, -0.22, H - 0.03, -4.75, WHITE, { r: 0.02 }); pad(h, 0.13, 0.03, 0.7, 0.22, H - 0.03, -4.75, WHITE, { r: 0.02 }); pad(h, 0.4, 0.03, 0.13, 0, H - 0.03, -4.75, WHITE, { r: 0.02 });
  if (mid()) for (let i = 0; i < 3; i++) both((s) => { const y = H - 0.04 + 0.5 * ((3.55 + i * 0.46) / 5.8) ** 2; pad(h, 0.44, 0.1, 0.36, s * 0.27, y, 3.55 + i * 0.46, st.dark, { r: 0.06 }); if (near()) pad(h, 0.34, 0.05, 0.27, s * 0.27, y + 0.06, 3.55 + i * 0.46, st.metal, { r: 0.05 }); });
  if (near()) { both((s) => { for (let i = 0; i < 5; i++) port(h, s, 1.13, H + 0.42, 0.45 - i * 0.55, 0.075, s * 0.12); for (const z of [-0.4]) { turn(h, [[0.3, 0], [0.34, 0.05], [0.3, 0.1], [0, 0.14]], s * 0.62, H + 1.72, z - 0.2, WHITE, { axis: 'x', ry: s > 0 ? 0 : Math.PI, rz: s * 0.2, seg: 18 }); } lampy(h, s * 0.42, H + 1.42, 1.0, 0.09); pad(h, 0.3, 0.3, 0.5, s * 0.6, H + 0.02, -3.98, W, { r: 0.06 }); buoy(h, s * 1.2, H + 0.18, 1.0); slab(h, [[-5.55, 0.7], [-5.6, 1.05], [-5.75, 1.05], [-5.72, 0.7]], 0.5, st.dark, { x: s * 0.5, r: 0.05, e: 0.03 }); }); antenna(h, 0.5, H + 1.3, -2.0, 2); antenna(h, -0.5, H + 1.3, -2.0, 1.6); grille(h, 0, H + 0.83, -3.45, 0.8, 0.36, 4); }
  both((s) => dinghy(h, s, 1.18, H + 0.24, -2.15));
  turn(t, [[0.72, -0.06], [0.72, 0.14], [0.6, 0.24], [0.5, 0.34]], 0, 0, 0, st.dark, { seg: 26 }); both((s) => slab(t, [[-0.4, 0.2], [-0.3, 0.75], [0.12, 0.8], [0.3, 0.2]], 0.13, W, { x: s * 0.84, r: 0.09, e: 0.05 })); const M = mat(0, 0.74, 0, -0.22);
  loft(t, [[-0.82, 0.6, 0.3, 0.3, 4.5, 0], [-0.72, 0.72, 0.38, 0.38, 5, 0], [0.72, 0.72, 0.38, 0.38, 5, 0], [0.8, 0.68, 0.34, 0.34, 5, 0]], W, { M, sub: 1 }); loft(t, [[-0.62, 0.56, 0.07, 0.05, 4, 0.38], [0.6, 0.56, 0.07, 0.05, 4, 0.38]], TEAM, { M, sub: 1 });
  if (mid()) both((s) => { for (const x of [-0.16, 0.16]) for (const y of [-0.17, 0.17]) turn(t, [[0.135, 0.78], [0.135, 0.86], [0.11, 0.86], [0.105, 0.8, BLACK], [0.08, 0.81, WHITE], [0, 0.86, WHITE]], s * 0.35 + x, y, 0, st.dark, { axis: 'z', M, seg: 14 }); }); else loft(t, [[0.8, 0.6, 0.28, 0.28, 4, 0], [0.84, 0.6, 0.28, 0.28, 4, 0]], WHITE, { M, sub: 1 });
  return { hull: h, turret: t, at: [0, H + 0.02, 2.4], muzzle: [0, 1.0, 1.0], sea: true, top: deckGun(), topAt: [0, H + 0.8, -3.42] };
};
// Bitevní loď Dynastie: dvě dělové věže a vysoká nástavba s prohnutou střechou
MODELS.lod_dynastie = () => {
  const st = LOOK.dynastie, h = new Builder(), t = new Builder(), H = 1.35, G = st.body, A = st.metal; hull(h, 12.6, 3.3, H, { body: G, deck: DECK.dynastie, sheer: 0.55 });
  house(h, 2.6, 4.7, H - 0.12, -0.6, [[0, 0], [0.66, 0.04], [0.76, 0.06], [0.8, 0.02, 0, A], [0.86, 0.02, 0, A], [0.88, 0.08, 0, A]], G, { r: 0.24, cap: DECK.dynastie }); house(h, 1.95, 2.1, H + 0.76, 0.45, near() ? [[0, 0], [0.56, 0.05], [0.62, 0.06], [0.84, 0.09, 0, GLASS], [0.9, 0.09]] : [[0, 0], [0.6, 0.06], [0.84, 0.09, 0, GLASS], [0.9, 0.09]], G, { nose: 0.6, r: 0.2 });
  // dvě prohnuté střechy
  const edge = (a, c) => { const n = near() ? 8 : mid() ? 4 : 1, P = []; for (const [x, z, u, q] of [[-a, -c, a, -c], [a, -c, a, c], [a, c, -a, c], [-a, c, -a, -c]]) for (let i = 0; i < n; i++) P.push([x + ((u - x) * i) / n, z + ((q - z) * i) / n]); return P; };
  const roof = (w, y, k) => prism(h, edge(w, w * 0.9), [[0, 0.05], [0.02, 0], [0.07, 0, 0, A], [0.12, w * 0.28], [0.22, w * 0.52], [0.4 * k, w * 0.78]], TEAM, { M: mat(0, y, 0.42), crease: 48, warp: (v) => { const c = Math.min(1, Math.abs(v.x) / w) * Math.min(1, Math.abs(v.z) / (w * 0.9)); v.y += c ** 4 * 0.3; } });
  roof(1.22, H + 1.66, 0.8); house(h, 1.4, 1.35, H + 1.8, 0.42, [[0, 0], [0.24, 0.02], [0.3, 0.03], [0.5, 0.05, 0, st.glow], [0.58, 0.05]], G, { nose: 0.9, r: 0.12 }); roof(1.05, H + 2.36, 1.25); mast(h, 0, H + 2.8, 0.42, 1.4, st.dark, true);
  for (const z of [-0.95, -2.0]) funnel(h, 0, H + 0.7, z, 0.36, 1.55, st.dark, TEAM);
  if (mid()) { turn(h, [[0.92, 0], [0.92, 0.16], [0.8, 0.26]], 0, H - 0.1, -4.25, st.dark, { seg: 26 }); prism(h, mirror([[0.5, 0.62], [0.78, 0.3], [0.78, -0.36], [0.5, -0.74]], 0.16), [[0.18, 0.04], [0.28, 0], [0.62, 0.06], [0.82, 0.24]], G, { M: mat(0, H - 0.08, -4.25) }); prism(h, mirror([[0.28, 0.3], [0.42, 0.1], [0.42, -0.24], [0.28, -0.4]], 0.1), [[0.8, 0], [0.88, 0.02]], TEAM, { M: mat(0, H - 0.08, -4.25) }); } else pad(h, 1.5, 0.75, 1.4, 0, H + 0.28, -4.25, G); both((s) => gun(h, s * 0.34, H + 0.36, -4.8, 1.7, 0.1, st.dark, { rx: Math.PI + 0.12, sleeve: st.dark, brake: 'muzzle', tip: A }));
  if (near()) { both((s) => { for (let i = 0; i < 6; i++) port(h, s, 1.27, H + 0.28, 1.0 - i * 0.62, 0.085); for (const z of [0.55, -2.3]) { turn(h, [[0.3, -0.12], [0.3, 0.1], [0.22, 0.22], [0, 0.28]], s * 1.02, H + 0.88, z, G, { seg: 16 }); gun(h, s * 1.2, H + 0.96, z, 0.85, 0.045, st.dark, { sleeve: A, rx: 0 }); } lampy(h, s * 0.6, H + 1.72, 1.62, 0.09); tube(h, [[s * 0.8, 0.95, 5.5], [s * 0.95, 1.2, 5.3]], 0.03, A); buoy(h, s * 1.0, H + 1.05, 0.9); tube(h, [[s * 1.12, H + 0.86, -2.8], [s * 1.12, H + 1.2, -2.8], [s * 1.12, H + 1.2, -0.4]], 0.018, STEEL, { seg: 4 }); }); hatch(h, 0, H + 0.2, 4.75, 0.2); antenna(h, 0.6, H + 1.7, -0.5, 2.2); turn(h, [[0.09, 0], [0.13, 0.08], [0.05, 0.2], [0.07, 0.26], [0, 0.34]], 0, H + 2.82, 0.42, A, { seg: 12 }); }
  // zlatá hlava draka na přídi
  if (mid()) { tube(h, [[0, 1.4, 5.7], [0, 1.95, 6.3], [0, 2.4, 6.35], [0, 2.6, 6.6]], [0.24, 0.2, 0.17, 0.12], A, { seg: near() ? 12 : 6 }); loft(h, [[-0.12, 0.14, 0.12, 0.1, 2.4, 0], [0.1, 0.17, 0.14, 0.12, 2.4, 0], [0.42, 0.1, 0.05, 0.08, 2.4, -0.04], [0.5, 0.05, 0.03, 0.04, 2, -0.05]], A, { M: mat(0, 2.6, 6.5) }); if (near()) both((s) => { tube(h, [[s * 0.1, 2.7, 6.48], [s * 0.2, 2.9, 6.3], [s * 0.18, 3.05, 6.1]], [0.05, 0.035, 0.006], A); turn(h, [[0.035, 0], [0, 0.03]], s * 0.14, 2.65, 6.72, '#ff3b30', { axis: 'x', ry: s > 0 ? 0 : Math.PI, seg: 8 }); }); }
  both((s) => dinghy(h, s, 1.05, H + 1.05, -1.35, '#8a7c58'));
  turret(t, st, 2.15, 2.1, 0.88, [-0.55, 0, 0.55], 2.35, 0.17, { pitch: 0.12 });
  return { hull: h, turret: t, at: [0, H + 0.06, 3.1], muzzle: [0, 1.1, 3.5], sea: true };
};
// Raketový člun Duny: nízká rychlá loď se dvěma velkými raketnicemi
MODELS.lod_duna = () => {
  const st = LOOK.duna, h = new Builder(), t = new Builder(), H = 0.95, O = st.body; hull(h, 9.0, 2.5, H, { body: O, deck: DECK.duna, sheer: 0.55, stripe: 0.28 });
  loft(h, [[-0.05, 0.6, 0.5, 0.3, 3.2, H + 0.3], [0.1, 0.76, 0.66, 0.4, 3.4, H + 0.3], [1.1, 0.74, 0.64, 0.4, 3.2, H + 0.3], [1.55, 0.64, 0.42, 0.4, 3, H + 0.3], [2.05, 0.46, 0.06, 0.4, 2.8, H + 0.25], [2.3, 0.28, -0.05, 0.3, 2.4, H + 0.2]], (z, c, s) => (z > 1.2 && z < 2.05 && c > 0.2 ? GLASS : c > 0.7 ? TEAM : Math.abs(s) > 0.8 && c > 0.05 && z > 0.4 && z < 1.3 ? GLASS : O)); mast(h, 0, H + 0.92, 0.45, 1.35, st.metal);
  both((s) => { loft(h, [[-4.55, 0.26, 0.26, 0.26, 2, 0], [-4.3, 0.31, 0.31, 0.31, 2, 0], [-2.9, 0.31, 0.31, 0.31, 2, 0], [-2.55, 0.22, 0.22, 0.26, 2.2, 0]], st.metal, { M: mat(s * 0.72, H + 0.18, 0) }); if (mid()) turn(h, [[0.25, 0], [0.27, 0.18], [0.23, 0.2], [0.18, 0.0, BLACK], [0, 0.02, BLACK]], s * 0.72, H + 0.18, -4.52, IRON, { axis: 'z', rx: Math.PI, seg: 18 });
    if (near()) { for (const z of [-3.2, -4.0]) turn(h, [[0.32, -0.04], [0.345, 0], [0.32, 0.04]], s * 0.72, H + 0.18, z, st.dark, { axis: 'z', seg: 20 }); for (const z of [-1.95, -3.3]) tube(h, [[s * 0.82, H - 0.1, z], [s * 0.82, H + 1.1, z]], 0.035, st.dark, { seg: 6 }); pad(h, 0.4, 0.36, 0.5, s * 0.86, H + 0.08, -0.2, '#6b5a3a', { r: 0.06 }); lampy(h, s * 0.36, H + 0.98, 1.1, 0.09); drum(h, s * 0.86, H + 0.08, 2.0, 0.2, 0.5, '#7a5426', 'z'); buoy(h, s * 0.8, H + 0.34, 0.3); tube(h, [[s * 0.5, H + 0.9, 0.0], [s * 0.7, H + 1.05, -1.9]], 0.012, IRON, { seg: 3 }); } });
  if (mid()) loft(h, [[-3.35, 0.9, 0.03, 0.02, 2, H + 1.08], [-2.7, 0.95, 0.16, -0.08, 2, H + 1.08], [-1.9, 0.88, 0.04, 0.0, 2, H + 1.1]], '#d2b48a', { crease: 80 }); if (near()) { antenna(h, -0.4, H + 0.9, 0.3, 2); hatch(h, 0, H + 0.06, 3.0, 0.18); }
  turn(t, [[0.62, -0.06], [0.62, 0.12], [0.5, 0.24], [0.3, 0.4]], 0, 0, 0, st.dark, { seg: 24 }); slab(t, [[-0.6, 0.22], [-0.5, 0.75], [0.2, 0.9], [0.55, 0.3]], 0.34, st.metal, { r: 0.1, e: 0.05 });
  both((s) => { const M = mat(s * 0.52, 0.74, 0.05, -0.24); loft(t, [[-1.22, 0.2, 0.22, 0.22, 3.4, 0], [-1.08, 0.31, 0.33, 0.33, 4, 0], [1.02, 0.31, 0.33, 0.33, 4, 0], [1.16, 0.28, 0.3, 0.3, 4, 0]], TEAM, { M, sub: 1 }); if (mid()) { turn(t, [[0.24, 1.12], [0.24, 1.2], [0.21, 1.2], [0.2, 1.1, BLACK], [0.15, 1.12, BLACK], [0.13, 1.2, st.glow], [0, 1.42, st.glow]], 0, 0, 0, st.dark, { axis: 'z', M, seg: 18 }); for (const z of [-0.7, 0, 0.7]) loft(t, [[z - 0.05, 0.33, 0.35, 0.35, 4, 0], [z + 0.05, 0.33, 0.35, 0.35, 4, 0]], st.metal, { M, sub: 1 }); } });
  return { hull: h, turret: t, at: [0, H, -1.15], muzzle: [0.5, 1.0, 1.4], sea: true };
};
// Obrněná loď Impéria: těžký trup s klounem na přídi a dvojicí obřích děl
MODELS.lod_imperium = () => {
  const st = LOOK.imperium, h = new Builder(), t = new Builder(), H = 1.5, S = st.body, P = '#5d6168'; hull(h, 12.8, 3.8, H, { body: S, deck: DECK.imperium, sheer: 0.25, stripe: 0.22 });
  slab(h, [[5.4, -0.3], [5.7, 1.5], [6.2, 1.55], [6.5, 0.9], [7.3, 0.25], [7.1, 0.0], [6.2, -0.5]], 0.62, st.dark, { r: 0.18, e: 0.16, top: 0.3 });
  both((s) => { if (mid()) { const n = near() ? 6 : 3, L = 6.0; for (let i = 0; i < n; i++) { const z = -4.6 + (i * L) / n; slab(h, [[z + 0.03, H - 0.85], [z + 0.03, H + 0.1], [z + L / n - 0.03, H + 0.1], [z + L / n - 0.03, H - 0.85]], 0.16, P, { r: 0.08, e: 0.05, M: mat(s * 1.69, 0, 0, 0, 0, -s * 0.12) }); } } });
  house(h, 3.0, 5.0, H - 0.12, -1.3, [[0, 0], [0.9, 0.08], [1.02, 0.14], [1.2, 0.3], [1.25, 0.36]], S, { nose: 0.72, r: 0.24 }); house(h, 2.0, 2.4, H + 1.1, -0.6, near() ? [[0, 0], [0.55, 0.08], [0.6, 0.02, 0.02], [0.66, 0.02, 0.02], [0.72, 0.12], [0.86, 0.15, 0, st.glow], [0.92, 0.15], [1.2, 0.3], [1.26, 0.36]] : [[0, 0], [0.7, 0.1], [0.86, 0.15, 0, st.glow], [1.26, 0.34]], S, { nose: 0.6, r: 0.16 }); house(h, 1.15, 1.4, H + 2.34, -0.65, [[0, 0], [0.07, 0.01], [0.1, 0.05]], TEAM, { r: 0.12 }); mast(h, 0, H + 2.4, -0.95, 1.15, st.metal, true);
  both((s) => funnel(h, s * 0.72, H + 1.0, -2.75, 0.36, 1.75, st.dark, TEAM));
  if (near()) { both((s) => { for (const z of [0.5, -3.1]) { turn(h, [[0.4, 0], [0.4, 0.14], [0.36, 0.3], [0.22, 0.42], [0, 0.46]], s * 1.52, H - 0.1, z, P, { seg: 18 }); gun(h, s * 1.6, H + 0.14, z + 0.28, 1.0, 0.065, st.dark, { sleeve: P, rx: -0.06, brake: 'muzzle', tip: IRON }); } lampy(h, s * 0.62, H + 1.24, 1.05, 0.13); for (let i = 0; i < 5; i++) port(h, s, 1.43, H + 0.45, 0.15 - i * 0.62, 0.08, s * 0.08); tube(h, [[s * 0.72, H + 1.2, -2.25], [s * 0.72, H + 1.5, -1.95], [s * 0.72, H + 1.4, -1.6]], 0.1, st.dark); hatch(h, s * 0.6, H - 0.1, -4.7, 0.28); for (const z of [-0.2, 0.25]) turn(h, [[0.06, 0], [0.06, 0.04], [0, 0.06]], s * 0.94, H + 1.45, z - 0.8, STEEL, { axis: 'x', ry: s > 0 ? 0 : Math.PI, seg: 8 }); drum(h, s * 0.85, H + 0.1, -5.6, 0.26, 0.9, P); }); grille(h, 0, H + 1.15, -3.3, 0.6, 0.5, 5); antenna(h, 0.6, H + 2.3, -1.3, 2.2); antenna(h, -0.6, H + 2.3, -1.3, 1.7); }
  turret(t, st, 2.6, 2.4, 1.1, [-0.55, 0.55], 2.55, 0.27, { pitch: 0.1, glow: st.glow });
  return { hull: h, turret: t, at: [0, H + 0.05, 3.0], muzzle: [0, 1.15, 3.7], sea: true };
};
