// Druhá úroveň obrany: každá stavba se po vylepšení promění, aby bylo na první pohled vidět, že je silnější.
import { Builder, F, level, antenna } from './models.js';
import { TEAM, pad, round, tube, gun, drum, lampy, STEEL, BLACK, IRON } from './shape.js';
import { both, near, mid, rect, ngon, hoop, mat, prism, turn, slab } from './parts.js';
import { SPECIAL } from './specials.js';
import { pillar, boxes } from './base-unie.js';
import { roof, lantern } from './base-dynastie.js';
import { mound, cap, pit, crew } from './base-duna.js';
import { cut, spike, slit, rib } from './base-imperium.js';

const L = '#7fdcff', head = () => new Builder(1 / 6), ring = (n, r, fn, a0 = 0) => { for (let i = 0; i < n; i++) { const a = a0 + (i / n) * 6.2832; fn(Math.sin(a) * r, Math.cos(a) * r, a, i); } };

export const LEVEL2 = {
  unie: {
    // Plazmová věž: urychlovač s cívkami a modrým jádrem na betonovém sloupu
    vez(b) {
      const W = '#b3b9b7', W2 = '#8b9496', D = '#394045'; pillar(b, 1.15); hoop(b, 1.22, 0.12, 0.3, 0, 1.75, 0, L);
      ring(4, 1.55, (x, z, a) => { pad(b, 0.8, 1.7, 0.6, x, 1.1, z, W2, { r: 0.08, tx: 0.85, tz: 0.8, M: mat(0, 0, 0, 0, a) }); if (mid()) { pad(b, 0.5, 0.14, 0.66, x, 1.3, z, L, { r: 0.03, e: 0.01, M: mat(0, 0, 0, 0, a) }); tube(b, [[x * 0.95, 1.9, z * 0.95], [x * 0.95, 2.5, z * 0.95], [x * 0.7, 3.0, z * 0.7]], 0.09, D); } }, 0.7854);
      const h = head(); turn(h, [[1.15, 0], [1.15, 0.16], [0.7, 0.26]], 0, 0, 0, D, { seg: 24 });
      both((s) => { slab(h, [[-1.3, 0.1], [-1.35, 0.8], [-0.7, 1.45], [0.35, 1.35], [0.95, 0.7], [0.95, 0.15]], 0.32, W, { x: s * 0.82, r: 0.06, e: 0.05 }); slab(h, [[-1.0, 0.5], [-0.9, 0.85], [0.35, 0.85], [0.6, 0.5]], 0.06, TEAM, { x: s * 1.0, r: 0.04, e: 0.02 }); });
      // jádro a cívky podél hlavně
      turn(h, near() ? [[0, -0.75], [0.34, -0.68], [0.56, -0.4], [0.6, 0], [0.52, 0.36], [0.3, 0.56], [0, 0.6]] : [[0, -0.7], [0.6, 0], [0, 0.6]], 0, 0.72, -0.35, L, { axis: 'z', seg: 20, crease: 80 }); turn(h, [[0.17, 0], [0.15, 2.4], [0.09, 2.4], [0, 2.3, L]], 0, 0.72, 0.15, D, { axis: 'z', seg: 14 });
      for (let i = 0; i < (mid() ? 5 : 2); i++) { const z = 0.42 + i * (mid() ? 0.4 : 1.2), r = 0.42 - i * (mid() ? 0.045 : 0.12); turn(h, [[r * 0.6, 0], [r, 0.03], [r, 0.17], [r * 0.6, 0.2]], 0, 0.72, z, i % 2 ? W2 : STEEL, { axis: 'z', seg: 18 }); if (near() && i < 4) turn(h, [[0.19, 0.2], [0.24, 0.24], [0.24, 0.36], [0.19, 0.4]], 0, 0.72, z, L, { axis: 'z', seg: 14 }); }
      if (mid()) both((s) => tube(h, [[s * 0.66, 1.15, -0.8], [s * 0.45, 1.5, -0.4], [s * 0.2, 1.25, 0.2]], 0.07, D)); if (near()) { pad(h, 0.9, 0.5, 0.5, 0, 0.55, -1.25, D, { r: 0.06 }); for (let i = 0; i < 4; i++) h.box(0.76, 0.05, 0.06, 0, 0.4 + i * 0.11, -1.52, STEEL, F); antenna(h, -0.8, 1.3, -0.8, 1.2); }
      return Object.assign(h, { muz: [0, 0.72, 2.7] });
    },
    // Těžká protiletadlová věž: čtyři skříně raket a velký otočný radar
    protiletadlova(b) {
      const W = '#b3b9b7', W2 = '#8b9496', D = '#394045'; pillar(b, 1.2, true); ring(4, 1.5, (x, z, a) => pad(b, 1.5, 1.9, 0.5, x, 1.25, z, W2, { r: 0.08, tx: 0.8, tz: 0.6, M: mat(0, 0, 0, 0, a) })); if (mid()) ring(4, 1.72, (x, z, a) => pad(b, 0.9, 0.34, 0.12, x, 1.35, z, TEAM, { r: 0.04, M: mat(0, 0, 0, 0, a) }));
      const h = head(); turn(h, [[1.05, 0], [1.05, 0.18], [0.6, 0.3]], 0, 0, 0, D, { seg: 22 }); pad(h, 0.9, 1.7, 1.1, 0, 0.95, -0.15, W, { r: 0.08, tz: 0.8 }); both((s) => { boxes(h, s * 1.05, 0.62, 0.1, 0.95, 0.72, 2.1); boxes(h, s * 1.05, 1.5, -0.1, 0.95, 0.72, 2.1); }); if (mid()) tube(h, [[-1.2, 1.05, -0.1], [1.2, 1.05, -0.1]], 0.15, D);
      h.moving([3, 0, -0.45, 2.2], () => { turn(h, [[0.1, 1.7], [0.08, 2.3]], 0, 0, -0.45, D, { seg: 10 }); pad(h, 2.0, 0.62, 0.12, 0, 2.6, -0.4, W2, { r: 0.1, M: mat(0, 0, 0, 0) }); if (near()) for (let i = 0; i < 6; i++) h.box(0.04, 0.56, 0.05, -0.8 + i * 0.32, 2.6, -0.32, D, F); }); return Object.assign(h, { muz: [0, 1.5, 2.2] });
    },
  },
  dynastie: {
    // Těžká věž: dvě patra, prohnutá střecha s rohy a dvě dlouhá zlatá děla
    vez(b) {
      const S = '#8f8b7c', S2 = '#7b7769', D = '#1d211f', G = '#d9a934', W = '#77806a', L2 = '#ffcf5a'; prism(b, ngon(2.3, 8, 0.39), [[-1.3, 0], [0.5, 0.05], [0.6, 0.22], [1.5, 0.4]], S2, { crease: 10 }); prism(b, ngon(2.15, 8, 0.39), [[1.4, 0.2], [1.62, 0], [1.8, 0], [1.8, 0.4]], TEAM, { crease: 10 }); prism(b, ngon(1.8, 8, 0.39), [[1.7, 0], [2.5, 0.12]], S, { crease: 10 }); prism(b, ngon(2.05, 8, 0.39), [[2.4, 0.35], [2.66, 0], [3.05, 0], [3.05, 0.3], [2.9, 0.3, 0, D]], TEAM, { crease: 10, cap: D });
      if (mid()) { ring(8, 1.8, (x, z, a) => { pad(b, 0.62, 0.46, 0.3, x, 3.22, z, S, { r: 0.04, M: mat(0, 0, 0, 0, a) }); }); ring(8, 2.05, (x, z, a) => { tube(b, [[x * 0.92, 1.68, z * 0.92], [x * 1.14, 1.86, z * 1.14], [x * 1.22, 2.2, z * 1.22]], [0.1, 0.08, 0.02], G, { seg: 5 }); void a; }, 0.39); } if (near()) ring(8, 1.98, (x, z, a) => { pad(b, 0.34, 0.6, 0.12, x, 0.98, z, BLACK, { r: 0.05, M: mat(0, 0, 0, 0, a) }); b.box(0.2, 0.42, 0.14, x, 0.98, z, L2, { ry: a, flat: 1 }); }); turn(b, [[1.05, 2.85], [1.0, 3.38], [0, 3.4]], 0, 0, 0, D, { seg: 18 });
      const h = head(); prism(h, round([[-1.15, -1.4], [1.15, -1.4], [1.3, 0.3], [0.85, 1.15], [-0.85, 1.15], [-1.3, 0.3]], 0.12), near() ? [[0, 0.06], [0.1, 0], [0.75, 0.04], [1.0, 0.2], [1.05, 0.28]] : [[0, 0], [0.75, 0.04], [1.05, 0.28]], W); both((s) => gun(h, s * 0.48, 0.52, 0.95, 2.5, 0.2, D, { sleeve: G, brake: 'muzzle', tip: G, evac: 0.45 }));
      if (mid()) { both((s) => { both((q) => tube(h, [[s * 0.75, 0.95, -0.2 + q * 0.7], [s * 0.7, 1.55, -0.2 + q * 0.65]], 0.08, '#7a3a2a')); pad(h, 0.16, 0.6, 1.2, s * 1.28, 0.45, -0.4, G, { r: 0.05 }); }); } roof(h, 2.7, 2.7, 0.9, 0, 1.5, -0.2, { lift: 0.45, ridge: 0.85 }); if (mid()) turn(h, [[0.1, 0], [0.2, 0.12], [0.05, 0.34], [0, 0.8]], 0, 2.4, -0.2, G, { seg: 10 }); if (near()) both((s) => lampy(h, s * 1.02, 0.86, 0.62, 0.09)); return Object.assign(h, { muz: [0, 0.52, 3.5] });
    },
    // Šestice kanonů pod střechou na sloupcích
    protiletadlova(b) {
      const S = '#8f8b7c', S2 = '#7b7769', D = '#1d211f', G = '#d9a934', W = '#77806a', L2 = '#ffcf5a'; prism(b, rect(4.3, 4.3), [[-1.3, 0], [0.45, 0.05], [0.55, 0.22], [0.95, 0.28]], S2); prism(b, rect(3.2, 3.2), [[0.85, 0], [2.4, 0.25]], S); roof(b, 4.3, 4.3, 0.9, 0, 2.2, 0, { ridge: 0.5, lift: 0.65 }); prism(b, ngon(1.3, 8, 0.39), [[2.85, 0], [3.2, -0.1], [3.38, -0.1]], D); if (mid()) ring(4, 2.75, (x, z) => lantern(b, x, 0.4, z, 0.4), 0.7854);
      if (near()) ring(4, 1.5, (x, z, a) => { pad(b, 0.9, 0.8, 0.14, x, 1.5, z, BLACK, { r: 0.05, M: mat(0, 0, 0, 0, a) }); b.box(0.66, 0.36, 0.2, x, 1.5, z, L2, { ry: a, flat: 1 }); });
      const h = head(); turn(h, [[1.0, 0], [0.95, 0.24], [0.5, 0.32]], 0, 0, 0, D, { seg: 18 }); pad(h, 1.2, 1.1, 1.4, 0, 0.8, -0.2, TEAM, { r: 0.12, tx: 0.8, tz: 0.8 }); both((s) => { for (const y of [0.35, 0.75, 1.15]) gun(h, s * 0.95, y, 0.0, 2.3, 0.115, D, { rx: -0.5, sleeve: G, tip: G, brake: 'muzzle' }); pad(h, 0.5, 1.2, 1.1, s * 0.95, 0.75, -0.1, W, { r: 0.08, M: mat(0, 0, 0, -0.5) }); if (mid()) turn(h, [[0.42, -0.14], [0.42, 0.14], [0, 0.14]], s * 1.25, 0.6, -0.55, G, { axis: 'x', seg: 16, ry: s < 0 ? Math.PI : 0 }); }); roof(h, 1.7, 1.7, 0.7, 0, 1.6, -0.5, { lift: 0.35, ridge: 0.85 }); if (mid()) both((s) => tube(h, [[s * 0.42, 1.2, -0.5], [s * 0.42, 1.62, -0.5]], 0.09, '#7a3a2a')); return Object.assign(h, { muz: [0, 1.75, 1.9] });
    },
  },
  duna: {
    // Opevněný vstup: vyšší navážka, dvě hlavně a boční kulometná hnízda
    vez(b) {
      const B = '#7a5426', K = '#2a2521', T = '#2f9c93', C = '#e0cda4'; mound(b, 1.05, true); if (mid()) { both((s) => { prism(b, round(rect(0.95, 1.15, s * 1.95, 1.0), 0.15), [[-0.8, 0], [1.05, 0.05]], '#c2a27a', { cap: '#b09266' }); pad(b, 0.7, 0.2, 0.2, s * 1.95, 0.78, 1.56, BLACK, { r: 0.03 }); if (near()) turn(b, [[0.045, 0], [0.03, 0.5], [0, 0.5]], s * 1.95, 0.8, 1.55, K, { axis: 'z', seg: 8 }); pad(b, 1.1, 0.14, 1.3, s * 1.95, 1.1, 1.0, B, { r: 0.05 }); tube(b, [[s * 1.7, 1.0, -1.7], [s * 1.75, 3.4, -1.75]], 0.06, B); }); prism(b, [[-1.95, -2.05], [1.95, -2.05], [1.6, -0.95], [-1.6, -0.95]], [[3.3, 0], [3.34, 0]], C, { bottom: true, warp: (v) => { v.y += (v.z + 1.5) * 0.4 - (1 - Math.abs(v.x) / 2) * 0.3; } }); }
      const h = head(); cap(h, 1.2); both((s) => gun(h, s * 0.45, 0.34, 0.75, 2.2, 0.16, K, { sleeve: B, brake: 'muzzle', tip: T, evac: 0.4 })); pad(h, 1.9, 0.72, 0.12, 0, 0.45, 1.0, TEAM, { r: 0.15, M: mat(0, 0, 0, -0.2) }); if (near()) { both((s) => drum(h, s * 0.9, 0.44, -0.6, 0.18, 0.55, B, 'z')); antenna(h, 0.4, 0.55, -0.6, 1.4); } return Object.assign(h, { y: 2.28, muz: [0, 0.34, 3.0] });
    },
    // Větší zákop pod maskovací plachtou: čtyři raketometčíci a raketnice na lafetě
    protiletadlova(b) {
      const B = '#7a5426', C = '#a8925f'; pit(b, 1, true); if (mid()) { const P = [[-1.95, -2.1], [1.95, -2.1], [1.95, -0.55], [-1.95, -0.55]]; prism(b, P, [[3.0, 0], [3.05, 0]], C, { bottom: true, warp: (v) => { v.y += (v.z + 1.3) * 0.3 - Math.cos(v.x * 0.8) * 0.16; } }); both((s) => tube(b, [[s * 1.9, 0.6, -0.6], [s * 1.9, 3.2, -0.6]], 0.08, B)); }
      return crew([[-0.45, 0.72], [0.62, 0.62], [-0.85, -0.5], [0.72, -0.6]]);
    },
  },
  imperium: {
    // Těžká věž: ostnatý bunkr se dvěma děly
    vez(b) {
      const W = '#4b4e54', D = '#303237', K = '#1b1c1f', S = '#7b7f86', R = '#ff3b30', RUST = '#6a4436'; prism(b, cut(4.5, 4.5, 0.9), near() ? [[-1.3, 0], [0.4, 0], [0.6, 0.05, 0, D], [2.6, 0.95], [2.8, 0.7], [3.24, 0.7], [3.38, 0.9]] : [[-1.3, 0], [0.4, 0], [2.6, 0.95], [3.24, 0.7], [3.38, 0.9]], W, { crease: 10, cap: D }); ring(4, 1.7, (x, z, a) => { slit(b, 1.3, x, 1.75, z, a, -0.4); rib(b, x * 1.02, z * 1.02, a, 1.0, 0.75, 1.3, 0.05); }); ring(4, 2.25, (x, z) => { if (mid()) { spike(b, x, 0.3, z, 2.7, 0.34, z * 0.13, -x * 0.13); spike(b, x * 0.78, 3.1, z * 0.78, 1.2, 0.2, z * 0.2, -x * 0.2); } }, 0.7854); prism(b, cut(3.1, 3.1, 0.7), [[2.84, -0.03], [3.16, -0.03]], TEAM, { crease: 10 });
      const h = head(); slab(h, [[-1.5, 0.05], [-1.7, 0.7], [-0.8, 1.35], [0.1, 1.35], [1.4, 0.5], [1.4, 0.05]], 2.5, W, { r: 0.03, e: 0.12, top: 0.4 }); slab(h, [[-1.3, 1.1], [-0.8, 1.48], [0.1, 1.48], [0.5, 1.2]], 1.0, TEAM, { r: 0.03, e: 0.04 }); both((s) => { gun(h, s * 0.5, 0.5, 0.95, 2.5, 0.25, K, { sleeve: S, brake: 'muzzle', tip: RUST, evac: 0.4 }); slab(h, [[-1.2, 0.0], [-1.3, 0.8], [0.5, 0.8], [1.0, 0.0]], 0.18, D, { x: s * 1.32, r: 0.03, e: 0.04 }); if (mid()) for (const z of [-0.9, -0.2, 0.5]) spike(h, s * 1.4, 0.45, z, 0.7, 0.13, 0, -s * 1.35); slab(h, [[0.2, 0.86], [0.2, 1.02], [0.85, 0.72], [0.8, 0.6]], 0.6, R, { x: s * 0.6, r: 0.02, e: 0.02 }); }); if (near()) antenna(h, 0.6, 1.3, -0.9, 1.6); return Object.assign(h, { muz: [0, 0.5, 3.5] });
    },
    // Čtyři pancéřové raketnice kolem rudého oka
    protiletadlova(b) {
      const W = '#4b4e54', D = '#303237', K = '#1b1c1f', R = '#ff3b30'; prism(b, ngon(2.35, 6, 0), [[-1.3, 0], [0.4, 0.05], [0.9, 0.45], [2.6, 0.95], [2.9, 0.6], [3.3, 0.6], [3.38, 0.7]], W, { crease: 10, cap: D }); for (let i = 0; i < 6; i++) { const a = i * 1.0472; rib(b, Math.sin(a) * 1.35, Math.cos(a) * 1.35, a, 2.6, 0.95, 0.36); if (i % 2) slit(b, 0.5, Math.sin(a + 0.52) * 1.42, 1.6, Math.cos(a + 0.52) * 1.42, a + 0.52, -0.3); if (mid()) spike(b, Math.sin(a) * 1.75, 3.2, Math.cos(a) * 1.75, 0.9, 0.16, Math.cos(a) * 0.35, -Math.sin(a) * 0.35); } hoop(b, 1.8, 0.3, 0.3, 0, 2.95, 0, TEAM, { seg: 6, crease: 10 });
      const h = head(); prism(h, ngon(1.15, 6, 0), [[0, 0], [0.5, 0.1], [1.5, 0.55]], D, { crease: 10 }); both((s) => { for (const [x, y, rx] of [[0.78, 0.7, -0.4], [1.0, 1.65, -0.62]]) { const M = mat(s * x, y, 0.05, rx); slab(h, [[-1.0, -0.4], [-1.25, 0.28], [-0.6, 0.44], [0.95, 0.44], [1.2, 0.1], [0.95, -0.4]], 0.74, W, { r: 0.03, e: 0.06, M }); slab(h, [[-0.9, 0.26], [-0.6, 0.5], [0.5, 0.5], [0.7, 0.26]], 0.42, TEAM, { r: 0.03, e: 0.03, M }); for (const q of [-0.18, 0.18]) for (const w of mid() ? [-0.18, 0.18] : [0]) turn(h, [[0.12, 0.8], [0.13, 1.08], [0.1, 1.08], [0.02, 1.5, R]], q, w, 0, K, { axis: 'z', M, seg: 8 }); } }); turn(h, near() ? [[0, -0.3], [0.26, -0.16], [0.32, 0.05], [0.2, 0.26], [0, 0.32]] : [[0, -0.3], [0.32, 0], [0, 0.32]], 0, 1.3, 0.55, R, { axis: 'z', seg: 14, crease: 80 }); if (mid()) spike(h, 0, 1.4, -0.4, 1.7, 0.2, -0.25); return Object.assign(h, { muz: [0, 1.7, 1.9] });
    },
  },
  // Velký štít: druhá koule výš, šest ramen a zesílený podstavec
  stit(b, st) {
    SPECIAL.stit(b, st); prism(b, round(ngon(2.45, 8, 0.39), 0.15), [[0.1, 0], [0.7, 0.04], [0.95, 0.3], [0.95, 0.5]], st.wall, { crease: 14 }); prism(b, ngon(2.47, 8, 0.39), [[0.34, 0], [0.56, 0]], TEAM, { crease: 14 });
    ring(4, 2.1, (x, z) => { turn(b, near() ? [[0.42, 0.1], [0.42, 0.5], [0.3, 0.7], [0.24, 2.5], [0.34, 2.6], [0.34, 2.8], [0.2, 2.86]] : [[0.4, 0.1], [0.26, 2.6], [0.2, 2.86]], x, 0, z, st.dark, { seg: 14 }); turn(b, near() ? [[0, -0.34], [0.24, -0.24], [0.34, 0], [0.24, 0.24], [0, 0.34]] : [[0, -0.34], [0.34, 0], [0, 0.34]], x, 3.15, z, st.glow, { seg: 14, crease: 80 }); if (mid()) { tube(b, [[x, 2.3, z], [x * 0.72, 2.9, z * 0.72], [x * 0.42, 3.2, z * 0.42]], 0.1, st.trim); hoop(b, 0.36, 0.07, 0.14, x, 1.3, z, TEAM); } }, 0.7854);
    turn(b, [[0.12, 5.6], [0.1, 6.9]], 0, 0, 0, st.dark, { seg: 10 }); turn(b, near() ? [[0, -0.36], [0.26, -0.26], [0.38, 0], [0.26, 0.26], [0, 0.36]] : [[0, -0.36], [0.38, 0], [0, 0.36]], 0, 7.15, 0, st.glow, { seg: 16, crease: 80 }); b.moving([3, 0, 0, -1.1], () => { hoop(b, 1.55, 0.1, 0.1, 0, 5.0, 0, st.trim); if (mid()) ring(3, 1.55, (x, z) => turn(b, [[0.16, -0.12], [0.2, 0], [0.16, 0.14], [0, 0.16]], x, 5.05, z, st.glow, { seg: 10 })); hoop(b, 0.7, 0.08, 0.08, 0, 7.1, 0, st.trim); });
  },
  // Těžká minometná pevnost: pět hlavní, pancéřový límec a střílny
  minomet(b, st) {
    const h = SPECIAL.minomet(b, st), A = '#d9a934', G = '#77806a'; hoop(b, 3.16, 0.24, 0.5, 0, 0.5, 0, '#8f8b7c', { seg: 32 }); hoop(b, 2.7, 0.2, 0.62, 0, 1.55, 0, TEAM, { seg: 32 });
    ring(8, 3.0, (x, z, a) => { if (!mid()) return; pad(b, 0.8, 0.5, 0.7, x, 2.05, z, st.dark, { r: 0.08, tx: 0.8, tz: 0.8, M: mat(0, 0, 0, 0, a) }); turn(b, [[0.24, 0], [0.18, 0.16], [0, 0.6]], x, 2.3, z, A, { seg: 10 }); }, 0.39); if (mid()) ring(4, 3.05, (x, z) => { tube(b, [[x, 1.6, z], [x, 4.2, z]], 0.06, '#7a3a2a'); b.moving([8, x, z, 0.16], () => slab(b, [[z - 1.2, 3.3], [z - 1.2, 4.1], [z, 4.1], [z, 3.3]], 0.03, TEAM, { x, r: 0, e: 0.005 })); }, 0.7854);
    for (const x of [-0.36, 0.36]) { const M = mat(x, 1.05, -0.62, -1.0); turn(h, near() ? [[0, -0.5], [0.24, -0.42], [0.32, -0.3], [0.32, 0.2], [0.27, 0.26], [0.26, 1.7], [0.33, 1.74, A], [0.33, 1.95, A], [0.24, 1.95, A], [0.2, 1.6, BLACK], [0, 1.6, BLACK]] : [[0, -0.5], [0.32, -0.3], [0.26, 1.7], [0.32, 1.95, A], [0.2, 1.7, BLACK], [0, 1.6, BLACK]], 0, 0, 0, st.dark, { axis: 'z', seg: 18, M }); } both((s) => slab(h, [[-1.0, -0.3], [-0.9, 1.1], [-0.4, 1.4], [0.1, 0.8], [0.7, -0.3]], 0.16, G, { x: s * 1.36, r: 0.12, e: 0.05 })); return h;
  },
  // Dvojité dělo v písku: ocelové víko a dvě hlavně
  vysuvna(b, st) {
    const h = SPECIAL.vysuvna(b, st, 0, true), B = '#7a5426'; hoop(b, 1.86, 0.16, 0.16, 0, 0.2, 0, STEEL); if (mid()) ring(6, 2.2, (x, z, a) => { pad(b, 0.8, 0.34, 0.34, x, 0.2, z, '#8d7a58', { r: 0.06, tz: 0.6, M: mat(0, 0, 0, 0, a) }); spike(b, x * 1.08, 0.2, z * 1.08, 0.7, 0.1, z * 0.3, -x * 0.3, B); }); hoop(h, 1.56, 0.14, 0.16, 0, -0.1, 0, STEEL); hoop(h, 1.42, 0.16, 0.3, 0, -0.86, 0, STEEL); if (mid()) both((s) => pad(h, 0.2, 0.9, 1.1, s * 1.3, -0.74, 0.1, '#93794f', { r: 0.08 })); if (near()) ring(8, 1.3, (x, z) => turn(h, [[0.07, 0], [0, 0.05]], x, 0.08, z, IRON, { seg: 6 })); return h;
  },
  // Velká magnetická věž: vyšší podkova, cívky dokola a čtyři pomocné magnety
  magnet(b, st) {
    const D = '#303237', C = '#b0593a', R = '#ff3b30'; SPECIAL.magnet(b, st); prism(b, cut(4.7, 4.7, 1.2), [[0.1, 0], [0.55, 0.05], [0.8, 0.3]], st.wall, { crease: 10 }); prism(b, cut(4.72, 4.72, 1.2), [[0.26, 0], [0.44, 0]], TEAM, { crease: 10 });
    ring(4, 2.05, (x, z, a) => { turn(b, [[0.4, 0.5], [0.34, 0.9], [0.26, 2.3], [0.36, 2.4], [0.36, 2.6], [0, 2.64]], x, 0, z, D, { seg: 14 }); for (const y of near() ? [1.05, 1.3, 1.55, 1.8, 2.05] : mid() ? [1.2, 1.8] : []) hoop(b, 0.43, 0.12, 0.13, x, y, z, C, { seg: 16 }); const q = a + 1.5708; both((s) => tube(b, [[x, 2.6, z], [x + Math.sin(q) * s * 0.4, 2.75, z + Math.cos(q) * s * 0.4], [x + Math.sin(q) * s * 0.44, 3.25, z + Math.cos(q) * s * 0.44]], [0.17, 0.16, 0.15], s > 0 ? TEAM : '#9aa0a6', { seg: [9, 6, 4, 4][level()], caps: true })); if (mid()) both((s) => turn(b, [[0.18, 0], [0.18, 0.18], [0, 0.2]], x + Math.sin(q) * s * 0.44, 3.2, z + Math.cos(q) * s * 0.44, R, { seg: 10 })); }, 0.7854);
    for (const y of mid() ? [1.7, 2.4, 3.1] : [2.4]) hoop(b, 1.12 - (y - 1.6) * 0.1, 0.22, 0.24, 0, y, 0, '#8d9196', { seg: 22 }); b.moving([3, 0, 0, -1.7], () => { hoop(b, 2.75, 0.1, 0.12, 0, 5.3, 0, st.dark); if (mid()) ring(4, 2.7, (x, z) => turn(b, [[0.2, -0.14], [0.24, 0], [0.2, 0.2], [0, 0.22]], x, 5.36, z, R, { seg: 10 })); });
  },
};
