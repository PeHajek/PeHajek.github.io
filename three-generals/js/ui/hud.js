// Herní panel během bitvy.
import { el, btn } from './dom.js';
import { emblem } from './emblems.js';
import { EMPIRE, UNITS, BUILDINGS, BUILDING_KEYS, TECHS, TECH_KEYS, techsOf, rolesOf, UNIT_KEYS, ECONOMY, LEVELS, POWERS, makes, typeOf, buildingText, hasTunnel, powersOf, buildable, SKILLS, TUNNEL, tunnelSize, ROLE_KEY, upgradeOf, buildKey, defOf, HACK, MEND } from '../sim/data.js';
import { WELL } from '../sim/wells.js';
import { Minimap } from './minimap.js';

export const money = (n) => Math.floor(n).toLocaleString('cs-CZ');
const CMDS = [['move', 'Přesun', 'M'], ['amove', 'Útok', 'A'], ['patrol', 'Hlídka', 'W'], ['stop', 'Stop', 'S'], ['all', 'Vše', 'Q']];
const MODE = { move: 'Klikni, kam se mají přesunout', amove: 'Klikni, kam mají postupovat a cestou útočit', patrol: 'Klikni, kam mají jezdit na hlídku', mark: 'Klikni na místo, které chceš spojencům ukázat', skill: 'Raketová baráž: klikni, kam mají rakety dopadnout' };
const clock = (s) => Math.floor(s / 60) + ':' + String(Math.floor(s % 60)).padStart(2, '0'), points = (n) => n + (n === 1 ? ' bod' : n < 5 && n ? ' body' : ' bodů');
const POOR = 'Nedostatek peněz', pct = (k) => Math.round(Math.max(0, Math.min(1, k)) * 100) + '%';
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
      el('div.top', {}, el('div', {}, el('div.armies', {}, chips), this.supers = el('div.supers', { id: 'odpocty' })), el('div.tools', {}, !c.isHost && this.ping, this.clock, btn('Základna (H)', () => app.input.goHome(), { id: 'domu' }), this.pauseB, btn('Menu (Esc)', () => app.showMenu()))),
      this.note, el('div.low', {}, this.mini.root, el('div.stred', {}, this.work = el('div.vyroba', { hidden: true }), this.bottom = el('div.bottom', {}, this.sel, this.cmds)),
        this.ecoBox = el('div.eco', {}, this.list, el('div.purse', {}, this.cashL = el('span', {}, 'Peníze'), this.cash), el('div.purse', {}, el('span', {}, 'Energie'), this.power), this.powerBar, this.eco)));
    this.root.addEventListener('pointerdown', () => { this.hold = performance.now(); }); this.root.addEventListener('click', (e) => { this.hold = 0; if (e.target.closest('button')) app.sound.play('klik'); });
    this.root.addEventListener('mousedown', (e) => { if (e.target.tagName !== 'CANVAS') e.preventDefault(); });
  }
  button(id, label, key, fn, { cost, disabled, on, title, badge } = {}) { return el('button', { type: 'button', tabIndex: -1, id, on, disabled: !!disabled, title: title || '', onclick: fn }, el('span', {}, label, badge ? el('i.badge', {}, String(badge)) : null), cost !== undefined && el('small', {}, money(cost)), key && el('span.key', {}, key)); }
  toast(t, sound) { if (sound) this.app.sound.play(sound, 0.8); this.toastText = t; this.toastT = performance.now() + 3200; this.next = 0; }

  // Mé peníze, energie a výroba
  get mine() { return this.app.client.world?.me[this.app.client.slot] || { m: 0, s: 0, d: 0, t: [], b: {}, c: ECONOMY.cap }; }

  update(now) {
    this.mini.update(now); if (now < this.next) return; this.next = now + 100;
    const { app } = this, c = app.client, w = c.world; if (!w) return;
    const count = {}, base = {}; for (const u of w.units.values()) if (!u.empty) count[u.owner] = (count[u.owner] || 0) + 1; for (const b of w.blds.values()) base[b.owner] = (base[b.owner] || 0) + 1;
    for (const [slot, a] of this.armies) {
      const n = count[slot] || 0, out = w.out.has(slot) || (!w.fog && !n && !base[slot]); const own = slot === c.slot && w.me[slot]; a.n.textContent = own ? `${own.n} / ${own.c}` : a.p.team === this.me.team || !w.fog ? n : ''; if (own) { a.n.title = 'Tvoje jednotky / nejvíc, kolik jich můžeš mít'; a.n.classList.toggle('plno', own.n >= own.c); } a.e.classList.toggle('out', out); /* sílu soupeře mlha skrývá */ const ctl = c.status.control[slot], ping = app.pings?.[slot];
      a.sub.textContent = out ? 'poražen' : ctl === 'wait' ? 'výpadek' : a.p.type === 'human' && ctl === 'ai' ? 'velí počítač' : Number.isInteger(ctl) ? 'velí spojenec' : (a.p.slot === EMPIRE ? 'počítač' : 'tým ' + a.p.team) + (ping ? ` · ${ping} ms` : '');
    }
    const s = Math.max(0, Math.floor((w.renderT || 0) / 1000)); this.clock.textContent = Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); this.ping.textContent = 'Odezva ' + Math.round(c.rtt) + ' ms' + (c.link?.relay ? ' (oklikou)' : ''); this.pauseB.textContent = c.status.by ? 'Pokračovat (P)' : 'Pauza (P)';
    this.watch(w); this.drawSupers(w); if (now - (this.hold || 0) > 500) { this.drawEco(w); this.drawSel(w); } // během stisku se tlačítka nepřekreslují, jinak by se klik ztratil
    const i = app.input; let t = '', big = false;
    if (c.status.by) { t = 'Pauza – ' + c.status.by + ' (P = pokračovat)'; big = true; } else if (i.placing) t = i.spot && !i.spot.ok ? i.spotWhy : `${this.bname(i.placing)}: klikni na místo stavby, přijede buldozer (Esc zruší)`;
    else if (i.mode) t = (i.mode === 'power' ? `${POWERS[i.power].name}: klikni na místo` : i.mode === 'strike' ? `${this.bname('zbran')}: klikni, kam má dopadnout` : MODE[i.mode]) + ' (Esc zruší)'; else if (now < this.toastT) t = this.toastText; else if (!w.over && w.snaps > 5 && w.out.has(c.slot)) t = 'Tvoje armáda padla. Bitvu můžeš sledovat dál.';
    this.note.hidden = !t; this.note.textContent = t; this.note.classList.toggle('big', big);
  }

  nameOf(b, lv = b.lv) { return buildingText(b.f || this.fac(b.owner), b.kind, lv).name; } // i budova, kterou ovládl hacker
  // Hacker: e = ['y', budova, kdo, čí byla, hotovo, x, z]
  hacked(e, b) {
    const [, , by, from, done, x, z] = e, at = { x: x / 10, z: z / 10 }, n = b ? this.nameOf(b) : 'budova', me = this.me.slot, foe = !this.ally(by);
    if (by === me) this.toast(done ? `Ovládnuto: ${n} teď patří tobě` : `Hacker se nabourává: ${n}. Ochraň ho ${HACK.time} sekund.`, done ? 'hotovo' : '');
    else if (foe && this.ally(from)) { this.toast(done ? `Nepřátelský hacker sebral budovu: ${n}` : `Nepřátelský hacker se nabourává: ${n}! Najdi ho a znič. (mezerník)`, 'poplach'); this.app.input.alert = at; this.mini.flash(at.x, at.z, '#ff3b24'); }
  }
  bname(kind, slot = this.me.slot, lv = 1) { return buildingText(this.app.client.players.find((p) => p.slot === slot).faction, kind, lv).name; }
  // Odpočet ničivých zbraní vidí všichni. Klik ukáže budovu, u vlastní nabité zbraně začne mířit.
  drawSupers(w) {
    const now = w.renderT || 0, S = this.seen, P = (s) => this.app.client.players.find((p) => p.slot === s); S.sw ||= new Map(); S.st ||= new Set();
    for (const [o, id, left] of w.g.sw) {
      const p = P(o), mine = o === this.me.slot, foe = p.team !== this.me.team, was = S.sw.get(id), n = this.bname('zbran', o); if (was === undefined && S.ready && !mine) this.toast(`${n}: dokončeno (${p.name}). ${foe ? 'Zničte to, než se nabije!' : ''}`, foe ? 'sirena' : 'hotovo'); 
      if (was > 0 && left <= 0) this.toast(mine ? `${n}: připraveno! Stiskni X a 5.` : `${n} (${p.name}): nabito!`, foe ? 'sirena' : 'hotovo'); S.sw.set(id, left);
    }
    for (const s of w.g.st) if (!S.st.has(s[4])) { S.st.add(s[4]); if (s[3] < now) continue; const foe = P(s[0]).team !== this.me.team; this.toast(`${this.bname('zbran', s[0])}: odpáleno! ${foe ? 'Uteč z červeného kruhu!' : ''} (mezerník = podívat se)`, 'sirena'); this.app.input.alert = { x: s[1], z: s[2] }; this.mini.flash(s[1], s[2], '#ff3b24'); }
    S.ready = true; const rows = [...w.g.st.filter((s) => s[3] > now).map((s) => ['st', s[0], s[4], Math.ceil((s[3] - now) / 1000), s]), ...w.g.sw.map((s) => ['sw', ...s])], sig = JSON.stringify(rows); if (sig === this.supSig) return; this.supSig = sig;
    this.supers.replaceChildren(...rows.map(([k, o, id, left, s]) => el('button', { type: 'button', tabIndex: -1, class: k === 'st' ? 'hit' : left ? '' : 'full', vars: { '--c': P(o).color }, 'data-super': k + o, onclick: () => { const b = s ? { x: s[1], z: s[2] } : w.blds.get(id); if (!s && o === this.me.slot && !left) return this.app.input.commander(4); if (b) this.app.view.look(b.x, b.z); } }, emblem(P(o).faction), el('span', {}, k === 'st' ? 'Dopad za' : this.bname('zbran', o)), el('b', {}, k === 'st' ? left + ' s' : left ? clock(left) : 'Připraveno'))));
  }

  // Pirát obsadil vozidlo: e = ['z', jednotka, nový majitel, starý majitel, x, z]
  seized(e) {
    const [, id, to, from, x, z] = e, u = this.app.client.world?.units.get(id), n = u ? u.def.name : 'Vozidlo', at = { x: x / 10, z: z / 10 };
    if (to === this.me.slot) { (this.seen.had ||= new Set()).add(id); this.toast(`Obsazeno: ${n} teď poslouchá tebe`, 'hotovo'); }
    else if (from === this.me.slot && this.ally(to)) this.toast(`Spojenec si vzal vozidlo: ${n}`);
    else if (from === this.me.slot) { this.toast(`Nepřítel ti ukradl vozidlo: ${n} (mezerník = podívat se)`, 'poplach'); this.app.input.alert = at; this.mini.flash(at.x, at.z, '#ff3b24'); }
  }
  ally(slot) { return this.app.client.players.find((p) => p.slot === slot)?.team === this.me.team; }
  // Karel sestřelil řidiče: e = ['x', vozidlo, majitel, střelec, x, z]
  unmanned(e) {
    const [, id, own, by, x, z] = e, u = this.app.client.world?.units.get(id), n = u ? u.def.name : 'Vozidlo', at = { x: x / 10, z: z / 10 };
    if (by === this.me.slot) this.toast(`Řidič je zneškodněn: ${n}. Pošli k němu pěšáka a bude tvůj.`, 'hotovo');
    else if (own === this.me.slot) { this.toast(`Odstřelovač zabil řidiče: ${n} stojí. Pošli do něj pěšáka! (mezerník)`, 'poplach'); this.app.input.alert = at; this.mini.flash(at.x, at.z, '#ff3b24'); }
  }
  // Ropný vrt změnil majitele: e = ['w', vrt, nový majitel, starý majitel]
  well(e, o) {
    const team = (s) => this.app.client.players.find((p) => p.slot === s)?.team, [, , to, from] = e; if (!o) return;
    if (to === this.me.slot) { this.toast(`Ropný vrt je tvůj: každých ${WELL.every} s přidá ${WELL.pay} peněz`, 'hotovo'); }
    else if (team(from) === this.me.team) { this.toast(from === this.me.slot ? 'Nepřítel ti bere ropný vrt! (mezerník = podívat se)' : 'Nepřítel bere spojenci ropný vrt!', 'poplach'); this.app.input.alert = { x: o.x, z: o.z }; this.mini.flash(o.x, o.z, '#ff3b24'); }
  }
  // Hlášení o tom, co se v základně změnilo
  watch(w) {
    const me = this.mine, own = [...w.blds.values()].filter((b) => b.owner === this.me.slot), S = this.seen, first = !S.done;
    if (w.out.size !== (S.out || 0)) { for (const p of this.app.client.players) if (w.out.has(p.slot) && !(S.outs ||= new Set()).has(p.slot)) { S.outs.add(p.slot); if (!first) { this.toast('Ze hry vypadl velitel: ' + p.name); } } S.out = w.out.size; }
    S.done = S.done || new Set(); for (const b of own) if (b.prog >= 1 && !S.done.has(b.id)) { S.done.add(b.id); if (!first && !b.f) { this.toast(this.bname(b.kind) + ': stavba dokončena', 'hotovo'); } }
    for (const b of own) if (b.lv > 1 && !(S.lv ||= new Set()).has(b.id)) { S.lv.add(b.id); if (!first && b.rose) this.toast('Vylepšeno: ' + this.nameOf(b, 2), 'hodnost'); }
    const made = new Set([...w.units.values()].filter((u) => u.owner === this.me.slot).map((u) => u.id)), had = (S.had ||= new Set()), fresh = [...made].some((id) => !had.has(id)); for (const id of made) had.add(id); if (fresh && !first) { this.app.sound.play('hotovo', 0.35); }
    if (S.pt !== undefined && me.pt > S.pt) this.toast('Máš nový bod velitele. Stiskni X a vyber schopnost.', 'hodnost'); S.pt = me.pt ?? S.pt;
    const low = me.d > me.s; if (low && !S.low) this.toast('Málo energie: výroba je pomalá a obrana, která bere energii, nestřílí. Postav nebo vylepši elektrárnu.', 'chyba'); S.low = low;
    // Jednotky zmizely v tunelu: vybere se věž, ať je po ruce tlačítko Vyjet ven.
    const tn = me.tn?.length || 0, inp = this.app.input; if (tn > (S.tn || 0) && !S.tunnel) { S.tunnel = true; this.toast('Schováno v tunelu. Ven je pustíš klávesou J nebo druhým klikem na kterýkoli svůj vstup.'); }
    if (tn && inp.dugAt && !inp.sel.size && !inp.bsel) { const b = w.blds.get(inp.dugAt); inp.dugAt = 0; if (b && !b.gone) inp.selectBuilding(b); } S.tn = tn;
    // Zvláštní obrana a schopnosti soupeře
    for (const b of own) if (b.def.dome && b.prog >= 1) { const was = (S.dome ||= new Map()).get(b.id); if (was && !b.st && !low && !b.stun) { this.toast('Štít je přetížený, za chvíli naskočí', 'chyba'); } S.dome.set(b.id, b.st); }
    const dead = own.some((b) => b.stun) || [...w.units.values()].some((u) => u.owner === this.me.slot && u.fl & 64); if (dead && !S.dead) { this.toast('Výpadek! Tvoje stroje v okolí na chvíli nefungují.', 'poplach'); } S.dead = dead;
    if (S.tech !== undefined && me.t.length > S.tech) this.toast('Vyzkoumáno: ' + TECHS[me.t.at(-1)].name, 'hotovo'); S.tech = me.t.length;
  }

  // Nabídka se musí vejít nad panel peněz: nejdřív dva sloupce, a když ani to nestačí, dá se rolovat.
  fitList() {
    const l = this.list; if (l.hidden) return; const room = Math.floor(this.ecoBox.getBoundingClientRect().top - 72); l.classList.remove('two', 'mini'); l.style.maxHeight = 'none';
    if (l.scrollHeight > room) l.classList.add('two'); if (l.scrollHeight > room) l.classList.add('mini'); /* bez popisků */ l.style.maxHeight = Math.max(150, room) + 'px';
  }
  // Plný počet jednotek: řekne to jednou, ať je jasné, proč výroba stojí.
  crowd(me) {
    const full = me.n >= me.c && Object.values(me.b || {}).some((b) => b.q?.length); if (full && !this.full) this.toast(`Máš plný počet jednotek (${me.n} ze ${me.c}). Další se dokončí, až se uvolní místo.`, 'chyba'); if (full || me.n < me.c - 2) this.full = full;
  }
  drawEco(w) {
    this.crowd(this.mine);
    const me = this.mine, { input } = this.app, own = [...w.blds.values()].filter((b) => b.owner === this.me.slot && !b.gone), low = me.d > me.s; this.cash.textContent = money(me.m); let oil = 0; for (const o of w.wells.values()) if (o.owner === this.me.slot) oil++; this.cashL.textContent = oil ? `Peníze (vrty: ${oil})` : 'Peníze';
    const q = (k) => own.filter((b) => b.kind === k && b.prog >= 1), queued = (type) => Object.values(me.b).reduce((n, b) => n + (b.q || []).filter((x) => UNIT_KEYS[x] === type).length, 0);
    const F = this.me.faction, ready = (role) => (!UNITS[typeOf(F, role)].needs || q(UNITS[typeOf(F, role)].needs).length > 0) && own.some((b) => b.prog >= 1 && makes(F, b.kind).includes(typeOf(F, role)));
    const sig = [innerWidth, innerHeight, me.d, me.s, input.menu, input.placing, own.map((b) => b.kind + (b.prog >= 1)).join(), buildable(F).map((k) => me.m >= BUILDINGS[k].cost), rolesOf(F).map((r) => [ready(r), UNITS[typeOf(F, r)].max && input.owned(typeOf(F, r)), queued(typeOf(F, r)), me.m >= UNITS[typeOf(F, r)].cost]), me.pt, JSON.stringify(me.pw), input.menu === 'units' && me.n, input.menu === 'powers' && [Math.floor((me.xp || 0) / 25), JSON.stringify(input.myWeapon() || 0)]].join(); if (sig === this.ecoSig) return; this.ecoSig = sig;
    this.power.textContent = `${me.d} z ${me.s}`; this.power.className = low ? 'low' : ''; this.powerBar.replaceChildren(bar(Math.min(1, me.s ? me.d / me.s : 1), low ? '#ef6a52' : '#8fd16a'));
    this.eco.replaceChildren(this.button('stavet', 'Stavět budovy', 'E', () => input.toggleMenu('build'), { on: input.menu === 'build' || !!input.placing, disabled: !own.length }), this.button('vyrabet', 'Vyrábět jednotky', 'T', () => input.toggleMenu('units'), { on: input.menu === 'units', disabled: !own.length }),
      this.button('velitel', 'Velitel', 'X', () => input.toggleMenu('powers'), { on: input.menu === 'powers' || input.mode === 'power' || input.mode === 'strike', badge: me.pt }),
      ...(this.allies.length ? [this.button('poslat', 'Poslat peníze', 'D', () => this.app.showGive()), this.button('znacka', 'Značka', 'G', () => input.command('mark'))] : []));
    const top = this.list.scrollTop; this.list.hidden = !input.menu; if (!input.menu) return; queueMicrotask(() => { this.fitList(); this.list.scrollTop = top; });
    // Když jen chybí peníze, popis zůstane a zčervená cena, aby řádky neměnily velikost.
    const row = (key, data, why, name, desc, cost, fn, badge) => el('button', { type: 'button', tabIndex: -1, ...data, disabled: !!why, title: why, onclick: fn }, el('span.key', {}, key), el('span', {}, el('b', {}, name, el('i.badge', { hidden: !badge }, String(badge || 0))), el('small', {}, why === POOR ? desc : why || desc)), el(why === POOR ? 'span.num.malo' : 'span.num', {}, typeof cost === 'string' ? cost : money(cost)));
    if (input.menu === 'powers') { this.list.replaceChildren(...this.commander(me, F, row)); return; }
    if (input.menu === 'units') {
      this.list.replaceChildren(...rolesOf(F).map((r) => { const t = typeOf(F, r), U = UNITS[t], miss = !q(U.from).length && !(r === 'sberac' && q('velitelstvi').length) ? U.from : U.needs, why = !ready(r) ? 'Nejdřív ' + BUILDINGS[miss].name.toLowerCase() : U.max && input.owned(t) >= U.max ? `Víc než ${U.max} najednou mít nemůžeš.` : me.m < U.cost ? POOR : ''; return row(ROLE_KEY[r], { 'data-unit': r }, why, U.name, U.desc, U.cost, () => input.train(r), queued(t)); }), el('p.tip', {}, `Jednotky: ${me.n || 0} ze ${me.c}. Vícekrát stisknutá klávesa přidá víc kusů. Zavřít: T`));
      return;
    }
    this.list.replaceChildren(...buildable(F).map((k) => { const d = defOf(F, k), T = buildingText(F, k), why = d.max && own.filter((b) => b.kind === k).length >= d.max ? 'Už ji máš. Víc než jedna být nemůže.' : k !== 'velitelstvi' && !q('velitelstvi').length ? 'Nejdřív velitelství' : d.needs && !q(d.needs).length ? 'Nejdřív ' + BUILDINGS[d.needs].name.toLowerCase() : me.m < d.cost ? POOR : '';
      return row(buildKey(k), { 'data-build': k }, why, T.name, T.desc + (d.power < 0 ? ` Bere ${-d.power} energie.` : ''), d.cost, () => input.place(k)); }));
  }

  // Nabídka velitele: schopnosti za body a ničivá zbraň
  commander(me, F, row) {
    const { input } = this.app, W = input.myWeapon(), T = buildingText(F, 'zbran'), rows = powersOf(F).map((k, i) => {
      const P = POWERS[k], own = k in (me.pw || {}), wait = own ? me.pw[k] : 0, why = !own && (me.pt || 0) < P.cost ? 'Chybí body. ' + P.desc : '';
      return row(String(i + 1), { 'data-power': k, class: own ? 'own' : '' }, why, P.name, P.desc, !own ? points(P.cost) : wait ? wait + ' s' : 'Použít', () => input.commander(i));
    });
    rows.push(row('5', { 'data-power': 'zbran' }, !W ? 'Nejdřív ji postav (E a 0).' : W.left ? 'Nabíjí se.' : '', T.name, T.desc, !W ? '–' : W.left ? clock(W.left) : 'Odpálit', () => input.commander(4)));
    return [el('div.points', {}, el('span', {}, 'Body velitele'), el('b', { id: 'body' }, String(me.pt || 0)), me.nx ? bar(Math.min(1, me.xp / me.nx), '#e2b04a') : null), ...rows, el('p.tip', {}, me.nx ? `Další bod získáš bojem: ${money(me.xp)} z ${money(me.nx)}` : 'Máš všechny body velitele.')];
  }
  groupSig() { let s = '|'; for (let n = 1; n <= 9; n++) s += this.app.input.group(n).length + ','; return s; }
  // Čísla skupin: s vybranými jednotkami číslo přiřadí, jinak skupinu vybere.
  groupRow(sel) {
    const { input } = this.app, S = new Set(sel.map((u) => u.id)), row = []; for (let n = 1; n <= 9; n++) { const g = input.group(n), on = g.length > 0 && g.length === S.size && g.every((id) => S.has(id)); if (sel.length || g.length) row.push(el('button', { type: 'button', tabIndex: -1, id: 'skupina' + n, class: g.length ? 'plna' : '', on, title: sel.length ? `Dát vybraným číslo ${n}` : `Vybrat skupinu ${n}`, onclick: () => (sel.length ? input.setGroup(n) : input.pickGroup(n)) }, String(n), g.length ? el('small', {}, String(g.length)) : null)); }
    return row.length ? el('div.skupiny', {}, el('span', {}, sel.length ? 'Dát číslo' : 'Skupiny'), ...row) : null;
  }
  drawSel(w) {
    const { input } = this.app, sel = input.selected(), b = input.building(), info = b && (w.me[b.owner]?.b[b.id] || {}), me = b && w.me[b.owner];
    this.drawWork(b, info, me, w);
    // Tlačítka budovy se překreslí, jen když se změní, co jde udělat; životy a postup se jen přepisují na místě.
    const sig = b ? 'b' + JSON.stringify([b.id, b.prog >= 1, b.lv, b.owner, info.f, info.t, !!info.x, me?.tw, info.u !== undefined, (info.q || []).length >= ECONOMY.queue, b.hp >= b.maxHp, innerWidth, me?.t, b.kind === 'zbran' && this.charge(b) > 0, me?.tn, me && this.buttons(b, me)]) : sel.map((u) => u.id + ':' + u.hp + ':' + u.fl).join() + input.mode + innerWidth + this.groupSig() + [...new Set(sel.filter((u) => u.def.mg && !u.mg).map((u) => (w.me[u.owner]?.m ?? 0) >= u.def.mg.cost))].join() + sel.map((u) => input.skillWait(u)).join() + (this.dozers(sel) ? this.stock().map((q) => q.why).join() + input.placing : '');
    if (sig !== this.sig) { this.sig = sig; this.bottom.classList.toggle('budova', !!b); if (b) this.drawBuilding(b, info, me); else this.drawUnits(w, sel); }
    if (b) { const t = this.about(b, info, me); if (this.info && this.info.textContent !== t) this.info.textContent = t; }
  }
  fac(slot) { return this.app.client.players.find((p) => p.slot === slot).faction; }
  charge(b) { const s = this.app.client.world.g.sw.find((x) => x[1] === b.id); return s ? s[2] : 0; }
  // Na co jsou peníze a splněné podmínky: podle toho se tlačítka zapínají a vypínají
  buttons(b, me) { const { input } = this.app; return [...makes(this.fac(b.owner), b.kind).map((t) => [me.m >= UNITS[t].cost, !!UNITS[t].max && input.owned(t) >= UNITS[t].max, !UNITS[t].needs || this.has(b.owner, UNITS[t].needs)]), ...TECH_KEYS.map((k) => me.m >= TECHS[k].cost), me.m >= (upgradeOf(b.kind)?.cost || 0), input.selling]; }
  has(owner, kind) { return [...this.app.client.world.blds.values()].some((x) => x.owner === owner && x.kind === kind && x.prog >= 1); }
  // ---- Samostatný panel „Ve výrobě“: fronta, výzkum a vylepšení. Má pevnou velikost a tlačítka nákupu neovlivňuje. ----
  drawWork(b, info, me, w) {
    const list = b && me && b.prog >= 1 && makes(this.fac(b.owner), b.kind).length > 0, up = b && info.u !== undefined && upgradeOf(b.kind), tech = b && info.t, one = up || tech, on = !!(list || one);
    if (this.work.hidden === on) this.work.hidden = !on; if (!on) { this.workSig = ''; return; }
    const sig = [b.id, b.owner, !!list, up ? 'u' : '', tech || ''].join(); if (sig !== this.workSig) {
      this.workSig = sig; const send = (i) => this.app.client.command({ id: b.id, k: 'cancel', i }); this.jobs = []; this.jobT = el('p');
      const strip = (id, text) => { const i = el('i', { vars: { width: '0%', background: '#7fdcff' } }), e = el('div.prace', id ? { id } : {}, el('p', {}, text), el('span.bar', {}, i)); this.jobs.push(i); return e; };
      this.slots = list ? Array.from({ length: ECONOMY.queue }, (_, i) => { const t = el('span'), f = el('i', { vars: { width: '0%', background: '#e2b04a' } }), e = el('button', { type: 'button', tabIndex: -1, disabled: true, onclick: () => send(i) }, t, el('span.bar', {}, f)); return { e, t, f }; }) : [];
      this.work.replaceChildren(...(list ? [this.jobT, el('div.queue', {}, this.slots.map((s) => s.e))] : []), ...(up ? [strip('vylepseni', 'Vylepšuje se: ' + this.nameOf(b, 2))] : []), ...(tech ? [strip('', 'Zkoumá se: ' + TECHS[tech].name)] : []));
    }
    const q = info.q || [], stop = q.length && me.n >= me.c && info.p / 10 >= UNITS[UNIT_KEYS[q[0]]].time - 0.05; if (list) { const t = stop ? `Čeká se na místo: máš plný počet jednotek (${me.n} ze ${me.c})` : q.length ? `Ve výrobě ${q.length} z ${ECONOMY.queue} · kliknutím zrušíš` : 'Nic se nevyrábí. Klikni do mapy a určíš, kam hotové jednotky pojedou.'; if (this.jobT.textContent !== t) this.jobT.textContent = t; }
    this.slots.forEach((s, i) => { const U = q[i] !== undefined && UNITS[UNIT_KEYS[q[i]]], n = U ? U.name : ''; if (s.t.textContent !== n) { s.t.textContent = n; s.e.disabled = !U; s.e.title = U ? 'Zrušit a vrátit peníze' : ''; } const k = U && i === 0 ? pct(info.p / 10 / U.time) : '0%'; if (s.k !== k) s.f.style.width = s.k = k; });
    let i = 0; if (up) this.jobs[i++].style.width = pct(info.u / 10 / up.time); if (tech) this.jobs[i].style.width = pct(info.tp / TECHS[tech].time);
  }
  // Popis vybrané budovy
  about(b, info, me) {
    let text = b.prog < 1 ? `Hotovo ${Math.round(b.prog * 100)} %. ` + (!info.w ? (b.prog === 0 ? 'Čeká na volný buldozer. Můžeš ho poslat i ručně.' : 'Stavba stojí: vyber buldozer a klikni na ni.') : b.prog > 0 ? 'Buldozer staví.' : 'Buldozer je na cestě.') : `Životy ${b.hp} z ${b.maxHp}` + (info.f ? (!info.w ? '. Čeká na volný buldozer, který ji opraví' : '. Opravuje ji buldozer') : b.hp < b.maxHp && this.app.client.owners().has(b.owner) ? '. Opraví ji buldozer (O)' : '');
    if (b.prog < 1) return text; const need = b.def.power < 0, low = me.d > me.s && need;
    if (b.kind === 'zbran') { const left = this.charge(b); text += left ? `. Nabíjí se: ${clock(left)}` : '. Připraveno k odpálení'; }
    if (b.kind === 'tovarna') text += `. Vozidla do ${MEND.r} m od ní se sama opravují`; if (b.kind === 'kasarna') text += `. Vojáci do ${MEND.r} m od nich se léčí`;
    if (b.kind === 'elektrarna') text += `. Vyrábí ${b.def.power} energie`;
    if (b.def.range) text += `. Dostřel ${b.def.range} m` + (b.def.aa ? `, na letadla ${b.def.aa.range} m` : '');
    if (b.def.min) text += `, zblízka do ${b.def.min} m nestřílí`;
    if (b.def.range && low) text += '. Nestřílí, chybí energie!';
    if (b.def.range && this.app.client.owners().has(b.owner)) {
      const t = this.app.input.aimed(b); if (!info.x) text += '. Klikni na nepřítele a budova bude střílet přednostně na něj';
      else { const n = !t ? '' : t.b ? buildingText(this.fac(t.owner), t.kind).name : t.def.name; text += !t ? '. Určený cíl teď není vidět' : `. Určený cíl: ${n}` + (this.app.input.reaches(b, t) ? '' : ` (mimo dostřel)`); }
    }
    if (b.def.dome) text += b.st ? `. Síla štítu ${b.st} %` : low ? '. Štít nejde, chybí energie!' : b.stun ? '' : '. Štít je přetížený, za chvíli naskočí';
    if (b.def.pull) text += b.st ? '. Magnet běží' : '. Magnet nejde, chybí energie!'; if (b.def.popup && !low) text += b.st ? '. Je venku' : '. Je schovaná pod pískem'; if (b.stun) text += '. Vyřazená výpadkem!';
    return text;
  }
  drawUnits(w, sel) {
    const { input } = this.app;
    const any = sel.length > 0; this.cmds.replaceChildren(...CMDS.map(([k, t, key]) => { const e = this.button('', t, key, () => input.command(k), { disabled: !any && k !== 'all', on: input.mode === k }); e.dataset.cmd = k; return e; }), ...this.skillButton(), ...this.landButton(), ...this.extraButtons());
    if (!any) return this.sel.replaceChildren(el('div', {}, el('h3', {}, 'Nic není vybráno'), el('p', {}, 'Vyber jednotky tažením nebo klávesou Q. Klikni na budovu pro výrobu.'), this.groupRow([])));
    const one = sel.length === 1 && sel[0], kinds = new Set(sel.map((u) => u.type)), har = sel.every((u) => u.def.cargo), air = sel.every((u) => u.def.air), pir = sel.every((u) => u.def.seize), doz = sel.every((u) => u.def.dozer), tile = (u) => { const k = u.hp / u.maxHp; return el('i', { vars: { '--h': Math.round(k * 100) + '%', '--t': k > 0.6 ? '#6fc552' : k > 0.3 ? '#efba3a' : '#e8533c' } }); };
    this.sel.replaceChildren(el('div', {}, el('h3', {}, one ? UNITS[one.type].name + (one.fl & 3 ? ' ' + '★'.repeat(one.fl & 3) : '') : `${kinds.size === 1 ? UNITS[sel[0].type].name : 'Smíšená skupina'} × ${sel.length}`), el('p', {}, one ? `${UNITS[one.type].desc} Životy ${one.hp} z ${one.maxHp}.` + (one.fl & 3 ? ` Zkušenost: ${LEVELS[one.fl & 3].name.toLowerCase()}.` : '') + (one.fl & 4 ? (one.def.sub ? ' Je pod hladinou, nepřítel ji nevidí.' : one.def.ghost || one.def.cloak ? ' Je zamaskovaný.' : ' Je zamaskovaná.') : '') + (one.fl & 8 ? ' Bonus za početnou skupinu.' : '') + (one.fl & 32 ? (one.def.hack ? ` Nabourává se do budovy, ještě ${input.skillWait(one)} s.` : ' Právě pracuje.') : '') + (one.fl & 65536 ? (one.def.walk ? ' Léčí se u kasáren.' : ' Opravuje se.') : '') + (one.land ? ' Stojí na letišti.' : '') + (one.def.cargo ? [' Korba je prázdná.', ' Nakládá krystaly.', ' Korba je přes půlku plná.', ' Korba je plná krystalů.'][(one.fl >> 11) & 3] : '') + (one.fl & 64 ? ' Je vyřazená výpadkem!' : '') + (one.fl & 128 ? ' Drží ji magnet.' : '') + (one.fl & 256 ? ' Pod bojovým povelem střílí rychleji.' : '') + (one.mg ? ' Má kulomet: střílí i na letadla.' : '') + (one.fl & 512 ? ` Montuje se mu kulomet, ještě ${input.skillWait(one)} s.` : '') : har ? 'Klikni na krystaly: těžit.' : doz ? 'Vyber, co postavit. Klik na rozestavěnou budovu: pokračovat, na poškozenou: opravit.' : air ? 'Klikni do mapy: letět nebo útok. Klik na letiště: přistát.' : pir ? 'Klikni na nepřátelské vozidlo: obsadit.' : sel.every((u) => u.def.boom) ? 'Klikni na nepřítele: vůz do něj najede a vybouchne.' : 'Klikni do mapy: přesun nebo útok'), this.groupRow(sel)), ...(this.dozers(sel) ? [this.buildTiles()] : one ? [] : [el('div.tiles', {}, sel.slice(0, 36).map(tile))]));
  }
  // ---- Nabídka staveb přímo u vybraného buldozeru ----
  dozers(sel) { return sel.length > 0 && sel.every((u) => u.def.dozer) && sel.some((u) => u.owner === this.me.slot); }
  // Co jde postavit a proč ne: [{ k, name, desc, cost, why }]
  stock() {
    const me = this.mine, F = this.me.faction, own = [...this.app.client.world.blds.values()].filter((b) => b.owner === this.me.slot && !b.gone), q = (k) => own.some((b) => b.kind === k && b.prog >= 1);
    return buildable(F).map((k) => { const d = defOf(F, k), T = buildingText(F, k); return { k, name: T.name, desc: T.desc + (d.power < 0 ? ` Bere ${-d.power} energie.` : ''), cost: d.cost, why: d.max && own.filter((b) => b.kind === k).length >= d.max ? 'Už ji máš. Víc než jedna být nemůže.' : k !== 'velitelstvi' && !q('velitelstvi') ? 'Nejdřív velitelství' : d.needs && !q(d.needs) ? 'Nejdřív ' + BUILDINGS[d.needs].name.toLowerCase() : me.m < d.cost ? 'Nedostatek peněz' : '' }; });
  }
  buildTiles() {
    const { input } = this.app; return el('div.stavby', { id: 'stavby' }, this.stock().map((s) => el('button', { type: 'button', tabIndex: -1, 'data-stavba': s.k, disabled: !!s.why, on: input.placing === s.k, title: s.why ? `${s.why}. ${s.desc}` : s.desc, onclick: () => input.place(s.k) }, el('b', {}, s.name), el('small', {}, money(s.cost)))));
  }
  landButton() { const { input } = this.app, l = input.planes; if (!l.length || ![...this.app.client.world.blds.values()].some((b) => input.fieldAt(b))) return []; return [this.button('pristat', 'Přistát', 'J', () => input.land(), { title: 'Vrátí letadla na nejbližší letiště' })]; }
  // Overload bez kulometu a Karel mají vlastní tlačítko.
  extraButtons() {
    const { input } = this.app, l = input.bare, out = []; if (input.snipers.length) { const e = this.button('ridic', 'Sestřelit řidiče', 'J', () => input.aimDriver(), { on: input.mode === 'driver', title: 'Klikni na nepřátelské vozidlo. Karel mu sestřelí řidiče a stroj zůstane stát prázdný.' }); e.classList.add('schopnost'); out.push(e); }
    if (l.length) { const c = l[0].def.mg.cost, e = this.button('kulomet', 'Přidat kulomet', 'K', () => input.buyMg(), { cost: c, disabled: (this.app.client.world.me[l[0].owner]?.m ?? 0) < c, title: l[0].def.sea ? 'Jen pro tuto loď: kulomet střílí sám na vrtulníky, drony a letadla. Montáž trvá 10 sekund.' : 'Jen pro tento tank: kulomet střílí sám vedle děl na pěchotu, vozidla i letadla. Montáž trvá 10 sekund.' }); e.classList.add('schopnost'); out.push(e); } else { const m = input.selected().filter((u) => u.fl & 512); if (m.length) { const e = this.button('kulomet', `Montuje se ${Math.min(...m.map((u) => input.skillWait(u)))} s`, 'K', () => {}, { disabled: true }); e.classList.add('schopnost'); out.push(e); } } return out;
  }
  // Tlačítko schopnosti vybrané jednotky; během nabíjení ukazuje odpočet.
  skillButton() {
    const { input } = this.app, u = input.skilled(); if (!u) return []; const S = SKILLS[u.def.skill], left = input.skillWait(u), e = this.button('schopnost', left ? `${S.name} ${left} s` : S.name, 'J', () => input.useSkill(), { disabled: left > 0, on: input.mode === 'skill', title: S.desc }); e.classList.add('schopnost'); return [e];
  }
  // Věž s tunelem: kdo je uvnitř a tlačítko, které je pustí ven
  tunnel(b, me, parts, cmds) {
    const l = me.tn || [], n = {}; for (const i of l) n[UNIT_KEYS[i]] = (n[UNIT_KEYS[i]] || 0) + 1;
    parts.push(el('p', { id: 'tunel' }, l.length ? `${me.tw ? `Jedou ven: ${me.tw[0]}${me.tw[1] ? `, první vyjede za ${me.tw[1]} s` : ''}. ` : ''}V tunelu je obsazeno ${l.reduce((s, i) => s + tunnelSize(UNITS[UNIT_KEYS[i]]), 0)} z ${TUNNEL.cap} míst: ${Object.entries(n).map(([t, k]) => `${UNITS[t].name} × ${k}`).join(', ')}. Uvnitř se pomalu uzdravují.` : 'Tunel je prázdný. Vyber vojáky nebo tanky a klikni na vstup: schovají se dovnitř a vyjedou u kteréhokoli tvého vstupu. Vejde se 10 vojáků nebo 5 vozidel (vozidlo zabere dvě místa).'));
    cmds.push(this.button('vyjet', me.tw ? `Jedou ven (${me.tw[0]})` : l.length ? `Vyjet ven (${l.length})` : 'Vyjet ven', 'J', () => this.app.input.leaveTunnel(b), { disabled: !l.length, on: !!me.tw, title: 'Všichni schovaní vyjedou u tohoto vstupu. Stačí jednou, i když ještě nejsou všichni uvnitř.' }));
  }
  drawBuilding(b, info, me) {
    const { app } = this, send = (c) => app.client.command({ id: b.id, ...c }), F = this.fac(b.owner), types = makes(F, b.kind), cmds = [], parts = [], q = info.q || [], done = b.prog >= 1;
    if (done) for (const type of types) { const U = UNITS[type]; cmds.push(this.button('vyrobit-' + U.role, U.name, '', () => send({ k: 'train', u: type }), { cost: U.cost, disabled: me.m < U.cost || q.length >= ECONOMY.queue || (U.max && app.input.owned(type) >= U.max) || (U.needs && !this.has(b.owner, U.needs)), title: U.desc + (U.needs ? ` Potřebuje ${BUILDINGS[U.needs].name.toLowerCase()}.` : '') })); }
    if (done && b.kind === 'vyzkum') techsOf(this.fac(b.owner)).forEach((k, i) => cmds.push(this.button('tech-' + k, TECHS[k].name, me.t.includes(k) ? '✓' : 'JKLB'[i], () => send({ k: 'tech', t: k }), { cost: me.t.includes(k) ? undefined : TECHS[k].cost, disabled: !!info.t || me.t.includes(k) || me.m < TECHS[k].cost, title: TECHS[k].desc })));
    if (done && b.kind === 'zbran' && b.owner === this.me.slot) cmds.push(this.button('odpalit', 'Odpálit', '', () => app.input.commander(4), { disabled: this.charge(b) > 0 }));
    if (done && hasTunnel(F, b.kind)) this.tunnel(b, me, parts, cmds);
    if (done && info.x) cmds.push(this.button('zrusit-cil', 'Zrušit cíl', '', () => app.input.aimGun(b, null), { title: 'Střílna si zase bude vybírat cíle sama' }));
    const up = done && upgradeOf(b.kind); if (up && b.lv === 1) cmds.push(this.button('vylepsit', info.u !== undefined ? 'Vylepšuje se' : 'Vylepšit', 'K', () => app.input.upgrade(b), { cost: up.cost, disabled: info.u !== undefined || me.m < up.cost, title: `${this.nameOf(b, 2)}: ${buildingText(b.f || F, b.kind, 2).desc}` }));
    if (done) cmds.push(this.button('opravit', info.f ? 'Neopravovat' : 'Opravit', 'O', () => app.input.repair(), { on: !!info.f, disabled: b.hp >= b.maxHp, title: 'Přijede buldozer a budovu opraví. Oprava stojí peníze.' }));
    cmds.push(this.button('zbourat', app.input.selling ? 'Opravdu?' : done ? 'Zbourat' : 'Zrušit stavbu', '⌫', () => app.input.sell(), { on: app.input.selling, title: done ? 'Vrátí část ceny' : 'Vrátí peníze za nepostavenou část' }));
    // Stejně velká tlačítka v pravidelné mřížce: kolik se jich vedle sebe vejde
    const room = innerWidth - this.mini.root.offsetWidth - this.ecoBox.offsetWidth - 48 - (innerWidth > 1180 ? 290 : 0), fit = Math.max(3, Math.floor((room - 12) / 107)), rows = Math.ceil(cmds.length / fit); this.cmds.style.setProperty('--n', Math.ceil(cmds.length / rows));
    this.info = el('p', {}, this.about(b, info, me)); this.sel.replaceChildren(el('div', {}, el('h3', {}, this.nameOf(b) + (b.f && b.f !== F ? ' (ovládnutá)' : '')), this.info, ...parts)); this.cmds.replaceChildren(...cmds);
  }
}
