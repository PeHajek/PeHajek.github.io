// Vlastnosti frakcí, zkušenosti jednotek, schopnosti velitele a ničivé zbraně. Funkce pracují nad světem (World).
import { EFFECT, LEVELS, RANKS, POWERS, SUPER, STRIKE, TUNNEL, MEND, UNITS, GHOST, powersOf, typeOf, hasTunnel, tunnelSize, armorOf, isTank } from './data.js';
import { edge } from './place.js';
import { blockedBlast, vehicle } from './special.js';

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
  for (const u of w.list) { u.calm = u.v > 0.4 ? 0 : u.calm + dt; u.rest += dt; if (u.def.sub) u.hid = u.rest >= DIVE ? 1 : 0; else if (u.def.ghost || u.def.cloak) u.hid = u.rest >= (u.def.cloak || GHOST) ? 1 : 0; else if (u.calm < HIDE) u.hid = 0; }
  if (w.tick++ % TICK) return;
  const t = dt * TICK, sand = [];
  // Písečná bouře: obrušuje a zpomaluje nepřátele, věže uvnitř nevidí na cíl.
  for (const z of w.zones) { for (const b of w.blds) if (b.team !== z.team && edge(b, z.x, z.z) < z.r) { b.blind = w.time + t + 0.2; sand.push([b, z]); } for (const u of w.list) if (u.team !== z.team && D(z, u) < z.r) sand.push([u, z]); }
  for (const u of w.list) {
    if (u.empty) { u.horde = u.home = u.slow = 0; continue; } const f = facOf(w, u); let heal = LEVELS[u.lvl].heal; u.horde = u.home = u.slow = 0;
    for (const z of w.zones) if (z.team !== u.team && D(z, u) < z.r) u.slow = 1;
    if (u.land >= 1) heal += f === 'unie' ? 0.06 : 0.03; else if (f === 'unie' && u.def.air && u.hp < u.def.hp && w.blds.some((b) => b.kind === 'letiste' && b.team === u.team && b.prog >= 1 && D(b, u) < 26)) heal += 0.04;
    else if (f === 'imperium' && u.rest > 8) heal += 0.008;
    else if (f === 'dynastie' && u.def.damage) { let n = 0; w.near(u.x, u.z, 14, (q) => { if (q.owner === u.owner && q.def.damage && D(q, u) < 14) n++; }); u.horde = n >= HORDE ? 1 : 0; } else if (f === 'duna') {
      u.home = w.blds.some((b) => b.owner === u.owner && edge(b, u.x, u.z) < 26) ? 1 : 0;
      if ((u.def.damage || u.def.seize) && !u.def.sea && !u.def.air && !u.def.ghost && u.calm >= HIDE && u.rest >= HIDE) u.hid = 1;
      if (!u.def.air && !u.under) scrap(w, u);
    }
    // Přístav opravuje lodě, které u něj kotví a nebojují.
    if (u.def.sea && u.rest > 3 && u.hp < u.def.hp && w.blds.some((b) => b.kind === 'pristav' && b.team === u.team && b.prog >= 1 && edge(b, u.x, u.z) < 16)) heal += 0.03;
    // Vozidla se opraví u továrny, vojáci se vyléčí u kasáren. Jen když zrovna nebojují.
    const shop = u.def.walk ? 'kasarna' : vehicle(u) ? 'tovarna' : ''; u.mend = shop && u.hp < u.def.hp && u.rest > 3 && w.blds.some((b) => b.kind === shop && b.team === u.team && b.prog >= 1 && D(b, u) < b.def.radius + MEND.r) ? 1 : 0; if (u.mend) heal += MEND.k;
    // Velitelský tank opravuje přátelské tanky kolem sebe. Víc velitelských tanků nepomáhá víc a sám sebe neopraví.
    if (isTank(u.def) && u.hp < u.def.hp) { let by = 0; w.near(u.x, u.z, 15, (q) => { const F = q.def.fixer; if (F && q !== u && q.team === u.team && !q.empty && D(q, u) <= F.r) by = F.k; }); if (by) { heal += by; u.mend ||= 1; } }
    if (heal && u.hp < u.def.hp) u.hp = Math.min(u.def.hp, u.hp + u.def.hp * heal * t);
    // Zamaskovanou jednotku odhalí jen nepřítel, který přijde blízko, ponorku jen sonar (člun, ponorka, přístav).
    if (u.def.sub) { const S = new Set(); w.near(u.x, u.z, 34, (q) => { if (q.team !== u.team && q.def.sonar && D(q, u) < q.def.sonar) S.add(q.team); }); for (const b of w.blds) if (b.team !== u.team && b.def.sonar && b.prog >= 1 && edge(b, u.x, u.z) < b.def.sonar) S.add(b.team); u.found = u.hid ? [...S].sort() : null; } else u.found = u.hid ? [...new Set(w.players.filter((p) => p.team !== u.team).map((p) => p.team))].filter((team) => { const R = u.def.spot || SPOT; let s = false; w.near(u.x, u.z, R, (q) => { if (q.team === team && !q.empty && D(q, u) < R) s = true; }); return s || w.blds.some((b) => b.team === team && edge(b, u.x, u.z) < R); }) : null;
  }
  for (const [u, z] of sand) if (w.units.has(u.id)) w.damage(u, POWERS.boure.hurt * t, { owner: z.owner ?? -1, team: z.team, from: 0, w: 'pisek' });
}
// Duna rozebírá vraky: část ceny zničeného stroje si vezme ten, kdo k němu dojede první.
function scrap(w, u) {
  for (const x of w.wrecks) if (!x.used && Math.abs(x.x - u.x) < 3.5 && Math.abs(x.z - u.z) < 3.5) {
    x.used = 1; const p = w.player(u.owner), n = Math.round(UNITS[x.type].cost * 0.16 * p.income); p.money += n; p.earned += n; w.events.push({ e: 'scrap', owner: u.owner, x: x.x, z: x.z, n });
  }
}

// ---- Tunely Duny ----
export const tunnels = (w, team) => w.blds.filter((b) => b.team === team && b.prog >= 1 && hasTunnel(w.player(b.owner).faction, b.kind));
const places = (l) => l.reduce((n, u) => n + tunnelSize(u.def), 0), inside = (w, owner) => w.nest.filter((u) => u.owner === owner && !u.in.to);
export const tunnelRoom = (w, owner) => TUNNEL.cap - places(inside(w, owner));
const gateOf = (b) => ({ x: b.x, z: b.z + b.def.radius + 1.6 }); // vchod je na přední straně věže
const nearestHole = (w, team, p) => tunnels(w, team).reduce((a, b) => (!a || D(b, p) < D(a, p) ? b : a), null);
// Jednotky dojedou ke vchodu a schovají se uvnitř. Věže tvoří jednu síť, proto vjedou do té nejbližší.
// pass = tunelem jen projedou a u věže b hned vyjedou (počítač při útoku).
export function sendTunnel(w, units, b, pass) {
  const ground = units.filter((u) => !u.def.air && !u.def.sea), rest = units.filter((u) => u.def.air || u.def.sea), room = {};
  for (const u of [...ground].sort((p, q) => D(p, b) - D(q, b) || p.id - q.id)) {
    const a = nearestHole(w, u.team, u), near = a && a.id !== b.id && D(a, u) + 12 < D(b, u) ? a : b;
    if (pass && near === b) { rest.push(u); continue; } // po povrchu je to blíž
    room[u.owner] ??= tunnelRoom(w, u.owner) - places(w.list.filter((q) => q.owner === u.owner && q.order.k === 'tunnel' && !q.order.t && !ground.includes(q)));
    if (!pass) { const n = tunnelSize(u.def); if (room[u.owner] < n) { if (u.order.k === 'tunnel') u.order = { k: 'idle' }; continue; } room[u.owner] -= n; } // už se nevejde, zůstane stát
    u.order = { k: 'tunnel', a: near.id, t: pass ? b.id : 0 }; u.target = 0; u.tries = 0; u.still = 0; const g = gateOf(near); w.route(u, g.x, g.z);
  }
  if (rest.length) w.order(rest, { k: 'move', x: b.x, z: b.z + 6 });
}
function enter(w, u, a) {
  w.units.delete(u.id); w.list.splice(w.list.indexOf(u), 1); const c = w.grid[w.hashOf(u.x, u.z)], i = c.indexOf(u); if (i >= 0) c.splice(i, 1);
  const t = u.order.t ? w.units.get(u.order.t) : null; u.in = { x: a.x, z: a.z, to: t ? t.id : 0, at: t ? w.time + 0.5 + D(a, t) / TUNNEL.speed : 0 };
  Object.assign(u, { order: { k: 'idle' }, path: null, target: 0, v: 0, vx: 0, vz: 0, hid: 0, slow: 0, horde: 0 }); w.nest.push(u); w.events.push({ e: 'dig', x: u.x, z: u.z, team: u.team });
}
function emerge(w, u, at, back) {
  const p = w.path.nearestFree(at.x, at.z); w.nest.splice(w.nest.indexOf(u), 1); u.in = null; Object.assign(u, { x: p.x, z: p.z, lx: p.x, lz: p.z, h: 0, th: 0, still: 0, tries: 0, anchor: { x: p.x, z: p.z }, order: { k: 'idle' } });
  w.units.set(u.id, u); w.list.push(u); w.events.push({ e: 'dig', x: u.x, z: u.z, team: u.team });
  w.order([u], { k: 'amove', x: at.x + (w.random() - 0.5) * 13, z: at.z + 4 + w.random() * 8 - (back || 0) });
}
// Hráč pustí ven všechny své schované jednotky u věže b.
export function leaveTunnel(w, owner, b) {
  const p = w.player(owner); if (!p || b.team !== p.team || b.prog < 1 || !hasTunnel(w.player(b.owner).faction, b.kind)) return false;
  const all = w.nest.filter((u) => u.owner === owner), late = w.list.filter((u) => u.owner === owner && u.order.k === 'tunnel' && !u.order.t);
  for (const u of all) if (u.in.to !== b.id) { u.in.to = b.id; u.in.at = w.time + 0.3 + D(u.in, b) / TUNNEL.speed; }
  // Rozkaz platí i pro ty, kdo teprve vcházejí: u téhož vstupu zůstanou venku, od jiného tunelem rovnou projedou.
  for (const u of late) if (u.order.a === b.id) { u.order = { k: 'idle' }; u.path = null; u.anchor = { x: u.x, z: u.z }; } else u.order.t = b.id;
  return all.length + late.length > 0;
}
export function stepTunnels(w, dt) {
  for (const u of w.list.filter((q) => q.order.k === 'tunnel')) {
    const o = u.order, a = w.units.get(o.a); if (!a) { u.order = { k: 'idle' }; u.path = null; u.anchor = { x: u.x, z: u.z }; continue; }
    const e = edge(a, u.x, u.z), by = D(gateOf(a), u) < 2.6 + u.def.radius, wait = (!u.path && e <= 7) || (e <= 9 && (o.w = (o.w || 0) + dt) > 2.5); // vstupuje se dveřmi; kdo se u nich mačká s ostatními, toho po chvíli vtáhnou dovnitř
    if (!by && !u.path && !wait) { const g = gateOf(a); w.route(u, g.x, g.z); continue; } if (!by && !wait) continue;
    u.path = null; if ((a.gate || 0) > w.time) continue; if (!o.t && tunnelRoom(w, u.owner) < tunnelSize(u.def)) { u.order = { k: 'idle' }; u.anchor = { x: u.x, z: u.z }; continue; }
    a.gate = w.time + TUNNEL.gap; enter(w, u, a);
  }
  for (const u of [...w.nest]) {
    u.hp = Math.min(u.def.hp, u.hp + u.def.hp * TUNNEL.heal * dt); if (!u.in.to) continue; let b = w.units.get(u.in.to);
    if (!b) { b = nearestHole(w, u.team, u.in); if (!b) continue; u.in.to = b.id; } // cílová věž padla, vyjede u jiné
    if (w.time < u.in.at || (b.gate || 0) > w.time) continue; b.gate = w.time + TUNNEL.gap; emerge(w, u, gateOf(b));
  }
}
// Padla poslední věž: kdo byl uvnitř, vyleze z trosek.
export function closeTunnel(w, b, team = b.team) { if ((team !== b.team || hasTunnel(w.player(b.owner).faction, b.kind)) && !tunnels(w, team).length) for (const u of w.nest.filter((q) => q.team === team)) emerge(w, u, { x: b.x + (w.random() - 0.5) * 5, z: b.z + (w.random() - 0.5) * 5 }, 4); }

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
  else if (key === 'boure') w.zones.push({ owner: p.slot, team: p.team, x, z, r: P.r, until: at + P.dur });
  else drop(key === 'drony' ? Array(3).fill('zvlastni_unie') : key === 'posily' ? [...Array(2).fill(typeOf(p.faction, 'tank')), ...Array(3).fill(typeOf(p.faction, 'strelec'))] : [...Array(4).fill('raketak_duna'), 'zvlastni_duna']);
  p.powers[key] = at + P.cd; w.events.push({ e: 'power', owner: p.slot, team: p.team, key, x, z }); return true;
}

// ---- Ničivé zbraně ----
export function strike(w, b, x, z) {
  if (b.kind !== 'zbran' || b.prog < 1 || b.charge > 0) return false; const p = w.player(b.owner); if (p.ratio < 1) return false;
  b.charge = SUPER.charge; w.strikes.push({ id: w.nextId++, owner: b.owner, team: b.team, f: b.f || p.faction, x, z, at: w.time + SUPER.warn }); return true;
}
export function stepBlasts(w) {
  for (const s of w.strikes) if (s.at <= w.time) {
    s.done = 1; const p = { slot: s.owner, team: s.team }, t = w.time, add = (o) => salvo(w, p, { big: 1, x: s.x, z: s.z, ...o }), at = (r) => { const a = w.random() * 6.283, q = Math.sqrt(w.random()) * r; return { x: s.x + Math.sin(a) * q, z: s.z + Math.cos(a) * q }; };
    const S = STRIKE[s.f]; for (let i = 0; i < S.n; i++) add({ at: t + i * S.gap, ...(i && S.area ? at(S.area) : {}), r: S.r, dmg: S.dmg, k: S.k, fade: S.fade });
  }
  w.strikes = w.strikes.filter((s) => !s.done);
  if (!w.blasts.length) return; const due = w.blasts.filter((b) => b.at <= w.time); if (!due.length) return; w.blasts = w.blasts.filter((b) => b.at > w.time);
  for (const b of due) { if (w.domes.length && blockedBlast(w, b)) continue; w.events.push({ e: 'blast', x: b.x, z: b.z, r: b.r, k: b.k, big: b.big ? 1 : 0 }); splash(w, b, b.x, b.z, b.r, b.dmg, 'vybuch', b.fade); }
}
// Výbuch zasáhne všechny nepřátele v okruhu, na kraji slaběji. fade = jak rychle slábne: 0 vůbec, víc než 1 prudce; bez něj na kraji zbude 40 %
export function splash(w, by, x, z, r, dmg, weapon, fade, skip) {
  const power = (d) => (fade === undefined ? 1 - (d / r) * 0.6 : (1 - d / r) ** fade);
  const hit = []; w.near(x, z, r + 3.6, (u) => { if (u.team !== by.team && EFFECT[weapon][armorOf(u)]) { const d = Math.max(0, Math.hypot(u.x - x, u.z - z) - u.def.radius); if (d < r) hit.push([u, power(d)]); } });
  for (const b of w.blds) if (b.team !== by.team) { const d = edge(b, x, z); if (d < r) hit.push([b, power(d)]); }
  for (const [u, k] of hit) if (u !== skip && w.units.has(u.id)) w.damage(u, dmg * k, { ...by, w: weapon });
  return hit.length;
}
