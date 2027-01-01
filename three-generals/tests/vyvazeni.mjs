// Vyvážení tanků 5 na 5. Každá dvojice běží ve vlastním procesu, aby to bylo rychlé.
import { fork } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { createBattle } from '../js/sim/setup.js';
import { Bot } from '../js/sim/ai.js';

const [a, c] = process.argv.slice(2), G = 80;
if (!a) {
  const kids = [['unie', 'dynastie'], ['unie', 'duna'], ['dynastie', 'duna'], ['unie', 'imperium'], ['dynastie', 'imperium'], ['duna', 'imperium']].map((p) => new Promise((r) => fork(fileURLToPath(import.meta.url), p).on('exit', r)));
  const codes = await Promise.all(kids);
  process.exit(codes.some(Boolean) ? 1 : 0);
}
const slot = (faction, team) => ({ type: 'ai', faction, team, difficulty: 'stredni', name: faction });
let win = 0;
for (let s = 0; s < G; s++) {
  const flip = s % 2, p = flip ? [slot(c, 1), slot(a, 2)] : [slot(a, 1), slot(c, 2)];
  const b = createBattle({ map: 'jezero', slots: [...p, { type: 'empty' }], empire: { on: false } }, { seed: s * 31 + 9, tanks: 5, base: false });
  for (const k of b.bots.keys()) b.bots.set(k, new Bot(k, 'stredni', 1));
  // Náhodný posun armád: bez něj by se pořád opakovala jedna a tatáž bitva.
  let q = s * 7919 + 13; const r = () => { q = (q * 48271) % 2147483647; return q / 2147483647 - 0.5; };
  for (const o of b.bots.keys()) { const dx = r() * 16, dz = r() * 16; for (const u of b.world.list) if (u.owner === o) { u.x += dx + r() * 3; u.z += dz + r() * 3; } }
  for (let i = 0; i < 12000 && !b.world.over; i++) { for (const x of b.bots.values()) x.update(b.world); b.world.step(); }
  if (b.world.over?.team === (flip ? 2 : 1)) win++;
}
const pct = Math.round((win / G) * 100), ok = pct >= 25 && pct <= 75;
console.log(`  ${ok ? 'OK ' : 'CHYBA'} ${a} proti ${c}: ${pct} % výher`);
process.exit(ok ? 0 : 1);
