// Výkon s 200 jednotkami v boji (rozlišení MacBooku Air M1). node vykon.mjs
import { chromium } from 'playwright-core'; import { serve } from './server.mjs';
const web = await serve(), url = `http://localhost:${web.address().port}/three-generals/?tanky=33`;
async function run(uncapped) {
  const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', ...(uncapped ? ['--disable-frame-rate-limit', '--disable-gpu-vsync'] : [])] });
  const p = await (await b.newContext({ viewport: { width: 1440, height: 789 }, deviceScaleFactor: 2 })).newPage(); await p.goto(url); await p.waitForFunction(() => window.tg);
  await p.click('#hraci1'); await p.click('[data-mode=spojenci]'); await p.click('[data-slot="2"] button:has-text("Počítač")'); await p.waitForTimeout(100); await p.click('#start'); await p.waitForTimeout(800);
  const r = await p.evaluate(async () => {
    tg.view.auto = false; const w = tg.server.host.battle.world, n = {}; const total = w.list.length;
    // Dvě fronty proti sobě uprostřed otevřené plochy
    for (const u of w.list) { const s = u.owner === 3 ? 1 : 0, i = (n[s] = (n[s] || 0) + 1) - 1; const p = w.path.nearestFree(-78 + (i % 14) * 4.6, s ? -72 + (i / 14 | 0) * 5 : -112 + (i / 14 | 0) * 5); u.x = p.x; u.z = p.z; u.anchor = { ...p }; u.hp = 5000; }
    tg.view.jump(-48, -84, 85); await new Promise((f) => setTimeout(f, 2500));
    const f = []; let last = performance.now(), end = last + 8000; await new Promise((ok) => { const t = () => { const x = performance.now(); f.push(x - last); last = x; x < end ? requestAnimationFrame(t) : ok(); }; requestAnimationFrame(t); });
    f.sort((a, b) => a - b); const avg = f.reduce((a, b) => a + b) / f.length, i = tg.view.renderer.info.render; return { total, fps: 1000 / avg, p95: f[(f.length * 0.95) | 0], worst: f.at(-1), calls: i.calls, tris: i.triangles };
  });
  await p.screenshot({ path: new URL('./vystup/vykon.png', import.meta.url).pathname }); await b.close(); return r;
}
for (const u of [false, true]) { const r = await run(u); console.log(`  ${u ? 'bez omezení' : 'běžně     '}: ${r.total} jednotek, ${r.fps.toFixed(0)} snímků/s, 95 % snímků do ${r.p95.toFixed(1)} ms, nejhorší ${r.worst.toFixed(0)} ms, ${r.calls} dávek, ${(r.tris / 1000).toFixed(0)} tis. trojúhelníků`); if (!u && r.fps < 57) process.exitCode = 1; }
web.close();
