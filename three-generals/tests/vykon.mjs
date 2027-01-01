// Výkon s 200 jednotkami v boji (rozlišení MacBooku Air M1). node vykon.mjs [og | fjord]
import { chromium } from 'playwright-core'; import { serve } from './server.mjs';
const web = await serve(), url = `http://localhost:${web.address().port}/three-generals/?tanky=33`;
async function run(uncapped) {
  const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', ...(uncapped ? ['--disable-frame-rate-limit', '--disable-gpu-vsync'] : [])] });
  const p = await (await b.newContext({ viewport: { width: 1440, height: 789 }, deviceScaleFactor: 2 })).newPage(); await p.goto(url); await p.waitForFunction(() => window.tg);
  await p.click('#hraci1'); await p.click('[data-mode=spojenci]'); await p.click('[data-slot="2"] button:has-text("Počítač")'); await p.waitForTimeout(100); if (process.argv[2]) { await p.click(`.maps button:has-text("${{ og: 'OG', fjord: 'Fjord' }[process.argv[2]]}")`); await p.waitForTimeout(300); } await p.click('#start'); await p.waitForTimeout(800);
  const r = await p.evaluate(async () => {
    tg.view.auto = false; const w = tg.server.host.battle.world, n = {}; const total = w.list.length;
    // Směs všech druhů jednotek: většina tanků se vymění za pěchotu, vozidla a vrtulníky
    const { typeOf } = await import('./js/sim/data.js'), R = ['strelec', 'raketak', 'dzip', 'tank', 'protiletadlo', 'vrtulnik', 'zvlastni']; [...w.list].filter((u) => u.def.damage).forEach((u, i) => { const r = R[i % 7]; if (r === 'tank') return; w.units.delete(u.id); w.list.splice(w.list.indexOf(u), 1); w.spawn(typeOf(w.player(u.owner).faction, r), u.owner, u.x, u.z); });
    // 40 budov po okrajích bojiště
    const { checkPlace } = await import('./js/sim/place.js'), K = ['elektrarna', 'zpracovna', 'tovarna', 'vez', 'vyzkum']; let bn = 0;
    for (let z = -114; z < -48 && bn < 40; z += 11) for (let x = -96; x < 0 && bn < 40; x += 13) { if (z > -106 && z < -62 && x > -84 && x < -12) continue; const k = K[bn % 5], c = checkPlace({ map: w.map, buildings: w.blds, units: [], deposits: w.deposits, owner: 0, foe: () => false }, k, x, z); if (['teren', 'budova', 'nalez'].includes(c.why)) continue; w.addBuilding(k, bn % 3, c, true); bn++; }
    // Dvě fronty proti sobě uprostřed otevřené plochy
    for (const u of w.list) { const s = u.owner === 4 ? 1 : 0, i = (n[s] = (n[s] || 0) + 1) - 1; const p = w.path.nearestFree(-78 + (i % 14) * 4.6, s ? -72 + (i / 14 | 0) * 5 : -112 + (i / 14 | 0) * 5); u.x = p.x; u.z = p.z; u.anchor = { ...p }; u.hp = 5000; }
    tg.view.jump(-48, -84, 85); await new Promise((f) => setTimeout(f, 2500));
    const f = []; let last = performance.now(), end = last + 8000; await new Promise((ok) => { const t = () => { const x = performance.now(); f.push(x - last); last = x; x < end ? requestAnimationFrame(t) : ok(); }; requestAnimationFrame(t); });
    f.sort((a, b) => a - b); const avg = f.reduce((a, b) => a + b) / f.length, i = tg.view.post.info; return { total: w.list.length, kinds: new Set(w.list.map((u) => u.type)).size, fog: !!tg.client.world.fog, blds: w.blds.length, fps: 1000 / avg, p95: f[(f.length * 0.95) | 0], worst: f.at(-1), calls: i.calls, tris: i.triangles, ratio: tg.view.ratio };
  });
  await p.screenshot({ path: new URL('./vystup/vykon.png', import.meta.url).pathname }); await b.close(); return r;
}
for (const u of [false, true]) { const r = await run(u); console.log(`  ${u ? 'bez omezení' : 'běžně     '}: ${r.total} jednotek (${r.kinds} druhů${r.fog ? ', mlha' : ''}) a ${r.blds} budov, ${r.fps.toFixed(0)} snímků/s, 95 % snímků do ${r.p95.toFixed(1)} ms, nejhorší ${r.worst.toFixed(0)} ms, ${r.calls} dávek, rozlišení ${r.ratio}×, ${(r.tris / 1000).toFixed(0)} tis. trojúhelníků`); if (!u && r.fps < 57) process.exitCode = 1; }
web.close();
