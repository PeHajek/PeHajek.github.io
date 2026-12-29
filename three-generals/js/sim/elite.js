// Vrcholné jednotky: letecký bombardér Unie a tankový pirát Duny. Funkce pracují nad světem (World).
import { BOMB, SEIZE, BOARD, LEVELS } from './data.js';
import { vehicle, stunned } from './special.js';
import { leaveSite } from './economy.js';
import { gain } from './traits.js';
import { parked, padSpot } from './airfield.js';

const D = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

// ---- Bombardér: nestojí na místě, letí nad cíl, shodí řadu bomb, odletí a obloukem se vrací ----
export function thinkBomber(w, u, dt) {
  u.reload -= dt; u.scan -= dt; const o = u.order; if (u.drop) drop(w, u);
  let t = u.target ? w.units.get(u.target) : null; if (t && (t.team === u.team || (t.empty && o.k !== 'attack') || t.def.air || (!t.b && !w.visible(u.team, t)))) t = null;
  if (u.target && !t) { u.target = 0; u.run = null; u.scan = 0; if (o.k === 'attack') { u.order = { k: 'idle' }; u.anchor = { x: u.x, z: u.z }; } else if (o.k === 'amove' || o.k === 'patrol') w.route(u, o.x, o.z); }
  if (o.k === 'move' || o.k === 'tunnel' || o.k === 'land') { u.target = 0; u.run = null; return; }
  if (!t && o.k !== 'attack' && u.scan <= 0) { u.scan = 0.4 + w.random() * 0.2; const n = w.acquire(u, o.k === 'idle' ? BOMB.near : BOMB.see); if (n) { u.target = n; t = w.units.get(n); } }
  if (!t) return;
  const T = BOMB.fall, x = t.x + (t.b ? 0 : t.vx * T), z = t.z + (t.b ? 0 : t.vz * T), dx = x - u.x, dz = z - u.z, d = Math.hypot(dx, dz), a = Math.atan2(dx, dz), off = Math.abs(wrap(a - u.h)), lead = u.v * T * BOMB.glide + (BOMB.gap * (BOMB.n - 1)) / 2, r = (u.run ||= { out: d < BOMB.turn && off > 0.5 ? 1 : 0, h: u.h });
  if (r.out) { if (d > BOMB.back && u.reload < 1.5) r.out = 0; else if (d > BOMB.back + 14) r.h = a + 1.5708; /* ještě se nabíjí: krouží opodál */ } // odlet
  else { r.h = a; if (d <= lead + 1.5) { if (off < 0.3 && u.reload <= 0) { u.drop = { n: BOMB.n, at: w.time }; u.reload = u.def.reload; } r.out = 1; r.h = u.h; } }
}
function drop(w, u) {
  const g = u.drop; if (w.time < g.at) return; const s = Math.sin(u.h), c = Math.cos(u.h), k = Math.max(8, u.v) * BOMB.fall * BOMB.glide, p = w.player(u.owner), x = u.x + s * k + (w.random() - 0.5) * 2 * u.def.spread, z = u.z + c * k + (w.random() - 0.5) * 2 * u.def.spread;
  w.shells.push({ at: w.time + BOMB.fall, x, z, dmg: u.def.damage * LEVELS[u.lvl].damage * (0.85 + w.random() * 0.3) * (p.tech.includes('munice') ? 1.2 : 1), team: u.team, owner: u.owner, from: u.id, w: u.def.weapon, to: 0, air: 0, sx: u.x, sz: u.z, t0: w.time, arc: 0 });
  w.events.push({ e: 'shot', id: u.id, x, z, tt: BOMB.fall, x0: u.x, z0: u.z, team: u.team, air: 0, to: 0 }); u.rest = 0;
  g.at += BOMB.gap / Math.max(8, u.v); if (--g.n <= 0) u.drop = null;
}
// Let: pořád vpřed, zatáčí obloukem; bez rozkazu krouží kolem svého místa.
export function fly(w, u, dt) {
  if (parked(u) && D(u, padSpot(w, u.pad) || u) < 14) return; // dosedá na letiště, vede ho stepAir
  const d = u.def; let want = u.h, fast = 1; const L = w.half - 9;
  if (u.run && u.target) want = u.run.h;
  else if (u.path && u.pi < u.path.length) {
    const p = u.path[u.pi], r = D(p, u), a = Math.atan2(p.x - u.x, p.z - u.z); want = a; if (r < 9 || (r < 24 && Math.abs(wrap(a - u.h)) > 1.3)) { u.pi++; if (u.pi >= u.path.length) w.arrived(u); }
  } else { const r = D(u, u.anchor), a = Math.atan2(u.x - u.anchor.x, u.z - u.anchor.z); fast = 0.62; want = r > 3 * BOMB.ring ? a + Math.PI : a + 1.5708 + Math.max(-1, Math.min(1, (r - BOMB.ring) / BOMB.ring)) * 1.2; }
  if ((Math.abs(u.x) > L && Math.sin(want) * u.x > 0) || (Math.abs(u.z) > L && Math.cos(want) * u.z > 0)) { want = Math.atan2(-u.x, -u.z); if (u.run) u.run.out = 0; } // kraj mapy
  const e = wrap(want - u.h), m = d.turn * dt; u.h = wrap(u.h + Math.max(-m, Math.min(m, e))); u.th = u.h;
  const V = d.speed * fast * (u.slow ? 0.7 : 1) * (1 - u.land * 0.8); u.v += Math.max(-d.accel * dt, Math.min(d.accel * dt, V - u.v)); u.vx = Math.sin(u.h) * u.v; u.vz = Math.cos(u.h) * u.v; w.shift(u, u.vx * dt, u.vz * dt);
}

// ---- Tankový pirát: doběhne k cizímu vozidlu, vyleze na něj a vezme si ho ----
export const seizable = (u, t) => !!t && !t.b && t.team !== u.team && vehicle(t) && !t.under && !t.cast;
export function thinkPirate(w, u, dt) {
  u.th = u.h; const o = u.order; if (o.k !== 'seize') return; const t = w.units.get(o.t);
  if (!seizable(u, t) || !w.visible(u.team, t)) { u.order = { k: 'idle' }; u.path = null; u.anchor = { x: u.x, z: u.z }; return; }
  if (D(u, t) < t.def.radius + u.def.radius + 1.3) { // drží se vozidla, to se s ním na zádech vleče
    u.path = null; u.h = u.th = Math.atan2(t.x - u.x, t.z - u.z); t.pull = w.time + 0.15; o.g = (o.g || 0) + dt; if (o.g >= SEIZE.time) capture(w, u, t);
    else { const k = Math.min(1, (t.v * dt) / Math.max(0.1, D(u, t))); w.shift(u, (t.x - u.x) * k, (t.z - u.z) * k); } return;
  }
  o.g = Math.max(0, (o.g || 0) - dt); if ((o.w = (o.w || 0) - dt) <= 0) { o.w = 0.5; const k = Math.min(1.2, D(u, t) / u.def.speed); w.route(u, t.x + t.vx * k, t.z + t.vz * k); }
}
function capture(w, u, t) {
  const from = t.owner, p = w.player(u.owner), was = t.empty; leaveSite(w, [t]);
  if (!was) gain(w, { owner: u.owner, from: 0 }, t.def.cost * 0.5); w.units.delete(u.id); w.list.splice(w.list.indexOf(u), 1); const c = w.grid[w.hashOf(u.x, u.z)], i = c.indexOf(u); if (i >= 0) c.splice(i, 1);
  for (const q of [t, ...t.load]) Object.assign(q, { owner: u.owner, team: u.team });
  Object.assign(t, { order: { k: 'idle' }, target: 0, path: null, anchor: { x: t.x, z: t.z }, hid: 0, found: null, horde: 0, home: 0, slow: 0, rage: 0, work: 0, tries: 0, still: 0, empty: 0 }); w.hadTeams.add(t.team);
  if (t.def.cargo) t.order = { k: 'idle', wait: 1 }; if (!was) { p.made++; w.player(from).lost++; }
  w.events.push({ e: 'seize', id: t.id, owner: u.owner, from, team: u.team, x: t.x, z: t.z });
}

// ---- Prázdné vozidlo: Karel sestřelil řidiče, stroj stojí a patří tomu, kdo do něj první pošle pěšáka ----
export function unman(w, u, by) {
  if (u.empty || u.under) return; leaveSite(w, [u]); if (u.cast) { const S = new Set(u.cast.ids); for (const q of w.wrecks) if (S.has(q.id)) q.used = 0; }
  Object.assign(u, { empty: 1, order: { k: 'idle', hold: true }, cast: null, path: null, target: 0, hid: 0, found: null, horde: 0, home: 0, rage: 0, work: 0 }); gain(w, by, u.def.cost * 0.5);
  w.events.push({ e: 'unman', id: u.id, owner: u.owner, by: by.owner, team: by.team, x: u.x, z: u.z });
}
export const boardable = (u, t) => !!u && !!t && !t.b && t.empty > 0 && !!u.def.walk;
export function thinkBoard(w, u, dt) {
  u.th = u.h; const o = u.order, t = w.units.get(o.t), stop = () => { u.order = { k: 'idle' }; u.path = null; u.anchor = { x: u.x, z: u.z }; };
  if (!boardable(u, t)) return stop();
  if (D(u, t) < t.def.radius + u.def.radius + 1.3) { u.path = null; u.h = u.th = Math.atan2(t.x - u.x, t.z - u.z); if ((o.g = (o.g || 0) + dt) >= BOARD.time) capture(w, u, t); return; }
  if ((o.w = (o.w || 0) - dt) <= 0) { o.w = 1; if ((o.n = (o.n || 0) + 1) > 90) return stop(); w.route(u, t.x, t.z); }
}
export const pirateReady = (w, u) => u.def.seize && !u.under && !stunned(w, u);
