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
      if (m.k === 'battle') c.world = new ClientWorld(100, Object.fromEntries(m.players.map((p) => [p.slot, p.faction]))); if (m.k === 'snap') { c.world.apply(m, now); c.snaps = (c.snaps || 0) + 1; }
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
  mk('B', 'b'); mk('C', 'c'); mk('D', 'd'); assert.equal(mk('E', 'e').reject, 'full');
  assert.equal(host.room.slots.filter((s) => s.online).length, 4);
});
test('klient nesmí měnit cizí místa ani spustit hru', () => {
  const { host, mk } = setup(2); const a = mk('A', 'a', true), b = mk('B', 'b');
  b.send({ k: 'slot', i: 0, s: { faction: 'duna' } }); b.send({ k: 'start' }); b.send({ k: 'mode', mode: 'duel' });
  assert.equal(host.room.slots[0].faction, 'unie'); assert.equal(host.state, 'lobby'); assert.equal(host.room.mode, 'koop');
  b.send({ k: 'me', s: { faction: 'duna', team: 2 } }); assert.equal(host.room.slots[1].faction, 'duna'); assert.ok(a.room);
});
for (const n of [1, 2, 3, 4]) test(`stav u ${n} hráčů je po boji stejný jako u hostitele`, () => {
  const { host, mk, run } = setup(n); const cs = [mk('A', 'a', true)]; if (n > 1) cs.push(mk('B', 'b')); if (n > 2) cs.push(mk('C', 'c')); if (n > 3) cs.push(mk('D', 'd'));
  cs[0].send({ k: 'start' }); assert.equal(host.state, 'play'); assert.equal(host.battle.world.list.length, n * 5 + n * 5);
  for (const c of cs) { const ids = [...c.world.units.values()].filter((u) => u.owner === c.slot).map((u) => u.id); assert.equal(ids.length, 5); const E = n > 3 ? host.battle.players.at(-1).start : { x: 100, z: 115 }; c.send({ k: 'cmd', c: { k: 'amove', ids, x: E.x, z: E.z } }); }
  run(n > 3 ? 110 : 75, cs); assert.ok(host.battle.world.list.length < n * 10, 'bojovalo se'); /* vraky mizí po 15 s, proto se počítají ztráty */
  if (host.steps % 2) run(0.05, cs); for (const c of cs) { same(host, c); const late = host.battle.world.time - 14.5, fresh = (l) => l.filter((x) => x.at > late).length; /* starší právě mizí */ assert.equal(fresh(c.world.wrecks) + c.world.queue.filter((x) => x.e[0] === 'k').length, fresh(host.battle.world.wrecks)); }
  if (n > 1) console.log(`        po síti ${(cs[1].bytes / 75 / 1024).toFixed(1)} kB/s, ${(cs[1].snaps / 75).toFixed(1)} snímků/s`);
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
  for (const u of [...host.battle.world.list]) if (u.team === 5) host.battle.world.damage(u, 1e6, { owner: 0, from: 0 });
  run(1, [a, b]); assert.equal(a.world.over?.team, 1); assert.equal(b.world.over?.team, 1);
});
test('zahlcení příkazy hostitel přibrzdí', () => {
  const { host, mk, run } = setup(2); const a = mk('A', 'a', true), b = mk('B', 'b'); a.send({ k: 'start' }); run(0.1, [a, b]);
  const c = [...host.clients].find((x) => x.slot === 1); for (let i = 0; i < 500; i++) b.send({ k: 'cmd', c: { k: 'stop', ids: [1] } }); assert.ok(c.budget < 1);
});
test('základna: každý vidí budovy všech, ale jen své peníze a výrobu', () => {
  const { host, mk, run } = setup(2, { fog: false }); const a = mk('A', 'a', true), b = mk('B', 'b'); a.send({ k: 'mode', mode: 'duel' }); a.send({ k: 'start' }); run(1, [a, b]);
  const w = host.battle.world, h = w.blds.find((x) => x.owner === 1); assert.deepEqual(Object.keys(b.world.me), ['1']); assert.deepEqual(Object.keys(a.world.me), ['0']);
  b.send({ k: 'cmd', c: { k: 'build', o: 1, b: 'tovarna', x: h.x + 16, z: h.z } }); b.send({ k: 'cmd', c: { k: 'build', o: 0, b: 'tovarna', x: 100, z: 124 } }); run(26, [a, b]);
  const f = w.blds.find((x) => x.kind === 'tovarna'); assert.equal(w.blds.filter((x) => x.kind === 'tovarna').length, 1); b.send({ k: 'cmd', c: { k: 'train', id: f.id, u: 'tank_dynastie' } }); a.send({ k: 'cmd', c: { k: 'cancel', id: f.id, i: 0 } }); run(3, [a, b]);
  assert.equal(b.world.me[1].b[f.id].q.length, 1); if (host.steps % 2) run(0.05, [a, b]);
  for (const c of [a, b]) { assert.equal(c.world.blds.size, w.blds.length); assert.equal(c.world.blds.get(f.id).prog, 1); assert.equal(c.world.deposits.size, 12); }
  assert.equal(b.world.me[1].m, Math.floor(w.player(1).money)); w.damage(f, 1e9, { owner: 0, from: 0 }); run(1, [a, b]); for (const c of [a, b]) { assert.equal(c.world.blds.has(f.id), false); assert.equal(c.world.rubble.length, 1); }
  b.drop(); a.send({ k: 'drop', slot: 1, choice: 'ai' }); run(5, [a]); const b2 = mk('B', 'b'); run(0.3, [a, b2]); assert.equal(b2.world.blds.size, w.blds.length); assert.ok(b2.world.me[1]);
});
test('mlha: klient dostane jen to, co jeho tým vidí', () => {
  const { host, mk, run } = setup(3, {}); const a = mk('A', 'a', true), b = mk('B', 'b'), c = mk('C', 'c'); a.send({ k: 'mode', mode: 'dva' }); a.send({ k: 'start' }); run(1, [a, b, c]); const w = host.battle.world;
  const see = (p) => [...new Set([...p.world.units.values(), ...p.world.blds.values()].filter((u) => !u.gone).map((u) => u.owner))].sort().join(); assert.deepEqual([see(a), see(b), see(c)], ['0,1', '0,1', '2'], 'spojenci vidí společně, soupeře ne');
  const raw = JSON.stringify(c.got.filter((m) => m.k === 'snap')); for (const u of w.list) if (u.owner !== 2) assert.ok(!raw.includes(`[${u.id},${Math.round(u.x * 50)}`), 'poloha soupeře v datech');
  // Tank C přijede k základně B: vidí ji, a když odjede, budovu si pamatuje i poté, co ji někdo zboří.
  const h = w.blds.find((x) => x.owner === 1), t = w.list.find((u) => u.owner === 2 && u.def.damage), go = (x, z) => { const p = w.path.nearestFree(x, z); t.x = p.x; t.z = p.z; t.path = null; t.target = 0; t.order = { k: 'idle', hold: true }; t.anchor = { ...p }; }, home = { x: t.x, z: t.z };
  go(h.x, h.z + 34); run(0.7, [a, b, c]); assert.ok(c.world.blds.has(h.id)); t.hp = 1e5; go(home.x, home.z); run(0.7, [a, b, c]); assert.ok(c.world.blds.has(h.id)); const e = w.addBuilding('kasarna', 1, { x: h.x + 20, z: h.z, i: h.i + 10, j: h.j }, true); run(0.5, [a, b, c]); assert.ok(!c.world.blds.has(e.id)); assert.ok(a.world.blds.has(e.id));
  w.damage(h, 1e9, { owner: 2, from: 0 }); run(0.7, [a, b, c]); assert.ok(!a.world.blds.has(h.id)); assert.ok(c.world.blds.has(h.id), 'o zboření v mlze neví'); assert.equal(c.world.rubble.length, 0); go(h.x, h.z + 34); run(0.7, [a, b, c]); assert.ok(!c.world.blds.has(h.id)); assert.equal(c.world.rubble.length, 1); assert.ok(c.world.blds.has(e.id));
});
test('poražený hráč vidí celou mapu a ostatní o jeho porážce vědí', () => {
  const { host, mk, run } = setup(3, {}); const a = mk('A', 'a', true), b = mk('B', 'b'), c = mk('C', 'c'); a.send({ k: 'mode', mode: 'ffa' }); a.send({ k: 'start' }); run(0.5, [a, b, c]); c.send({ k: 'cmd', c: { k: 'giveup' } }); run(0.6, [a, b, c]); assert.ok(!host.battle.world.over);
  for (const p of [a, b, c]) assert.ok(p.world.out.has(2)); assert.equal([...c.world.blds.values()].filter((x) => !x.gone).length, 2); assert.equal([...a.world.blds.values()].filter((x) => !x.gone).length, 1);
});
test('uložená hra více hráčů: hostitel ji otevře a ostatní se vrátí', () => {
  const { host, mk, run } = setup(2, {}); const a = mk('A', 'a', true), b = mk('B', 'b'); host.room.code = 'ABCD'; let auto = 0; host.onsave = () => auto++; a.send({ k: 'start' }); run(65, [a, b]); assert.equal(auto, 2, 'automaticky každých 30 s');
  const d = JSON.parse(JSON.stringify(host.save())), pub = host.save(false); assert.deepEqual(pub.tokens, [null, null, null, null]); assert.equal(d.room.code, 'ABCD');
  const n = setup(1, {}); n.host.room.code = 'EFGH'; n.host.load(d); const a2 = n.mk('A', 'novy', true); assert.equal(a2.slot, 0); assert.ok(n.host.isPaused()); assert.deepEqual(a2.status.waiting, [1]); assert.equal(n.host.room.code, 'EFGH');
  const b2 = n.mk('B', 'b'); assert.equal(b2.slot, 1); assert.deepEqual(b2.status.waiting, []); assert.ok(n.host.isPaused(), 'čeká na zrušení pauzy'); b2.send({ k: 'pause', on: false }); const t = n.host.battle.world.time; n.run(2, [a2, b2]); assert.ok(n.host.battle.world.time > t + 1.8); assert.equal(n.host.battle.world.list.filter((u) => u.owner === 1).length, host.battle.world.list.filter((u) => u.owner === 1).length);
  for (const bad of [null, 5, {}, { app: 'three-generals' }, { ...d, room: { slots: [] } }, { ...d, battle: { f: 99 } }]) assert.throws(() => setup(1).host.load(bad));
  // Hra uložená ve verzi 0.15: tři místa a Impérium s číslem 3
  const old = JSON.parse(JSON.stringify(d)); old.room.slots.pop(); old.tokens.pop(); delete old.battle.seats; const back = (o) => { if (!o || typeof o !== 'object') return; for (const k of ['owner', 'slot']) if (o[k] === 4) o[k] = 3; if (o.team === 5) o.team = 4; for (const k in o) back(o[k]); }; back(old.battle); for (const k of ['hadTeams', 'hadBase', 'outTeams', 'bare']) old.battle[k] = old.battle[k].map((t) => (t === 5 ? 4 : t));
  const o = setup(1, {}); o.host.load(old); assert.equal(o.host.room.slots.length, 4); assert.equal(o.host.room.slots[3].type, 'empty'); assert.deepEqual(JSON.parse(JSON.stringify(o.host.save().battle)), JSON.parse(JSON.stringify((() => { const p = setup(1, {}); p.host.load(d); return p.host.save().battle; })())), 'Impérium se přečísluje a jinak je vše stejné');
});
test('čtyři hráči: dva na dva, výběr mapy a startovních míst', () => {
  const { host, mk, run } = setup(4, {}); const a = mk('A', 'a', true), b = mk('B', 'b'), c = mk('C', 'c'), d = mk('D', 'd'), R = () => host.room; assert.equal(d.slot, 3); assert.equal(R().map, 'og', 'čtyři a Impérium se na Alfu nevejdou'); assert.equal(R().mode, 'koop');
  b.send({ k: 'map', id: 'jezero' }); assert.equal(R().map, 'og', 'mapu vybírá hostitel'); a.send({ k: 'map', id: 'jezero' }); assert.match(a.room.problem, /místo jen pro 4/); a.send({ k: 'mode', mode: 'dvojice' }); assert.equal(a.room.problem, ''); assert.deepEqual(R().slots.map((s) => s.team), [1, 1, 2, 2]);
  a.send({ k: 'map', id: 'og' }); b.send({ k: 'place', i: 1, p: 4 }); assert.equal(R().slots[1].place, 4); a.send({ k: 'place', i: 0, p: 4 }); assert.equal(R().slots[0].place, -1, 'obsazené'); b.send({ k: 'place', i: 2, p: 5 }); a.send({ k: 'place', i: 2, p: 5 }); assert.equal(R().slots[2].place, -1, 'cizímu hráči místo nevyberu'); a.send({ k: 'place', i: 0, p: 8 }); a.send({ k: 'place', i: 0, p: 'x' }); assert.equal(R().slots[0].place, -1);
  a.send({ k: 'place', i: 4, p: 7 }); assert.equal(R().empire.place, -1, 'Impérium nehraje'); a.send({ k: 'place', i: 0, p: 0 }); a.send({ k: 'start' }); run(1, [a, b, c, d]); const w = host.battle.world, S = w.map.starts, at = (s) => w.blds.find((q) => q.owner === s && q.kind === 'velitelstvi'), on = (s, i) => Math.hypot(at(s).x - S[i].x, at(s).z - S[i].z) < 3;
  assert.ok(on(0, 0) && on(1, 4)); assert.equal(new Set([0, 1, 2, 3].map((s) => S.findIndex((_, i) => on(s, i)))).size, 4); run(20, [a, b, c, d]); for (const q of [b, c, d]) assert.equal(q.world.fog.now.length, 150 * 150);
  const s = JSON.parse(JSON.stringify(host.save())); setup(1, {}).host.load(s); d.drop(); assert.deepEqual(a.status.waiting, [3]); a.send({ k: 'drop', slot: 3, choice: 'ai' }); assert.ok(!host.isPaused());
});
test('Impérium a počítače: místo jim vybírá hostitel, změna mapy výběr zruší', () => {
  const { host, mk } = setup(2, {}); const a = mk('A', 'a', true), b = mk('B', 'b'), R = host.room; a.send({ k: 'slot', i: 2, s: { type: 'ai' } }); a.send({ k: 'map', id: 'og' }); b.send({ k: 'place', i: 4, p: 2 }); assert.equal(R.empire.place, -1); a.send({ k: 'place', i: 4, p: 2 }); a.send({ k: 'place', i: 2, p: 6 }); assert.equal(R.empire.place, 2); assert.equal(R.slots[2].place, 6);
  a.send({ k: 'place', i: 4, p: -1 }); assert.equal(R.empire.place, -1); a.send({ k: 'place', i: 4, p: 2 }); a.send({ k: 'empire', s: { on: false } }); assert.equal(R.empire.place, -1); a.send({ k: 'slot', i: 2, s: { type: 'empty' } }); assert.equal(R.slots[2].place, -1); b.send({ k: 'place', i: 1, p: 1 }); a.send({ k: 'map', id: 'jezero' }); assert.equal(R.slots[1].place, -1); a.send({ k: 'map', id: 'neni' }); assert.equal(R.map, 'jezero');
});
test('značky dostane jen spojenec', () => {
  const { mk, run } = setup(3, {}); const a = mk('A', 'a', true), b = mk('B', 'b'), c = mk('C', 'c'); a.send({ k: 'mode', mode: 'dva' }); a.send({ k: 'start' }); run(0.2, [a, b, c]); b.send({ k: 'mark', x: 5, z: 6 }); b.send({ k: 'mark', x: 'a', z: 6 });
  const n = (p) => p.got.filter((m) => m.k === 'mark').length; assert.deepEqual([n(a), n(b), n(c)], [1, 1, 0]);
});
test('objem dat v plné bitvě se základnami', () => {
  const { host, mk, run } = setup(3, {}); const a = mk('A', 'a', true), b = mk('B', 'b'), c = mk('C', 'c'); a.send({ k: 'start' }); run(0.5, [a, b, c]);
  c.drop(); a.send({ k: 'drop', slot: 2, choice: 'ai' }); run(200, [a, b]); const n = b.bytes; run(40, [a, b]); const k = (b.bytes - n) / 40 / 1024; console.log(`        ${host.battle.world.list.length} jednotek, ${host.battle.world.blds.length} budov: ${k.toFixed(1)} kB/s`); assert.ok(k < 60);
});
test('chat: všem, spojencům, jednomu; bez podvrhů a zahlcení', () => {
  const { host, mk, run } = setup(3); const a = mk('A', 'a', true), b = mk('B', 'b'), c = mk('C', 'c'); a.send({ k: 'mode', mode: 'dva' }); // A a B proti C
  const said = (p) => p.got.filter((m) => m.k === 'chat').map((m) => m.name + ':' + m.t).join(), clear = () => { for (const p of [a, b, c]) p.got = []; run(6, [a, b, c]); };
  b.send({ k: 'chat', t: 'ahoj', to: 'all', name: 'A', slot: 0 }); for (const p of [a, b, c]) assert.equal(said(p), 'B:ahoj'); clear();
  a.send({ k: 'chat', t: 'plán', to: 'team' }); assert.deepEqual([a, b, c].map(said), ['A:plán', 'A:plán', '']); clear();
  c.send({ k: 'chat', t: 'tajné', to: 0 }); assert.deepEqual([a, b, c].map(said), ['C:tajné', '', 'C:tajné']); clear();
  for (const to of [undefined, null, 7, -1, 2, '1', {}, true]) c.send({ k: 'chat', t: 'x', to }); c.send({ k: 'chat', t: '  ', to: 'all' }); c.send({ k: 'chat', t: { a: 1 }, to: 'all' }); assert.deepEqual([a, b, c].map(said), ['', '', '']); clear();
  c.send({ k: 'chat', t: 'y'.repeat(900), to: 'all' }); assert.equal(a.got.find((m) => m.k === 'chat').t.length, 200); for (let i = 0; i < 20; i++) c.send({ k: 'chat', t: 'z' + i, to: 'all' }); assert.equal(a.got.filter((m) => m.k === 'chat').length, 5); clear();
  a.send({ k: 'start' }); run(0.2, [a, b, c]); a.send({ k: 'pause', on: true }); b.send({ k: 'chat', t: 'v pauze', to: 'all' }); assert.equal(said(a), 'B:v pauze'); a.send({ k: 'pause', on: false });
  const old = (p) => p.got.find((m) => m.k === 'chats').l.map((m) => m.t); b.drop(); const b2 = mk('B', 'b'); assert.ok(old(b2).includes('plán') && old(b2).includes('ahoj') && !old(b2).includes('tajné')); assert.ok(!('keys' in b2.got.find((m) => m.k === 'chats').l[0]));
  b2.drop(); a.send({ k: 'chat', t: 'pozdě', to: 1 }); assert.ok(!said(a).includes('pozdě'), 'odpojenému nejde psát'); const x = mk('B', 'cizi'); assert.equal(x.slot, 1); assert.ok(old(x).includes('ahoj') && !old(x).includes('plán'), 'náhradník nečte cizí neveřejné zprávy');
});
test('okradený hráč se o ukradeném vozidle dozví, i když u něj nic dalšího nemá', () => { for (let late = 0; late < 10; late++) { // krádež v různých okamžicích vůči přepočtu mlhy
  const { host, mk, run } = setup(2, { tanks: 1, base: false, fog: true }), a = mk('A', 'a', true), b = mk('B', 'b'); a.send({ k: 'mode', mode: 'duel' }); a.send({ k: 'start' }); run(0.5, [a, b]);
  const w = host.battle.world, t = w.spawn('tank_unie', 0, 20, -90), u = w.spawn('elita_duna', 1, 24, -90); t.def = { ...t.def, damage: 0.001 }; t.order = { k: 'idle', hold: true }; run(1 + late * 0.05, [a, b]); u.order = { k: 'seize', t: t.id }; a.got.length = b.got.length = 0; run(6, [a, b]);
  assert.equal(t.owner, 1, 'krádež'); const got = (c) => c.got.filter((m) => m.k === 'snap').flatMap((m) => m.ev || m.e || []).filter((e) => e[0] === 'z').length; assert.equal(got(b), 1, 'zloděj'); assert.equal(got(a), 1, 'okradený, posun ' + late);
} });
console.log(`\nSíť: ${ok} testů v pořádku`);
