// Náhledová mapa: kliknutí posune pohled. Pravé tlačítko sem pošle vybrané jednotky, protože levé je tu na posun.
import { el } from './dom.js';
import { FOG_N } from '../sim/fog.js';
import { HALF, WATER_Y, CELL } from '../sim/map.js';

const S = 212;
// Obrázek mapy shora: jeden bod = jedno políčko. Používá ho i výběr mapy v místnosti.
export function paintMap(map) {
  const { N, HALF, EXT, VN, grass, deck } = map, c = document.createElement('canvas'); c.width = c.height = N; const g = c.getContext('2d'), im = g.createImageData(N, N);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const x = (i + 0.5) * CELL - HALF, z = (j + 0.5) * CELL - HALF, h = map.heightAt(x, z), c0 = j * N + i, k = c0 * 4, wet = h < WATER_Y, light = (map.heightAt(x + 2, z + 2) - h) * 14, G = grass ? grass[Math.round((z + EXT) / CELL) * VN + Math.round((x + EXT) / CELL)] : 1;
    const col = deck?.[c0] === 2 ? [176, 172, 162] : wet ? [30 + Math.max(0, 5 + h) * 4, 78 + Math.max(0, 5 + h) * 8, 98 + Math.max(0, 5 + h) * 8] : map.high[c0] ? [96, 91, 84] : [112 + (1 - G) * 44, 106 + (1 - G) * 24, 66 + (1 - G) * 26];
    for (let q = 0; q < 3; q++) im.data[k + q] = Math.max(0, Math.min(255, col[q] + (wet || deck?.[c0] === 2 ? 0 : Math.min(24, h * 2) - light))); im.data[k + 3] = 255;
  }
  g.putImageData(im, 0, 0); return c;
}
export class Minimap {
  constructor(app) {
    this.app = app; this.flashes = []; this.next = 0;
    const c = (this.canvas = el('canvas', { width: S * 2, height: S * 2, id: 'minimapa' })); this.g = c.getContext('2d'); this.bg = paintMap(app.view.map);
    this.root = el('div.mini', {}, c);
    this.dark = document.createElement('canvas'); this.dark.width = this.dark.height = FOG_N; this.darkV = -1;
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
  drawFog(f, K) {
    if (!f) return;
    if (this.darkV !== f.version) {
      this.darkV = f.version; const g = this.dark.getContext('2d'), im = g.createImageData(FOG_N, FOG_N); for (let i = 0; i < f.now.length; i++) im.data[i * 4 + 3] = f.now[i] ? 0 : f.seen[i] ? 105 : 205; g.putImageData(im, 0, 0);
    }
    this.g.drawImage(this.dark, 0, 0, K, K);
  }
  flash(x, z, color) { this.flashes.push({ x, z, color, t: performance.now() }); }
  update(now) {
    if (now < this.next) return; this.next = now + 90; const { g, app } = this, w = app.client?.world; if (!w) return;
    const K = S * 2, m = (v) => ((v + HALF) / (HALF * 2)) * K, col = {}; for (const p of app.client.players) col[p.slot] = p.color;
    g.imageSmoothingEnabled = true; g.drawImage(this.bg, 0, 0, K, K);
    this.drawFog(w.fog, K);
    for (const d of app.view.map.deposits) { const v = w.deposits.get(d.id) ?? 100; if (v <= 0) continue; g.fillStyle = '#5fe0f5'; g.beginPath(); g.arc(m(d.x), m(d.z), 4 + v * 0.05, 0, 7); g.fill(); }
    for (const d of app.view.map.wells) { const o = w.wells.get(d.id), x = m(d.x), z = m(d.z); g.fillStyle = '#0b0e0f'; g.beginPath(); g.moveTo(x, z - 11); g.lineTo(x + 11, z); g.lineTo(x, z + 11); g.lineTo(x - 11, z); g.fill(); g.fillStyle = o?.owner >= 0 ? col[o.owner] : '#d8d2c0'; g.beginPath(); g.moveTo(x, z - 7.5); g.lineTo(x + 7.5, z); g.lineTo(x, z + 7.5); g.lineTo(x - 7.5, z); g.fill(); } // ropné vrty
    for (const b of w.blds.values()) { const s = Math.max(10, b.def.size * 3.6); g.fillStyle = '#0b0e0f'; g.fillRect(m(b.x) - s / 2 - 2, m(b.z) - s / 2 - 2, s + 4, s + 4); g.fillStyle = col[b.owner]; g.fillRect(m(b.x) - s / 2, m(b.z) - s / 2, s, s); }
    for (const u of w.units.values()) { const s = u.def.walk ? 5 : 7; g.fillStyle = '#0b0e0f'; g.fillRect(m(u.x) - s / 2 - 1.5, m(u.z) - s / 2 - 1.5, s + 3, s + 3); g.fillStyle = app.input.sel.has(u.id) ? '#ffffff' : u.empty ? '#9a978e' : col[u.owner]; g.fillRect(m(u.x) - s / 2, m(u.z) - s / 2, s, s); }
    for (const s of w.g.st) if (s[3] > (w.renderT || 0)) { g.strokeStyle = '#ff3b24'; g.lineWidth = 5; g.beginPath(); g.arc(m(s[1]), m(s[2]), 30 + Math.sin(now / 90) * 5, 0, 7); g.stroke(); }
    // Výřez, který je vidět na obrazovce
    const { w: W, h: H } = app.view.size, q = [[0, 0], [W, 0], [W, H], [0, H]].map(([x, y]) => app.view.ground(x, y)); if (q.every(Boolean)) { g.strokeStyle = '#ffffffcc'; g.lineWidth = 2.5; g.beginPath(); q.forEach((p, i) => (i ? g.lineTo(m(p.x), m(p.z)) : g.moveTo(m(p.x), m(p.z)))); g.closePath(); g.stroke(); }
    this.flashes = this.flashes.filter((f) => now - f.t < 3500); for (const f of this.flashes) { const k = ((now - f.t) % 700) / 700; g.strokeStyle = f.color; g.lineWidth = 4; g.globalAlpha = 1 - k; g.beginPath(); g.arc(m(f.x), m(f.z), 6 + k * 34, 0, 7); g.stroke(); g.globalAlpha = 1; }
  }
}
