// Mapa OG: osm vyvýšených základen, řeka s ostrůvkem uprostřed a šest širokých mostů, pod kterými proplují lodě.
// Všechno se počítá z |x| a |z|, takže čtyři čtvrtiny jsou přesně zrcadlově stejné.
// Základny, naleziště a pobřeží jsou stejné v obou verzích; liší se jen střed (SHAPE): řeka, ostrůvek, mosty a střední vrty.
import { noise, smooth } from './noise.js';

const CELL = 2, HALF = 300, EXT = 340, VN = (EXT * 2) / CELL + 1, WATER_Y = -1.3;
const LX = 260, LZ = 242, ROUND = 44, SEABED = -5.6, RIVERBED = -4.4;
const PH = 4.5;            // výška plošin se základnami
const ZA = 124, ZB = 149;  // přední okraj severních a jižních plošin (A), zadní okraj bočních (B)
const { abs, hypot, min, max, cos, sqrt, PI } = Math, clip = (v, a, b) => min(b, max(a, v));
const mirror = (l) => l.flatMap((p) => [1, -1].flatMap((sx) => [1, -1].map((sz) => ({ ...p, x: sx * p.x, z: sz * p.z }))));

const starts = [[-68, -184], [68, -184], [198, -88], [198, 88], [68, 184], [-68, 184], [-198, 88], [-198, -88]].map(([x, z]) => ({ x, z }));
// Naleziště: jedno u každé základny a jedno sporné v každém rohu
const DEPOSITS = mirror([{ x: 94, z: 217, left: 26000 }, { x: 230, z: 115, left: 26000 }, { x: 198, z: 202, left: 30000 }]).map((d, i) => ({ id: i + 1, ...d }));
// Mosty vedou od severu k jihu: w = šířka vozovky (projedou tři Overloadi vedle sebe), l = délka, h = výška uprostřed, r = délka stoupání na každém konci
const deck = (x, z, l, r) => ({ x, z, w: 28, l, h: 6.8, r });
// out a isle = poloosy vnějšího břehu a ostrůvku, arm = polovina šířky ramen řeky
const SHAPE = {
  // Od verze 0.17: ostrůvek dvakrát větší, širší řeka, delší mosty
  now: { out: [102, 82], isle: [76, 42], arm: 18, wells: [[78, 80], [90, 74], [16, 0]], decks: [deck(-104, 0, 96, 26), deck(104, 0, 96, 26), ...[[24, 60], [24, -60], [-24, 60], [-24, -60]].map(([x, z]) => deck(x, z, 72, 26))] },
  // Verze 0.16: jen pro hry uložené dřív, aby v nich jednotky a budovy nestály ve vodě
  old: { out: [90, 60], isle: [58, 28], arm: 16, wells: [[70, 70], [80, 64], [10, 0]], decks: [[-104, 0], [104, 0], [24, 43], [24, -43], [-24, 43], [-24, -43]].map(([x, z]) => deck(x, z, 64, 32)) },
};
// Nájezdy na plošiny: střed na okraji a osa, po které se stoupá
const RAMPS = [['A', 22, ZA, 'z'], ['A', 98, ZA, 'z'], ['A', 116, 190, 'x'], ['B', 140, 118, 'x'], ['B', 140, 60, 'x'], ['B', 190, ZB, 'z']], RW = 11;

const n0 = (x, z, s, seed) => noise(x * s + 90, z * s + 90, seed);
const wave = (x, z, s, seed) => n0(x, z, s, seed) - 0.5;

// Vzdálenost od mořského pobřeží (kladná = v moři)
function coast(x, z) {
  x = abs(x); z = abs(z); const ax = x - LX + ROUND, az = z - LZ + ROUND, d = hypot(max(0, ax), max(0, az)) + min(0, max(ax, az)) - ROUND;
  return d < -30 || d > 30 ? d : d + 7 * wave(x, z, 0.05, 3) + 3 * wave(x, z, 0.15, 4);
}
const oval = (x, z, A, B) => { const r = hypot(x / A, z / B); return r < 0.05 ? min(A, B) : ((1 - r) * hypot(x, z)) / r; }; // kladné = uvnitř
const front = (ax) => ZA + 1 - 17 * cos(PI * clip((ax - 60) / 76, -0.5, 0.5));
const smin = (a, b, k) => { const h = clip(0.5 + (0.5 * (b - a)) / k, 0, 1); return b * (1 - h) + a * h - k * h * (1 - h); };

// Vyježděné cesty z mostů do základen (jen pro oko, jízdu nemění); čtvrtina mapy, zbytek je zrcadlově
const spline = (P) => { const out = []; for (let i = 0; i < P.length - 1; i++) { const a = P[max(0, i - 1)], b = P[i], c = P[i + 1], d = P[min(P.length - 1, i + 2)], n = Math.ceil(hypot(c[0] - b[0], c[1] - b[1]) / 5); for (let k = 0; k < n; k++) { const t = k / n, q = (j) => 0.5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t ** 3); out.push([q(0), q(1)]); } } out.push(P.at(-1)); return out; };
const ROADS = [[[24, 0], [24, 26]], [[24, 94], [23, 108], [22, 126], [32, 146], [52, 162]], [[104, 46], [105, 70], [101, 96], [98, 122], [96, 142], [84, 162]], [[105, 66], [118, 61], [140, 60], [162, 64], [182, 76]], [[82, 184], [100, 190], [122, 190], [152, 184], [180, 170], [190, 150], [192, 128], [196, 108]]].map(spline).flatMap((l) => [1, -1].flatMap((sx) => [1, -1].map((sz) => l.map(([x, z]) => [x * sx, z * sz]))));

function make({ out, isle, arm, wells: [w1, w2, mid], decks: DECKS }) {
  const WELLS = [...mirror([{ x: w1[0], z: w1[1] }, { x: w2[0], z: w2[1] }]), { x: -mid[0], z: 0 }, { x: mid[0], z: 0 }].map((d, i) => ({ id: i + 1, ...d }));
  // Vzdálenost od břehu řeky (kladná = ve vodě)
  function river(x, z) {
    x = abs(x); z = abs(z); const a = arm + 3 * smooth(125, 150, x) + 10 * smooth(222, 258, x) - z, e = oval(x, z, ...out), q = 22;
    const d = min(max(a, e) + (max(q - abs(a - e), 0) ** 2 / (4 * q)) * smooth(60, 85, x), -oval(x, z, ...isle));
    return d < -14 || d > 14 ? d : d + (2.2 + 3 * smooth(70, 110, x) * smooth(126, 112, x) + 4 * smooth(172, 190, x)) * wave(x, z, 0.07, 5);
  }
  const shore = (x, z) => max(coast(x, z), river(x, z));

  // Terén v bodě: h = výška, rim = skalní lem, ramp = nájezd, top = plošina
  function land(x, z) {
    const ax = abs(x), az = abs(z); let h = 1.2 * wave(ax, az, 0.035, 7) + 0.45 * wave(ax, az, 0.11, 8);
    for (const p of starts) h *= smooth(16, 34, hypot(x - p.x, z - p.z));
    for (const p of DEPOSITS) h *= smooth(5, 15, hypot(x - p.x, z - p.z)); for (const p of WELLS) h *= smooth(5, 15, hypot(x - p.x, z - p.z));
    for (const b of DECKS) h *= smooth(0, 8, max(abs(x - b.x) - b.w / 2 - 3, abs(z - b.z) - b.l / 2 - 4)); // rovný nájezd na most
    const wob = 11 * wave(ax, az, 0.04, 51) + 5 * wave(ax, az, 0.1, 56), rough = 3.4 * wave(ax, az, 0.13, 52) + 1.4 * wave(ax, az, 0.35, 58);
    const A = smin(116 - ax, az - front(ax), 16) + wob, B = smin(smin(ax - 140, ZB - az, 16), az - 32, 14) + wob * (az < 50 ? 0.45 : 1); // vzdálenost od okraje plošiny, kladná = nahoře
    let top = 0, rim = 0, ramp = 0;
    for (const [k, d] of [['A', A], ['B', B]]) {
      if (d < -30) continue; const cl = smooth(-1.6, 1.6, d); let m = 0, rr = 0;
      for (const [K, X, Z, dir] of RAMPS) {
        if (K !== k) continue; const lat = dir === 'x' ? abs(az - Z) : abs(ax - X); if (lat > RW + 2) continue;
        const t = (k === 'A' ? (dir === 'z' ? az - front(ax) : 116 - ax) : dir === 'x' ? ax - 140 : ZB - az) + wob, q = smooth(0, 1, (t + 17) / 23), g = smooth(RW + 2, RW, lat) * smooth(16, 13, abs(t + 3));
        if (g > m) { rr = q; m = g; } ramp = max(ramp, smooth(RW + 1, RW - 5, lat) * smooth(17, 8, abs(t + 5)));
      }
      top = max(top, cl * (1 - m) + rr * m); rim = max(rim, smooth(5, 1.4, abs(d - 0.3) + rough) * (1 - smooth(0, 0.35, m)) * (2.6 + 3.4 * n0(ax, az, 0.1, 53)));
    }
    // Hřeben mezi sousedními základnami na stejném břehu
    if (ax < 14) rim = max(rim, smooth(7.5, 3.5, ax + 5 * wave(ax, az, 0.06, 54) + 3 * wave(ax, az, 0.15, 57)) * smooth(ZA - 10, ZA - 2, az) * (3.5 + 3 * n0(ax, az, 0.13, 55)));
    const sea = coast(x, z), rv = river(x, z), k = smooth(-5, 7, rv), s = smooth(-7, 9, sea);
    rim *= smooth(4, -3, sea); h += PH * top * smooth(-10, -38, sea) + rim; if (rv > -6) h = max(h, WATER_Y + 0.6);
    h = h * (1 - k) + RIVERBED * k; h = h * (1 - s) + SEABED * s; return { h, rim, ramp, top };
  }

  function build() {
    const heights = new Float32Array(VN * VN), grass = new Float32Array(VN * VN), M = (VN - 1) / 2;
    const tops = new Float32Array(VN * VN), put = (i, j, h, g, t) => { for (const a of [i, VN - 1 - i]) for (const b of [j, VN - 1 - j]) { const k = b * VN + a; heights[k] = h; grass[k] = g; tops[k] = t; } };
    for (let j = 0; j <= M; j++) for (let i = 0; i <= M; i++) {
      const x = i * CELL - EXT, z = j * CELL - EXT, ax = abs(x), az = abs(z), q = land(x, z), rv = river(x, z);
      // Tráva jen v nížině kolem řeky a mostů a na ostrůvku; základny, rohy, nájezdy a břehy jsou písek.
      const edge = 7 * wave(ax, az, 0.06, 61) + 4 * wave(ax, az, 0.2, 62), g = smooth(131, 119, ax + edge) * smooth(134, 122, az + edge) * (1 - smooth(0.05, 0.4, q.top)) * (1 - 0.8 * q.ramp) * smooth(-3, -7.5, rv + edge * 0.35);
      put(i, j, q.h, g, max(q.top, q.ramp));
    }
    const rocky = new Uint8Array(HALF * HALF), at = (x, z) => ((abs(z) / CELL) | 0) * HALF + ((abs(x) / CELL) | 0); // čtvrtina políček stačí, mapa je souměrná
    for (let j = 0; j < HALF / CELL; j++) for (let i = 0; i < HALF / CELL; i++) rocky[j * HALF + i] = land(i * CELL + 1, j * CELL + 1).rim > 1.5 ? 1 : 0;
    return { heights, grass, tops, rock: (x, z) => rocky[at(x, z)] === 1, decks: DECKS, roads: ROADS, deposits: DEPOSITS.map((d) => ({ ...d })), wells: WELLS.map((d) => ({ ...d })) };
  }
  return { half: HALF, ext: EXT, land: { x: LX, z: LZ }, starts, shore, build };
}

const NAME = { name: 'OG', desc: 'Osm vyvýšených základen, široká řeka s velkým ostrůvkem uprostřed a šest mostů, pod kterými proplují lodě. Víc než dvakrát větší než Alfa.' };
export const OG = { ...NAME, ...make(SHAPE.now) }, OG_OLD = { ...NAME, ...make(SHAPE.old) };
