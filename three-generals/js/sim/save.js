// Uložení a načtení celé bitvy. Uložená data jsou prostý JSON, po načtení bitva pokračuje přesně stejně.
import { UNITS, BUILDINGS, FACTIONS } from './data.js';
import { MAPS, createMap } from './map.js';
import { World } from './world.js';
import { Bot } from './ai.js';
import { packGrid, unpackGrid } from './fog.js';

export const SAVE_FORMAT = 1; // zvyš, když se staré uložené hry nedají načíst
const strip = ({ def, ...o }) => o;
const PLAIN = ['time', 'nextId', 'seed', 'over', 'rubble', 'deposits', 'shells', 'wrecks', 'fogIn'], SETS = ['hadTeams', 'hadBase', 'outTeams', 'bare'];

export function packBattle({ world: w, bots, players }) {
  const d = { f: SAVE_FORMAT, map: w.map.id, players: w.players, list: players, units: w.list.map(strip), blds: w.blds.map(strip), bots: [...bots.values()].map((b) => b.save()) };
  for (const k of PLAIN) d[k] = w[k];
  for (const k of SETS) d[k] = [...w[k]];
  if (w.fog) d.fog = [...w.fog].map(([team, f]) => ({ team, now: packGrid(f.now), seen: packGrid(f.seen), known: [...f.known.values()].map(strip) }));
  return JSON.parse(JSON.stringify(d));
}

export function unpackBattle(d) {
  if (d?.f !== SAVE_FORMAT || !Object.hasOwn(MAPS, d.map)) throw new Error('format');
  const ok = (l) => Array.isArray(l), num = (o, ...k) => k.every((q) => Number.isFinite(o[q]));
  if (![d.players, d.list, d.units, d.blds, d.bots, d.rubble, d.deposits, d.shells, d.wrecks].every(ok)) throw new Error('format');
  if (![...d.players, ...d.list].every((p) => Object.hasOwn(FACTIONS, p.faction))) throw new Error('format');
  const w = new World(createMap(d.map), d.players, d.seed, ok(d.fog));
  if (!d.units.every((u) => Object.hasOwn(UNITS, u.type) && num(u, 'id', 'x', 'z', 'hp') && w.player(u.owner)) || !d.blds.every((b) => Object.hasOwn(BUILDINGS, b.kind) && num(b, 'id', 'i', 'j', 'hp') && w.player(b.owner))) throw new Error('format');
  for (const k of PLAIN) if (k in d) w[k] = d[k];
  for (const k of SETS) w[k] = new Set(d[k]);
  for (const o of d.units) { const u = { ...o, def: UNITS[o.type] }; w.units.set(u.id, u); w.list.push(u); }
  for (const o of d.blds) { const b = { ...o, def: BUILDINGS[o.kind] }; w.units.set(b.id, b); w.blds.push(b); w.map.setRect(b.i, b.j, b.def.size, 1); }
  if (w.fog) for (const f of d.fog) { const g = w.fog.get(f.team); unpackGrid(f.now, g.now); unpackGrid(f.seen, g.seen); g.known = new Map(f.known.map((k) => [k.id, { ...k, def: BUILDINGS[k.kind] }])); }
  return { world: w, bots: new Map(d.bots.map((b) => [b.slot, Bot.load(b)])), players: d.list };
}
