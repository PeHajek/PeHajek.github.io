// Mapa Alfa: čtyři rohy, jezero uprostřed a skalní hřebeny.
import { noise, smooth } from './noise.js';

const CELL = 2, EXT = 240, VN = (EXT * 2) / CELL + 1, WATER_Y = -1.3;
const LAND = 160, ROUND = 32, SEABED = -5.6; // ostrov: polovina strany, zaoblení rohů a hloubka dna

// Skály jedné čtvrtiny mapy; zbylé tři vzniknou otočením o 90 stupňů.
const RIDGES = [
  { x: 81, z: 81, a: -Math.PI / 4, l: 19, w: 7, h: 10 },
  { x: 0, z: 110, a: Math.PI / 2, l: 16, w: 8, h: 12 },
  { x: 31, z: 66, a: 0.35, l: 8, w: 5, h: 7 },
  { x: 148, z: 62, a: Math.PI / 2, l: 11, w: 5.5, h: 8 },
  { x: 50, z: 47, a: Math.PI / 4, l: 8, w: 5, h: 8 },
  { x: 60, z: 120, a: 1.2, l: 10, w: 5.5, h: 8 },
];
const START = { x: 124, z: 124 };
// Naleziště jedné čtvrtiny: před základnou, sporné na kraji a sporné u jezera.
// Leží na osách souměrnosti, aby nikdo neměl své blíž k soupeři.
const DEPOSITS = [{ x: 101, z: 101, left: 22000 }, { x: 0, z: 145, left: 26000 }, { x: 0, z: 54, left: 18000 }];
// Ropné vrty jedné čtvrtiny: jeden nedaleko základny a jeden sporný na půl cesty k sousedovi
const WELLS = [{ x: 90, z: 142 }, { x: 0, z: 78 }];

function rot(p, q) {
  let { x, z } = p;
  for (let i = 0; i < q; i++) [x, z] = [z, -x];
  return { x, z };
}

// Vzdálenost od pobřeží (kladná = v moři). Čtyřikrát stejné, aby měl každý hráč ke břehu stejně daleko.
function shore(x, z) {
  const ax = Math.abs(x) - LAND + ROUND, az = Math.abs(z) - LAND + ROUND;
  let d = Math.hypot(Math.max(0, ax), Math.max(0, az)) + Math.min(0, Math.max(ax, az)) - ROUND;
  if (d > -30 && d < 30) for (let q = 0; q < 4; q++) { const p = rot({ x, z }, q); d += 2.6 * (noise(p.x * 0.055 + 30, p.z * 0.055 + 70, 13) - 0.5) + 1.1 * (noise(p.x * 0.16 + 10, p.z * 0.16 + 40, 17) - 0.5); }
  return d;
}

function build() {
  const ridges = [];
  for (let q = 0; q < 4; q++) {
    for (const r of RIDGES) {
      const p = rot(r, q);
      ridges.push({ ...r, x: p.x, z: p.z, a: r.a + (q * Math.PI) / 2 });
    }
  }
  const deposits = [];
  for (let q = 0; q < 4; q++) for (const d of DEPOSITS) deposits.push({ id: deposits.length + 1, ...rot(d, q), left: d.left });
  const wells = []; for (const d of WELLS) for (let q = 0; q < 4; q++) wells.push({ id: wells.length + 1, ...rot(d, q) });
  const heights = new Float32Array(VN * VN);
  for (let j = 0; j < VN; j++) {
    for (let i = 0; i < VN; i++) {
      const x = i * CELL - EXT, z = j * CELL - EXT;
      let roll = 0;
      for (let q = 0; q < 4; q++) {
        const p = rot({ x, z }, q);
        roll += noise(p.x * 0.035 + 50, p.z * 0.035 + 50, 7) - 0.5;
        roll += 0.35 * (noise(p.x * 0.11 + 90, p.z * 0.11 + 20, 3) - 0.5);
      }
      let h = roll * 1.5;
      for (const s of starts) {
        const d = Math.hypot(x - s.x, z - s.z);
        h *= smooth(16, 34, d);
      }
      for (const s of [...deposits, ...wells]) h *= smooth(5, 15, Math.hypot(x - s.x, z - s.z));
      let ridge = 0;
      for (const r of ridges) {
        const dx = x - r.x, dz = z - r.z;
        const c = Math.cos(r.a), s = Math.sin(r.a);
        const u = (dx * c - dz * s) / r.l, v = (dx * s + dz * c) / r.w;
        const wob = 0.28 * (noise(x * 0.16, z * 0.16, 11) - 0.5);
        const d = Math.hypot(u, v) + wob;
        const k = smooth(1.12, 0.72, d) * r.h * (0.82 + 0.4 * noise(x * 0.2, z * 0.2, 5));
        ridge = Math.max(ridge, k);
      }
      h += ridge;
      const lake = Math.hypot(x, z) / 1.25 + 3 * (noise(x * 0.12, z * 0.12, 21) - 0.5);
      h = h * smooth(13, 26, lake) - 4.2 * smooth(19, 11, lake);
      // Pobřeží: pláž, mělčina a mořské dno
      const sea = shore(x, z), k = smooth(-7, 9, sea); if (lake > 21) h = Math.max(h, WATER_Y + 0.7);
      h = h * (1 - k) + SEABED * k;
      heights[j * VN + i] = h;
    }
  }
  return { heights, deposits, wells };
}

const starts = [0, 1, 2, 3].map((q) => rot(START, q));
export const ALFA = {
  name: 'Alfa', desc: 'Velký ostrov s jezerem uprostřed, skalní hřebeny, ropné vrty a kolem dokola moře. Pro 2 až 4 velitele.',
  half: 200, ext: EXT, land: { x: LAND, z: LAND }, starts, shore, build,
};
