// Běží hra i ve skutečně skryté kartě? Otevře na chvíli okno Chrome. node skryte.mjs
import { spawn } from 'node:child_process'; import { mkdtempSync, rmSync } from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { serve } from './server.mjs';
const web = await serve(), dir = mkdtempSync(path.join(os.tmpdir(), 'tg-')), wait = (ms) => new Promise((r) => setTimeout(r, ms));
const ch = spawn('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', ['--remote-debugging-port=0', '--user-data-dir=' + dir, '--no-first-run', '--no-default-browser-check', '--window-size=800,600', `http://localhost:${web.address().port}/three-generals/`]);
const port = await new Promise((r) => ch.stderr.on('data', (d) => { const m = /127\.0\.0\.1:(\d+)/.exec(d); if (m) r(m[1]); })); await wait(2500);
const list = await (await fetch(`http://127.0.0.1:${port}/json`)).json(), t = list.find((x) => x.url.includes('three-generals')), ws = new WebSocket(t.webSocketDebuggerUrl); await new Promise((r) => { ws.onopen = r; });
let id = 0; const ev = (e) => new Promise((r) => { const n = ++id, f = (m) => { const d = JSON.parse(m.data); if (d.id === n) { ws.removeEventListener('message', f); r(d.result.result.value); } }; ws.addEventListener('message', f); ws.send(JSON.stringify({ id: n, method: 'Runtime.evaluate', params: { expression: e, returnByValue: true } })); });
await ev("document.querySelector('#hraci1').click()"); await wait(300); await ev("document.querySelector('#start').click()"); await wait(700);
await fetch(`http://127.0.0.1:${port}/json/new?about:blank`, { method: 'PUT' }); await wait(700);
const g = async () => JSON.parse(await ev('JSON.stringify([document.visibilityState, tg.server.host.battle.world.time])')), a = await g(), t0 = Date.now(); await wait(12000); const b = await g(), k = (b[1] - a[1]) / ((Date.now() - t0) / 1000);
const ok = a[0] === 'hidden' && b[0] === 'hidden' && k > 0.95; console.log(`  ${ok ? 'OK ' : 'CHYBA'} karta: ${a[0]}, rychlost hry ve skryté kartě ${(k * 100).toFixed(0)} %`);
ch.kill(); web.close(); await wait(500); try { rmSync(dir, { recursive: true, force: true }); } catch { /* dočasná složka */ } process.exit(ok ? 0 : 1);
