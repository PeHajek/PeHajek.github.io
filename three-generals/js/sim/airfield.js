// Letiště: stání, přistání a vzlet. Funkce pracují nad světem (World).
// u.pad = zabrané stání { b: letiště, i: pořadí }, u.land = 0 letí až 1 stojí na zemi
const D = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

const PADS = [[-5.1, 4.9], [0, 4.9], [5.1, 4.9], [-5.1, -0.9], [0, -0.9], [5.1, -0.9]];
const SMALL = [[-2.4, 2.4], [2.4, 2.4]]; // letiště z bitev uložených ve starší verzi
export const padsOf = (b) => (b.def.size < 8 ? SMALL : PADS);
const at = (b, i) => { const p = padsOf(b)[i]; return { x: b.x + p[0], z: b.z + p[1] }; };
const taken = (w, b) => { const S = new Set(); for (const u of w.list) if (u.pad?.b === b.id) S.add(u.pad.i); return S; };
export const isField = (b) => b.kind === 'letiste' && b.prog >= 1;
// Volné stání na letišti, pro přilétající letadlo to nejbližší
export function freePad(w, b, u) {
  const S = taken(w, b); let l = padsOf(b).map((_, i) => i).filter((i) => !S.has(i)); if (!l.length) return null;
  if (u?.def.glide && !u.def.jet) { const far = l.filter((i) => i % 2 === 0); if (far.length) l = far; } // bombardér má široká křídla, stojí ob jedno místo
  const i = u ? l.reduce((p, q) => (D(at(b, q), u) < D(at(b, p), u) ? q : p)) : l[0]; return { b: b.id, i };
}
export const padSpot = (w, pad) => { const b = pad && w.units.get(pad.b); return b ? at(b, pad.i) : null; };
// Nejbližší vlastní letiště s volným místem, jinak spojencovo
function field(w, u, max = Infinity) {
  let best = null, bd = Infinity; for (const b of w.blds) { if (!isField(b) || b.team !== u.team) continue; const d = D(b, u) + (b.owner === u.owner ? 0 : 1000); if (D(b, u) > max || d >= bd || !freePad(w, b)) continue; bd = d; best = b; } return best;
}
// Pošle letadla přistát: na letiště b, a když je plné nebo chybí, na jiné nejbližší. Vrací, kolik jich místo našlo.
export function sendLand(w, units, b) {
  let n = 0; for (const u of units.filter((q) => q.def.air)) {
    if (u.pad && (!b || u.pad.b === b.id) && (u.order.k === 'idle' || u.order.k === 'land')) { n++; continue; } // už tam stojí nebo letí
    u.pad = null; const f = b && isField(b) && freePad(w, b) ? b : field(w, u); if (!f) continue; u.pad = freePad(w, f, u); const p = at(f, u.pad.i);
    Object.assign(u, { order: { k: 'land' }, target: 0, run: null, tries: 0, still: 0 }); w.route(u, p.x, p.z); n++;
  }
  return n;
}
// Patří letadlo právě na zem? (má stání a nic nedělá)
export const parked = (u) => !!u.pad && !u.target && !u.path && (u.order.k === 'idle' || u.order.k === 'land');

export function stepAir(w, dt) {
  for (const u of w.list) {
    if (!u.def.air) continue; if (u.pad && (!w.units.has(u.pad.b) || (u.order.k !== 'idle' && u.order.k !== 'land'))) u.pad = null; // dostalo jiný rozkaz nebo letiště padlo
    if (u.order.k === 'land' && !u.pad) { u.order = { k: 'idle' }; u.anchor = { x: u.x, z: u.z }; }
    if (!parked(u) || u.stun > w.time) { u.land = u.stun > w.time && u.land >= 0.5 ? u.land : Math.max(0, u.land - dt / 0.8); if (!u.pad) wait(w, u, dt); continue; }
    const p = padSpot(w, u.pad), d = D(p, u); if (d > 14) { w.route(u, p.x, p.z); continue; }
    // Poslední metry: plynule doklouže nad stání, srovná se a dosedne.
    const a = Math.atan2(p.x - u.x, p.z - u.z), s = Math.min(d, Math.max(0.8, Math.min(u.def.speed * 0.55, d * 1.4)) * dt); if (d > 0.001) { u.x += ((p.x - u.x) / d) * s; u.z += ((p.z - u.z) / d) * s; }
    const want = d > 5 ? a : 0, m = 2.2 * dt, e = wrap(want - u.h); u.h = u.th = wrap(u.h + Math.max(-m, Math.min(m, e))); u.v = u.vx = u.vz = 0; u.anchor = { x: p.x, z: p.z }; if (u.order.k === 'land') u.order = { k: 'idle' };
    if (d < 1.6) u.land = Math.min(1, u.land + dt / 1.3);
  }
}
// Letadlo bez práce se samo vrátí na letiště: bombardér odkudkoli, ostatní jen když jsou blízko.
function wait(w, u, dt) {
  const o = u.order; if (o.k !== 'idle' || o.hold || u.target || u.path) return; o.wait = (o.wait || 0) + dt; if (o.wait < 3) return; o.wait = 0; const b = field(w, u, u.def.glide ? Infinity : 42); if (b) sendLand(w, [u], b);
}
