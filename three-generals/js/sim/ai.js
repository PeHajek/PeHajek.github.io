// Jednoduchý počítačový velitel: staví základnu, těží, míchá jednotky podle soupeře a útočí ve vlnách.
// Vidí jen to, co jeho tým. Impérium místo vln postupuje pomalu v široké řadě.
import { EMPIRE, BUILDINGS, UNITS, techsOf, skillOf, rolesOf, POWERS, powersOf, makes, typeOf, defenseOf, upgradeOf, SKILLS, MEND, allowed, antiAir } from './data.js';
import { useSkill, owned, buyMg } from './special.js';
import { learn, usePower, strike, tunnels } from './traits.js';
import { build, train, research, repair, sell, placeCheck, upgrade } from './economy.js';
import { cellAt } from './fog.js';
import { seizable } from './elite.js';
import { hackable } from './raiders.js';
import { isField } from './airfield.js';
import { WELL } from './wells.js';
import { LAND, COAST, shore, seaDir } from './map.js';

const LEVEL = {
  // Beta (jen Impérium): pořád chodí malé skupinky, nikdy velká armáda. pause = klid mezi výpady (s), top = nejvíc jednotek ve výpadu, most = kolik jednotek si drží
  beta: { wait: 210, every: 3, wave: 3, grow: 0.25, guard: 2, harvesters: 2, dozers: 1, towers: 1, tech: Infinity, factories: 1, income: 0.6, focus: false, adapt: 0, power: 150, super: Infinity, retreat: 0, split: 0, sea: 1200, fleet: 1, pause: 55, top: 6, most: 14 },
  lehka: { wait: 260, every: 3, wave: 5, grow: 1, guard: 2, harvesters: 2, dozers: 1, towers: 1, tech: Infinity, factories: 1, income: 0.75, focus: false, adapt: 0, power: 60, super: Infinity, retreat: 0, split: 0, sea: 540, fleet: 3 },
  stredni: { wait: 185, every: 1.5, wave: 6, grow: 2, guard: 3, harvesters: 3, dozers: 2, towers: 2, tech: 300, factories: 2, income: 1, focus: false, adapt: 1, power: 20, super: 900, retreat: 0.45, split: 0.25, sea: 330, fleet: 6 },
  tezka: { wait: 130, every: 0.8, wave: 7, grow: 3, guard: 4, harvesters: 4, dozers: 3, towers: 3, tech: 200, factories: 3, income: 1.25, focus: true, adapt: 1.6, power: 6, super: 660, retreat: 0.6, split: 0.45, sea: 240, fleet: 9 },
};
// Jaké jednotky má která frakce ráda
const TASTE = {
  unie: { strelec: 1.2, raketak: 1.4, dzip: 1.1, tank: 2, tank2: 1.6, protiletadlo: 0.4, vrtulnik: 1.7, zvlastni: 2 },
  dynastie: { strelec: 2, raketak: 1.6, dzip: 0.8, tank: 4.2, protiletadlo: 0.4, vrtulnik: 0.4, stihac: 0.5, zvlastni: 1.5 },
  duna: { strelec: 1.4, raketak: 2.4, dzip: 2.4, tank: 1.7, tank2: 1.5, protiletadlo: 0.4, vrtulnik: 0.6, zvlastni: 2.6 },
  imperium: { strelec: 2.4, raketak: 2, dzip: 0.8, tank: 4, protiletadlo: 0.5, vrtulnik: 0.5, zvlastni: 0.8 },
};
export const aiIncome = (d) => (LEVEL[d] || LEVEL.stredni).income;
const D = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const nearest = (list, p) => list.reduce((a, b) => (!a || D(b, p) < D(a, p) ? b : a), null);
const middle = (l) => ({ x: l.reduce((a, u) => a + u.x, 0) / l.length, z: l.reduce((a, u) => a + u.z, 0) / l.length });

const worth = (l) => l.reduce((s, u) => s + (u.def.damage ? u.def.cost * (0.4 + (0.6 * u.hp) / u.def.hp) : 0), 0);
// Střed místa, kde je pohromadě nejvíc cílů (podle ceny)
function cluster(list, r) {
  let best = null, bv = 0; for (const a of list) { let v = 0; const l = []; for (const b of list) if (D(a, b) < r) { v += b.def.cost; l.push(b); } if (v > bv) { bv = v; best = { ...middle(l), v, n: l.length }; } }
  return best;
}

export class Bot {
  // extra = o kolik protivníků navíc stojí proti Impériu; podle toho má větší základnu i vlny
  constructor(slot, difficulty, wait, extra = 0) {
    const c = LEVEL[difficulty] || LEVEL.stredni; this.slot = slot; this.difficulty = difficulty; this.extra = extra;
    this.cfg = { ...c, factories: c.factories + extra, harvesters: c.harvesters + extra, dozers: c.dozers + extra, towers: c.towers + extra, wave: c.wave + extra * (c.top ? 1 : 2), grow: c.top ? c.grow : c.grow + extra, top: (c.top || 24) + (c.top ? extra * 2 : 0), most: (c.most || Infinity) + extra * 6, guard: c.guard + extra * 3, fleet: c.fleet + extra * 2 }; this.wait = wait ?? this.cfg.wait + extra * 45;
    this.startAt = null; this.next = 0; this.waves = 0; this.strike = new Set(); this.squad = new Set();
    this.fronts = []; this.saw = { pechota: 0, lehke: 0, tezke: 0, vzduch: 0, lod: 0, ponorka: 0 }; this.dry = 0; this.nextShip = 0; this.nextPower = 0; this.calmTill = 0; this.nextOil = 0; this.nextWave = 0; this.guards = new Set();
  }
  save() {
    const { slot, difficulty, extra, wait, startAt, next, waves, saw, nextPower, calmTill, dry, nextShip, nextOil, nextWave } = this;
    return { slot, difficulty, extra, wait, startAt, next, waves, saw, nextPower, calmTill, dry, nextShip, nextOil, nextWave, strike: [...this.strike], squad: [...this.squad], fronts: this.fronts.map((f) => ({ ...f, ids: [...f.ids] })) };
  }
  static load(d) {
    const b = new Bot(d.slot, d.difficulty, d.wait, d.extra); Object.assign(b, { startAt: d.startAt, next: d.next, waves: d.waves, saw: { ...b.saw, ...d.saw }, dry: d.dry || 0, nextShip: d.nextShip || 0, nextOil: d.nextOil || 0, nextWave: d.nextWave || 0, nextPower: d.nextPower || 0, calmTill: d.calmTill || 0, strike: new Set(d.strike), squad: new Set(d.squad), fronts: d.fronts.map((f) => ({ ...f, ids: new Set(f.ids) })) });
    return b;
  }

  update(world) {
    if (this.startAt === null) { this.startAt = world.time + this.wait; this.next = world.time + 0.5; }
    if (world.time < this.next || world.over) return;
    this.next = world.time + this.cfg.every;
    const me = world.player(this.slot); if (me.out) return;
    const units = world.list.filter((u) => u.owner === this.slot && !u.empty), army = units.filter((u) => u.def.damage && !u.def.sea), fleet = units.filter((u) => u.def.damage && u.def.sea), blds = world.blds.filter((b) => b.owner === this.slot);
    const foes = world.list.filter((u) => u.team !== me.team && !u.empty && world.visible(me.team, u));
    this.watch(foes);
    if (blds.length) this.oil(world, me, army, blds);
    if (world.hadBase.has(me.team) && blds.length) this.economy(world, me, units, army, blds, fleet);
    this.command(world, me, army, blds, foes); this.crew(world, me, army);
    this.special(world, me, army, blds, foes, units);
    this.fight(world, me, army, blds, foes, units); if (fleet.length) this.sail(world, me, fleet, blds, foes);
  }

  // Pamatuje si, jaké jednotky soupeř používá.
  watch(foes) {
    const now = { pechota: 0, lehke: 0, tezke: 0, vzduch: 0, lod: 0, ponorka: 0 }; for (const f of foes) if (f.def.damage) now[f.def.armor]++;
    for (const k in now) this.saw[k] = Math.max(this.saw[k] * 0.994, now[k]);
  }

  // ---- Základna ----
  economy(world, me, units, army, blds, fleet) {
    const has = (k) => blds.filter((b) => b.kind === k).length, t = world.time, taste = TASTE[me.faction];
    const hq = blds.find((b) => b.kind === 'velitelstvi') || blds[0];
    let spare = 0; for (const b of blds) spare += b.def.power;
    const ref = blds.filter((b) => b.kind === 'zpracovna'), harv = units.filter((u) => u.def.cargo).length + blds.reduce((n, b) => n + b.queue.filter((q) => UNITS[q.type].cargo).length, 0);
    const needAir = Math.min(3 + this.extra, Math.ceil(this.saw.vzduch / 2));
    // Co postavit jako další; own = zvláštní obrana frakce
    const own = defenseOf(me.faction), aa = allowed(me.faction, 'protiletadlova') ? 'protiletadlova' : 'vez', towers = this.cfg.towers + (aa === 'vez' ? needAir : 0); let want = '';
    if (!has('velitelstvi')) want = 'velitelstvi';
    else if (!ref.length) want = 'zpracovna';
    else if (!has('kasarna')) want = 'kasarna';
    else if (!has('tovarna')) want = 'tovarna';
    else if (spare < 20) want = 'elektrarna';
    else if (t > this.cfg.super && has('vyzkum') && !has('zbran') && army.length >= 12 && spare >= 0) want = spare < 70 ? 'elektrarna' : 'zbran';
    else if (has(aa) < needAir) want = aa;
    else if (has('vez') < towers && t > 90 + has('vez') * 70) want = 'vez';
    else if (!has('letiste') && t > (taste.vrtulnik > 1 ? 210 : 420) && me.money > 1500) want = 'letiste';
    else if (!has('pristav') && t > this.dry && has('vez') && army.length >= (this.saw.lod >= 1 ? 4 : 8) && me.money > (this.saw.lod >= 1 ? 1000 : 1300) && t > this.cfg.sea * (this.saw.lod >= 1 ? 0.5 : 1)) want = 'pristav';
    else if (!has('vyzkum') && (t > this.cfg.tech || (this.cfg.adapt && me.money > 7000 && has('tovarna') > 1))) want = 'vyzkum';
    else if (has('vyzkum') && has(own) < Math.min(3, this.cfg.towers - 1 + this.extra) && t > this.cfg.tech + 60 + has(own) * 120 && me.money > BUILDINGS[own].cost + 500) want = spare + BUILDINGS[own].power < 0 ? 'elektrarna' : own;
    else if (has('tovarna') < this.cfg.factories && t > 150 * (1 + has('tovarna')) && me.money > 1800) want = 'tovarna';
    else if (!this.cfg.pause && me.money > 3200 && has('tovarna') < 6 && blds.every((b) => b.prog >= 1)) want = 'tovarna'; // nehromadí peníze
    else if (!this.cfg.pause && me.money > 2200 && has('vez') < towers + 3 && t > 420) want = 'vez';
    const saving = want && me.money < BUILDINGS[want].cost && want !== 'vez' && want !== own;
    // Staví buldozery: nezačíná víc staveb, než kolik jich má. O ztracený si hned řekne, další až s továrnou.
    const sites = blds.filter((b) => b.prog < 1), crew = units.filter((u) => u.def.dozer).length, free = sites.length < crew, dozer = typeOf(me.faction, 'buldozer'), coming = blds.reduce((n, b) => n + b.queue.filter((q) => q.type === dozer).length, 0);
    if (crew + coming < (has('tovarna') && ref.length ? this.cfg.dozers : 1)) { const b = blds.find((q) => q.prog >= 1 && q.kind === 'velitelstvi' && !q.queue.length) || blds.find((q) => q.prog >= 1 && q.kind === 'tovarna' && q.queue.length < 2); if (b) train(world, b, dozer); }
    for (const b of sites) b.hold = false; for (const b of sites) if (b.prog <= 0 && t - b.since > 120) sell(world, b); // nikdo se tam nedostane
    if (want && free && me.money >= BUILDINGS[want].cost && !this.place(world, me, want, hq, blds) && want === 'pristav') this.dry = t + 60; // na břehu teď není místo
    const src = ref.filter((b) => b.prog >= 1); if (!src.length && harv < 1) src.push(...blds.filter((b) => b.kind === 'velitelstvi' && b.prog >= 1));
    if (harv < this.cfg.harvesters && src.length) { const b = src.find((q) => q.queue.length < 1); if (b) train(world, b, typeOf(me.faction, 'sberac')); }
    if (me.faction === 'duna') this.dig(world, me, army, blds, hq);
    const broke = this.expand(world, me, army, ref, hq) || !ref.length; // bez příjmu nejdřív šetří na rafinerii
    for (const b of blds) {
      if (b.kind === 'vyzkum' && !b.tech) { const flock = army.filter((u) => u.def.skill === 'baraz').length, todo = techsOf(me.faction).filter((q) => !me.tech.includes(q) && (q !== 'baraz' || flock)), k = flock >= 3 && todo.includes('baraz') ? 'baraz' : todo[0]; if (k) research(world, b, k); }
    }
    // Oprava: jede na ni buldozer, proto jen když se nestaví a u budovy není nepřítel; vždy jen jedna.
    if (crew && !sites.length && me.money > 500 && !blds.some((b) => b.fix)) { const b = blds.filter((q) => q.prog >= 1 && q.hp < q.def.hp * 0.65 && !world.list.some((e) => e.team !== me.team && e.def.damage && !e.empty && D(e, q) < 40 && world.visible(me.team, e))).sort((p, q) => p.hp / p.def.hp - q.hp / q.def.hp)[0]; if (b) repair(world, b); }
    // Druhá úroveň obrany, když zbývají peníze; vždy jen jedna najednou
    if (!broke && !saving && this.cfg.adapt && t > 360 && has(own) && me.money > (this.cfg.adapt > 1 ? 2300 : 3200) && !blds.some((b) => b.lift)) { const l = blds.filter((b) => upgradeOf(b.kind) && b.lv === 1 && b.prog >= 1); if (l.length) upgrade(world, l[Math.floor(world.random() * l.length)]); }
    // Jednotka se schopností, jakmile stojí výzkum a je s kým bojovat
    const spec = typeOf(me.faction, 'specialista'), many = this.cfg.adapt > 1 && (UNITS[spec].damage || me.money > 3500) ? 2 : 1;
    if (!broke && !saving && this.cfg.adapt && army.length >= (UNITS[spec].damage ? 6 : 11) && me.money > UNITS[spec].cost + 300 && owned(world, this.slot, spec) < many && blds.some((b) => b.kind === 'vyzkum' && b.prog >= 1)) { const b = blds.find((q) => q.kind === 'tovarna' && q.prog >= 1 && q.queue.length < 2); if (b) train(world, b, spec); }
    // Nejsilnější jednotka frakce, když už má slušnou armádu a peníze navíc
    const top = typeOf(me.faction, 'elita'), T = UNITS[top];
    const lab = T && !broke && this.cfg.adapt && blds.some((b) => b.kind === T.needs && b.prog >= 1) && blds.find((q) => q.kind === T.from && q.prog >= 1 && q.queue.length < 2), n = lab ? owned(world, this.slot, top) : 0;
    const L = UNITS[typeOf(me.faction, 'odpalovac')], lk = L && !broke && this.cfg.adapt && has('vyzkum') && army.length >= 11 ? owned(world, this.slot, typeOf(me.faction, 'odpalovac')) : 9, thrift = !lk && (t + 120) % 240 < L.cost / 15; // na odpalovač raket si šetří v jinou dobu
    const hoard = (lab && !n && has(own) && army.length >= 9 && t % 240 < T.cost / 15) || thrift; // na první si čas od času chvíli šetří a jiné jednotky nekupuje
    if (lab && n < (this.cfg.adapt > 1 ? 2 : 1) && army.length >= (T.seize ? 8 : 9) && me.money > T.cost + (hoard ? 0 : 500) && (hoard || !saving)) train(world, lab, top);
    // Karel: jeden
    const K = me.faction === 'duna' && UNITS.karel_duna; if (K && !broke && !saving && !hoard && has(own) && this.cfg.adapt && army.length >= 8 && me.money > K.cost + 400 && blds.some((b) => b.kind === K.needs && b.prog >= 1) && owned(world, this.slot, 'karel_duna') < 1) { const b = blds.find((q) => q.kind === K.from && q.prog >= 1 && q.queue.length < 2); if (b) train(world, b, 'karel_duna'); }
    // Hacker: jeden, když je s kým ho poslat
    const H = me.faction === 'dynastie' && UNITS.hacker_dynastie; if (H && !broke && !saving && !hoard && has(own) && this.cfg.adapt && army.length >= 10 && me.money > H.cost + 700 && !owned(world, this.slot, 'hacker_dynastie')) { const b = blds.find((q) => q.kind === H.from && q.prog >= 1 && q.queue.length < 2); if (b) train(world, b, 'hacker_dynastie'); }
    // Odpalovač raket: nejdřív jeden, chytřejší velitel i druhý
    if (lk < Math.min(2, this.cfg.adapt) && me.money > L.cost + (thrift ? 0 : 300) && (thrift || (!saving && !hoard))) { const b = blds.find((q) => q.kind === L.from && q.prog >= 1 && q.queue.length < 2); if (b) train(world, b, typeOf(me.faction, 'odpalovac')); }
    // Overloadu přikoupí kulomet, jakmile na něj má; lodi Unie, když soupeř létá
    const big = !broke && me.money > 1500 && [...army, ...(this.saw.vzduch >= 1 ? fleet : [])].filter((u) => u.def.mg && !u.mg && !u.mi); if (big?.length) buyMg(world, big);
    const ship = !broke && !saving && this.shipyard(world, me, army, fleet, blds); // na loď chvíli šetří
    if (army.length < this.cfg.most) if (broke ? me.money > BUILDINGS.zpracovna.cost + 300 || army.length < 2 : (!saving || army.length < 4) && !ship && !hoard) this.recruit(world, me, army, blds);
  }

  // Ropné vrty: posílá k nim dvojice pěšáků. Lehký počítač obsazuje jen ten u své základny.
  oil(world, me, army, blds) {
    this.guards.clear(); const hq = blds.find((b) => b.kind === 'velitelstvi') || blds[0], ally = (o) => o.owner >= 0 && world.player(o.owner).team === me.team, men = army.filter((u) => u.def.walk);
    let goal = null, gd = Infinity; const forts = world.forts(me.team);
    for (const o of world.wells) {
      if (ally(o) && o.k >= 1) continue; const at = men.filter((u) => D(u, o) < WELL.r || (u.order.x !== undefined && D(u.order, o) < WELL.r)); for (const u of at) this.guards.add(u.id); // dokud neobsadí, nikam jinam nejdou
      if (at.length >= 2) continue; const d = D(o, hq); if (d > (this.cfg.adapt ? 60 + Math.max(0, world.time - 150) * 0.35 : 60) || forts.some((b) => b.def.range && D(b, o) < 34)) continue; if (d < gd) { gd = d; goal = o; }
    }
    if (!goal || world.time < this.nextOil || world.time < 45) return;
    const free = men.filter((u) => u.order.k === 'idle' && !u.target && !this.guards.has(u.id) && !this.squad.has(u.id) && !this.strike.has(u.id)).sort((a, b) => D(a, goal) - D(b, goal)).slice(0, 2); if (free.length < (gd < 60 ? 1 : 2)) return;
    world.order(free, { k: 'amove', x: goal.x, z: goal.z }); for (const u of free) this.guards.add(u.id); this.nextOil = world.time + (this.cfg.adapt > 1 ? 14 : 30);
  }

  // Prázdná vozidla (Karel jim sestřelil řidiče): nejbližší volný pěšák nastoupí, dokud to neudělá soupeř.
  crew(world, me, army) {
    for (const t of world.list) {
      if (!t.empty || !world.visible(me.team, t) || army.some((u) => u.order.k === 'board' && u.order.t === t.id)) continue;
      const u = nearest(army.filter((q) => q.def.walk && !q.def.max && q.order.k !== 'board' && !q.under && D(q, t) < 45), t); if (u) world.order([u], { k: 'board', t: t.id });
    }
  }

  // Vyrábí tu jednotku, která nejvíc chybí do oblíbeného složení armády.
  recruit(world, me, army, blds) {
    const s = this.saw, a = this.cfg.adapt, sum = s.pechota + s.lehke + s.tezke + 1, w = { ...TASTE[me.faction] };
    w.raketak *= 1 + (a * 1.6 * s.tezke) / sum; w.dzip *= 1 + (a * 1.8 * s.pechota) / sum; for (const k of ['tank', 'tank2']) if (w[k]) w[k] *= 1 + (a * 0.9 * s.lehke) / sum;
    if (s.vzduch >= 1) { w.protiletadlo += s.vzduch * 0.7 * Math.max(0.5, a); if (w.stihac) w.stihac += s.vzduch * 0.35 * a; } if (s.lod >= 1) w.vrtulnik += s.lod * 0.5 * a;
    const n = {}; for (const u of army) n[u.def.role] = (n[u.def.role] || 0) + 1;
    for (const b of blds) for (const q of b.queue) { const r = UNITS[q.type].role; n[r] = (n[r] || 0) + 1; }
    const open = (r) => { const q = UNITS[typeOf(me.faction, r)].needs; return !q || blds.some((b) => b.kind === q && b.prog >= 1); };
    const score = (r) => (open(r) ? w[r] / ((n[r] || 0) + 0.6) : 0), makers = blds.filter((b) => b.prog >= 1 && b.kind !== 'velitelstvi' && b.kind !== 'zpracovna' && b.kind !== 'pristav' && makes(me.faction, b.kind).length);
    const roles = (b) => rolesOf(me.faction).filter((r) => !UNITS[typeOf(me.faction, r)].max && UNITS[typeOf(me.faction, r)].from === b.kind), top = Math.max(0, ...makers.flatMap((b) => roles(b).map(score)));
    for (const b of makers) {
      if (b.queue.length >= 2) continue; const r = roles(b).reduce((p, q) => (score(q) > score(p) ? q : p));
      // Budova, která umí jen to, čeho je dost, počká a nechá peníze ostatním.
      if (score(r) >= top * 0.55 && train(world, b, typeOf(me.faction, r))) n[r] = (n[r] || 0) + 1;
    }
  }

  // Duna staví věže s tunelem u soupeře, aby posily nemusely jezdit přes celou mapu.
  dig(world, me, army, blds, hq) {
    const all = blds.filter((b) => b.kind === 'vez'); if (me.money < 1100 || all.length < 1 || all.length > 6 || all.some((b) => b.prog < 1)) return;
    const front = army.filter((u) => this.strike.has(u.id) && !u.def.air && D(u, hq) > 75 && all.every((b) => D(b, u) > 45)); if (front.length < 4) return;
    const c = front.reduce((p, u) => (D(u, hq) < D(p, hq) ? u : p)); this.place(world, me, 'vez', hq, world.blds, c);
  }

  // Najde místo pro budovu s dostatečnými mezerami, aby mezi domy projely tanky.
  place(world, me, kind, hq, blds, around) {
    const r = BUILDINGS[kind].radius; let c = around || hq; if (kind === 'pristav') return this.dock(world, me, hq, blds);
    if (kind === 'zpracovna' && !around) c = nearest(world.deposits.filter((d) => d.left > 3000), hq) || hq;
    if ((kind === 'vez' || BUILDINGS[kind].only) && !around) { const m = Math.hypot(hq.x, hq.z) || 1; c = { x: hq.x - (hq.x / m) * 20, z: hq.z - (hq.z / m) * 20 }; }
    // Když je kolem základny plno, zkusí to dál od středu, u krajních budov a s užší uličkou.
    for (let i = 0; i < 200; i++) {
      const far = i >= 90; if (far && i % 10 === 0 && !around) c = blds[Math.floor(world.random() * blds.length)] || c;
      const a = world.random() * 6.283, q = r + 5 + (far ? 16 : (i / 90) * 34) * Math.sqrt(world.random()), x = c.x + Math.sin(a) * q, z = c.z + Math.cos(a) * q;
      if (blds.some((b) => Math.max(Math.abs(b.x - x), Math.abs(b.z - z)) < b.def.radius + r + (far ? 4.5 : 7))) continue;
      if (placeCheck(world, this.slot, kind, x, z).ok) return build(world, this.slot, kind, x, z);
    }
    return null;
  }

  // Když domácí naleziště dochází, obsadí s malou skupinou další.
  expand(world, me, army, ref, hq) {
    let left = 0; for (const d of world.deposits) if (ref.some((b) => D(b, d) < 60)) left += d.left;
    if (left > 9000 || !ref.length || ref.some((b) => b.prog < 1)) { this.squad.clear(); return false; }
    const forts = world.forts(me.team), free = world.deposits.filter((d) => d.left > 5000 && !forts.some((b) => D(b, d) < 40)), goal = nearest(free, hq), ground = army.filter((u) => !u.def.air);
    if (!goal) return false; if (ground.length < 3) return left < 1500 && ground.length > 1;
    if (!this.squad.size) for (const u of [...ground].sort((a, b) => D(a, goal) - D(b, goal)).slice(0, 4)) { this.squad.add(u.id); this.strike.delete(u.id); for (const f of this.fronts) f.ids.delete(u.id); }
    const s = ground.filter((u) => this.squad.has(u.id)); if (!s.length) { this.squad.clear(); return false; }
    const there = s.some((u) => D(u, goal) < 16);
    if (there) { if (me.money >= BUILDINGS.zpracovna.cost) this.place(world, me, 'zpracovna', hq, world.blds, goal); } else { const idle = s.filter((u) => u.order.k === 'idle'); if (idle.length) world.order(idle, { k: 'amove', x: goal.x + 7, z: goal.z + 7 }); }
    return there || left < 1500;
  }

  // ---- Schopnosti velitele a ničivá zbraň ----
  command(world, me, army, blds, foes) {
    if (world.time < this.nextPower) return; this.nextPower = world.time + 2 + this.cfg.power * world.random();
    // Nejdřív silná vlastní schopnost, pak ostatní.
    const all = powersOf(me.faction), order = [all[2], all[3], all[1], all[0]], next = order.find((k) => !(k in me.powers)); if (next) learn(world, me, next);
    const ready = (k) => k in me.powers && me.powers[k] <= world.time, forts = world.forts(me.team), home = blds[0], busy = army.filter((u) => u.target && !u.def.air), front = busy.length >= 4 ? middle(busy) : null;
    // Cíle, na kterých se výbuchy nejvíc vyplatí
    const slow = foes.filter((u) => !u.def.air && u.v < 5), hit = cluster([...slow, ...forts.filter((b) => world.sees(me.team, b.x, b.z))], 14);
    for (const k of ['nalet', 'palba']) if (ready(k) && hit && hit.v > 2200) { usePower(world, me, k, hit.x, hit.z); return; }
    if (ready('boure')) { const c = cluster([...foes.filter((u) => u.def.damage), ...forts.filter((b) => b.def.range && world.sees(me.team, b.x, b.z))], 20); if (c && c.n >= 4 && (front ? D(c, front) < 60 : home && D(c, home) < 60)) { usePower(world, me, 'boure', c.x, c.z); return; } }
    for (const k of ['posily', 'prepad', 'drony']) if (ready(k) && front && usePower(world, me, k, front.x, front.z)) return;
    if (ready('oprava')) { const c = cluster(army.filter((u) => u.hp < u.def.hp * 0.6), 15); if (c && c.n >= 4) { usePower(world, me, 'oprava', c.x, c.z); return; } }
    if (ready('pruzkum') && forts.length && world.random() < 0.3) { const b = forts[Math.floor(world.random() * forts.length)]; usePower(world, me, 'pruzkum', b.x, b.z); }
    const gun = blds.find((b) => b.kind === 'zbran' && b.prog >= 1 && b.charge <= 0);
    if (gun && forts.length) { const enemy = forts.find((b) => b.kind === 'zbran'), c = enemy || cluster(forts, 18); if (c) strike(world, gun, c.x, c.z); }
  }

  // ---- Jednotky se schopností ----
  special(world, me, army, blds, foes, units) {
    this.elite(world, me, blds, foes, units);
    const l = units.filter((u) => skillOf(u.def, me.tech) && !u.under && !u.cast && !u.bz); if (!l.length) return;
    const home = blds[0], ground = army.filter((u) => !u.def.air), out = ground.filter((u) => this.strike.has(u.id)), busy = ground.filter((u) => u.target), front = busy.length >= 3 ? middle(busy) : out.length >= 4 ? middle(out) : null, forts = world.forts(me.team);
    const go = (u, p) => { const o = u.order; if (D(u, p) > 8 && (o.k === 'idle' || o.x === undefined || D(o, p) > 12)) world.order([u], { k: 'move', x: p.x, z: p.z }); };
    for (const u of l) {
      const S = SKILLS[u.def.skill], can = u.ready <= world.time;
      if (u.def.skill === 'povel') { if (can && ground.filter((q) => q.target && D(q, u) < S.r).length >= 4) useSkill(world, u); continue; } // jede s armádou
      if (u.def.skill === 'baraz') {
        if (!can || u.land > 0.3 || u.hp < u.def.hp * 0.4) continue; const c = cluster([...foes.filter((e) => !e.def.air && e.v < 5 && D(e, u) < S.reach + 14), ...forts.filter((b) => b.def.range && D(b, u) < S.reach + 14 && world.sees(me.team, b.x, b.z))], S.r);
        if (c && c.v >= 1300) useSkill(world, u, c.x, c.z); continue;
      }
      if (u.def.skill === 'vypadek') {
        const n = foes.filter((e) => !e.def.air && !e.def.sea && !e.def.walk && D(e, u) < S.r).length + forts.filter((b) => b.def.range && D(b, u) < S.r).length * 1.5;
        if (can && n >= 2.5 && (busy.some((q) => D(q, u) < 40) || u.hp < u.def.hp * 0.7)) { useSkill(world, u); continue; }
        // Drží se kousek za frontou, vybitý se vrací dál od střelby.
        if (front) { const to = home || front, d = D(front, to) || 1, k = can ? -3 : 26; go(u, { x: front.x + ((to.x - front.x) / d) * k, z: front.z + ((to.z - front.z) / d) * k }); } else if (home) go(u, { x: home.x - Math.sign(home.x) * 12, z: home.z - Math.sign(home.z) * 12 });
      } else if (u.def.skill === 'naloz') {
        // Výbušný vůz vyrazí na nejdražší shluk nepřátel, jinak čeká za armádou.
        if (u.order.k === 'attack') continue; const c = cluster([...foes.filter((e) => !e.def.air && !e.def.sea && D(e, u) < 80), ...forts.filter((b) => D(b, u) < 80 && world.units.has(b.id))], 9);
        const t = c && c.v >= 900 && (front || (home && D(c, home) < 60)) && nearest([...foes.filter((e) => !e.def.air && !e.def.sea), ...forts.filter((b) => world.units.has(b.id))], c); if (t) { world.order([u], { k: 'attack', t: t.id }); continue; }
        const to = home || front; if (front && to) { const d = D(front, to) || 1; go(u, { x: front.x + ((to.x - front.x) / d) * 14, z: front.z + ((to.z - front.z) / d) * 14 }); } else if (home) go(u, { x: home.x - Math.sign(home.x) * 12, z: home.z - Math.sign(home.z) * 12 });
      } else {
        const W = world.wrecks.filter((q) => !q.used && (!home || D(q, home) < 130)); let best = null, bd = Infinity;
        for (const a of W) { const g = W.filter((q) => D(q, a) < 12); if (g.length < S.need || foes.some((e) => e.def.damage && D(e, a) < 36)) continue; const d = D(a, u); if (d < bd) { bd = d; best = middle(g); } }
        if (can && best && D(best, u) < 9 && useSkill(world, u)) continue; if (best) go(u, best); else if (home) go(u, { x: home.x - Math.sign(home.x) * 14, z: home.z - Math.sign(home.z) * 14 });
      }
    }
  }

  // Bombardér lítá na budovy, kde je nejmíň protiletadlové obrany; pirát číhá na drahá vozidla.
  elite(world, me, blds, foes, units) {
    const home = blds[0], own = units.filter((u) => u.order.k === 'idle' && !u.target);
    // Stíhačky: nejdřív cizí letadla, jinak doprovod útoku. Bez práce se samy vrátí na letiště.
    const jets = own.filter((u) => u.def.jet && u.hp > u.def.hp * 0.5); if (jets.length) {
      const sky = nearest(foes.filter((e) => e.def.air && !e.land), jets[0]), out = units.filter((q) => this.strike.has(q.id) && q.target), to = sky && D(sky, jets[0]) < 150 ? sky : jets.length > 1 && out.length >= 4 ? middle(out) : null;
      if (to) world.order(jets, { k: 'amove', x: to.x, z: to.z });
    }
    this.hack(world, blds, foes, units);
    for (const u of own.filter((q) => q.def.glide && !q.def.jet)) {
      if (!home) break; const fit = u.hp > u.def.hp * 0.65 && world.time >= this.startAt; let best = null, bv = 0;
      if (fit) for (const b of world.forts(me.team)) { if (!world.units.has(b.id)) continue; const aa = foes.filter((e) => D(e, b) < 34 && ['protiletadlo', 'raketak'].includes(e.def.role)).length + world.forts(me.team).filter((q) => antiAir(q.def) && D(q, b) < 36).length * 2.5, v = b.def.cost / (900 + D(b, u) * 6) / (1 + aa); if (v > bv) { bv = v; best = b; } }
      if (best && bv > 0.12) world.order([u], { k: 'attack', t: best.id }); else if (!u.pad && D(u.anchor, home) > 40) world.order([u], { k: 'move', x: home.x - Math.sign(home.x) * 12, z: home.z - Math.sign(home.z) * 12 });
    }
    for (const u of own.filter((q) => q.def.seize || q.def.sniper)) {
      let best = null, bv = 0; for (const e of foes) if (seizable(u, e) && e.def.cost >= 500 && (u.def.sniper || !foes.some((q) => q !== e && q.def.walk && q.def.damage && D(q, e) < 14))) { const v = e.def.cost / (18 + D(e, u)); if (D(e, u) < 60 && v > bv) { bv = v; best = e; } }
      if (best) { world.order([u], { k: 'attack', t: best.id, drv: 1 }); continue; } if (!home) continue;
      const out = units.filter((q) => this.strike.has(q.id) && !q.def.air && q.target), front = out.length >= 4 ? middle(out) : null, d = front && (D(front, home) || 1), to = front ? { x: front.x + ((home.x - front.x) / d) * 14, z: front.z + ((home.z - front.z) / d) * 14 } : { x: home.x - Math.sign(home.x) * 14, z: home.z - Math.sign(home.z) * 14 }; if (D(u, to) > 12) world.order([u], { k: 'move', x: to.x, z: to.z });
    }
  }

  // Hacker drží krok s útokem a ovládne drahou budovu, u které zrovna nikdo nehlídá.
  hack(world, blds, foes, units) {
    const u = units.find((q) => q.def.hack && q.order.k !== 'hack'), home = blds[0]; if (!u || !home) return; const forts = world.forts(u.team).map((b) => world.units.get(b.id)).filter((b) => hackable(u, b));
    const danger = (p) => foes.filter((e) => e.def.damage && D(e, p) < 26).length + forts.filter((b) => b.def.range && D(b, p) < 34 && b.id !== p.id).length * 2;
    let best = null, bv = 0; for (const b of forts) { if (D(b, u) > 70 || danger(b) > 1) continue; const v = b.def.cost / (20 + D(b, u)); if (v > bv) { bv = v; best = b; } }
    if (best) return world.order([u], { k: 'attack', t: best.id });
    const out = units.filter((q) => this.strike.has(q.id) && !q.def.air && q.target), front = out.length >= 4 ? middle(out) : null, d = front && (D(front, home) || 1), to = front ? { x: front.x + ((home.x - front.x) / d) * 22, z: front.z + ((home.z - front.z) / d) * 22 } : { x: home.x - Math.sign(home.x) * 12, z: home.z - Math.sign(home.z) * 14 };
    if (D(u, to) > 14 && (u.order.k === 'idle' || D(u.order, to) > 16)) world.order([u], { k: 'move', x: to.x, z: to.z });
  }

  // ---- Boj ----
  // Kam zaútočit: známé cizí budovy, jinak nejbližší neprozkoumaný roh nebo naleziště.
  goal(world, me, from, forts, foes) {
    // Cizí ničivá zbraň má přednost, jinak nejbližší budova; chytřejší velitel jde občas po rafinerii.
    const gun = forts.find((b) => b.kind === 'zbran'); if (gun && world.random() < 0.7) return gun;
    if (forts.length) { const ore = forts.filter((b) => b.kind === 'zpracovna'); return ore.length && world.random() < this.cfg.split ? nearest(ore, from) : nearest(forts, from); }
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

  // Těžce poškozené jednotky bez práce jedou domů: vozidla k továrně, vojáci ke kasárnám. Vrací ty, které se opravují.
  mend(world, me, army, blds) {
    const sick = []; if (!this.cfg.adapt || me.faction === 'imperium') return sick;
    for (const u of army) {
      if (u.def.air || u.target || (u.order.k !== 'idle' && u.order.k !== 'move') || u.hp > u.def.hp * 0.95) continue;
      const b = nearest(blds.filter((q) => q.kind === (u.def.walk ? 'kasarna' : 'tovarna') && q.prog >= 1), u); if (!b) continue; const at = D(u, b) < b.def.radius + MEND.r - 1;
      if (at || (u.order.k === 'move' && D(u.order, b) < b.def.radius + MEND.r)) { sick.push(u.id); continue; }
      if (u.order.k !== 'idle' || u.hp > u.def.hp * 0.5 || D(u, b) > 260) continue;
      const a = world.random() * 6.283, r = b.def.radius + 4 + world.random() * 3; this.strike.delete(u.id); world.order([u], { k: 'move', x: b.x + Math.sin(a) * r, z: b.z + Math.cos(a) * r }); sick.push(u.id);
    }
    return sick;
  }

  fight(world, me, army, blds, foes, units) {
    if (!army.length) return;
    const forts = world.forts(me.team), taken = new Set(this.squad); for (const f of this.fronts) for (const id of f.ids) taken.add(id);
    for (const id of this.guards) taken.add(id); for (const id of this.mend(world, me, army, blds)) taken.add(id); const idle = army.filter((u) => u.order.k === 'idle' && !u.target && !u.def.glide && !taken.has(u.id));
    // Obrana základny a sběračů má přednost
    const work = this.cfg.adapt ? units.filter((u) => u.def.cargo || u.def.dozer) : [], raid = blds.length && foes.find((e) => e.def.damage && !e.def.sea && (blds.some((b) => D(b, e) < 38) || work.some((h) => D(h, e) < 26)));
    // Lodě ostřelující základnu: ze souše na ně dosáhnou jen vrtulníky, tanky by zbytečně stály na pláži.
    const ship = blds.length && foes.find((e) => e.def.sea && e.hid !== 1 && e.def.armor === 'lod' && blds.some((b) => D(b, e) < 64)), fly = ship ? idle.filter((u) => u.def.air && D(u, ship) < 130) : []; if (fly.length > 1) world.order(fly, { k: 'attack', t: ship.id });
    const siege = !raid && blds.length && this.cfg.adapt && forts.find((b) => b.def.range && blds.some((q) => D(q, b) < 46)); // cizí věž postavená přímo u základny
    if (raid || siege) { const t = raid || siege, g = idle.filter((u) => D(u, t) < 130); if (g.length > (raid ? 0 : 3)) world.order(g, { k: 'amove', x: t.x, z: t.z }); }
    else if (world.time >= this.startAt && world.time >= this.calmTill) {
      // Malá posádka zůstává doma, aby základna nebyla při útoku prázdná.
      const post = blds[0] && new Set(idle.filter((u) => !this.strike.has(u.id)).sort((a, b) => D(a, blds[0]) - D(b, blds[0])).slice(0, this.cfg.guard).map((u) => u.id));
      const ready = idle.filter((u) => !this.strike.has(u.id) && !post?.has(u.id)), need = blds.length ? Math.min(this.cfg.top, Math.floor(this.cfg.wave + this.waves * this.cfg.grow)) : 1, small = !!this.cfg.pause, dry = blds.length && me.money < 300 && !units.some((u) => u.def.cargo); // bez peněz a sběračů už na větší armádu čekat nemá smysl
      if (ready.length >= (dry ? Math.min(3, need) : need) && (!small || (world.time >= this.nextWave && (this.strike.size < 3 || world.time > this.nextWave + 120)))) { this.nextWave = world.time + (this.cfg.pause || 0) * (0.8 + world.random() * 0.4); this.attack(world, me, small ? ready.slice(0, need) : ready, blds[0] || middle(army), forts, foes); }
      for (const id of this.strike) if (!world.units.has(id) && !world.nest.some((q) => q.id === id)) this.strike.delete(id);
      const rest = idle.filter((u) => this.strike.has(u.id));
      if (rest.length) { const g = this.goal(world, me, rest[0], forts, foes); if (g) world.order(rest, { k: 'amove', x: g.x, z: g.z }); }
    }
    this.advance(world); if (blds.length) this.retreat(world, me, army, blds, foes);
    if (this.cfg.focus) {
      const fighting = army.filter((u) => u.target && !u.def.glide), weak = foes.filter((e) => fighting.some((u) => world.canShoot(u, e))).sort((a, b) => a.hp - b.hp)[0];
      if (weak) for (const u of fighting) if (world.canShoot(u, weak) && !(u.def.sniper && !weak.def.walk)) u.target = weak.id;
    }
  }

  // ---- Moře ----
  // Přístav na nejbližším volném břehu u velitelství
  dock(world, me, hq, blds) {
    let best = null, bd = Infinity;
    for (let i = 0; i < 260; i++) {
      const a = world.random() * 6.283, q = 18 + world.random() * 60, x = hq.x + Math.sin(a) * q, z = hq.z + Math.cos(a) * q; if (q > bd || Math.abs(shore(x, z)) > 5) continue;
      if (blds.some((b) => Math.max(Math.abs(b.x - x), Math.abs(b.z - z)) < b.def.radius + 11)) continue; if (placeCheck(world, this.slot, 'pristav', x, z).ok) { best = { x, z }; bd = q; }
    }
    return best && build(world, this.slot, 'pristav', best.x, best.z);
  }
  // Loď staví, až když má slušnou pozemní armádu. Vrací true, když na ni právě šetří.
  shipyard(world, me, army, fleet, blds) {
    const n = { clun: 0, ponorka: 0, lod: 0 }, docks = blds.filter((b) => b.kind === 'pristav' && b.prog >= 1); if (!docks.length || world.time < this.nextShip) return false; for (const u of fleet) n[u.def.role]++; for (const b of docks) for (const q of b.queue) n[UNITS[q.type].role]++;
    const total = n.clun + n.ponorka + n.lod, threat = this.saw.lod + this.saw.ponorka; if (total >= this.cfg.fleet || army.length < (threat >= 1 ? 5 : 9)) return false;
    const w = { clun: 1 + this.saw.ponorka * 1.5 + this.saw.lod * 0.3, ponorka: 0.4 + this.saw.lod * 0.6, lod: n.lod >= UNITS[typeOf(me.faction, 'lod')].max ? 0 : 2 }, r = Object.keys(w).reduce((p, q) => (w[q] / (n[q] + 0.6) > w[p] / (n[p] + 0.6) ? q : p)), type = typeOf(me.faction, r);
    const b = docks.find((q) => !q.queue.length); if (!b) return false;
    if (me.money < UNITS[type].cost) return true; if (train(world, b, type)) this.nextShip = world.time + (threat >= 1 ? 15 : 45); return false;
  }
  // Místo na moři, odkud jde zasáhnout cíl na souši. Bez něj je cíl z vody nedostupný.
  berth(world, from, t) {
    let best = null, bd = Infinity; for (const r of [30, 38, 45]) for (let i = 0; i < 16; i++) { const p = { x: t.x + Math.sin(i * 0.3927) * r, z: t.z + Math.cos(i * 0.3927) * r }; if (world.map.isBlocked(p.x, p.z, true) || shore(p.x, p.z) < 5) continue; const d = D(p, from) + Math.abs(r - 38) * 2; if (d < bd) { bd = d; best = p; } }
    return best;
  }
  sail(world, me, fleet, blds, foes) {
    const dock = blds.find((b) => b.kind === 'pristav' && b.prog >= 1), safe = dock && { x: dock.x + Math.sin(seaDir(dock.x, dock.z)) * 16, z: dock.z + Math.cos(seaDir(dock.x, dock.z)) * 16 };
    if (safe) { const hurt = fleet.filter((u) => u.hp < u.def.hp * 0.35 && u.order.k !== 'move' && D(u, safe) > 12); if (hurt.length) world.order(hurt, { k: 'move', x: safe.x, z: safe.z }); }
    const idle = fleet.filter((u) => u.order.k === 'idle' && !u.target && !(safe && u.hp < u.def.hp * 0.8 && D(u, safe) < 16)); if (!idle.length) return;
    // Cizí lodě u základny nebo poblíž vlastních lodí mají přednost.
    const ship = nearest(foes.filter((e) => e.def.sea && (blds.some((b) => D(b, e) < 66) || idle.some((u) => D(u, e) < 70))), idle[0]);
    if (ship) { world.order(idle, { k: 'amove', x: ship.x, z: ship.z }); return; }
    if (world.time < this.startAt) return; const guns = idle.filter((u) => u.def.role === 'lod'), c = guns[0] || idle[0], forts = world.forts(me.team).filter((b) => D(b, c) < 600).sort((a, b) => D(a, c) - D(b, c));
    if (guns.length >= Math.min(3, Math.ceil(this.cfg.fleet / 4))) { for (const f of forts) { const p = this.berth(world, c, f); if (!p) continue; world.order(idle, { k: 'amove', x: p.x, z: p.z }); return; } }
    // Průzkum pobřeží: člun, nebo celá skupina velkých lodí, když ještě nezná žádný cíl.
    const scout = idle.filter((u) => u.def.role === 'clun').slice(0, 1), go = scout.length && !forts.length ? scout : guns.length > 1 ? idle : []; if (!go.length) return;
    const seen = world.fog?.get(me.team).seen, R = LAND.x + 16, Q = LAND.z + 16, ring = (COAST || [[R, 0], [R, Q * 0.8], [0, Q], [-R * 0.8, Q], [-R, 0], [-R, -Q * 0.8], [0, -Q], [R * 0.8, -Q]]).map(([x, z]) => ({ x, z })), dark = ring.filter((p) => seen && !seen[cellAt(p.x, p.z)]);
    const g = nearest(dark, go[0]) || ring[Math.floor(world.random() * ring.length)]; world.order(go, { k: 'amove', x: g.x, z: g.z });
  }

  // Když je výprava ve velké nevýhodě, stáhne se domů a počká na posily. Poškozené stroje Unie letí na opravu.
  retreat(world, me, army, blds, foes) {
    if (!this.cfg.retreat) return; const base = blds.find((b) => b.kind === 'velitelstvi') || blds[0], pad = blds.find(isField);
    if (pad) { const hurt = army.filter((u) => u.def.air && u.hp < u.def.hp * 0.35 && u.order.k !== 'move' && u.order.k !== 'land' && D(u, pad) > 22); if (hurt.length) { for (const u of hurt) this.strike.delete(u.id); world.order(hurt, { k: 'land', t: pad.id }); } }
    const out = army.filter((u) => this.strike.has(u.id) && u.target && u.order.k !== 'move'); if (out.length < 3) return;
    const c = middle(out); if (D(c, base) < 60) return;
    const near = army.filter((u) => D(u, c) < 38), enemy = foes.filter((u) => D(u, c) < 42), guns = world.forts(me.team).filter((b) => b.def.range && D(b, c) < 42).length;
    if (worth(near) >= (worth(enemy) + guns * 900) * this.cfg.retreat) return;
    for (const u of near) this.strike.delete(u.id); this.calmTill = world.time + 25; world.order(near, { k: 'move', x: base.x - Math.sign(base.x) * 14, z: base.z - Math.sign(base.z) * 14 });
  }

  attack(world, me, ready, from, forts, foes) {
    this.waves++;
    // Když je soupeřů víc, každá vlna si vylosuje, na koho půjde.
    const owners = [...new Set(forts.map((b) => b.owner))], pick = owners[Math.floor(world.random() * owners.length)];
    if (this.slot !== EMPIRE || ready.length < 5) {
      const g = this.goal(world, me, from, forts.filter((b) => b.owner === pick), foes); if (!g) return;
      for (const u of ready) this.strike.add(u.id);
      // Duna vyráží tunelem, když má věž blíž k cíli. Z věže pak jednotky pokračují samy.
      const exit = me.faction === 'duna' && nearest(tunnels(world, me.team).filter((b) => b.owner === me.slot), g), c = middle(ready);
      if (exit && D(exit, g) + 50 < D(c, g)) { world.order(ready, { k: 'tunnel', t: exit.id, pass: 1 }); return; }
      // Část výpravy někdy udeří z druhé strany.
      const side = ready.length >= 9 && world.random() < this.cfg.split ? forts.filter((b) => D(b, g) > 35) : [], aim = side[Math.floor(world.random() * side.length)], fast = aim ? [...ready].sort((a, b) => b.def.speed - a.def.speed).slice(0, Math.floor(ready.length / 3)) : [];
      if (aim) world.order(fast, { k: 'amove', x: aim.x, z: aim.z }); world.order(ready.filter((u) => !fast.includes(u)), { k: 'amove', x: g.x, z: g.z }); return;
    }
    // Impérium: velká armáda se rozdělí na všechny známé soupeře a jde v řadě krok za krokem.
    // Soupeře si losuje rovnoměrně, i ty vzdálené, které ještě neviděla. Jinak by trpěli jen nejbližší sousedé.
    const foe = world.players.filter((p) => p.team !== me.team && !p.out).map((p) => p.slot); for (let i = foe.length - 1; i > 0; i--) { const j = Math.floor(world.random() * (i + 1)); [foe[i], foe[j]] = [foe[j], foe[i]]; }
    const seen = world.fog?.get(me.team).seen, dark = world.map.starts.filter((q) => seen && !seen[cellAt(q.x, q.z)]);
    const aim = (o) => { const f = forts.filter((b) => b.owner === o); return !f.length && dark.length ? dark[Math.floor(world.random() * dark.length)] : this.goal(world, me, from, f.length ? f : forts, foes); };
    const parts = Math.max(1, Math.min(foe.length, Math.floor(ready.length / 7)));
    for (let i = 0; i < parts; i++) {
      const ids = ready.filter((_, k) => k % parts === i), g = aim(foe[i % foe.length]); if (!g) continue;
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
