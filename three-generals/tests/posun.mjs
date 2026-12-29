// Plynulost při posunu mapy myší u okraje okna. node posun.mjs [okno]  (okno = ve skutečném okně na displeji)
import { chromium } from 'playwright-core'; import { serve } from './server.mjs';
const real = process.argv[2] === 'okno', web = await serve(), b = await chromium.launch({ channel: 'chrome', headless: !real, args: ['--use-angle=metal', '--enable-gpu', ...(real ? ['--start-maximized'] : [])] });
const p = await (await b.newContext(real ? { viewport: null } : { viewport: { width: 1440, height: 789 }, deviceScaleFactor: 2 })).newPage(); await p.goto(`http://localhost:${web.address().port}/three-generals/`); await p.waitForFunction(() => window.tg);
await p.click('#hraci1'); await p.click('#start'); await p.waitForFunction(() => tg.playing); await p.waitForTimeout(2500);
let bad = 0;
async function measure(name, act) {
  await p.evaluate(() => { const V = tg.view, f = (window._f = []); let last = performance.now(), lx = V.cam.x, lz = V.cam.z; window._on = true; const C = V.constructor.prototype; if (!C._o) { C._o = C.frame; C.frame = function (...a) { const t = performance.now(); C._o.apply(this, a); window._js = performance.now() - t; }; }
    const t = (now) => { const x = performance.now(), d = Math.hypot(V.cam.x - lx, V.cam.z - lz); f.push({ ms: now - last, js: window._js || 0, d, r: V.ratio }); last = now; lx = V.cam.x; lz = V.cam.z; if (window._on) requestAnimationFrame(t); }; requestAnimationFrame((n) => { last = n; requestAnimationFrame(t); }); });
  await act(); const r = await p.evaluate(() => { window._on = false; const f = window._f.slice(1), s = (k) => f.map((q) => q[k]).sort((a, b) => a - b), ms = s('ms'), js = s('js'), mv = f.filter((q) => q.d > 0.01 && q.ms > 1); let jerk = 0; for (let i = 1; i < mv.length; i++) jerk += Math.abs(mv[i].d / mv[i].ms - mv[i - 1].d / mv[i - 1].ms); const sp = mv.reduce((a, q) => a + q.d / q.ms, 0) / mv.length; return { n: f.length, long: f.filter((q) => q.ms > 25).length, p99: ms[(ms.length * 0.99) | 0], max: ms.at(-1), js50: js[js.length >> 1], jsMax: js.at(-1), jerk: (100 * jerk) / Math.max(1, mv.length - 1) / sp, ratio: [...new Set(f.map((q) => q.r))].join('>') }; });
  console.log(`  ${name}: ${r.n} snímků, ${r.long} delších než 25 ms, 99 % do ${r.p99.toFixed(1)} ms, nejhorší ${r.max.toFixed(0)} ms, výpočet ${r.js50.toFixed(1)} až ${r.jsMax.toFixed(0)} ms, kolísání rychlosti ${r.jerk.toFixed(0)} %, rozlišení ${r.ratio}`); if (r.long > r.n * 0.01 + 1) bad = 1; return r;
}
const edge = async (x, y, ms) => { await p.mouse.move(x, y); await p.waitForTimeout(ms); };
const [W, H] = await p.evaluate(() => [innerWidth, innerHeight]); console.log(`  okno ${W}×${H}`);
const tour = async () => { for (const [x, y] of [[W - 5, 400], [W / 2, H - 4], [5, 400], [W / 2, 4]]) await edge(x, y, 2200); await p.mouse.move(720, 400); await p.waitForTimeout(300); };
if (process.argv[2] !== 'bitva') {
await measure('v klidu       ', () => p.waitForTimeout(3000));
await measure('první posun   ', tour);
await measure('druhý posun   ', tour);
await measure('trackpad      ', async () => { await p.mouse.move(W / 2, 300); for (let i = 0; i < 240; i++) { const a = i / 38; await p.evaluate(([x, y]) => document.querySelector('canvas').dispatchEvent(new WheelEvent('wheel', { deltaX: x, deltaY: y, cancelable: true, bubbles: true })), [Math.cos(a) * 14, Math.sin(a) * 14]); await p.waitForTimeout(8); } });
await p.evaluate(() => tg.view.zoom(1.6)); await p.waitForTimeout(500);
await measure('z větší výšky ', tour);
}
// Rozjetá bitva: tři spojenci proti Impériu, všechny velí počítač, hra přetočená dopředu
await p.reload(); await p.waitForFunction(() => window.tg); await p.click('#hraci1'); await p.click('[data-mode=spojenci]'); await p.click('[data-slot="2"] button:has-text("Počítač")'); await p.click('#start'); await p.waitForFunction(() => tg.playing);
const info = await p.evaluate(async () => { const { Bot } = await import('./js/sim/ai.js'); const B = tg.server.host.battle; B.bots.set(0, new Bot(0, 'stredni', 1)); const w = B.world, t0 = performance.now(); for (let i = 0; i < 20 * 60 * 4.5 && !w.over; i++) { w.step(); for (const b of B.bots.values()) b.update(w); for (const c of tg.server.host.clients) c.enc?.collect(w); w.events.length = 0; if (i % 400 === 0) await new Promise((f) => setTimeout(f)); if (performance.now() - t0 > 40000) break; } return `čas hry ${(w.time / 60).toFixed(0)} min, ${w.list.length} jednotek, ${w.blds.length} budov, vraků ${w.wrecks?.length}, konec ${!!w.over}`; }); console.log('  ' + info); if (/konec true/.test(info)) throw new Error('bitva skončila dřív, než se dala změřit'); await p.waitForTimeout(1500); await p.evaluate(() => tg.view.setQuality('auto'));
await measure('bitva 1. posun', tour); await measure('bitva 2. posun', tour);
await measure('kolečko myši  ', async () => { await p.mouse.move(W / 2, 300); for (let i = 0; i < 24; i++) { await p.mouse.wheel(0, i < 12 ? 100 : -100); await p.waitForTimeout(110); } });
await b.close(); web.close(); console.log('Posun: ' + (bad ? 'CHYBA' : 'v pořádku')); process.exitCode = bad;
