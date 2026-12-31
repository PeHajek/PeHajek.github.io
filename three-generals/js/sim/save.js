// Uložení a načtení celé bitvy. Uložená data jsou prostý JSON, po načtení bitva pokračuje přesně stejně.
import { UNITS, BUILDINGS, FACTIONS, ECONOMY, typeOf, defOf } from './data.js';
import { MAPS, createMap } from './map.js';
import { World } from './world.js';
import { Bot } from './ai.js';
import { packGrid, unpackGrid } from './fog.js';
import { enlarge } from './oldmap.js';
import { FRESH, freshBuilding, loadDefs } from './special.js';

export const SAVE_FORMAT = 2; // zvyš, když se staré uložené hry nedají načíst
// Doplní hodnoty, které hry uložené ve starší verzi nemají.
const fill = (o, d) => { for (const k in d) if (!(k in o)) o[k] = d[k]; return o; };
const strip = ({ def, ...o }) => o;
const PLAIN = ['time', 'nextId', 'seed', 'over', 'rubble', 'deposits', 'shells', 'wrecks', 'fogIn', 'zones', 'eyes', 'strikes', 'blasts', 'tick', 'wells'], SETS = ['hadTeams', 'hadBase', 'outTeams', 'bare'];

export function packBattle({ world: w, bots, players }) {
  const d = { f: SAVE_FORMAT, map: w.map.id, players: w.players, list: players, units: w.list.map((u) => ({ ...strip(u), load: u.load.map(strip) })), nest: w.nest.map((u) => ({ ...strip(u), load: u.load.map(strip) })), dozers: 1, seats: 1, big: 1, isle: 1, pads: 1, blds: w.blds.map(strip), bots: [...bots.values()].map((b) => b.save()) };
  for (const k of PLAIN) d[k] = w[k];
  for (const k of SETS) d[k] = [...w[k]];
  if (w.fog) d.fog = [...w.fog].map(([team, f]) => ({ team, now: packGrid(f.now), seen: packGrid(f.seen), known: [...f.known.values()].map(strip) }));
  return JSON.parse(JSON.stringify(d));
}

export function unpackBattle(d) {
  if (d?.f !== SAVE_FORMAT || !Object.hasOwn(MAPS, d.map)) throw new Error('format');
  if (d.map === 'og' && !d.isle) d = { ...d, map: 'og16' }; // uloženo s menším ostrůvkem
  const ok = (l) => Array.isArray(l), num = (o, ...k) => k.every((q) => Number.isFinite(o[q]));
  if (![d.players, d.list, d.units, d.blds, d.bots, d.rubble, d.deposits, d.shells, d.wrecks].every(ok)) throw new Error('format');
  if (![...d.players, ...d.list].every((p) => Object.hasOwn(FACTIONS, p.faction))) throw new Error('format');
  if (!d.seats) d = moveEmpire(d); // do verze 0.15 mělo Impérium číslo, které teď patří čtvrtému hráči
  if (!d.pads) d = { ...d, blds: d.blds.map((b) => (b.kind === 'letiste' ? { ...b, small: 1 } : b)), fog: ok(d.fog) ? d.fog.map((f) => ({ ...f, known: (f.known || []).map((k) => (k.kind === 'letiste' ? { ...k, small: 1 } : k)) })) : d.fog }; // tehdy byla letiště menší
  // Do verze 0.12 měly všechny frakce protiletadlové věže; teď umí na letadla střílet obyčejná věž.
  const swap = (b) => (b.kind === 'protiletadlova' && d.players.find((p) => p.slot === b.owner)?.faction !== 'duna' ? { ...b, kind: 'vez', target: 0 } : b); d = { ...d, blds: d.blds.map(swap), fog: ok(d.fog) ? d.fog.map((f) => ({ ...f, known: (f.known || []).map(swap) })) : d.fog };
  let settle = null; if (!d.big) ({ d, settle } = enlarge(d, createMap(d.map))); // bitva z doby, kdy byla mapa menší
  const w = new World(createMap(d.map), d.players, d.seed, ok(d.fog));
  if (![...d.units, ...(d.nest ?? [])].every((u) => Object.hasOwn(UNITS, u.type) && num(u, 'id', 'x', 'z', 'hp') && w.player(u.owner) && (u.load ?? []).every((q) => Object.hasOwn(UNITS, q.type) && num(q, 'id', 'hp'))) || !d.blds.every((b) => Object.hasOwn(BUILDINGS, b.kind) && num(b, 'id', 'i', 'j', 'hp') && w.player(b.owner))) throw new Error('format');
  for (const k of PLAIN) if (k in d) w[k] = d[k];
  for (const k of SETS) w[k] = new Set(d[k]);
  for (const o of d.units) { const u = fill({ ...o, def: UNITS[o.type] }, { xp: 0, lvl: 0, calm: 0, rest: 9, ...FRESH }); loadDefs(u); w.units.set(u.id, u); w.list.push(u); }
  for (const o of d.nest ?? []) w.nest.push(loadDefs(fill({ ...o, def: UNITS[o.type] }, FRESH)));
  const def = (o) => defOf(o.f || w.player(o.owner)?.faction, o.kind, o.lv, o.small);
  for (const o of d.blds) { const b = fill({ ...o, def: def(o) }, { charge: 0, hold: false, crew: 0, since: 0, lv: 1, lift: null, ...freshBuilding(def(o)) }); w.units.set(b.id, b); w.blds.push(b); w.map.setRect(b.i, b.j, b.def.size, 1); }
  if (w.fog) for (const f of d.fog) { const g = w.fog.get(f.team); unpackGrid(f.now, g.now); unpackGrid(f.seen, g.seen); g.known = new Map(f.known.map((k) => [k.id, { ...k, def: def(k) }])); }
  for (const p of w.players) if (p.type === 'human' && p.cap < ECONOMY.cap) p.cap = ECONOMY.cap; // do verze 0.14 byl strop 45 jednotek
  for (const q of w.wrecks) q.at ??= w.time;
  // Vrtáky ze starších verzí jely pod zemí i s pěšáky: všichni vylezou na povrch.
  for (const u of [...w.list]) if (u.under || u.load.length) { const p = w.path.nearestFree(u.x, u.z), men = u.load; Object.assign(u, { under: 0, dig: null, load: [], x: p.x, z: p.z, path: null, order: { k: 'idle' }, anchor: { x: p.x, z: p.z } }); for (const m of men) { const n = w.spawn(m.type, u.owner, p.x + 2, p.z + 2); n.hp = m.hp; } }
  settle?.(w); if (!d.dozers) addDozers(w);
  return { world: w, bots: new Map(d.bots.map((b) => [b.slot, Bot.load(b)])), players: d.list };
}
// Impérium: místo 3 → 4, tým 4 → 5
function moveEmpire(d) {
  d = JSON.parse(JSON.stringify(d)); const slot = (v) => (v === 3 ? 4 : v), team = (v) => (v === 4 ? 5 : v);
  const walk = (o) => {
    if (!o || typeof o !== 'object') return; if (Array.isArray(o)) { for (const q of o) walk(q); return; }
    for (const k of ['owner', 'slot']) if (k in o) o[k] = slot(o[k]); if ('team' in o) o.team = team(o.team); if (Array.isArray(o.found)) o.found = o.found.map(team);
    for (const k in o) if (k !== 'found') walk(o[k]);
  };
  walk(d); for (const w of d.wells ?? []) w.by = slot(w.by); for (const k of SETS) d[k] = (d[k] ?? []).map(team); return d;
}
// Bitva uložená ve verzi, kde ještě stavěly sběrače: sběrače se vrátí k těžbě a každý hráč se základnou dostane buldozer.
function addDozers(w) {
  for (const u of w.list) if (u.def.cargo && u.order.k === 'build') { u.order = { k: 'mine', p: u.cargo >= u.def.cargo ? 'back' : 'go', d: 0 }; u.path = null; u.work = 0; }
  for (const p of w.players) { const b = !p.out && (w.blds.find((q) => q.owner === p.slot && q.kind === 'velitelstvi') || w.blds.find((q) => q.owner === p.slot)); if (b) w.spawn(typeOf(p.faction, 'buldozer'), p.slot, b.x - 3, b.z + b.def.radius + 4, 0); }
}
