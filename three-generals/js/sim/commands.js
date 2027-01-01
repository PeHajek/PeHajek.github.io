// Ověření příkazů od hráčů. Hostitel nikdy nevěří tomu, co přijde ze sítě.
import { HALF } from './map.js';
import { BUILDINGS, TECHS, UNITS, SKILLS } from './data.js';
import { useSkill, buyMg, vehicle } from './special.js';
import { learn, usePower, strike, leaveTunnel } from './traits.js';
import { POWERS, hasTunnel, effect } from './data.js';
import { build, work, train, cancel, research, sell, repair, upgrade } from './economy.js';
import { boardable } from './elite.js';
import { isField } from './airfield.js';

const POINT = new Set(['move', 'amove', 'patrol']);

const inMap = (c) => Number.isFinite(c.x) && Number.isFinite(c.z) && Math.abs(c.x) <= HALF && Math.abs(c.z) <= HALF;
const mine = (w, o, id) => { const b = Number.isInteger(id) ? w.units.get(id) : null; return b && b.b && o.has(b.owner) ? b : null; };
// Příkazy pro základnu
const BASE = {
  build: (w, o, c) => o.has(c.o) && Object.hasOwn(BUILDINGS, c.b) && inMap(c) && !!build(w, c.o, c.b, c.x, c.z, Array.isArray(c.ids) && c.ids.length <= 400 ? c.ids : undefined),
  train: (w, o, c) => { const b = mine(w, o, c.id); return !!b && Object.hasOwn(UNITS, c.u) && train(w, b, c.u); },
  cancel: (w, o, c) => { const b = mine(w, o, c.id); return !!b && Number.isInteger(c.i) && cancel(w, b, c.i); },
  tech: (w, o, c) => { const b = mine(w, o, c.id); return !!b && Object.hasOwn(TECHS, c.t) && research(w, b, c.t); },
  sell: (w, o, c) => { const b = mine(w, o, c.id); return !!b && sell(w, b); },
  fix: (w, o, c) => { const b = mine(w, o, c.id); return !!b && repair(w, b, Array.isArray(c.ids) && c.ids.length <= 400 ? c.ids : undefined); },
  up: (w, o, c) => { const b = mine(w, o, c.id); return !!b && upgrade(w, b); },
  learn: (w, o, c) => { const p = o.has(c.o) && w.player(c.o); return !!p && learn(w, p, String(c.p)); },
  power: (w, o, c) => { const p = o.has(c.o) && w.player(c.o); return !!p && Object.hasOwn(POWERS, c.p) && inMap(c) && usePower(w, p, c.p, c.x, c.z); },
  strike: (w, o, c) => { const b = mine(w, o, c.id); return !!b && inMap(c) && strike(w, b, c.x, c.z); },
  // Hráč určí střílně cíl, na který má střílet přednostně; t = 0 volbu zruší.
  aim: (w, o, c) => {
    const b = mine(w, o, c.id); if (!b || !b.def.range || b.prog < 1) return false; if (c.t === 0) { b.pref = 0; return true; }
    const t = Number.isInteger(c.t) ? w.units.get(c.t) : null; if (!t || t.team === b.team || t.empty || !effect(b.def, t) || !(w.visible(b.team, t) || w.fog?.get(b.team)?.known.get(t.id))) return false;
    b.pref = t.id; return true;
  },
  // Vypustí ven všechny, kdo jsou schovaní v tunelech; vyjedou u vybrané věže.
  leave: (w, o, c) => { const b = Number.isInteger(c.t) ? w.units.get(c.t) : null; return o.has(c.o) && !!b?.b && leaveTunnel(w, c.o, b); },
  // Vzdát se smí každý jen sám za sebe (owners pak obsahuje i svěřené armády, proto první místo)
  giveup: (w, o) => { const p = w.player([...o][0]); if (!p || p.out) return false; w.eliminate(p); return true; },
  rally: (w, o, c) => { const b = mine(w, o, c.id); if (!b || !inMap(c)) return false; b.rally = { x: c.x, z: c.z }; return true; },
  give: (w, o, c) => {
    if (!o.has(c.o) || c.o === c.to) return false;
    const a = w.player(c.o), b = w.player(c.to);
    if (!a || !b || a.team !== b.team || b.out || !Number.isInteger(c.n) || c.n < 1 || c.n > a.money) return false;
    a.money -= c.n; b.money += c.n; return true;
  },
};

// owners = Set míst, za která smí odesílatel velet. Vrací true, když byl příkaz proveden.
export function applyCommand(world, owners, cmd) {
  if (!cmd || typeof cmd !== 'object' || world.over) return false;
  if (BASE[cmd.k]) return BASE[cmd.k](world, owners, cmd) === true;
  if (!Array.isArray(cmd.ids) || !cmd.ids.length || cmd.ids.length > 400) return false;
  const units = [];
  for (const id of new Set(cmd.ids)) {
    const u = Number.isInteger(id) ? world.units.get(id) : null;
    if (u && !u.b && !u.under && !u.empty && owners.has(u.owner)) units.push(u);
  }
  if (!units.length) return false;
  if (POINT.has(cmd.k)) {
    if (!Number.isFinite(cmd.x) || !Number.isFinite(cmd.z)) return false;
    if (Math.abs(cmd.x) > HALF || Math.abs(cmd.z) > HALF) return false;
    world.order(units, { k: cmd.k, x: cmd.x, z: cmd.z });
    return true;
  }
  // Schopnost použije jen jedna z vybraných jednotek, druhá zůstane připravená.
  if (cmd.k === 'skill') {
    if (typeof cmd.s !== 'string' || !Object.hasOwn(SKILLS, cmd.s) || (SKILLS[cmd.s].aim && !inMap(cmd))) return false;
    const go = (u) => u.def.skill === cmd.s && useSkill(world, u, cmd.x, cmd.z); return SKILLS[cmd.s].all ? units.filter(go).length > 0 : units.some(go);
  }
  if (cmd.k === 'mg') return buyMg(world, units); // kulomet jednomu z vybraných Overloadů
  if (cmd.k === 'driver') { // Karel sestřelí řidiče vybraného vozidla
    const t = Number.isInteger(cmd.t) ? world.units.get(cmd.t) : null, l = units.filter((u) => u.def.sniper); if (!l.length || !t || t.b || t.empty || !vehicle(t) || t.team === l[0].team || !world.visible(l[0].team, t)) return false;
    world.order(l, { k: 'attack', t: t.id, drv: 1 }); return true;
  }
  if (cmd.k === 'attack') {
    const t = Number.isInteger(cmd.t) ? world.units.get(cmd.t) : null;
    const team = units[0].team, known = world.fog?.get(team)?.known.get(cmd.t);
    // Budova z paměti, která už nestojí: dojeď se na místo podívat.
    if (!t && known) { world.order(units, { k: 'amove', x: known.x, z: known.z }); return true; }
    if (!t || t.team === team || !(world.visible(team, t) || known)) return false;
    world.order(units, { k: 'attack', t: t.id });
    return true;
  }
  if (cmd.k === 'tunnel') {
    const b = Number.isInteger(cmd.t) ? world.units.get(cmd.t) : null;
    if (!b?.b || b.team !== units[0].team || b.prog < 1 || !hasTunnel(world.player(b.owner).faction, b.kind)) return false;
    world.order(units, { k: 'tunnel', t: b.id }); return true;
  }
  if (cmd.k === 'board') { // pěšák do prázdného vozidla, je jedno čí bylo
    const t = Number.isInteger(cmd.t) ? world.units.get(cmd.t) : null, l = units.filter((u) => boardable(u, t)); if (!l.length || !world.visible(l[0].team, t)) return false;
    world.order(l, { k: 'board', t: t.id }); return true;
  }
  if (cmd.k === 'land') { // letadla na letiště; bez čísla na nejbližší volné
    const l = units.filter((u) => u.def.air), b = Number.isInteger(cmd.t) ? world.units.get(cmd.t) : null; if (!l.length || (cmd.t !== undefined && (!b?.b || !isField(b) || b.team !== l[0].team))) return false;
    world.order(l, { k: 'land', t: b?.id }); return l.some((u) => u.pad);
  }
  if (cmd.k === 'work') { // buldozery na rozestavěnou nebo poškozenou budovu
    const b = Number.isInteger(cmd.t) ? world.units.get(cmd.t) : null, h = units.filter((u) => u.def.dozer && u.owner === b?.owner);
    if (!b?.b || (b.prog >= 1 && b.hp >= b.def.hp) || !h.length) return false; work(h, b); return true;
  }
  if (cmd.k === 'mine') {
    const d = world.deposits.find((q) => q.id === cmd.d && q.left > 0), h = units.filter((u) => u.def.cargo);
    if (!d || !h.length) return false;
    world.order(h, { k: 'mine', d: d.id }); return true;
  }
  if (cmd.k === 'stop') { world.order(units, { k: 'stop' }); return true; }
  return false;
}
