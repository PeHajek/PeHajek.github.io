// Ovládání: výběr, rozkazy, skupiny a kamera. Reaguje na polohu klávesy,
// takže nezáleží na tom, jestli je zapnutá česká nebo anglická klávesnice.
import { UNIT_KEYS, BUILDINGS, BUILDING_KEYS, techsOf, skillOf, UNITS, ROLES, ROLE_KEY, POWERS, makes, typeOf, effect, buildingText, hasTunnel, powersOf, buildable, SKILLS, TUNNEL, tunnelSize, defOf, flying, upgradeOf, buildKey, HACK, STRIKE, MEND, gunOf } from '../sim/data.js';
import { vehicle } from '../sim/special.js';
import { seizable } from '../sim/elite.js';
import { checkPlace, WHY } from '../sim/place.js';
import { cellAt } from '../sim/fog.js';
import { WELL } from '../sim/wells.js';

export const count = (n) => `${n} ${n === 1 ? 'jednotka' : n < 5 ? 'jednotky' : 'jednotek'}`;
const ring = (b) => (b && (b.def.range || b.def.dome?.r || b.def.pull?.r)) || 0; // dostřel věže, okraj štítu nebo dosah magnetu
const shop = (b) => (b && (b.kind === 'tovarna' || b.kind === 'kasarna') ? b.def.radius + MEND.r : 0); // kde se jednotky opraví a vyléčí
export class Input {
  constructor(app) {
    this.app = app; this.view = app.view; this.canvas = app.view.canvas; this.box = document.getElementById('box');
    this.sel = new Set(); this.groups = {}; this.groupOf = new Map(); this.pv = { x: 0, z: 0 }; this.mode = ''; this.hover = 0; this.keys = new Set(); this.mouse = { x: -1, y: -1, in: false }; this.drag = null; this.last = { t: 0, id: 0 }; this.alert = null;
    this.bsel = 0; this.menu = ''; this.placing = ''; this.spot = null; this.spotWhy = ''; this.selling = false; this.power = '';
    const c = this.canvas, on = (t, e, f, o) => t.addEventListener(e, f, o);
    on(c, 'pointerdown', (e) => this.down(e)); on(window, 'pointermove', (e) => this.move(e)); on(window, 'pointerup', (e) => this.up(e)); on(window, 'pointercancel', () => this.endDrag());
    on(window, 'contextmenu', (e) => { if (e.target === c || app.playing) e.preventDefault(); });
    on(c, 'wheel', (e) => this.wheel(e), { passive: false });
    on(window, 'wheel', (e) => { if (e.ctrlKey) e.preventDefault(); }, { passive: false });
    on(window, 'keydown', (e) => this.key(e)); on(window, 'keyup', (e) => this.keys.delete(e.code)); on(window, 'blur', () => { this.keys.clear(); this.mouse.in = false; this.endDrag(); });
    on(document.documentElement, 'mouseleave', (e) => { this.mouse = { x: e.clientX, y: e.clientY, in: false, left: performance.now() }; });
  }
  reset() { this.sel.clear(); this.bsel = 0; this.menu = ''; this.setPlacing(''); this.groups = {}; this.groupOf.clear(); this.setMode(''); this.alert = null; this.keys.clear(); }
  get cw() { return this.app.client?.world; }
  get active() { return this.app.playing && !!this.cw && !this.app.modal; }
  selected() { const w = this.cw, own = this.app.client.owners(), r = []; if (w) for (const id of this.sel) { const u = w.units.get(id); if (u && !u.gone && !u.empty && own.has(u.owner)) r.push(u); else this.sel.delete(id); } return r; }
  setMode(m, power = '') { this.mode = m; this.power = power; if (m) { this.setPlacing(''); this.menu = ''; this.app.hud.list.hidden = true; } this.canvas.classList.toggle('cil', !!m); }
  setPlacing(k) { if (k) this.app.hud.list.hidden = true; /* hned, ať nezakrývá mapu */ this.placing = k; this.spot = null; if (!k) this.view.base?.setGhost('', '', null); }
  cancel() { this.setMode(''); this.setPlacing(''); this.menu = ''; }

  // ---- Základna ----
  building() { const b = this.bsel && this.cw?.blds.get(this.bsel); if (b && !b.gone && this.mine(b)) return b; this.bsel = 0; this.selling = false; return null; }
  selectBuilding(b) { this.sel.clear(); this.bsel = b ? b.id : 0; this.selling = false; }
  get purse() { return this.cw?.me[this.app.client.slot] || { m: 0, b: {} }; }
  faction(slot = this.app.client.slot) { return this.app.client.players.find((p) => p.slot === slot).faction; }
  ownBlds(kinds, done = true) { const s = this.app.client.slot; return [...this.cw.blds.values()].filter((b) => b.owner === s && !b.gone && (!done || b.prog >= 1) && kinds.includes(b.kind)); }
  // which = 'build' nebo 'units'
  toggleMenu(which) { if (!this.active) return; const m = this.menu === which || (which === 'build' && this.placing) ? '' : which; this.cancel(); this.menu = m; this.app.hud.next = 0; }
  place(kind) {
    if (!this.active) return; const d = BUILDINGS[kind];
    if (kind !== 'velitelstvi' && !this.ownBlds(['velitelstvi']).length) return this.app.no(WHY.velitelstvi); if (d.needs && !this.ownBlds([d.needs]).length) return this.app.no('Nejdřív postav: ' + BUILDINGS[d.needs].name.toLowerCase());
    if (d.max && this.ownBlds([kind], false).length >= d.max) return this.app.no(WHY.max); if (![...this.cw.units.values()].some((u) => u.def.dozer && !u.gone && u.owner === this.app.client.slot)) return this.app.no('Budovy staví buldozer a žádný nemáš. Vyrob ho: stiskni T a potom J.'); if (this.purse.m < BUILDINGS[kind].cost) return this.poor(); this.setMode(''); this.menu = ''; this.setPlacing(kind); this.app.hud.next = 0;
  }
  placeKey(key) { const k = buildable(this.faction()).find((q) => buildKey(q) === key); if (k) this.place(k); }
  check(kind, g) {
    const c = this.app.client, ctx = { map: this.view.map, buildings: this.cw.blds.values(), units: this.cw.units.values(), owner: c.slot, faction: this.faction(), foe: (u) => this.foe(u), deposits: this.view.map.deposits.map((d) => ({ ...d, left: this.cw.deposits.get(d.id) ?? 1 })) };
    return checkPlace(ctx, kind, g.x, g.z);
  }
  // ---- Velitel: schopnosti a ničivá zbraň ----
  myWeapon() { const s = this.app.client.slot, w = this.cw.g.sw.filter((q) => q[0] === s).sort((a, b) => a[2] - b[2])[0]; return w && { id: w[1], left: w[2] }; }
  // Řádek nabídky velitele: 0-3 schopnosti, 4 ničivá zbraň
  commander(i) {
    if (!this.active) return; const F = this.faction(), key = powersOf(F)[i], me = this.purse, app = this.app;
    if (i === 4) { const w = this.myWeapon(), n = buildingText(F, 'zbran').name; if (!w) return app.no(`Nejdřív postav: ${n}`); if (w.left > 0) return app.no(`${n} se ještě nabíjí`); if (me.d > me.s) return app.no('Málo energie na odpálení'); return this.setMode('strike'); }
    if (!key) return; const P = POWERS[key]; if (!(key in (me.pw || {}))) { if ((me.pt || 0) < P.cost) return app.no('Chybí body velitele. Získáš je bojem.'); app.client.command({ k: 'learn', o: app.client.slot, p: key }); app.sound.play('hodnost', 0.6); return; }
    if (me.pw[key] > 0) return app.no(`${P.name}: znovu za ${me.pw[key]} s`); this.setMode('power', key);
  }
  // ---- Schopnosti jednotek ----
  // Vybraná jednotka se schopností; přednost má ta, která je nabitá.
  skilled() { const l = this.skills; return l.find((u) => !this.skillWait(u)) || l[0]; }
  get skills() { return this.selected().filter((u) => skillOf(u.def, this.cw.me[u.owner]?.t)); } // i s ohledem na výzkum
  skillWait(u) { return this.cw.me[u.owner]?.sk?.[u.id]?.[0] || 0; }
  useSkill() {
    if (!this.active) return; const u = this.skilled(); if (!u) return; const S = SKILLS[u.def.skill], left = this.skillWait(u); if (u.fl & 64) return this.app.no('Jednotka je teď vyřazená výpadkem'); if (left) return this.app.no(`${S.name}: znovu za ${left} s`);
    if (S.aim) return this.setMode(this.mode === 'skill' ? '' : 'skill'); this.sendSkill(u);
  }
  // Overload: přikoupí kulomet jednomu z vybraných tanků, které ho ještě nemají
  get bare() { return this.selected().filter((u) => u.def.mg && !u.mg && !(u.fl & 512)); }
  buyMg() { const u = this.bare[0]; if (!u || !this.active) return; if ((this.cw.me[u.owner]?.m ?? 0) < u.def.mg.cost) return this.poor(); this.app.client.command({ k: 'mg', ids: [u.id] }); this.app.sound.play('rozkaz'); }
  // Karel: po stisku tlačítka se klikne na vozidlo, kterému má sestřelit řidiče
  get snipers() { return this.selected().filter((u) => u.def.sniper); }
  aimDriver() { if (this.active && this.snipers.length) this.setMode(this.mode === 'driver' ? '' : 'driver'); }
  driver(t) {
    if (!t || t.b || !vehicle(t)) return this.app.no('Klikni na nepřátelské vozidlo'); if (t.empty) return this.app.no('Tohle vozidlo už řidiče nemá');
    const l = this.snipers; this.setMode(''); if (!l.length) return; this.app.client.command({ k: 'driver', ids: l.map((u) => u.id), t: t.id }); this.view.mark(t.x, t.z, '#ff4a30'); this.app.sound.play('utok');
  }
  sendSkill(u, g) { const s = u.def.skill, ids = SKILLS[s].all ? this.skills.filter((q) => q.def.skill === s && !this.skillWait(q)).map((q) => q.id) : [u.id]; this.app.client.command({ k: 'skill', ids, s, ...(g ? { x: g.x, z: g.z } : {}) }); this.app.sound.play('rozkaz'); }
  aimRadius() { return this.mode === 'strike' ? STRIKE[this.cw.blds.get(this.myWeapon()?.id)?.f || this.faction()].aim : this.mode === 'power' ? POWERS[this.power].r : this.mode === 'skill' ? SKILLS[this.skilled()?.def.skill]?.r || 0 : 0; }
  poor() { this.app.no(WHY.penize); }
  // Vyrobí jednotku ve vybrané budově, jinak v té s nejkratší frontou.
  train(role) {
    if (!this.active) return; const type = typeOf(this.faction(), role), U = UNITS[type], len = (b) => this.purse.b[b.id]?.q?.length || 0, can = this.ownBlds(BUILDING_KEYS).filter((b) => makes(this.faction(), b.kind).includes(type)), s = this.building();
    if (U.needs && !this.ownBlds([U.needs]).length) return this.app.no(`${U.name}: nejdřív postav ${BUILDINGS[U.needs].name.toLowerCase()}`); if (!can.length) return this.app.no(`${U.name}: nejdřív postav ${{ tovarna: 'továrnu na vozidla', zpracovna: 'rafinerii' }[U.from] || BUILDINGS[U.from].name.toLowerCase()}`);
    if (U.max && this.owned(type) >= U.max) return this.app.no(`${U.name}: víc než ${U.max} najednou mít nemůžeš`);
    if (this.purse.m < U.cost) return this.poor(); can.sort((a, b) => len(a) - len(b)); this.app.client.command({ k: 'train', id: (can.find((b) => b.id === s?.id) || can[0]).id, u: type });
  }
  // Kolik kusů mám, i s těmi ve výrobě
  owned(type) { const s = this.app.client.slot, i = UNIT_KEYS.indexOf(type); let n = 0; for (const u of this.cw.units.values()) if (u.owner === s && u.type === type && !u.gone) n++; for (const b of Object.values(this.purse.b)) for (const q of b.q || []) if (q === i) n++; return n; }
  sell() { const b = this.building(); if (!b) return; if (!this.selling) { this.selling = true; setTimeout(() => { this.selling = false; }, 2500); return; } this.app.client.command({ k: 'sell', id: b.id }); this.selectBuilding(null); }
  // Opraví ji buldozer: přijede nejbližší volný. Druhé stisknutí opravu zruší.
  repair() {
    const b = this.building(); if (!b || b.prog < 1) return; const on = !!this.cw.me[b.owner]?.b[b.id]?.f;
    if (!on && b.hp >= b.maxHp) return this.app.no('Budova je v pořádku'); if (!on && !this.dozerOf(b.owner)) return this.app.no('Budovy opravuje buldozer a žádný nemáš. Vyrob ho: stiskni T a potom J.');
    this.app.client.command({ k: 'fix', id: b.id }); this.app.toast(on ? 'Oprava zrušena' : 'Buldozer jede budovu opravit');
  }
  dozerOf(slot) { return [...this.cw.units.values()].some((u) => u.def.dozer && !u.gone && !u.empty && u.owner === slot); }
  cycle(kinds) { const l = this.ownBlds(kinds); if (!l.length) return; const b = l[(l.findIndex((q) => q.id === this.bsel) + 1) % l.length]; this.selectBuilding(b); this.view.look(b.x, b.z + 6); }
  useMode(g, foe) {
    const m = this.mode, key = this.power, c = this.app.client;
    if (m === 'power') { const f = this.cw.fog; if (POWERS[key].see && f && !f.now[cellAt(g.x, g.z)]) return this.app.no('Tohle jde použít jen na místě, kam vidíš'); this.setMode(''); c.command({ k: 'power', o: c.slot, p: key, x: g.x, z: g.z }); this.view.mark(g.x, g.z, '#ffd75a'); return; }
    if (m === 'skill') { const u = this.skilled(); this.setMode(''); if (u) { this.sendSkill(u, g); this.view.mark(g.x, g.z, '#ffd75a'); } return; }
    if (m === 'strike') { const w = this.myWeapon(); this.setMode(''); if (w) c.command({ k: 'strike', id: w.id, x: g.x, z: g.z }); return; }
    this.setMode(''); if (m === 'mark') this.app.client.send({ k: 'mark', x: g.x, z: g.z }); else if (m === 'amove' && foe) this.attack(foe); else this.point(m, g);
  }

  // Nejbližší jednotka pod kurzorem
  pick(x, y, filter) {
    let best = null, bd = Infinity;
    for (const u of this.cw.units.values()) {
      if (!u.view?.vis || u.gone || (filter && !filter(u))) continue;
      const p = this.view.unitScreen(u), d = Math.hypot(p.x - x, p.y - y), r = Math.max(17, (u.def.radius * 1.25 * this.view.size.h) / (this.view.cam.d * 0.69)); if (d < r && d < bd) { bd = d; best = u; }
    }
    return best;
  }
  mine(u) { return !u.empty && this.app.client.owners().has(u.owner); }
  foe(u) { const p = this.app.client.players, me = p.find((q) => q.slot === this.app.client.slot), o = p.find((q) => q.slot === u.owner); return me && o && me.team !== o.team; }

  down(e) {
    if (!this.active) return; if (document.activeElement !== document.body) document.activeElement?.blur?.();
    const right = e.button === 2 || (e.button === 0 && e.ctrlKey);
    if (right) { e.preventDefault(); if (this.mode || this.placing || this.menu) return this.cancel(); this.sel.clear(); this.selectBuilding(null); return; }
    if (e.button === 1) { this.drag = { pan: true, x: e.clientX, y: e.clientY }; e.preventDefault(); return; }
    if (e.button !== 0) return;
    if (this.placing) {
      const g = this.view.ground(e.clientX, e.clientY), k = this.placing; if (!g) return; const s = this.check(k, g); if (!s.ok) { this.app.no(WHY[s.why]); return; }
      this.app.client.command({ k: 'build', o: this.app.client.slot, b: k, x: s.x, z: s.z, ids: this.selected().filter((u) => u.def.dozer).map((u) => u.id) }); if (!e.shiftKey || this.purse.m < BUILDINGS[k].cost * 2) this.setPlacing(''); return;
    }
    this.menu = '';
    if (this.mode) { const g = this.view.ground(e.clientX, e.clientY), t = (this.mode === 'amove' || this.mode === 'driver') && this.foeAt(e.clientX, e.clientY); if (this.mode === 'driver') this.driver(t); else if (g) this.useMode(g, t); return; }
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
    if (d.on) {
      const had = new Set(this.sel), hadB = this.bsel; if (!d.shift) { this.sel.clear(); this.selectBuilding(null); }
      const [x0, x1] = [d.x, e.clientX].sort((a, b) => a - b), [y0, y1] = [d.y, e.clientY].sort((a, b) => a - b);
      for (const u of this.cw.units.values()) { if (!this.mine(u) || !u.view?.vis) continue; const p = this.view.unitScreen(u); if (p.x >= x0 - 8 && p.x <= x1 + 8 && p.y >= y0 - 8 && p.y <= y1 + 8) this.sel.add(u.id); }
      // Ve směsi vyber jen bojové jednotky, sběrače a buldozery ať dál pracují.
      const got = this.selected(); if (got.some((u) => u.def.damage)) for (const u of got) if (u.def.cargo || u.def.dozer) this.sel.delete(u.id);
      if (this.sel.size) this.bsel = 0; else { this.sel = had; this.bsel = hadB; } return; // prázdný rámeček výběr nezruší
    }
    // Levý klik: vlastní jednotku nebo budovu vybere, jinam pošle vybrané jednotky.
    const x = e.clientX, y = e.clientY, now = performance.now(), busy = this.ids().length > 0, gun = busy ? null : this.gun, u = this.pick(x, y, (q) => this.mine(q) || (busy && (q.empty || this.foe(q))) || (gun && !q.empty && this.foe(q)));
    if (!u || !this.mine(u)) {
      const b = u ? null : this.view.pickBuilding(x, y, this.cw.blds.values()); if (busy && (u || !b || !this.mine(b) || this.siteAt(b) || this.fieldAt(b) || hasTunnel(this.faction(b.owner), b.kind))) return this.smart(x, y);
      if (gun && (u || (b && this.foe(b)))) return this.aimGun(gun, u || b);
      if (b && b.id === this.bsel && hasTunnel(this.faction(b.owner), b.kind) && this.hidden(b.owner).length) return this.leaveTunnel(b); // druhý klik na vybraný vstup pustí všechny ven
      if (b && this.mine(b)) this.selectBuilding(b); else if (!busy && this.hidden().length && this.tunnelAt(x, y)) this.leaveTunnel(this.tunnelAt(x, y), this.app.client.slot); /* věž spojence: vypustí jen moje jednotky */ else if (this.building()) this.smart(x, y); else if (!busy && !b && this.wellAt(x, y)) this.drill(this.wellAt(x, y)); return;
    }
    if (!d.shift) this.sel.clear(); this.bsel = 0;
    if (this.last.id === u.id && now - this.last.t < 350) { for (const q of this.cw.units.values()) if (this.mine(q) && q.type === u.type && q.view?.vis) this.sel.add(q.id); }
    else if (d.shift && this.sel.has(u.id)) this.sel.delete(u.id); else this.sel.add(u.id);
    this.last = { id: u.id, t: now };
  }

  // ---- Střílny: hráč určí cíl, na který mají střílet přednostně ----
  get gun() { const b = this.building(); return b && b.prog >= 1 && b.def.range ? b : null; }
  reaches(b, t) { const d = Math.hypot(t.x - b.x, t.z - b.z) - (t.b ? t.def.radius : 0); return d <= gunOf(b.def, t).range + 0.3 && d >= (b.def.min || 0); }
  aimed(b) { const id = b && this.cw.me[b.owner]?.b[b.id]?.x, t = id && (this.cw.units.get(id) || this.cw.blds.get(id)); return t && !t.gone ? t : null; } // null i tehdy, když ho právě není vidět
  aimGun(b, t) {
    if (!t) { this.app.client.command({ k: 'aim', id: b.id, t: 0 }); return this.app.sound.play('rozkaz'); }
    if (!effect(b.def, t)) return this.app.no(flying(t) ? 'Tahle střílna na letadla nestřílí' : t.def.sub ? 'Na ponorku střílny nestřílí, pošli hlídkový člun' : 'Na tenhle cíl střílna nestřílí');
    this.app.client.command({ k: 'aim', id: b.id, t: t.id }); this.view.mark(t.x, t.z, '#ff4a30'); this.app.sound.play('utok');
    this.app.toast(this.reaches(b, t) ? `Střílna míří přednostně na: ${t.b ? buildingText(this.faction(t.owner), t.kind).name : t.def.name}` : 'Cíl je mimo dostřel. Střílna na něj začne střílet, jakmile se přiblíží.');
  }

  // Rozkazy: odezva na obrazovce je okamžitá, nečeká se na síť.
  ids() { return this.selected().map((u) => u.id); }
  foeAt(x, y) { return this.pick(x, y, (u) => this.foe(u)) || this.view.pickBuilding(x, y, [...this.cw.blds.values()].filter((b) => this.foe(b))); }
  smart(x, y) {
    const b = this.building(), g = this.view.ground(x, y); if (b) { if (g) this.smartAt(g); return; } if (!this.ids().length) return;
    const e = this.pick(x, y, (u) => u.empty); if (e && (this.selected().some((u) => u.def.walk) || !this.foe(e))) return this.board(e);
    const t = this.foeAt(x, y); if (t && this.selected().some((u) => u.def.damage || u.def.seize || u.def.hack || u.def.boom)) return this.attack(t); const q = this.view.pickBuilding(x, y, this.cw.blds.values()); if (this.siteAt(q)) return this.work(q); if (this.fieldAt(q)) return this.land(q); const v = this.tunnelAt(x, y); if (v) return this.dig(v); const o = !q && this.wellAt(x, y); if (o) return this.drill(o); if (g) this.smartAt(g);
  }
  // Vlastní rozestavěná nebo poškozená budova, na kterou jde poslat vybraný buldozer
  siteAt(b) { return !!b && !b.gone && (b.prog < 1 || b.hp < b.maxHp) && this.mine(b) && this.selected().some((u) => u.def.dozer && u.owner === b.owner); }
  work(b) { this.app.client.command({ k: 'work', ids: this.selected().filter((u) => u.def.dozer).map((u) => u.id), t: b.id }); this.view.mark(b.x, b.z, '#ffd75a'); this.app.sound.play('rozkaz'); }
  // Prázdné vozidlo: nastoupí do něj nejbližší vybraný pěšák.
  board(t) {
    const l = this.selected().filter((u) => u.def.walk); if (!l.length) return this.app.no('Do prázdného vozidla musí nastoupit pěšák');
    this.app.client.command({ k: 'board', ids: l.map((u) => u.id), t: t.id }); this.view.mark(t.x, t.z, '#22d8cc'); this.app.sound.play('rozkaz');
  }
  // Letiště, na které jde poslat vybraná letadla; b = nic → najde si ho hostitel
  get planes() { return this.selected().filter((u) => u.def.air && !u.land); }
  fieldAt(b) { return !!b && !b.gone && b.kind === 'letiste' && b.prog >= 1 && !this.foe(b) && this.planes.length > 0; }
  land(b) {
    const l = this.planes; if (!l.length) return; if (!b && ![...this.cw.blds.values()].some((q) => this.fieldAt(q))) return this.app.no('Nejdřív postav letiště');
    this.app.client.command({ k: 'land', ids: l.map((u) => u.id), ...(b ? { t: b.id } : {}) }); if (b) this.view.mark(b.x, b.z, '#8dff6a'); this.app.sound.play('rozkaz');
  }
  // Vylepšení vybrané obrany na druhou úroveň
  upgrade(b = this.building()) {
    const U = b && upgradeOf(b.kind); if (!U || b.prog < 1) return; if (b.lv > 1) return this.app.no('Vyšší úroveň už není'); if (this.cw.me[b.owner]?.b[b.id]?.u !== undefined) return this.app.no('Vylepšení už běží');
    if ((this.cw.me[b.owner]?.m ?? 0) < U.cost) return this.poor(); this.app.client.command({ k: 'up', id: b.id }); this.app.sound.play('rozkaz');
  }
  // Vlastní nebo spojenecká věž s tunelem pod kurzorem
  tunnelAt(x, y) { return this.view.pickBuilding(x, y, [...this.cw.blds.values()].filter((b) => !b.gone && b.prog >= 1 && !this.foe(b) && hasTunnel(this.faction(b.owner), b.kind))); }
  // Pošle vybrané jednotky, ať se schovají v tunelu.
  dig(b) {
    const l = this.selected().filter((u) => !u.def.air && !u.def.sea), size = (d) => d.reduce((s, q) => s + tunnelSize(q), 0), room = TUNNEL.cap - size(this.hidden(l[0]?.owner).map((i) => UNITS[UNIT_KEYS[i]])), least = Math.min(...l.map((u) => tunnelSize(u.def))); if (!l.length) return this.app.no('Letadla a lodě se do tunelu nevejdou'); if (room < least) { if (this.mine(b)) this.selectBuilding(b); return this.app.no('V tunelu je plno (10 vojáků nebo 5 vozidel). Klikni na vstup ještě jednou nebo stiskni J: všichni vyjedou ven.'); }
    this.app.client.command({ k: 'tunnel', ids: l.map((u) => u.id), t: b.id }); this.view.mark(b.x, b.z, '#22d8cc'); this.app.sound.play('rozkaz'); this.dugAt = this.mine(b) ? b.id : 0; this.dugT = performance.now(); this.dugO = l[0].owner; if (size(l.map((u) => u.def)) > room) this.app.toast(`Všichni se nevejdou. V tunelu je volných míst: ${room} (voják zabere jedno, vozidlo dvě)`);
  }
  // Kdo je schovaný v tunelech: seznam čísel typů jednotek
  hidden(slot = this.app.client.slot) { return this.cw?.me[slot]?.tn || []; }
  // Rozkaz platí pro všechny, i pro ty, kdo teprve vcházejí, proto stačí jednou.
  leaveTunnel(b, o = b.owner) { if (!this.hidden(o).length && !this.digging(o)) return this.app.no('V tunelu nikdo není'); this.app.client.command({ k: 'leave', o, t: b.id }); this.view.mark(b.x, b.z + 4, '#22d8cc'); this.app.sound.play('rozkaz'); this.dugAt = 0; }
  digging(o) { return performance.now() - (this.dugT || -1e9) < 30000 && this.dugO === o; } // před chvílí jsem tam někoho poslal
  // Rozkaz na místo v mapě: shromaždiště, těžba, nebo přesun
  wellAt(x, y) { let best = null, bd = Infinity; const r = Math.max(24, (3.4 * this.view.size.h) / (this.view.cam.d * 0.69)); for (const o of this.view.map.wells) { const p = this.view.screen(o.x, this.view.map.heightAt(o.x, o.z) + 1.8, o.z), d = Math.hypot(p.x - x, p.y - y); if (p.ok && d < r && d < bd) { bd = d; best = o; } } return best; }
  // Pošle pěšáky obsadit ropný vrt; ostatní vybrané jednotky je doprovodí.
  drill(o) {
    const l = this.selected(), own = this.cw.wells.get(o.id)?.owner ?? -1, p = this.app.client.players, ally = own >= 0 && !this.foe({ owner: own });
    if (!l.length) return this.app.toast(own < 0 ? `Ropný vrt: pošli k němu pěšáky a každých ${WELL.every} s ti přidá ${WELL.pay} peněz` : ally ? `Ropný vrt přidává peníze, patří: ${p.find((q) => q.slot === own).name}` : 'Ropný vrt patří nepříteli. Pošli pěšáky a seber mu ho.');
    if (!ally && !l.some((u) => u.def.walk)) this.app.no('Ropný vrt obsadí jen pěšáci'); this.point('move', o);
  }
  smartAt(g) {
    const b = this.building(); if (b) { if (makes(this.faction(b.owner), b.kind).length) { this.app.client.command({ k: 'rally', id: b.id, x: g.x, z: g.z }); this.view.mark(g.x, g.z, '#b8ff8a'); } return; }
    const har = this.selected().filter((u) => u.def.cargo).map((u) => u.id), d = har.length && this.view.map.deposits.find((q) => Math.hypot(q.x - g.x, q.z - g.z) < 6 && (this.cw.deposits.get(q.id) ?? 1) > 0);
    if (!d) return this.point('move', g); this.app.client.command({ k: 'mine', ids: har, d: d.id }); this.view.mark(d.x, d.z, '#5fe0f5'); const rest = this.ids().filter((i) => !har.includes(i)); if (rest.length) this.app.client.command({ k: 'move', ids: rest, x: g.x, z: g.z });
  }
  attack(u) {
    const ids = this.ids(); if (!ids.length) return; const raid = this.selected().filter((q) => q.def.seize), hop = raid.length > 0 && seizable({ team: 0 }, { ...u, team: 1 }), armor = this.selected().some((q) => q.def.damage || q.def.boom), hack = this.selected().some((q) => q.def.hack);
    if (hack && !armor && !raid.length) { if (!u.b) return this.app.no('Hacker umí ovládnout jen budovy'); if (u.prog < 1) return this.app.no('Hacker umí ovládnout jen dostavěnou budovu'); this.app.client.command({ k: 'attack', ids, t: u.id }); this.view.mark(u.x, u.z, '#4dff86'); this.app.sound.play('utok'); return; }
    if (raid.length && !hop && !armor) return this.app.no('Pirát umí obsadit jen vozidla. Budovu, letadlo, loď ani pěšáka ne.'); if (hop && !armor) { this.app.client.command({ k: 'attack', ids, t: u.id }); this.view.mark(u.x, u.z, '#22d8cc'); this.app.sound.play('utok'); return }
    if (flying(u) && !this.selected().some((q) => q.mg || effect(q.def, u) > 0)) return this.app.no('Na letadla ve vzduchu střílí jen rakety, protiletadlové vozy a věže');
    const armed = this.selected().filter((q) => q.def.damage); if (armed.length && !armed.some((q) => effect(q.def, u) > 0 || (q.mg && flying(u)))) { if (armed.every((q) => q.def.sniper)) return this.app.no('Karel střílí jen na pěšáky a na řidiče vozidel'); if (u.def.sub) return this.app.no('Na ponorku stačí jen hlídkový člun nebo jiná ponorka'); if (armed.every((q) => q.def.sub)) return this.app.no('Torpéda ponorky ničí jen lodě a přístavy'); }
    this.app.client.command({ k: 'attack', ids, t: u.id }); this.view.mark(u.x, u.z, '#ff4a30'); this.app.sound.play('utok'); }
  // Vybrané jednotky odpoví hlasem své frakce.
  point(k, g) { const ids = this.ids(); if (!ids.length) return; this.app.sound.play(k === 'amove' ? 'utok' : 'rozkaz'); this.app.client.command({ k, ids, x: Math.round(g.x * 10) / 10, z: Math.round(g.z * 10) / 10 }); this.view.mark(g.x, g.z, { move: '#8dff6a', amove: '#ff4a30', patrol: '#62c8ff' }[k]); }
  command(k) {
    if (!this.active) return;
    if (k === 'all') { this.sel.clear(); for (const u of this.cw.units.values()) if (this.mine(u) && !u.def.cargo && !u.def.dozer) this.sel.add(u.id); this.bsel = 0; return; }
    if (k === 'mark') return this.setMode(this.mode === k ? '' : k);
    const ids = this.ids(); if (!ids.length) return; if (k === 'stop') { this.app.client.command({ k: 'stop', ids }); this.setMode(''); } else this.setMode(this.mode === k ? '' : k);
  }

  key(e) {
    const { app } = this; if (e.target.tagName === 'INPUT' || !app.playing) return;
    if (e.code === 'Escape') { e.preventDefault(); if (app.modal) app.closeModal(); else if (this.mode || this.placing || this.menu) this.cancel(); else if (this.sel.size || this.bsel) { this.sel.clear(); this.selectBuilding(null); } else app.showMenu(); return; }
    if (e.metaKey || e.ctrlKey) return; if (e.code === 'KeyP') { if (!e.repeat && !app.locked) app.togglePause(); return; }
    if (e.code === 'KeyF') { if (!e.repeat) app.fullscreen(); return; } if (!this.active) return;
    if (this.menu === 'units' && !e.repeat) { const c = e.code.replace(/^(Digit|Key)/, ''), r = ROLES.find((q) => ROLE_KEY[q] === c && UNITS[typeOf(this.faction(), q)]); if (r) { e.preventDefault(); return this.train(r); } }
    const map = { KeyA: 'amove', KeyM: 'move', KeyW: 'patrol', KeyS: 'stop', KeyQ: 'all' }; if (map[e.code]) { if (!e.repeat) this.command(map[e.code]); return; }
    if (!e.repeat) {
      const base = { KeyH: () => this.goHome(), KeyE: () => this.toggleMenu('build'), KeyT: () => this.toggleMenu('units'), KeyX: () => this.toggleMenu('powers'), KeyI: () => this.app.toggleSound(), KeyR: () => this.train('sberac'), KeyO: () => this.repair(), KeyU: () => this.app.saveNow(), KeyC: () => this.cycle(['kasarna', 'tovarna', 'letiste', 'pristav']), KeyV: () => this.cycle(['vyzkum']), KeyD: () => this.app.showGive(), KeyG: () => this.command('mark'), Backspace: () => this.sell(), Delete: () => this.sell() }[e.code]; if (base) { e.preventDefault(); return base(); }
      if (this.menu === 'build' && (e.code === 'KeyL' || e.code === 'KeyK')) return this.placeKey(e.code[3]); if (e.code === 'KeyJ' && this.skilled()) return this.useSkill(); if (e.code === 'KeyJ' && this.planes.length) return this.land(); if (e.code === 'KeyJ' && this.snipers.length) return this.aimDriver(); if (e.code === 'KeyK' && this.bare.length) return this.buyMg(); if (e.code === 'KeyK' && upgradeOf(this.building()?.kind)) return this.upgrade();
      const t = ['KeyJ', 'KeyK', 'KeyL', 'KeyB'].indexOf(e.code), lab = this.building(); if (t >= 0 && (t < 3 || lab?.kind === 'vyzkum')) { if (e.code === 'KeyJ' && lab && lab.prog >= 1 && hasTunnel(this.faction(lab.owner), lab.kind)) return this.leaveTunnel(lab); if (lab?.kind === 'vyzkum') this.app.client.command({ k: 'tech', id: lab.id, t: techsOf(this.faction(lab.owner))[t] }); return; }
    }
    if (e.code.startsWith('Arrow')) { this.keys.add(e.code); e.preventDefault(); return; }
    if (e.code === 'KeyN') return app.showHelp(); if (e.code === 'KeyB') { const u = [...this.cw.units.values()].filter((q) => this.mine(q)); this.center(this.selected().length ? this.selected() : u); return; }
    if (e.code === 'Space') { e.preventDefault(); if (this.alert) this.view.look(this.alert.x, this.alert.z); return; }
    // + a - na hlavní i numerické klávesnici
    if (e.code === 'Equal' || e.code === 'NumpadAdd' || e.key === '+') { if (!/^Digit/.test(e.code)) { this.view.zoom(0.87); return; } } if (e.code === 'Minus' || e.code === 'Slash' || e.code === 'NumpadSubtract') { this.view.zoom(1.15); return; }
    const m = /^Digit([0-9])$/.exec(e.code); if (!m) return; const n = m[1]; e.preventDefault(); if (this.menu) { if (this.menu === 'powers') this.commander(n - 1); else if (this.menu === 'units') { /* písmena a čísla výroby se řeší výš */ } else this.placeKey(n); return; } if (n === '0') return;
    if (e.shiftKey || e.altKey || e.ctrlKey) return this.setGroup(n); this.pickGroup(n);
  }
  // Skupiny 1 až 9. Každá jednotka má jen jedno číslo, poslední platí.
  group(n) { return (this.groups[n] || []).filter((id) => { const u = this.cw.units.get(id); return u && !u.gone; }); }
  setGroup(n) {
    const ids = this.ids(); if (!ids.length) return this.app.no('Nejdřív vyber jednotky, pak jim dej číslo'); const S = new Set(ids); for (const k in this.groups) this.groups[k] = this.groups[k].filter((id) => !S.has(id));
    this.groups[n] = ids; this.groupOf.clear(); for (const k in this.groups) for (const id of this.groups[k]) this.groupOf.set(id, +k); this.app.toast(`Skupina ${n} uložena: ${count(ids.length)}. Vybereš ji klávesou ${n}.`); this.app.hud.next = 0;
  }
  pickGroup(n) {
    const g = this.group(n); if (!g.length) return this.ids().length ? this.setGroup(n) : this.app.no(`Skupina ${n} je prázdná. Vyber jednotky a stiskni ${n}.`); const same = g.length === this.sel.size && g.every((id) => this.sel.has(id));
    if (same && performance.now() - (this.gt || 0) < 450) this.center(this.selected()); this.gt = performance.now(); this.setMode(''); this.sel = new Set(g); this.bsel = 0;
  }
  // Pohled na vlastní základnu; opakovaně projde všechna velitelství.
  goHome() {
    if (!this.active) return; const s = this.app.client.slot, all = [...this.cw.blds.values()].filter((b) => b.owner === s && !b.gone), hq = all.filter((b) => b.kind === 'velitelstvi'), l = hq.length ? hq : all.slice(0, 1);
    if (!l.length) return this.center([...this.cw.units.values()].filter((u) => u.owner === s)); this.homeI = ((this.homeI ?? -1) + 1) % l.length; this.view.look(l[this.homeI].x, l[this.homeI].z + 6);
  }
  center(us) { if (us.length) this.view.look(us.reduce((a, u) => a + u.x, 0) / us.length, us.reduce((a, u) => a + u.z, 0) / us.length); }

  wheel(e) {
    e.preventDefault(); if (!this.active) return; const k = e.deltaMode === 1 ? 16 : 1;
    if (e.ctrlKey) return this.view.zoom(Math.exp(e.deltaY * 0.012)); // roztažení dvěma prsty
    if (this.app.prefs.device === 'mys') return this.view.zoom(Math.exp(Math.max(-60, Math.min(60, e.deltaY * k)) * 0.004), true);
    // Kolečko myši chodí po velkých skocích, trackpad posílá jemné kroky. Skoky se rozloží do plynulého dojezdu.
    const notch = e.deltaMode === 1 || (!!e.wheelDeltaY && Math.abs(e.wheelDeltaY + 3 * e.deltaY) > 1), s = this.view.cam.d / 900; this.view.pan(e.deltaX * k * s, e.deltaY * k * s * 1.15, notch);
  }
  update(dt) {
    if (!this.active) { this.hover = 0; this.pv.x = this.pv.z = 0; this.view.setAim(null); this.view.setReach([]); this.view.setTarget(null); return; } const v = this.view.cam.d * 1.05 * dt, K = this.keys, M = this.mouse; let x = (K.has('ArrowRight') ? 1 : 0) - (K.has('ArrowLeft') ? 1 : 0), z = (K.has('ArrowDown') ? 1 : 0) - (K.has('ArrowUp') ? 1 : 0);
    // Posun u okraje okna; když myš okno opustí, mapa ještě chvíli jede. Nad panely stačí jen úplný okraj.
    if (this.app.prefs.okraj && (M.in || performance.now() - (M.left ?? -1e9) < 2500) && !this.drag && document.hasFocus()) { const { w, h } = this.view.size, m = M.ui ? 4 : 20; if (M.x < m) x -= 1; if (M.x > w - m) x += 1; if (M.y < m) z -= 1; if (M.y > h - m) z += 1; x = Math.sign(x); z = Math.sign(z); }
    const P = this.pv, a = Math.min(1, dt * 12); P.x += (x - P.x) * a; P.z += (z - P.z) * a; if (Math.abs(P.x) + Math.abs(P.z) > 0.01) this.view.pan(P.x * v, P.z * v); // měkký rozjezd a dojezd
    const u = M.in && !M.ui && !this.drag ? this.pick(M.x, M.y) : null; this.hover = u ? u.id : 0; const hb = M.in && !M.ui && !this.drag && !u ? this.view.pickBuilding(M.x, M.y, this.cw.blds.values()) : null; this.hoverB = hb ? hb.id : 0;
    if (this.placing) { const g = M.in && !M.ui ? this.view.ground(M.x, M.y) : null; this.spot = g ? this.check(this.placing, g) : null; this.spotWhy = this.spot && !this.spot.ok ? WHY[this.spot.why] : ''; this.view.base.setGhost(this.faction(), this.placing, this.spot); }
    const ar = this.aimRadius(), ag = ar && M.in ? this.view.ground(M.x, M.y) : null; this.view.setAim(ag && !M.ui ? ag : null, ar);
    // Dostřel: vybraná vlastní věž, věž při umisťování a cizí věž pod kurzorem
    const T = this.building(), R = [], S = this.sel.size === 1 && this.selected()[0]; if (S && S.def.sea && S.def.arc) R.push({ x: S.x, z: S.z, r: S.def.range, color: '#8dffa0' }); if (S && S.def.skill && !SKILLS[S.def.skill].aim) R.push({ x: S.x, z: S.z, r: SKILLS[S.def.skill].r, color: '#ffd060' }); if (S && S.def.fixer) R.push({ x: S.x, z: S.z, r: S.def.fixer.r, color: '#5dff86' }); if (S && S.def.erect) R.push({ x: S.x, z: S.z, r: S.def.range, color: '#8dffa0' }); if (S && S.def.hack) R.push({ x: S.x, z: S.z, r: HACK.range, color: '#4dff86' }); if (ring(T) || shop(T)) R.push({ x: T.x, z: T.z, r: ring(T) || shop(T), color: ring(T) ? '#8dffa0' : '#5fe0ff' }); if (this.placing && this.spot && ring({ def: defOf(this.faction(), this.placing) })) R.push({ x: this.spot.x, z: this.spot.z, r: ring({ def: defOf(this.faction(), this.placing) }), color: '#8dffa0' }); if (ring(hb) && hb.id !== this.bsel) R.push({ x: hb.x, z: hb.z, r: ring(hb), color: this.foe(hb) ? '#ff5a40' : '#8dffa0' }); const gun = this.gun, at = gun && this.aimed(gun); this.view.setReach(R); this.view.setTarget(at && (at.b || at.view?.vis) ? { x: at.x, z: at.z, r: at.def.radius + 1.6 } : null);
    const sb = this.building(), r = sb && this.cw.me[sb.owner]?.b[sb.id]?.r; this.view.base.setFlag(r ? { x: r[0], z: r[1] } : null);
    if (this.sel.size) this.canvas.style.cursor = (u && this.foe(u)) || (hb && this.foe(hb)) ? 'crosshair' : (u && this.mine(u)) || (hb && this.mine(hb)) || (M.in && !M.ui && !hb && this.wellAt(M.x, M.y)) ? 'pointer' : ''; else this.canvas.style.cursor = gun && ((u && !u.empty && this.foe(u)) || (hb && this.foe(hb))) ? 'crosshair' : '';
  }
}
