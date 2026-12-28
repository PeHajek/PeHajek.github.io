// Automatické testy v prohlížeči Chrome: 1, 2 a 3 okna.
//   node okna.mjs            všechny scénáře souběžně, místní seznamovací server
//   node okna.mjs dva        jen jeden scénář (jeden | dva | tri)
//   node okna.mjs dva verejny   přes skutečný internetový server PeerJS
import { fork } from 'node:child_process'; import { fileURLToPath } from 'node:url'; import { mkdirSync } from 'node:fs'; import assert from 'node:assert/strict';
import { chromium } from 'playwright-core'; import { PeerServer } from 'peer'; import { serve } from './server.mjs';

const me = fileURLToPath(import.meta.url), OUT = fileURLToPath(new URL('./vystup/', import.meta.url)); mkdirSync(OUT, { recursive: true });
const [which, net] = process.argv.slice(2), PORTS = { jeden: 9101, dva: 9102, tri: 9103 };
if (!which) { const codes = await Promise.all(Object.keys(PORTS).map((k) => new Promise((r) => fork(me, [k]).on('exit', r)))); process.exit(codes.some(Boolean) ? 1 : 0); }

const pub = net === 'verejny', web = await serve(), base = `http://localhost:${web.address().port}/three-generals/`;
if (!pub) await new Promise((r) => PeerServer({ port: PORTS[which], host: '127.0.0.1', path: '/' }, r));
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu'] });
const errors = [], url = (q = {}) => { const p = new URLSearchParams(q); if (!pub) p.set('signal', 'localhost:' + PORTS[which]); return base + '?' + p; };
async function open(name, q, prep) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } }), p = await ctx.newPage(); await prep?.(p);
  p.on('pageerror', (e) => errors.push(name + ': ' + e.message)); p.on('console', (m) => { if (m.type() === 'error') errors.push(name + ': ' + m.text().slice(0, 300)); });
  await p.addInitScript((n) => { try { localStorage.setItem('tg-name', n); } catch { /* nic */ } }, name); await p.goto(url(q)); await p.waitForFunction(() => window.tg); p.ctx = ctx; return p;
}
const step = async (n, f) => { const t = Date.now(); try { await f(); console.log(`  OK  [${which}] ${n} (${((Date.now() - t) / 1000).toFixed(1)} s)`); } catch (e) { console.log(`  CHYBA [${which}] ${n}: ${e.message}`); for (const [i, c] of browser.contexts().entries()) for (const p of c.pages()) await p.screenshot({ path: `${OUT}chyba-${which}-${i}.png` }).catch(() => {}); console.log(errors.slice(0, 5).join('\n')); process.exit(1); } };
const units = (p, slot) => p.evaluate((s) => [...tg.client.world.units.values()].filter((u) => u.owner === s).length, slot);
const playing = (p) => p.waitForFunction(() => tg.playing && tg.client.world?.snaps > 3, null, { timeout: 15000 });
const createRoom = async (p, n) => { await p.click('#hraci' + n); await p.waitForSelector('#kod-mistnosti', { timeout: 20000 }); return p.textContent('#kod-mistnosti'); };
const at = (p, x, z) => p.evaluate(([a, b]) => { const s = tg.view.screen(a, tg.view.map.heightAt(a, b), b); return [s.x, s.y]; }, [x, z]);
const centroid = (p, slot) => p.evaluate((s) => { const u = [...tg.client.world.units.values()].filter((q) => q.owner === s); return [u.reduce((a, q) => a + q.x, 0) / u.length, u.reduce((a, q) => a + q.z, 0) / u.length]; }, slot);
// Vybere vlastní tanky tažením myši a pošle je pravým tlačítkem kousek ke středu mapy.
async function dragAndMove(p) {
  const slot = await p.evaluate(() => tg.client.slot), before = await centroid(p, slot), b = await p.evaluate((s) => { const r = [...tg.client.world.units.values()].filter((u) => u.owner === s).map((u) => tg.view.unitScreen(u)); return [Math.min(...r.map((q) => q.x)), Math.min(...r.map((q) => q.y)), Math.max(...r.map((q) => q.x)), Math.max(...r.map((q) => q.y))]; }, slot);
  await p.mouse.move(b[0] - 30, b[1] - 30); await p.mouse.down(); await p.mouse.move(b[2] + 30, b[3] + 30, { steps: 4 }); await p.mouse.up(); assert.equal(await p.evaluate(() => tg.input.sel.size), await units(p, slot), 'výběr tažením');
  const goal = [before[0] * 0.86, before[1] * 0.86], c = await at(p, ...goal); await p.mouse.click(c[0], c[1], { button: 'right' }); assert.ok(await p.evaluate(() => tg.view.marks.some((m) => m.visible)), 'okamžitá značka rozkazu');
  await p.waitForFunction(([s, x, z]) => { const u = [...tg.client.world.units.values()].filter((q) => q.owner === s); return Math.hypot(u.reduce((a, q) => a + q.x, 0) / u.length - x, u.reduce((a, q) => a + q.z, 0) / u.length - z) < 5; }, [slot, ...goal], { timeout: 15000 });
}
// Porovná obraz klienta se skutečností u hostitele.
async function compare(host, p) {
  await host.evaluate(() => { tg.server.host.userPause = 'test'; tg.server.host.sendStatus(); }); await p.waitForTimeout(600);
  const read = (q, f) => q.evaluate(f), A = await read(host, () => tg.server.host.battle.world.list.map((u) => [u.id, u.x, u.z, Math.max(1, Math.round(u.hp))])), B = new Map(await read(p, () => [...tg.client.world.units.values()].map((u) => { const h = u.hist.at(-1); return [u.id, [h.x, h.z, h.hp]]; })));
  assert.equal(B.size, A.length, 'stejný počet jednotek'); let max = 0; for (const [id, x, z, hp] of A) { const b = B.get(id); max = Math.max(max, Math.hypot(b[0] - x, b[1] - z)); assert.ok(Math.abs(b[2] - hp) <= 200, 'životy'); } assert.ok(max < 1, 'odchylka polohy ' + max.toFixed(2) + ' m');
  await host.evaluate(() => { tg.server.host.userPause = null; tg.server.host.sendStatus(); }); return max;
}
// Srazí armády k sobě, aby test nemusel čekat na přejezd mapy.
const clash = (host, o = 0) => host.evaluate((o) => { const w = tg.server.host.battle.world, n = {}; for (const u of w.list) { const s = u.owner, i = (n[s] = (n[s] || 0) + 1) - 1, g = Object.keys(n).indexOf(String(s)); u.x = -74 + g * 15 + (i % 3) * 4.4; u.z = -104 + (i / 3 | 0) * 5 + o; if (w.map.isBlocked(u.x, u.z)) throw new Error('test staví do skály'); u.anchor = { x: u.x, z: u.z }; u.order = { k: 'idle' }; u.path = null; u.hp *= 0.45; } }, o);

const S = {
  async jeden() {
    const p = await open('Petr', { tanky: 5 });
    await step('hra jednoho hráče začne a tanky poslouchají', async () => { await p.click('#hraci1'); await p.click('#start'); await playing(p); assert.equal(await units(p, 0), 5); assert.equal(await units(p, 3), 5); await dragAndMove(p); });
    await step('skupiny, stop, hlídka a útok klávesami', async () => {
      await p.keyboard.press('Shift+Digit1'); await p.keyboard.press('Escape'); assert.equal(await p.evaluate(() => tg.input.sel.size), 0); await p.keyboard.press('Digit1'); assert.equal(await p.evaluate(() => tg.input.sel.size), 5);
      const k = () => p.evaluate(() => tg.server.host.battle.world.list.find((u) => u.owner === 0).order.k); await p.keyboard.press('h'); await p.mouse.click(640, 250); await p.waitForTimeout(200); assert.equal(await k(), 'patrol'); await p.keyboard.press('a'); await p.mouse.click(640, 300); await p.waitForTimeout(200); assert.equal(await k(), 'amove'); await p.keyboard.press('s'); await p.waitForTimeout(200); assert.equal(await k(), 'idle');
    });
    await step('kamera: posun, přiblížení, šipky', async () => { const g = () => p.evaluate(() => ({ ...tg.view.cam })); const a = await g(); await p.mouse.move(600, 400); await p.mouse.wheel(120, 0); await p.waitForTimeout(150); assert.ok((await g()).gx > a.gx); await p.keyboard.press('+'); assert.ok((await g()).gd < a.gd); await p.keyboard.down('ArrowUp'); await p.waitForTimeout(250); await p.keyboard.up('ArrowUp'); assert.ok((await g()).gz < a.gz); });
    await step('pauza zastaví čas', async () => { const t = () => p.evaluate(() => tg.server.host.battle.world.time); await p.keyboard.press('p'); await p.waitForTimeout(200); const a = await t(); await p.waitForTimeout(500); assert.equal(await t(), a); await p.keyboard.press('p'); await p.waitForTimeout(300); assert.ok(await t() > a); });
    await step('bez internetu hra běží dál', async () => { await p.ctx.setOffline(true); await clash(p); await p.waitForFunction(() => tg.client.world.wrecks.length > 0, null, { timeout: 30000 }); await p.screenshot({ path: OUT + 'jeden-boj.png' }); });
    await step('bitva skončí a jde se vrátit do přípravy', async () => { await p.waitForSelector('#do-mistnosti', { timeout: 45000 }); await p.screenshot({ path: OUT + 'jeden-konec.png' }); await p.click('#do-mistnosti'); await p.waitForSelector('#start'); });
    await step('všechny režimy pro jednoho i bez internetu', async () => { for (const [m, n] of [['spojenci', 3], ['souperi', 2]]) { await p.click(`[data-mode=${m}]`); await p.waitForTimeout(100); await p.click('#start'); await playing(p); assert.equal(await p.evaluate(() => tg.client.players.length), n); await p.evaluate(() => tg.client.send({ k: 'lobby' })); await p.waitForSelector('#start'); } });
  },
  async dva() {
    const a = await open('Petr'), code = await createRoom(a, 2); let b;
    await step('připojení odkazem i kódem, neplatný kód', async () => { b = await open('Filip'); await b.fill('#kod', 'QQQQ'); await b.click('#pripojit'); await b.waitForSelector('text=Místnost neexistuje', { timeout: 20000 }); await b.click('text=Rozumím'); await b.fill('#kod', code.toLowerCase()); await b.click('#pripojit'); await b.waitForSelector('[data-slot="1"] >> text=Filip (ty)', { timeout: 20000 }); await a.waitForSelector('text=Filip'); });
    await step('hráč s jinou verzí je odmítnut', async () => { const x = await open('Stary', {}, (p) => p.route('**/js/version.js', (r) => r.fulfill({ contentType: 'text/javascript', body: "export const VERSION='0.0.1'" }))); await x.fill('#kod', code); await x.click('#pripojit'); await x.waitForSelector('text=Rozdílná verze hry', { timeout: 20000 }); await x.ctx.close(); });
    await step('volba frakce a režimu se ukáže oběma', async () => { await b.click('[data-slot="1"] button[title="Duna"]'); await a.waitForFunction(() => tg.client.room.slots[1].faction === 'duna'); await a.click('[data-mode=duel]'); await b.waitForFunction(() => tg.client.room.mode === 'duel' && tg.client.room.slots[1].team === 2); await b.screenshot({ path: OUT + 'dva-mistnost.png' }); });
    await step('oba hráči ovládají své tanky a vidí totéž', async () => { await a.click('#start'); await Promise.all([playing(a), playing(b)]); await Promise.all([dragAndMove(a), dragAndMove(b)]); console.log(`        odchylka ${(await compare(a, b)).toFixed(2)} m, odezva ${await b.textContent('#odezva')}`); });
    await step('cizí tanky nejde ovládat', async () => { const id = await b.evaluate(() => { const u = [...tg.client.world.units.values()].find((q) => q.owner === 0); tg.client.command({ k: 'move', ids: [u.id], x: 0, z: 60 }); return u.id; }); await b.waitForTimeout(400); const o = await a.evaluate((i) => tg.server.host.battle.world.units.get(i).order, id); assert.ok(o.k === 'idle' || Math.hypot(o.x, o.z - 60) > 12, 'cizí rozkaz prošel'); });
    await step('umělé zpoždění 200 ms: hra běží plynule', async () => { await b.evaluate(() => tg.setPref('lag', 200)); await b.waitForTimeout(5000); const r = await b.evaluate(() => tg.client.rtt); assert.ok(r > 150 && r < 330, 'odezva ' + r); await b.keyboard.press('q'); await b.evaluate(() => { const c = [...tg.client.world.units.values()].filter((u) => u.owner === 1); window.track = []; const id = c[0].id, f = () => { const u = tg.client.world.units.get(id); if (u) track.push([performance.now(), u.x, u.z]); if (track.length < 200) requestAnimationFrame(f); }; tg.client.command({ k: 'move', ids: c.map((u) => u.id), x: 60, z: 0 }); setTimeout(f, 900); }); await b.waitForFunction(() => track.length >= 200, null, { timeout: 15000 });
      const jump = await b.evaluate(() => { let m = 0; for (let i = 1; i < track.length; i++) { const dt = Math.max(8, track[i][0] - track[i - 1][0]); m = Math.max(m, (Math.hypot(track[i][1] - track[i - 1][1], track[i][2] - track[i - 1][2]) / dt) * 1000); } return m; }); assert.ok(jump < 45, 'skok pohybu ' + jump.toFixed(0) + ' m/s'); await b.evaluate(() => tg.setPref('lag', 0)); });
    await step('obnovení stránky vrátí hráče do hry', async () => { await b.reload(); await playing(b); assert.equal(await b.evaluate(() => tg.client.slot), 1); assert.equal(await a.evaluate(() => tg.server.host.isPaused()), false); await compare(a, b); });
    await step('hráč zavře okno: pauza, převezme počítač, návrat', async () => { await b.ctx.close(); await a.waitForSelector('#predat-ai', { timeout: 15000 }); await a.screenshot({ path: OUT + 'dva-vypadek.png' }); assert.ok(await a.evaluate(() => tg.server.host.isPaused())); await a.click('#predat-ai'); await a.waitForFunction(() => !tg.server.host.isPaused() && tg.server.host.control[1] === 'ai'); b = await open('Filip', { room: code }); await b.click('#pripojit'); await playing(b); assert.equal(await a.evaluate(() => tg.server.host.control[1]), 'human'); });
    await step('bitva skončí u obou stejně', async () => { await clash(a); await Promise.all([a, b].map((p) => p.waitForSelector('.dialog table', { timeout: 50000 }))); const [x, y] = await Promise.all([a, b].map((p) => p.textContent('.dialog h2'))); assert.deepEqual([x, y].sort(), ['Porážka', 'Vítězství!']); await b.screenshot({ path: OUT + 'dva-konec.png' }); });
    await step('zpět do místnosti a kooperace s Impériem', async () => { await a.click('#do-mistnosti'); await b.waitForSelector('.lobby'); await a.click('[data-mode=koop]'); await a.waitForTimeout(200); await a.click('#start'); await Promise.all([playing(a), playing(b)]); assert.equal(await units(b, 3), 10); });
    await step('hostitel odejde: ostatní dostanou zprávu', async () => { await a.evaluate(() => tg.leave()); await b.waitForSelector('text=Hostitel ukončil hru', { timeout: 15000 }); });
  },
  async tri() {
    const a = await open('Petr'), code = await createRoom(a, 3), b = await open('Filip', { room: code }), c = await open('Samuel', { room: code });
    await step('tři hráči v místnosti, čtvrtý se nevejde', async () => { await b.click('#pripojit'); await b.waitForSelector('.lobby', { timeout: 20000 }); assert.ok(await a.evaluate(() => !!tg.client.problem)); await c.click('#pripojit'); await c.waitForSelector('.lobby', { timeout: 20000 }); await a.waitForFunction(() => !tg.client.problem); const d = await open('Ctvrty', { room: code }); await d.click('#pripojit'); await d.waitForSelector('text=Místnost je plná', { timeout: 20000 }); await d.ctx.close(); await a.screenshot({ path: OUT + 'tri-mistnost.png' }); });
    await step('všechny režimy tří hráčů', async () => { for (const [m, teams, emp] of [['ffa', '123', 0], ['dva', '112', 0], ['primeri', '123', 15], ['koop', '111', 15]]) { await a.click(`[data-mode=${m}]`); await a.waitForTimeout(150); await a.click('#start'); await Promise.all([a, b, c].map(playing)); assert.equal(await c.evaluate(() => tg.client.players.filter((p) => p.slot < 3).map((p) => p.team).join('')), teams, m); assert.equal(await units(c, 3), emp, m); if (m !== 'koop') { await a.evaluate(() => tg.client.send({ k: 'lobby' })); await Promise.all([a, b, c].map((p) => p.waitForSelector('.lobby'))); } } });
    await step('všichni tři najednou ovládají své tanky', async () => { await Promise.all([a, b, c].map(dragAndMove)); console.log(`        odchylka ${(await compare(a, b)).toFixed(2)} a ${(await compare(a, c)).toFixed(2)} m`); });
    await step('pauzu může dát kdokoli', async () => { await c.keyboard.press('p'); await b.waitForSelector('text=Pauza – Samuel'); assert.ok(await a.evaluate(() => tg.server.host.isPaused())); await b.keyboard.press('p'); await a.waitForFunction(() => !tg.server.host.isPaused()); });
    await step('armáda hráče, který vypadl, přejde na spojence', async () => { await c.ctx.close(); await a.waitForSelector('[data-ally="1"]', { timeout: 15000 }); await a.click('[data-ally="1"]'); await b.waitForFunction(() => tg.client.owners().has(2)); await b.keyboard.press('q'); assert.equal(await b.evaluate(() => tg.input.sel.size), 10); });
    await step('společný boj proti Impériu má stejný výsledek', async () => { await clash(a); await a.waitForTimeout(3500); await b.screenshot({ path: OUT + 'tri-boj.png' }); await Promise.all([a, b].map((p) => p.waitForSelector('.dialog table', { timeout: 60000 }))); assert.equal(await a.textContent('.dialog h2'), await b.textContent('.dialog h2')); });
  },
};
await S[which](); await step('bez chyb v konzoli', async () => assert.deepEqual(errors.filter((e) => !/Failed to load resource|Could not connect to peer/.test(e)), []));
await browser.close(); console.log(`Scénář ${which}: v pořádku`); process.exit(0);
