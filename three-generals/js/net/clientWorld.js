// Obraz bitvy u klienta. Mezi snímky od hostitele pohyb plynule dopočítává.
import { UNITS, UNIT_KEYS } from '../sim/data.js';
import { wrap } from '../sim/world.js';
import { unpackWreck } from './snapshot.js';

const lerpA = (a, b, k) => a + wrap(b - a) * k;

export class ClientWorld {
  constructor(delay) {
    this.delay = delay;          // o kolik ms zobrazujeme pozadu (vyrovnává kolísání sítě)
    this.units = new Map(); this.wrecks = []; this.queue = []; this.events = [];
    this.lastT = 0; this.prevT = 0; this.arrived = 0; this.renderT = null; this.over = null; this.paused = false; this.snaps = 0;
  }

  apply(s, now) {
    this.snaps++;
    if (s.full) { this.units.clear(); this.wrecks = s.w.map((w) => unpackWreck(w)); this.renderT = null; this.queue = []; this.version = (this.version || 0) + 1; }
    this.prevT = this.lastT; this.lastT = s.t; this.arrived = now;
    for (const a of s.a || []) {
      const u = { id: a[0], owner: a[6], type: UNIT_KEYS[a[7]], hist: [], hp: a[5], x: 0, z: 0, h: 0, th: 0, speed: 0, gone: 0 };
      u.def = UNITS[u.type]; u.maxHp = u.def.hp;
      this.push(u, a, s.t); this.pose(u, u.hist[0], u.hist[0], 0); this.units.set(u.id, u);
    }
    for (const a of s.u || []) { const u = this.units.get(a[0]); if (u) this.push(u, a, s.t); }
    for (const id of s.d || []) { const u = this.units.get(id); if (u) u.gone = s.t; }
    for (const e of s.e || []) this.queue.push({ t: s.t, e });
    if (s.over && !this.overAt) this.overAt = { t: s.t, over: s.over };
  }

  push(u, a, t) {
    const last = u.hist[u.hist.length - 1];
    // Jednotka stála a teď se pohnula: doplň, že do minulého snímku stála.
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
    while (this.queue.length && this.queue[0].t <= t) {
      const { e } = this.queue.shift();
      if (e[0] === 'k') this.wrecks.push(unpackWreck(e, 1));
      if (!skip) this.events.push(e);
    }
    if (this.overAt && t >= this.overAt.t) this.over = this.overAt.over;
  }

  takeEvents() { const e = this.events; this.events = []; return e; }
}
