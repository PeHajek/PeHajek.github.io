// Pravidla umístění budovy. Používá je hostitel (závazně) i klient (barva náhledu).
import { BUILDINGS, ECONOMY, hasTunnel } from './data.js';
import { N, CELL, HALF } from './map.js';

export const WHY = {
  teren: 'Tady je příliš nerovný terén', budova: 'Moc blízko jiné budovy', nalez: 'Moc blízko krystalů', vrt: 'Moc blízko ropného vrtu', daleko: 'Moc daleko od základny',
  nepritel: 'V cestě stojí nepřítel', velitelstvi: 'Nejdřív postav velitelství', needs: 'Chybí potřebná budova', max: 'Tuhle budovu můžeš mít jen jednu', penize: 'Nedostatek peněz', breh: 'Přístav musí stát na břehu moře: kus na souši a kus ve vodě',
};

export function snap(kind, x, z) {
  const s = BUILDINGS[kind].size, lim = (v) => Math.min(N - s - 2, Math.max(2, Math.round((v + HALF) / CELL - s / 2)));
  const i = lim(x), j = lim(z);
  return { i, j, x: (i + s / 2) * CELL - HALF, z: (j + s / 2) * CELL - HALF };
}
// Vzdálenost bodu od okraje čtvercové budovy
export const edge = (b, x, z) => Math.hypot(Math.max(0, Math.abs(x - b.x) - b.def.radius), Math.max(0, Math.abs(z - b.z) - b.def.radius));

// Přístav: část na souši, část na hluboké vodě, ze souše k němu dojede sběrač a do moře z něj vypluje loď.
function onCoast(map, p, size) {
  let sea = 0, land = 0, road = 0, way = 0;
  for (let j = p.j - 2; j < p.j + size + 2; j++) for (let i = p.i - 2; i < p.i + size + 2; i++) {
    const k = j * N + i, out = Math.max(p.i - i, i - p.i - size + 1, p.j - j, j - p.j - size + 1);
    if (out <= 0) { if (!map.seaBase[k]) sea++; else if (!map.base[k]) land++; else if (map.high[k]) return false; } else if (out === 1 && !map.base[k]) road++; else if (out === 2 && !map.seaBase[k]) way++;
  }
  return sea >= 9 && land >= 6 && road >= 3 && way >= 6;
}

// ctx: { map, buildings, units, deposits, owner, foe(jednotka) => bool }. Vrací { ok, why, x, z, i, j }.
export function checkPlace(ctx, kind, x, z) {
  const def = BUILDINGS[kind], p = snap(kind, x, z), r = def.radius, no = (why) => ({ ok: false, why, ...p });
  if (def.only && def.only !== ctx.faction) return no('needs');
  let lo = Infinity, hi = -Infinity;
  if (def.coast) { if (!onCoast(ctx.map, p, def.size)) return no('breh'); lo = hi = 0; } else for (let j = p.j; j < p.j + def.size; j++) for (let i = p.i; i < p.i + def.size; i++) {
    if (ctx.map.base[j * N + i]) return no('teren');
    const h = ctx.map.heightAt((i + 0.5) * CELL - HALF, (j + 0.5) * CELL - HALF); lo = Math.min(lo, h); hi = Math.max(hi, h);
  }
  if (hi - lo > 2.4) return no('teren');
  let near = false, hq = false, needs = !def.needs, same = 0;
  for (const b of ctx.buildings) {
    if (b.gone) continue;
    const gx = Math.abs(b.x - p.x) - b.def.radius - r, gz = Math.abs(b.z - p.z) - b.def.radius - r;
    if (gx < CELL - 0.01 && gz < CELL - 0.01) return no('budova');
    if (b.owner !== ctx.owner) continue; if (b.kind === kind) same++;
    if (Math.max(gx, gz) <= ECONOMY.reach + (def.coast ? 8 : 0)) near = true;
    if (b.prog >= 1) { if (b.kind === 'velitelstvi') hq = true; if (b.kind === def.needs) needs = true; }
  }
  if (!hq && kind !== 'velitelstvi') return no('velitelstvi');
  if (!needs) return no('needs');
  if (def.max && same >= def.max) return no('max');
  let ore = false;
  for (const d of ctx.deposits) {
    const q = Math.hypot(Math.max(0, Math.abs(d.x - p.x) - r), Math.max(0, Math.abs(d.z - p.z) - r));
    if (q < 6.5) return no('nalez');
    if (q < 26 && d.left > 0) ore = true;
  }
  for (const d of ctx.map.wells) if (Math.hypot(Math.max(0, Math.abs(d.x - p.x) - r), Math.max(0, Math.abs(d.z - p.z) - r)) < 4.5) return no('vrt'); // ať se k němu pěšáci dostanou
  for (const u of ctx.units) {
    if (u.gone || u.def.air) continue;
    const q = Math.max(Math.abs(u.x - p.x), Math.abs(u.z - p.z)) - r;
    if (q < 1 && ctx.foe(u)) return no('nepritel');
    // Zpracovnu lze postavit i daleko od základny, když naleziště drží vlastní bojová jednotka.
    if (kind === 'zpracovna' && ore && u.owner === ctx.owner && u.def.damage && !u.def.sea && q < 20) near = true;
    // Věž s tunelem jde postavit všude, kde stojí vlastní bojová jednotka.
    if (hasTunnel(ctx.faction, kind) && u.owner === ctx.owner && u.def.damage && !u.def.sea && q < 14) near = true;
  }
  return near ? { ok: true, why: '', ...p } : no('daleko');
}
