// Jednoduchý počítačový velitel: staví základnu, těží, míchá jednotky podle soupeře a útočí ve vlnách.
// Vidí jen to, co jeho tým. Impérium místo vln postupuje pomalu v široké řadě.
import { BUILDINGS, UNITS, TECH_KEYS, ROLES, makes, typeOf } from './data.js';
import { build, train, research, repair, placeCheck } from './economy.js';
import { cellAt } from './fog.js';

const LEVEL = {
  lehka: { wait: 260, every: 3, wave: 5, grow: 1, guard: 2, harvesters: 2, towers: 1, tech: Infinity, factories: 1, income: 0.75, focus: false, adapt: 0 },
  stredni: { wait: 185, every: 1.5, wave: 6, grow: 2, guard: 3, harvesters: 3, towers: 2, tech: 300, factories: 2, income: 1, focus: false, adapt: 1 },
  tezka: { wait: 130, every: 0.8, wave: 7, grow: 3, guard: 4, harvesters: 4, towers: 3, tech: 200, factories: 3, income: 1.25, focus: true, adapt: 1.6 },
};
// Jaké jednotky má která frakce ráda
const TASTE = {
  unie: { strelec: 1.2, raketak: 1.4, dzip: 1.1, tank: 3, protiletadlo: 0.4, vrtulnik: 1.7 },
  dynastie: { strelec: 2, raketak: 1.6, dzip: 0.8, tank: 4.2, protiletadlo: 0.4, vrtulnik: 0.4 },
  duna: { strelec: 1.4, raketak: 2.4, dzip: 2.4, tank: 2.6, protiletadlo: 0.4, vrtulnik: 0.6 },
  imperium: { strelec: 2.4, raketak: 2, dzip: 0.8, tank: 4, protiletadlo: 0.5, vrtulnik: 0.5 },
};
export const aiIncome = (d) => (LEVEL[d] || LEVEL.stredni).income;
const D = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const nearest = (list, p) => list.reduce((a, b) => (!a || D(b, p) < D(a, p) ? b : a), null);
const middle = (l) => ({ x: l.reduce((a, u) => a + u.x, 0) / l.length, z: l.reduce((a, u) => a + u.z, 0) / l.length });

export class Bot {
  // extra = o kolik protivníků navíc stojí proti Impériu; podle toho má větší základnu i vlny
  constructor(slot, difficulty, wait, extra = 0) {
    const c = LEVEL[difficulty] || LEVEL.stredni; this.slot = slot; this.difficulty = difficulty; this.extra = extra;
    this.cfg = { ...c, factories: c.factories + extra, harvesters: c.harvesters + extra, towers: c.towers + extra, wave: c.wave + extra * 2, grow: c.grow + extra }; this.wait = wait ?? this.cfg.wait;
    this.startAt = null; this.next = 0; this.waves = 0; this.strike = new Set(); this.squad = new Set();
    this.fronts = []; this.saw = { pechota: 0, lehke: 0, tezke: 0, vzduch: 0 };
  }
  save() {
    const { slot, difficulty, extra, wait, startAt, next, waves, saw } = this;
    return { slot, difficulty, extra, wait, startAt, next, waves, saw, strike: [...this.strike], squad: [...this.squad], fronts: this.fronts.map((f) => ({ ...f, ids: [...f.ids] })) };
  }
  static load(d) {
    const b = new Bot(d.slot, d.difficulty, d.wait, d.extra); Object.assign(b, { startAt: d.startAt, next: d.next, waves: d.waves, saw: d.saw, strike: new Set(d.strike), squad: new Set(d.squad), fronts: d.fronts.map((f) => ({ ...f, ids: new Set(f.ids) })) });
    return b;
  }

  update(world) {
    if (this.startAt === null) { this.startAt = world.time + this.wait; this.next = world.time + 0.5; }
    if (world.time < this.next || world.over) return;
    this.next = world.time + this.cfg.every;
    const me = world.player(this.slot); if (me.out) return;
    const units = world.list.filter((u) => u.owner === this.slot), army = units.filter((u) => u.def.damage), blds = world.blds.filter((b) => b.owner === this.slot);
    const foes = world.list.filter((u) => u.team !== me.team && world.visible(me.team, u));
    this.watch(foes);
    if (world.hadBase.has(me.team) && blds.length) this.economy(world, me, units, army, blds);
    this.fight(world, me, army, blds, foes);
  }

  // Pamatuje si, jaké jednotky soupeř používá.
  watch(foes) {
    const now = { pechota: 0, lehke: 0, tezke: 0, vzduch: 0 }; for (const f of foes) if (f.def.damage) now[f.def.armor]++;
    for (const k in now) this.saw[k] = Math.max(this.saw[k] * 0.994, now[k]);
  }

  // ---- Základna ----
  economy(world, me, units, army, blds) {
    const has = (k) => blds.filter((b) => b.kind === k).length, t = world.time, taste = TASTE[me.faction];
    const hq = blds.find((b) => b.kind === 'velitelstvi') || blds[0];
    let spare = 0; for (const b of blds) spare += b.def.power;
    const ref = blds.filter((b) => b.kind === 'zpracovna'), harv = units.filter((u) => u.def.cargo).length + blds.reduce((n, b) => n + b.queue.filter((q) => UNITS[q.type].cargo).length, 0);
    const needAir = Math.min(3 + this.extra, Math.ceil(this.saw.vzduch / 2));
    // Co postavit jako další
    let want = '';
    if (!has('velitelstvi')) want = 'velitelstvi';
    else if (!ref.length) want = 'zpracovna';
    else if (!has('kasarna')) want = 'kasarna';
    else if (!has('tovarna')) want = 'tovarna';
    else if (spare < 20) want = 'elektrarna';
    else if (has('protiletadlova') < needAir) want = 'protiletadlova';
    else if (has('vez') < this.cfg.towers && t > 90 + has('vez') * 70) want = 'vez';
    else if (!has('letiste') && t > (taste.vrtulnik > 1 ? 210 : 420) && me.money > 1500) want = 'letiste';
    else if (t > this.cfg.tech && !has('vyzkum')) want = 'vyzkum';
    else if (has('tovarna') < this.cfg.factories && t > 150 * (1 + has('tovarna')) && me.money > 1800) want = 'tovarna';
    else if (me.money > 3200 && has('tovarna') < 6 && blds.every((b) => b.prog >= 1)) want = 'tovarna'; // nehromadí peníze
    else if (me.money > 2200 && has('vez') < this.cfg.towers + 3 && t > 420) want = 'vez';
    const saving = want && me.money < BUILDINGS[want].cost && want !== 'vez';
    if (want && me.money >= BUILDINGS[want].cost) this.place(world, me, want, hq, blds);
    if (harv < this.cfg.harvesters && ref.some((b) => b.prog >= 1)) { const b = ref.find((q) => q.prog >= 1 && q.queue.length < 1); if (b) train(world, b, typeOf(me.faction, 'sberac')); }
    this.expand(world, me, army, ref, hq);
    for (const b of blds) {
      if (b.kind === 'vyzkum' && !b.tech) { const k = TECH_KEYS.find((q) => !me.tech.includes(q)); if (k) research(world, b, k); }
      if (!b.fix && b.prog >= 1 && b.hp < b.def.hp * 0.65 && me.money > 500) repair(world, b);
    }
    if (!saving || army.length < 4) this.recruit(world, me, army, blds);
  }

  // Vyrábí tu jednotku, která nejvíc chybí do oblíbeného složení armády.
  recruit(world, me, army, blds) {
    const s = this.saw, a = this.cfg.adapt, sum = s.pechota + s.lehke + s.tezke + 1, w = { ...TASTE[me.faction] };
    w.raketak *= 1 + (a * 1.6 * s.tezke) / sum; w.dzip *= 1 + (a * 1.8 * s.pechota) / sum; w.tank *= 1 + (a * 0.9 * s.lehke) / sum;
    if (s.vzduch >= 1) w.protiletadlo += s.vzduch * 0.7 * Math.max(0.5, a);
    const n = {}; for (const u of army) n[u.def.role] = (n[u.def.role] || 0) + 1;
    for (const b of blds) for (const q of b.queue) { const r = UNITS[q.type].role; n[r] = (n[r] || 0) + 1; }
    const score = (r) => w[r] / ((n[r] || 0) + 0.6), makers = blds.filter((b) => b.prog >= 1 && b.kind !== 'velitelstvi' && b.kind !== 'zpracovna' && makes(me.faction, b.kind).length);
    const roles = (b) => ROLES.filter((r) => UNITS[typeOf(me.faction, r)].from === b.kind), top = Math.max(0, ...makers.flatMap((b) => roles(b).map(score)));
    for (const b of makers) {
      if (b.queue.length >= 2) continue; const r = roles(b).reduce((p, q) => (score(q) > score(p) ? q : p));
      // Budova, která umí jen to, čeho je dost, počká a nechá peníze ostatním.
      if (score(r) >= top * 0.55 && train(world, b, typeOf(me.faction, r))) n[r] = (n[r] || 0) + 1;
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
    const forts = world.forts(me.team), free = world.deposits.filter((d) => d.left > 5000 && !forts.some((b) => D(b, d) < 40)), goal = nearest(free, hq), ground = army.filter((u) => !u.def.air);
    if (!goal || ground.length < 3) return;
    if (!this.squad.size) for (const u of [...ground].sort((a, b) => D(a, goal) - D(b, goal)).slice(0, 4)) { this.squad.add(u.id); this.strike.delete(u.id); for (const f of this.fronts) f.ids.delete(u.id); }
    const s = ground.filter((u) => this.squad.has(u.id)); if (!s.length) { this.squad.clear(); return; }
    if (s.some((u) => D(u, goal) < 16)) { if (me.money >= BUILDINGS.zpracovna.cost) this.place(world, me, 'zpracovna', hq, world.blds, goal); } else { const idle = s.filter((u) => u.order.k === 'idle'); if (idle.length) world.order(idle, { k: 'amove', x: goal.x + 7, z: goal.z + 7 }); }
  }

  // ---- Boj ----
  // Kam zaútočit: známé cizí budovy, jinak nejbližší neprozkoumaný roh nebo naleziště.
  goal(world, me, from, forts, foes) {
    if (forts.length) return nearest(forts, from);
    if (foes.length && !world.fog) return nearest(foes, from);
    const seen = world.fog?.get(me.team).seen, dark = (l) => l.filter((p) => seen && !seen[cellAt(p.x, p.z)]);
    // Z podobně vzdálených rohů si vylosuje, aby všichni nešli vždy na stejného soupeře.
    const corners = dark(world.map.starts), near = nearest(corners, from), pick = near && corners.filter((p) => D(p, from) < D(near, from) * 1.15);
    const spot = near ? pick[Math.floor(world.random() * pick.length)] : nearest(dark(world.deposits), from); if (spot) return spot;
    // Všechno je prozkoumané a nic nenašel: prohledává dál náhodně, občas dostane tip, aby bitva nikdy nezamrzla.
    const real = world.blds.filter((b) => b.team !== me.team), all = real.length ? real : world.list.filter((u) => u.team !== me.team);
    if (!all.length) return null;
    return world.random() < 0.3 ? nearest(all, from) : world.deposits[Math.floor(world.random() * world.deposits.length)];
  }

  fight(world, me, army, blds, foes) {
    if (!army.length) return;
    const forts = world.forts(me.team), taken = new Set(this.squad); for (const f of this.fronts) for (const id of f.ids) taken.add(id);
    const idle = army.filter((u) => u.order.k === 'idle' && !u.target && !taken.has(u.id));
    // Obrana základny má přednost
    const raid = blds.length && foes.find((e) => e.def.damage && blds.some((b) => D(b, e) < 38));
    if (raid) { const g = idle.filter((u) => D(u, raid) < 130); if (g.length) world.order(g, { k: 'amove', x: raid.x, z: raid.z }); }
    else if (world.time >= this.startAt) {
      // Malá posádka zůstává doma, aby základna nebyla při útoku prázdná.
      const post = blds[0] && new Set(idle.filter((u) => !this.strike.has(u.id)).sort((a, b) => D(a, blds[0]) - D(b, blds[0])).slice(0, this.cfg.guard).map((u) => u.id));
      const ready = idle.filter((u) => !this.strike.has(u.id) && !post?.has(u.id)), need = blds.length ? Math.min(24, this.cfg.wave + this.waves * this.cfg.grow) : 1;
      if (ready.length >= need) this.attack(world, me, ready, blds[0] || middle(army), forts, foes);
      for (const id of this.strike) if (!world.units.has(id)) this.strike.delete(id);
      const rest = idle.filter((u) => this.strike.has(u.id));
      if (rest.length) { const g = this.goal(world, me, rest[0], forts, foes); if (g) world.order(rest, { k: 'amove', x: g.x, z: g.z }); }
    }
    this.advance(world);
    if (this.cfg.focus) {
      const fighting = army.filter((u) => u.target), weak = foes.filter((e) => fighting.some((u) => world.canShoot(u, e))).sort((a, b) => a.hp - b.hp)[0];
      if (weak) for (const u of fighting) if (world.canShoot(u, weak)) u.target = weak.id;
    }
  }

  attack(world, me, ready, from, forts, foes) {
    this.waves++;
    // Když je soupeřů víc, každá vlna si vylosuje, na koho půjde.
    const owners = [...new Set(forts.map((b) => b.owner))], pick = owners[Math.floor(world.random() * owners.length)];
    if (me.faction !== 'imperium' || ready.length < 5) {
      const g = this.goal(world, me, from, forts.filter((b) => b.owner === pick), foes); if (!g) return;
      for (const u of ready) this.strike.add(u.id); world.order(ready, { k: 'amove', x: g.x, z: g.z }); return;
    }
    // Impérium: velká armáda se rozdělí na všechny známé soupeře a jde v řadě krok za krokem.
    const parts = Math.max(1, Math.min(owners.length, Math.floor(ready.length / 7)));
    for (let i = 0; i < parts; i++) {
      const ids = ready.filter((_, k) => k % parts === i), g = this.goal(world, me, from, parts > 1 ? forts.filter((b) => b.owner === owners[i]) : forts.filter((b) => b.owner === pick), foes); if (!g) continue;
      const c = middle(ids), pts = []; let p = c;
      for (const q of world.path.find(c.x, c.z, g.x, g.z)) { const d = D(p, q), n = Math.max(1, Math.round(d / 30)); for (let k = 1; k <= n; k++) pts.push({ x: p.x + ((q.x - p.x) * k) / n, z: p.z + ((q.z - p.z) * k) / n }); p = q; }
      const f = { ids: new Set(ids.map((u) => u.id)), pts, i: 0, t: world.time }; this.fronts.push(f); world.order(ids, { k: 'amove', ...pts[0], wide: true });
    }
  }
  // Řada se pohne dál, až když většina dorazí a nebojuje se.
  advance(world) {
    this.fronts = this.fronts.filter((f) => {
      const l = [...f.ids].map((id) => world.units.get(id)).filter(Boolean); f.ids = new Set(l.map((u) => u.id)); if (!l.length) return false;
      const p = f.pts[f.i], busy = l.filter((u) => u.target).length > l.length / 3, near = l.filter((u) => D(u, p) < 24).length;
      if (busy) { f.t = world.time; return true; }
      if (near < l.length * 0.6 && world.time - f.t < 18) return true;
      if (++f.i >= f.pts.length) { for (const u of l) this.strike.add(u.id); return false; }
      f.t = world.time; world.order(l, { k: 'amove', ...f.pts[f.i], wide: true }); return true;
    });
  }
}
