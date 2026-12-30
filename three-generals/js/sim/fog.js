// Mlha války: mřížka viditelnosti. Stejný výpočet používá hostitel (co komu pošle) i klient (co ztmaví).
import { HALF, N, onSize } from './map.js';

export const FOG_CELL = 4;   // velikost políčka v metrech
export let FOG_N = 0;        // políček na stranu, podle velikosti mapy
onSize(() => { FOG_N = N / 2; });
const at = (v) => Math.min(FOG_N - 1, Math.max(0, Math.floor((v + HALF) / FOG_CELL)));
export const cellAt = (x, z) => at(z) * FOG_N + at(x);

const shapes = new Map(); // kruh = poloviční šířka řádku pro každý posun nahoru a dolů
function shape(sight) {
  let s = shapes.get(sight);
  if (!s) { const r = sight / FOG_CELL, R = Math.floor(r); s = []; for (let j = -R; j <= R; j++) s.push([j, Math.floor(Math.sqrt(r * r - j * j))]); shapes.set(sight, s); }
  return s;
}
// Do mřížky zapíše 1 všude, kam dohlédnou zadané jednotky a budovy.
export function reveal(grid, list) {
  grid.fill(0);
  for (const o of list) {
    if (o.b && o.prog < 1 && o.def.sight > 20) { circle(grid, o, 20); continue; } // rozestavěná budova vidí málo
    circle(grid, o, o.def.sight);
  }
}
function circle(grid, o, sight) {
  const ci = at(o.x), cj = at(o.z);
  for (const [dj, w] of shape(sight)) { const j = cj + dj; if (j < 0 || j >= FOG_N) continue; grid.fill(1, j * FOG_N + Math.max(0, ci - w), j * FOG_N + Math.min(FOG_N, ci + w + 1)); }
}
// Mřížka jako krátký text (pro síť a uloženou hru)
export function packGrid(g) { let s = ''; for (let i = 0; i < g.length; i += 4) s += (g[i] | (g[i + 1] << 1) | (g[i + 2] << 2) | (g[i + 3] << 3)).toString(16); return s; }
export function unpackGrid(s, g = new Uint8Array(FOG_N * FOG_N)) { for (let i = 0; i < g.length; i++) g[i] = (parseInt(s[i >> 2] || '0', 16) >> (i & 3)) & 1; return g; }
