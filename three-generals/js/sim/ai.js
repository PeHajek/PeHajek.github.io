// Jednoduchý počítačový velitel: postaví základnu, těží, vyrábí tanky a útočí ve vlnách.
import { BUILDINGS, FACTIONS, UNITS, TECH_KEYS } from './data.js';
import { build, train, research, placeCheck } from './economy.js';

const LEVEL = {
  lehka: { wait: 260, every: 3, wave: 4, grow: 1, harvesters: 2, towers: 1, tech: Infinity, factories: 1, income: 0.75, focus: false },
  stredni: { wait: 185, every: 1.5, wave: 5, grow: 2, harvesters: 3, towers: 2, tech: 300, factories: 2, income: 1, focus: false },
  tezka: { wait: 130, every: 0.8, wave: 6, grow: 3, harvesters: 4, towers: 3, tech: 200, factories: 3, income: 1.25, focus: true },
};
export const aiIncome = (d) => (LEVEL[d] || LEVEL.stredni).income;
const D = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const nearest = (list, p) => list.reduce((a, b) => (!a || D(b, p) < D(a, p) ? b : a), null);

export class Bot {
  // extra = o kolik protivníků navíc stojí proti Impériu; podle toho má větší základnu i vlny
  constructor(slot, difficulty, wait, extra = 0) {
    const c = LEVEL[difficulty] || LEVEL.stredni; this.slot = slot; this.cfg = { ...c, factories: c.factories + extra, harvesters: c.harvesters + extra, towers: c.towers + extra, wave: c.wave + extra * 2, grow: c.grow + extra }; this.wait = wait ?? this.cfg.wait;
    this.startAt = null; this.next = 0; this.waves = 0; this.strike = new Set(); this.squad = new Set();
  }

  update(world) {
    if (this.startAt === null) { this.startAt = world.time + this.wait; this.next = world.time + 0.5; }
    if (world.time < this.next || world.over) return;
    this.next = world.time + this.cfg.every;
    const me = world.player(this.slot); if (me.out) return;
    const units = world.list.filter((u) => u.owner === this.slot), army = units.filter((u) => u.def.damage), blds = world.blds.filter((b) => b.owner === this.slot);
    if (world.hadBase.has(me.team) && blds.length) this.economy(world, me, units, army, blds);
    this.fight(world, me, army, blds);
  }

  // ---- Základna ----
  economy(world, me, units, army, blds) {
    const has = (k) => blds.filter((b) => b.kind === k).length, t = world.time, f = FACTIONS[me.faction];
    const hq = blds.find((b) => b.kind === 'velitelstvi') || blds[0];
    let spare = 0; for (const b of blds) spare += b.def.power;
    const ref = blds.filter((b) => b.kind === 'zpracovna'), harv = units.filter((u) => u.def.cargo).length + blds.reduce((n, b) => n + b.queue.filter((q) => UNITS[q.type].cargo).length, 0);
    // Co postavit jako další
    let want = '';
    if (!has('velitelstvi')) want = 'velitelstvi';
    else if (!ref.length) want = 'zpracovna';
    else if (!has('tovarna')) want = 'tovarna';
    else if (spare < 20) want = 'elektrarna';
    else if (has('vez') < this.cfg.towers && t > 90 + has('vez') * 70) want = 'vez';
    else if (t > this.cfg.tech && !has('vyzkum')) want = 'vyzkum';
    else if (has('tovarna') < this.cfg.factories && t > 150 * (1 + has('tovarna')) && me.money > 1800) want = 'tovarna';
    else if (me.money > 3200 && has('tovarna') < 6 && blds.every((b) => b.prog >= 1)) want = 'tovarna'; // nehromadí peníze
    else if (me.money > 2200 && has('vez') < this.cfg.towers + 3 && t > 420) want = 'vez';
    const saving = want && me.money < BUILDINGS[want].cost && want !== 'vez';
    if (want && me.money >= BUILDINGS[want].cost) this.place(world, me, want, hq, blds);
    if (harv < this.cfg.harvesters && ref.some((b) => b.prog >= 1)) { const b = ref.find((q) => q.prog >= 1 && q.queue.length < 1); if (b) train(world, b, f.harvester); }
    this.expand(world, me, army, ref, hq);
    for (const b of blds) {
      if (b.kind === 'vyzkum' && !b.tech) { const k = TECH_KEYS.find((q) => !me.tech.includes(q)); if (k) research(world, b, k); }
      if (b.kind === 'tovarna' && b.queue.length < 2 && (!saving || army.length < 3)) train(world, b, f.unit);
    }
  }

  // Najde místo pro budovu s dostatečnými mezerami, aby mezi domy projely tanky.
  place(world, me, kind, hq, blds, around) {
    const r = BUILDINGS[kind].radius; let c = around || hq;
    if (kind === 'zpracovna' && !around) c = nearest(world.deposits.filter((d) => d.left > 3000), hq) || hq;
    if (kind === 'vez') { const m = Math.hypot(hq.x, hq.z) || 1; c = { x: hq.x - (hq.x / m) * 20, z: hq.z - (hq.z / m) * 20 }; }
    for (let i = 0; i < 90; i++) {
      const a = world.random() * 6.283, q = r + 5 + (i / 90) * 34 * Math.sqrt(world.random()), x = c.x + Math.sin(a) * q, z = c.z + Math.cos(a) * q;
      if (blds.some((b) => Math.max(Math.abs(b.x - x), Math.abs(b.z - z)) < b.def.radius + r + 7)) continue;
      if (placeCheck(world, this.slot, kind, x, z).ok) return build(world, this.slot, kind, x, z);
    }
    return null;
  }

  // Když domácí naleziště dochází, obsadí s malou skupinou další.
  expand(world, me, army, ref, hq) {
    let left = 0; for (const d of world.deposits) if (ref.some((b) => D(b, d) < 60)) left += d.left;
    if (left > 5000 || !ref.length || ref.some((b) => b.prog < 1)) { this.squad.clear(); return; }
    const free = world.deposits.filter((d) => d.left > 5000 && !world.blds.some((b) => b.team !== me.team && D(b, d) < 40)), goal = nearest(free, hq);
    if (!goal || army.length < 3) return;
    if (!this.squad.size) for (const u of [...army].sort((a, b) => D(a, goal) - D(b, goal)).slice(0, 4)) { this.squad.add(u.id); this.strike.delete(u.id); }
    const s = army.filter((u) => this.squad.has(u.id)); if (!s.length) { this.squad.clear(); return; }
    if (s.some((u) => D(u, goal) < 16)) { if (me.money >= BUILDINGS.zpracovna.cost) this.place(world, me, 'zpracovna', hq, world.blds, goal); } else { const idle = s.filter((u) => u.order.k === 'idle'); if (idle.length) world.order(idle, { k: 'amove', x: goal.x + 7, z: goal.z + 7 }); }
  }

  // ---- Boj ----
  fight(world, me, army, blds) {
    if (!army.length) return;
    const foes = world.list.filter((u) => u.team !== me.team && world.visible(me.team, u)), forts = world.blds.filter((b) => b.team !== me.team && world.visible(me.team, b));
    if (!foes.length && !forts.length) return;
    const idle = army.filter((u) => u.order.k === 'idle' && !u.target && !this.squad.has(u.id));
    // Obrana základny má přednost
    const raid = blds.length && foes.find((e) => e.def.damage && blds.some((b) => D(b, e) < 38));
    if (raid) { const g = idle.filter((u) => D(u, raid) < 130); if (g.length) world.order(g, { k: 'amove', x: raid.x, z: raid.z }); }
    else if (world.time >= this.startAt) {
      const c = army.reduce((a, u) => ({ x: a.x + u.x / army.length, z: a.z + u.z / army.length }), { x: 0, z: 0 });
      const ready = idle.filter((u) => !this.strike.has(u.id)), need = blds.length ? Math.min(22, this.cfg.wave + this.waves * this.cfg.grow) : 1;
      if (ready.length >= need) {
        // Když je soupeřů víc, každá vlna si vylosuje, na koho půjde.
        const teams = [...new Set(forts.map((b) => b.team))], pick = teams[Math.floor(world.random() * teams.length)];
        const goal = nearest(forts.length ? forts.filter((b) => b.team === pick) : foes, blds[0] || c);
        this.waves++; for (const u of ready) this.strike.add(u.id); world.order(ready, { k: 'amove', x: goal.x, z: goal.z }); }
      for (const id of this.strike) if (!world.units.has(id)) this.strike.delete(id);
      const lost = idle.filter((u) => this.strike.has(u.id) && !ready.includes(u));
      if (lost.length) { const g = nearest(forts.length ? forts : foes, lost[0]); world.order(lost, { k: 'amove', x: g.x, z: g.z }); }
    }
    if (this.cfg.focus) {
      const fighting = army.filter((u) => u.target), weak = foes.filter((e) => fighting.some((u) => world.canShoot(u, e))).sort((a, b) => a.hp - b.hp)[0];
      if (weak) for (const u of fighting) if (world.canShoot(u, weak)) u.target = weak.id;
    }
  }
}
