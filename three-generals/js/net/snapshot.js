// Balení stavu bitvy pro klienty. Každý klient má svůj kodér a dostává jen změny
// a jen to, co jeho tým vidí.
import { UNIT_KEYS } from '../sim/data.js';

const q = (v, k) => Math.round(v * k);

export class DeltaEncoder {
  constructor(team) { this.team = team; this.last = new Map(); this.full = true; this.events = []; }

  // Události se sbírají v každém kroku, odesílají se až se snímkem.
  collect(world) {
    for (const e of world.events) {
      if (e.e === 'shot') {
        const u = world.units.get(e.id);
        if (u && !world.visible(this.team, u)) continue;
        this.events.push(['s', e.id, q(e.x0, 10), q(e.z0, 10), q(e.x, 10), q(e.z, 10), q(e.tt, 1000)]);
      } else if (e.e === 'hit') this.events.push(['h', q(e.x, 10), q(e.z, 10), e.id]);
      else if (e.e === 'kill') this.events.push(['k', ...packWreck(e)]);
    }
    if (this.events.length > 600) this.events = this.events.filter((e) => e[0] === 'k');
  }

  encode(world) {
    const out = { k: 'snap', t: q(world.time, 1000) }, add = [], upd = [], del = [], seen = new Set();
    for (const u of world.list) {
      if (!world.visible(this.team, u)) continue;
      seen.add(u.id);
      const s = [u.id, q(u.x, 50), q(u.z, 50), q(u.h, 500), q(u.th, 500), Math.max(1, Math.round(u.hp))];
      const p = this.last.get(u.id);
      if (!p) add.push([...s, u.owner, UNIT_KEYS.indexOf(u.type)]);
      else if (p[1] !== s[1] || p[2] !== s[2] || p[3] !== s[3] || p[4] !== s[4] || p[5] !== s[5]) upd.push(s);
      else continue;
      this.last.set(u.id, s);
    }
    for (const id of this.last.keys()) if (!seen.has(id)) { del.push(id); this.last.delete(id); }
    if (add.length) out.a = add;
    if (upd.length) out.u = upd;
    if (del.length) out.d = del;
    if (this.full) { out.full = 1; out.w = world.wrecks.map(packWreck); this.full = false; this.events = []; }
    if (this.events.length) { out.e = this.events; this.events = []; }
    if (world.over) out.over = world.over;
    return out;
  }
}

function packWreck(w) {
  return [w.id, w.owner, UNIT_KEYS.indexOf(w.type), q(w.x, 10), q(w.z, 10), q(w.h, 100), q(w.th, 100)];
}
export function unpackWreck(a, o = 0) {
  return { id: a[o], owner: a[o + 1], type: UNIT_KEYS[a[o + 2]], x: a[o + 3] / 10, z: a[o + 4] / 10, h: a[o + 5] / 100, th: a[o + 6] / 100 };
}
