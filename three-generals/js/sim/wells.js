// Ropné vrty: stojí na mapě od začátku a nejdou zničit. Obsadí je pěchota a pak sypou peníze pořád dál.
export const WELL = { r: 9, time: 8, pay: 100, every: 10 }; // dosah v metrech, sekundy na obsazení, kolik peněz a jak často

// owner = komu vrt patří (-1 nikomu), by = kdo ho právě obsazuje, k = jak pevně ho drží (0 až 1), t = čas do výplaty
export const freshWells = (map) => map.wells.map((d) => ({ ...d, owner: -1, by: -1, k: 0, t: 0 }));

export function stepWells(w, dt) {
  for (const o of w.wells) {
    if (o.owner >= 0 && w.player(o.owner).out) Object.assign(o, { owner: -1, by: -1, k: 0, t: 0 });
    // Kdo u vrtu stojí: pěšáci obsazují, ostatní ozbrojené stroje jen brání.
    let n = 0, team = 0, first = null, mixed = false, any = false;
    w.near(o.x, o.z, WELL.r, (u) => {
      if (u.def.air || u.under || u.hp <= 0 || Math.hypot(u.x - o.x, u.z - o.z) > WELL.r || !(u.def.walk || u.def.damage)) return;
      if (any && u.team !== team) mixed = true; any = true; team = u.team; if (u.def.walk) { n++; if (!first || u.id < first.id) first = u; }
    });
    const mine = o.owner >= 0 ? w.player(o.owner).team : 0;
    if (n && !mixed && team !== mine) {
      const s = (dt / WELL.time) * Math.min(1.8, 1 + (n - 1) * 0.4);
      if (o.owner >= 0) { o.k -= s * 1.5; if (o.k <= 0) { const from = o.owner; Object.assign(o, { owner: -1, by: first.owner, k: 0, t: 0 }); w.events.push({ e: 'well', id: o.id, owner: -1, from, x: o.x, z: o.z }); } }
      else if (o.by >= 0 && w.player(o.by).team !== team) { o.k -= s; if (o.k <= 0) { o.k = 0; o.by = first.owner; } }
      else { if (o.by < 0) o.by = first.owner; o.k += s; if (o.k >= 1) { Object.assign(o, { owner: o.by, k: 1, t: 0 }); w.events.push({ e: 'well', id: o.id, owner: o.owner, from: -1, x: o.x, z: o.z }); } }
    } else if (!any || !mixed) { // nikdo cizí tu není: vrt se vrací k tomu, komu patří
      if (o.owner >= 0) o.k = Math.min(1, o.k + (dt / WELL.time) * 0.6); else { o.k = Math.max(0, o.k - (dt / WELL.time) * 0.6); if (!o.k) o.by = -1; }
    }
    if (o.owner < 0) continue;
    if ((o.t += dt) >= WELL.every) { o.t -= WELL.every; const p = w.player(o.owner), v = Math.round(WELL.pay * Math.min(1.25, p.income)); p.money += v; p.earned += v; w.events.push({ e: 'pay', owner: o.owner, x: o.x, z: o.z, n: v }); }
  }
}
