// Hospodářství: energie, stavba, výroba, výzkum, buldozery a sběrače. Funkce pracují nad světem (World).
import { BUILDINGS, UNITS, TECHS, ECONOMY, typeOf, makes, upgradeOf, defOf } from './data.js';
import { checkPlace, edge } from './place.js';
import { seaDir } from './map.js';
import { turnTo } from './world.js';
import { owned } from './special.js';
import { isField, freePad, padSpot } from './airfield.js';

const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

export function placeCheck(world, owner, kind, x, z) {
  const { team, faction } = world.player(owner);
  return checkPlace({ faction, map: world.map, buildings: world.blds, units: world.list, deposits: world.deposits, owner, foe: (u) => u.team !== team }, kind, x, z);
}

// ids = vybrané buldozery; bez nich se na stavbu vydá nejbližší volný.
export function build(world, owner, kind, x, z, ids) {
  const p = world.player(owner), def = BUILDINGS[kind];
  if (!def || p.out || p.money < def.cost || !dozers(world, owner).length) return null;
  const c = placeCheck(world, owner, kind, x, z);
  if (!c.ok) return null;
  p.money -= def.cost;
  const b = world.addBuilding(kind, owner, c), free = dozers(world, owner).filter((u) => u.order.k !== 'build');
  const picked = ids?.length ? free.filter((u) => ids.includes(u.id)) : [];
  if (picked.length) work(picked, b); else if (!ids?.length) { const u = free.reduce((a, q) => (!a || dist(q, b) < dist(a, b) ? q : a), null); if (u) work([u], b); }
  return b; // když nikdo volný není, stavba počká ve frontě
}

// ---- Stavění: místo stavby roste, jen když u něj pracuje buldozer ----
const dozers = (world, owner) => world.list.filter((u) => u.owner === owner && u.def.dozer && !u.empty);
export const builders = (world, b) => world.list.filter((u) => u.order.k === 'build' && u.order.t === b.id);
export function work(units, b) { b.hold = false; if (b.prog >= 1) b.fix = true; for (const u of units) { u.order = { k: 'build', t: b.id }; u.path = null; u.mt = 0; u.target = 0; } }
// Je na budově co dělat? Buď se staví, nebo si hráč objednal opravu.
const job = (b) => b.prog < 1 || (b.fix && b.hp < b.def.hp);
// Nejstarší stavba, na které nikdo nepracuje (kromě těch, od kterých hráč buldozer sám odvolal); objednané opravy až po stavbách
const waiting = (world, owner) => { const l = world.blds.filter((b) => b.owner === owner && job(b) && !b.hold && !builders(world, b).length); return l.find((b) => b.prog < 1) || l[0]; };
// Hráč poslal buldozer jinam: nedokončená stavba počká, až k ní zase někoho pošle.
export function leaveSite(world, units) {
  for (const u of units) { if (u.order.k !== 'build') continue; const b = world.units.get(u.order.t); u.order = { k: 'idle' }; if (b && !builders(world, b).length) { if (b.prog < 1) b.hold = true; else b.fix = false; } }
}

export function train(world, b, type) {
  const p = world.player(b.owner), need = UNITS[type].needs;
  if (b.prog < 1 || !makes(p.faction, b.kind).includes(type) || (need && !world.blds.some((o) => o.owner === b.owner && o.kind === need && o.prog >= 1)) || b.queue.length >= ECONOMY.queue || p.money < UNITS[type].cost) return false;
  if (UNITS[type].max && owned(world, b.owner, type) >= UNITS[type].max) return false;
  p.money -= UNITS[type].cost; b.queue.push({ type, t: 0 }); return true;
}
export function cancel(world, b, i) {
  const q = b.queue[i]; if (!q) return false;
  b.queue.splice(i, 1); world.player(b.owner).money += UNITS[q.type].cost; return true;
}
export function research(world, b, key) {
  const p = world.player(b.owner), t = TECHS[key]; if (t?.only && t.only !== p.faction) return false;
  if (!t || b.kind !== 'vyzkum' || b.prog < 1 || b.tech || p.tech.includes(key) || p.money < t.cost) return false;
  if (world.blds.some((o) => o.owner === b.owner && o.tech?.key === key)) return false;
  p.money -= t.cost; b.tech = { key, t: 0 }; return true;
}
export function sell(world, b) {
  const p = world.player(b.owner); p.money += Math.round(b.prog < 1 ? b.def.cost * (1 - b.prog * ECONOMY.sell) : b.def.cost * ECONOMY.sell * (b.hp / b.def.hp) + (b.lift ? upgradeOf(b.kind).cost : 0));
  while (b.queue.length) cancel(world, b, 0);
  world.removeBuilding(b, true); return true;
}
// Vylepšení obrany na druhou úroveň. Než se dodělá, budova dál pracuje po staru.
export function upgrade(world, b) {
  const p = world.player(b.owner), U = upgradeOf(b.kind); if (!U || b.prog < 1 || b.lv > 1 || b.lift || p.out || p.money < U.cost) return false;
  p.money -= U.cost; b.lift = { t: 0 }; return true;
}
function lift(world, b, dt) {
  b.lift.t += dt; if (b.lift.t < upgradeOf(b.kind).time) return; const k = b.hp / b.def.hp, sh = b.def.dome && b.sh / b.def.dome.hp; b.lift = null; b.lv = 2; b.def = defOf(b.f || world.player(b.owner).faction, b.kind, 2); b.hp = b.def.hp * k; if (b.def.dome) b.sh = b.def.dome.hp * sh;
}
// Oprava budovy: přijede buldozer (z vybraných, jinak nejbližší volný). Dokud nepracuje, budova se neopravuje. Druhé stisknutí opravu zruší.
export function repair(world, b, ids) {
  if (b.fix) { b.fix = false; return true; }
  const all = dozers(world, b.owner); if (b.prog < 1 || b.hp >= b.def.hp || !all.length) return false;
  const free = all.filter((u) => u.order.k !== 'build'), picked = ids?.length ? all.filter((u) => ids.includes(u.id)) : []; b.fix = true; b.hold = false;
  if (picked.length) work(picked, b); else { const u = free.reduce((a, q) => (!a || dist(q, b) < dist(a, b) ? q : a), null); if (u) work([u], b); }
  return true;
}

export function stepEconomy(world, dt) {
  for (const p of world.players) { p.supply = 0; p.demand = 0; }
  for (const b of world.blds) {
    if (b.prog < 1) continue;
    const p = world.player(b.owner);
    if (b.def.power > 0) p.supply += b.def.power; else p.demand -= b.def.power;
  }
  for (const p of world.players) {
    p.ratio = p.demand > p.supply ? Math.max(ECONOMY.slow, p.supply / p.demand) : 1;
  }
  for (const b of [...world.blds]) {
    const p = world.player(b.owner);
    if (b.prog < 1) {
      // Elektrárna se staví vždy plnou rychlostí, aby se dalo z nedostatku energie dostat.
      const n = b.crew || 0; b.crew = 0; if (!n) continue; // každý další buldozer přidá polovinu rychlosti
      const k = (dt * (b.def.power > 0 ? 1 : p.ratio) * Math.min(2.5, 1 + (n - 1) * 0.5)) / b.def.time;
      b.hp = Math.min(b.def.hp, b.hp + k * b.def.hp * 0.9); b.prog += k;
      if (b.prog >= 1) { b.prog = 1; if (b.kind === 'zpracovna') produce(world, b, typeOf(p.faction, 'sberac')); }
      continue;
    }
    const men = b.crew || 0; b.crew = 0;
    if (b.fix && b.hp >= b.def.hp) b.fix = false;
    if (b.fix && men) {
      const k = Math.min(ECONOMY.repair * Math.min(2.5, 1 + (men - 1) * 0.5) * dt, 1 - b.hp / b.def.hp), price = b.def.cost * ECONOMY.repairCost * k;
      if (p.money >= price) { p.money -= price; b.hp += k * b.def.hp; }
      if (b.hp >= b.def.hp - 0.01) { b.hp = b.def.hp; b.fix = false; }
    }
    if (b.lift) lift(world, b, dt * p.ratio);
    if (b.kind === 'zbran' && b.charge > 0 && p.ratio >= 1) b.charge = Math.max(0, b.charge - dt); // bez energie se nenabíjí
    const q = b.queue[0];
    if (q) {
      const need = UNITS[q.type].time; q.t = Math.min(need, q.t + dt * p.ratio);
      if (q.t >= need && world.count(b.owner) < p.cap) { b.queue.shift(); produce(world, b, q.type); }
    }
    if (b.tech) { b.tech.t += dt * p.ratio; if (b.tech.t >= TECHS[b.tech.key].time) { p.tech.push(b.tech.key); b.tech = null; } }
  }
}

function produce(world, b, type) {
  if (UNITS[type].sea) { // loď vypluje na hlubokou vodu před přístavem
    const h = seaDir(b.x, b.z), out = (r) => ({ x: b.x + Math.sin(h) * (b.def.radius + r), z: b.z + Math.cos(h) * (b.def.radius + r) }), p = out(4), g = b.rally || out(12 + world.random() * 5), u = world.spawn(type, b.owner, p.x, p.z, h);
    world.player(b.owner).made++; world.order([u], { k: 'amove', x: g.x + (b.rally ? 0 : (world.random() - 0.5) * 12), z: g.z + (b.rally ? 0 : (world.random() - 0.5) * 12) }); return;
  }
  const pad = UNITS[type].air && isField(b) && freePad(world, b, { x: b.x, z: b.z, def: UNITS[type] }); // nové letadlo stojí na letišti, dokud nedostane rozkaz
  if (pad) { const s = padSpot(world, pad), u = world.spawn(type, b.owner, s.x, s.z, 0); Object.assign(u, { pad, land: 1 }); world.player(b.owner).made++; if (b.rally) world.order([u], { k: 'amove', x: b.rally.x, z: b.rally.z }); return; }
  const u = world.spawn(type, b.owner, b.x + (world.random() - 0.5) * 2, b.z + (UNITS[type].air ? 0 : b.def.radius + 3), 0); world.player(b.owner).made++;
  if (UNITS[type].cargo) u.order = { k: 'mine', p: 'go', d: 0 };
  else if (b.rally) world.order([u], { k: 'amove', x: b.rally.x, z: b.rally.z });
  else world.order([u], { k: 'amove', x: b.x + (world.random() - 0.5) * 14, z: b.z + b.def.radius + 10 + world.random() * 6 });
}

// ---- Buldozery ----
export function thinkDozer(world, u, dt) {
  const o = u.order; u.mt = (u.mt || 0) - dt; u.work = 0; u.th = u.h;
  // Volný buldozer se sám pustí do stavby nebo objednané opravy, na které nikdo nepracuje.
  if (o.k === 'idle' && !o.hold && (o.wait = (o.wait || 0) + dt) > 1) { o.wait = 0; const n = waiting(world, u.owner); if (n) work([u], n); return; }
  if (o.k !== 'build') return; const b = world.units.get(o.t);
  if (!b || !job(b)) { const n = waiting(world, u.owner); if (n) work([u], n); else { u.order = { k: 'idle' }; u.anchor = { x: u.x, z: u.z }; } u.path = null; u.mt = 0; return; }
  if (edge(b, u.x, u.z) < 4.8 && !world.map.isBlocked(u.x, u.z)) { u.path = null; u.work = 1; o.far = 0; b.crew = (b.crew || 0) + 1; u.h = turnTo(u.h, Math.atan2(b.x - u.x, b.z - u.z), u.def.turn * dt); } else if (b.prog >= 1 && (o.far = (o.far || 0) + dt) > 90) { b.fix = false; } /* k budově se nedostane */ else drive(world, u, b.x, b.z, b.def.radius + 3);
}
// Dojede k místu na vzdálenost keep; trasu hledá nejvýš jednou za chvíli.
function drive(world, u, x, z, keep) {
  if (u.path || u.mt > 0) return;
  u.mt = 0.8; const a = Math.atan2(u.x - x, u.z - z) + (world.random() - 0.5) * 1.6;
  world.route(u, x + Math.sin(a) * keep, z + Math.cos(a) * keep);
}

// ---- Sběrače ----
export function nearestDeposit(world, x, z, max = Infinity) {
  let best = null, bd = max;
  for (const d of world.deposits) { const q = Math.hypot(d.x - x, d.z - z); if (d.left > 0 && q < bd) { bd = q; best = d; } }
  return best;
}
function refinery(world, u) {
  let best = null, bd = Infinity;
  for (const b of world.blds) if (b.kind === 'zpracovna' && b.owner === u.owner && b.prog >= 1) { const q = dist(b, u); if (q < bd) { bd = q; best = b; } }
  return best;
}
export function thinkHarvester(world, u, dt) {
  let o = u.order; u.mt = (u.mt || 0) - dt; u.work = 0;
  if (o.k === 'idle' && !o.hold && (o.wait = (o.wait || 0) + dt) > 4) { o = u.order = { k: 'mine', p: u.cargo >= u.def.cargo ? 'back' : 'go', d: 0 }; }
  if (o.k !== 'mine') return;
  const def = u.def, p = world.player(u.owner);
  const go = (x, z, keep) => drive(world, u, x, z, keep);
  let d = o.d ? world.deposits.find((q) => q.id === o.d) : null;
  if (o.p === 'go') {
    if (!d || d.left <= 0) {
      const r = refinery(world, u); d = r ? nearestDeposit(world, r.x, r.z, 75) : nearestDeposit(world, u.x, u.z, 60);
      if (!d) { if (u.cargo > 0 && r) o.p = 'back'; else { u.order = { k: 'idle', hold: false, wait: -10 }; u.path = null; } return; }
      o.d = d.id; u.path = null;
    }
    if (dist(u, d) < 8.6) { o.p = 'load'; u.path = null; } else go(d.x, d.z, 5.5);
  } else if (o.p === 'load') {
    if (!d) { o.p = 'go'; return; }
    const n = Math.min((def.cargo / def.load) * dt, d.left, def.cargo - u.cargo); d.left -= n; u.cargo += n;
    if (u.cargo >= def.cargo - 0.01 || d.left <= 0) o.p = 'back';
  } else {
    const r = refinery(world, u);
    if (!r) { u.path = null; return; }
    if (o.p === 'back') { if (edge(r, u.x, u.z) < 5) { o.p = 'drop'; o.g = 0; u.path = null; } else go(r.x, r.z, r.def.radius + 3); } else {
      // Celý náklad se zaplatí najednou při příjezdu, pak sběrač ještě chvíli vykládá.
      if (u.cargo > 0) { const n = u.cargo * ECONOMY.crystal * p.income * (p.tech.includes('tezba') ? 1.25 : 1); u.cargo = 0; p.money += n; p.earned += n; world.events.push({ e: 'pay', owner: u.owner, x: r.x, z: r.z, n: Math.round(n) }); }
      if ((o.g = (o.g || 0) + dt) >= def.unload) { o.p = 'go'; o.g = 0; }
    }
  }
}
