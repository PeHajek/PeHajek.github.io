// Mapa: výšky terénu, průchodnost a startovní místa.
// Stejný kód používá logika hry i vykreslování, takže se nemohou rozejít.
import { ALFA } from './mapalfa.js';
import { OG, OG_OLD } from './mapog.js';
import { FJORD } from './mapfjord.js';
export { noise } from './noise.js';

// Klíč mapy je i v uložených hrách, proto se nemění; hráč vidí name.
export const MAPS = { jezero: ALFA, og: OG, fjord: FJORD };
Object.defineProperty(MAPS, 'og16', { value: OG_OLD }); // jen pro starší uložené hry, ve výběru map se neukáže

export const CELL = 2;         // velikost políčka v metrech
export const WATER_Y = -1.3;
// Rozměry mapy, na které se právě hraje. Přepíná je createMap.
export let N = 200;            // počet políček na stranu
export let HALF = 200;         // okraj herní plochy
export let EXT = 240;          // výšky (i mořské dno) jsou známé až sem
export let LAND = ALFA.land;   // kde zhruba končí souš
export let COAST = null;       // body na moři, odkud je vidět pobřeží (jen když moře není kolem dokola)
let now = ALFA; const watchers = [];
// Zavolá fn hned a pak při každé změně velikosti mapy.
export function onSize(fn) { watchers.push(fn); fn(); }
function use(def) {
  if (now === def) return; now = def; HALF = def.half; N = (HALF * 2) / CELL; EXT = def.ext; LAND = def.land; COAST = def.coast || null; for (const fn of watchers) fn();
}

// Vzdálenost od břehu (kladná = ve vodě)
export const shore = (x, z) => now.shore(x, z);
// Kterým směrem je z místa na břehu moře (0, 90, 180 nebo 270 stupňů)
export function seaDir(x, z) {
  let best = 0, bd = -Infinity; for (let q = 0; q < 4; q++) { const a = (q * Math.PI) / 2, d = shore(x + Math.sin(a) * 9, z + Math.cos(a) * 9); if (d > bd + 0.01) { bd = d; best = a; } }
  return best;
}


// Poloha bodu vůči mostu: [příčně, podél]. Most vede od severu k jihu, s a = 1 od západu k východu.
export const onBridge = (b, x, z) => (b.a ? [z - b.z, x - b.x] : [x - b.x, z - b.z]);
// Výška vozovky mostu b nad středem (dz = vzdálenost od středu mostu): stoupání, rovný střed, klesání. Podle téhle křivky se most i kreslí.
export const arch = (b, dz) => b.h * 0.5 * (1 - Math.cos(Math.PI * Math.min(1, Math.max(0, (b.l / 2 - Math.abs(dz)) / b.r))));
const cache = new Map();
// Mapa jen k prohlédnutí (náhled v místnosti), nic nepřepíná.
export function peekMap(id) {
  if (!cache.has(id)) cache.set(id, buildMap(id, MAPS[id]));
  return cache.get(id); // mapa se za hry nemění, takže ji lze sdílet
}
export function createMap(id = 'jezero') { use(MAPS[id]); return peekMap(id); }

// Rozměry jsou tu schválně místní: náhled se staví, i když se hraje jinde.
function buildMap(id, def) {
  const { heights, deposits, wells, rock, decks = [], roads = [], grass, tops } = def.build(), { starts, ext: EXT, half: HALF } = def, N = (HALF * 2) / CELL, VN = (EXT * 2) / CELL + 1;

  const groundAt = (x, z) => {
    let fx = (x + EXT) / CELL, fz = (z + EXT) / CELL;
    fx = Math.min(VN - 1.001, Math.max(0, fx)); fz = Math.min(VN - 1.001, Math.max(0, fz));
    const i = fx | 0, j = fz | 0, u = fx - i, v = fz - j, k = j * VN + i;
    return heights[k] * (1 - u) * (1 - v) + heights[k + 1] * u * (1 - v)
      + heights[k + VN] * (1 - u) * v + heights[k + VN + 1] * u * v;
  };
  // Mosty: heightAt je povrch, po kterém se jezdí (vozovka), groundAt terén pod ním. Lodě plují pod mostem.
  const deckAt = (x, z) => { for (const b of decks) { const [p, q] = onBridge(b, x, z); if (Math.abs(p) <= b.w / 2 + 0.6 && Math.abs(q) <= b.l / 2) return arch(b, q); } return -99; };
  const heightAt = decks.length ? (x, z) => Math.max(groundAt(x, z), deckAt(x, z)) : groundAt;

  const blocked = new Uint8Array(N * N); // neprůjezdné políčko
  const high = new Uint8Array(N * N);    // skála, přes kterou se nedá střílet
  for (let j = 0; j < N; j++) {
    for (let i = 0; i < N; i++) {
      const x = i * CELL - HALF, z = j * CELL - HALF;
      const a = groundAt(x, z), b = groundAt(x + CELL, z);
      const c = groundAt(x, z + CELL), d = groundAt(x + CELL, z + CELL);
      const hi = Math.max(a, b, c, d), lo = Math.min(a, b, c, d);
      const k = j * N + i;
      if (hi - lo > 1.25 || lo < WATER_Y + 0.25) blocked[k] = 1;
      if (i < 2 || j < 2 || i >= N - 2 || j >= N - 2) blocked[k] = 1;
      if (rock ? rock(x + 1, z + 1) : (a + b + c + d) / 4 > 3.6) { high[k] = 1; blocked[k] = 1; }
    }
  }
  // Vozovka mostu je průjezdná, zábradlí ne; na mostě ani těsně před ním se nestaví.
  const deck = decks.length ? new Uint8Array(N * N) : null;
  for (const m of decks) for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const k = j * N + i, [dx, dz] = onBridge(m, (i + 0.5) * CELL - HALF, (j + 0.5) * CELL - HALF).map(Math.abs);
    if (dx < m.w / 2 && dz < m.l / 2) { blocked[k] = high[k] = 0; } else if (dx < m.w / 2 + 2 && dz < m.l / 2 - 5) blocked[k] = 1;
    if (dx < m.w / 2 + 4 && dz < m.l / 2 + 10) deck[k] = dx < m.w / 2 + 2 && dz < m.l / 2 ? 2 : 1;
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

  // Moře pro lodě: hluboká voda spojená s rohem mapy nebo s bodem def.sea (jezero uprostřed do ní nepatří).
  const seaBlocked = new Uint8Array(N * N).fill(1), deep = (k) => { const i = k % N, j = (k / N) | 0, x = i * CELL - HALF, z = j * CELL - HALF; return i >= 2 && j >= 2 && i < N - 2 && j < N - 2 && Math.max(groundAt(x, z), groundAt(x + CELL, z), groundAt(x, z + CELL), groundAt(x + CELL, z + CELL)) < WATER_Y - 1.1; };
  stack.push(def.sea ? toCell(def.sea.z) * N + toCell(def.sea.x) : 3 * N + 3); seaBlocked[stack[0]] = 0;
  while (stack.length) { const k = stack.pop(); for (const n of [k + 1, k - 1, k + N, k - N]) if (seaBlocked[n] && deep(n)) { seaBlocked[n] = 0; stack.push(n); } }

  // Rozšířené překážky: střed tanku nesmí až ke skále.
  const nav = new Uint8Array(N * N);
  inflate(N, blocked, nav, 0, 0, N - 1, N - 1);
  const seaNav = new Uint8Array(N * N); inflate(N, seaBlocked, seaNav, 0, 0, N - 1, N - 1);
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
  const onDeck = (x, z) => { const c = deck ? cellOf(x, z) : -1; return c >= 0 && deck[c] === 2; };
  return withGrid({ id, N, HALF, EXT, heights, VN, heightAt, groundAt, topAt, high, starts, deposits, wells, decks, roads, deck, onDeck, grass, tops, lush: !!def.lush, shore: def.shore, cellOf, shotClear }, blocked, nav, seaBlocked, seaNav);
}

function inflate(N, blocked, nav, i0, j0, i1, j1) {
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
  const { N } = core, base = core.base || blocked, seaBase = core.seaBase || seaBlocked;
  return {
    ...core, blocked, nav, seaBlocked, seaNav, base, seaBase,
    isBlocked: (x, z, sea) => { const c = core.cellOf(x, z); return c < 0 || (sea ? seaBlocked : blocked)[c] === 1; },
    fork: () => withGrid({ ...core, base, seaBase }, blocked.slice(), nav.slice(), seaBlocked.slice(), seaNav.slice()),
    // value 1 = stojí tu budova, 0 = místo je zase takové jako bez ní
    setRect(i0, j0, size, value) {
      for (let j = j0; j < j0 + size; j++) for (let i = i0; i < i0 + size; i++) { const k = j * N + i; blocked[k] = value || base[k]; seaBlocked[k] = value || seaBase[k]; }
      inflate(N, blocked, nav, i0 - 1, j0 - 1, i0 + size, j0 + size); inflate(N, seaBlocked, seaNav, i0 - 1, j0 - 1, i0 + size, j0 + size);
    },
  };
}
