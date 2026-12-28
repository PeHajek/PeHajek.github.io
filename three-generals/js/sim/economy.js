// Hospodářství: energie, stavba, výroba, výzkum a sběrače. Funkce pracují nad světem (World).
import { BUILDINGS, UNITS, TECHS, ECONOMY, typeOf, makes } from './data.js';
import { checkPlace, edge } from './place.js';

const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

export function placeCheck(world, owner, kind, x, z) {
  const { team, faction } = world.player(owner);
  return checkPlace({ faction, map: world.map, buildings: world.blds, units: world.list, deposits: world.deposits, owner, foe: (u) => u.team !== team }, kind, x, z);
}

export function build(world, owner, kind, x, z) {
  const p = world.player(owner), def = BUILDINGS[kind];
  if (!def || p.out || p.money < def.cost) return null;
  const c = placeCheck(world, owner, kind, x, z);
  if (!c.ok) return null;
  p.money -= def.cost;
  return world.addBuilding(kind, owner, c);
}

export function train(world, b, type) {
  const p = world.player(b.owner), need = UNITS[type].needs;
  if (b.prog < 1 || !makes(p.faction, b.kind).includes(type) || (need && !world.blds.some((o) => o.owner === b.owner && o.kind === need && o.prog >= 1)) || b.queue.length >= ECONOMY.queue || p.money < UNITS[type].cost) return false;
  p.money -= UNITS[type].cost; b.queue.push({ type, t: 0 }); return true;
}
export function cancel(world, b, i) {
  const q = b.queue[i]; if (!q) return false;
  b.queue.splice(i, 1); world.player(b.owner).money += UNITS[q.type].cost; return true;
}
export function research(world, b, key) {
  const p = world.player(b.owner), t = TECHS[key];
  if (!t || b.kind !== 'vyzkum' || b.prog < 1 || b.tech || p.tech.includes(key) || p.money < t.cost) return false;
  if (world.blds.some((o) => o.owner === b.owner && o.tech?.key === key)) return false;
  p.money -= t.cost; b.tech = { key, t: 0 }; return true;
}
export function sell(world, b) {
  const p = world.player(b.owner); p.money += Math.round(b.def.cost * ECONOMY.sell * (b.hp / b.def.hp));
  while (b.queue.length) cancel(world, b, 0);
  world.removeBuilding(b, true); return true;
}
// Oprava budovy se zapíná a vypíná; peníze se strhávají průběžně.
export function repair(world, b) {
  if (!b.fix && (b.prog < 1 || b.hp >= b.def.hp)) return false;
  b.fix = !b.fix; return true;
}

export function stepEconomy(world, dt) {
  for (const p of world.players) { p.supply = 0; p.demand = 0; p.hq = false; }
  for (const b of world.blds) {
    if (b.prog < 1) continue;
    const p = world.player(b.owner);
    if (b.def.power > 0) p.supply += b.def.power; else p.demand -= b.def.power;
    if (b.kind === 'velitelstvi') p.hq = true;
  }
  for (const p of world.players) {
    p.ratio = p.demand > p.supply ? Math.max(ECONOMY.slow, p.supply / p.demand) : 1;
    if (p.hq) p.money += ECONOMY.drip * p.income * dt;
  }
  for (const b of [...world.blds]) {
    const p = world.player(b.owner);
    if (b.prog < 1) {
      // Elektrárna se staví vždy plnou rychlostí, aby se dalo z nedostatku energie dostat.
      const k = (dt * (b.def.power > 0 ? 1 : p.ratio)) / b.def.time;
      b.hp = Math.min(b.def.hp, b.hp + k * b.def.hp * 0.9); b.prog += k;
      if (b.prog >= 1) { b.prog = 1; if (b.kind === 'zpracovna') produce(world, b, typeOf(p.faction, 'sberac')); }
      continue;
    }
    if (b.fix) {
      const k = Math.min(ECONOMY.repair * dt, 1 - b.hp / b.def.hp), price = b.def.cost * ECONOMY.repairCost * k;
      if (p.money >= price) { p.money -= price; b.hp += k * b.def.hp; }
      if (b.hp >= b.def.hp - 0.01) { b.hp = b.def.hp; b.fix = false; }
    }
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
  const u = world.spawn(type, b.owner, b.x + (world.random() - 0.5) * 2, b.z + (UNITS[type].air ? 0 : b.def.radius + 3), 0); world.player(b.owner).made++;
  if (UNITS[type].cargo) u.order = { k: 'mine', p: 'go', d: 0 };
  else if (b.rally) world.order([u], { k: 'amove', x: b.rally.x, z: b.rally.z });
  else world.order([u], { k: 'amove', x: b.x + (world.random() - 0.5) * 14, z: b.z + b.def.radius + 10 + world.random() * 6 });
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
  let o = u.order; u.mt = (u.mt || 0) - dt;
  if (o.k === 'idle' && !o.hold && (o.wait = (o.wait || 0) + dt) > 4) o = u.order = { k: 'mine', p: u.cargo >= u.def.cargo ? 'back' : 'go', d: 0 };
  if (o.k !== 'mine') return;
  const def = u.def, p = world.player(u.owner);
  const go = (x, z, keep) => {
    if (u.path || u.mt > 0) return;
    u.mt = 0.8; const a = Math.atan2(u.x - x, u.z - z) + (world.random() - 0.5) * 1.6;
    world.route(u, x + Math.sin(a) * keep, z + Math.cos(a) * keep);
  };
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
    if (o.p === 'back') { if (edge(r, u.x, u.z) < 5) { o.p = 'drop'; u.path = null; } else go(r.x, r.z, r.def.radius + 3); } else {
      const n = Math.min((def.cargo / def.unload) * dt, u.cargo), gain = n * p.income * (p.tech.includes('tezba') ? 1.25 : 1);
      u.cargo -= n; p.money += gain; p.earned += gain; if (u.cargo <= 0.01) { u.cargo = 0; o.p = 'go'; }
    }
  }
}
