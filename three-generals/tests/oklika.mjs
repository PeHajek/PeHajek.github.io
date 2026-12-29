// Náhradní cesta bez prohlížeče: node oklika.mjs            místní služba, která ztrácí zprávy
//                                  node oklika.mjs verejna 60  skutečné veřejné služby po dobu 60 s
import assert from 'node:assert/strict'; import { WebSocket as WS } from 'ws'; import { serveRelay } from './predavac.mjs';
const [mode, sec = 60] = process.argv.slice(2), pub = mode === 'verejna', srv = pub ? null : await serveRelay({ loss: 0.1, delay: 40 });
globalThis.WebSocket ??= WS; globalThis.location = { search: pub ? '' : '?predavac=localhost:' + srv.port };
const { relayPair, newSecret, validSecret } = await import('../js/net/relay.js'), wait = (ms) => new Promise((r) => setTimeout(r, ms));
const s = newSecret(); assert.ok(validSecret(s)); for (const x of [null, {}, { id: 'a/#', key: s.key }, { id: s.id }]) assert.ok(!validSecret(x));
const H = await relayPair(s, true), C = await relayPair(s, false), gotH = [], gotC = [], lat = []; H.link.onmessage = (m) => { gotH.push(m); if (m.t) H.link.send({ e: m.t }); }; C.link.onmessage = (m) => { gotC.push(m); if (m.e) lat.push(performance.now() - m.e); };
await Promise.race([C.ready, wait(20000).then(() => assert.fail('nespojeno'))]);
if (pub) { const n = sec * 10, pad = 'x'.repeat(450); for (let i = 0; i < n; i++) { C.link.send({ i, t: performance.now(), pad }); await wait(100); } for (let i = 0; i < 100 && lat.length < n; i++) await wait(100); assert.deepEqual(gotH.map((m) => m.i), [...Array(n).keys()]); lat.sort((a, b) => a - b); console.log(`  OK  veřejná služba ${sec} s: ${n} zpráv ve správném pořadí, odezva ${lat[n >> 1] | 0} ms, 99 % do ${lat[n * 0.99 | 0] | 0} ms, nejhorší ${lat.at(-1) | 0} ms`); }
else {
  // Slídil na stejném kanálu: vidí jen šifru a jeho vlastní balíčky nic nezpůsobí
  const spy = new WS('ws://127.0.0.1:' + srv.port, 'mqtt'), seen = [], T = `three-generals/${s.id}/h`; spy.on('message', (d) => seen.push(d)); await new Promise((r) => spy.on('open', r)); spy.send(Uint8Array.of(0x10, 0)); const b = Buffer.from(T); spy.send(Buffer.concat([Buffer.from([0x82, b.length + 5, 0, 1, 0, b.length]), b, Buffer.from([0])])); await wait(100);
  const big = 'Příliš žluťoučký tajný plán '.repeat(9000); for (let i = 0; i < 150; i++) C.link.send({ i }); C.link.send({ big }); H.link.send({ big }); for (let i = 0; i < 20; i++) spy.send(Buffer.concat([Buffer.from([0x30, b.length + 42, 0, b.length]), b, Buffer.from(Array.from({ length: 40 }, () => Math.random() * 256))]));
  for (let i = 0; i < 200 && !(gotH.length > 150 && gotC.length); i++) await wait(100); assert.deepEqual(gotH.slice(0, 150).map((m) => m.i), [...Array(150).keys()]); assert.equal(gotH[150].big, big); assert.equal(gotC[0].big, big); assert.equal(gotH.length, 151); console.log('  OK  velké zprávy, pořadí a 10 % ztrát, cizí balíčky nevadí');
  assert.ok(seen.length > 50 && !seen.some((d) => /tajn|"i":/.test(d.toString('latin1')) || d.toString().includes('žluťoučký'))); console.log('  OK  obsah není přes službu čitelný'); for (let i = 0; i < 80 && C.link.buffered(); i++) await wait(100); assert.equal(C.link.buffered(), 0);
}
let ended = 0; C.link.onclose = () => ended++; H.link.send({ last: 1 }); H.link.close(); for (let i = 0; i < 60 && !ended; i++) await wait(100); assert.equal(ended, 1); assert.ok(gotC.at(-1).last); console.log('  OK  poslední zpráva dorazí i při zavření\nNáhradní cesta: v pořádku'); process.exit(0);
