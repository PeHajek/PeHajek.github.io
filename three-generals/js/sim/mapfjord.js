// Mapa Fjord podle ručního náčrtu: vlevo a nahoře pohoří, dole moře, uprostřed dlouhý fjord s mostem přes ústí.
// Čtyři základny: tři pod sebou na levém břehu, čtvrtá sama na pravém.
import { noise, smooth } from './noise.js';

const CELL = 2, HALF = 250, EXT = 290, VN = (EXT * 2) / CELL + 1, WATER_Y = -1.3, SEABED = -5.6;
const { abs, hypot, min, max, cos, sin } = Math, clip = (v, a, b) => min(b, max(a, v));
const wave = (x, z, s, seed) => noise(x * s + 90, z * s + 90, seed) - 0.5;

const starts = [[-94, 78], [-72, -44], [-62, -166], [149, 18]].map(([x, z]) => ({ x, z }));
const DEPOSITS = [[-139, 96], [-122, -52], [-112, -169], [197, 30]].map(([x, z], i) => ({ id: i + 1, x, z, left: 46000 }));
const WELLS = [[75, -184], [20, -24], [-14, 62], [121, 130]].map(([x, z], i) => ({ id: i + 1, x, z }));
// Skály: střed, natočení, poloosy a výška
const ROCKS = [{ x: 8, z: -170, a: Math.PI / 2 + 0.08, l: 33, w: 11, h: 12 }, { x: -78, z: 17, a: -0.28, l: 36, w: 11, h: 11 }, { x: 160, z: -70, a: 0.95, l: 33, w: 10.5, h: 12 }, { x: 99, z: 62, a: Math.PI / 2 - 0.1, l: 24, w: 12, h: 11 }];
// Most přes ústí fjordu vede od západu k východu (a = 1); w = šířka vozovky, l = délka, h = výška uprostřed, r = délka nájezdu
const DECKS = [{ x: 29, z: 102, a: 1, w: 28, l: 96, h: 6.8, r: 26 }];
const WEST = -152, NORTH = -214; // kde začíná pohoří

// Obrys souše: pobřeží, oba břehy fjordu a zadní strana pohoří
const LAND = [[-262, 110], [-205, 116], [-150, 128], [-115, 146], [-81, 158], [-46, 152], [-22, 133], [-5, 114], [2, 92], [14, 66], [28, 38], [41, 4], [51, -34], [57, -73], [61, -104], [68, -123], [79, -130], [90, -124], [97, -107], [97, -76], [90, -38], [82, 2], [76, 36], [70, 66], [59, 92], [60, 112], [72, 136], [108, 161], [146, 173], [178, 165], [200, 142], [212, 108], [226, 80], [250, 62], [266, 40], [270, -60], [268, -200], [250, -268], [120, -280], [-60, -280], [-220, -276], [-276, -230], [-280, -80], [-278, 50]];
const OUTLINE = LAND.flatMap((b, i) => { const n = LAND.length, a = LAND[(i + n - 1) % n], c = LAND[(i + 1) % n], d = LAND[(i + 2) % n]; return [0, 1 / 3, 2 / 3].map((t) => [0, 1].map((k) => 0.5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t ** 3))); });
// Vzdálenost od břehu (kladná = ve vodě). Spočítá se jednou do mřížky, pak se z ní jen čte.
let field = null;
function distances() {
  field = new Float32Array(VN * VN); const P = OUTLINE, n = P.length;
  for (let j = 0; j < VN; j++) for (let i = 0; i < VN; i++) {
    const x = i * CELL - EXT, z = j * CELL - EXT; let d = Infinity, inside = false;
    for (let k = 0, q = n - 1; k < n; q = k++) { const [ax, az] = P[q], [bx, bz] = P[k], dx = bx - ax, dz = bz - az, t = clip(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz), 0, 1), e = (x - ax - dx * t) ** 2 + (z - az - dz * t) ** 2; if (e < d) d = e; if (az > z !== bz > z && x < (dx * (z - az)) / dz + ax) inside = !inside; }
    d = Math.sqrt(d) * (inside ? -1 : 1); const calm = smooth(8, 22, max(abs(x - DECKS[0].x) - 52, abs(z - DECKS[0].z) - 14)); // u mostu je břeh rovný
    field[j * VN + i] = abs(d) > 30 ? d : d + calm * (4.5 * wave(x, z, 0.06, 13) + 2 * wave(x, z, 0.17, 17));
  }
}
function shore(x, z) {
  if (!field) distances(); const fx = clip((x + EXT) / CELL, 0, VN - 1.001), fz = clip((z + EXT) / CELL, 0, VN - 1.001), i = fx | 0, j = fz | 0, u = fx - i, v = fz - j, k = j * VN + i;
  return (field[k] * (1 - u) + field[k + 1] * u) * (1 - v) + (field[k + VN] * (1 - u) + field[k + VN + 1] * u) * v;
}

function build() {
  const heights = new Float32Array(VN * VN);
  for (let j = 0; j < VN; j++) for (let i = 0; i < VN; i++) {
    const x = i * CELL - EXT, z = j * CELL - EXT, sea = shore(x, z); let h = 1.5 * wave(x, z, 0.035, 7) + 0.5 * wave(x, z, 0.11, 8);
    for (const s of starts) h *= smooth(16, 34, hypot(x - s.x, z - s.z)); for (const s of [...DEPOSITS, ...WELLS]) h *= smooth(5, 15, hypot(x - s.x, z - s.z));
    for (const b of DECKS) h *= smooth(0, 8, max(abs(x - b.x) - b.l / 2 - 6, abs(z - b.z) - b.w / 2 - 3)); // rovný nájezd na most
    let rock = 0;
    for (const r of ROCKS) { const dx = x - r.x, dz = z - r.z, c = cos(r.a), s = sin(r.a), d = hypot((dx * c - dz * s) / r.l, (dx * s + dz * c) / r.w) + 0.3 * wave(x, z, 0.16, 11); rock = max(rock, smooth(1.12, 0.72, d) * r.h * (0.8 + 0.42 * noise(x * 0.2, z * 0.2, 5))); }
    // Pohoří: ostré hřebeny, čím dál od hrací plochy, tím vyšší
    const m = max(WEST - x, NORTH - z) + 15 * wave(x, z, 0.045, 21) + 6 * wave(x, z, 0.13, 22);
    if (m > 0) { const a = 1 - abs(2 * noise(x * 0.028 + 40, z * 0.028 + 10, 23) - 1), b = 1 - abs(2 * noise(x * 0.07 + 20, z * 0.07 + 60, 24) - 1); rock = max(rock, smooth(0, 7, m) * 5 + smooth(3, 52, m) * (8 + 17 * a * a + 7 * b) + 2.5 * wave(x, z, 0.24, 25) * smooth(2, 12, m)); }
    h += rock * smooth(3, -16, sea); const k = smooth(-7, 8, sea); if (sea > -9) h = max(h, WATER_Y + 0.65) ; h = h * (1 - k) + SEABED * k;
    heights[j * VN + i] = h;
  }
  return { heights, decks: DECKS, deposits: DEPOSITS.map((d) => ({ ...d })), wells: WELLS.map((d) => ({ ...d })) };
}

export const FJORD = {
  name: 'Fjord', desc: 'Zelená krajina pod horami, kterou skoro až k horám rozděluje fjord. Přes jeho ústí vede most, pod kterým proplují lodě. Pro 2 až 4 velitele.',
  half: HALF, ext: EXT, land: { x: 232, z: 232 }, lush: true, sea: { x: 0, z: 230 },
  // Kudy počítačoví velitelé hledají pobřeží z moře
  coast: [[-190, 190], [-80, 200], [30, 165], [120, 200], [225, 150], [60, 20], [77, -95]], starts, shore, build,
};
