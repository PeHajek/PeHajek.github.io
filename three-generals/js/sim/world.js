// Svět bitvy: pohyb, střelba, zásahy. Počítá ho jen hostitel.
import { UNITS } from './data.js';
import { HALF } from './map.js';
import { Pathfinder } from './path.js';

export const STEP = 0.05; // délka jednoho kroku simulace (20x za sekundu)
const HASH = 8, HN = Math.ceil((HALF * 2) / HASH);

export const wrap = (a) => {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
};
const turnTo = (a, b, max) => {
  const d = wrap(b - a);
  return wrap(a + Math.max(-max, Math.min(max, d)));
};
const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

export class World {
  // players: [{ slot, team, faction }]
  constructor(map, players, seed = 1) {
    this.map = map; this.path = new Pathfinder(map);
    this.players = players.map((p) => ({ ...p, lost: 0, kills: 0 }));
    this.units = new Map(); this.list = [];
    this.shells = []; this.wrecks = []; this.events = [];
    this.time = 0; this.nextId = 1; this.seed = seed >>> 0; this.over = null;
    this.grid = Array.from({ length: HN * HN }, () => []);
    this.hadTeams = new Set();
  }

  random() {
    let t = (this.seed = (this.seed + 0x6d2b79f5) >>> 0);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  player(slot) { return this.players.find((p) => p.slot === slot); }

  spawn(type, owner, x, z, h = 0) {
    const d = UNITS[type], p = this.path.nearestFree(x, z);
    const u = {
      id: this.nextId++, type, def: d, owner, team: this.player(owner).team,
      x: p.x, z: p.z, h, th: h, v: 0, vx: 0, vz: 0, hp: d.hp,
      reload: this.random() * 0.5, order: { k: 'idle' }, anchor: { x: p.x, z: p.z },
      path: null, pi: 0, target: 0, scan: this.random() * 0.4,
      still: 0, tries: 0, chaseT: 0, lx: p.x, lz: p.z,
    };
    this.units.set(u.id, u); this.list.push(u); this.hadTeams.add(u.team);
    return u;
  }

  hostile(a, b) { return a.team !== b.team; }
  // Od etapy 3 zde bude mlha války.
  visible(_team, _unit) { return true; }

  // ---- Rozkazy (už ověřené v commands.js) ----
  order(units, cmd) {
    if (cmd.k === 'stop') {
      for (const u of units) { u.order = { k: 'idle' }; u.path = null; u.target = 0; u.anchor = { x: u.x, z: u.z }; }
      return;
    }
    if (cmd.k === 'attack') {
      for (const u of units) { u.order = { k: 'attack' }; u.target = cmd.t; u.path = null; u.chaseT = 0; }
      return;
    }
    const slots = this.formation(units, cmd.x, cmd.z);
    units.forEach((u) => {
      const s = slots.get(u.id);
      u.order = { k: cmd.k, x: s.x, z: s.z };
      if (cmd.k === 'patrol') { u.order.bx = u.x; u.order.bz = u.z; }
      u.target = 0; u.tries = 0; u.still = 0;
      this.route(u, s.x, s.z);
    });
  }

  // Rozestaví skupinu kolem cíle tak, aby se tanky zbytečně nekřížily.
  formation(units, x, z) {
    const out = new Map();
    if (units.length === 1) { out.set(units[0].id, this.path.nearestFree(x, z)); return out; }
    let cx = 0, cz = 0;
    for (const u of units) { cx += u.x; cz += u.z; }
    cx /= units.length; cz /= units.length;
    const a = Math.atan2(x - cx, z - cz), fx = Math.sin(a), fz = Math.cos(a);
    const gap = 5.2, cols = Math.max(1, Math.round(Math.sqrt(units.length * 1.7)));
    const byDepth = [...units].sort((p, q) => (q.x * fx + q.z * fz) - (p.x * fx + p.z * fz));
    const rows = Math.ceil(units.length / cols);
    for (let r = 0; r < rows; r++) {
      const row = byDepth.slice(r * cols, r * cols + cols)
        .sort((p, q) => (p.x * fz - p.z * fx) - (q.x * fz - q.z * fx));
      row.forEach((u, c) => {
        const side = (c - (row.length - 1) / 2) * gap, back = ((rows - 1) / 2 - r) * gap;
        out.set(u.id, this.path.nearestFree(x + fz * side + fx * back, z - fx * side + fz * back));
      });
    }
    return out;
  }

  route(u, x, z) { u.path = this.path.find(u.x, u.z, x, z); u.pi = 0; }

  // ---- Jeden krok ----
  step() {
    const dt = STEP; this.time += dt;
    this.fillGrid();
    for (const u of this.list) this.think(u, dt);
    for (const u of this.list) this.move(u, dt);
    this.separate();
    this.updateShells();
    this.checkEnd();
  }

  fillGrid() {
    for (const c of this.grid) c.length = 0;
    for (const u of this.list) this.grid[this.hashOf(u.x, u.z)].push(u);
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
      if (!this.hostile(u, e) || !this.visible(u.team, e)) return;
      const d = dist(u, e);
      if (d > r) return;
      let s = d + (e.hp / e.def.hp) * 5;
      if (d > u.def.range || !this.map.shotClear(u.x, u.z, e.x, e.z)) s += 25;
      if (s < bs) { bs = s; best = e.id; }
    });
    return best;
  }

  canShoot(u, e) {
    return dist(u, e) <= u.def.range + 0.3 && this.map.shotClear(u.x, u.z, e.x, e.z);
  }

  think(u, dt) {
    u.reload -= dt; u.scan -= dt;
    const o = u.order;
    let t = u.target ? this.units.get(u.target) : null;
    if (u.target && !t) {
      u.target = 0;
      if (o.k === 'attack') { u.order = { k: 'idle' }; u.path = null; u.anchor = { x: u.x, z: u.z }; }
      else if (o.k === 'amove' || o.k === 'patrol') this.route(u, o.x, o.z);
      u.scan = 0;
    }
    // Výběr cíle (několikrát za sekundu, ne v každém kroku)
    if (u.order.k !== 'attack' && u.scan <= 0) {
      u.scan = 0.35 + this.random() * 0.15;
      const r = u.order.k === 'move' ? u.def.range : u.def.range + 10;
      if (!t || u.order.k === 'move' || !this.canShoot(u, t)) {
        const n = this.acquire(u, r);
        if (n !== u.target) {
          u.target = n;
          if (!n && (u.order.k === 'amove' || u.order.k === 'patrol')) this.route(u, u.order.x, u.order.z);
        }
        t = n ? this.units.get(n) : null;
      }
    }
    // Pronásledování
    if (t && u.order.k !== 'move') {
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
    t = u.target ? this.units.get(u.target) : null;
    if (t) {
      const d = dist(u, t), tt = d / u.def.shell;
      const ax = t.x + t.vx * tt, az = t.z + t.vz * tt;
      const want = Math.atan2(ax - u.x, az - u.z);
      u.th = turnTo(u.th, want, u.def.turretTurn * dt);
      if (u.reload <= 0 && Math.abs(wrap(want - u.th)) < 0.07 && this.canShoot(u, t)) this.fire(u, ax, az, tt);
    } else u.th = turnTo(u.th, u.h, u.def.turretTurn * 0.6 * dt);
  }

  fire(u, x, z, tt) {
    u.reload = u.def.reload * (0.95 + this.random() * 0.1);
    x += (this.random() - 0.5) * 2 * u.def.spread; z += (this.random() - 0.5) * 2 * u.def.spread;
    this.shells.push({ at: this.time + tt, x, z, dmg: u.def.damage * (0.8 + this.random() * 0.4), team: u.team, owner: u.owner, from: u.id });
    this.events.push({ e: 'shot', id: u.id, x, z, tt, x0: u.x, z0: u.z });
  }

  move(u, dt) {
    const d = u.def; let want = 0;
    if (u.path && u.pi < u.path.length) {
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
    u.v += Math.max(-d.accel * 2 * dt, Math.min(d.accel * dt, want - u.v));
    if (u.v < 0) u.v = 0;
    u.vx = Math.sin(u.h) * u.v; u.vz = Math.cos(u.h) * u.v;
    this.shift(u, u.vx * dt, u.vz * dt);
  }

  arrived(u) {
    u.path = null; u.tries = 0; u.still = 0;
    const o = u.order;
    if (o.k === 'patrol') {
      [o.x, o.bx] = [o.bx, o.x]; [o.z, o.bz] = [o.bz, o.z];
      this.route(u, o.x, o.z);
    } else if (o.k === 'move' || o.k === 'amove') {
      if (u.target && o.k === 'amove') return;
      u.order = { k: 'idle' }; u.anchor = { x: u.x, z: u.z };
    } else if (o.k === 'idle') u.anchor = { x: u.x, z: u.z };
  }

  shift(u, dx, dz) {
    const m = this.map;
    if (!m.isBlocked(u.x + dx, u.z + dz)) { u.x += dx; u.z += dz; }
    else if (!m.isBlocked(u.x + dx, u.z)) u.x += dx;
    else if (!m.isBlocked(u.x, u.z + dz)) u.z += dz;
  }

  separate() {
    for (const a of this.list) {
      this.near(a.x, a.z, 4.5, (b) => {
        if (b.id <= a.id) return;
        let dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz);
        const min = a.def.radius + b.def.radius;
        if (d >= min) return;
        if (d < 0.01) { dx = 0.01 * (this.random() - 0.5); dz = 0.01; d = 0.011; }
        const push = (min - d) * 0.35; dx /= d; dz /= d;
        // Jedoucí tank odtlačí stojící; mírný úkrok stranou rozplete zácpy.
        const am = a.v > 0.5, bm = b.v > 0.5;
        const wa = am === bm ? 0.5 : am ? 0.35 : 0.65, side = am && bm ? 0.4 : 0.15;
        this.shift(a, (-dx - dz * side) * push * wa * 2, (-dz + dx * side) * push * wa * 2);
        this.shift(b, (dx + dz * side) * push * (1 - wa) * 2, (dz - dx * side) * push * (1 - wa) * 2);
      });
    }
  }

  updateShells() {
    if (!this.shells.length) return;
    const keep = [];
    for (const s of this.shells) {
      if (s.at > this.time) { keep.push(s); continue; }
      let hit = null, bd = Infinity;
      this.near(s.x, s.z, 4, (u) => {
        if (u.team === s.team || u.hp <= 0) return;
        const d = Math.hypot(u.x - s.x, u.z - s.z) - u.def.radius;
        if (d < 1 && d < bd) { bd = d; hit = u; }
      });
      this.events.push({ e: 'hit', x: s.x, z: s.z, id: hit ? hit.id : 0 });
      if (hit) this.damage(hit, s.dmg, s);
    }
    this.shells = keep;
  }

  damage(u, amount, by) {
    u.hp -= amount;
    if (u.hp > 0) {
      // Napadená stojící jednotka se brání i proti vzdálenému střelci.
      if (u.order.k === 'idle' && !u.target && this.units.has(by.from)) { u.target = by.from; u.chaseT = 0; }
      return;
    }
    const w = { id: u.id, owner: u.owner, type: u.type, x: u.x, z: u.z, h: u.h, th: u.th };
    this.wrecks.push(w); if (this.wrecks.length > 150) this.wrecks.shift();
    this.events.push({ e: 'kill', ...w });
    this.units.delete(u.id); this.list.splice(this.list.indexOf(u), 1);
    const c = this.grid[this.hashOf(u.x, u.z)], i = c.indexOf(u); if (i >= 0) c.splice(i, 1);
    this.player(u.owner).lost++;
    const k = this.player(by.owner); if (k) k.kills++;
  }

  checkEnd() {
    if (this.over || this.hadTeams.size < 2) return;
    const alive = new Set(this.list.map((u) => u.team));
    if (alive.size <= 1) this.over = { team: alive.size ? [...alive][0] : 0, time: this.time,
      stats: this.players.map((p) => ({ slot: p.slot, kills: p.kills, lost: p.lost })) };
  }
}
