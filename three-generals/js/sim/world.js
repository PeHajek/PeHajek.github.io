// Svět bitvy: pohyb, střelba, zásahy. Počítá ho jen hostitel.
import { UNITS, ECONOMY, EFFECT, HOMING, SPLASH, ARC, LEVELS, SUPER, WRECK, effect, defOf, flying, armorOf, gunOf } from './data.js';
import { HALF, onSize } from './map.js';
import { Pathfinder } from './path.js';
import { edge } from './place.js';
import { stepEconomy, thinkHarvester, thinkDozer, leaveSite } from './economy.js';
import { gain, stepTraits, stepBlasts, splash, sendTunnel, stepTunnels, closeTunnel } from './traits.js';
import { stepSpecial, stunned, popup, blocked, vehicle, FRESH, freshBuilding, stepMg, stepBarrage, dropBarrage } from './special.js';
import { thinkBomber, fly, thinkPirate, seizable, thinkBoard, boardable, unman } from './elite.js';
import { thinkJet, thinkCharge, thinkHacker, hackable, detonate } from './raiders.js';
import { stepAir, sendLand } from './airfield.js';
import { freshWells, stepWells } from './wells.js';
import { FOG_N, reveal, cellAt } from './fog.js';

export const STEP = 0.05; // délka jednoho kroku simulace (20x za sekundu)
const HASH = 8; let HN = 0; onSize(() => { HN = Math.ceil((HALF * 2) / HASH); });

export const wrap = (a) => {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
};
export const turnTo = (a, b, max) => {
  const d = wrap(b - a);
  return wrap(a + Math.max(-max, Math.min(max, d)));
};
const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const FOG_STEPS = 5; // mlha se přepočítá každých 5 kroků (4x za sekundu)
const clamp = (v) => Math.min(HALF - 5, Math.max(5 - HALF, v));
// Vzdálenost k cíli; u budovy k jejímu okraji
const reach = (a, t) => (t.b ? edge(t, a.x, a.z) : dist(a, t));

// Do prázdného vozidla nastoupí nejbližší pěšák; vzácné vojáky pošle, jen když jiný není.
const u0 = (units, t) => units.filter((u) => u.def.walk).sort((a, b) => !!(a.def.max) - !!(b.def.max) || dist(a, t) - dist(b, t)).slice(0, 1);

export class World {
  // players: [{ slot, team, faction }]
  constructor(map, players, seed = 1, fog = false) {
    this.map = map.fork(); this.path = new Pathfinder(this.map); this.seaPath = new Pathfinder(this.map, true);
    this.players = players.map((p) => ({ money: 0, income: 1, cap: ECONOMY.cap, tech: [], supply: 0, demand: 0, ratio: 1, earned: 0, out: false, lost: 0, kills: 0, razed: 0, made: 0, xp: 0, rank: 0, points: 0, powers: {}, ...p }));
    this.zones = []; this.eyes = []; this.strikes = []; this.blasts = []; this.domes = []; this.tick = 0; // bouře, průzkum, ničivé zbraně a výbuchy na cestě
    // units = vše, na co jde mířit (jednotky i budovy); list = jen jednotky; blds = jen budovy
    this.units = new Map(); this.list = []; this.blds = []; this.rubble = []; this.hadBase = new Set();
    this.deposits = this.map.deposits.map((d) => ({ ...d, max: d.left }));
    this.wells = freshWells(this.map); // ropné vrty
    this.nest = []; // jednotky schované v tunelech
    this.shells = []; this.wrecks = []; this.events = [];
    this.half = HALF; this.time = 0; this.nextId = 1; this.seed = seed >>> 0; this.over = null;
    this.grid = Array.from({ length: HN * HN }, () => []);
    this.hadTeams = new Set(); this.outTeams = new Set(); this.bare = new Set(); this.fogIn = 0;
    // Mlha pro každý tým: now = co vidí teď, seen = co už prozkoumal, known = cizí budovy, o kterých ví
    this.fog = fog ? new Map([...new Set(this.players.map((p) => p.team))].map((t) => [t, { now: new Uint8Array(FOG_N * FOG_N), seen: new Uint8Array(FOG_N * FOG_N), known: new Map() }])) : null;
  }

  random() {
    let t = (this.seed = (this.seed + 0x6d2b79f5) >>> 0);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  player(slot) { return this.players.find((p) => p.slot === slot); }

  spawn(type, owner, x, z, h = 0) {
    const d = UNITS[type], p = d.air ? { x: clamp(x), z: clamp(z) } : (d.sea ? this.seaPath : this.path).nearestFree(x, z);
    const u = {
      id: this.nextId++, type, def: d, owner, team: this.player(owner).team,
      x: p.x, z: p.z, h, th: h, v: 0, vx: 0, vz: 0, hp: d.hp,
      reload: this.random() * 0.5, order: { k: 'idle' }, anchor: { x: p.x, z: p.z },
      path: null, pi: 0, target: 0, scan: this.random() * 0.4,
      cargo: 0, still: 0, tries: 0, chaseT: 0, lx: p.x, lz: p.z,
      xp: 0, lvl: 0, calm: 0, rest: 9, hid: 0, horde: 0, home: 0, slow: 0, work: 0, found: null, ...FRESH, load: [],
    };
    this.units.set(u.id, u); this.list.push(u); this.hadTeams.add(u.team);
    return u;
  }

  count(owner) { let n = 0; for (const u of this.list) if (u.owner === owner && !u.empty) n += 1 + u.load.length; for (const u of this.nest) if (u.owner === owner) n += 1 + u.load.length; return n; }

  // at = { x, z, i, j } z pravidel umístění; done = hned hotová
  addBuilding(kind, owner, at, done = false) {
    const def = defOf(this.player(owner).faction, kind), team = this.player(owner).team;
    const b = { id: this.nextId++, b: true, kind, def, owner, team, x: at.x, z: at.z, i: at.i, j: at.j, vx: 0, vz: 0, hp: done ? def.hp : def.hp * 0.1, prog: done ? 1 : 0,
      th: 0, reload: 0, scan: 0, target: 0, queue: [], rally: null, tech: null, fix: false, charge: SUPER.charge, hold: false, crew: 0, since: this.time, lv: 1, lift: null, ...freshBuilding(def) };
    this.units.set(b.id, b); this.blds.push(b); this.hadTeams.add(team); this.hadBase.add(team);
    this.map.setRect(at.i, at.j, def.size, 1);
    // Vlastní jednotky z místa stavby odjedou.
    for (const u of this.list) if (!u.def.air && this.map.isBlocked(u.x, u.z, u.def.sea) && !u.path) { const p = this.spot(u, u.x, u.z); u.path = [p]; u.pi = 0; if (u.order.k === 'idle') u.anchor = p; }
    return b;
  }
  removeBuilding(b, sold = false) {
    this.units.delete(b.id); this.blds.splice(this.blds.indexOf(b), 1); this.map.setRect(b.i, b.j, b.def.size, 0);
    this.events.push({ e: 'raze', id: b.id, owner: b.owner, kind: b.kind, x: b.x, z: b.z, sold });
    if (!sold) { this.rubble.push({ id: b.id, x: b.x, z: b.z, size: b.def.size }); if (this.rubble.length > 60) this.rubble.shift(); }
    if (this.nest.length) closeTunnel(this, b);
  }

  hostile(a, b) { return a.team !== b.team; }

  // ---- Mlha války ----
  sees(team, x, z) { const f = this.fog?.get(team); return !f || this.outTeams.has(team) || !!this.over || f.now[cellAt(x, z)] === 1; }
  // Vidí tým jednotku nebo budovu? U budovy stačí, že vidí kterýkoli její okraj.
  visible(team, u) {
    if (u.under && u.team !== team) return false; // jede pod zemí
    if (u.team !== team && u.hid && !u.found?.includes(team) && !this.over && !this.outTeams.has(team)) return false; // zamaskovaná jednotka
    if (u.kind === 'zbran' && u.prog >= 1) return true; // o ničivé zbrani vědí všichni
    if (!this.fog || u.team === team || (u.b && this.bare.has(u.team)) || this.sees(team, u.x, u.z)) return true;
    if (!u.b) return false; const r = u.def.radius;
    return this.sees(team, u.x - r, u.z) || this.sees(team, u.x + r, u.z) || this.sees(team, u.x, u.z - r) || this.sees(team, u.x, u.z + r);
  }
  // Cizí budovy, o kterých tým ví (i když je zrovna nevidí a možná už nestojí)
  memory(b) { return { id: b.id, b: true, kind: b.kind, lv: b.lv, small: b.small, f: b.f, def: b.def, owner: b.owner, team: b.team, x: b.x, z: b.z }; }
  forts(team) { return this.fog ? [...this.fog.get(team).known.values()] : this.blds.filter((b) => b.team !== team); }
  updateFog() {
    if (!this.fog) return;
    this.bare.clear();
    if (this.time > 120) for (const t of this.fog.keys()) {
      // Poslední budovy poraženého týmu uvidí všichni, aby se nemusely hledat po celé mapě.
      if (this.blds.filter((b) => b.team === t).length <= 2 && this.list.filter((u) => u.team === t && u.def.damage).length < 5) this.bare.add(t);
    }
    for (const [team, f] of this.fog) {
      reveal(f.now, [...this.list.filter((u) => u.team === team && !u.under && !u.empty), ...this.blds.filter((b) => b.team === team), ...this.eyes.filter((e) => e.team === team).map((e) => ({ x: e.x, z: e.z, def: { sight: e.r } }))]);
      for (let i = 0; i < f.now.length; i++) if (f.now[i]) f.seen[i] = 1;
      for (const b of this.blds) if (b.team !== team && this.visible(team, b)) f.known.set(b.id, this.memory(b));
      for (const k of f.known.values()) if (!this.units.has(k.id) && this.visible(team, k)) f.known.delete(k.id);
    }
  }

  // ---- Rozkazy (už ověřené v commands.js) ----
  order(units, cmd) {
    units = units.filter((u) => !u.under && !u.cast && !u.empty); if (!units.length) return;
    leaveSite(this, units); for (const u of units) if (u.bz) dropBarrage(this, u);
    if (cmd.k === 'mine') { for (const u of units) { u.order = { k: 'mine', p: u.cargo >= u.def.cargo ? 'back' : 'go', d: cmd.d }; u.path = null; u.mt = 0; } return; }
    if (cmd.k === 'attack') { const t = this.units.get(cmd.t); if (t && !cmd.drv && !t.b && !t.def.walk && units.some((u) => !u.def.sniper)) units = units.filter((u) => !u.def.sniper); // ve skupině Karel na řidiče nestřílí, dokud to nedostane výslovně za úkol
      if (t && flying(t)) for (const u of units) if (u.mg) { u.mt = t.id; u.mhold = 1; }
      for (const u of units) if (u.def.seize && seizable(u, t)) { u.order = { k: 'seize', t: t.id }; u.path = null; u.tries = 0; } else if (u.def.hack && hackable(u, t)) { u.order = { k: 'hack', t: t.id }; u.path = null; u.target = 0; u.tries = 0; } units = units.filter((u) => t && effect(u.def, t) > 0); }
    if (cmd.k === 'land') { sendLand(this, units, this.units.get(cmd.t)); return; }
    if (cmd.k === 'board') { const t = this.units.get(cmd.t); if (boardable(units[0], t)) { u0(units, t).forEach((u) => { u.order = { k: 'board', t: t.id }; u.path = null; u.target = 0; u.tries = 0; }); } return; }
    if (cmd.k === 'tunnel') { const b = this.units.get(cmd.t); if (b) sendTunnel(this, units, b, cmd.pass); return; }
    if (cmd.k === 'stop') {
      for (const u of units) { u.order = { k: 'idle', hold: true }; u.path = null; u.target = 0; u.anchor = { x: u.x, z: u.z }; }
      return;
    }
    if (cmd.k === 'attack') {
      for (const u of units) { u.order = { k: 'attack' }; u.run = null; u.target = cmd.t; u.path = null; u.chaseT = 0; }
      return;
    }
    // Lodě a pozemní jednotky se řadí zvlášť, každé tam, kam se dostanou.
    const sea = units.filter((u) => u.def.sea), slots = !sea.length || sea.length === units.length ? this.formation(units, cmd.x, cmd.z, cmd.wide) : new Map([...this.formation(units.filter((u) => !u.def.sea), cmd.x, cmd.z, cmd.wide), ...this.formation(sea, cmd.x, cmd.z)]);
    units.forEach((u) => {
      const s = slots.get(u.id);
      u.order = { k: u.def.damage || u.def.boom ? cmd.k : 'move', x: s.x, z: s.z };
      if (u.order.k === 'patrol') { u.order.bx = u.x; u.order.bz = u.z; }
      u.target = 0; u.run = null; u.tries = 0; u.still = 0;
      this.route(u, s.x, s.z);
    });
  }

  // Rozestaví skupinu kolem cíle tak, aby se tanky zbytečně nekřížily.
  formation(units, x, z, wide) {
    const out = new Map();
    if (units.length === 1) { out.set(units[0].id, this.spot(units[0], x, z)); return out; }
    let cx = 0, cz = 0;
    for (const u of units) { cx += u.x; cz += u.z; }
    cx /= units.length; cz /= units.length;
    const a = Math.atan2(x - cx, z - cz), fx = Math.sin(a), fz = Math.cos(a);
    const gap = Math.max(...units.map((u) => u.def.radius * (u.def.sea ? 1.4 : 1))) * 2 + 1, cols = wide ? Math.min(12, Math.ceil(units.length / 2)) : Math.max(1, Math.round(Math.sqrt(units.length * 1.7)));
    const byDepth = [...units].sort((p, q) => (q.x * fx + q.z * fz) - (p.x * fx + p.z * fz));
    const rows = Math.ceil(units.length / cols);
    for (let r = 0; r < rows; r++) {
      const row = byDepth.slice(r * cols, r * cols + cols)
        .sort((p, q) => (p.x * fz - p.z * fx) - (q.x * fz - q.z * fx));
      row.forEach((u, c) => {
        const side = (c - (row.length - 1) / 2) * gap, back = ((rows - 1) / 2 - r) * gap;
        out.set(u.id, this.spot(u, x + fz * side + fx * back, z - fx * side + fz * back));
      });
    }
    return out;
  }

  // Vrtulníky letí přímo a přes skály, lodě hledají cestu po moři a ostatní po souši.
  way(u) { return u.def.sea ? this.seaPath : this.path; }
  spot(u, x, z) { return u.def.air ? { x: clamp(x), z: clamp(z) } : this.way(u).nearestFree(x, z); }
  route(u, x, z) { u.path = u.def.air ? [this.spot(u, x, z)] : this.way(u).find(u.x, u.z, x, z); u.pi = 0; }

  // ---- Jeden krok ----
  step() {
    const dt = STEP; this.time += dt;
    this.fillGrid();
    if (this.fog && --this.fogIn <= 0) { this.fogIn = FOG_STEPS; this.updateFog(); }
    if (this.blds.length) stepEconomy(this, dt); stepWells(this, dt);
    stepSpecial(this, dt);
    for (const b of this.blds) if (b.def.range && b.prog >= 1) this.thinkTower(b, dt);
    for (const u of this.list) { if (u.under || u.cast || stunned(this, u)) continue; if (u.order.k === 'board') thinkBoard(this, u, dt); else if (u.def.jet) thinkJet(this, u, dt); else if (u.def.glide) thinkBomber(this, u, dt); else if (u.bz) stepBarrage(this, u, dt); else if (u.def.damage) { this.think(u, dt); if (u.mg) stepMg(this, u, dt); } else if (u.def.seize) thinkPirate(this, u, dt); else if (u.def.hack) thinkHacker(this, u, dt); else if (u.def.boom) thinkCharge(this, u, dt); else if (u.def.cargo) thinkHarvester(this, u, dt); else if (u.def.dozer) thinkDozer(this, u, dt); else u.th = u.h; }
    for (const u of this.list) this.move(u, dt);
    stepAir(this, dt); this.separate(); stepTunnels(this, dt); stepTraits(this, dt);
    if (this.wrecks.length && this.wrecks[0].at + WRECK < this.time) this.wrecks = this.wrecks.filter((q) => q.at + WRECK >= this.time);
    this.updateShells(); if (this.strikes.length || this.blasts.length) stepBlasts(this);
    this.checkEnd();
  }

  fillGrid() {
    for (const c of this.grid) c.length = 0;
    for (const u of this.list) if (!u.under) this.grid[this.hashOf(u.x, u.z)].push(u);
  }
  hashOf(x, z) {
    const i = Math.min(HN - 1, Math.max(0, ((x + HALF) / HASH) | 0));
    const j = Math.min(HN - 1, Math.max(0, ((z + HALF) / HASH) | 0));
    return j * HN + i;
  }
  near(x, z, r, fn) {
    const i0 = Math.max(0, ((x - r + HALF) / HASH) | 0), i1 = Math.min(HN - 1, ((x + r + HALF) / HASH) | 0);
    const j0 = Math.max(0, ((z - r + HALF) / HASH) | 0), j1 = Math.min(HN - 1, ((z + r + HALF) / HASH) | 0);
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) for (const u of this.grid[j * HN + i]) fn(u);
  }

  acquire(u, r) {
    let best = 0, bs = Infinity;
    this.near(u.x, u.z, r, (e) => {
      if (!this.hostile(u, e) || e.empty || (u.def.sniper && !e.def.walk) || !this.visible(u.team, e)) return;
      const d = dist(u, e), k = effect(u.def, e);
      const R = gunOf(u.def, e).range; if (d > r || !k || d < (u.def.min || 0) || (d > R && this.apart(u, e))) return;
      if (u.b && !u.def.popup && !this.canShoot(u, e)) return; // věž se nehne, cíl za skálou nebo z dosahu by jen zdržoval (dělo v písku na něj ale předem vyjede)
      // Přednost mají blízké a poškozené cíle a ty, na které zbraň platí.
      let s = d - (u.def.erect ? e.def.cost / 50 : 0) + (e.hp / e.def.hp) * 5 + Math.max(0, 1 - k) * 14 + (e.def.damage || e.def.skill || e.def.seize || e.def.hack ? 0 : 12);
      if (d > R || !this.clear(u, e)) s += 25;
      if (s < bs) { bs = s; best = e.id; }
    });
    // Budovy až po jednotkách; nejdřív obranné věže.
    for (const b of this.blds) {
      if (!this.hostile(u, b) || !effect(u.def, b) || !this.visible(u.team, b)) continue;
      const d = reach(u, b); if (d > r || d < (u.def.min || 0) || (d > u.def.range && this.apart(u, b))) continue;
      let s = d + (b.def.armor === 'vez' ? 6 : 34);
      if (d > u.def.range || !this.clear(u, b)) s += 25;
      if (s < bs) { bs = s; best = b.id; }
    }
    return best;
  }

  // Jeden na souši a druhý na moři: nemůže k němu dojet, jen střílet, když je v dostřelu. K přístavu se dostanou oba.
  apart(u, t) { return !u.def.air && !t.def.air && !u.def.sea !== !t.def.sea && !t.def.coast; }
  // Skály kryjí jen pozemní jednotky, na vrtulník a z vrtulníku je vidět vždy.
  clear(u, e) { return u.def.air || e.def.air || u.def.arc || this.map.shotClear(u.x, u.z, e.x, e.z); }
  canShoot(u, e) { const d = reach(u, e); return effect(u.def, e) > 0 && d <= gunOf(u.def, e).range + 0.3 && d >= (u.def.min || 0) && this.clear(u, e); }

  think(u, dt) {
    u.reload -= dt; u.scan -= dt;
    const o = u.order;
    let t = u.target ? this.units.get(u.target) : null; if (t && (t.team === u.team || (t.empty && (u.def.sniper || o.k !== 'attack')))) t = null; // vozidlo mezitím někdo obsadil nebo přišlo o řidiče
    if (u.target && !t) {
      u.target = 0;
      if (o.k === 'attack') { u.order = { k: 'idle' }; u.path = null; u.anchor = { x: u.x, z: u.z }; }
      else if (o.k === 'amove' || o.k === 'patrol') this.route(u, o.x, o.z);
      u.scan = 0;
    }
    // Cíl zmizel v mlze: dojeď na místo, kde byl vidět naposledy.
    if (t && !t.b && !this.visible(u.team, t)) {
      u.target = 0; u.scan = 0;
      if (o.k === 'attack') { u.order = { k: 'amove', x: t.x, z: t.z }; this.route(u, t.x, t.z); } else if (o.k === 'amove' || o.k === 'patrol') this.route(u, o.x, o.z);
      t = null;
    }
    if (t && u.def.min && o.k !== 'attack' && reach(u, t) < u.def.min) { u.target = 0; t = null; } // dělo zblízka nestřílí
    if (t && o.k !== 'attack' && this.apart(u, t) && !this.canShoot(u, t)) { u.target = 0; u.scan = 0; if (o.k === 'amove' || o.k === 'patrol') this.route(u, o.x, o.z); t = null; }
    const going = u.order.k === 'move' || u.order.k === 'tunnel' || u.order.k === 'land';
    // Výběr cíle (několikrát za sekundu, ne v každém kroku)
    if (u.order.k !== 'attack' && u.scan <= 0) {
      u.scan = 0.35 + this.random() * 0.15;
      const r = going ? u.def.range : u.def.range + 10;
      if (!t || t.b || going || !this.canShoot(u, t) || effect(u.def, t) < 0.3) {
        const n = this.acquire(u, r);
        if (n !== u.target) {
          u.target = n;
          if (!n && (u.order.k === 'amove' || u.order.k === 'patrol')) this.route(u, u.order.x, u.order.z);
        }
        t = n ? this.units.get(n) : null;
      }
    }
    // Pronásledování
    if (t && !going) {
      if (this.canShoot(u, t)) { u.path = null; u.chaseT = 0; }
      else if (u.order.k === 'idle' && Math.hypot(t.x - u.anchor.x, t.z - u.anchor.z) > u.def.range + 20) u.target = 0;
      else {
        u.chaseT -= dt;
        if (u.chaseT <= 0) { this.route(u, t.x, t.z); u.chaseT = 0.7 + this.random() * 0.3; }
      }
    } else if (u.order.k === 'idle' && !u.target && !u.path && dist(u, u.anchor) > 7) {
      this.route(u, u.anchor.x, u.anchor.z);
    }
    // Věž a výstřel
    this.aim(u, u.target ? this.units.get(u.target) : null, dt);
  }

  thinkTower(b, dt) {
    b.reload -= dt; b.scan -= dt;
    if ((b.def.power < 0 && this.player(b.owner).ratio < 1) || stunned(this, b) || b.blind > this.time) { b.target = 0; if (b.def.popup) popup(this, b, dt); return; } // bez energie a v písečné bouři obrana stojí
    // Cíl určený hráčem má přednost, kdykoli na něj střílna vidí a dostřelí; jinak si vybírá sama.
    let f = b.pref ? this.units.get(b.pref) : null; if (b.pref && (!f || f.team === b.team || f.empty)) { b.pref = 0; f = null; } if (f && !(this.visible(b.team, f) && this.canShoot(b, f))) f = null;
    if (f) { b.target = f.id; b.scan = 0.3; }
    let t = b.target ? this.units.get(b.target) : null; if (t && (t.team === b.team || t.empty)) { t = null; b.target = 0; }
    if (b.scan <= 0) { b.scan = 0.3; if (!t || t.b || !this.canShoot(b, t)) { b.target = this.acquire(b, b.def.popup && !b.up ? b.def.popup.near : Math.max(b.def.range, b.def.aa?.range || 0)); t = this.units.get(b.target); } }
    if (b.def.popup && !popup(this, b, dt)) return;
    if (t) this.aim(b, t, dt);
  }

  aim(u, t, dt) {
    if (t) {
      if (u.land > 0.35) return; // nejdřív vzlétne
      const d = dist(u, t), k = t.b ? Math.max(0, 1 - (t.def.radius * 0.8) / Math.max(1, d)) : 1, g = gunOf(u.def, t), tt = (d * k) / g.shell;
      const ax = t.b ? u.x + (t.x - u.x) * k : t.x + t.vx * tt, az = t.b ? u.z + (t.z - u.z) * k : t.z + t.vz * tt;
      const want = Math.atan2(ax - u.x, az - u.z);
      if (u.def.erect && !u.b) { if (!this.erect(u, t, want, dt)) return; }
      else if (!u.def.air) u.th = turnTo(u.th, want, g.turretTurn * dt);
      else { if (!u.path) u.h = turnTo(u.h, want, u.def.turretTurn * dt); u.th = u.h; } // vrtulník se natáčí celý
      if (u.reload <= 0 && Math.abs(wrap(want - u.th)) < 0.07 && this.canShoot(u, t)) this.fire(u, t, ax, az, tt);
    } else if (u.def.erect && !u.b) this.erect(u, null, 0, dt); else u.th = turnTo(u.th, u.h, u.def.turretTurn * 0.6 * dt);
  }
  // Odpalovač: zastaví, natočí se celý a zvedne raketu. Vrací true, když může vystřelit.
  erect(u, t, want, dt) {
    u.rising = t && !u.path && u.v < 0.4 && this.canShoot(u, t) ? 1 : 0;
    if (u.rising) { u.h = turnTo(u.h, want, u.def.turn * 0.6 * dt); if (Math.abs(wrap(want - u.h)) > 0.12) u.rising = 0; } u.th = u.h;
    u.rise = Math.max(0, Math.min(1, u.rise + (u.rising ? dt / u.def.erect : -dt / 1.5))); return u.rise >= 1;
  }

  fire(u, t, x, z, tt) {
    const g = gunOf(u.def, t); u.reload = g.reload * (0.95 + this.random() * 0.1) * (u.horde ? 0.85 : 1) * (u.slow ? 1.6 : 1) * (u.rage > this.time ? 0.65 : 1) * (u.def.sniper && !t.def.walk ? 2.6 : 1);
    const sneak = u.def.steady ? 1 : u.amb ? u.def.popup.first : u.hid && !u.def.sub ? 1.5 : 1, vet = u.b ? 1 : LEVELS[u.lvl].damage, mun = this.player(u.owner).tech.includes('munice') ? 1.2 : 1; u.rest = 0; u.hid = 0; u.amb = 0;
    const n = g.salvo || 1, X = x, Z = z, T = tt; for (let i = 0; i < n; i++) { tt = T + i * 0.3;
    x = X + (this.random() - 0.5) * 2 * g.spread; z = Z + (this.random() - 0.5) * 2 * g.spread;
    this.shells.push({ at: this.time + tt, x, z, dmg: g.damage * (u.def.steady ? Math.min(1.12, vet * mun) : sneak * vet * (0.8 + this.random() * 0.4) * mun), team: u.team, owner: u.owner, from: u.id, w: g.weapon, to: HOMING.has(g.weapon) ? t.id : 0, air: flying(t) ? 1 : 0, sx: u.x, sz: u.z, t0: this.time, arc: ARC.has(g.weapon) ? 1 : 0 });
    this.events.push({ e: 'shot', id: u.id, x, z, tt, x0: u.x, z0: u.z, team: u.team, air: flying(t) ? 1 : 0, to: HOMING.has(g.weapon) && !t.b ? t.id : 0 }); }
  }

  move(u, dt) {
    if (u.under) return; if (u.def.glide) return fly(this, u, dt);
    const d = u.def, stop = u.cast || stunned(this, u); let want = 0;
    if (!stop && u.path && u.pi < u.path.length) {
      const last = u.pi === u.path.length - 1, p = u.path[u.pi];
      const dx = p.x - u.x, dz = p.z - u.z, r = Math.hypot(dx, dz);
      if (r < (last ? 0.9 : 2.2)) { u.pi++; }
      if (u.pi >= u.path.length) this.arrived(u);
      else {
        const a = Math.atan2(dx, dz), off = Math.abs(wrap(a - u.h));
        u.h = turnTo(u.h, a, d.turn * dt);
        want = d.speed * (off > 1.1 ? 0.12 : Math.cos(off * 1.1));
        if (last) want = Math.min(want, 1.2 + r * 1.6);
        // Uvíznutí: přepočítej trasu, u cíle se spokoj s místem poblíž.
        u.still += dt;
        if (u.still > 1.2) {
          const moved = Math.hypot(u.x - u.lx, u.z - u.lz);
          u.lx = u.x; u.lz = u.z; u.still = 0;
          if (moved < 1) {
            const end = u.path[u.path.length - 1];
            if (++u.tries >= 2 && dist(u, end) < 14) this.arrived(u);
            else { this.route(u, end.x, end.z); if (u.tries > 25) this.arrived(u); }
          } else u.tries = 0;
        }
      }
    }
    if (u.land) want *= 1 - u.land; if (u.rise) want *= 1 - u.rise; // se zvednutou raketou nejezdí
    if (u.slow) want *= 0.5; if (u.pull > this.time) want *= 0.55;
    u.v += Math.max(-d.accel * 2 * dt, Math.min(d.accel * dt, want - u.v));
    if (u.v < 0) u.v = 0;
    u.vx = Math.sin(u.h) * u.v; u.vz = Math.cos(u.h) * u.v;
    this.shift(u, u.vx * dt, u.vz * dt);
  }

  arrived(u) {
    u.path = null; u.tries = 0; u.still = 0;
    const o = u.order;
    if (o.k === 'tunnel') return; // dovnitř ho pustí stepTunnels
    if (o.k === 'patrol') {
      [o.x, o.bx] = [o.bx, o.x]; [o.z, o.bz] = [o.bz, o.z];
      this.route(u, o.x, o.z);
    } else if (o.k === 'move' || o.k === 'amove' || o.k === 'land') {
      if (u.target && o.k === 'amove') return;
      u.order = { k: 'idle' }; u.anchor = { x: u.x, z: u.z };
    } else if (o.k === 'idle') u.anchor = { x: u.x, z: u.z };
  }

  shift(u, dx, dz) {
    if (u.def.air) { u.x = clamp(u.x + dx); u.z = clamp(u.z + dz); return; }
    const m = this.map;
    const s = u.def.sea; if (!m.isBlocked(u.x + dx, u.z + dz, s) || (m.isBlocked(u.x, u.z, s) && m.cellOf(u.x + dx, u.z + dz) >= 0)) { u.x += dx; u.z += dz; }
    else if (!m.isBlocked(u.x + dx, u.z, s)) u.x += dx;
    else if (!m.isBlocked(u.x, u.z + dz, s)) u.z += dz;
  }

  // Jedoucí vozidlo přejede cizího pěšáka (piráta, který už na něj leze, ne).
  crushes(a, b) { return a.v > 1.5 && b.def.walk && a.team !== b.team && !a.empty && vehicle(a) && !(b.order.k === 'seize' && b.order.t === a.id && b.order.g > 0); }
  under(a, b) { const s = Math.sin(a.h), c = Math.cos(a.h), dx = b.x - a.x, dz = b.z - a.z, r = a.def.radius; return Math.abs(dx * s + dz * c) < r * 1.25 + 0.3 && Math.abs(dx * c - dz * s) < r * 0.75 + 0.35; }
  separate() {
    const flat = [];
    for (const a of this.list) {
      if (a.under || a.land > 0.3) continue;
      this.near(a.x, a.z, a.def.radius * (a.def.sea ? 1.4 : 1) + 5, (b) => {
        if (b.id <= a.id || !a.def.air !== !b.def.air || b.land > 0.3) return;
        if (!a.def.sea !== !b.def.sea && (this.map.onDeck(a.x, a.z) || this.map.onDeck(b.x, b.z))) return; // jeden na mostě, druhý pod ním
        let dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz);
        const min = (a.def.radius + b.def.radius) * (a.def.sea && b.def.sea ? 1.4 : 1); // lodě jsou dlouhé
        const run = this.crushes(a, b) ? [a, b] : this.crushes(b, a) ? [b, a] : null; if (run && this.under(...run)) { flat.push(run); return; }
        if (d >= min || run) return;
        if (d < 0.01) { dx = 0.01 * (this.random() - 0.5); dz = 0.01; d = 0.011; }
        const push = (min - d) * 0.35; dx /= d; dz /= d;
        // Jedoucí tank odtlačí stojící; mírný úkrok stranou rozplete zácpy.
        const am = a.v > 0.5, bm = b.v > 0.5;
        const wa = am === bm ? 0.5 : am ? 0.35 : 0.65, side = am && bm ? 0.4 : 0.15;
        this.shift(a, (-dx - dz * side) * push * wa * 2, (-dz + dx * side) * push * wa * 2);
        this.shift(b, (dx + dz * side) * push * (1 - wa) * 2, (dz - dx * side) * push * (1 - wa) * 2);
      });
    }
    for (const [a, b] of flat) if (this.units.has(b.id) && this.units.has(a.id)) this.damage(b, 1e9, { owner: a.owner, team: a.team, from: a.id });
  }

  updateShells() {
    if (!this.shells.length) return;
    const keep = [];
    for (const s of this.shells) {
      if (this.domes.length && blocked(this, s)) continue;
      if (s.at > this.time) { keep.push(s); continue; }
      if (SPLASH[s.w]) { const n = splash(this, s, s.x, s.z, SPLASH[s.w], s.dmg, s.w); this.events.push({ e: 'hit', x: s.x, z: s.z, id: n ? -1 : 0, w: s.w, air: 0 }); continue; }
      let hit = null, bd = Infinity;
      if (s.to) { hit = this.units.get(s.to) || null; if (hit?.under || hit?.team === s.team) hit = null; /* mezitím přešel k nám (hacker, pirát) */ if (hit && !hit.b) { s.x = hit.x; s.z = hit.z; } } else this.near(s.x, s.z, 4.6, (u) => {
        if (u.team === s.team || u.hp <= 0 || flying(u) || !EFFECT[s.w][armorOf(u)]) return;
        const d = Math.hypot(u.x - s.x, u.z - s.z) - u.def.radius;
        if (d < 1 && d < bd) { bd = d; hit = u; }
      });
      if (!hit && !s.to) for (const b of this.blds) if (b.team !== s.team && edge(b, s.x, s.z) < 0.6) { hit = b; break; }
      this.events.push({ e: 'hit', x: s.x, z: s.z, id: hit ? hit.id : 0, w: s.w, air: s.air });
      if (hit) this.damage(hit, s.dmg, s); if (s.w === 'balistika') splash(this, s, s.x, s.z, 6.5, s.dmg * 0.3, s.w, undefined, hit); // tlaková vlna zasáhne i okolí
    }
    this.shells = keep;
  }

  damage(u, amount, by) {
    const k = this.player(by.owner), eff = by.w ? EFFECT[by.w][armorOf(u)] : u.b ? 0.35 : 1; if (by.w === 'odstrelovac' && !u.b && vehicle(u)) return unman(this, u, by);
    // Zkušenosti za zničenou část cíle
    const learn = (was) => { if (k && by.owner !== u.owner) gain(this, by, (Math.min(was, Math.max(0, was - u.hp)) / u.def.hp) * u.def.cost * (u.b ? 0.5 : 1)); }, was = u.hp;
    if (u.b) { u.hp -= amount * eff; learn(was); if (u.hp <= 0 && this.units.has(u.id)) { this.removeBuilding(u); if (k) k.razed++; } return; }
    u.hp -= amount * eff * (this.player(u.owner).tech.includes('pancir') ? 0.85 : 1) * LEVELS[u.lvl].taken * (u.home ? 0.85 : 1) * (u.rage > this.time ? 0.8 : 1); u.rest = 0; u.hid = 0; learn(was);
    if (u.hp > 0) {
      // Napadená stojící jednotka se brání i proti vzdálenému střelci.
      const foe = by.from && this.units.get(by.from);
      if (foe && u.order.k === 'idle' && !u.target && effect(u.def, foe) > 0 && !(u.def.sniper && !foe.def.walk)) { u.target = by.from; u.chaseT = 0; }
      return;
    }
    const w = { id: u.id, owner: u.owner, type: u.type, x: u.x, z: u.z, h: u.h, th: u.th, at: this.time };
    if (!u.def.walk && !u.def.sea && !u.def.boom) { this.wrecks.push(w); if (this.wrecks.length > 150) this.wrecks.shift(); } // po pěchotě vrak nezůstává, loď se potopí, výbušný vůz se rozletí
    this.events.push({ e: 'kill', ...w });
    this.units.delete(u.id); this.list.splice(this.list.indexOf(u), 1);
    const c = this.grid[this.hashOf(u.x, u.z)], i = c.indexOf(u); if (i >= 0) c.splice(i, 1);
    this.player(u.owner).lost++; if (u.def.boom && by.owner >= 0) detonate(this, u, 0.5); // náklad vybuchne, i když ho někdo rozstřílí
    if (k) k.kills++;
  }

  checkEnd() {
    if (this.over || this.hadTeams.size < 2) return;
    // Tým žije, dokud má budovu (v bitvě bez základen dokud má jednotku).
    const alive = new Set(this.blds.map((b) => b.team));
    for (const u of this.list) if (!this.hadBase.has(u.team)) alive.add(u.team);
    for (const p of this.players) if (!p.out && !alive.has(p.team) && this.hadTeams.has(p.team)) this.eliminate(p);
    if (alive.size <= 1) this.over = { team: alive.size ? [...alive][0] : 0, time: this.time,
      stats: this.players.map((p) => ({ slot: p.slot, kills: p.kills, lost: p.lost, razed: p.razed, earned: Math.round(p.earned), made: p.made })) };
  }
  // Hráč končí (porážka nebo vzdání): zbytek jeho armády i základny se zničí.
  eliminate(p) {
    if (p.out) return; p.out = true; const by = { owner: -1, from: 0 };
    for (const u of this.list.filter((q) => q.owner === p.slot)) this.damage(u, 1e9, by); this.nest = this.nest.filter((q) => q.owner !== p.slot);
    for (const b of this.blds.filter((q) => q.owner === p.slot)) this.damage(b, 1e9, by);
    if (this.players.every((q) => q.team !== p.team || q.out)) this.outTeams.add(p.team);
  }
}
