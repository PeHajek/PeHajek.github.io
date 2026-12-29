// Převod bitev uložených na menší mapě (do verze 0.10): základny se i s okolím odsunou do nových rohů, střed se roztáhne.
import { UNITS, BUILDINGS } from './data.js';
import { CELL, HALF } from './map.js';
import { FOG_N, FOG_CELL } from './fog.js';

const OLD = { half: 160, fog: 80, cell: 4 }, A = 44, B = 60, A1 = 54, B1 = 100;
const out = (v) => { const a = Math.abs(v), r = a <= A ? (a * A1) / A : a <= B ? A1 + ((a - A) * (B1 - A1)) / (B - A) : a + B1 - B; return Math.sign(v) * r; };
const back = (v) => { const a = Math.abs(v), r = a <= A1 ? (a * A) / A1 : a <= B1 ? A + ((a - A1) * (B - A)) / (B1 - A1) : a - B1 + B; return Math.sign(v) * r; };
const PAIRS = [['x', 'z'], ['bx', 'bz'], ['lx', 'lz'], ['sx', 'sz']];
function walk(o) {
  if (!o || typeof o !== 'object') return; if (Array.isArray(o)) { for (const q of o) walk(q); return; }
  for (const [a, b] of PAIRS) if (Number.isFinite(o[a]) && Number.isFinite(o[b])) { o[a] = out(o[a]); o[b] = out(o[b]); }
  for (const k in o) walk(o[k]);
}
function grid(s) {
  const at = (v) => Math.min(OLD.fog - 1, Math.max(0, Math.floor((back(v) + OLD.half) / OLD.cell))); let r = '';
  for (let k = 0; k < FOG_N * FOG_N; k += 4) { let h = 0; for (let q = 0; q < 4; q++) { const i = at(((k + q) % FOG_N + 0.5) * FOG_CELL - HALF), j = at((((k + q) / FOG_N | 0) + 0.5) * FOG_CELL - HALF), c = j * OLD.fog + i; h |= ((parseInt(s[c >> 2] || '0', 16) >> (c & 3)) & 1) << q; } r += h.toString(16); }
  return r;
}
// Upraví uložená data (kopii); vrací, kam jednotky jely, aby se jim po načtení našla nová cesta.
export function enlarge(d, map) {
  d = JSON.parse(JSON.stringify(d)); const going = new Map(), fog = Array.isArray(d.fog) ? d.fog : [], old = d.deposits;
  walk([d.players, d.list, d.units, d.nest, d.blds, d.bots, d.rubble, d.shells, d.wrecks, d.zones, d.eyes, d.strikes, d.blasts, fog.map((f) => f.known)]);
  d.deposits = map.deposits.map((q) => ({ ...q, max: q.left, ...old.find((e) => e.id === q.id), x: q.x, z: q.z }));
  for (const f of fog) { f.now = grid(f.now || ''); f.seen = grid(f.seen || ''); }
  for (const b of d.blds) { const s = b.small ? 5 : BUILDINGS[b.kind]?.size; if (!s) continue; b.i = Math.round((b.x + HALF) / CELL - s / 2); b.j = Math.round((b.z + HALF) / CELL - s / 2); b.x = (b.i + s / 2) * CELL - HALF; b.z = (b.j + s / 2) * CELL - HALF; }
  for (const u of d.units) { if (Array.isArray(u.path) && u.path.length) going.set(u.id, u.path.at(-1)); u.path = null; }
  // Po načtení: nikdo nesmí stát ve skále ani v budově.
  const settle = (w) => { for (const u of w.list) { if (!UNITS[u.type].air && w.map.isBlocked(u.x, u.z, u.def.sea)) { const p = w.spot(u, u.x, u.z); u.x = u.lx = p.x; u.z = u.lz = p.z; } const g = going.get(u.id); if (g) w.route(u, g.x, g.z); } };
  return { d, settle };
}
