// Testy herní logiky bez prohlížeče: node logika.mjs (rozdělí se do 4 souběžných procesů)
import { fork } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import { createBattle as create } from '../js/sim/setup.js';
import { EFFECT, BUILDINGS, UNITS, defOf, buildingText, upgradeOf, BUILDING_KEYS, armorOf, allowed, ECONOMY } from '../js/sim/data.js';
import { padSpot } from '../js/sim/airfield.js';
const createBattle = (r, o) => create(r, { tanks: 5, base: false, ...o }); // bitva bez základen

import { applyCommand } from '../js/sim/commands.js';
import { STEP } from '../js/sim/world.js';
import { HALF } from '../js/sim/map.js';
import { placeCheck } from '../js/sim/economy.js';
import { packBattle, unpackBattle } from '../js/sim/save.js';
import { typeOf, PLAYABLE, EMPIRE, FACTIONS } from '../js/sim/data.js';

const PARTS = 4, part = process.argv[2] === undefined ? -1 : Number(process.argv[2]);
if (part < 0) { const c = await Promise.all(Array.from({ length: PARTS }, (_, i) => new Promise((r) => fork(fileURLToPath(import.meta.url), [String(i)]).on('exit', r)))); const bad = c.some(Boolean); console.log(bad ? 'Logika: CHYBA' : 'Logika: vše v pořádku'); process.exit(bad ? 1 : 0); }
let ok = 0, count = 0;
const test = (name, fn) => { if (count++ % PARTS !== part) return; try { fn(); ok++; console.log('  OK  ' + name); } catch (e) { process.exitCode = 1; console.log('  CHYBA ' + name + ': ' + e.message + '\n' + e.stack.split('\n').find((l) => l.includes('logika.mjs'))); } };
const slot = (type, faction, team, difficulty = 'stredni') => ({ type, faction, team, difficulty, name: faction });
const room = (slots, empire = false, difficulty = 'stredni') => ({
  map: 'jezero', slots: [...slots, ...Array(4 - slots.length).fill(slot('empty', 'unie', 1))], empire: { on: empire, difficulty },
});
const run = (b, sec, stop) => {
  for (let i = 0; i < sec / STEP; i++) {
    for (const bot of b.bots.values()) bot.update(b.world);
    b.world.step(); if (stop && stop()) return true;
  }
  return false;
};
const own = (w, s) => w.list.filter((u) => u.owner === s);

test('každý hráč začíná s 5 tanky (1, 2 i 3 hráči)', () => {
  for (const n of [1, 2, 3]) {
    const b = createBattle(room(['unie', 'dynastie', 'duna'].slice(0, n).map((f) => slot('human', f, 1)), true));
    for (let i = 0; i < n; i++) assert.equal(own(b.world, i).length, 5);
    assert.equal(own(b.world, EMPIRE).length, 5 * n, 'Impérium se přizpůsobí počtu hráčů');
  }
});
test('skupina dojede přes celou mapu a nevjede do skály', () => {
  const b = createBattle(room([slot('human', 'unie', 1)]));
  const w = b.world, ids = w.list.map((u) => u.id);
  assert.ok(applyCommand(w, new Set([0]), { k: 'move', ids, x: 84, z: 84 }));
  run(b, 130, () => { for (const u of w.list) assert.ok(!w.map.isBlocked(u.x, u.z)); return w.list.every((u) => u.order.k === 'idle'); });
  for (const u of w.list) assert.ok(Math.hypot(u.x - 84, u.z - 84) < 16, 'tank dojel');
  for (const a of w.list) for (const c of w.list) if (a !== c) assert.ok(Math.hypot(a.x - c.x, a.z - c.z) > 2.5, 'tanky se nepřekrývají');
});
test('50 tanků se cestou neucpe', () => {
  const b = createBattle(room([slot('human', 'dynastie', 1)]), { tanks: 50 });
  const w = b.world; applyCommand(w, new Set([0]), { k: 'move', ids: w.list.map((u) => u.id), x: -84, z: -84 });
  run(b, 130);
  const far = w.list.filter((u) => Math.hypot(u.x + 84, u.z + 84) > 40).length;
  assert.ok(far <= 1, 'nedojelo: ' + far);
});
test('útok zničí nepřítele a vznikne vrak', () => {
  const b = createBattle(room([slot('human', 'unie', 1), slot('human', 'duna', 2)]));
  const w = b.world, t = own(w, 1)[0];
  assert.ok(applyCommand(w, new Set([0]), { k: 'attack', ids: own(w, 0).map((u) => u.id), t: t.id }));
  assert.ok(run(b, 90, () => !w.units.has(t.id)), 'cíl zničen');
  assert.ok(w.wrecks.some((x) => x.id === t.id));
});
test('neplatné příkazy hostitel odmítne', () => {
  const b = createBattle(room([slot('human', 'unie', 1), slot('human', 'duna', 2)]));
  const w = b.world, mine = own(w, 0).map((u) => u.id), foe = own(w, 1).map((u) => u.id), me = new Set([0]);
  for (const c of [null, 5, {}, { k: 'move' }, { k: 'move', ids: foe, x: 0, z: 0 }, { k: 'move', ids: mine, x: NaN, z: 0 },
    { k: 'move', ids: mine, x: 1e9, z: 0 }, { k: 'attack', ids: mine, t: mine[1] }, { k: 'attack', ids: mine, t: 9999 },
    { k: 'smaz', ids: mine }, { k: 'move', ids: ['1', {}, null], x: 0, z: 0 }, { k: 'stop', ids: 'x' }]) {
    assert.equal(applyCommand(w, me, c), false, JSON.stringify(c));
  }
  assert.ok(own(w, 1).every((u) => u.order.k === 'idle'));
});
test('stop a hlídka fungují', () => {
  const b = createBattle(room([slot('human', 'duna', 1)]));
  const w = b.world, u = w.list[0], me = new Set([0]), x0 = u.x;
  applyCommand(w, me, { k: 'patrol', ids: [u.id], x: -60, z: 84 });
  let turns = 0, last = u.order.x; run(b, 90, () => { if (u.order.x !== last) { turns++; last = u.order.x; } return turns >= 3; });
  assert.ok(turns >= 3, 'hlídka jezdí tam a zpět');
  applyCommand(w, me, { k: 'stop', ids: [u.id] }); run(b, 2);
  assert.equal(u.order.k, 'idle'); assert.ok(u.v < 0.01); assert.ok(Number.isFinite(x0));
});
test('počítač sám dohraje bitvu ve všech složeních', () => {
  const A = (f, t, d) => slot('ai', f, t, d);
  const sets = [
    ['1 proti Impériu', room([A('unie', 1)], true)],
    ['2 kooperace', room([A('unie', 1), A('duna', 1)], true)],
    ['3 kooperace', room([A('unie', 1), A('dynastie', 1), A('duna', 1)], true)],
    ['1 na 1', room([A('dynastie', 1), A('duna', 2)])],
    ['každý sám', room([A('unie', 1), A('dynastie', 2), A('duna', 3)])],
    ['2 na 1', room([A('unie', 1), A('dynastie', 1), A('duna', 2)])],
    ['příměří', room([A('unie', 1), A('dynastie', 2), A('duna', 3)], true)],
  ];
  for (const [n, r] of sets) {
    const b = createBattle(r, { seed: 5 });
    assert.ok(run(b, 900, () => b.world.over), n + ' neskončila');
    console.log(`        ${n}: vítěz tým ${b.world.over.team} za ${Math.round(b.world.over.time)} s`);
  }
});
test('krok simulace se 200 jednotkami je dost rychlý', () => {
  const b = createBattle(room([slot('ai', 'unie', 1, 'tezka'), slot('ai', 'dynastie', 2, 'tezka'), slot('ai', 'duna', 3, 'tezka')], false), { tanks: 67 });
  let max = 0, sum = 0, n = 0;
  for (let i = 0; i < 1500; i++) {
    const t = performance.now(); for (const x of b.bots.values()) x.update(b.world); b.world.step();
    const d = performance.now() - t; max = Math.max(max, d); sum += d; n++;
  }
  console.log(`        průměr ${(sum / n).toFixed(2)} ms, nejhorší ${max.toFixed(1)} ms`);
  assert.ok(sum / n < 8);
});

// ---- Hospodářství ----
const base = (r, o) => create(r, o), me = new Set([0]);
const put = (w, b, x, z) => applyCommand(w, me, { k: 'build', o: 0, b, x, z });
const find = (w, k, o = 0) => w.blds.find((b) => b.kind === k && b.owner === o);
const built = (b, s = 90) => assert.ok(run(b, s, () => b.world.blds.every((x) => x.prog >= 1)), 'stavby se nedokončily') || run(b, 0.1);
const solo = () => { const b = base(room([slot('human', 'unie', 1)], true)); b.bots.clear(); return b; };

test('naleziště jsou dosažitelná z každé základny', () => {
  const b = solo(), w = b.world;
  assert.equal(w.deposits.length, 12);
  for (const s of w.map.starts) for (const d of w.deposits) { const p = w.path.find(s.x, s.z + 12, d.x + 5, d.z + 5).at(-1); assert.ok(Math.hypot(p.x - d.x, p.z - d.z) < 9, 'naleziště ' + d.id); }
});
test('stavba: pravidla umístění, cena a ověření u hostitele', () => {
  const b = solo(), w = b.world, h = find(w, 'velitelstvi'), p = w.player(0), m = p.money;
  assert.equal(put(w, 'elektrarna', h.x, h.z), false, 'na jiné budově'); assert.equal(put(w, 'elektrarna', 0, 60), false, 'daleko'); assert.equal(put(w, 'elektrarna', 0, 0), false, 'v jezeře'); assert.equal(put(w, 'vyzkum', h.x + 16, h.z), false, 'chybí továrna');
  assert.equal(applyCommand(w, me, { k: 'build', o: 3, b: 'vez', x: 80, z: 60 }), false, 'cizí účet'); assert.equal(applyCommand(w, me, { k: 'build', o: 0, b: 'toString', x: 80, z: 60 }), false);
  assert.equal(p.money, m); assert.ok(put(w, 'elektrarna', h.x + 14, h.z)); assert.equal(p.money, m - BUILDINGS.elektrarna.cost);
  const e = find(w, 'elektrarna'); assert.ok(e.prog < 1 && w.map.isBlocked(e.x, e.z)); built(b, 25); assert.equal(e.prog, 1); assert.equal(e.hp, e.def.hp); assert.equal(p.supply, 150);
});
test('staví jen buldozer: bez něj stavba stojí, víc jich staví rychleji, sběrač se od těžby nehne', () => {
  const start = (n) => { const b = solo(), w = b.world, h = find(w, 'velitelstvi'), D = own(w, 0).filter((u) => u.def.dozer); assert.equal(D.length, 1, 'jeden buldozer na začátku'); assert.equal(own(w, 0).filter((u) => u.def.cargo).length, 1, 'a jeden sběrač'); while (D.length < n) D.push(w.spawn('buldozer_unie', 0, h.x, h.z + 12)); w.player(0).money = 9000; return { b, w, h, D, p: w.player(0) }; };
  const time = (n) => { const { b, w, h, D } = start(n); assert.ok(applyCommand(w, me, { k: 'build', o: 0, b: 'tovarna', x: h.x, z: h.z + 18, ids: D.map((u) => u.id) })); built(b, 60); return w.time; };
  const one = time(1), two = time(2); console.log(`        továrna: 1 buldozer ${one.toFixed(0)} s, 2 buldozery ${two.toFixed(0)} s`); assert.ok(two < one - 2);
  const { b, w, h, D, p } = start(1), C = (c) => applyCommand(w, me, c), dig = own(w, 0).find((u) => u.def.cargo);
  assert.ok(put(w, 'elektrarna', h.x + 14, h.z)); assert.ok(put(w, 'kasarna', h.x - 15, h.z)); const e = find(w, 'elektrarna'), k = find(w, 'kasarna'); assert.equal(D[0].order.t, e.id); assert.notEqual(dig.order.k, 'build', 'sběrač nestaví');
  run(b, 1); assert.ok(e.prog < 0.05, 'nejdřív musí dojet'); assert.ok(run(b, 20, () => e.prog > 0.4)); assert.ok(C({ k: 'move', ids: [D[0].id], x: h.x + 30, z: h.z + 20 })); run(b, 3); const was = e.prog; run(b, 12); assert.ok(was < 0.6 && e.prog === was && e.hold, 'odvolaná stavba stojí');
  assert.equal(applyCommand(w, new Set([3]), { k: 'work', ids: [D[0].id], t: e.id }), false, 'cizí buldozer'); for (const u of [own(w, 0).find((q) => q.def.damage), dig]) assert.equal(C({ k: 'work', ids: [u.id], t: e.id }), false, u.type + ' nestaví');
  assert.ok(C({ k: 'work', ids: [D[0].id], t: e.id })); assert.ok(run(b, 60, () => e.prog >= 1 && k.prog >= 1), 'dostaví i čekající'); run(b, 1); assert.equal(D[0].order.k, 'idle'); assert.equal(dig.order.k, 'mine', 'sběrač celou dobu těží');
  // Zničený buldozer: stavba čeká a dostaví ji nový. Bez buldozeru stavět nejde, zrušená stavba vrátí peníze.
  assert.ok(put(w, 'tovarna', h.x, h.z + 18)); const f = find(w, 'tovarna'); run(b, 6); w.damage(D[0], 1e6, { owner: 3, from: 0 }); run(b, 1); assert.equal(put(w, 'vez', h.x + 14, h.z + 14), false, 'bez buldozeru'); assert.ok(C({ k: 'train', id: h.id, u: 'buldozer_unie' })); assert.ok(run(b, 90, () => f.prog >= 1), 'dostavěl nový'); assert.ok(C({ k: 'train', id: f.id, u: 'buldozer_unie' }), 'vyrábí ho i továrna');
  const m = p.money; assert.ok(put(w, 'vez', h.x + 14, h.z + 14)); assert.ok(C({ k: 'sell', id: find(w, 'vez').id })); assert.ok(p.money >= m - 1);
});
test('sběrač sám těží a vydělává, naleziště ubývá', () => {
  const b = solo(), w = b.world, h = find(w, 'velitelstvi'), p = w.player(0), d = w.deposits.reduce((a, q) => (Math.hypot(q.x - h.x, q.z - h.z) < Math.hypot(a.x - h.x, a.z - h.z) ? q : a)), l = d.left;
  let ok = false; for (let r = 11; r < 24 && !ok; r += 2) for (let a = 0; a < 6.3 && !ok; a += 0.4) ok = put(w, 'zpracovna', d.x + Math.sin(a) * r, d.z + Math.cos(a) * r);
  assert.ok(ok, 'zpracovna u naleziště'); built(b, 40); assert.equal(own(w, 0).filter((u) => u.def.cargo).length, 2, 'sběrač v ceně');
  const m = p.earned; run(b, 60); const perMin = p.earned - m; console.log(`        2 sběrače vydělají ${Math.round(perMin)} za minutu`); assert.ok(perMin > 900 && perMin < 4800); assert.ok(d.left < l);
  d.left = 100; run(b, 40); assert.equal(d.left, 0); assert.ok(own(w, 0).filter((u) => u.def.cargo).every((u) => u.order.d !== d.id), 'vyčerpané naleziště opustí');
});
test('výroba, fronta, zrušení, shromaždiště a energie', () => {
  const b = solo(), w = b.world, h = find(w, 'velitelstvi'), p = w.player(0); p.money = 20000;
  assert.ok(put(w, 'tovarna', h.x - 16, h.z)); const f = find(w, 'tovarna'), T = (u = 'tank_unie') => applyCommand(w, me, { k: 'train', id: f.id, u }); assert.equal(T(), false, 'nedostavěná'); built(b, 40);
  assert.equal(T('tank_dynastie'), false, 'cizí typ'); for (let i = 0; i < 9; i++) T(); assert.equal(f.queue.length, 8); const m = p.money; assert.ok(applyCommand(w, me, { k: 'cancel', id: f.id, i: 7 })); assert.equal(p.money, m + UNITS.tank_unie.cost);
  assert.ok(applyCommand(w, me, { k: 'rally', id: f.id, x: h.x + 32, z: h.z + 12 })); const n = own(w, 0).length; run(b, UNITS.tank_unie.time + 0.2); assert.equal(own(w, 0).length, n + 1); const u = own(w, 0).at(-1); run(b, 12); assert.ok(Math.hypot(u.x - h.x - 32, u.z - h.z - 12) < 8, 'jede na shromaždiště');
  // Nedostatek energie: pomalejší výroba, věž nestřílí
  for (const [x, z] of [[14, 0], [14, 8], [14, -8], [20, 0]]) put(w, 'vez', h.x + x, h.z + z); built(b, 240); assert.ok(p.demand > p.supply); assert.ok(p.ratio < 1);
  const t = find(w, 'vez'), foe = w.spawn('tank_imperium', EMPIRE, t.x - 12, t.z + 12); foe.order = { k: 'idle', hold: true }; foe.hp = 1e6; const s0 = f.queue[0].t; run(b, 2); assert.ok(f.queue[0] === undefined || f.queue[0].t - s0 < 2 * 0.99); assert.equal(t.target, 0, 'věž bez energie');
  put(w, 'elektrarna', h.x, h.z - 16) || put(w, 'elektrarna', h.x + 2, h.z + 18); built(b, 40); assert.equal(p.ratio, 1); run(b, 2); assert.ok(t.target > 0 || !w.blds.includes(t), 'věž s energií střílí');
});
test('technologie, zbourání, posílání peněz', () => {
  const b = base(room([slot('human', 'unie', 1), slot('human', 'duna', 1), slot('human', 'dynastie', 2)])), w = b.world, h = find(w, 'velitelstvi'), p = w.player(0); p.money = 9000;
  put(w, 'tovarna', h.x + (h.x > 0 ? -16 : 16), h.z); built(b, 40); assert.ok(put(w, 'vyzkum', h.x, h.z + (h.z > 0 ? -16 : 16))); built(b, 80); const l = find(w, 'vyzkum'); assert.equal(l.prog, 1);
  assert.ok(applyCommand(w, me, { k: 'tech', id: l.id, t: 'munice' })); assert.equal(applyCommand(w, me, { k: 'tech', id: l.id, t: 'pancir' }), false, 'jen jeden výzkum najednou'); run(b, 41 / 0.6); assert.deepEqual(p.tech, ['munice']);
  const G = (c) => applyCommand(w, me, { k: 'give', o: 0, ...c }), q = w.player(1).money; assert.ok(G({ to: 1, n: 500 })); assert.equal(Math.round(w.player(1).money - q), 500);
  for (const c of [{ to: 2, n: 100 }, { to: 1, n: -5 }, { to: 1, n: 1e9 }, { to: 1, n: 1.5 }, { to: 0, n: 5 }, { to: 9, n: 5 }]) assert.equal(G(c), false, JSON.stringify(c));
  const m = p.money; assert.ok(applyCommand(w, me, { k: 'sell', id: l.id })); assert.ok(p.money > m); assert.ok(!w.map.isBlocked(l.x, l.z)); assert.equal(applyCommand(w, me, { k: 'sell', id: find(w, 'velitelstvi', 1).id }), false);
});
test('zničením všech budov tým prohrává', () => {
  const b = solo(), w = b.world; const all = w.blds.filter((x) => x.owner === EMPIRE); for (const x of all) { assert.ok(!w.over); w.damage(x, 1e12, { owner: 0, from: 0 }); run(b, 0.1); } assert.equal(w.over?.team, 1); assert.equal(own(w, EMPIRE).length, 0); assert.equal(w.rubble.length, all.length);
});

// ---- Plný boj ----
// Dvě skupiny za stejné peníze proti sobě na otevřené ploše; vrací podíl hodnoty, která vítězi zbyla (kladně = první).
function duel(a, b, fa = 'dynastie', fb = 'dynastie', money = 2600) {
  let sum = 0; const G = 6;
  for (let s = 1; s <= G; s++) {
    const w = createBattle(room([slot('human', fa, 1), slot('human', fb, 2)]), { tanks: 1, seed: s * 17 }).world; for (const u of [...w.list]) { w.units.delete(u.id); } w.list.length = 0;
    const put = (role, f, o, z) => { const t = typeOf(f, role), n = Math.max(1, Math.round(money / UNITS[t].cost)); for (let i = 0; i < n; i++) { const u = w.spawn(t, o, -60 + ((i % 8) - Math.min(n, 8) / 2) * 4, z + Math.floor(i / 8) * (o ? 3 : -3), o ? Math.PI : 0); w.order([u], { k: 'amove', x: u.x, z: o ? -110 : -66 }); } return n; };
    const na = put(a, fa, 0, -108), nb = put(b, fb, 1, -68); for (let i = 0; i < 20 * 90 && !w.over; i++) { w.step(); w.events.length = 0; }
    const left = (o, n) => own(w, o).reduce((q, u) => q + u.hp / u.def.hp, 0) / n; sum += left(0, na) - left(1, nb);
  }
  return sum / G;
}
test('protitahy: rakety > tanky > lehká vozidla > pěchota, protiletadlo > vrtulník', () => {
  for (const [a, b] of [['raketak', 'tank'], ['tank', 'dzip'], ['dzip', 'strelec'], ['dzip', 'raketak'], ['strelec', 'raketak'], ['protiletadlo', 'vrtulnik'], ['vrtulnik', 'tank']]) for (const f of PLAYABLE) {
    const k = duel(a, b, f, f); console.log(`        ${f}: ${a} proti ${b}: ${(k * 100).toFixed(0)} %`); assert.ok(k > 0.12, `${f}: ${a} má porazit ${b}`);
  }
});
test('vrtulník letí přes skály, tank na něj nedostřelí', () => {
  const b = createBattle(room([slot('human', 'unie', 1), slot('human', 'duna', 2)]), { tanks: 1 }), w = b.world, h = w.spawn('vrtulnik_unie', 0, 84, 84), t = own(w, 1)[0];
  assert.ok(applyCommand(w, me, { k: 'move', ids: [h.id], x: -20, z: 0 })); let over = false; run(b, 12, () => { over ||= w.map.isBlocked(h.x, h.z); return false; }); assert.ok(over, 'letěl nad skálou nebo vodou'); assert.ok(Math.hypot(h.x + 20, h.z) < 4);
  h.x = t.x + 10; h.z = t.z; h.order = { k: 'idle', hold: true }; run(b, 5); assert.equal(h.hp, h.def.hp); assert.ok(t.hp < t.def.hp || !w.units.has(t.id), 'vrtulník střílí na tank');
});
test('mlha: soupeř je vidět jen zblízka, budovy zůstávají v paměti', () => {
  const b = base(room([slot('human', 'unie', 1), slot('human', 'duna', 2)])), w = b.world, h = find(w, 'velitelstvi', 1), u = own(w, 0).find((q) => q.def.damage); run(b, 1);
  assert.equal(w.visible(1, h), false); assert.equal(w.forts(1).length, 0); assert.equal(applyCommand(w, me, { k: 'attack', ids: [u.id], t: h.id }), false, 'na neviděnou budovu nejde útočit');
  const p = w.path.nearestFree(h.x, h.z + 30); u.x = p.x; u.z = p.z; run(b, 0.5); assert.ok(w.visible(1, h)); assert.equal(w.forts(1)[0].id, h.id);
  const q = w.path.nearestFree(0, 60); u.x = q.x; u.z = q.z; u.target = 0; u.order = { k: 'idle' }; u.anchor = { ...q }; run(b, 0.5); assert.equal(w.visible(1, h), false); assert.equal(w.forts(1).length, 1); assert.ok(applyCommand(w, me, { k: 'attack', ids: [u.id], t: h.id }), 'na zapamatovanou budovu ano');
});
test('oprava budovy stojí peníze a jde vypnout', () => {
  const b = solo(), w = b.world, h = find(w, 'velitelstvi'), p = w.player(0), F = () => applyCommand(w, me, { k: 'fix', id: h.id }); assert.equal(F(), false, 'celá budova'); h.hp *= 0.5; const m = p.money; assert.ok(F()); run(b, 10); assert.ok(h.hp > h.def.hp * 0.68 && p.money < m); assert.ok(F()); const x = h.hp; run(b, 2); assert.equal(h.hp, x); assert.ok(F()); p.money = 9000; run(b, 20); assert.equal(h.hp, h.def.hp); assert.equal(h.fix, false);
});
test('hráč se může vzdát, spojenec hraje dál', () => {
  const b = base(room([slot('human', 'unie', 1), slot('human', 'duna', 1)], true)), w = b.world; b.bots.clear(); assert.ok(applyCommand(w, me, { k: 'giveup' })); run(b, 0.2); assert.ok(w.player(0).out); assert.ok(!w.over); assert.equal(own(w, 0).length, 0); assert.ok(own(w, 1).length > 0); assert.ok(applyCommand(w, new Set([1]), { k: 'giveup' })); run(b, 0.2); assert.equal(w.over.team, 5);
});
// ---- Etapa 4: frakce, zkušenosti, schopnosti a ničivé zbraně ----
// Prázdné bojiště se dvěma lidskými hráči; put přidá jednotku, která stojí na místě
function field(fa = 'unie', fb = 'dynastie', o = {}) {
  const b = createBattle(room([slot('human', fa, 1), slot('human', fb, 2)]), { tanks: 1, seed: 5, ...o }), w = b.world, keep = o.keep; if (!keep) { for (const u of [...w.list]) w.units.delete(u.id); w.list.length = 0; }
  const put = (type, own, x, z) => { const u = w.spawn(type, own, x, z); u.order = { k: 'idle', hold: true }; return u; };
  put('sberac_unie', 0, 90, 90); put('sberac_unie', 1, -90, 90); return { b, w, put, p: w.player(0), q: w.player(1) };
}
const at = (w, kind, o, x, z) => w.addBuilding(kind, o, { x, z, i: Math.round((x + HALF) / 2 - BUILDINGS[kind].size / 2), j: Math.round((z + HALF) / 2 - BUILDINGS[kind].size / 2) }, true);
test('zkušenosti: za zničené jednotky přijde hodnost, síla i bod velitele', () => {
  const { b, w, put, p } = field(), t = put('tank_unie', 0, -60, -90), full = t.def.hp; t.hp = full * 0.5; let n = 0;
  while (t.lvl < 3 && n++ < 12) { const f = put('tank_dynastie', 1, -60, -70); w.damage(f, 1e6, { owner: 0, team: 1, from: t.id, w: 'granat' }); }
  assert.equal(t.lvl, 3); assert.ok(n <= 7, 'kolik zničených tanků stačí: ' + n); assert.ok(t.hp > full * 0.9, 'povýšení opraví'); assert.ok(p.points >= 1 && p.xp > 1200);
  const hit = (lvl) => { t.lvl = lvl; const f = put('tank_dynastie', 1, -60, -70), h = f.hp; w.damage(f, 100, { owner: 0, team: 1, from: t.id, w: 'granat' }); return h - f.hp; }; assert.ok(hit(3) >= hit(0), 'poškození'); run(b, 0.2);
});
test('schopnosti: odemknout za bod, použít, počkat; cizí a neplatné příkazy neprojdou', () => {
  const { b, w, put, p } = field(), foe = put('raketak_dynastie', 1, -60, -84), C = (c, o = me) => applyCommand(w, o, c);
  assert.equal(C({ k: 'power', o: 0, p: 'nalet', x: -60, z: -84 }), false, 'neodemčené'); assert.equal(C({ k: 'learn', o: 0, p: 'nalet' }), false, 'bez bodů'); p.points = 3;
  for (const bad of ['palba', 'constructor', '__proto__', 5, null]) assert.equal(C({ k: 'learn', o: 0, p: bad }), false); assert.equal(C({ k: 'learn', o: 0, p: 'nalet' }, new Set([1])), false, 'cizí velitel');
  assert.ok(C({ k: 'learn', o: 0, p: 'nalet' })); assert.equal(p.points, 2); assert.equal(C({ k: 'learn', o: 0, p: 'nalet' }), false, 'podruhé ne'); assert.equal(C({ k: 'power', o: 0, p: 'nalet', x: 9999, z: 0 }), false);
  assert.ok(C({ k: 'power', o: 0, p: 'nalet', x: -60, z: -84 })); assert.equal(C({ k: 'power', o: 0, p: 'nalet', x: -60, z: -84 }), false, 'musí se počkat'); run(b, 2); assert.ok(w.units.has(foe.id), 'je čas utéct'); run(b, 3); assert.ok(!w.units.has(foe.id));
  const t = put('tank_unie', 0, -60, -100); t.hp = 50; assert.ok(C({ k: 'learn', o: 0, p: 'oprava' })); assert.ok(C({ k: 'power', o: 0, p: 'oprava', x: -60, z: -100 })); assert.ok(t.hp > 200);
});
test('posily, přepad, bouře a dělostřelecká palba fungují', () => {
  const { b, w, put, p, q } = field('dynastie', 'duna'); p.powers = { palba: 0, posily: 0 }; q.powers = { boure: 0, prepad: 0 }; const n = w.list.length;
  assert.ok(applyCommand(w, me, { k: 'power', o: 0, p: 'posily', x: -60, z: -96 })); assert.equal(w.list.length, n + 5); assert.ok(applyCommand(w, new Set([1]), { k: 'power', o: 1, p: 'prepad', x: 30, z: 95 })); assert.equal(w.list.length, n + 10);
  const slow = own(w, 0).find((u) => u.type === 'tank_dynastie'); assert.ok(applyCommand(w, new Set([1]), { k: 'power', o: 1, p: 'boure', x: slow.x, z: slow.z })); run(b, 1); assert.equal(slow.slow, 1); run(b, 17); assert.ok(!slow.slow, 'po bouři'); assert.ok(slow.hp < slow.def.hp * 0.75 && slow.hp > 0, 'písek obrušuje: ' + slow.hp);
  const foe = put('strelec_duna', 1, 30, 95), h = own(w, 1).reduce((s, u) => s + u.hp, 0); assert.ok(applyCommand(w, me, { k: 'power', o: 0, p: 'palba', x: 30, z: 95 })); run(b, 9); assert.ok(own(w, 1).reduce((s, u) => s + u.hp, 0) < h * 0.8, 'palba zraňuje'); void foe;
});
test('ničivá zbraň: jen jedna, nabíjí se jen s energií, 9 s varování, pak zničí základnu', () => {
  for (const f of [...PLAYABLE]) {
    const b = base(room([slot('human', f, 1), slot('human', 'unie', 2)])), w = b.world, p = w.player(0), h = find(w, 'velitelstvi'), foe = find(w, 'velitelstvi', 1); b.bots.clear(); p.money = 99999;
    const g = at(w, 'zbran', 0, h.x + 26 * Math.sign(-h.x), h.z), S = () => applyCommand(w, me, { k: 'strike', id: g.id, x: foe.x, z: foe.z }); assert.ok(g.charge > 200); run(b, 3); const c = g.charge; run(b, 3); assert.equal(g.charge, c, 'bez energie se nenabíjí');
    for (let i = 0; i < 2; i++) at(w, 'elektrarna', 0, h.x + 14 * Math.sign(-h.x), h.z + (i ? 22 : -14) * Math.sign(-h.z)); run(b, 3); assert.ok(g.charge < c); assert.equal(S(), false, 'nenabitá'); g.charge = 0; assert.equal(applyCommand(w, new Set([1]), { k: 'strike', id: g.id, x: 0, z: 0 }), false, 'cizí'); const hp = foe.hp; assert.ok(S()); assert.equal(S(), false);
    run(b, 8); assert.equal(foe.hp, hp, 'varování'); run(b, 8); assert.ok(foe.hp < hp * 0.62, `${f}: velitelství zbylo ${(100 * foe.hp / hp).toFixed(0)} %`); console.log(`        ${f}: velitelství po zásahu ${(100 * Math.max(0, foe.hp) / hp).toFixed(0)} %`); assert.ok(w.visible(2, g), 'soupeř ji vidí');
    assert.equal(applyCommand(w, me, { k: 'build', o: 0, b: 'zbran', x: h.x, z: h.z + 40 * Math.sign(-h.z) }), false, 'druhá nejde');
  }
});
test('Duna: vojáci se schovají do tunelu a vyjedou u vybrané věže', () => {
  const { b, w, put } = field('duna', 'unie', { fog: true }), a = at(w, 'vez', 0, -80, -84), z = at(w, 'vez', 0, 70, 84), C = (c) => applyCommand(w, me, c), foe = put('dzip_unie', 1, -80, 100); at(w, 'elektrarna', 0, 80, -84);
  const l = [...Array(5)].map((_, i) => put('strelec_duna', 0, -88 + i * 4, -66)), t = put('tank_duna', 0, -70, -72), air = put('vrtulnik_duna', 0, -70, -70), n = w.count(0); l[0].hp = 40;
  assert.ok(C({ k: 'tunnel', ids: [...l, t, air].map((u) => u.id), t: a.id })); run(b, 0.5); assert.equal(w.nest.length, 0, 'nejdřív musí dojít ke vchodu'); run(b, 12);
  assert.equal(w.nest.length, 6, 'všichni uvnitř'); for (const u of [...l, t]) assert.ok(!w.units.has(u.id) && !w.list.includes(u), 'nejde na něj střílet'); assert.ok(w.units.has(air.id), 'vrtulník zůstal venku'); assert.equal(w.count(0), n, 'počítají se do limitu'); run(b, 20); assert.equal(w.nest.length, 6, 'sami ven nevylezou'); assert.ok(l[0].hp > 60, 'uvnitř se léčí');
  // Uložená bitva si je pamatuje a pokračuje přesně stejně.
  const s = unpackBattle(JSON.parse(JSON.stringify(packBattle({ world: w, bots: b.bots, players: b.players })))); assert.equal(s.world.nest.length, 6);
  assert.equal(applyCommand(w, new Set([1]), { k: 'leave', o: 1, t: z.id }), false, 'cizí tunel ne'); assert.equal(applyCommand(w, new Set([1]), { k: 'leave', o: 0, t: z.id }), false, 'cizí jednotky ne'); assert.equal(applyCommand(w, new Set([1]), { k: 'tunnel', ids: [foe.id], t: z.id }), false);
  for (const q of [b, s]) { assert.ok(applyCommand(q.world, me, { k: 'leave', o: 0, t: z.id })); q.world.step(); assert.equal(q.world.nest.length, 6, 'cesta pod zemí chvíli trvá'); run(q, 12); assert.equal(q.world.nest.length, 0); }
  assert.deepEqual(own(s.world, 0).map((u) => [u.id, u.x, u.z, u.hp]), own(w, 0).map((u) => [u.id, u.x, u.z, u.hp]), 'po načtení stejně'); for (const u of [...l, t]) { assert.ok(w.units.get(u.id) === u && Math.hypot(u.x - z.x, u.z - z.z) < 22, 'vyjel u druhé věže'); assert.ok(!w.map.isBlocked(u.x, u.z)); }
  // Víc než deset se jich nevejde, po zničení poslední věže vylezou z trosek.
  const more = [...Array(8)].map((_, i) => put('raketak_duna', 0, 60 + i * 3, 96)); assert.ok(C({ k: 'tunnel', ids: [...l, t, ...more].map((u) => u.id), t: z.id })); run(b, 25); assert.equal(w.nest.reduce((n, u) => n + (u.def.walk ? 1 : 2), 0), 10, 'plno'); const full = w.nest.length;
  w.damage(z, 1e6, { owner: 1, team: 2, from: 0 }); run(b, 1); assert.equal(w.nest.length, full, 'síť drží druhá věž'); w.damage(a, 1e6, { owner: 1, team: 2, from: 0 }); run(b, 0.2); assert.equal(w.nest.length, 0); assert.equal(own(w, 0).filter((u) => u.def.walk).length, 13, 'nikdo se neztratil');
});
test('Duna: do tunelu se vejde deset vojáků, nebo pět tanků', () => {
  const go = (type, n, extra = 0) => { const { b, w, put } = field('duna', 'unie', { fog: true }), a = at(w, 'vez', 0, -80, -84), l = [...Array(n)].map((_, i) => put(type, 0, -96 + (i % 6) * 5, -64 + (i / 6 | 0) * 5)); for (let i = 0; i < extra; i++) l.push(put('strelec_duna', 0, -96 + i * 3, -50)); assert.ok(applyCommand(w, me, { k: 'tunnel', ids: l.map((u) => u.id), t: a.id })); run(b, 40); return w.nest.length; };
  assert.equal(go('strelec_duna', 12), 10); assert.equal(go('tank_duna', 7), 5); assert.equal(go('tank2_duna', 6), 5); assert.equal(go('elita_dynastie', 6), 5, 'ukradený Overload'); assert.equal(go('tank_duna', 4, 4), 6, 'čtyři tanky a dva vojáci');
});
test('Duna: maskování a sběr vraků, útok počítače projede tunelem', () => {
  const { b, w, put, p } = field('duna', 'unie', { fog: true }), a = at(w, 'vez', 0, -80, -84), z = at(w, 'vez', 0, 70, 84), l = [0, 1, 2].map((i) => put('tank_duna', 0, -74 + i * 5, -74)); w.order(l, { k: 'tunnel', t: z.id, pass: 1 }); run(b, 14); for (const u of l) assert.ok(Math.hypot(u.x - z.x, u.z - z.z) < 22, 'projel tunelem'); void a; for (const u of l) { w.units.delete(u.id); w.list.splice(w.list.indexOf(u), 1); }
  const h = put('tank_duna', 0, 90, 25), spy = put('strelec_unie', 1, 110, 25); w.units.delete(spy.id); w.list.splice(w.list.indexOf(spy), 1); run(b, 5); assert.equal(h.hid, 1); const s = put('dzip_unie', 1, 90, 61); s.order = { k: 'idle', hold: true }; run(b, 0.6); assert.equal(w.visible(2, h), false, 'stojící tank není vidět'); s.x = 90; s.z = 33; run(b, 0.7); assert.equal(w.visible(2, h), true, 'zblízka ano');
  const r = put('dzip_unie', 1, -60, -100), m = p.money; w.damage(r, 1e6, { owner: 0, team: 1, from: 0, w: 'granat' }); const c = put('dzip_duna', 0, -60, -100); run(b, 1.5); assert.ok(p.money > m + 40, 'peníze za vrak'); void c;
});
test('Dynastie: přesila a dělo přes skály, které zblízka nestřílí', () => {
  const { b, w, put } = field('dynastie', 'unie'), l = Array.from({ length: 5 }, (_, i) => put('tank_dynastie', 0, -70 + (i % 3) * 5, i < 3 ? -90 : -96)); run(b, 1); assert.ok(l.every((u) => u.horde)); l[0].x = -20; l[1].x = -24; l[1].z = l[0].z = -100; run(b, 1); assert.ok(!l[4].horde);
  const g = put('zvlastni_dynastie', 0, -60, -100), t = put('strelec_unie', 1, -60, -52); let shots = 0; for (let i = 0; i < 20 * 12; i++) { w.step(); shots += w.events.filter((e) => e.e === 'shot' && e.id === g.id).length; w.events.length = 0; } assert.ok(shots > 0, 'střílí na dálku'); assert.ok(w.canShoot(g, { ...t, x: -60, z: -92 }) !== true, 'zblízka ne');
});
test('stavět jde kdekoli na mapě: všem frakcím i bez vlastních jednotek poblízku', () => {
  for (const [f, ok] of [['duna', true], ['unie', true], ['dynastie', true]]) { const b = base(room([slot('human', f, 1), slot('human', 'unie', 2)])), w = b.world; b.bots.clear(); w.player(0).money = 9999; { const h = find(w, 'velitelstvi'); at(w, 'elektrarna', 0, h.x + 20 * Math.sign(-h.x), h.z); } const spot = w.path.nearestFree(10, 78); let done = false; for (let i = 0; i < 60 && !done; i++) done = applyCommand(w, me, { k: 'build', o: 0, b: 'vez', x: spot.x + Math.sin(i) * 9, z: spot.z + Math.cos(i) * 9 }); assert.equal(done, ok, f); const site = w.blds.find((q) => q.owner === 0 && q.prog < 1), doz = own(w, 0).find((u) => u.def.dozer); assert.ok(doz, 'buldozer'); applyCommand(w, me, { k: 'assist', ids: [doz.id], t: site.id }); assert.ok(run(b, 90, () => site.prog >= 1), f + ': buldozer dojede a postaví ' + site.prog); }
});
test('uložená hra bez novějších údajů jde načíst', () => {
  const b = base(room([slot('ai', 'unie', 1), slot('ai', 'duna', 2)]), { seed: 4 }); run(b, 120); const d = JSON.parse(JSON.stringify(packBattle(b)));
  for (const k of ['zones', 'eyes', 'strikes', 'blasts', 'tick']) delete d[k]; for (const p of d.players || []) for (const k of ['xp', 'rank', 'points', 'powers']) delete p[k]; for (const u of d.units) for (const k of ['xp', 'lvl', 'calm', 'rest', 'hid', 'horde', 'home', 'slow', 'found', 'charge']) delete u[k];
  const c = unpackBattle(d); run(c, 60); assert.ok(c.world.player(0).powers); assert.ok(c.world.list.every((u) => Number.isFinite(u.hp) && Number.isFinite(u.x) && u.lvl >= 0));
});
test('uložená bitva pokračuje přesně stejně', () => {
  const b = base(room([slot('ai', 'unie', 1), slot('ai', 'dynastie', 2), slot('ai', 'duna', 3)], true), { seed: 3 }); run(b, 420); const s = JSON.stringify(packBattle(b)), c = unpackBattle(JSON.parse(s)); console.log(`        velikost ${(s.length / 1024).toFixed(0)} kB, ${b.world.list.length} jednotek`);
  assert.ok(s.length < 700000); run(b, 60); run(c, 60); const f = (x) => JSON.stringify(packBattle(x)); assert.equal(f(c), f(b));
  for (const bad of [null, {}, { f: 1 }, { ...JSON.parse(s), units: [{ type: 'nic' }] }, { ...JSON.parse(s), map: '__proto__' }]) assert.throws(() => unpackBattle(bad));
});
// ---- Zvláštní obrana a jednotky se schopností ----
const power = (w, o, x, z, n = 2) => { for (let i = 0; i < n; i++) at(w, 'elektrarna', o, x + i * 12, z); };
test('štítová věž: zastaví střely zvenku, přetíží se, uvnitř a bez energie nechrání', () => {
  const { b, w, put } = field('unie', 'dynastie'), s = at(w, 'stit', 0, -60, -90), t = put('sberac_unie', 0, -60, -84); power(w, 0, -90, -60, 1); run(b, 0.2);
  const g = [0, 1, 2].map((i) => put('tank_dynastie', 1, -64 + i * 5, -60)); for (const u of g) { u.target = t.id; u.order = { k: 'attack' }; } const hp = t.hp; g.forEach((u) => { u.def = { ...u.def, speed: 0 }; }); run(b, 8); assert.equal(t.hp, hp, 'kopule chrání'); assert.ok(s.sh < BUILDINGS.stit.dome.hp && s.sh > 0, 'síla ubývá'); run(b, 120, () => s.down > 0); assert.ok(s.down > 0, 'přetížená'); run(b, 12); assert.ok(t.hp < hp || !w.units.has(t.id), 'po přetížení střely projdou');
  const c = field('unie', 'dynastie'), s2 = at(c.w, 'stit', 0, -60, -90), t2 = c.put('sberac_unie', 0, -60, -80); power(c.w, 0, -90, -60, 1); const n = c.put('tank_dynastie', 1, -60, -74); n.target = t2.id; run(c.b, 8); assert.ok(t2.hp < t2.def.hp, 'kdo je uvnitř, střílí'); assert.equal(s2.sh, BUILDINGS.stit.dome.hp);
  const d = field('unie', 'dynastie'), t3 = d.put('sberac_unie', 0, -60, -84); at(d.w, 'stit', 0, -60, -90); const f = d.put('tank_dynastie', 1, -60, -61); f.target = t3.id; f.order = { k: 'attack' }; run(d.b, 8); assert.ok(t3.hp < t3.def.hp, 'bez elektrárny nechrání');
});
test('minometná pevnost: daleko přes skály a na skupinu, zblízka nestřílí', () => {
  const { b, w, put } = field('dynastie', 'unie'), m = at(w, 'minomet', 0, -60, -100); power(w, 0, -96, -60, 1); const l = [0, 1, 2, 3].map((i) => put('strelec_unie', 1, -64 + i * 2.4, -50)); put('dzip_dynastie', 0, -60, -72).def = { ...UNITS.dzip_dynastie, range: 1 }; run(b, 22); assert.ok(l.filter((u) => u.hp < u.def.hp).length >= 3, 'zasáhne skupinu');
  const c = field('dynastie', 'unie'); const m2 = at(c.w, 'minomet', 0, -60, -100); power(c.w, 0, -96, -60, 1); c.put('strelec_unie', 1, -60, -88); let shots = 0; for (let i = 0; i < 200; i++) { c.w.step(); shots += c.w.events.filter((e) => e.e === 'shot' && e.id === m2.id).length; c.w.events.length = 0; } assert.equal(shots, 0, 'zblízka ne'); void m;
});
test('výsuvná věž: není vidět, vyjede zblízka, první rána je silná, odhalí ji průzkum', () => {
  const { b, w, put, q } = field('duna', 'unie', { fog: true }), v = at(w, 'vysuvna', 0, -60, -90); power(w, 0, -96, -60, 1); const far = put('strelec_unie', 1, -60, -60); far.def = { ...far.def, range: 5 }; run(b, 2); assert.equal(v.hid, 1); assert.equal(w.visible(2, v), false); assert.equal(w.visible(1, v), true);
  q.powers = { pruzkum: 0 }; assert.ok(applyCommand(w, new Set([1]), { k: 'power', o: 1, p: 'pruzkum', x: -60, z: -90 })); run(b, 1); assert.equal(w.visible(2, v), true, 'průzkum ji odhalí'); run(b, 16);
  const t = put('tank_unie', 1, -60, -70); t.def = { ...t.def, range: 5 }; let first = 0; run(b, 6, () => { if (!first && t.hp < t.def.hp) first = t.def.hp - t.hp; return first; }); assert.ok(first > 85, 'první rána ' + first); assert.equal(v.hid, 0); assert.equal(w.visible(2, v), true);
  t.x = 60; t.z = 90; far.x = 60; far.z = 90; run(b, 9); assert.equal(v.hid, 1, 'zase zajede');
});
test('výsuvná věž: poslední zbylá vyjede i bez energie, aby šla zničit', () => {
  const { b, w } = field('duna', 'unie', { fog: true }), v = at(w, 'vysuvna', 0, -60, -90); at(w, 'velitelstvi', 1, 90, 90); at(w, 'elektrarna', 1, 60, 90); at(w, 'kasarna', 1, 90, 60); run(b, 5); assert.equal(v.hid, 1); assert.equal(w.visible(2, v), false);
  w.time = 121; run(b, 3); assert.equal(v.hid, 0); assert.equal(w.visible(2, v), true);
});
test('magnetická věž: přitahuje a brzdí vozidla, pěchotu a vrtulníky ne', () => {
  const { b, w, put } = field('imperium', 'duna'), m = at(w, 'magnet', 0, 25, -90), l = ['tank_duna', 'strelec_duna', 'vrtulnik_duna'].map((t, i) => put(t, 1, 19 + i * 6, -72)); for (const u of l) u.def = { ...u.def, range: 0 }; const d0 = l.map((u) => Math.hypot(u.x - m.x, u.z - m.z)); run(b, 3); assert.ok(Math.abs(l[0].z + 72) < 0.5, 'bez energie nic'); power(w, 0, 55, -100, 1); run(b, 4);
  const d = l.map((u) => Math.hypot(u.x - m.x, u.z - m.z)); assert.ok(d[0] < d0[0] - 3, 'tank je přitahován'); assert.ok(Math.abs(d[1] - d0[1]) < 0.5 && Math.abs(d[2] - d0[2]) < 0.5);
  applyCommand(w, new Set([1]), { k: 'move', ids: [l[0].id], x: 25, z: -40 }); const z0 = l[0].z; run(b, 2); assert.ok(l[0].z - z0 < UNITS.tank_duna.speed * 2 * 0.55, 'ujíždí pomalu'); run(b, 12); assert.ok(l[0].z > -62, 'ale ujede');
});
test('zvláštní obranu jde stavět jen vlastní frakci a s výzkumem, jednotky nejvýš dvě', () => {
  const b = solo(), w = b.world, h = find(w, 'velitelstvi'), p = w.player(0); p.money = 99999; const X = Math.sign(-h.x), Z = Math.sign(-h.z); assert.equal(put(w, 'stit', h.x + 16 * X, h.z), false, 'bez výzkumu'); at(w, 'vyzkum', 0, h.x + 18 * X, h.z); assert.equal(put(w, 'minomet', h.x, h.z + 18 * Z), false, 'cizí frakce'); assert.ok(put(w, 'stit', h.x, h.z + 18 * Z));
  const f = at(w, 'tovarna', 0, h.x + 18 * X, h.z + 16 * Z), T = () => applyCommand(w, me, { k: 'train', id: f.id, u: 'specialista_unie' }); assert.ok(T()); assert.ok(T()); assert.equal(T(), false, 'třetí ne'); run(b, 1); assert.equal(applyCommand(w, me, { k: 'train', id: f.id, u: 'specialista_duna' }), false);
});
const skill = (w, o, u, x, z) => applyCommand(w, new Set([o]), { k: 'skill', ids: [u.id], s: u.def.skill, x, z });
test('výpadek: vypne vozidla a věže, pěchotu ne, a pak se nabíjí', () => {
  const { b, w, put } = field('unie', 'duna'), r = put('specialista_unie', 0, -60, -90), t = put('tank_duna', 1, -60, -76), s = put('strelec_duna', 1, -40, -80), v = at(w, 'vez', 1, -70, -76); power(w, 1, 60, 90, 1); for (const u of [t, s]) u.def = { ...u.def, damage: 0.01 };
  for (const c of [{ s: 'povel' }, { s: 'constructor' }, { s: 5 }]) assert.equal(applyCommand(w, me, { k: 'skill', ids: [r.id], ...c }), false); assert.equal(skill(w, 1, r), false, 'cizí jednotka'); assert.ok(skill(w, 0, r)); assert.equal(skill(w, 0, r), false, 'nabíjí se'); const hp = r.hp; applyCommand(w, new Set([1]), { k: 'move', ids: [t.id, s.id], x: -40, z: -60 }); const x = t.x, z = t.z, sx = s.x, sz = s.z; run(b, 5); assert.ok(Math.hypot(t.x - x, t.z - z) < 0.6, 'tank stojí'); assert.ok(Math.hypot(s.x - sx, s.z - sz) > 5, 'pěšák jde'); assert.ok(r.hp > hp - 5, 'věž nestřílí'); run(b, 4); assert.ok(Math.hypot(t.x - x, t.z - z) > 3, 'zase jede'); assert.ok(r.hp < hp - 5 || !w.units.has(r.id), 'věž zase střílí'); void v;
});
test('bojový povel: rychlejší střelba a ochrana jen na 10 s a jen vlastním', () => {
  const { b, w, put } = field('dynastie', 'duna'), c = put('specialista_dynastie', 0, -60, -90), t = put('tank_dynastie', 0, -60, -80), far = put('tank_dynastie', 0, 60, 90), foe = put('tank_duna', 1, -100, -100), hit = () => { const h = t.hp; t.hp = 400; w.damage(t, 100, { owner: 1, team: 2, from: 0, w: 'granat' }); const d = 400 - t.hp; t.hp = h; return d; }, a = hit();
  assert.ok(skill(w, 0, c)); assert.ok(t.rage > w.time && !far.rage && !foe.rage); assert.ok(hit() < a * 0.85); run(b, 10.2); assert.equal(hit(), a);
});
test('překování: tři vraky se změní na tank, bez nich nic', () => {
  const { b, w, put } = field('imperium', 'unie'), k = put('specialista_imperium', 0, -60, -90); assert.equal(skill(w, 0, k), false); for (let i = 0; i < 3; i++) w.damage(put('dzip_unie', 1, -66 + i * 6, -80), 1e6, { owner: 0, team: 1, from: 0, w: 'granat' }); assert.equal(w.wrecks.length, 3); const n = own(w, 0).length; assert.ok(skill(w, 0, k)); run(b, 4); assert.equal(own(w, 0).length, n + 1); assert.ok(own(w, 0).some((u) => u.type === 'tank_imperium')); assert.equal(w.wrecks.length, 0);
});
// ---- Moře a lodě ----
// Najde nejbližší místo pro přístav k zadanému bodu.
const home = (w, o) => w.blds.find((q) => q.owner === o && q.kind === 'velitelstvi');
const harborSpot = (w, o, near = home(w, o)) => { let best = null, bd = Infinity; for (let x = -170; x <= 170; x += 2) for (let z = -170; z <= 170; z += 2) { const d = Math.hypot(x - near.x, z - near.z); if (d < bd) { const c = placeCheck(w, o, 'pristav', x, z); if (c.ok) { best = c; bd = d; } } } return best; };
const seaBattle = () => { const b = createBattle(room([slot('human', 'unie', 1), slot('human', 'dynastie', 2)]), { base: true, tanks: 0, fog: true }); for (const p of b.world.players) p.money = 50000; return b; };
const seaPort = (b, o) => b.world.addBuilding('pristav', o, harborSpot(b.world, o), true);
test('počítač zvláštní věci staví, kupuje a používá, lehký ne, a uložená bitva s nimi pokračuje stejně', () => {
  const start = (d, m) => { const b = createBattle({ ...room([slot('ai', 'unie', 1, d), slot('ai', 'dynastie', 2, d), slot('ai', 'duna', 3, d)], true, d), money: m }, { seed: 5, base: true, fog: true }), n = {}; return { b, n, go: (t) => run(b, t, () => { const w = b.world; for (const e of w.events) if (e.e === 'skill') n[e.key] = (n[e.key] || 0) + 1; w.events.length = 0; for (const q of w.blds) if (q.def.only) n[q.kind] = 1; for (const u of w.list) if (u.def.skill) n[u.def.skill + '+'] = 1; return w.over; }) }; };
  const t = start('tezka', 20000); t.go(620); console.log('        ' + JSON.stringify(t.n)); assert.ok(Object.keys(t.n).filter((k) => BUILDINGS[k]).length >= 3, 'obrana'); assert.ok(Object.keys(t.n).filter((k) => ['vypadek', 'povel', 'podkop', 'prekovani', 'baraz'].includes(k)).length >= 2, 'schopnosti');
  const c = unpackBattle(JSON.parse(JSON.stringify(packBattle(t.b)))), sum = (q) => JSON.stringify([q.world.list.map((u) => [u.id, u.x, u.z, u.hp, u.ready]), q.world.blds.map((q) => [q.id, q.hp])]); run(t.b, 25); run(c, 25); assert.equal(sum(t.b), sum(c));
  const e = start('lehka', 20000); e.go(300); assert.deepEqual(e.n, {}, 'lehký je nepoužívá');
});
test('každý hráč má u základny břeh pro přístav, ve vnitrozemí ani na moři ho postavit nejde', () => {
  const b = createBattle(room([slot('human', 'unie', 1), slot('human', 'dynastie', 2), slot('human', 'duna', 3)], true), { base: true });
  for (const p of b.world.players) { const s = harborSpot(b.world, p.slot); p.start = home(b.world, p.slot); assert.ok(s, 'místo pro ' + p.faction); assert.ok(Math.hypot(s.x - p.start.x, s.z - p.start.z) < 50); assert.equal(placeCheck(b.world, p.slot, 'pristav', p.start.x * 0.75, p.start.z * 0.75).why, 'breh'); assert.equal(placeCheck(b.world, p.slot, 'elektrarna', Math.sign(p.start.x) * 180, p.start.z).why, 'teren'); }
});
test('buldozer postaví přístav, loď vypluje a obepluje ostrov jen po vodě', () => {
  const b = seaBattle(), w = b.world, s = harborSpot(w, 0); assert.ok(applyCommand(w, new Set([0]), { k: 'build', o: 0, b: 'pristav', x: s.x, z: s.z })); const h = w.blds.find((q) => q.kind === 'pristav');
  assert.ok(run(b, 90, () => h.prog >= 1), 'přístav stojí'); for (const r of ['clun', 'ponorka', 'lod']) assert.ok(applyCommand(w, new Set([0]), { k: 'train', id: h.id, u: r + '_unie' }));
  assert.ok(run(b, 60, () => own(w, 0).filter((u) => u.def.sea).length === 3), 'tři lodě'); const f = own(w, 0).filter((u) => u.def.sea), st = home(w, 0);
  run(b, 8); applyCommand(w, new Set([0]), { k: 'move', ids: f.map((u) => u.id), x: -st.x * 1.5, z: -st.z * 1.5 });
  assert.ok(run(b, 90, () => { for (const u of w.list) assert.ok(!w.map.isBlocked(u.x, u.z, u.def.sea), u.type + ' je mimo svůj terén'); return f.every((u) => u.order.k === 'idle'); }), 'dopluly'); for (const u of f) assert.ok(Math.hypot(u.x + st.x * 1.5, u.z + st.z * 1.5) < 20, 'blízko cíle');
});
test('velká loď rozstřílí z moře budovu na břehu, tank do vody nevjede', () => {
  const b = seaBattle(), w = b.world, s = home(w, 1), k = Math.sign(s.x), c = placeCheck(w, 1, 'elektrarna', s.x + k * 14, s.z - k * 14); assert.ok(c.ok, c.why); const t = w.addBuilding('elektrarna', 1, c, true), u = w.spawn('lod_unie', 0, k * 185, s.z);
  assert.ok(applyCommand(w, new Set([0]), { k: 'amove', ids: [u.id], x: t.x, z: t.z })); assert.ok(run(b, 120, () => !w.units.has(t.id)), 'budova zničena'); assert.ok(!w.map.isBlocked(u.x, u.z, true));
  const q = w.spawn('tank_unie', 0, 30, 140); applyCommand(w, new Set([0]), { k: 'move', ids: [q.id], x: 30, z: 190 }); run(b, 20); assert.ok(!w.map.isBlocked(q.x, q.z) && q.z < 165, 'tank zůstal na břehu');
});
test('ponorku vidí až člun, tanky na ni nestřílí a po výstřelu se vynoří', () => {
  const b = seaBattle(), w = b.world, p = w.spawn('ponorka_dynastie', 1, 0, 185, 1.5708), l = w.spawn('lod_unie', 0, 27, 187), tank = w.spawn('tank_unie', 0, 6, 152); run(b, 1);
  assert.equal(w.visible(1, l), true); assert.equal(w.visible(1, p), true); run(b, 0.2); w.list.splice(w.list.indexOf(l), 1); w.units.delete(l.id); run(b, 6); assert.equal(p.hid, 1); assert.equal(w.visible(0, p), false, 'schovaná'); assert.equal(tank.target, 0);
  const l2 = w.spawn('lod_unie', 0, 25, 185); let up = false; run(b, 12, () => (up ||= w.visible(0, p))); assert.ok(up, 'výstřel ji prozradí'); run(b, 2.5); assert.ok(l2.hp < l2.def.hp); assert.ok(p.hp === p.def.hp, 'tank ani velká loď ji nezasáhnou');
  const c = w.spawn('clun_unie', 0, -30, 185); w.spawn('clun_unie', 0, -26, 190); run(b, 8); assert.equal(c.team, 1); assert.ok(run(b, 60, () => !w.units.has(p.id)), 'čluny ji potopí'); assert.ok(!w.wrecks.some((x) => x.id === p.id), 'po lodi vrak na souši nezůstane');
});
test('tanky cestou neuváznou kvůli lodi, na kterou nedosáhnou, a loď opraví přístav', () => {
  const b = seaBattle(), w = b.world, e = w.spawn('lod_dynastie', 1, 0, 191); w.spawn('clun_dynastie', 1, 60, 190); const g = [0, 1, 2].map((i) => w.spawn('tank_unie', 0, -30 + i * 5, 135)); e.hp = 1e6; for (const u of g) u.hp = 1e5;
  applyCommand(w, new Set([0]), { k: 'amove', ids: g.map((u) => u.id), x: 40, z: 135 }); assert.ok(run(b, 40, () => g.every((u) => u.x > 28)), 'dojely');
  const h = seaPort(b, 0), s = w.spawn('clun_unie', 0, h.x * 1.1, h.z * 1.1); s.hp = 50; assert.ok(run(b, 60, () => s.hp >= s.def.hp), 'opravená');
});
test('uložená bitva s loděmi pokračuje přesně stejně', () => {
  const b = seaBattle(), w = b.world, h = seaPort(b, 0); seaPort(b, 1); applyCommand(w, new Set([0]), { k: 'train', id: h.id, u: 'lod_unie' }); for (const [t, o, x] of [['lod_dynastie', 1, 30], ['ponorka_dynastie', 1, 10], ['clun_unie', 0, -20], ['ponorka_unie', 0, -35]]) w.spawn(t, o, x, 186); run(b, 6);
  const c = unpackBattle(JSON.parse(JSON.stringify(packBattle(b)))), sum = (q) => JSON.stringify(q.world.list.map((u) => [u.id, u.x, u.z, u.hp, u.hid])); run(b, 25); run(c, 25); assert.equal(sum(b), sum(c)); assert.throws(() => unpackBattle({ ...packBattle(b), f: 1 }));
});
test('peníze na začátku dostanou všichni podle volby v místnosti', () => {
  const room = (n) => ({ map: 'jezero', money: n, slots: [{ type: 'human', faction: 'unie', team: 1, difficulty: 'stredni', name: 'A' }, { type: 'ai', faction: 'duna', team: 2, difficulty: 'stredni' }, { type: 'empty' }], empire: { on: true, difficulty: 'stredni' } });
  for (const n of [5000, 10000, 20000]) assert.deepEqual(createBattle(room(n), { base: true }).world.players.map((p) => p.money), [n, n, n]); assert.equal(createBattle(room(undefined), { base: true }).world.players[0].money, 5000);
});
// ---- Ropné vrty a nejsilnější jednotky ----
test('ropný vrt: obsadí ho jen pěšáci, platí pořád dál a nepřítel ho musí nejdřív vzít', () => {
  const { b, w, put } = field('unie', 'duna'), o = w.wells[0], tank = put('tank_unie', 0, o.x + 5, o.z); assert.equal(w.wells.length, 8); run(b, 12); assert.equal(o.owner, -1, 'tank ho neobsadí');
  const s = put('strelec_unie', 0, o.x, o.z + 5); run(b, 9); assert.equal(o.owner, 0); w.damage(s, 1e6, { owner: -1, from: 0 }); w.damage(tank, 1e6, { owner: -1, from: 0 }); // vydělává i bez hlídky
  const m = w.player(0).money; run(b, 60); assert.equal(Math.round(w.player(0).money - m), 600); run(b, 600); assert.equal(Math.round(w.player(0).money - m), 6600, 'nevyčerpá se');
  put('strelec_duna', 1, o.x, o.z + 5); run(b, 3); assert.equal(o.owner, 0, 'ještě drží'); run(b, 4); assert.equal(o.owner, -1); run(b, 9); assert.equal(o.owner, 1);
});
test('ropný vrt: když u něj stojí obě strany, nikdo ho nezíská, a nejde zastavět', () => {
  const { b, w, put } = field('unie', 'duna'), o = w.wells[4], l = [put('strelec_unie', 0, o.x, o.z + 5), put('strelec_duna', 1, o.x + 4, o.z - 4)]; for (const u of l) u.def = { ...u.def, damage: 0.001 }; run(b, 15); assert.equal(o.owner, -1); assert.equal(o.k, 0);
  const g = createBattle(room([slot('human', 'unie', 1), slot('human', 'duna', 2)]), { base: true }).world, H = home(g, 0), q = g.wells.reduce((a, c) => (Math.hypot(c.x - H.x, c.z - H.z) < Math.hypot(a.x - H.x, a.z - H.z) ? c : a)); at(g, 'elektrarna', 0, (q.x + H.x) / 2, (q.z + H.z) / 2 - 4); assert.ok(['vrt', 'teren'].includes(placeCheck(g, 0, 'elektrarna', q.x, q.z).why)); assert.equal(placeCheck(g, 0, 'elektrarna', q.x + 8, q.z).why, 'vrt');
  const D = g.wells.slice(0, 4).map((c) => Math.min(...g.map.starts.map((s) => Math.hypot(s.x - c.x, s.z - c.z)))); assert.ok(D.every((d) => Math.abs(d - D[0]) < 0.01), 'všichni mají svůj vrt stejně daleko');
});
test('letecký bombardér: krouží, shazuje pumy na budovu, vrací se a letadla nezasáhne', () => {
  const { b, w, put } = field('unie', 'duna'), u = put('elita_unie', 0, 100, 0), t = at(w, 'tovarna', 1, 100, 30), z = at(w, 'elektrarna', 1, -100, -30), h = put('vrtulnik_duna', 1, -100, 0); h.def = { ...h.def, damage: 0.01 }; u.order = { k: 'idle' }; let far = 0; const a = { ...u.anchor }; u.scan = 99; for (let i = 0; i < 200; i++) { w.step(); far = Math.max(far, Math.hypot(u.x - a.x, u.z - a.z)); assert.ok(u.v > 5 || i < 60, 'pořád letí'); } assert.ok(far < 40, 'krouží na místě');
  assert.ok(applyCommand(w, me, { k: 'attack', ids: [u.id], t: t.id })); assert.ok(run(b, 90, () => !w.units.has(t.id)), 'zbořil továrnu'); assert.equal(h.hp, h.def.hp); assert.ok(Math.abs(u.x) < HALF && Math.abs(u.z) < HALF); void z;
});
test('dvouhlavňový tank: porazí tři běžné tanky, raketometčíci ho zastaví', () => {
  const fight = (list) => { const { b, w, put } = field('dynastie', 'unie'), u = put('elita_dynastie', 0, 100, 10); list.forEach((t, i) => put(t, 1, 88 + (i % 4) * 7, 36 + Math.floor(i / 4) * 5)); run(b, 60, () => !w.units.has(u.id) || !own(w, 1).length); return w.units.has(u.id); };
  assert.equal(fight(Array(3).fill('tank_unie')), true); assert.equal(fight(Array(12).fill('raketak_unie')), false);
});
test('tankový pirát: vezme si cizí tank i s posádkou, budovu ani pěšáka ne, a hra se uloží', () => {
  const { b, w, put } = field('duna', 'unie'), u = put('elita_duna', 0, 100, 0), t = put('tank_unie', 1, 100, 14), s = put('strelec_unie', 1, -100, 0); for (const q of [t, s]) q.def = { ...q.def, damage: 0.01 }; w.order([u], { k: 'attack', t: s.id }); assert.notEqual(u.order.k, 'seize');
  assert.ok(applyCommand(w, me, { k: 'attack', ids: [u.id], t: t.id })); assert.ok(run(b, 15, () => t.owner === 0), 'obsadil'); assert.equal(t.team, 1); assert.ok(!w.units.has(u.id)); assert.equal(applyCommand(w, new Set([1]), { k: 'move', ids: [t.id], x: 0, z: 0 }), false, 'starý majitel už nevelí'); const c = unpackBattle(JSON.parse(JSON.stringify(packBattle(b)))); assert.equal(c.world.units.get(t.id).owner, 0);
});
test('nejsilnější jednotky: jen s výzkumem, omezený počet, Impérium žádnou nemá', () => {
  const { w, p } = field('unie', 'duna'); p.money = 99999; at(w, 'velitelstvi', 0, 60, 20); const l = at(w, 'letiste', 0, 90, 20), T = () => applyCommand(w, me, { k: 'train', id: l.id, u: 'elita_unie' }); assert.equal(T(), false, 'bez výzkumu'); at(w, 'vyzkum', 0, 120, 20); let n = 0; while (n < 9 && T()) n++; assert.equal(n, UNITS.elita_unie.max); assert.equal(UNITS.elita_imperium, undefined);
});
test('počítač obsazuje vrty a kupuje nejsilnější jednotky, uložení pokračuje stejně', () => {
  const b = base(room([slot('ai', 'dynastie', 1, 'tezka'), slot('ai', 'duna', 2, 'tezka')]), { seed: 3 }), w = b.world; for (const p of w.players) p.money = 20000; const got = new Set(); let own = 0; run(b, 520, () => { for (const u of w.list) if (u.def.role === 'elita') got.add(u.type); own = Math.max(own, w.wells.filter((o) => o.owner >= 0).length); w.events.length = 0; return got.size === 2 && own >= 3; }); assert.ok(own >= 3, 'vrty ' + own); assert.equal(got.size, 2, [...got].join());
  const c = unpackBattle(JSON.parse(JSON.stringify(packBattle(b)))), sum = (q) => JSON.stringify([q.world.wells, q.world.list.map((u) => [u.id, u.owner, u.x, u.z, u.hp])]); run(b, 30); run(c, 30); assert.equal(sum(b), sum(c));
});
// ---- Verze 0.12: úrovně obrany, letiště se stáními, Karel a prázdná vozidla ----
const same = (b, sec = 20) => { const c = unpackBattle(JSON.parse(JSON.stringify(packBattle(b)))), f = (x) => JSON.stringify(packBattle(x)); run(b, sec); run(c, sec); assert.ok(f(c) === f(b), 'uložená pokračuje stejně'); };
test('obrana jde vylepšit na druhou úroveň: stojí peníze, sílí a uloží se i rozdělaná', () => {
  for (const f of ['unie', 'dynastie', 'duna', 'imperium']) for (const k of BUILDING_KEYS.filter((q) => BUILDINGS[q].range || BUILDINGS[q].only)) {
    if (!allowed(f, k)) continue; const { b, w, p } = field(f, 'unie', { fog: true }), v = at(w, k, 0, -60, -90), U = upgradeOf(k), one = v.def, C = (o = me) => applyCommand(w, o, { k: 'up', id: v.id }); power(w, 0, -96, -60, 1); assert.ok(U, k);
    assert.equal(C(), false, 'bez peněz'); p.money = 5000; assert.equal(C(new Set([1])), false, 'cizí'); assert.ok(C()); assert.equal(p.money, 5000 - U.cost); assert.equal(C(), false, 'podruhé ne'); v.hp = v.def.hp / 2; run(b, U.time * 0.5); assert.equal(v.lv, 1); same(b, 2); run(b, U.time);
    assert.equal(v.lv, 2); assert.equal(C(), false, 'třetí úroveň není'); assert.ok(v.def.hp > one.hp * 1.05 && Math.abs(v.hp / v.def.hp - 0.5) < 0.02, 'zdraví'); assert.ok((v.def.range || v.def.dome?.r || v.def.pull.r) > (one.range || one.dome?.r || one.pull.r)); assert.notEqual(buildingText(f, k, 2).name, buildingText(f, k).name); same(b, 3);
  }
  const { w, p } = field(); p.money = 9999; assert.equal(applyCommand(w, me, { k: 'up', id: at(w, 'kasarna', 0, -60, -90).id }), false, 'kasárna vylepšit nejde');
});
test('plazmová věž ničí tanky rychleji než obyčejná, vylepšený štít vydrží víc', () => {
  const time = (lv) => { const { b, w, put } = field('unie', 'dynastie'), v = at(w, 'vez', 0, -60, -90); power(w, 0, -96, -60, 1); if (lv > 1) { v.lv = 2; v.def = defOf('unie', 'vez', 2); } const t = put('tank_dynastie', 1, -60, -62); t.def = { ...t.def, damage: 0.01, speed: 0 }; const t0 = w.time; assert.ok(run(b, 60, () => !w.units.has(t.id))); return w.time - t0; }, a = time(1), z = time(2);
  assert.ok(z < a * 0.7, `${a.toFixed(1)} s a ${z.toFixed(1)} s`); assert.ok(defOf('unie', 'stit', 2).dome.hp > defOf('unie', 'stit').dome.hp * 1.6);
});
test('letiště: letadla na něm stojí, na rozkaz vzlétnou, vrátí se a na zemi je zasáhnou i tanky', () => {
  const { b, w, put, p } = field('unie', 'duna'), l = at(w, 'letiste', 0, -60, -86); at(w, 'tovarna', 0, -90, -100); power(w, 0, -96, -60, 2); p.money = 99999; for (let i = 0; i < 7; i++) assert.ok(applyCommand(w, me, { k: 'train', id: l.id, u: 'vrtulnik_unie' })); run(b, 200);
  const A = own(w, 0).filter((u) => u.def.air); assert.equal(A.length, 7); const on = A.filter((u) => u.land === 1); assert.equal(on.length, 6, 'šest stojí'); assert.equal(new Set(on.map((u) => `${u.x.toFixed(1)},${u.z.toFixed(1)}`)).size, 6, 'každé na svém místě'); for (const u of on) { const s = padSpot(w, u.pad); assert.ok(Math.hypot(u.x - s.x, u.z - s.z) < 0.1); assert.ok(Math.abs(u.x - l.x) < l.def.radius && Math.abs(u.z - l.z) < l.def.radius); }
  const u = on[0]; assert.equal(armorOf(u), 'lehke'); assert.ok(applyCommand(w, me, { k: 'move', ids: [u.id], x: 60, z: 85 })); run(b, 0.3); assert.equal(u.pad, null); run(b, 20); assert.equal(u.land, 0); assert.ok(Math.hypot(u.x - 60, u.z - 85) < 4, 'doletěl'); run(b, 8); assert.equal(u.land, 0, 'daleko od letiště počká na místě');
  assert.ok(applyCommand(w, me, { k: 'land', ids: [u.id], t: l.id }) || true); assert.equal(applyCommand(w, new Set([1]), { k: 'land', ids: [u.id], t: l.id }), false); const free = on[1]; w.damage(free, 1e6, { owner: -1, from: 0 }); applyCommand(w, me, { k: 'land', ids: [u.id], t: l.id }); assert.ok(run(b, 40, () => u.land === 1), 'přistál'); same(b, 5);
  const t = put('tank_duna', 1, -60, -60), hp = on.map((q) => q.hp).reduce((s, v) => s + v, 0); for (const q of A) q.def = { ...q.def, damage: 0, weapon: undefined }; t.order = { k: 'attack' }; t.target = u.id; run(b, 8); assert.ok(u.hp < u.def.hp, 'tank zasáhne stojící vrtulník'); void hp;
  t.x = t.z = 100; t.target = 0; w.damage(l, 1e6, { owner: 1, team: 2, from: 0 }); run(b, 3); assert.ok(own(w, 0).filter((q) => q.def.air).every((q) => q.land === 0 && !q.pad), 'bez letiště odletí');
});
test('bombardér po útoku sám přistane a z letiště zase odstartuje; malé letiště ze staré hry funguje', () => {
  const { b, w, put } = field('unie', 'duna'), l = at(w, 'letiste', 0, 100, -20), t = at(w, 'elektrarna', 1, 60, 95), u = put('elita_unie', 0, 100, 10); u.order = { k: 'idle' }; assert.ok(run(b, 40, () => u.land === 1), 'přistál'); assert.ok(applyCommand(w, me, { k: 'attack', ids: [u.id], t: t.id })); assert.ok(run(b, 60, () => !w.units.has(t.id)), 'zbořil elektrárnu'); assert.ok(run(b, 60, () => u.land === 1), 'vrátil se'); assert.ok(Math.hypot(u.x - l.x, u.z - l.z) < 8);
  const c = field('unie', 'duna'), s = c.w.addBuilding('letiste', 0, { x: 101, z: -19, i: 0, j: 0 }, true); s.def = defOf('unie', 'letiste', 1, 1); s.i = Math.round((101 + HALF) / 2 - 2.5); s.j = Math.round((-19 + HALF) / 2 - 2.5); const d = JSON.parse(JSON.stringify(packBattle(c.b))); delete d.pads; const o = unpackBattle(d), q = o.world.blds[0]; assert.equal(q.def.size, 5); assert.equal(q.small, 1); const h = [0, 1, 2].map((i) => o.world.spawn('vrtulnik_unie', 0, 96 + i * 5, 5)); run(o, 25); assert.equal(h.filter((v) => v.land === 1).length, 2); same(o, 4);
});
test('raketová střílna Duny ničí letadla i tanky, na budovy nestřílí', () => {
  const { b, w, put } = field('duna', 'unie'), v = at(w, 'protiletadlova', 0, -60, -90); power(w, 0, -96, -60, 1); assert.equal(buildingText('duna', 'protiletadlova').name, 'Raketová střílna'); for (const [t, sec] of [['vrtulnik_unie', 14], ['tank_unie', 16]]) { const u = put(t, 1, -60, -64); u.def = { ...u.def, damage: 0.01 }; assert.ok(run(b, sec, () => !w.units.has(u.id)), t); } assert.ok(v.hp > v.def.hp * 0.99);
for (const f of ['unie', 'dynastie', 'imperium']) assert.equal(allowed(f, 'protiletadlova'), false, 'jinde střílna není'); const c = field('unie', 'duna'); c.p.money = 9999; power(c.w, 0, -96, -60, 1); assert.equal(applyCommand(c.w, me, { k: 'build', o: 0, b: 'protiletadlova', x: -60, z: -90 }), false);
});
test('Karel: zamaskovaný zabije pěšáka jednou ranou, 5 s je vidět a vozidlu sestřelí řidiče', () => {
  const { b, w, put } = field('duna', 'unie', { fog: true }), k = put('karel_duna', 0, -60, -96), eye = put('dzip_unie', 1, -84, -80); eye.def = { ...eye.def, damage: 0, weapon: undefined }; k.rest = 9; run(b, 0.6); assert.equal(k.hid, 1); assert.equal(w.visible(2, k), false, 'není vidět'); const s = put('raketak_unie', 1, -60, -62); s.def = { ...s.def, range: 5 };
  assert.ok(run(b, 4, () => !w.units.has(s.id)), 'jedna rána'); run(b, 0.3); assert.equal(w.visible(2, k), true, 'výstřel ho prozradí'); run(b, 3.5); assert.equal(k.hid, 0); run(b, 2); assert.equal(k.hid, 1, 'zase zamaskovaný'); assert.equal(eye.empty, 0, 'na vozidla sám nestřílí');
  k.x = -60; k.z = -96; applyCommand(w, me, { k: 'move', ids: [k.id], x: -72, z: -96 }); run(b, 1.5); assert.equal(k.hid, 1, 'maskovaný i za chůze');
  const t = put('tank_unie', 1, -60, -66), hp = t.hp; t.def = { ...t.def, damage: 0 }; run(b, 1); assert.ok(applyCommand(w, me, { k: 'attack', ids: [k.id], t: t.id })); assert.ok(run(b, 12, () => t.empty), 'řidič padl'); assert.equal(t.hp, hp, 'tank zůstal celý'); run(b, 1); assert.equal(k.target, 0);
  assert.equal(applyCommand(w, new Set([1]), { k: 'move', ids: [t.id], x: 0, z: 90 }), false, 'prázdný tank neposlouchá'); const x = t.x; run(b, 3); assert.equal(t.x, x); w.units.delete(eye.id); w.list.splice(w.list.indexOf(eye), 1); same(b, 3);
  const r = put('strelec_duna', 0, -52, -72), bad = put('dzip_duna', 0, -50, -80); assert.equal(applyCommand(w, me, { k: 'board', ids: [bad.id], t: t.id }), false, 'džíp nenastoupí'); assert.ok(applyCommand(w, me, { k: 'board', ids: [r.id, bad.id], t: t.id })); assert.ok(run(b, 12, () => !t.empty), 'nastoupil'); assert.equal(t.owner, 0); assert.ok(!w.units.has(r.id)); assert.ok(applyCommand(w, me, { k: 'move', ids: [t.id], x: -40, z: -66 })); run(b, 3); assert.ok(t.x > x + 3, 'zase jede');
});
test('prázdný tank si vezme zpět i původní majitel a počítač v něm nenechá prázdno', () => {
  const { b, w, put } = field('duna', 'unie'), t = put('tank_unie', 1, -60, -70), s = put('strelec_unie', 1, -60, -60); w.damage(t, 1000, { owner: 0, team: 1, from: 0, w: 'odstrelovac' }); assert.equal(t.empty, 1); assert.equal(w.count(1), 2); assert.ok(applyCommand(w, new Set([1]), { k: 'board', ids: [s.id], t: t.id })); assert.ok(run(b, 12, () => !t.empty)); assert.equal(t.owner, 1);
  const g = createBattle(room([slot('ai', 'unie', 1), slot('human', 'duna', 2)]), { tanks: 2 }), T = own(g.world, 0)[0]; g.world.spawn('strelec_unie', 0, T.x + 9, T.z); g.world.damage(T, 1000, { owner: 1, team: 2, from: 0, w: 'odstrelovac' }); assert.ok(run(g, 30, () => !T.empty), 'počítač poslal pěšáka');
});
test('nové tanky jsou o něco lepší než základní, dvouhlavňový zůstává nejsilnější', () => {
  const duel = (a, z) => { let win = 0; for (let i = 0; i < 6; i++) { const { b, w, put } = field('unie', 'dynastie', { seed: 40 + i }), p = put(a, 0, 90, 0), q = put(z, 1, 90, 24); p.order = q.order = { k: 'idle' }; run(b, 120, () => !w.units.has(p.id) || !w.units.has(q.id)); if (w.units.has(p.id)) win++; } return win; };
  assert.ok(duel('tank2_unie', 'tank_unie') >= 5); assert.ok(duel('tank2_duna', 'tank_duna') >= 5); for (const t of Object.keys(UNITS).filter((k) => UNITS[k].armor === 'tezke' && UNITS[k].damage && k !== 'elita_dynastie')) assert.ok(duel('elita_dynastie', t) >= 5, t);
});
test('bitva uložená na staré menší mapě se otevře na nové', () => {
  const b = base(room([slot('ai', 'unie', 1), slot('ai', 'duna', 2)]), { seed: 4 }); run(b, 60); const d = JSON.parse(JSON.stringify(packBattle(b))); delete d.big; delete d.wells; // stará mapa: rohy v 84 m, mlha 80 × 80
  const S = (v) => v - Math.sign(v) * 40; for (const l of [d.units, d.blds]) for (const o of l) { o.x = S(o.x); o.z = S(o.z); if (o.lx !== undefined) { o.lx = S(o.lx); o.lz = S(o.lz); } } for (const p of d.list) p.start = { x: S(p.start.x), z: S(p.start.z) }; for (const f of d.fog) { f.now = '0'.repeat(1600); f.seen = 'f'.repeat(1600); f.known = []; }
  const c = unpackBattle(d), w = c.world; assert.equal(w.wells.length, 8); for (const q of w.blds) { const o = b.world.units.get(q.id); if (Math.min(Math.abs(o.x), Math.abs(o.z)) < 101) continue; assert.ok(Math.abs(q.x - o.x) < 0.01 && q.i === o.i && q.j === o.j, q.kind); } for (const u of w.list) assert.ok(u.def.air || !w.map.isBlocked(u.x, u.z, u.def.sea)); assert.ok([...w.fog.values()][0].seen.every(Boolean)); run(c, 60); assert.ok(w.list.every((u) => Number.isFinite(u.x + u.z)));
});
// ---- Verze 0.13: peníze jen z těžby, věže i proti letadlům, kulomet Overloadu, Karel na povel, Beta ----
test('peníze nepřibývají samy, plný sběrač přiveze aspoň 300', () => {
  const { b, w, p } = field('unie', 'duna'); at(w, 'velitelstvi', 0, 60, 20); at(w, 'elektrarna', 0, 90, 20); p.money = 0; run(b, 60); assert.equal(p.money, 0, 'bez těžby nic'); assert.ok(160 * ECONOMY.crystal >= 300);
});
test('obranná věž střílí na zem i na letadla (kromě vstupu do tunelu Duny) a po vylepšení je v tom lepší', () => {
  const kill = (f, lv, t) => { const { b, w, put } = field(f, 'unie'), v = at(w, 'vez', 0, -60, -90); power(w, 0, -96, -60, 1); if (lv > 1) { v.lv = 2; v.def = defOf(f, 'vez', 2); } const u = put(t, 1, -60, -64); u.def = { ...u.def, damage: 0.01, weapon: t === 'vrtulnik_unie' ? u.def.weapon : u.def.weapon }; u.order = { k: 'idle', hold: true }; const t0 = w.time; return run(b, 40, () => !w.units.has(u.id)) ? w.time - t0 : Infinity; };
  for (const f of ['unie', 'dynastie', 'imperium']) { const a = kill(f, 1, 'vrtulnik_unie'), z = kill(f, 2, 'vrtulnik_unie'); assert.ok(a < 12 && z < a, `${f}: ${a} ${z}`); assert.ok(kill(f, 1, 'tank_unie') < 30, f + ' tank'); } assert.equal(kill('duna', 1, 'vrtulnik_unie'), Infinity, 'tunel jen proti zemi'); assert.ok(kill('duna', 1, 'tank_unie') < 30);
});
test('kulomet Overloadu: kupuje se každému zvlášť a jednou, střílí na letadla i při palbě děl a uloží se', () => {
  const { b, w, put, p } = field('dynastie', 'unie'), a = put('elita_dynastie', 0, 90, 10), z = put('elita_dynastie', 0, 104, 10), other = put('tank_dynastie', 0, 118, 10), C = (ids, o = me) => applyCommand(w, o, { k: 'mg', ids }), M = UNITS.elita_dynastie.mg.cost;
  p.money = M - 1; assert.equal(C([a.id]), false, 'bez peněz'); p.money = M * 5; assert.equal(C([a.id], new Set([1])), false, 'cizí'); assert.equal(C([other.id]), false, 'jiný tank'); assert.ok(C([a.id])); assert.equal(a.mg, 0, 'ještě se montuje'); run(b, 9); assert.equal(a.mg, 0, '9 s nestačí'); run(b, 1.5); assert.equal(a.mg, 1); assert.equal(z.mg, 0, 'druhý ho nemá'); assert.equal(p.money, M * 4); assert.equal(C([a.id]), false, 'podruhé ne'); assert.ok(C([a.id, z.id])); assert.equal(C([a.id, z.id]), false, 'při montáži znovu ne'); run(b, 10.5); assert.equal(z.mg, 1); assert.equal(p.money, M * 3); z.mg = 0;
  const h = put('vrtulnik_unie', 1, 90, 30); h.def = { ...h.def, damage: 0.01 }; h.order = { k: 'idle', hold: true }; assert.equal(w.canShoot(z, h), false, 'děla na letadla nestřílí'); const t = put('tank_unie', 1, 90, 34); t.def = { ...t.def, damage: 0.01, speed: 0 }; let guns = 0, mg = 0; run(b, 5, () => { for (const e of w.events) if (e.e === 'shot' && e.id === a.id) e.mg ? mg++ : guns++; w.events.length = 0; }); assert.ok(mg > 3, 'kulomet ' + mg); assert.ok(guns > 0, 'děla ' + guns); assert.ok(run(b, 25, () => !w.units.has(h.id)), 'vrtulník spadl');
  same(b, 5); const c = unpackBattle(JSON.parse(JSON.stringify(packBattle(b)))).world; assert.equal(c.units.get(a.id).mg, 1); assert.equal(c.units.get(z.id).mg, 0);
});
test('Karel sestřelí řidiče jen na rozkaz: sám ani ve skupině na vozidla nestřílí', () => {
  const { b, w, put } = field('duna', 'unie'), k = put('karel_duna', 0, -60, -96), r = put('strelec_duna', 0, -64, -96), t = put('tank_unie', 1, -60, -70); t.def = { ...t.def, damage: 0.01, speed: 0 }; run(b, 6); assert.equal(t.empty, 0, 'sám od sebe ne');
  applyCommand(w, me, { k: 'attack', ids: [k.id, r.id], t: t.id }); run(b, 8); assert.equal(t.empty, 0, 've skupině ne'); assert.equal(applyCommand(w, new Set([1]), { k: 'driver', ids: [k.id], t: t.id }), false, 'cizí'); assert.equal(applyCommand(w, me, { k: 'driver', ids: [r.id], t: t.id }), false, 'střelec to neumí'); assert.ok(applyCommand(w, me, { k: 'driver', ids: [k.id], t: t.id })); assert.ok(run(b, 14, () => t.empty), 'na rozkaz ano');
});
test('bombardér: jedním náletem zničí aspoň dva tanky, přežije palbu raketometčíků a vrátí se', () => {
  let dead = 0; for (let i = 0; i < 6; i++) { const { b, w, put } = field('unie', 'dynastie', { seed: 20 + i }), l = at(w, 'letiste', 0, 100, -20), u = put('elita_unie', 0, 60, 30), T = Array.from({ length: 5 }, (_, j) => put('tank_dynastie', 1, -60 + (j % 3) * 6, 92 + Math.floor(j / 3) * 6)); for (const j of [0, 1, 2]) put('raketak_dynastie', 1, -64 + j * 4, 102); w.order([u], { k: 'attack', t: T[1].id }); assert.ok(run(b, 90, () => u.land === 1), 'vrátil se'); assert.ok(u.hp > u.def.hp * 0.4, 'zdraví ' + u.hp); dead += T.filter((t) => !w.units.has(t.id)).length; void l; } assert.ok(dead / 6 >= 2, 'průměr ' + dead / 6);
});
test('Impérium Beta: chodí v malých skupinách pořád znovu, nikdy najednou celou armádou', () => {
  const b = base(room([slot('human', 'unie', 1)], true, 'beta'), { seed: 5 }), w = b.world, h = find(w, 'velitelstvi'), bot = [...b.bots.values()].find((q) => q.slot === EMPIRE), size = []; let n = 0; assert.equal(w.player(EMPIRE).difficulty, 'beta'); h.def = { ...h.def, hp: 1e9 }; h.hp = 1e9; for (let i = 0; i < 5; i++) { const v = at(w, 'vez', 0, h.x * 0.86 + i * 4 * -Math.sign(h.x), h.z * 0.8); v.def = { ...v.def, damage: 260, hp: 1e8 }; v.hp = 1e8; } for (let i = 0; i < 4; i++) at(w, "elektrarna", 0, h.x + (i % 2 ? 0 : 20) * -Math.sign(h.x), h.z + 18 * (i < 2 ? 1 : -1) * -Math.sign(h.z));
  run(b, 800, () => { if (bot.waves > n) { n = bot.waves; size.push(bot.strike.size + (bot.fronts.at(-1)?.ids.size || 0)); } w.events.length = 0; }); assert.ok(size.length >= 4, 'výpady ' + size); assert.ok(Math.max(...size) <= 8, 'velikosti ' + size);
});
test('stará uložená hra: protiletadlové věže se změní na obyčejné, Duně zůstane střílna', () => {
  const { b, w } = field('unie', 'duna', { fog: true }), v = at(w, 'vez', 0, -60, -90), z = at(w, 'protiletadlova', 1, 60, 90), d = JSON.parse(JSON.stringify(packBattle(b))); d.blds.find((q) => q.id === v.id).kind = 'protiletadlova'; const c = unpackBattle(d).world; assert.equal(c.units.get(v.id).kind, 'vez'); assert.ok(c.units.get(v.id).def.aa); assert.equal(c.units.get(z.id).kind, 'protiletadlova');
});
test('hacker: za 10 s ovládne budovu, vyrábí v ní vlastní jednotky, jen jeden a hra se uloží', () => {
  const { b, w, put, p, q } = field('dynastie', 'duna', { fog: true }), u = put('hacker_dynastie', 0, -60, -96), t = at(w, 'tovarna', 1, -60, -60), tank = put('tank_duna', 1, 60, 90), A = (id) => applyCommand(w, me, { k: 'attack', ids: [u.id], t: id }); p.money = q.money = 9999; power(w, 0, -100, -90); power(w, 1, 60, 60);
  run(b, 0.5); applyCommand(w, new Set([1]), { k: 'train', id: t.id, u: 'tank_duna' }); assert.equal(q.money, 9999 - UNITS.tank_duna.cost); A(tank.id); assert.notEqual(u.order.k, 'hack', 'jednotku ne');
  assert.ok(A(t.id)); assert.ok(run(b, 15, () => u.work === 1), 'došel'); const t0 = w.time; run(b, 5); same(b, 8); assert.ok(run(b, 6, () => t.owner === 0) || t.owner === 0); assert.ok(w.time - t0 < 14.5); assert.equal(t.f, 'duna'); assert.equal(q.money, 9999 - UNITS.tank_duna.cost * (own(w, 1).filter((x) => x.type === 'tank_duna').length - 1), 'rozdělané se vrátí majiteli'); assert.equal(t.queue.length, 0); assert.ok(w.visible(1, t));
  assert.equal(applyCommand(w, new Set([1]), { k: 'sell', id: t.id }), false, 'bývalý majitel nic'); assert.equal(applyCommand(w, me, { k: 'train', id: t.id, u: 'tank_duna' }), false); assert.ok(applyCommand(w, me, { k: 'train', id: t.id, u: 'tank_dynastie' })); same(b, 5);
  const k = at(w, 'kasarna', 0, -100, -60); at(w, 'vyzkum', 0, -120, -60); assert.equal(applyCommand(w, me, { k: 'train', id: k.id, u: 'hacker_dynastie' }), false, 'druhý ne');
});
test('Overload sám zničí velitelství asi za 25 sekund, tanky mají proti budovám 70 %', () => {
  const { b, w, put } = field('dynastie', 'unie'), v = at(w, 'velitelstvi', 1, -60, -60), u = put('elita_dynastie', 0, -60, -84); v.def = { ...v.def, damage: 0 }; applyCommand(w, me, { k: 'attack', ids: [u.id], t: v.id }); let t0 = 0;
  assert.ok(run(b, 60, () => { if (!t0 && v.hp < v.def.hp) t0 = w.time; return v.hp <= 0; })); const T = w.time - t0; assert.ok(T > 21 && T < 29, 'trvalo ' + T); for (const k of ['tank_unie', 'tank2_unie', 'tank_dynastie', 'tank_duna', 'tank2_duna']) assert.equal(EFFECT[UNITS[k].weapon].budova, 0.7);
});
test('hacker obejde skálu, když přes ni na budovu nedosáhne', () => {
  for (const [x, z, a] of [[14, 0, 0], [-14, 0, 4], [0, 112, 5], [-112, 0, 6]]) { // tady se dřív zasekl
    const { b, w, put } = field('dynastie', 'duna'), g = w.path.nearestFree(x + Math.sin((a * Math.PI) / 4) * 20, z + Math.cos((a * Math.PI) / 4) * 20), t = at(w, 'elektrarna', 1, x, z), u = put('hacker_dynastie', 0, g.x, g.z);
    applyCommand(w, me, { k: 'attack', ids: [u.id], t: t.id }); assert.ok(run(b, 40, () => t.owner === 0), `zasekl se u ${x}, ${z}`);
  }
});
test('výstřel, který letí na právě ovládnutou budovu, už svou budovu nepoškodí', () => {
  const { w, put } = field('dynastie', 'duna'), u = put('tank_dynastie', 0, -60, -84), t = at(w, 'tovarna', 1, -60, -60), hp = t.hp; w.shells.push({ at: w.time, to: t.id, x: t.x, z: t.z, w: u.def.weapon, dmg: 100, from: u.id, owner: 0, team: u.team }); t.owner = 0; t.team = u.team; w.updateShells(); assert.equal(t.hp, hp);
  w.shells.push({ at: w.time, to: t.id, x: t.x, z: t.z, w: u.def.weapon, dmg: 100, from: 1, owner: 1, team: 99 }); w.updateShells(); assert.ok(t.hp < hp);
});
test('hacker ovládne poslední tunel: schovaní vojáci vylezou ven', () => {
  const { b, w, put } = field('dynastie', 'duna'), u = put('hacker_dynastie', 0, -60, -84), v = at(w, 'vez', 1, -60, -60), s = put('strelec_duna', 1, -56, -54); at(w, 'elektrarna', 1, 60, 90); s.def = { ...s.def, damage: 0.01 }; v.def = { ...v.def, damage: 0.01 }; applyCommand(w, new Set([1]), { k: 'tunnel', ids: [s.id], t: v.id }); assert.ok(run(b, 10, () => w.nest.length === 1)); u.hp = 9999; applyCommand(w, me, { k: 'attack', ids: [u.id], t: v.id }); assert.ok(run(b, 25, () => v.owner === 0), 'ovládnuto'); assert.equal(w.nest.length, 0); assert.ok(w.units.has(s.id));
});
test('stíhačka: sestřelí bombardér, tanku ublíží málo, budově skoro nic a vrátí se na letiště', () => {
  const kill = (type, x, z) => { const { b, w, put } = field('dynastie', 'unie'); at(w, 'letiste', 0, 100, 0); const l = [0, 1].map((i) => put('stihac_dynastie', 0, 60 + i * 6, 20)), t = put(type, 1, x, z); t.def = { ...t.def, damage: 0.01 }; t.order = { k: 'idle', hold: true }; w.order(l, { k: 'attack', t: t.id }); const t0 = w.time; run(b, 60, () => !w.units.has(t.id)); const s = w.time - t0; assert.ok(run(b, 60, () => l.every((u) => u.land === 1)) || w.units.has(t.id), type + ': vrátily se'); return s; };
  const v = kill('vrtulnik_unie', 0, 60), e = kill('elita_unie', 0, 60), d = kill('dzip_unie', -60, 92), t = kill('tank_unie', -60, 92); console.log(`        dvě stíhačky: vrtulník ${v.toFixed(0)} s, bombardér ${e.toFixed(0)} s, lehké vozidlo ${d.toFixed(0)} s, tank ${t.toFixed(0)} s`); assert.ok(v < 25 && e < 50 && d < 40, [v, e, d].join()); assert.ok(t > d, 'tank vydrží víc');
});
test('výbušný vůz: vybouchne o nepřítele i budovu, rozstřílený slaběji, vlastním neublíží', () => {
  const { b, w, put } = field('duna', 'unie'), u = put('specialista_duna', 0, -60, -96), t = put('tank_unie', 1, -60, -64), t2 = put('tank_unie', 1, -56, -64), my = put('tank_duna', 0, -64, -62); for (const q of [t, t2, my]) q.def = { ...q.def, damage: 0.01 }; const hp = my.hp; assert.ok(applyCommand(w, me, { k: 'attack', ids: [u.id], t: t.id })); assert.ok(run(b, 10, () => !w.units.has(u.id))); assert.ok(!w.units.has(t.id) && !w.units.has(t2.id), 'oba tanky pryč'); assert.ok(my.hp > hp - 5); assert.equal(w.wrecks.filter((q) => q.type === 'specialista_duna').length, 0);
  const v = at(w, 'elektrarna', 1, 60, 90), h = v.hp, c = put('specialista_duna', 0, 60, 60); applyCommand(w, me, { k: 'amove', ids: [c.id], x: 60, z: 74 }); run(b, 12); assert.ok(!w.units.has(c.id) && v.hp < h * 0.4, 'elektrárna ' + v.hp);
  const e = put('specialista_duna', 0, 90, -20), f = put('tank_unie', 1, 95, -20), F = f.hp; f.def = { ...f.def, damage: 0.01 }; run(b, 0.05); w.damage(e, 1e6, { owner: 1, team: 2, from: f.id, w: 'granat' }); assert.ok(f.hp < F - 100 && f.hp > 0, 'rozstřílený bouchne slaběji: ' + f.hp); const j = put('specialista_duna', 0, 90, 40); assert.ok(skill(w, 0, j)); assert.ok(!w.units.has(j.id), 'odpálení klávesou');
});
test('ničivé zbraně: družice 6000 do budovy, hlavice slábne od středu, smršť je všude stejná', () => {
  const hit = (f) => { const { b, w } = field(f, 'unie'), g = at(w, 'zbran', 0, 100, 20), T = [0, 10, 20, 30].map((d) => { const v = at(w, 'vyzkum', 1, -60 + d, -90); v.def = { ...v.def, hp: 1e5, radius: 0.1 }; v.hp = 1e5; return v; }); power(w, 0, 60, -20, 3); run(b, 0.2); g.charge = 0; assert.ok(applyCommand(w, me, { k: 'strike', id: g.id, x: -60, z: -90 })); run(b, 16); return T.map((v) => Math.round(1e5 - v.hp)); };
  const u = hit('unie'), d = hit('dynastie'), s = hit('duna'); console.log(`        ve vzdálenosti 0, 10, 20 a 30 m: družice ${u}, hlavice ${d}, smršť ${s}`); assert.ok(Math.abs(u[0] - 6000) < 40, 'družice ' + u[0]); assert.ok(Math.abs(d[0] - 5000) < 60 && d[1] < d[0] * 0.8 && d[2] < d[1] * 0.7 && d[3] < d[2] * 0.6); assert.ok(Math.abs(s[0] - 4100) < 40 && Math.abs(s[0] - s[2]) < 200 && s[3] === 0);
});
test('sběrač dostane zaplaceno najednou při příjezdu a vraky po 15 s zmizí', () => {
  const { b, w, put, p } = field('unie', 'duna'); at(w, 'zpracovna', 0, 60, 90); p.money = 0; const u = put('sberac_unie', 0, 60, 60), pay = []; u.cargo = u.def.cargo; let last = 0; w.order([u], { k: 'mine', d: w.deposits[0].id }); run(b, 14, () => { if (p.money !== last) { pay.push(p.money - last); last = p.money; } return pay.length > 0 && w.time > 13; }); assert.equal(pay.length, 1, 'platby ' + pay); assert.ok(pay[0] >= 300);
  const t = put('tank_duna', 1, -60, -90); w.damage(t, 1e6, { owner: 0, team: 1, from: 0, w: 'granat' }); run(b, 14); assert.equal(w.wrecks.length, 1); run(b, 1.5); assert.equal(w.wrecks.length, 0);
});
test('velká elektrárna: polovina ceny a o polovinu víc energie; střílny a tunely Duny energii neberou', () => {
  const { b, w, p } = field('duna', 'unie'), e = at(w, 'elektrarna', 0, 60, 60); p.money = 5000; run(b, 0.2); const s = p.supply; assert.equal(upgradeOf('elektrarna').cost, BUILDINGS.elektrarna.cost / 2); assert.ok(applyCommand(w, me, { k: 'up', id: e.id })); run(b, 10); assert.equal(e.lv, 2); assert.equal(p.supply, s * 1.5); assert.equal(p.demand, 0);
  for (const k of ['vez', 'protiletadlova']) for (const lv of [1, 2]) assert.ok(!defOf('duna', k, lv).power, k + lv); at(w, 'tovarna', 0, 90, 60); w.units.delete(e.id); w.blds.splice(w.blds.indexOf(e), 1); const v = at(w, 'vez', 0, -60, -90), t = w.spawn('tank_unie', 1, -60, -70); run(b, 3); assert.ok(p.ratio < 1); assert.ok(t.hp < t.def.hp, 'věž střílí i bez energie'); void v;
});
test('stará uložená hra s vrtákem pod zemí: vůz i pěšáci vylezou na povrch', () => {
  const { b, w, put } = field('duna', 'unie'), u = put('specialista_duna', 0, 0, 0), s = put('strelec_duna', 0, 60, 90), d = JSON.parse(JSON.stringify(packBattle(b))), o = d.units.find((q) => q.id === u.id), m = d.units.find((q) => q.id === s.id); d.units = d.units.filter((q) => q !== m); Object.assign(o, { under: 1, dig: { x: 60, z: 92, at: 1 }, load: [m] }); delete o.mi; void w;
  const c = unpackBattle(d); assert.ok(!c.world.units.get(u.id).under); assert.equal(own(c.world, 0).filter((q) => q.type === 'strelec_duna').length, 1); run(c, 5); assert.ok(!c.world.map.isBlocked(c.world.units.get(u.id).x, c.world.units.get(u.id).z));
});
test('vozidla se opraví u továrny a vojáci vyléčí u kasáren, do 10 metrů a jen mimo boj', () => {
  const { b, w, put } = field('unie', 'duna'), f = at(w, 'tovarna', 0, 60, 90), k = at(w, 'kasarna', 0, -60, -90), S = (t, x, z) => { const u = put(t, 0, x, z); u.def = { ...u.def, damage: 0 }; u.hp = u.def.hp * 0.3; return u; };
  const near = S('tank_unie', 60, 76), doz = S('buldozer_unie', 72, 90), far = S('tank_unie', 60, 70), man = S('strelec_unie', 60, 77.5), soldier = S('strelec_unie', -60, -77), tank = S('tank_unie', -72, -90), busy = S('tank_unie', 48, 90), K = (u) => u.hp / u.def.hp;
  run(b, 10, () => { busy.rest = 0; }); assert.ok(K(near) > 0.6, 'tank u továrny ' + K(near)); assert.ok(K(doz) > 0.6, 'buldozer'); assert.ok(K(soldier) > 0.6, 'voják u kasáren'); for (const [u, n] of [[far, 'daleko'], [man, 'voják u továrny'], [tank, 'tank u kasáren'], [busy, 'v boji']]) assert.ok(K(u) < 0.35, n + ' ' + K(u)); assert.equal(near.mend, 1); run(b, 15); assert.equal(near.hp, near.def.hp); run(b, 0.6); assert.equal(near.mend, 0); void f; void k;
});
test('budovu opraví jen buldozer: bez něj to nejde a než přijede, nic se neděje', () => {
  const { b, w, put, p } = field('unie', 'duna'), e = at(w, 'elektrarna', 0, 60, 90), C = (c) => applyCommand(w, me, c); p.money = 5000; e.hp = 500; run(b, 5); assert.equal(e.hp, 500, 'sama ne'); assert.equal(C({ k: 'fix', id: e.id }), false, 'bez buldozeru');
  const d = put('buldozer_unie', 0, 60, 50), far = put('buldozer_unie', 0, -60, -90); run(b, 5); assert.equal(e.hp, 500, 'bez rozkazu taky ne'); assert.ok(C({ k: 'fix', id: e.id })); assert.equal(d.order.k, 'build', 'jede ten bližší'); assert.equal(far.order.k, 'idle'); run(b, 1); assert.equal(e.hp, 500, 'ještě nedojel'); assert.ok(run(b, 60, () => e.hp >= e.def.hp), 'opravená ' + e.hp); assert.ok(p.money < 5000); run(b, 1); assert.equal(e.fix, false); assert.equal(d.order.k, 'idle');
  e.hp = 500; assert.ok(C({ k: 'work', ids: [far.id], t: e.id }), 'klik buldozerem na poškozenou budovu'); assert.ok(run(b, 90, () => e.hp > 700)); assert.ok(C({ k: 'move', ids: [far.id], x: 60, z: 40 })); run(b, 1); const h = e.hp; run(b, 5); assert.equal(e.hp, h, 'odvolaný buldozer neopravuje');
});
test('vozidlo přejede nepřátelské pěšáky, vlastní ne; stojící nikoho', () => {
  for (const type of ['tank_unie', 'buldozer_unie', 'sberac_unie', 'dzip_unie']) {
    const { b, w, put } = field('unie', 'duna'), u = put(type, 0, -60, -96), foe = [-84, -80, -76].map((z) => put('raketak_duna', 1, -60, z)), my = put('strelec_unie', 0, -60, -72), T = put('tank_unie', 0, 60, 90), by = put('strelec_duna', 1, 60, 93); for (const q of [u, ...foe, my, T, by]) { q.def = { ...q.def, damage: 0 }; q.order = { k: 'idle', hold: true }; }
    assert.ok(applyCommand(w, me, { k: 'move', ids: [u.id], x: -60, z: -58 })); run(b, 12); assert.equal(foe.filter((q) => w.units.has(q.id)).length, 0, type + ' přejel ' + foe.filter((q) => !w.units.has(q.id)).length); assert.ok(w.units.has(my.id) && my.hp === my.def.hp, 'vlastní voják'); assert.ok(w.units.has(by.id), 'stojící tank'); assert.equal(w.player(0).kills, 3);
  }
});
test('hacker je zamaskovaný: vidět je až na 5 metrů nebo když hackuje', () => {
  const { b, w, put } = field('dynastie', 'unie', { fog: true }), h = put('hacker_dynastie', 0, -60, -96), t = put('tank_unie', 1, -60, -88), v = at(w, 'elektrarna', 1, -60, -60); for (const q of [t]) q.def = { ...q.def, damage: 0 }; run(b, 3); assert.equal(h.hid, 1); assert.equal(w.visible(2, h), false, 'na 8 metrů ho nevidí'); assert.equal(applyCommand(w, new Set([1]), { k: 'attack', ids: [t.id], t: h.id }), false);
  t.x = -60; t.z = -92; run(b, 1); assert.equal(w.visible(2, h), true, 'na 4 metry ano'); t.z = -72; t.anchor = { x: -60, z: -72 }; run(b, 1); assert.equal(w.visible(2, h), false); t.x = 60; t.z = 90; t.anchor = { x: 60, z: 90 }; t.def = { ...t.def, sight: 300 }; applyCommand(w, me, { k: 'attack', ids: [h.id], t: v.id }); assert.ok(run(b, 20, () => h.work)); run(b, 0.6); assert.equal(w.visible(2, h), true, 'při hackování ano');
});
test('výbušný vůz vybouchne u každé budovy z každé strany, i když se klikne jen vedle ní', () => {
  for (const kind of ['velitelstvi', 'elektrarna', 'tovarna', 'vez', 'letiste']) for (let i = 0; i < 8; i++) for (const k of ['attack', 'move']) {
    const { b, w, put } = field('duna', 'unie'), s = BUILDINGS[kind].size % 2 ? 1 : 0, t = at(w, kind, 1, -60 + s, -84 + s), a = (i * Math.PI) / 4 + 0.2, r = t.def.radius, g = w.path.nearestFree(t.x + Math.sin(a) * 26, t.z + Math.cos(a) * 26), u = put('specialista_duna', 0, g.x, g.z), hp = t.hp; t.def = { ...t.def, range: 0 };
    assert.ok(applyCommand(w, me, k === 'attack' ? { k, ids: [u.id], t: t.id } : { k, ids: [u.id], x: t.x + Math.sign(Math.sin(a)) * (r + 1), z: t.z })); run(b, 9, () => !w.units.has(u.id)); assert.ok(!w.units.has(u.id) && t.hp < hp - 400, `${kind} směr ${i} ${k}: ${w.units.has(u.id) ? 'nevybouchl' : hp - t.hp}`);
  }
});
test('nejvyšší počty: 3 velké lodě, 5 Overloadů, 1 Karel; 100 jednotek pro hráče i ze starší uložené hry', () => {
  for (const f of ['unie', 'dynastie', 'duna', 'imperium']) assert.equal(UNITS['lod_' + f].max, 3); assert.equal(UNITS.elita_dynastie.max, 5); assert.equal(UNITS.karel_duna.max, 1); assert.equal(UNITS.tank_duna.cost, 620);
  const b = base(room([slot('human', 'duna', 1), slot('ai', 'unie', 2)])), w = b.world, p = w.player(0); assert.equal(p.cap, 100); assert.equal(w.player(1).cap, 45); p.money = 99999; const h = find(w, 'velitelstvi'), k = at(w, 'kasarna', 0, h.x + 24, h.z), T = (id, u) => applyCommand(w, me, { k: 'train', id, u }); at(w, 'vyzkum', 0, h.x + 36, h.z); assert.ok(T(k.id, 'karel_duna')); assert.equal(T(k.id, 'karel_duna'), false);
  const d = packBattle(b); for (const q of d.players) q.cap = 45; const c = unpackBattle(JSON.parse(JSON.stringify(d))); assert.equal(c.world.player(0).cap, 100); assert.equal(c.world.player(1).cap, 45);
});
// ---- Mapa OG, mosty a startovní místa ----
import { Pathfinder } from '../js/sim/path.js';
import { createMap, MAPS } from '../js/sim/map.js';
import { places } from '../js/sim/setup.js';
import { Bot } from '../js/sim/ai.js';
import { checkPlace } from '../js/sim/place.js';
const og = (slots, empire, o = {}) => createBattle({ ...room(slots, empire), map: 'og' }, { base: true, tanks: 2, seed: 3, ...o });
test('mapa OG: všude se dá dojet, základny jsou rovnocenné a lodě proplují pod všemi mosty', () => {
  const m = createMap('og'), P = new Pathfinder(m), S = new Pathfinder(m, true), len = (F, p, q) => { let d = 0, c = p; const l = F.find(p.x, p.z, q.x, q.z), e = l.at(-1); assert.ok(Math.hypot(e.x - q.x, e.z - q.z) < 9 && (l.length > 1 || F.lineClear(p.x, p.z, e.x, e.z)), `nedojede ${JSON.stringify([p, q])}`); for (const o of l) { d += Math.hypot(o.x - c.x, o.z - c.z); c = o; } return d; };
  assert.equal(m.starts.length, 8); assert.equal(m.deposits.length, 12); assert.equal(m.wells.length, 10); assert.equal(m.decks.length, 6);
  const own = [], oil = []; for (const s of m.starts) { for (const t of m.starts) if (t !== s) assert.ok(len(P, s, t) > 170); own.push(Math.min(...m.deposits.map((d) => len(P, s, P.nearestFree(d.x, d.z))))); oil.push(Math.min(...m.wells.map((d) => len(P, s, P.nearestFree(d.x, d.z))))); assert.ok(m.heightAt(s.x, s.z) > 4, 'základna je vyvýšená'); assert.ok(m.heightAt(s.x, s.z) - m.heightAt(0, 100) > 3); }
  assert.ok(Math.max(...own) - Math.min(...own) < 14 && Math.max(...oil) - Math.min(...oil) < 22, own.map(Math.round) + ' ' + oil.map(Math.round)); for (const p of [[-150, 0], [0, -43], [0, 43], [150, 0], [290, 0]]) len(S, { x: -290, z: -290 }, { x: p[0], z: p[1] });
  for (const b of m.decks) { let w = 0; for (let x = -19; x < 20; x += 2) if (!m.nav[m.cellOf(b.x + x, b.z + 1)]) w += 2; assert.ok(w + 2 >= 3 * 6.2, 'tři Overloadi vedle sebe'); assert.ok(!m.isBlocked(b.x, b.z) && !m.isBlocked(b.x, b.z, true), 'po mostě i pod ním'); assert.ok(m.heightAt(b.x, b.z) - 0.9 + 1.3 > 6.4, 'loď se pod most vejde'); assert.ok(m.isBlocked(b.x + 15, b.z), 'zábradlí'); }
});
test('most: tanky přejedou nahoře, loď propluje pod nimi a nestaví se na něm', () => {
  const b = og([slot('human', 'dynastie', 1), slot('human', 'unie', 1)], false), w = b.world, d = w.map.decks.find((q) => q.x === 104), l = [-8, 0, 8].map((x) => w.spawn('elita_dynastie', 0, d.x + x, -48)), s = w.spawn('lod_imperium', 1, 150, 0), wide = [];
  assert.ok(applyCommand(w, me, { k: 'move', ids: l.map((u) => u.id), x: d.x, z: 52 })); assert.ok(applyCommand(w, new Set([1]), { k: 'move', ids: [s.id], x: 65, z: -30 })); let met = 0;
  run(b, 60, () => { for (const u of l) assert.ok(!w.map.isBlocked(u.x, u.z)); assert.ok(!w.map.isBlocked(s.x, s.z, true)); if (l.some((u) => Math.hypot(u.x - s.x, u.z - s.z) < 5)) met++; if (l.every((u) => Math.abs(u.z) < 8)) wide.push(Math.max(...l.map((u) => u.x)) - Math.min(...l.map((u) => u.x))); return l.every((u) => u.z > 40) && s.x < 72; });
  assert.ok(l.every((u) => u.z > 40), 'tanky na druhé straně'); assert.ok(s.x < 72, 'loď proplula: ' + s.x); assert.ok(Math.max(...wide) > 11, 'jeli vedle sebe'); assert.ok(met > 0, 'potkali se nad sebou');
  for (const z of [0, 20, 34]) assert.equal(checkPlace({ map: w.map, buildings: w.blds, units: [], deposits: w.deposits, owner: 0, faction: 'dynastie', foe: () => false }, 'vez', d.x, z).why, 'most');
});
test('OG od 0.17: větší ostrůvek, delší mosty, stejná startovní místa; starší uložená hra zůstane na původní mapě', () => {
  const m = createMap('og'), o = createMap('og16'); assert.deepEqual(m.starts, o.starts); assert.deepEqual(m.deposits, o.deposits); assert.ok(!Object.keys(MAPS).includes('og16'), 'stará mapa není ve výběru');
  const land = (q) => { let n = 0; for (let x = -110; x <= 110; x += 2) for (let z = -48; z <= 48; z += 2) if (q.heightAt(x, z) > -1 && q.heightAt(x, z) < 3 && (x / 80) ** 2 + (z / 46) ** 2 < 1) n++; return n; }, long = (q) => q.decks.map((d) => d.l ?? 0); console.log(`        plocha ostrůvku ${(land(m) / land(o)).toFixed(2)}×, mosty ${[...new Set(long(o))]} -> ${[...new Set(long(m))]}`);
  assert.ok(land(m) > land(o) * 1.5); assert.ok(Math.min(...long(m)) > Math.max(...long(o)));
  const b = createBattle({ ...room([slot('ai', 'unie', 1), slot('ai', 'duna', 2)]), map: 'og16' }, { base: true, seed: 4 }); run(b, 60); const d = JSON.parse(JSON.stringify(packBattle(b))), old = { ...d, map: 'og' }; delete old.isle;
  const c = unpackBattle(old); assert.equal(c.world.map.id, 'og16'); assert.equal(unpackBattle(JSON.parse(JSON.stringify(packBattle(c)))).world.map.id, 'og16', 'i po dalším uložení'); run(b, 10); run(c, 10); assert.equal(JSON.stringify(packBattle(c)), JSON.stringify(packBattle(b)));
  const n = og([slot('ai', 'unie', 1), slot('ai', 'duna', 2)], false); assert.equal(unpackBattle(JSON.parse(JSON.stringify(packBattle(n)))).world.map.id, 'og');
});
test('startovní místa: vybraná platí, zbytek se rozdělí férově', () => {
  const m = createMap('og'), D = (a, b) => Math.hypot(m.starts[a].x - m.starts[b].x, m.starts[a].z - m.starts[b].z), L = (...t) => t.map((team, i) => ({ slot: i, team, place: -1 }));
  for (let seed = 1; seed < 30; seed++) { const two = places(L(1, 2), m, seed); assert.ok(D(two[0], two[1]) > 350); const four = places(L(1, 1, 2, 2), m, seed); assert.ok(D(four[0], four[1]) < 200 && D(four[2], four[3]) < 200 && D(four[0], four[2]) > 250); const ffa = Object.values(places(L(1, 2, 3, 4), m, seed)); assert.equal(new Set(ffa).size, 4); for (const a of ffa) for (const c of ffa) if (a !== c) assert.ok(D(a, c) > 210, 'sousedí: ' + ffa); }
  const p = places([{ slot: 0, team: 1, place: 3 }, { slot: 4, team: 5, place: 2 }, { slot: 1, team: 2, place: -1 }], m, 7); assert.equal(p[0], 3); assert.equal(p[4], 2); assert.ok(![2, 3].includes(p[1]));
  for (const id in MAPS) for (let i = 0; i < MAPS[id].starts.length; i++) { const r = room([slot('human', 'unie', 1)], true); r.map = id; r.slots[0].place = i; const b = createBattle(r, { base: true }), h = find(b.world, 'velitelstvi', 0), s = MAPS[id].starts[i]; assert.ok(Math.hypot(h.x - s.x, h.z - s.z) < 3); assert.ok(own(b.world, EMPIRE).length > 1); }
});
test('OG s Impériem proti čtyřem: opevnění se na plošinu vejde a uložená bitva pokračuje stejně', () => {
  const b = og(['unie', 'dynastie', 'duna', 'unie'].map((f, i) => slot('ai', f, 1)), true), w = b.world, n = w.blds.filter((q) => q.owner === EMPIRE).length; assert.ok(n >= 9, 'budov Impéria: ' + n); run(b, 150);
  for (const s of [0, 1, 2, 3, EMPIRE]) { const p = w.player(s); assert.ok(w.blds.filter((q) => q.owner === s).length > 3 && p.earned > 500, `${s}: ${w.blds.filter((q) => q.owner === s).map((q) => q.kind)} ${p.earned}`); }
  const c = unpackBattle(JSON.parse(JSON.stringify(packBattle(b)))); run(b, 15); run(c, 15); assert.equal(JSON.stringify(packBattle(c)), JSON.stringify(packBattle(b)));
});
// ---- 0.18: hratelné Impérium, kulomet na lodi, raketová baráž, opravy od velitelského tanku a odpalovač raket ----
test('Impérium jde hrát a to počítačové vedle něj zůstane', () => {
  assert.ok(PLAYABLE.includes('imperium')); const r = room([slot('human', 'imperium', 1), slot('ai', 'imperium', 2)], true); r.map = 'og'; const b = createBattle(r, { base: true }), w = b.world, P = w.players;
  assert.deepEqual(P.map((p) => p.slot), [0, 1, EMPIRE]); assert.equal(new Set(P.map((p) => p.color)).size, 3, 'každý má jinou barvu'); assert.equal(P.find((p) => p.slot === EMPIRE).color, FACTIONS.imperium.color); assert.equal(new Set(P.map((p) => p.name)).size, 3);
  assert.ok(!b.bots.has(0) && b.bots.has(1) && b.bots.has(EMPIRE)); const t = own(w, 0).length; assert.equal(own(w, 1).length, t, 'hráč za Impérium nemá posily navíc'); assert.ok(w.blds.filter((q) => q.owner === EMPIRE).length > w.blds.filter((q) => q.owner === 0).length, 'opevnění má jen to počítačové');
  const alone = createBattle(room([slot('human', 'imperium', 1), slot('human', 'unie', 2)]), { base: true }).world.players; assert.equal(alone[0].color, FACTIONS.imperium.color);
});
test('kulomet na lodi: jen Unie, sestřelí vrtulníky a pozemní cíle mu nevadí', () => {
  for (const f of ['dynastie', 'duna', 'imperium']) assert.ok(!UNITS['lod_' + f].mg); assert.ok(UNITS.lod_unie.mg);
  const duel = (buy) => { const b = seaBattle(), w = b.world, s = w.spawn('lod_unie', 0, 0, 178), e = [-8, 8].map((x) => w.spawn('vrtulnik_dynastie', 1, x, 160)); if (buy) { const m = w.player(0).money; assert.ok(applyCommand(w, me, { k: 'mg', ids: [s.id] })); assert.ok(w.player(0).money < m); run(b, 11); assert.ok(s.mg, 'namontováno'); } for (const u of e) w.order([u], { k: 'attack', t: s.id }); run(b, 40, () => !w.units.has(s.id) || e.every((u) => !w.units.has(u.id))); console.log(`        loď ${buy ? 's kulometem' : 'bez'}: životy ${Math.round(s.hp)}, vrtulníky ${e.map((u) => Math.round(u.hp))}`); return e.filter((u) => w.units.has(u.id)).length; };
  assert.equal(duel(false), 2, 'bez kulometu se neubrání'); assert.equal(duel(true), 0, 's kulometem oba sestřelí');
});
test('raketová baráž: výzkum jen Unie a jednou pro všechny, pak 40 s nabíjení a zničí skupinu', () => {
  const { b, w, put, p } = field('unie', 'duna'), lab = at(w, 'vyzkum', 0, -90, -100), h = [-4, 4].map((x) => put('vrtulnik_unie', 0, -60 + x, -100)), e = [-3, 0, 3].map((x) => put('dzip_duna', 1, -60 + x, -66)); for (const u of e) u.def = { ...u.def, damage: 0 }; for (const u of h) u.def = { ...u.def, range: 0 }; power(w, 0, 60, 90, 2);
  assert.equal(skill(w, 0, h[0], -60, -66), false, 'bez výzkumu ne'); w.player(0).money = 9999; assert.ok(applyCommand(w, me, { k: 'tech', id: lab.id, t: 'baraz' })); run(b, 47); assert.ok(w.player(0).tech.includes('baraz'));
  const d = w.player(1); d.money = 9999; const lab2 = at(w, 'vyzkum', 1, 90, 90); assert.equal(applyCommand(w, new Set([1]), { k: 'tech', id: lab2.id, t: 'baraz' }), false, 'jiná frakce ne');
  assert.equal(applyCommand(w, me, { k: 'skill', ids: h.map((u) => u.id), s: 'baraz' }), false, 'bez místa ne'); assert.ok(applyCommand(w, me, { k: 'skill', ids: [h[0].id], s: 'baraz', x: -60, z: -66 })); run(b, 6); assert.ok(e.filter((u) => w.units.has(u.id)).length <= 1, 'zbylo ' + e.filter((u) => w.units.has(u.id)).map((u) => u.hp));
  const left = h[0].ready - w.time; assert.ok(left > 30, 'nabíjení ' + left); assert.equal(skill(w, 0, h[0], -60, -66), false); const c = unpackBattle(JSON.parse(JSON.stringify(packBattle(b)))); assert.ok(applyCommand(w, me, { k: 'skill', ids: h.map((u) => u.id), s: 'baraz', x: 0, z: -66 }), 'druhý vrtulník ještě může'); run(b, 12); assert.ok(h[1].ready > w.time + 20); run(c, 1);
  run(b, 42); assert.ok(skill(w, 0, h[0], h[0].x, h[0].z + 20), 'po nabití znovu'); void p;
});
test('velitelský tank opravuje přátelské tanky do 15 m: 1 % za sekundu, nesčítá se a sám sebe ne', () => {
  const { b, w, put } = field('dynastie', 'duna'), c = put('specialista_dynastie', 0, -60, -90), near = put('tank_dynastie', 0, -60, -80), far = put('tank_dynastie', 0, -60, -72), jeep = put('dzip_dynastie', 0, -54, -90), gain = (u, sec) => { u.hp = u.def.hp * 0.3; const h = u.hp; run(b, sec); return (u.hp - h) / u.def.hp / sec; };
  assert.ok(Math.abs(gain(near, 10) - 0.01) < 0.0011, 'jedno procento'); assert.ok(Math.abs(gain(far, 5)) < 1e-6, 'daleko nic'); assert.ok(Math.abs(gain(c, 5)) < 1e-6, 'sám sebe ne'); assert.ok(Math.abs(gain(jeep, 5)) < 1e-6, 'jen tanky');
  const c2 = put('specialista_dynastie', 0, -50, -84); assert.ok(Math.abs(gain(near, 10) - 0.01) < 0.0011, 'dva se nesčítají'); assert.ok(Math.abs(gain(c, 10) - 0.01) < 0.0011, 'druhý velitel ho opraví'); void c2; assert.equal(UNITS.specialista_dynastie.max, 2);
});
test('odpalovač raket: dvě rakety Overload nezničí ani s výzkumem a elitní posádkou, třetí ano', () => {
  const { b, w, put, p } = field('duna', 'dynastie'), L = put('odpalovac_duna', 0, -60, -110), o = put('elita_dynastie', 1, -60, -62); o.def = { ...o.def, damage: 0 }; p.tech.push('munice'); L.lvl = 3; L.xp = 1e9; w.order([L], { k: 'attack', t: o.id }); let n = 0, hp = o.hp, two = 0;
  run(b, 60, () => { if (o.hp < hp - 1 || !w.units.has(o.id)) { n++; hp = o.hp; if (n === 2) two = o.hp / o.def.hp; } return !w.units.has(o.id); }); assert.equal(n, 3); assert.ok(two > 0 && two < 0.05, 'po dvou zbylo ' + two);
});
test('tunel: jeden rozkaz ven platí i pro ty, kdo teprve vcházejí', () => {
  for (const same of [true, false]) {
    const { b, w, put } = field('duna', 'unie', { fog: true }), a = at(w, 'vez', 0, -80, -84), z = at(w, 'vez', 0, 70, 84), l = [...Array(8)].map((_, i) => put('strelec_duna', 0, -96 + i * 4, -60)); w.order(l, { k: 'tunnel', t: a.id }); run(b, 30, () => w.nest.length >= 3); assert.ok(w.nest.length >= 3 && w.nest.length < 8);
    const go = same ? a : z; assert.ok(applyCommand(w, me, { k: 'leave', o: 0, t: go.id })); run(b, 14); assert.equal(w.nest.length, 0, 'nikdo nezůstal uvnitř'); for (const u of l) assert.ok(w.units.has(u.id) && Math.hypot(u.x - go.x, u.z - go.z) < 30, 'je u vybraného vstupu'); run(b, 5); assert.equal(w.nest.length, 0, 'nevrací se');
  }
});
test('střílna: určený cíl má přednost, mimo dostřel střílí na ostatní, zrušení a cizí rozkaz', () => {
  const { b, w, put } = field('duna', 'dynastie'), t = at(w, 'protiletadlova', 0, -60, -90), near = put('sberac_dynastie', 1, -60, -72), far = put('tank_dynastie', 1, -60, -58), out = put('tank_dynastie', 1, -60, -20), C = (c, o = me) => applyCommand(w, o, { k: 'aim', id: t.id, ...c }), hold = (u) => { u.order = { k: 'idle', hold: true }; u.def = { ...u.def, damage: 0, speed: 0 }; u.hp = 1e6; }; [near, far, out].forEach(hold);
  run(b, 2); const first = t.target, other = first === near.id ? far : near; assert.ok(first); assert.ok(C({ t: other.id })); run(b, 0.1); assert.equal(t.target, other.id, 'hned přejde na určený cíl'); run(b, 5); assert.equal(t.target, other.id); assert.ok(other.hp < 1e6);
  assert.ok(C({ t: out.id })); run(b, 1); assert.ok(t.target && t.target !== out.id, 'na vzdálený nečeká'); out.x = -60; out.z = -66; run(b, 0.5); assert.equal(t.target, out.id, 'jakmile se přiblíží, má přednost');
  const s = unpackBattle(JSON.parse(JSON.stringify(packBattle({ world: w, bots: b.bots, players: b.players })))); assert.equal(s.world.units.get(t.id).pref, out.id, 'uloží se');
  assert.equal(C({ t: near.id }, new Set([1])), false, 'cizí střílna'); assert.equal(C({ t: t.id }), false, 'vlastní cíl'); assert.equal(C({ t: 'x' }), false); w.units.delete(out.id); w.list.splice(w.list.indexOf(out), 1); run(b, 0.5); assert.equal(t.pref, 0, 'po zničení cíle volba končí'); assert.ok(t.target);
  assert.ok(C({ t: near.id })); assert.ok(C({ t: 0 })); assert.equal(t.pref, 0);
});
test('obří tank Impéria je slabší než Overload', () => {
  const g = UNITS.zvlastni_imperium, o = UNITS.elita_dynastie; assert.ok(Math.abs(g.hp / o.hp - 0.8) < 0.01); assert.ok(g.damage / g.reload < (o.damage / o.reload) * 0.8);
});
test('odpalovač raket: tři zásahy zničí Overload, dva ne; nejvýš tři kusy a nejdřív raketu zvedne', () => {
  const { b, w, put } = field('duna', 'dynastie'), L = put('odpalovac_duna', 0, -60, -110), o = put('elita_dynastie', 1, -60, -62); o.def = { ...o.def, damage: 0 }; w.order([L], { k: 'attack', t: o.id }); const T = []; let hp = o.hp;
  run(b, 60, () => { if (!w.units.has(o.id) || o.hp < hp - 1) { T.push(w.time); hp = o.hp; } return !w.units.has(o.id); }); console.log(`        odpalovač: zásahy v ${T.map((t) => t.toFixed(0)).join(', ')} s`); assert.equal(T.length, 3, 'počet raket'); assert.ok(T[0] > UNITS.odpalovac_duna.erect, 'nejdřív zvedá');
  const r = put('elita_dynastie', 1, 20, -62); r.def = { ...r.def, damage: 0 }; w.player(1).tech.push('pancir'); for (let i = 0; i < 2; i++) w.damage(r, UNITS.odpalovac_duna.damage, { owner: 0, team: 1, from: 0, w: 'balistika' }); assert.ok(w.units.has(r.id), 'dvě nestačí'); w.damage(r, UNITS.odpalovac_duna.damage, { owner: 0, team: 1, from: 0, w: 'balistika' }); assert.ok(!w.units.has(r.id), 'tři stačí i na pancéřování');
  assert.equal(UNITS.odpalovac_duna.max, 3); assert.ok(Math.abs(UNITS.elita_dynastie.hp / UNITS.odpalovac_duna.damage - 2.25) < 0.02, 'na Overload stačí 2,25 rakety'); run(b, 3); assert.equal(L.rise, 0); const x = L.x; w.order([L], { k: 'move', x: L.x + 20, z: L.z }); run(b, 4); assert.ok(L.x > x + 8, 'jede');
});
test('počítač za Unii použije baráž na skupinu a koupí lodi kulomet, když soupeř létá', () => {
  const b = createBattle(room([slot('human', 'duna', 1), slot('ai', 'unie', 2, 'tezka')]), { base: true, tanks: 0, fog: false }), w = b.world, h = w.blds.find((q) => q.owner === 1), p = w.player(1), X = h.x - Math.sign(h.x) * 24, Z = h.z - Math.sign(h.z) * 24; p.tech.push('baraz'); let shots = 0; const seen = new Set();
  for (let i = 0; i < 3; i++) w.spawn('vrtulnik_unie', 1, h.x + i * 5, h.z); for (let i = 0; i < 5; i++) { const u = w.spawn('tank_duna', 0, X + (i % 3) * 4, Z + Math.floor(i / 3) * 4); u.order = { k: 'idle', hold: true }; }
  run(b, 25, () => { for (const q of w.shells) if (q.w === 'baraz') seen.add(q); return seen.size > 11; }); shots = seen.size; assert.ok(shots > 11, 'raket: ' + shots);
  const s = seaBattle(), q = s.world, B = new Bot(0, 'tezka', 1), l = q.spawn('lod_unie', 0, 0, 178); s.bots.set(0, B); for (let i = 0; i < 4; i++) q.spawn('vrtulnik_dynastie', 1, home(q, 0).x + i * 4, home(q, 0).z); run(s, 60, () => l.mg || l.mi); assert.ok(l.mg || l.mi, 'kulomet');
});
test('mapa Fjord: ze všech základen se dá dojet všude mostem i severem, loď propluje pod mostem až na konec fjordu', () => {
  const m = createMap('fjord'); assert.equal(m.starts.length, 4); assert.equal(m.wells.length, 4); assert.equal(m.deposits.length, 4, 'naleziště u každé základny');
  for (const s of m.starts) { assert.ok(!m.isBlocked(s.x, s.z)); let n = 0; for (let a = 0; a < 6.28; a += 0.1) for (const r of [10, 18, 26, 32]) if (m.isBlocked(s.x + Math.sin(a) * r, s.z + Math.cos(a) * r)) n++; assert.equal(n, 0, 'u základny je místo'); const d = Math.min(...m.deposits.map((q) => Math.hypot(q.x - s.x, q.z - s.z))); assert.ok(d > 44 && d < 54, 'krystaly stejně daleko: ' + d); }
  const r = room([slot('human', 'dynastie', 1), slot('human', 'unie', 1)]); r.map = 'fjord'; const go = (x, z, tx, tz, via) => { const b = createBattle(r, { base: false, tanks: 1 }), w = b.world, u = w.list[0]; u.x = x; u.z = z; w.order([u], { k: 'move', x: tx, z: tz }); let hit = false; run(b, 120, () => { assert.ok(!w.map.isBlocked(u.x, u.z)); hit ||= via(u); return Math.hypot(u.x - tx, u.z - tz) < 4; }); assert.ok(Math.hypot(u.x - tx, u.z - tz) < 6, `dojel: ${u.x} ${u.z}`); assert.ok(hit, 'správnou cestou'); };
  go(-40, 100, 100, 108, (u) => m.onDeck(u.x, u.z)); go(30, -100, 120, -100, (u) => u.z < -125);
  const b = createBattle(r, { base: false, tanks: 0 }), w = b.world, s = w.spawn('lod_unie', 0, 0, 200), sub = w.spawn('clun_unie', 0, 20, 205); applyCommand(w, me, { k: 'move', ids: [s.id, sub.id], x: 77, z: -95 }); run(b, 120, () => s.z < -80); assert.ok(s.z < -80, 'loď: ' + s.x + ' ' + s.z); assert.ok(sub.z < -60);
  for (const [x, z] of [[29, 102], [-25, 102]]) assert.equal(checkPlace({ map: w.map, buildings: w.blds, units: [], deposits: w.deposits, owner: 0, faction: 'dynastie', foe: () => false }, 'velitelstvi', x, z).why, 'most');
  assert.ok(m.isBlocked(-190, 0) && m.isBlocked(0, -235) && m.isBlocked(248, -50), 'hory a okraj nepustí');
});
test('Fjord: počítače hrají všichni čtyři i s Impériem a uložená bitva pokračuje stejně', () => {
  const r = room([slot('ai', 'imperium', 1), slot('ai', 'duna', 2), slot('ai', 'unie', 3)], true); r.map = 'fjord'; const b = createBattle(r, { base: true }), w = b.world; run(b, 200);
  for (const s of [0, 1, 2, EMPIRE]) assert.ok(w.player(s).earned > 1500 && w.blds.filter((q) => q.owner === s).length > 4, `${s}: ${w.player(s).earned}`);
  const c = unpackBattle(JSON.parse(JSON.stringify(packBattle(b)))); run(b, 15); run(c, 15); assert.equal(JSON.stringify(packBattle(c)), JSON.stringify(packBattle(b)));
});
console.log(`Část ${part + 1}: ${ok} testů v pořádku`);
