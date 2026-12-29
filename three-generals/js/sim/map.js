// Mapa: výšky terénu, průchodnost a startovní místa.
// Stejný kód používá logika hry i vykreslování, takže se nemohou rozejít.

export const MAPS = {
  jezero: { name: 'Čtyři rohy', desc: 'Velký ostrov s jezerem uprostřed, skalní hřebeny, ropné vrty a kolem dokola moře.' },
};

export const CELL = 2;      // velikost políčka v metrech
export const N = 200;       // počet políček na stranu
export const HALF = (N * CELL) / 2; // okraj herní plochy
export const EXT = 240;     // výšky (i mořské dno) jsou známé až sem
const VN = (EXT * 2) / CELL + 1;
export const WATER_Y = -1.3;
export const LAND = 160;
const ROUND = 32, SEABED = -5.6; // ostrov: polovina strany, zaoblení rohů a hloubka dna

function hash(ix, iz, seed) {
  let h = (ix * 374761393 + iz * 668265263 + seed * 1442695041) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
export function noise(x, z, seed = 1) {
  const ix = Math.floor(x), iz = Math.floor(z);
  let fx = x - ix, fz = z - iz;
  fx = fx * fx * (3 - 2 * fx); fz = fz * fz * (3 - 2 * fz);
  const a = hash(ix, iz, seed), b = hash(ix + 1, iz, seed);
  const c = hash(ix, iz + 1, seed), d = hash(ix + 1, iz + 1, seed);
  return a + (b - a) * fx + (c - a) * fz + (a - b - c + d) * fx * fz;
}
const smooth = (a, b, v) => {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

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
export function shore(x, z) {
  const ax = Math.abs(x) - LAND + ROUND, az = Math.abs(z) - LAND + ROUND;
  let d = Math.hypot(Math.max(0, ax), Math.max(0, az)) + Math.min(0, Math.max(ax, az)) - ROUND;
  if (d > -30 && d < 30) for (let q = 0; q < 4; q++) { const p = rot({ x, z }, q); d += 2.6 * (noise(p.x * 0.055 + 30, p.z * 0.055 + 70, 13) - 0.5) + 1.1 * (noise(p.x * 0.16 + 10, p.z * 0.16 + 40, 17) - 0.5); }
  return d;
}

// Kterým směrem je z místa na břehu moře (0, 90, 180 nebo 270 stupňů)
export function seaDir(x, z) {
  let best = 0, bd = -Infinity; for (let q = 0; q < 4; q++) { const a = (q * Math.PI) / 2, d = shore(x + Math.sin(a) * 9, z + Math.cos(a) * 9); if (d > bd + 0.01) { bd = d; best = a; } }
  return best;
}

function buildHeights() {
  const ridges = [];
  for (let q = 0; q < 4; q++) {
    for (const r of RIDGES) {
      const p = rot(r, q);
      ridges.push({ ...r, x: p.x, z: p.z, a: r.a + (q * Math.PI) / 2 });
    }
  }
  const starts = [0, 1, 2, 3].map((q) => rot(START, q));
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
  return { heights, starts, deposits, wells };
}

const cache = new Map();
export function createMap(id = 'jezero') {
  if (!cache.has(id)) cache.set(id, buildMap(id));
  return cache.get(id); // mapa se za hry nemění, takže ji lze sdílet
}

function buildMap(id) {
  const { heights, starts, deposits, wells } = buildHeights();

  const heightAt = (x, z) => {
    let fx = (x + EXT) / CELL, fz = (z + EXT) / CELL;
    fx = Math.min(VN - 1.001, Math.max(0, fx)); fz = Math.min(VN - 1.001, Math.max(0, fz));
    const i = fx | 0, j = fz | 0, u = fx - i, v = fz - j, k = j * VN + i;
    return heights[k] * (1 - u) * (1 - v) + heights[k + 1] * u * (1 - v)
      + heights[k + VN] * (1 - u) * v + heights[k + VN + 1] * u * v;
  };

  const blocked = new Uint8Array(N * N); // neprůjezdné políčko
  const high = new Uint8Array(N * N);    // skála, přes kterou se nedá střílet
  for (let j = 0; j < N; j++) {
    for (let i = 0; i < N; i++) {
      const x = i * CELL - HALF, z = j * CELL - HALF;
      const a = heightAt(x, z), b = heightAt(x + CELL, z);
      const c = heightAt(x, z + CELL), d = heightAt(x + CELL, z + CELL);
      const hi = Math.max(a, b, c, d), lo = Math.min(a, b, c, d);
      const k = j * N + i;
      if (hi - lo > 1.25 || lo < WATER_Y + 0.25) blocked[k] = 1;
      if (i < 2 || j < 2 || i >= N - 2 || j >= N - 2) blocked[k] = 1;
      if ((a + b + c + d) / 4 > 3.6) { high[k] = 1; blocked[k] = 1; }
    }
  }
  for (const d of [...deposits, ...wells]) for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    if (Math.hypot((i + 0.5) * CELL - HALF - d.x, (j + 0.5) * CELL - HALF - d.z) < 2.6) blocked[j * N + i] = 1;
  }
  // Nedosažitelná místa (třeba vršky skal) označ také jako neprůjezdná.
  const seen = new Uint8Array(N * N);
  const toCell = (v) => Math.floor((v + HALF) / CELL);
  const stack = [toCell(starts[0].z) * N + toCell(starts[0].x)];
  seen[stack[0]] = 1;
  while (stack.length) {
    const k = stack.pop();
    for (const n of [k + 1, k - 1, k + N, k - N]) {
      if (!seen[n] && !blocked[n]) { seen[n] = 1; stack.push(n); }
    }
  }
  for (let k = 0; k < N * N; k++) if (!seen[k]) blocked[k] = 1;

  // Moře pro lodě: hluboká voda spojená s rohem mapy (jezero uprostřed do ní nepatří).
  const seaBlocked = new Uint8Array(N * N).fill(1), deep = (k) => { const i = k % N, j = (k / N) | 0, x = i * CELL - HALF, z = j * CELL - HALF; return i >= 2 && j >= 2 && i < N - 2 && j < N - 2 && Math.max(heightAt(x, z), heightAt(x + CELL, z), heightAt(x, z + CELL), heightAt(x + CELL, z + CELL)) < WATER_Y - 1.1; };
  stack.push(3 * N + 3); seaBlocked[stack[0]] = 0;
  while (stack.length) { const k = stack.pop(); for (const n of [k + 1, k - 1, k + N, k - N]) if (seaBlocked[n] && deep(n)) { seaBlocked[n] = 0; stack.push(n); } }

  // Rozšířené překážky: střed tanku nesmí až ke skále.
  const nav = new Uint8Array(N * N);
  inflate(blocked, nav, 0, 0, N - 1, N - 1);
  const seaNav = new Uint8Array(N * N); inflate(seaBlocked, seaNav, 0, 0, N - 1, N - 1);
  const topAt = (x, z) => Math.max(WATER_Y, heightAt(x, z)); // povrch, na který je vidět: zem nebo hladina
  const cellOf = (x, z) => {
    const i = toCell(x), j = toCell(z);
    return i < 0 || j < 0 || i >= N || j >= N ? -1 : j * N + i;
  };
  // Letí střela z A do B, aniž by narazila do skály?
  const shotClear = (x0, z0, x1, z1) => {
    const d = Math.hypot(x1 - x0, z1 - z0), n = Math.ceil(d / 1.5);
    for (let i = 1; i < n; i++) {
      const c = cellOf(x0 + ((x1 - x0) * i) / n, z0 + ((z1 - z0) * i) / n);
      if (c < 0 || high[c]) return false;
    }
    return true;
  };
  return withGrid({ id, heights, VN, heightAt, topAt, high, starts, deposits, wells, cellOf, shotClear }, blocked, nav, seaBlocked, seaNav);
}

function inflate(blocked, nav, i0, j0, i1, j1) {
  for (let j = Math.max(0, j0); j <= Math.min(N - 1, j1); j++) for (let i = Math.max(0, i0); i <= Math.min(N - 1, i1); i++) {
    let b = 0;
    for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
      const a = i + di, c = j + dj;
      if (a < 0 || c < 0 || a >= N || c >= N || blocked[c * N + a]) b = 1;
    }
    nav[j * N + i] = b;
  }
}

// Mapa je společná, ale každá bitva má vlastní mřížku průchodnosti, protože se v ní staví.
// base a seaBase = souš a moře bez budov.
function withGrid(core, blocked, nav, seaBlocked, seaNav) {
  const base = core.base || blocked, seaBase = core.seaBase || seaBlocked;
  return {
    ...core, blocked, nav, seaBlocked, seaNav, base, seaBase,
    isBlocked: (x, z, sea) => { const c = core.cellOf(x, z); return c < 0 || (sea ? seaBlocked : blocked)[c] === 1; },
    fork: () => withGrid({ ...core, base, seaBase }, blocked.slice(), nav.slice(), seaBlocked.slice(), seaNav.slice()),
    // value 1 = stojí tu budova, 0 = místo je zase takové jako bez ní
    setRect(i0, j0, size, value) {
      for (let j = j0; j < j0 + size; j++) for (let i = i0; i < i0 + size; i++) { const k = j * N + i; blocked[k] = value || base[k]; seaBlocked[k] = value || seaBase[k]; }
      inflate(blocked, nav, i0 - 1, j0 - 1, i0 + size, j0 + size); inflate(seaBlocked, seaNav, i0 - 1, j0 - 1, i0 + size, j0 + size);
    },
  };
}
