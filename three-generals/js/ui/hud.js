// Herní panel během bitvy.
import { el, btn } from './dom.js';
import { emblem } from './emblems.js';
import { UNITS, BUILDINGS, BUILDING_KEYS, TECHS, TECH_KEYS, ROLES, UNIT_KEYS, ECONOMY, makes, typeOf } from '../sim/data.js';
import { Minimap } from './minimap.js';

export const money = (n) => Math.floor(n).toLocaleString('cs-CZ');
const CMDS = [['move', 'Přesun', 'M'], ['amove', 'Útok', 'A'], ['patrol', 'Hlídka', 'W'], ['stop', 'Stop', 'S'], ['all', 'Vše', 'Q']];
const MODE = { move: 'Klikni, kam se mají přesunout', amove: 'Klikni, kam mají postupovat a cestou útočit', patrol: 'Klikni, kam mají jezdit na hlídku', mark: 'Klikni na místo, které chceš spojencům ukázat' };
const bar = (k, color) => el('span.bar', {}, el('i', { vars: { width: Math.round(k * 100) + '%', background: color } }));

export class Hud {
  constructor(app) {
    this.app = app; const c = app.client; this.next = 0; this.sig = null; this.ecoSig = null; this.toastT = 0; this.seen = {};
    this.armies = new Map(); this.me = c.players.find((p) => p.slot === c.slot); this.allies = c.players.filter((p) => p.slot !== c.slot && p.team === this.me.team);
    const chips = c.players.map((p) => {
      const n = el('b', { title: p.team === this.me.team ? 'Počet jednotek' : '' }, ''), sub = el('small', {}, ''), e = el('div.army', { vars: { '--c': p.color }, 'data-army': p.slot }, emblem(p.faction), el('div', {}, p.name + (p.slot === c.slot ? ' (ty)' : ''), sub), n);
      this.armies.set(p.slot, { e, n, sub, p }); return e;
    });
    this.clock = el('span.clock', {}, '0:00'); this.ping = el('span.clock', { id: 'odezva', title: 'Odezva spojení s hostitelem' }, ''); this.pauseB = btn('Pauza (P)', () => app.togglePause());
    this.sel = el('div.sel'); this.cmds = el('div.cmds'); this.note = el('div.note', { hidden: true }); this.mini = new Minimap(app);
    this.cash = el('b', { id: 'penize' }, '0'); this.power = el('span', { id: 'energie' }, ''); this.powerBar = el('div'); this.eco = el('div.ecob'); this.list = el('div.buildlist', { hidden: true });
    this.root = el('div', { id: 'hud', vars: { '--me': this.me.color } },
      el('div.top', {}, el('div.armies', {}, chips), el('div.tools', {}, !c.isHost && this.ping, this.clock, btn('Základna (H)', () => app.input.goHome(), { id: 'domu' }), this.pauseB, btn('Menu (Esc)', () => app.showMenu()))),
      this.note, el('div.low', {}, this.mini.root, el('div.bottom', {}, this.sel, this.cmds),
        this.ecoBox = el('div.eco', {}, this.list, el('div.purse', {}, el('span', {}, 'Peníze'), this.cash), el('div.purse', {}, el('span', {}, 'Energie'), this.power), this.powerBar, this.eco)));
    this.root.addEventListener('mousedown', (e) => { if (e.target.tagName !== 'CANVAS') e.preventDefault(); });
  }
  button(id, label, key, fn, { cost, disabled, on, title } = {}) { return el('button', { type: 'button', tabIndex: -1, id, on, disabled: !!disabled, title: title || '', onclick: fn }, el('span', {}, label), cost !== undefined && el('small', {}, money(cost)), key && el('span.key', {}, key)); }
  toast(t) { this.toastText = t; this.toastT = performance.now() + 3200; this.next = 0; }

  // Mé peníze, energie a výroba
  get mine() { return this.app.client.world?.me[this.app.client.slot] || { m: 0, s: 0, d: 0, t: [], b: {}, c: ECONOMY.cap }; }

  update(now) {
    this.mini.update(now); if (now < this.next) return; this.next = now + 100;
    const { app } = this, c = app.client, w = c.world; if (!w) return;
    const count = {}, base = {}; for (const u of w.units.values()) count[u.owner] = (count[u.owner] || 0) + 1; for (const b of w.blds.values()) base[b.owner] = (base[b.owner] || 0) + 1;
    for (const [slot, a] of this.armies) {
      const n = count[slot] || 0, out = w.out.has(slot) || (!w.fog && !n && !base[slot]); a.n.textContent = a.p.team === this.me.team || !w.fog ? n : ''; a.e.classList.toggle('out', out); /* sílu soupeře mlha skrývá */ const ctl = c.status.control[slot], ping = app.pings?.[slot];
      a.sub.textContent = out ? 'poražen' : ctl === 'wait' ? 'výpadek' : a.p.type === 'human' && ctl === 'ai' ? 'velí počítač' : Number.isInteger(ctl) ? 'velí spojenec' : (a.p.slot === 3 ? 'počítač' : 'tým ' + a.p.team) + (ping ? ` · ${ping} ms` : '');
    }
    const s = Math.max(0, Math.floor((w.renderT || 0) / 1000)); this.clock.textContent = Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); this.ping.textContent = 'Odezva ' + Math.round(c.rtt) + ' ms'; this.pauseB.textContent = c.status.by ? 'Pokračovat (P)' : 'Pauza (P)';
    this.watch(w); this.drawEco(w); this.drawSel(w);
    const i = app.input; let t = '', big = false;
    if (c.status.by) { t = 'Pauza – ' + c.status.by + ' (P = pokračovat)'; big = true; } else if (i.placing) t = i.spot && !i.spot.ok ? i.spotWhy : `${BUILDINGS[i.placing].name}: klikni na místo stavby (Esc zruší)`;
    else if (i.mode) t = MODE[i.mode] + ' (Esc zruší)'; else if (now < this.toastT) t = this.toastText; else if (!w.over && w.snaps > 5 && w.out.has(c.slot)) t = 'Tvoje armáda padla. Bitvu můžeš sledovat dál.';
    this.note.hidden = !t; this.note.textContent = t; this.note.classList.toggle('big', big);
  }

  // Hlášení o tom, co se v základně změnilo
  watch(w) {
    const me = this.mine, own = [...w.blds.values()].filter((b) => b.owner === this.me.slot), S = this.seen, first = !S.done;
    if (w.out.size !== (S.out || 0)) { for (const p of this.app.client.players) if (w.out.has(p.slot) && !(S.outs ||= new Set()).has(p.slot)) { S.outs.add(p.slot); if (!first) this.toast('Ze hry vypadl velitel: ' + p.name); } S.out = w.out.size; }
    S.done = S.done || new Set(); for (const b of own) if (b.prog >= 1 && !S.done.has(b.id)) { S.done.add(b.id); if (!first) this.toast(b.def.name + (['velitelstvi', 'letiste', 'vyzkum'].includes(b.kind) ? ' je hotové' : b.kind === 'kasarna' ? ' jsou hotová' : ' je hotová')); }
    const low = me.d > me.s; if (low && !S.low) this.toast('Málo energie: výroba je pomalá a věže nestřílí. Postav elektrárnu.'); S.low = low;
    if (S.tech !== undefined && me.t.length > S.tech) this.toast('Vyzkoumáno: ' + TECHS[me.t.at(-1)].name); S.tech = me.t.length;
  }

  // Nabídka se musí vejít nad panel peněz: nejdřív dva sloupce, a když ani to nestačí, dá se rolovat.
  fitList() {
    const l = this.list; if (l.hidden) return; const room = Math.floor(this.ecoBox.getBoundingClientRect().top - 72); l.classList.remove('two'); l.style.maxHeight = 'none';
    if (l.scrollHeight > room) l.classList.add('two'); l.style.maxHeight = Math.max(150, room) + 'px';
  }
  drawEco(w) {
    const me = this.mine, { input } = this.app, own = [...w.blds.values()].filter((b) => b.owner === this.me.slot && !b.gone), low = me.d > me.s; this.cash.textContent = money(me.m);
    const q = (k) => own.filter((b) => b.kind === k && b.prog >= 1), queued = (type) => Object.values(me.b).reduce((n, b) => n + (b.q || []).filter((x) => UNIT_KEYS[x] === type).length, 0);
    const F = this.me.faction, ready = (role) => own.some((b) => b.prog >= 1 && makes(F, b.kind).includes(typeOf(F, role)));
    const sig = [innerWidth, innerHeight, me.d, me.s, input.menu, input.placing, own.map((b) => b.kind + (b.prog >= 1)).join(), BUILDING_KEYS.map((k) => me.m >= BUILDINGS[k].cost), ROLES.map((r) => [ready(r), queued(typeOf(F, r)), me.m >= UNITS[typeOf(F, r)].cost])].join(); if (sig === this.ecoSig) return; this.ecoSig = sig;
    this.power.textContent = `${me.d} z ${me.s}`; this.power.className = low ? 'low' : ''; this.powerBar.replaceChildren(bar(Math.min(1, me.s ? me.d / me.s : 1), low ? '#ef6a52' : '#8fd16a'));
    this.eco.replaceChildren(this.button('stavet', 'Stavět budovy', 'E', () => input.toggleMenu('build'), { on: input.menu === 'build' || !!input.placing, disabled: !own.length }), this.button('vyrabet', 'Vyrábět jednotky', 'T', () => input.toggleMenu('units'), { on: input.menu === 'units', disabled: !own.length }),
      ...(this.allies.length ? [this.button('poslat', 'Poslat peníze', 'D', () => this.app.showGive()), this.button('znacka', 'Značka', 'G', () => input.command('mark'))] : []));
    const top = this.list.scrollTop; this.list.hidden = !input.menu; if (!input.menu) return; queueMicrotask(() => { this.fitList(); this.list.scrollTop = top; });
    const row = (i, data, why, name, desc, cost, fn, badge) => el('button', { type: 'button', tabIndex: -1, ...data, disabled: !!why, onclick: fn }, el('span.key', {}, String(i + 1)), el('span', {}, el('b', {}, name, badge ? el('i.badge', {}, String(badge)) : null), el('small', {}, why || desc)), el('span.num', {}, money(cost)));
    if (input.menu === 'units') {
      this.list.replaceChildren(...ROLES.map((r, i) => { const t = typeOf(F, r), U = UNITS[t], why = !ready(r) ? 'Nejdřív ' + BUILDINGS[U.from].name.toLowerCase() : me.m < U.cost ? 'Nedostatek peněz' : ''; return row(i, { 'data-unit': r }, why, U.name, U.desc, U.cost, () => input.train(r), queued(t)); }), el('p.tip', {}, 'Vícekrát stisknuté číslo přidá víc kusů. Zavřít: T'));
      return;
    }
    this.list.replaceChildren(...BUILDING_KEYS.map((k, i) => { const d = BUILDINGS[k], why = k !== 'velitelstvi' && !q('velitelstvi').length ? 'Nejdřív velitelství' : d.needs && !q(d.needs).length ? 'Nejdřív ' + BUILDINGS[d.needs].name.toLowerCase() : me.m < d.cost ? 'Nedostatek peněz' : '';
      return row(i, { 'data-build': k }, why, d.name, d.desc + (d.power < 0 ? ` Bere ${-d.power} energie.` : ''), d.cost, () => input.place(k)); }));
  }

  drawSel(w) {
    const { input } = this.app, sel = input.selected(), b = input.building(), info = b && (w.me[b.owner]?.b[b.id] || {}), me = b && w.me[b.owner];
    const sig = b ? 'b' + JSON.stringify([b.id, b.hp, b.prog, info, me?.t, me && [...makes(this.app.client.players.find((p) => p.slot === b.owner).faction, b.kind).map((t) => UNITS[t].cost), 1200, 1500].map((v) => me.m >= v), input.selling]) : sel.map((u) => u.id + ':' + u.hp).join() + input.mode; if (sig === this.sig) return; this.sig = sig;
    if (b) return this.drawBuilding(b, info, me);
    const any = sel.length > 0; this.cmds.replaceChildren(...CMDS.map(([k, t, key]) => { const e = this.button('', t, key, () => input.command(k), { disabled: !any && k !== 'all', on: input.mode === k }); e.dataset.cmd = k; return e; }));
    if (!any) return this.sel.replaceChildren(el('div', {}, el('h3', {}, 'Nic není vybráno'), el('p', {}, 'Vyber jednotky tažením nebo klávesou Q. Klikni na budovu pro výrobu.')));
    const one = sel.length === 1 && sel[0], kinds = new Set(sel.map((u) => u.type)), har = sel.every((u) => u.def.cargo), tile = (u) => { const k = u.hp / u.maxHp; return el('i', { vars: { '--h': Math.round(k * 100) + '%', '--t': k > 0.6 ? '#6fc552' : k > 0.3 ? '#efba3a' : '#e8533c' } }); };
    this.sel.replaceChildren(el('div', {}, el('h3', {}, one ? UNITS[one.type].name : `${kinds.size === 1 ? UNITS[sel[0].type].name : 'Smíšená skupina'} × ${sel.length}`), el('p', {}, one ? `${UNITS[one.type].desc} Životy ${one.hp} z ${one.maxHp}` : har ? 'Klik dvěma prsty na krystaly: těžit' : 'Klik dvěma prsty: přesun nebo útok')), !one && el('div.tiles', {}, sel.slice(0, 36).map(tile)));
  }
  drawBuilding(b, info, me) {
    const { app } = this, send = (c) => app.client.command({ id: b.id, ...c }), types = makes(app.client.players.find((p) => p.slot === b.owner).faction, b.kind), cmds = [], parts = [], q = info.q || [];
    let text = b.prog < 1 ? `Staví se: ${Math.round(b.prog * 100)} %` : `Životy ${b.hp} z ${b.maxHp}` + (info.f ? '. Opravuje se.' : '');
    if (b.prog >= 1 && types.length) {
      for (const type of types) { const U = UNITS[type]; cmds.push(this.button('vyrobit-' + U.role, U.name, '', () => send({ k: 'train', u: type }), { cost: U.cost, disabled: me.m < U.cost || q.length >= ECONOMY.queue, title: U.desc })); }
      parts.push(q.length ? el('div.queue', {}, q.map((x, i) => el('button', { type: 'button', tabIndex: -1, title: 'Zrušit a vrátit peníze', onclick: () => send({ k: 'cancel', i }) }, UNITS[UNIT_KEYS[x]].name, i === 0 && bar(Math.min(1, info.p / 10 / UNITS[UNIT_KEYS[x]].time), '#e2b04a')))) : el('p', {}, 'Klik dvěma prsty do mapy určí, kam hotové jednotky pojedou.'));
    }
    if (b.prog >= 1 && b.kind === 'vyzkum') {
      if (info.t) parts.push(el('div', {}, el('p', {}, 'Zkoumá se: ' + TECHS[info.t].name), bar(info.tp / TECHS[info.t].time, '#7fdcff')));
      TECH_KEYS.forEach((k, i) => cmds.push(this.button('tech-' + k, TECHS[k].name, me.t.includes(k) ? '✓' : 'JKL'[i], () => send({ k: 'tech', t: k }), { cost: me.t.includes(k) ? undefined : TECHS[k].cost, disabled: !!info.t || me.t.includes(k) || me.m < TECHS[k].cost, title: TECHS[k].desc })));
    }
    if (b.def.range && me.d > me.s) text += '. Nestřílí, chybí energie!';
    if (b.prog >= 1) cmds.push(this.button('opravit', info.f ? 'Neopravovat' : 'Opravit', 'O', () => app.input.repair(), { on: !!info.f, disabled: b.hp >= b.maxHp, title: 'Oprava stojí peníze' }));
    cmds.push(this.button('zbourat', app.input.selling ? 'Opravdu?' : 'Zbourat', '⌫', () => app.input.sell(), { on: app.input.selling, title: 'Vrátí část ceny' })); this.sel.replaceChildren(el('div', {}, el('h3', {}, b.def.name), el('p', {}, text)), ...parts); this.cmds.replaceChildren(...cmds);
  }
}
