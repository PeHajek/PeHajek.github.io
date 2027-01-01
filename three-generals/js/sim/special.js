// Zvláštní obranné stavby a schopnosti zvláštních jednotek. Funkce pracují nad světem (World).
import { detonate } from './raiders.js';
import { BLOCKED, SKILLS, UNITS, LEVELS, EFFECT, skillOf, typeOf, flying, armorOf } from './data.js';

const D = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const vehicle = (u) => !u.def.air && !u.def.sea && !u.def.walk;
const guard = (b) => !!(b.def.range || b.def.dome || b.def.pull); // věž nebo jiná obrana
export const stunned = (w, u) => u.stun > w.time || u.empty > 0; // výpadek, nebo chybí řidič
const powered = (w, b) => w.player(b.owner).ratio >= 1 && !stunned(w, b);

export function stepSpecial(w, dt) {
  w.domes.length = 0;
  for (const b of w.blds) if (b.prog >= 1) { if (b.def.dome) stepDome(w, b, dt); else if (b.def.pull) stepMagnet(w, b, dt); else if (b.def.popup) spot(w, b); }
  for (const u of w.list.filter((q) => q.mi || q.cast)) if (u.cast) stepForge(w, u); else if (!u.empty) mount(w, u, dt);
}

// ---- Štítová věž: kopule zastaví střely zvenku, dokud má sílu ----
function stepDome(w, b, dt) {
  const K = b.def.dome, on = powered(w, b); b.quiet += dt;
  if (b.down > 0) { if (on && (b.down -= dt) <= 0) { b.down = 0; b.sh = K.hp * 0.3; } } else if (on && b.quiet > 4) b.sh = Math.min(K.hp, b.sh + K.regen * dt);
  if (on && !b.down) w.domes.push(b);
}
const inside = (b, x, z) => Math.hypot(x - b.x, z - b.z) < b.def.dome.r;
function absorb(w, b, x, z, dmg) {
  const a = Math.atan2(x - b.x, z - b.z), r = b.def.dome.r; b.quiet = 0; b.sh -= dmg; const off = b.sh <= 0; if (off) { b.sh = 0; b.down = b.def.dome.down; w.domes.splice(w.domes.indexOf(b), 1); }
  w.events.push({ e: 'dome', id: b.id, x: b.x + Math.sin(a) * r * 0.95, z: b.z + Math.cos(a) * r * 0.95, off: off ? 1 : 0 }); return true;
}
// Zastavila střelu cizí kopule? Kdo je uvnitř, střílí normálně.
export function blocked(w, s) {
  if (s.sx === undefined || s.w === 'torpedo') return false;
  const k = clamp((w.time - s.t0) / Math.max(0.01, s.at - s.t0), 0, 1), t = s.to ? w.units.get(s.to) : null, ex = t ? t.x : s.x, ez = t ? t.z : s.z, x = s.sx + (ex - s.sx) * k, z = s.sz + (ez - s.sz) * k;
  // Střela obloukem kopuli přeletí, když míří až za ni.
  const b = w.domes.find((q) => q.team !== s.team && inside(q, x, z) && (s.w === 'pumy' || !inside(q, s.sx, s.sz)) && (!s.arc || inside(q, ex, ez)));
  return !!b && absorb(w, b, s.sx, s.sz, s.dmg * (BLOCKED[s.w] ?? 1));
}
// Bomby a granáty velitele kopule zastaví, ničivou zbraň ne.
export function blockedBlast(w, o) { const b = !o.big && w.domes.find((q) => q.team !== o.team && inside(q, o.x, o.z)); return !!b && absorb(w, b, o.x, o.z, o.dmg); }

// ---- Magnetická věž: brzdí a přitahuje cizí vozidla ----
function stepMagnet(w, b, dt) {
  if (!powered(w, b)) return; const P = b.def.pull;
  w.near(b.x, b.z, P.r, (u) => {
    if (u.team === b.team || !vehicle(u)) return; const d = D(u, b); if (d > P.r) return; u.pull = w.time + 0.12;
    if (d > b.def.radius + u.def.radius + 2) { const k = (P.force * (1 - (d / P.r) * 0.4) * dt) / d; w.shift(u, (b.x - u.x) * k, (b.z - u.z) * k); }
  });
}

// ---- Výsuvná věž: pod pískem ji nikdo nevidí, vyjede až na blízkého nepřítele ----
// Vrací true, když je venku a může střílet.
export function popup(w, b, dt) {
  const P = b.def.popup, t = b.target && w.units.get(b.target), off = !powered(w, b); b.quiet = t ? 0 : b.quiet + dt;
  if (!off || w.bare.has(b.team)) { /* poslední zbylá věž vyjede i bez energie, aby šla najít a dorazit */ if ((t && !off) || w.bare.has(b.team)) b.up = Math.min(1, b.up + dt / P.rise); else if (b.quiet > P.wait) b.up = Math.max(0, b.up - dt / P.sink); }
  b.hid = b.up > 0 ? 0 : 1; if (b.hid) b.amb = 1; return b.up >= 1;
}
// Zahrabanou věž odhalí letecký průzkum a letadla, která jsou přímo nad ní.
function spot(w, b) {
  if (w.tick % 10) return; if (!b.hid) { b.found = null; return; } const S = new Set(); for (const e of w.eyes) if (e.team !== b.team && D(e, b) < e.r) S.add(e.team);
  w.near(b.x, b.z, b.def.popup.air, (u) => { if (u.team !== b.team && u.def.air && D(u, b) < b.def.popup.air) S.add(u.team); }); b.found = [...S].sort();
}

// ---- Kulomet na věži Overloadu: kupuje se každému tanku zvlášť, míří a střílí nezávisle na dělech ----
export function buyMg(w, units) {
  const u = units.find((q) => q.def.mg && !q.mg && !q.mi), p = u && w.player(u.owner); if (!u || p.money < u.def.mg.cost) return false;
  p.money -= u.def.mg.cost; u.mi = u.def.mg.time; return true;
}
// Montáž kulometu; tank při ní dál jezdí a střílí z děl.
function mount(w, u, dt) { u.mi -= dt; if (u.mi > 0) return; u.mi = 0; u.mg = 1; u.mr = 0; u.mt = 0; w.events.push({ e: 'mg', id: u.id, owner: u.owner, x: u.x, z: u.z }); }
export function stepMg(w, u, dt) {
  const G = u.def.mg; if (!G) return; u.mr -= dt; if (u.mr > 0) return;
  const E = EFFECT[G.weapon], ok = (t) => t && !t.b && t.team !== u.team && !t.empty && !t.under && t.hp > 0 && D(u, t) <= G.range && E[armorOf(t)] > 0 && w.visible(u.team, t) && w.clear(u, t);
  let t = u.mt ? w.units.get(u.mt) : null; if (u.mhold && (!t || D(u, t) > G.range + 14)) u.mhold = 0; if (!ok(t)) t = null;
  // Nejdřív letadla, na která děla nedosáhnou, pak pěchota a nakonec vozidla
  if (!t || (!u.mhold && w.tick % 8 === 0)) { let bs = Infinity; if (!u.mhold) u.mt = 0; w.near(u.x, u.z, G.range, (e) => { if (!ok(e)) return; const s = D(u, e) + (1 - E[armorOf(e)]) * 25 - (flying(e) ? 20 : 0); if (s < bs) { bs = s; t = e; } }); }
  if (!t) { u.mr = 0.2; return; } if (!u.mhold) u.mt = t.id;
  u.mr = G.reload * (0.95 + w.random() * 0.1) * (u.horde ? 0.85 : 1) * (u.slow ? 1.6 : 1) * (u.rage > w.time ? 0.65 : 1); u.rest = 0; u.hid = 0;
  const tt = D(u, t) / G.shell, air = flying(t) ? 1 : 0;
  w.shells.push({ at: w.time + tt, x: t.x, z: t.z, dmg: G.damage * LEVELS[u.lvl].damage * (0.8 + w.random() * 0.4) * (w.player(u.owner).tech.includes('munice') ? 1.2 : 1), team: u.team, owner: u.owner, from: u.id, w: G.weapon, to: t.id, air, sx: u.x, sz: u.z, t0: w.time, arc: 0 });
  w.events.push({ e: 'shot', id: u.id, x: t.x, z: t.z, tt, x0: u.x, z0: u.z, team: u.team, air, to: t.id, mg: 1 });
}

// ---- Schopnosti jednotek ----
const report = (w, u, key) => w.events.push({ e: 'skill', key, id: u.id, owner: u.owner, team: u.team, x: u.x, z: u.z });
export function useSkill(w, u, x, z) {
  const key = skillOf(u.def, w.player(u.owner)?.tech), S = SKILLS[key]; if (!S || u.ready > w.time || u.under || u.cast || stunned(w, u)) return false;
  if (!DO[key](w, u, S, x, z)) return false; u.ready = w.time + S.cd; return true;
}
const DO = {
  // Výpadek: vypne vozidla a věže, na pěchotu, lodě a letadla neplatí
  vypadek(w, u, S) {
    for (const t of w.units.values()) if (t.team !== u.team && !t.under && (t.b ? t.prog >= 1 && guard(t) : vehicle(t)) && D(t, u) < S.r + (t.b ? t.def.radius : 0)) t.stun = w.time + S.dur;
    report(w, u, 'vypadek'); return true;
  },
  povel(w, u, S) { for (const t of w.list) if (t.owner === u.owner && t.def.damage && !t.under && D(t, u) < S.r) t.rage = w.time + S.dur; report(w, u, 'povel'); return true; },
  naloz(w, u) { detonate(w, u); return true; },
  // Baráž: vrtulník doletí na dostřel, natočí se a vypálí salvu (stepBarrage)
  baraz(w, u, S, x, z) { u.bz = { x, z, n: 0, t: 0 }; u.order = { k: 'move', x, z }; u.target = 0; u.path = null; return true; },
  // Překování: tři nejbližší vraky
  prekovani(w, u, S) {
    if (w.count(u.owner) >= w.player(u.owner).cap) return false; const l = w.wrecks.filter((q) => !q.used && D(q, u) < S.r).sort((a, b) => D(a, u) - D(b, u) || a.id - b.id).slice(0, S.need); if (l.length < S.need) return false;
    for (const q of l) { q.used = 1; q.at = w.time; } u.cast = { at: w.time + S.dur, ids: l.map((q) => q.id) }; u.path = null; u.order = { k: 'idle', hold: true }; report(w, u, 'prekovani'); return true;
  },
};
export function stepBarrage(w, u, dt) {
  const S = SKILLS.baraz, B = u.bz, d = D(u, B); u.reload -= dt;
  if (!B.n && d > S.reach) { B.t -= dt; if (!u.path || B.t <= 0) { w.route(u, B.x, B.z); B.t = 1; } return; }
  u.path = null; if (u.land > 0.35) return;
  const want = Math.atan2(B.x - u.x, B.z - u.z), e = Math.atan2(Math.sin(want - u.h), Math.cos(want - u.h)), m = u.def.turretTurn * 1.3 * dt; u.h = u.th = u.h + clamp(e, -m, m);
  if (!B.n) { if (Math.abs(e) > 0.15) return; u.ready = w.time + S.cd; B.t = 0; report(w, u, 'baraz'); } // nabíjet se začne až od výstřelu
  for (B.t -= dt; B.t <= 0 && B.n < S.n; B.t += S.gap) {
    B.n++; const a = w.random() * 6.283, r = Math.sqrt(w.random()) * S.r, x = B.x + Math.sin(a) * r, z = B.z + Math.cos(a) * r, tt = Math.max(0.2, Math.hypot(x - u.x, z - u.z) / S.shell);
    w.shells.push({ at: w.time + tt, x, z, dmg: S.dmg * LEVELS[u.lvl].damage * (w.player(u.owner).tech.includes('munice') ? 1.2 : 1), team: u.team, owner: u.owner, from: u.id, w: 'baraz', to: 0, air: 0, sx: u.x, sz: u.z, t0: w.time, arc: 0 });
    w.events.push({ e: 'shot', id: u.id, x, z, tt, x0: u.x, z0: u.z, team: u.team, air: 0, to: 0, mg: 2 });
  }
  u.rest = 0; if (B.n >= S.n) { u.bz = null; u.order = { k: 'idle' }; u.anchor = { x: u.x, z: u.z }; }
}
// Nový rozkaz baráž zruší; dokud nevyletěla první raketa, nic se nenabíjí.
export const dropBarrage = (w, u) => { if (!u.bz.n) u.ready = w.time; u.bz = null; };
function stepForge(w, u) {
  if (w.time < u.cast.at) return; const S = new Set(u.cast.ids), l = w.wrecks.filter((q) => S.has(q.id)); u.cast = null; w.wrecks = w.wrecks.filter((q) => !S.has(q.id));
  const x = l.length ? l.reduce((a, q) => a + q.x, 0) / l.length : u.x, z = l.length ? l.reduce((a, q) => a + q.z, 0) / l.length : u.z, t = w.spawn(typeOf(w.player(u.owner).faction, 'tank'), u.owner, x, z, u.h); w.player(u.owner).made++;
  w.events.push({ e: 'forge', owner: u.owner, team: u.team, x: t.x, z: t.z, ids: [...S] });
}
// Kolik kusů jednotky hráč má, i s těmi ve výrobě
export const owned = (w, owner, type) => [...w.list, ...w.nest].filter((u) => u.owner === owner && u.type === type && !u.empty).length + w.blds.reduce((n, b) => n + (b.owner === owner ? b.queue.filter((q) => q.type === type).length : 0), 0);
export const FRESH = { stun: 0, pull: 0, rage: 0, ready: 0, under: 0, dig: null, cast: null, load: [], in: null, run: null, drop: null, empty: 0, pad: null, land: 0, mg: 0, mi: 0, mt: 0, mr: 0, mhold: 0, mend: 0, bz: null, rise: 0, rising: 0 }; // výchozí hodnoty jednotky
export const freshBuilding = (def) => ({ stun: 0, quiet: 0, sh: def.dome ? def.dome.hp : 0, down: 0, up: 0, amb: 0, hid: 0, found: null });
export const loadDefs = (u) => { u.load = (u.load || []).map((q) => ({ ...q, def: UNITS[q.type] })); return u; };
