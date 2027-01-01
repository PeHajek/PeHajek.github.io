// Balení stavu bitvy pro klienty. Každý klient má svůj kodér a dostává jen změny
// a jen to, co jeho tým vidí.
import { UNIT_KEYS, BUILDING_KEYS, EFFECT, POWERS, RANKS, SKILLS, HACK, STRIKE, FACTIONS } from '../sim/data.js';
import { packGrid } from '../sim/fog.js';
import { builders } from '../sim/economy.js';

const q = (v, k) => Math.round(v * k);
// Jak plná je korba sběrače: 0 prázdná, 1 něco veze, 2 přes půlku, 3 plná
const cargo = (u) => (!u.def.cargo || u.cargo < 1 ? 0 : u.cargo >= u.def.cargo - 1 ? 3 : u.cargo >= u.def.cargo / 2 ? 2 : 1);

export class DeltaEncoder {
  constructor(team) { this.team = team; this.last = new Map(); this.full = true; this.events = []; this.blds = new Map(); this.ore = new Map(); this.oil = new Map(); this.me = ''; this.g = ''; this.gone = ''; this.wk = new Set(); this.rk = new Set(); }

  // Události se sbírají v každém kroku, odesílají se až se snímkem.
  collect(world) {
    for (const e of world.events) {
      if (e.e === 'shot') {
        if (e.team !== this.team && !world.sees(this.team, e.x0, e.z0)) continue; // střelec schovaný v mlze se neprozradí
        this.events.push(['s', e.id, q(e.x0, 10), q(e.z0, 10), q(e.x, 10), q(e.z, 10), q(e.tt, 1000), e.air, e.to, e.team, ...(e.mg ? [e.mg] : [])]); // 1 = přikoupený kulomet, 2 = raketová baráž
      } else if (e.e === 'hit') { if (world.sees(this.team, e.x, e.z)) this.events.push(['h', q(e.x, 10), q(e.z, 10), e.id, WEAPONS.indexOf(e.w), e.air]); }
      else if (e.e === 'blast') { if (e.big || world.sees(this.team, e.x, e.z)) this.events.push(['b', q(e.x, 10), q(e.z, 10), q(e.r, 10), BLASTS.indexOf(e.k), e.big]); } // ničivou zbraň vidí a slyší všichni
      else if (e.e === 'dig') { if (e.team === this.team || world.sees(this.team, e.x, e.z)) this.events.push(['g', q(e.x, 10), q(e.z, 10)]); }
      else if (e.e === 'hack') { const at = (s) => world.player(s).team === this.team; if (at(e.by) || at(e.from) || world.sees(this.team, e.x, e.z)) this.events.push(['y', e.id, e.by, e.from, e.done, q(e.x, 10), q(e.z, 10)]); }
      else if (e.e === 'dome') { if (world.sees(this.team, e.x, e.z)) this.events.push(['d', e.id, q(e.x, 10), q(e.z, 10), e.off]); }
      else if (e.e === 'skill') { if (e.team === this.team || world.sees(this.team, e.x, e.z)) this.events.push(['a', SKILL_KEYS.indexOf(e.key), q(e.x, 10), q(e.z, 10), e.id]); }
      else if (e.e === 'forge') { if (e.team === this.team || world.sees(this.team, e.x, e.z)) this.events.push(['f', q(e.x, 10), q(e.z, 10), e.ids]); }
      else if (e.e === 'seize') { if (e.team === this.team || world.sees(this.team, e.x, e.z)) this.events.push(['z', e.id, e.owner, e.from, q(e.x, 10), q(e.z, 10)]); }
      else if (e.e === 'unman') { if (e.team === this.team || world.player(e.owner).team === this.team || world.sees(this.team, e.x, e.z)) this.events.push(['x', e.id, e.owner, e.by, q(e.x, 10), q(e.z, 10)]); }
      else if (e.e === 'well') { const at = (s) => s >= 0 && world.player(s).team === this.team; if (at(e.owner) || at(e.from) || world.sees(this.team, e.x, e.z)) this.events.push(['w', e.id, e.owner, e.from]); }
      else if (e.e === 'pay') { if (world.player(e.owner).team === this.team) this.events.push(['c', q(e.x, 10), q(e.z, 10), e.n]); }
      else if (e.e === 'power') { if (e.team === this.team || (e.key !== 'pruzkum' && world.sees(this.team, e.x, e.z))) this.events.push(['p', e.owner, POWER_KEYS.indexOf(e.key), q(e.x, 10), q(e.z, 10)]); }
      else if (world.player(e.owner).team !== this.team && !world.sees(this.team, e.x, e.z)) continue;
      else if (e.e === 'mg') this.events.push(['q', e.id]);
      else if (e.e === 'level') this.events.push(['l', e.id, e.lvl]);
      else if (e.e === 'scrap') { if (world.player(e.owner).team === this.team) this.events.push(['c', q(e.x, 10), q(e.z, 10), e.n]); }
      else if (e.e === 'kill') { this.wk.add(e.id); this.events.push(['k', ...packWreck(e)]); }
      else if (e.e === 'raze') { this.rk.add(e.id); this.events.push(['r', e.id, BUILDING_KEYS.indexOf(e.kind), q(e.x, 10), q(e.z, 10), e.sold ? 1 : 0]); }
    }
    if (this.events.length > 600) this.events = this.events.filter((e) => e[0] === 'k' || e[0] === 'r' || e[0] === 'f');
  }

  // owners = místa, za která klient velí; jen o nich dostane peníze a výrobu
  encode(world, owners = new Set()) {
    const out = { k: 'snap', t: q(world.time, 1000) }, add = [], upd = [], del = [], own = [], seen = new Set();
    for (const u of world.list) {
      if (!world.visible(this.team, u)) continue;
      seen.add(u.id);
      const s = [u.id, q(u.x, 50), q(u.z, 50), q(u.h, 500), q(u.th, 500), Math.max(1, Math.round(u.hp)), u.lvl | (u.hid << 2) | (u.horde << 3) | (u.slow << 4) | ((u.work || 0) << 5) | (u.stun > world.time ? 64 : 0) | (u.pull > world.time ? 128 : 0) | (u.rage > world.time ? 256 : 0) | (u.mi ? 512 : 0) | (u.cast ? 1024 : 0) | (cargo(u) << 11) | (u.land >= 0.5 ? 8192 : 0) | (u.empty ? 16384 : 0) | (u.mg ? 32768 : 0) | (u.mend ? 65536 : 0) | (u.rising ? 131072 : 0)];
      const p = this.last.get(u.id); s.o = u.owner; if (p && p.o !== u.owner) own.push([u.id, u.owner]); // vozidlo změnilo majitele
      if (!p) add.push([...s, u.owner, UNIT_KEYS.indexOf(u.type)]);
      else if (p[1] !== s[1] || p[2] !== s[2] || p[3] !== s[3] || p[4] !== s[4] || p[5] !== s[5] || p[6] !== s[6] || p.o !== s.o) upd.push(s);
      else continue;
      this.last.set(u.id, s);
    }
    for (const id of this.last.keys()) if (!seen.has(id)) { del.push(id); this.last.delete(id); }
    if (add.length) out.a = add;
    if (upd.length) out.u = upd;
    if (del.length) out.d = del;
    if (own.length) out.o = own;
    this.base(world, owners, out); this.global(world, out);
    if (this.full) { out.full = 1; this.wk.clear(); this.rk.clear(); this.events = []; if (world.fog) out.fog = packGrid(world.fog.get(this.team).seen); }
    // Vraky a trosky, které tým objevil až teď (nebo při připojení)
    const w = world.wrecks.filter((x) => !this.wk.has(x.id) && world.sees(this.team, x.x, x.z)), rb = world.rubble.filter((x) => !this.rk.has(x.id) && world.sees(this.team, x.x, x.z));
    if (w.length) { for (const x of w) this.wk.add(x.id); out.w = w.map(packWreck); }
    if (rb.length) { for (const x of rb) this.rk.add(x.id); out.rb = rb.map((r) => [q(r.x, 10), q(r.z, 10), r.size]); }
    this.full = false;
    const gone = world.players.filter((p) => p.out).map((p) => p.slot), g = gone.join(); if (g !== this.gone) { this.gone = g; out.out = gone; }
    if (this.events.length) { out.e = this.events; this.events = []; }
    if (world.over) out.over = world.over;
    return out;
  }

  // Věci, o kterých vědí všichni: ničivé zbraně, dopady a bouře; průzkum jen vlastní tým.
  global(world, out) {
    const g = { sw: world.blds.filter((b) => b.kind === 'zbran' && b.prog >= 1).map((b) => [b.owner, b.id, Math.ceil(b.charge)]), st: world.strikes.map((s) => [s.owner, q(s.x, 1), q(s.z, 1), q(s.at, 1000), s.id, STRIKE[s.f].aim]), zn: world.zones.map((z) => [q(z.x, 1), q(z.z, 1), z.r, q(z.until, 1000)]), ey: world.eyes.filter((z) => z.team === this.team).map((z) => [q(z.x, 1), q(z.z, 1), z.r, q(z.until, 1000)]) };
    const j = JSON.stringify(g); if (j !== this.g) { this.g = j; out.g = g; }
  }
  base(world, owners, out) {
    const add = [], upd = [], del = [], own = [], seen = new Set(), ore = [], known = world.fog?.get(this.team).known;
    for (const b of world.blds) {
      const see = world.visible(this.team, b);
      if (!see && !known?.has(b.id)) continue;
      seen.add(b.id); const who = see ? b : known.get(b.id), p = this.blds.get(b.id), taken = p && p.o !== who.owner; if (taken) { own.push([b.id, who.owner, FKEYS.indexOf(who.f)]); p.o = who.owner; } // hacker ji sebral
      if (!see && p) continue; // budova v mlze zůstává, jak byla vidět naposledy
      const s = [b.id, Math.max(1, Math.round(b.hp)), Math.floor(b.prog * 100), q(b.th, 100), state(world, b)]; s.o = who.owner;
      if (!p) add.push([...s, who.owner, BUILDING_KEYS.indexOf(b.kind), q(b.x, 10), q(b.z, 10), FKEYS.indexOf(who.f)]);
      else if (p[1] !== s[1] || p[2] !== s[2] || p[3] !== s[3] || p[4] !== s[4]) upd.push(s); else continue;
      this.blds.set(b.id, s);
    }
    // Zničená budova zmizí, až když tým to místo zase uvidí.
    for (const id of this.blds.keys()) if (!seen.has(id) && !known?.has(id)) { del.push(id); this.blds.delete(id); }
    // Zásoba nalezišť po procentech
    for (const d of world.deposits) { if (!world.sees(this.team, d.x, d.z)) continue; const v = Math.ceil((d.left / d.max) * 100); if (this.ore.get(d.id) !== v) { this.ore.set(d.id, v); ore.push([d.id, v]); } }
    // Vrty: vlastní znám pořád, cizí jen tak, jak jsem je naposledy viděl
    const wl = [], ally = (s) => s >= 0 && world.player(s).team === this.team;
    for (const o of world.wells) { const p = this.oil.get(o.id); if (!world.sees(this.team, o.x, o.z) && !ally(o.owner) && !(p && ally(p[1]))) continue; const s = [o.id, o.owner, o.by, Math.round(o.k * 40)]; if (!p || p[1] !== s[1] || p[2] !== s[2] || p[3] !== s[3]) { this.oil.set(o.id, s); wl.push(s); } }
    if (wl.length) out.wl = wl;
    if (own.length) out.bo = own; if (add.length) out.ba = add; if (upd.length) out.bu = upd; if (del.length) out.bd = del; if (ore.length) out.dp = ore;
    const me = {};
    for (const o of owners) {
      const p = world.player(o); if (!p) continue; const blds = {};
      for (const b of world.blds) {
        if (b.owner !== o || !(b.queue.length || b.rally || b.tech || b.fix || b.lift || b.pref || b.prog < 1)) continue;
        const i = (blds[b.id] = {}); if (b.fix) i.f = 1; if (b.pref) i.x = b.pref; if (b.lift) i.u = Math.floor(b.lift.t * 10); if (b.prog < 1 || b.fix) i.w = builders(world, b).length; // kolik buldozerů na stavbě nebo opravě je nebo k ní jede
        if (b.queue.length) { i.q = b.queue.map((x) => UNIT_KEYS.indexOf(x.type)); i.p = Math.floor(b.queue[0].t * 10); }
        if (b.rally) i.r = [q(b.rally.x, 1), q(b.rally.z, 1)]; if (b.tech) { i.t = b.tech.key; i.tp = Math.floor(b.tech.t); }
      }
      const sk = {}; for (const u of world.list) if (u.owner === o) { if (u.def.skill) sk[u.id] = [Math.max(0, Math.ceil(u.ready - world.time))]; else if (u.mi) sk[u.id] = [Math.ceil(u.mi)]; else if (u.work && u.def.hack) sk[u.id] = [Math.max(0, Math.ceil(HACK.time - (u.order.g || 0)))]; }
      const tn = world.nest.filter((u) => u.owner === o).map((u) => UNIT_KEYS.indexOf(u.type)); // kdo je schovaný v tunelech
      const way = world.nest.filter((u) => u.owner === o && u.in.to), tw = way.length ? [way.length, Math.max(0, Math.ceil(Math.min(...way.map((u) => u.in.at)) - world.time))] : undefined; // kolik jich jede ven a za kolik sekund vyjede první
      me[o] = { sk, tn, tw, m: Math.floor(p.money), s: p.supply, d: p.demand, t: p.tech, c: p.cap, n: world.count(o), b: blds, pt: p.points, xp: Math.floor(p.xp), nx: RANKS[p.rank] || 0, pw: Object.fromEntries(Object.entries(p.powers).map(([k, t]) => [k, Math.max(0, Math.ceil(t - world.time))])) };
    }
    const j = JSON.stringify(me); if (j !== this.me) { this.me = j; out.me = me; }
  }
}

// Stav zvláštní budovy: síla štítu 0 až 100, vysunutí věže 0 až 10, magnet 1; 128 = vyřazená výpadkem, 256 = druhá úroveň, 512 = malé letiště
function state(w, b) {
  const d = b.def; let s = 0; if (d.dome) s = b.prog < 1 ? 0 : w.domes.includes(b) ? Math.max(1, Math.round((b.sh / d.dome.hp) * 20) * 5) : 0; else if (d.popup) s = b.prog < 1 ? 10 : Math.round(b.up * 10); else if (d.pull) s = b.prog >= 1 && w.player(b.owner).ratio >= 1 ? 1 : 0;
  return s + (b.stun > w.time ? 128 : 0) + (b.lv > 1 ? 256 : 0) + (b.small ? 512 : 0);
}
export const SKILL_KEYS = Object.keys(SKILLS), WEAPONS = Object.keys(EFFECT), POWER_KEYS = Object.keys(POWERS), BLASTS = ['bomba', 'granat', 'raketa', 'paprsek', 'otres', 'delo', 'hlavice', 'smrst', 'naloz'], FKEYS = Object.keys(FACTIONS);
function packWreck(w) {
  return [w.id, w.owner, UNIT_KEYS.indexOf(w.type), q(w.x, 10), q(w.z, 10), q(w.h, 100), q(w.th, 100), q(w.at, 10)];
}
export function unpackWreck(a, o = 0) {
  return { id: a[o], owner: a[o + 1], type: UNIT_KEYS[a[o + 2]], x: a[o + 3] / 10, z: a[o + 4] / 10, h: a[o + 5] / 100, th: a[o + 6] / 100, at: a[o + 7] / 10 };
}
