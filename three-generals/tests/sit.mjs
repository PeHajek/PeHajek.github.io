// Testy síťové vrstvy bez prohlížeče (hostitel + klienti přes umělé spojení).
import assert from 'node:assert/strict';
import { Host } from '../js/net/host.js';
import { ClientWorld } from '../js/net/clientWorld.js';
import { VERSION } from '../js/version.js';

let ok = 0; const test = (n, f) => { f(); ok++; console.log('  OK  ' + n); };
function setup(people, opts = { tanks: 5, base: false }) {
  let now = 1000; const host = new Host({ people, ...opts, now: () => now });
  const mk = (name, token, local = false, v = VERSION) => {
    const c = { got: [], bytes: 0, world: null, room: null, slot: -1 };
    const link = { local, buffered: () => 0, close() { c.closed = true; }, send(m) {
      const s = JSON.stringify(m); c.bytes += s.length; m = JSON.parse(s); c.got.push(m);
      if (m.k === 'battle') c.world = new ClientWorld(100); if (m.k === 'snap') { c.world.apply(m, now); c.snaps = (c.snaps || 0) + 1; }
      if (m.k === 'room') c.room = m; if (m.k === 'welcome') c.slot = m.slot; if (m.k === 'status') { c.status = m; if (c.world) c.world.paused = m.paused; } if (m.k === 'reject') c.reject = m.why;
    } };
    host.addLink(link); c.send = (m) => link.onmessage(m); c.drop = () => link.onclose();
    c.send({ k: 'hello', v, name, token }); return c;
  };
  const run = (sec, cs = []) => { for (let i = 0; i < sec * 20; i++) { now += 50; host.tick(); for (const c of cs) { c.send({ k: 'ping', t: 0 }); c.world?.advance(now, 50); } } };
  return { host, mk, run };
}
const same = (host, c) => {
  const w = host.battle.world; assert.equal([...c.world.units.values()].filter((u) => !u.gone).length, w.list.length);
  for (const u of w.list) { const h = c.world.units.get(u.id).hist.at(-1); assert.ok(Math.hypot(h.x - u.x, h.z - u.z) < 0.03, 'poloha sedí'); assert.equal(h.hp, Math.max(1, Math.round(u.hp))); }
};

test('špatná verze, plná místnost a běžící hra se odmítnou', () => {
  const { host, mk } = setup(2); mk('A', 'a', true);
  assert.equal(mk('X', 'x', false, '0.0.0').reject, 'version');
  mk('B', 'b'); mk('C', 'c'); assert.equal(mk('D', 'd').reject, 'full');
  assert.equal(host.room.slots.filter((s) => s.online).length, 3);
});
test('klient nesmí měnit cizí místa ani spustit hru', () => {
  const { host, mk } = setup(2); const a = mk('A', 'a', true), b = mk('B', 'b');
  b.send({ k: 'slot', i: 0, s: { faction: 'duna' } }); b.send({ k: 'start' }); b.send({ k: 'mode', mode: 'duel' });
  assert.equal(host.room.slots[0].faction, 'unie'); assert.equal(host.state, 'lobby'); assert.equal(host.room.mode, 'koop');
  b.send({ k: 'me', s: { faction: 'duna', team: 2 } }); assert.equal(host.room.slots[1].faction, 'duna'); assert.ok(a.room);
});
for (const n of [1, 2, 3]) test(`stav u ${n} hráčů je po boji stejný jako u hostitele`, () => {
  const { host, mk, run } = setup(n); const cs = [mk('A', 'a', true)]; if (n > 1) cs.push(mk('B', 'b')); if (n > 2) cs.push(mk('C', 'c'));
  cs[0].send({ k: 'start' }); assert.equal(host.state, 'play'); assert.equal(host.battle.world.list.length, n * 5 + n * 5);
  for (const c of cs) { const ids = [...c.world.units.values()].filter((u) => u.owner === c.slot).map((u) => u.id); assert.equal(ids.length, 5); c.send({ k: 'cmd', c: { k: 'amove', ids, x: 60, z: 70 } }); }
  run(45, cs); assert.ok(host.battle.world.wrecks.length > 0, 'bojovalo se');
  if (host.steps % 2) run(0.05, cs); for (const c of cs) { same(host, c); assert.equal(c.world.wrecks.length + c.world.queue.filter((x) => x.e[0] === 'k').length, host.battle.world.wrecks.length); }
  if (n > 1) console.log(`        po síti ${(cs[1].bytes / 45 / 1024).toFixed(1)} kB/s, ${(cs[1].snaps / 45).toFixed(1)} snímků/s`);
});
test('výpadek zastaví hru, počítač převezme, hráč se vrátí', () => {
  const { host, mk, run } = setup(2); const a = mk('A', 'a', true), b = mk('B', 'b'); a.send({ k: 'start' }); run(1, [a, b]);
  b.drop(); assert.ok(host.isPaused()); assert.deepEqual(a.status.waiting, [1]); const t = host.battle.world.time; run(1, [a]); assert.equal(host.battle.world.time, t);
  a.send({ k: 'drop', slot: 1, choice: 'ai' }); assert.ok(!host.isPaused()); run(3, [a]);
  const b2 = mk('B', 'b'); assert.equal(b2.slot, 1); assert.ok(!host.battle.bots.has(1)); run(0.1, [a, b2]); if (host.steps % 2) run(0.05, [a, b2]); same(host, b2);
  const id = host.battle.world.list.find((u) => u.owner === 1).id; b2.send({ k: 'cmd', c: { k: 'stop', ids: [id] } }); assert.equal(host.battle.world.units.get(id).order.k, 'idle');
});
test('armádu lze předat spojenci, ne soupeři', () => {
  const { host, mk, run } = setup(2); const a = mk('A', 'a', true), b = mk('B', 'b'); a.send({ k: 'start' }); run(0.2, [a, b]);
  const id = host.battle.world.list.find((u) => u.owner === 1).id; b.drop();
  a.send({ k: 'drop', slot: 1, choice: 0 }); assert.ok(!host.isPaused()); a.send({ k: 'cmd', c: { k: 'move', ids: [id], x: 0, z: 60 } });
  assert.equal(host.battle.world.units.get(id).order.k, 'move');
  mk('B', 'jiny-klic'); a.send({ k: 'cmd', c: { k: 'stop', ids: [id] } }); assert.equal(host.battle.world.units.get(id).order.k, 'move', 'po návratu už nevelím');
});
test('tiché spojení se po 6 s označí jako výpadek; pauza od kohokoli', () => {
  const { host, mk, run } = setup(3); const a = mk('A', 'a', true), b = mk('B', 'b'), c = mk('C', 'c'); a.send({ k: 'start' });
  c.send({ k: 'pause', on: true }); assert.ok(host.isPaused()); a.send({ k: 'pause', on: false }); assert.ok(!host.isPaused());
  run(7, [a, b]); assert.deepEqual(host.waiting(), [2]);
});
test('konec bitvy uvidí hostitel i klient', () => {
  const { host, mk, run } = setup(2); const a = mk('A', 'a', true), b = mk('B', 'b'); a.send({ k: 'start' }); run(1, [a, b]);
  for (const u of [...host.battle.world.list]) if (u.team === 4) host.battle.world.damage(u, 1e6, { owner: 0, from: 0 });
  run(1, [a, b]); assert.equal(a.world.over?.team, 1); assert.equal(b.world.over?.team, 1);
});
test('zahlcení příkazy hostitel přibrzdí', () => {
  const { host, mk, run } = setup(2); const a = mk('A', 'a', true), b = mk('B', 'b'); a.send({ k: 'start' }); run(0.1, [a, b]);
  const c = [...host.clients].find((x) => x.slot === 1); for (let i = 0; i < 500; i++) b.send({ k: 'cmd', c: { k: 'stop', ids: [1] } }); assert.ok(c.budget < 1);
});
test('základna: každý vidí budovy všech, ale jen své peníze a výrobu', () => {
  const { host, mk, run } = setup(2, {}); const a = mk('A', 'a', true), b = mk('B', 'b'); a.send({ k: 'mode', mode: 'duel' }); a.send({ k: 'start' }); run(1, [a, b]);
  const w = host.battle.world, h = w.blds.find((x) => x.owner === 1); assert.deepEqual(Object.keys(b.world.me), ['1']); assert.deepEqual(Object.keys(a.world.me), ['0']);
  b.send({ k: 'cmd', c: { k: 'build', o: 1, b: 'tovarna', x: h.x + 16, z: h.z } }); b.send({ k: 'cmd', c: { k: 'build', o: 0, b: 'tovarna', x: 60, z: 84 } }); run(16, [a, b]);
  const f = w.blds.find((x) => x.kind === 'tovarna'); assert.equal(w.blds.filter((x) => x.kind === 'tovarna').length, 1); b.send({ k: 'cmd', c: { k: 'train', id: f.id, u: 'buvol' } }); a.send({ k: 'cmd', c: { k: 'cancel', id: f.id, i: 0 } }); run(3, [a, b]);
  assert.equal(b.world.me[1].b[f.id].q.length, 1); if (host.steps % 2) run(0.05, [a, b]);
  for (const c of [a, b]) { assert.equal(c.world.blds.size, w.blds.length); assert.equal(c.world.blds.get(f.id).prog, 1); assert.equal(c.world.deposits.size, 12); }
  assert.equal(b.world.me[1].m, Math.floor(w.player(1).money)); w.damage(f, 1e9, { owner: 0, from: 0 }); run(1, [a, b]); for (const c of [a, b]) { assert.equal(c.world.blds.has(f.id), false); assert.equal(c.world.rubble.length, 1); }
  b.drop(); a.send({ k: 'drop', slot: 1, choice: 'ai' }); run(5, [a]); const b2 = mk('B', 'b'); run(0.3, [a, b2]); assert.equal(b2.world.blds.size, w.blds.length); assert.ok(b2.world.me[1]);
});
test('značky dostane jen spojenec', () => {
  const { mk, run } = setup(3, {}); const a = mk('A', 'a', true), b = mk('B', 'b'), c = mk('C', 'c'); a.send({ k: 'mode', mode: 'dva' }); a.send({ k: 'start' }); run(0.2, [a, b, c]); b.send({ k: 'mark', x: 5, z: 6 }); b.send({ k: 'mark', x: 'a', z: 6 });
  const n = (p) => p.got.filter((m) => m.k === 'mark').length; assert.deepEqual([n(a), n(b), n(c)], [1, 1, 0]);
});
test('objem dat v plné bitvě se základnami', () => {
  const { host, mk, run } = setup(3, {}); const a = mk('A', 'a', true), b = mk('B', 'b'), c = mk('C', 'c'); a.send({ k: 'start' }); run(0.5, [a, b, c]);
  c.drop(); a.send({ k: 'drop', slot: 2, choice: 'ai' }); run(200, [a, b]); const n = b.bytes; run(40, [a, b]); const k = (b.bytes - n) / 40 / 1024; console.log(`        ${host.battle.world.list.length} jednotek, ${host.battle.world.blds.length} budov: ${k.toFixed(1)} kB/s`); assert.ok(k < 60);
});
console.log(`\nSíť: ${ok} testů v pořádku`);
