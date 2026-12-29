// Obraz bitvy u klienta. Mezi snímky od hostitele pohyb plynule dopočítává.
import { UNITS, UNIT_KEYS, BUILDINGS, BUILDING_KEYS, WRECK, defOf } from '../sim/data.js';
import { wrap } from '../sim/world.js';
import { unpackWreck, FKEYS } from './snapshot.js';
import { FOG_N, reveal, unpackGrid } from '../sim/fog.js';

const lerpA = (a, b, k) => a + wrap(b - a) * k;

// land = letadlo stojí na letišti, empty = vozidlo bez řidiče, mg = Overload má kulomet
const flags = (fl) => ({ fl, land: fl & 8192 ? 1 : 0, empty: fl & 16384 ? 1 : 0, mg: fl & 32768 ? 1 : 0 });

export class ClientWorld {
  // factions = frakce podle místa hráče, podle nich se liší hodnoty budov
  constructor(delay, factions = {}) {
    this.factions = factions;
    this.fog = null; this.out = new Set(); // mlha: now = vidím teď, seen = prozkoumané
    this.delay = delay;          // o kolik ms zobrazujeme pozadu (vyrovnává kolísání sítě)
    this.units = new Map(); this.blds = new Map(); this.razed = new Map(); this.deposits = new Map(); this.wells = new Map(); this.rubble = []; this.me = {}; this.wrecks = []; this.queue = []; this.events = [];
    this.lastT = 0; this.prevT = 0; this.arrived = 0; this.renderT = null; this.over = null; this.paused = false; this.snaps = 0; this.g = { sw: [], st: [], zn: [], ey: [] };
  }

  apply(s, now) {
    this.snaps++;
    if (s.full) { this.units.clear(); this.blds.clear(); this.wells.clear(); this.rubble = []; this.wrecks = []; this.razed.clear(); this.fog = s.fog ? { now: new Uint8Array(FOG_N * FOG_N), seen: unpackGrid(s.fog), next: 0, version: 0 } : null; this.renderT = null; this.queue = []; this.version = (this.version || 0) + 1; }
    for (const [x, z, size] of s.rb || []) this.rubble.push({ x: x / 10, z: z / 10, size }); for (const w of s.w || []) this.wrecks.push(unpackWreck(w)); if (this.wrecks.length > 170) { this.wrecks.splice(0, this.wrecks.length - 150); this.version++; }
    if (s.out) this.out = new Set(s.out);
    this.prevT = this.lastT; this.lastT = s.t; this.arrived = now;
    for (const a of s.a || []) {
      const u = { id: a[0], owner: a[7], type: UNIT_KEYS[a[8]], ...flags(a[6]), hist: [], hp: a[5], x: 0, z: 0, h: 0, th: 0, speed: 0, gone: 0 };
      u.def = UNITS[u.type]; u.maxHp = u.def.hp;
      this.push(u, a, s.t); this.pose(u, u.hist[0], u.hist[0], 0); this.units.set(u.id, u);
    }
    for (const [id, o] of s.o || []) { const u = this.units.get(id); if (u) u.owner = o; }
    for (const a of s.u || []) { const u = this.units.get(a[0]); if (u) { Object.assign(u, flags(a[6])); this.push(u, a, s.t); } }
    for (const id of s.d || []) { const u = this.units.get(id); if (u) u.gone = s.t; }
    for (const a of s.ba || []) {
      const kind = BUILDING_KEYS[a[6]], lv = a[4] & 256 ? 2 : 1, small = a[4] & 512 ? 1 : 0, f = FKEYS[a[9]], def = defOf(f || this.factions[a[5]], kind, lv, small);
      this.blds.set(a[0], { id: a[0], b: true, kind, f, def, lv, small, owner: a[5], st: a[4] & 127, stun: !!(a[4] & 128), x: a[7] / 10, z: a[8] / 10, hp: a[1], maxHp: def.hp, prog: a[2] / 100, th: a[3] / 100, tw: a[3] / 100, gone: 0 });
    }
    for (const [id, o, f] of s.bo || []) { const b = this.blds.get(id); if (b) { b.owner = o; b.f = FKEYS[f]; b.def = defOf(b.f || this.factions[o], b.kind, b.lv, b.small); } } // ovládl ji hacker; vzhled zůstává
    for (const a of s.bu || []) { const b = this.blds.get(a[0]); if (b) { b.hp = a[1]; if (a[2] / 100 > b.prog) b.busy = now; b.prog = a[2] / 100; b.tw = a[3] / 100; b.st = a[4] & 127; b.stun = !!(a[4] & 128); if (a[4] & 256 && b.lv === 1) { b.lv = 2; b.def = defOf(b.f || this.factions[b.owner], b.kind, 2); b.maxHp = b.def.hp; b.rose = now; } } }
    for (const id of s.bd || []) { const b = this.blds.get(id); if (b) b.gone = s.t; }
    for (const [id, v] of s.dp || []) this.deposits.set(id, v); for (const [id, owner, by, k] of s.wl || []) this.wells.set(id, { owner, by, k: k / 40 });
    if (s.me) this.me = s.me; if (s.g) this.g = s.g;
    for (const e of s.e || []) this.queue.push({ t: s.t, e });
    if (s.over && !this.overAt) this.overAt = { t: s.t, over: s.over };
  }

  push(u, a, t) {
    const last = u.hist[u.hist.length - 1];
    // Vyjela z tunelu daleko odtud: neklouzej přes mapu.
    if (last && Math.hypot(a[1] / 50 - last.x, a[2] / 50 - last.z) > 12) u.hist = [];
    else // Jednotka stála a teď se pohnula: doplň, že do minulého snímku stála.
    if (last && this.prevT > last.t) u.hist.push({ ...last, t: this.prevT });
    u.hist.push({ t, x: a[1] / 50, z: a[2] / 50, h: a[3] / 500, th: a[4] / 500, hp: a[5] });
    if (u.hist.length > 12) u.hist.splice(0, u.hist.length - 12);
  }

  pose(u, a, b, k) {
    u.x = a.x + (b.x - a.x) * k; u.z = a.z + (b.z - a.z) * k;
    u.h = lerpA(a.h, b.h, k); u.th = lerpA(a.th, b.th, k); u.hp = k > 0.5 ? b.hp : a.hp;
  }

  // Posune zobrazovaný čas; dt v ms.
  advance(now, dt) {
    if (!this.arrived) return;
    const ahead = this.paused ? 0 : Math.min(now - this.arrived, 250);
    const goal = this.lastT + ahead - this.delay;
    let skip = false; // okno bylo skryté: staré efekty nepřehrávej
    if (this.renderT === null || Math.abs(goal - this.renderT) > 1000) { skip = this.renderT !== null; this.renderT = goal; }
    else if (!this.paused || goal > this.renderT) this.renderT = Math.max(this.renderT, this.renderT + dt + (goal - this.renderT - dt) * Math.min(1, dt / 200));
    const t = this.renderT;
    for (const u of this.units.values()) {
      if (u.gone && t >= u.gone) { this.units.delete(u.id); continue; }
      const h = u.hist, ox = u.x, oz = u.z;
      let i = h.length - 1;
      while (i > 0 && h[i].t > t) i--;
      if (i > 0) { h.splice(0, i - 1); i = 1; }
      const a = h[i], b = h[i + 1];
      if (b && t > a.t) this.pose(u, a, b, (t - a.t) / (b.t - a.t));
      else if (!b && i > 0 && a.t === this.lastT && t > a.t && !this.paused) {
        // Snímek se zpozdil: krátce pokračuj stejným směrem.
        const p = h[i - 1], k = Math.min(0.2, (t - a.t) / 1000) / Math.max(0.05, (a.t - p.t) / 1000);
        this.pose(u, a, a, 0); u.x += (a.x - p.x) * k; u.z += (a.z - p.z) * k;
      } else this.pose(u, a, a, 0);
      const v = dt > 0 ? (Math.hypot(u.x - ox, u.z - oz) / dt) * 1000 : 0;
      u.speed += (v - u.speed) * 0.2;
    }
    for (const b of this.blds.values()) { if (b.gone && t >= b.gone) { this.blds.delete(b.id); this.razed.set(b.id, b); } else b.th += wrap(b.tw - b.th) * Math.min(1, dt / 90); }
    while (this.queue.length && this.queue[0].t <= t) {
      const { e } = this.queue.shift();
      if (e[0] === 'k') { const w = unpackWreck(e, 1); if (!UNITS[w.type].walk && !UNITS[w.type].sea && !UNITS[w.type].boom) this.wrecks.push(w); }
      if (e[0] === 'r' && !e[5]) this.rubble.push({ x: e[3] / 10, z: e[4] / 10, size: BUILDINGS[BUILDING_KEYS[e[2]]].size });
      if (e[0] === 'f') { const S = new Set(e[3]); this.wrecks = this.wrecks.filter((w) => !S.has(w.id)); this.version++; }
      if (!skip) this.events.push(e);
    }
    if (this.wrecks.some((w) => t > (w.at + WRECK) * 1000)) { this.wrecks = this.wrecks.filter((w) => { const old = t > (w.at + WRECK) * 1000; if (old && !skip) this.events.push(['u', w.x, w.z]); return !old; }); this.version++; } // starý vrak zmizí
    if (this.overAt && t >= this.overAt.t) this.over = this.overAt.over;
  }

  // Co vidí můj tým: počítá se z jednotek a budov, které už klient zná. mates = místa v týmu
  updateFog(now, mates, all) {
    const f = this.fog; if (!f || now < f.next) return; f.next = now + 160; f.version++;
    if (all) { f.now.fill(1); f.seen.fill(1); return; }
    const own = []; for (const u of this.units.values()) if (mates.has(u.owner) && !u.empty) own.push(u); for (const b of this.blds.values()) if (mates.has(b.owner) && !b.gone) own.push(b);
    for (const [x, z, sight, until] of this.g.ey) if (until > this.lastT) own.push({ x, z, def: { sight } }); // letecký průzkum
    reveal(f.now, own); for (let i = 0; i < f.now.length; i++) if (f.now[i]) f.seen[i] = 1;
  }

  takeEvents() { const e = this.events; this.events = []; return e; }
}
