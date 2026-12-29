// Stíhačka, výbušný vůz a hacker. Funkce pracují nad světem (World).
import { HACK, LEVELS, BOMB, SUPER, flying, effect, defOf, hasTunnel } from './data.js';
import { edge } from './place.js';
import { cancel } from './economy.js';
import { gain, splash, closeTunnel } from './traits.js';

const D = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const rest = (u) => { u.order = { k: 'idle' }; u.path = null; u.anchor = { x: u.x, z: u.z }; };

// ---- Stíhačka: pořád letí. Nalétne na cíl, vystřelí rakety, přeletí ho a obloukem se vrací. ----
export function thinkJet(w, u, dt) {
  u.reload -= dt; u.scan -= dt; const o = u.order; let t = u.target ? w.units.get(u.target) : null;
  if (t && (t.team === u.team || (t.empty && o.k !== 'attack') || (!t.b && !w.visible(u.team, t)))) t = null;
  if (u.target && !t) { u.target = 0; u.run = null; u.scan = 0; if (o.k === 'attack') { u.order = { k: 'idle' }; u.anchor = { x: u.x, z: u.z }; } else if (o.k === 'amove' || o.k === 'patrol') w.route(u, o.x, o.z); }
  if (o.k === 'move' || o.k === 'tunnel' || o.k === 'land') { u.target = 0; u.run = null; return; }
  // Letadla mají přednost, proto se po nich dívá, i když už útočí na něco na zemi.
  if (o.k !== 'attack' && u.scan <= 0 && (!t || !flying(t))) { u.scan = 0.4 + w.random() * 0.2; const n = w.acquire(u, o.k === 'idle' ? 44 : 52), e = n && w.units.get(n); if (e && (!t || flying(e))) { if (u.target !== n) u.run = null; u.target = n; t = e; } }
  if (!t) return;
  const d = D(t, u), k = t.b ? 0 : Math.min(1, d / u.def.shell), a = Math.atan2(t.x + t.vx * k - u.x, t.z + t.vz * k - u.z), off = Math.abs(wrap(a - u.h)), r = (u.run ||= { out: 0, h: u.h });
  if (r.out) { if (d > BOMB.near || off < 0.4) r.out = 0; return; } // odlétá, aby se měla kde otočit
  r.h = a; if (u.reload <= 0 && !(u.land > 0.3) && off < 0.32 && w.canShoot(u, t)) w.fire(u, t, t.x, t.z, d / u.def.shell);
  if (d < 11 && !flying(t)) { r.out = 1; r.h = u.h; } else if (d < 7) { r.out = 1; r.h = u.h; }
}

// ---- Výbušný vůz: jakmile narazí na nepřítele, vybouchne. Když ho rozstřílí dřív, vybouchne slaběji. ----
export function thinkCharge(w, u, dt) {
  u.th = u.h; u.scan -= dt; const o = u.order, R = u.def.radius; let hit = false;
  w.near(u.x, u.z, R + 4.5, (e) => { if (e.team !== u.team && !e.empty && effect(u.def, e) > 0 && D(e, u) < R + e.def.radius + 0.9) hit = true; });
  // Budova: vybuchne u zdi. Když blíž nedojede (úzké místo, skála), stačí, že na ni výbuch dosáhne.
  if (hit || w.blds.some((b) => { const d = b.team !== u.team ? edge(b, u.x, u.z) : 99; return d < R + 0.6 || (b.id === u.target && (d < R + 1.3 || (!u.path && d < u.def.boom.r - 2))); })) return detonate(w, u);
  // Rozkaz jet na cizí budovu nebo těsně k ní je útok na ni.
  if ((o.k === 'move' || o.k === 'amove') && u.scan <= 0) { const b = w.blds.find((q) => q.team !== u.team && edge(q, o.x, o.z) < 4.6 && w.visible(u.team, q)); if (b) { u.order = { k: 'attack' }; u.target = b.id; u.chaseT = 0; return; } if (o.k === 'move') u.scan = 0.4; }
  let t = u.target ? w.units.get(u.target) : null; if (t && (t.team === u.team || t.empty || !effect(u.def, t) || (!t.b && !w.visible(u.team, t)))) t = null;
  if (u.target && !t) { u.target = 0; if (o.k === 'attack') rest(u); else if (o.k === 'amove' || o.k === 'patrol') w.route(u, o.x, o.z); }
  if (!t && (o.k === 'amove' || o.k === 'patrol') && u.scan <= 0) { u.scan = 0.4; const n = w.acquire(u, 24); if (n) { u.target = n; t = w.units.get(n); u.chaseT = 0; } }
  if (!t || (o.k !== 'attack' && o.k !== 'amove' && o.k !== 'patrol') || (u.chaseT -= dt) > 0) return;
  u.chaseT = 0.45; const k = t.b ? 0 : Math.min(1.2, D(u, t) / u.def.speed); w.route(u, t.x + t.vx * k, t.z + t.vz * k);
}
export function detonate(w, u, k = 1) {
  if (u.blown) return; u.blown = 1; const B = u.def.boom, p = w.player(u.owner), by = { owner: u.owner, team: u.team, from: u.id };
  w.events.push({ e: 'blast', x: u.x, z: u.z, r: B.r, k: 'naloz', big: 0 });
  splash(w, by, u.x, u.z, B.r, B.dmg * k * LEVELS[u.lvl].damage * (p.tech.includes('munice') ? 1.2 : 1), u.def.weapon);
  if (w.units.has(u.id)) w.damage(u, 1e9, { owner: -1, from: 0 });
}

// ---- Hacker: na dálku ovládne cizí hotovou budovu ----
export const hackable = (u, t) => !!t && !!t.b && t.prog >= 1 && t.team !== u.team;
export function thinkHacker(w, u, dt) {
  u.th = u.h; u.work = 0; const o = u.order; if (o.k !== 'hack') return; const b = w.units.get(o.t); if (!hackable(u, b)) return rest(u);
  if (edge(b, u.x, u.z) <= HACK.range) {
    u.path = null; u.h = u.th = Math.atan2(b.x - u.x, b.z - u.z); u.work = 1; u.rest = 0; u.hid = 0; if (!o.g) w.events.push({ e: 'hack', id: b.id, by: u.owner, from: b.owner, done: 0, x: b.x, z: b.z });
    if ((o.g = (o.g || 0) + dt) >= HACK.time) { takeOver(w, u, b); rest(u); } return;
  }
  o.g = 0; if ((o.w = (o.w || 0) - dt) > 0 && u.path) return; o.w = 1.5; if (!u.path) o.n = (o.n ?? -1) + 1; // došel, ale nedosáhne: zkusí další místo
  const q = spots(w, u, b); if (q.length) w.route(u, ...q[o.n % q.length]); else w.route(u, b.x, b.z);
}
// Volná místa kolem budovy, odkud na ni hacker dosáhne (i za skálou), od nejbližšího.
function spots(w, u, b) {
  const a0 = Math.atan2(u.x - b.x, u.z - b.z), l = [];
  for (let i = 0; i < 12; i++) { const a = a0 + i * Math.PI / 6, r = b.def.radius + HACK.range * 0.6, q = w.path.nearestFree(b.x + Math.sin(a) * r, b.z + Math.cos(a) * r); if (q && edge(b, q.x, q.z) <= HACK.range - 1) l.push([q.x, q.z]); }
  return l.sort((m, n) => Math.hypot(m[0] - u.x, m[1] - u.z) - Math.hypot(n[0] - u.x, n[1] - u.z));
}
// Budova změní majitele. Vzhled a zbraně jí zůstanou (f = frakce, která ji postavila), vyrábí ale jednotky nového majitele.
export function takeOver(w, u, b) {
  const old = b.team, from = b.owner, p = w.player(from), tunnel = hasTunnel(p.faction, b.kind), f = b.f || p.faction;
  while (b.queue.length) cancel(w, b, 0);
  Object.assign(b, { f, owner: u.owner, team: u.team, def: defOf(f, b.kind, b.lv, b.small), rally: null, tech: null, lift: null, fix: false, hold: false, target: 0, found: null, crew: 0, charge: b.charge === undefined ? 0 : b.kind === 'zbran' ? SUPER.charge : b.charge }); // ničivá zbraň se začne nabíjet znovu
  w.hadBase.add(u.team); w.hadTeams.add(u.team); gain(w, { owner: u.owner, from: u.id }, b.def.cost * 0.5);
  for (const q of w.list) { if (q.pad?.b === b.id) q.pad = null; if (q.target === b.id && q.team === u.team) q.target = 0; }
  if (tunnel) closeTunnel(w, b, old);
  if (w.fog) for (const [team, g] of w.fog) if (team === u.team) g.known.delete(b.id); else if (team === old || g.known.has(b.id)) g.known.set(b.id, w.memory(b));
  w.events.push({ e: 'hack', id: b.id, by: u.owner, from, done: 1, x: b.x, z: b.z });
}
