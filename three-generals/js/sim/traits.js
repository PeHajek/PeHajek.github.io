// Vlastnosti frakcí, zkušenosti jednotek, schopnosti velitele a ničivé zbraně. Funkce pracují nad světem (World).
import { EFFECT, LEVELS, RANKS, POWERS, SUPER, UNITS, powersOf, typeOf, hasTunnel } from './data.js';
import { edge } from './place.js';
import { blockedBlast } from './special.js';

const TICK = 10; // kroků mezi přepočty vlastností (0,5 s)
const DIVE = 4; // za jak dlouho po výstřelu nebo zásahu se ponorka znovu ponoří
const HIDE = 3, SPOT = 10, HORDE = 5; // za jak dlouho se jednotka zamaskuje, odkud ji nepřítel uvidí, kolik jednotek je přesila
const D = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const facOf = (w, u) => w.player(u.owner).faction;

// ---- Zkušenosti ----
// worth = cena zničené části cíle. Učí se jednotka i její velitel.
export function gain(w, by, worth) {
  const p = w.player(by.owner); if (!p || worth <= 0) return;
  p.xp += worth; while (p.rank < RANKS.length && p.xp >= RANKS[p.rank]) { p.rank++; p.points++; }
  const u = by.from && w.units.get(by.from); if (!u || u.b || u.lvl >= 3) return;
  u.xp += worth * (p.faction === 'unie' ? 1.4 : 1);
  while (u.lvl < 3 && u.xp >= u.def.cost * LEVELS[u.lvl + 1].need) { u.lvl++; u.hp = Math.min(u.def.hp, u.hp + u.def.hp * 0.25); w.events.push({ e: 'level', id: u.id, owner: u.owner, x: u.x, z: u.z, lvl: u.lvl }); }
}

// ---- Vlastnosti frakcí ----
export function stepTraits(w, dt) {
  w.zones = w.zones.filter((z) => z.until > w.time); w.eyes = w.eyes.filter((z) => z.until > w.time);
  for (const u of w.list) { u.calm = u.v > 0.4 ? 0 : u.calm + dt; u.rest += dt; if (u.def.sub) u.hid = u.rest >= DIVE ? 1 : 0; else if (u.calm < HIDE) u.hid = 0; }
  if (w.tick++ % TICK) return;
  const t = dt * TICK;
  for (const u of w.list) {
    const f = facOf(w, u); let heal = LEVELS[u.lvl].heal; u.horde = u.home = u.slow = 0;
    for (const z of w.zones) if (z.team !== u.team && D(z, u) < z.r) u.slow = 1;
    if (f === 'unie' && u.def.air && u.hp < u.def.hp && w.blds.some((b) => b.kind === 'letiste' && b.team === u.team && b.prog >= 1 && D(b, u) < 26)) heal += 0.04;
    else if (f === 'imperium' && u.rest > 8) heal += 0.008;
    else if (f === 'dynastie' && u.def.damage) { let n = 0; w.near(u.x, u.z, 14, (q) => { if (q.owner === u.owner && q.def.damage && D(q, u) < 14) n++; }); u.horde = n >= HORDE ? 1 : 0; } else if (f === 'duna') {
      u.home = w.blds.some((b) => b.owner === u.owner && edge(b, u.x, u.z) < 26) ? 1 : 0;
      if (u.def.damage && !u.def.sea && u.calm >= HIDE && u.rest >= HIDE) u.hid = 1;
      if (!u.def.air && !u.under) scrap(w, u);
    }
    // Přístav opravuje lodě, které u něj kotví a nebojují.
    if (u.def.sea && u.rest > 3 && u.hp < u.def.hp && w.blds.some((b) => b.kind === 'pristav' && b.team === u.team && b.prog >= 1 && edge(b, u.x, u.z) < 16)) heal += 0.03;
    if (heal && u.hp < u.def.hp) u.hp = Math.min(u.def.hp, u.hp + u.def.hp * heal * t);
    // Zamaskovanou jednotku odhalí jen nepřítel, který přijde blízko, ponorku jen sonar (člun, ponorka, přístav).
    if (u.def.sub) { const S = new Set(); w.near(u.x, u.z, 34, (q) => { if (q.team !== u.team && q.def.sonar && D(q, u) < q.def.sonar) S.add(q.team); }); for (const b of w.blds) if (b.team !== u.team && b.def.sonar && b.prog >= 1 && edge(b, u.x, u.z) < b.def.sonar) S.add(b.team); u.found = u.hid ? [...S].sort() : null; } else u.found = u.hid ? [...new Set(w.players.filter((p) => p.team !== u.team).map((p) => p.team))].filter((team) => { let s = false; w.near(u.x, u.z, SPOT, (q) => { if (q.team === team && D(q, u) < SPOT) s = true; }); return s || w.blds.some((b) => b.team === team && edge(b, u.x, u.z) < SPOT); }) : null;
  }
}
// Duna rozebírá vraky: část ceny zničeného stroje si vezme ten, kdo k němu dojede první.
function scrap(w, u) {
  for (const x of w.wrecks) if (!x.used && Math.abs(x.x - u.x) < 3.5 && Math.abs(x.z - u.z) < 3.5) {
    x.used = 1; const p = w.player(u.owner), n = Math.round(UNITS[x.type].cost * 0.16 * p.income); p.money += n; p.earned += n; w.events.push({ e: 'scrap', owner: u.owner, x: x.x, z: x.z, n });
  }
}

// ---- Tunely Duny ----
export const tunnels = (w, team) => w.blds.filter((b) => b.team === team && b.prog >= 1 && hasTunnel(w.player(b.owner).faction, b.kind));
// Pošle jednotky nejbližším tunelem k vybrané věži; když je to delší než cesta po povrchu, jedou normálně.
export function sendTunnel(w, units, exit) {
  const ground = units.filter((u) => !u.def.air && !u.def.sea), rest = [];
  for (const u of ground) {
    const a = tunnels(w, u.team).reduce((p, b) => (!p || D(b, u) < D(p, u) ? b : p), null);
    if (!a || a.id === exit.id || D(a, u) + 12 > D(exit, u)) { rest.push(u); continue; }
    u.order = { k: 'tunnel', a: a.id, t: exit.id }; u.target = 0; u.tries = 0; u.still = 0; const g = Math.atan2(u.x - a.x, u.z - a.z); w.route(u, a.x + Math.sin(g) * 4.5, a.z + Math.cos(g) * 4.5);
  }
  const m = [...rest, ...units.filter((u) => u.def.air || u.def.sea)]; if (m.length) w.order(m, { k: 'move', x: exit.x, z: exit.z + 6 });
}
// Jednotka dojela ke vchodu: vyjede u cílové věže.
export function tunnelArrive(w, u) {
  const a = w.units.get(u.order.a), b = w.units.get(u.order.t); u.order = { k: 'idle' }; u.anchor = { x: u.x, z: u.z };
  if (!a || !b || edge(a, u.x, u.z) > 12) return;
  w.events.push({ e: 'dig', x: u.x, z: u.z, team: u.team }); const g = w.random() * 6.283, p = w.path.nearestFree(b.x + Math.sin(g) * 6, b.z + Math.cos(g) * 6);
  u.x = p.x; u.z = p.z; u.lx = p.x; u.lz = p.z; u.v = 0; u.anchor = { x: p.x, z: p.z }; w.events.push({ e: 'dig', x: u.x, z: u.z, team: u.team });
}

// ---- Schopnosti velitele ----
export function learn(w, p, key) {
  if (p.out || !powersOf(p.faction).includes(key) || key in p.powers || p.points < POWERS[key].cost) return false;
  p.points -= POWERS[key].cost; p.powers[key] = 0; return true;
}
const salvo = (w, p, o) => w.blasts.push({ owner: p.slot, team: p.team, ...o });
export function usePower(w, p, key, x, z) {
  const P = POWERS[key]; if (!P || p.out || !(key in p.powers) || p.powers[key] > w.time || (P.see && !w.sees(p.team, x, z))) return false;
  const R = () => w.random(), at = w.time, scatter = (r) => { const a = R() * 6.283, q = Math.sqrt(R()) * r; return { x: x + Math.sin(a) * q, z: z + Math.cos(a) * q }; };
  const drop = (list) => { for (const type of list) { const s = scatter(5), u = w.spawn(type, p.slot, s.x, s.z, 0); p.made++; w.events.push({ e: 'dig', x: u.x, z: u.z, team: p.team }); } };
  if (key === 'pruzkum') { w.eyes.push({ team: p.team, x, z, r: P.r, until: at + 15 }); w.fogIn = 0; } else if (key === 'oprava') {
    for (const u of w.units.values()) if (u.team === p.team && D(u, { x, z }) < P.r && (!u.b || u.prog >= 1)) u.hp = Math.min(u.def.hp, u.hp + u.def.hp * (u.b ? 0.25 : 0.45));
  } else if (key === 'nalet') {
    const home = w.blds.find((b) => b.owner === p.slot) || { x: 0, z: 0 }, a = Math.atan2(x - home.x, z - home.z); for (let i = 0; i < 4; i++) salvo(w, p, { at: at + 3 + i * 0.22, x: x + Math.sin(a) * (i - 1.5) * 6, z: z + Math.cos(a) * (i - 1.5) * 6, r: 7, dmg: 300, k: 'bomba' });
  } else if (key === 'palba') for (let i = 0; i < 15; i++) salvo(w, p, { at: at + 2.5 + i * 0.34, ...scatter(14), r: 5.5, dmg: 125, k: 'granat' });
  else if (key === 'boure') w.zones.push({ team: p.team, x, z, r: P.r, until: at + 14 });
  else drop(key === 'drony' ? Array(3).fill('zvlastni_unie') : key === 'posily' ? [...Array(2).fill(typeOf(p.faction, 'tank')), ...Array(3).fill(typeOf(p.faction, 'strelec'))] : [...Array(4).fill('raketak_duna'), 'zvlastni_duna']);
  p.powers[key] = at + P.cd; w.events.push({ e: 'power', owner: p.slot, team: p.team, key, x, z }); return true;
}

// ---- Ničivé zbraně ----
export function strike(w, b, x, z) {
  if (b.kind !== 'zbran' || b.prog < 1 || b.charge > 0) return false; const p = w.player(b.owner); if (p.ratio < 1) return false;
  b.charge = SUPER.charge; w.strikes.push({ id: w.nextId++, owner: b.owner, team: b.team, f: p.faction, x, z, at: w.time + SUPER.warn }); return true;
}
export function stepBlasts(w) {
  for (const s of w.strikes) if (s.at <= w.time) {
    s.done = 1; const p = { slot: s.owner, team: s.team }, t = w.time, add = (o) => salvo(w, p, { big: 1, x: s.x, z: s.z, ...o }), at = (r) => { const a = w.random() * 6.283, q = Math.sqrt(w.random()) * r; return { x: s.x + Math.sin(a) * q, z: s.z + Math.cos(a) * q }; };
    if (s.f === 'unie') for (let i = 0; i < 12; i++) add({ at: t + i * 0.35, r: 12, dmg: 230, k: 'paprsek' });
    else if (s.f === 'dynastie') for (let i = 0; i < 9; i++) add({ at: t + i * 0.3, ...(i ? at(17) : {}), r: 11, dmg: 450, k: 'raketa' });
    else if (s.f === 'duna') for (let i = 0; i < 4; i++) add({ at: t + i * 0.8, r: 25, dmg: 520, k: 'otres', soft: 0.35 });
    else for (let i = 0; i < 10; i++) add({ at: t + i * 0.32, ...(i ? at(16) : {}), r: 10, dmg: 430, k: 'delo' });
  }
  w.strikes = w.strikes.filter((s) => !s.done);
  if (!w.blasts.length) return; const due = w.blasts.filter((b) => b.at <= w.time); if (!due.length) return; w.blasts = w.blasts.filter((b) => b.at > w.time);
  for (const b of due) { if (w.domes.length && blockedBlast(w, b)) continue; w.events.push({ e: 'blast', x: b.x, z: b.z, r: b.r, k: b.k, big: b.big ? 1 : 0 }); splash(w, b, b.x, b.z, b.r, b.dmg, 'vybuch', b.soft); }
}
// Výbuch zasáhne všechny nepřátele v okruhu, na kraji slaběji. soft = násobek proti jednotkám
export function splash(w, by, x, z, r, dmg, weapon, soft = 1) {
  const hit = []; w.near(x, z, r + 3.6, (u) => { if (u.team !== by.team && EFFECT[weapon][u.def.armor]) { const d = Math.max(0, Math.hypot(u.x - x, u.z - z) - u.def.radius); if (d < r) hit.push([u, (1 - (d / r) * 0.6) * soft]); } });
  for (const b of w.blds) if (b.team !== by.team) { const d = edge(b, x, z); if (d < r) hit.push([b, 1 - (d / r) * 0.6]); }
  for (const [u, k] of hit) if (w.units.has(u.id)) w.damage(u, dmg * k, { ...by, w: weapon });
  return hit.length;
}
