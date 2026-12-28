// Náhledová mapa: kliknutí posune pohled, pravé tlačítko pošle vybrané jednotky.
import { el } from './dom.js';
import { HALF, WATER_Y, N, CELL } from '../sim/map.js';

const S = 212;
export class Minimap {
  constructor(app) {
    this.app = app; this.flashes = []; this.next = 0;
    const c = (this.canvas = el('canvas', { width: S * 2, height: S * 2, id: 'minimapa' })); this.g = c.getContext('2d'); this.bg = this.paint(app.view.map);
    this.root = el('div.mini', {}, c);
    const at = (e) => { const r = c.getBoundingClientRect(), f = (v, a, w) => Math.max(-HALF + 1, Math.min(HALF - 1, ((v - a) / w) * HALF * 2 - HALF)); return { x: f(e.clientX, r.left, r.width), z: f(e.clientY, r.top, r.height) }; };
    c.addEventListener('contextmenu', (e) => e.preventDefault());
    c.addEventListener('pointerdown', (e) => {
      if (!app.input.active) return; e.preventDefault(); const p = at(e), i = app.input;
      if (e.button === 2 || e.ctrlKey) { if (i.placing || i.mode) i.cancel(); else i.smartAt(p); return; }
      if (e.button !== 0) return; if (i.mode) { i.useMode(p); return; }
      this.drag = true; c.setPointerCapture(e.pointerId); app.view.look(p.x, p.z);
    });
    c.addEventListener('pointermove', (e) => { if (this.drag) { const p = at(e); app.view.look(p.x, p.z); } });
    for (const t of ['pointerup', 'pointercancel']) c.addEventListener(t, () => { this.drag = false; });
  }
  paint(map) {
    const c = document.createElement('canvas'); c.width = c.height = N; const g = c.getContext('2d'), im = g.createImageData(N, N);
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const x = (i + 0.5) * CELL - HALF, z = (j + 0.5) * CELL - HALF, h = map.heightAt(x, z), k = (j * N + i) * 4, light = (map.heightAt(x + 2, z + 2) - h) * 14;
      const col = h < WATER_Y ? [38, 92, 108] : map.high[j * N + i] ? [96, 91, 84] : [112, 106, 66]; for (let q = 0; q < 3; q++) im.data[k + q] = Math.max(0, Math.min(255, col[q] - light + Math.min(24, h * 2))); im.data[k + 3] = 255;
    }
    g.putImageData(im, 0, 0); return c;
  }
  flash(x, z, color) { this.flashes.push({ x, z, color, t: performance.now() }); }
  update(now) {
    if (now < this.next) return; this.next = now + 90; const { g, app } = this, w = app.client?.world; if (!w) return;
    const K = S * 2, m = (v) => ((v + HALF) / (HALF * 2)) * K, col = {}; for (const p of app.client.players) col[p.slot] = p.color;
    g.imageSmoothingEnabled = true; g.drawImage(this.bg, 0, 0, K, K);
    for (const d of app.view.map.deposits) { const v = w.deposits.get(d.id) ?? 100; if (v <= 0) continue; g.fillStyle = '#5fe0f5'; g.beginPath(); g.arc(m(d.x), m(d.z), 4 + v * 0.05, 0, 7); g.fill(); }
    for (const b of w.blds.values()) { const s = Math.max(10, b.def.size * 3.6); g.fillStyle = '#0b0e0f'; g.fillRect(m(b.x) - s / 2 - 2, m(b.z) - s / 2 - 2, s + 4, s + 4); g.fillStyle = col[b.owner]; g.fillRect(m(b.x) - s / 2, m(b.z) - s / 2, s, s); }
    for (const u of w.units.values()) { g.fillStyle = '#0b0e0f'; g.fillRect(m(u.x) - 5, m(u.z) - 5, 10, 10); g.fillStyle = app.input.sel.has(u.id) ? '#ffffff' : col[u.owner]; g.fillRect(m(u.x) - 3.5, m(u.z) - 3.5, 7, 7); }
    // Výřez, který je vidět na obrazovce
    const { w: W, h: H } = app.view.size, q = [[0, 0], [W, 0], [W, H], [0, H]].map(([x, y]) => app.view.ground(x, y)); if (q.every(Boolean)) { g.strokeStyle = '#ffffffcc'; g.lineWidth = 2.5; g.beginPath(); q.forEach((p, i) => (i ? g.lineTo(m(p.x), m(p.z)) : g.moveTo(m(p.x), m(p.z)))); g.closePath(); g.stroke(); }
    this.flashes = this.flashes.filter((f) => now - f.t < 3500); for (const f of this.flashes) { const k = ((now - f.t) % 700) / 700; g.strokeStyle = f.color; g.lineWidth = 4; g.globalAlpha = 1 - k; g.beginPath(); g.arc(m(f.x), m(f.z), 6 + k * 34, 0, 7); g.stroke(); g.globalAlpha = 1; }
  }
}
