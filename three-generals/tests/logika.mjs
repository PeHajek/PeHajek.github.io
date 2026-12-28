// Testy herní logiky bez prohlížeče: node logika.mjs
import assert from 'node:assert/strict';
import { createBattle } from '../js/sim/setup.js';
import { applyCommand } from '../js/sim/commands.js';
import { STEP } from '../js/sim/world.js';

let ok = 0;
const test = (name, fn) => { fn(); ok++; console.log('  OK  ' + name); };
const slot = (type, faction, team, difficulty = 'stredni') => ({ type, faction, team, difficulty, name: faction });
const room = (slots, empire = false, difficulty = 'stredni') => ({
  map: 'jezero', slots: [...slots, ...Array(3 - slots.length).fill(slot('empty', 'unie', 1))], empire: { on: empire, difficulty },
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
    assert.equal(own(b.world, 3).length, 5 * n, 'Impérium se přizpůsobí počtu hráčů');
  }
});
test('skupina dojede přes celou mapu a nevjede do skály', () => {
  const b = createBattle(room([slot('human', 'unie', 1)]));
  const w = b.world, ids = w.list.map((u) => u.id);
  assert.ok(applyCommand(w, new Set([0]), { k: 'move', ids, x: 84, z: 84 }));
  run(b, 90, () => { for (const u of w.list) assert.ok(!w.map.isBlocked(u.x, u.z)); return w.list.every((u) => u.order.k === 'idle'); });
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
console.log(`\nLogika: ${ok} testů v pořádku`);
