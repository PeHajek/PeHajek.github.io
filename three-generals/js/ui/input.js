// Ovládání: výběr, rozkazy, skupiny a kamera. Reaguje na polohu klávesy,
// takže nezáleží na tom, jestli je zapnutá česká nebo anglická klávesnice.
export class Input {
  constructor(app) {
    this.app = app; this.view = app.view; this.canvas = app.view.canvas; this.box = document.getElementById('box');
    this.sel = new Set(); this.groups = {}; this.mode = ''; this.hover = 0; this.keys = new Set(); this.mouse = { x: -1, y: -1, in: false }; this.drag = null; this.last = { t: 0, id: 0 }; this.alert = null;
    const c = this.canvas, on = (t, e, f, o) => t.addEventListener(e, f, o);
    on(c, 'pointerdown', (e) => this.down(e)); on(window, 'pointermove', (e) => this.move(e)); on(window, 'pointerup', (e) => this.up(e)); on(window, 'pointercancel', () => this.endDrag());
    on(window, 'contextmenu', (e) => { if (e.target === c || app.playing) e.preventDefault(); });
    on(c, 'wheel', (e) => this.wheel(e), { passive: false });
    on(window, 'wheel', (e) => { if (e.ctrlKey) e.preventDefault(); }, { passive: false });
    on(window, 'keydown', (e) => this.key(e)); on(window, 'keyup', (e) => this.keys.delete(e.code)); on(window, 'blur', () => { this.keys.clear(); this.mouse.in = false; this.endDrag(); });
    on(document, 'mouseleave', () => { this.mouse.in = false; });
  }
  reset() { this.sel.clear(); this.groups = {}; this.setMode(''); this.alert = null; this.keys.clear(); }
  get cw() { return this.app.client?.world; }
  get active() { return this.app.playing && !!this.cw && !this.app.modal; }
  selected() { const w = this.cw, own = this.app.client.owners(), r = []; if (w) for (const id of this.sel) { const u = w.units.get(id); if (u && !u.gone && own.has(u.owner)) r.push(u); else this.sel.delete(id); } return r; }
  setMode(m) { this.mode = m; this.canvas.classList.toggle('cil', !!m); }

  // Nejbližší jednotka pod kurzorem
  pick(x, y, filter) {
    let best = null, bd = Infinity;
    for (const u of this.cw.units.values()) {
      if (!u.view?.vis || u.gone || (filter && !filter(u))) continue;
      const p = this.view.unitScreen(u), d = Math.hypot(p.x - x, p.y - y), r = Math.max(17, (u.def.radius * 1.25 * this.view.size.h) / (this.view.cam.d * 0.69)); if (d < r && d < bd) { bd = d; best = u; }
    }
    return best;
  }
  mine(u) { return this.app.client.owners().has(u.owner); }
  foe(u) { const p = this.app.client.players, me = p.find((q) => q.slot === this.app.client.slot), o = p.find((q) => q.slot === u.owner); return me && o && me.team !== o.team; }

  down(e) {
    if (!this.active) return; if (document.activeElement !== document.body) document.activeElement?.blur?.();
    const right = e.button === 2 || (e.button === 0 && e.ctrlKey);
    if (right) { e.preventDefault(); if (this.mode) return this.setMode(''); return this.smart(e.clientX, e.clientY); }
    if (e.button === 1) { this.drag = { pan: true, x: e.clientX, y: e.clientY }; e.preventDefault(); return; }
    if (e.button !== 0) return;
    if (this.mode) { const g = this.view.ground(e.clientX, e.clientY), m = this.mode, t = m === 'amove' && this.pick(e.clientX, e.clientY, (u) => this.foe(u)); if (t) this.attack(t); else if (g) this.point(m, g); this.setMode(''); return; }
    this.drag = { x: e.clientX, y: e.clientY, shift: e.shiftKey, on: false };
  }
  move(e) {
    this.mouse = { x: e.clientX, y: e.clientY, in: true, ui: e.target !== this.canvas }; const d = this.drag; if (!d) return;
    if (d.pan) { const k = this.view.cam.d / 700; this.view.pan(-(e.clientX - d.x) * k, -(e.clientY - d.y) * k * 1.2); d.x = e.clientX; d.y = e.clientY; return; }
    if (!d.on && Math.hypot(e.clientX - d.x, e.clientY - d.y) > 6) d.on = true;
    if (d.on) Object.assign(this.box.style, { display: 'block', left: Math.min(d.x, e.clientX) + 'px', top: Math.min(d.y, e.clientY) + 'px', width: Math.abs(e.clientX - d.x) + 'px', height: Math.abs(e.clientY - d.y) + 'px' });
  }
  endDrag() { this.drag = null; this.box.style.display = 'none'; }
  up(e) {
    const d = this.drag; if (!d) return; this.endDrag(); if (d.pan || !this.active) return;
    if (!d.shift) this.sel.clear();
    if (d.on) {
      const [x0, x1] = [d.x, e.clientX].sort((a, b) => a - b), [y0, y1] = [d.y, e.clientY].sort((a, b) => a - b);
      for (const u of this.cw.units.values()) { if (!this.mine(u) || !u.view?.vis) continue; const p = this.view.unitScreen(u); if (p.x >= x0 - 8 && p.x <= x1 + 8 && p.y >= y0 - 8 && p.y <= y1 + 8) this.sel.add(u.id); }
      return;
    }
    const u = this.pick(e.clientX, e.clientY, (q) => this.mine(q)), now = performance.now(); if (!u) return;
    if (this.last.id === u.id && now - this.last.t < 350) { for (const q of this.cw.units.values()) if (this.mine(q) && q.type === u.type && q.view?.vis) this.sel.add(q.id); }
    else if (d.shift && this.sel.has(u.id)) this.sel.delete(u.id); else this.sel.add(u.id);
    this.last = { id: u.id, t: now };
  }

  // Rozkazy: odezva na obrazovce je okamžitá, nečeká se na síť.
  ids() { return this.selected().map((u) => u.id); }
  smart(x, y) { if (!this.ids().length) return; const t = this.pick(x, y, (u) => this.foe(u)); if (t) return this.attack(t); const g = this.view.ground(x, y); if (g) this.point('move', g); }
  attack(u) { const ids = this.ids(); if (!ids.length) return; this.app.client.command({ k: 'attack', ids, t: u.id }); this.view.mark(u.x, u.z, '#ff4a30'); }
  point(k, g) { const ids = this.ids(); if (!ids.length) return; this.app.client.command({ k, ids, x: Math.round(g.x * 10) / 10, z: Math.round(g.z * 10) / 10 }); this.view.mark(g.x, g.z, { move: '#8dff6a', amove: '#ff4a30', patrol: '#62c8ff' }[k]); }
  command(k) {
    if (!this.active) return;
    if (k === 'all') { this.sel.clear(); for (const u of this.cw.units.values()) if (this.mine(u)) this.sel.add(u.id); return; }
    const ids = this.ids(); if (!ids.length) return; if (k === 'stop') { this.app.client.command({ k: 'stop', ids }); this.setMode(''); } else this.setMode(this.mode === k ? '' : k);
  }

  key(e) {
    const { app } = this; if (e.target.tagName === 'INPUT' || !app.playing) return;
    if (e.code === 'Escape') { e.preventDefault(); if (app.modal) app.closeModal(); else if (this.mode) this.setMode(''); else if (this.sel.size) this.sel.clear(); else app.showMenu(); return; }
    if (e.metaKey || e.ctrlKey) return; if (e.code === 'KeyP') { if (!e.repeat && !app.locked) app.togglePause(); return; }
    if (e.code === 'KeyF') { if (!e.repeat) app.fullscreen(); return; } if (!this.active) return;
    const map = { KeyA: 'amove', KeyM: 'move', KeyH: 'patrol', KeyS: 'stop', KeyQ: 'all' }; if (map[e.code]) { if (!e.repeat) this.command(map[e.code]); return; }
    if (e.code.startsWith('Arrow')) { this.keys.add(e.code); e.preventDefault(); return; }
    if (e.code === 'KeyN') return app.showHelp(); if (e.code === 'KeyB') { const u = [...this.cw.units.values()].filter((q) => this.mine(q)); this.center(this.selected().length ? this.selected() : u); return; }
    if (e.code === 'Space') { e.preventDefault(); if (this.alert) this.view.look(this.alert.x, this.alert.z); return; }
    // + a - na hlavní i numerické klávesnici
    if (e.code === 'Equal' || e.code === 'NumpadAdd' || e.key === '+') { if (!/^Digit/.test(e.code)) { this.view.zoom(0.87); return; } } if (e.code === 'Minus' || e.code === 'Slash' || e.code === 'NumpadSubtract') { this.view.zoom(1.15); return; }
    const m = /^Digit([1-9])$/.exec(e.code); if (!m) return; const n = m[1]; e.preventDefault();
    if (e.shiftKey) { const ids = this.ids(); if (ids.length) this.groups[n] = ids; return; }
    const g = (this.groups[n] || []).filter((id) => this.cw.units.has(id)); if (!g.length) return; const same = g.length === this.sel.size && g.every((id) => this.sel.has(id));
    if (same && performance.now() - (this.gt || 0) < 450) this.center(this.selected()); this.gt = performance.now(); this.sel = new Set(g);
  }
  center(us) { if (us.length) this.view.look(us.reduce((a, u) => a + u.x, 0) / us.length, us.reduce((a, u) => a + u.z, 0) / us.length); }

  wheel(e) {
    e.preventDefault(); if (!this.active) return; const k = e.deltaMode === 1 ? 16 : 1;
    if (e.ctrlKey) return this.view.zoom(Math.exp(e.deltaY * 0.012)); // roztažení dvěma prsty
    if (this.app.prefs.device === 'mys') return this.view.zoom(Math.exp(Math.max(-60, Math.min(60, e.deltaY * k)) * 0.004)); const s = this.view.cam.d / 900; this.view.pan(e.deltaX * k * s, e.deltaY * k * s * 1.15);
  }
  update(dt) {
    if (!this.active) { this.hover = 0; return; } const v = this.view.cam.d * 1.05 * dt, K = this.keys, M = this.mouse; let x = (K.has('ArrowRight') ? 1 : 0) - (K.has('ArrowLeft') ? 1 : 0), z = (K.has('ArrowDown') ? 1 : 0) - (K.has('ArrowUp') ? 1 : 0);
    if (this.app.prefs.edge && M.in && !this.drag && document.hasFocus()) { const { w, h } = this.view.size; if (M.x < 3) x -= 1; if (M.x > w - 4) x += 1; if (M.y < 3) z -= 1; if (M.y > h - 4) z += 1; }
    if (x || z) this.view.pan(x * v, z * v); const u = M.in && !M.ui && !this.drag ? this.pick(M.x, M.y) : null; this.hover = u ? u.id : 0;
    if (this.sel.size) this.canvas.style.cursor = u && this.foe(u) ? 'crosshair' : ''; else this.canvas.style.cursor = '';
  }
}
