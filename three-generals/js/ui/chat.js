// Chat mezi hráči: v místnosti je řádek na psaní pořád vidět, v bitvě ho otevře Enter.
// Prvek leží mimo ostatní obrazovky, aby se při jejich překreslení neztratil rozepsaný text.
import { el } from './dom.js';
import { FACTIONS } from '../sim/data.js';

const SHOW = 14000, KEEP = 60;
export class Chat {
  constructor(app) {
    this.app = app; this.to = 'all'; this.hold = false; this.list = el('div.zpravy', { 'aria-live': 'polite' });
    this.who = el('div.komu', { onpointerdown: (e) => e.preventDefault(), onmousedown: (e) => e.preventDefault() }); // výběr příjemce nesmí vzít řádku kurzor
    this.input = el('input', { type: 'text', id: 'chat-text', maxLength: 200, autocomplete: 'off' });
    this.open = el('button.otevrit', { type: 'button', id: 'chat-otevrit', onclick: () => this.write() }, 'Napsat zprávu (Enter)');
    this.root = el('div', { id: 'chat', hidden: true }, this.list, this.open, this.form = el('form', { onsubmit: (e) => { e.preventDefault(); this.submit(); } }, this.who, this.input)); document.body.append(this.root);
    this.input.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Escape') { e.preventDefault(); this.close(); } else if (e.key === 'Tab') { e.preventDefault(); this.next(e.shiftKey ? -1 : 1); } });
    this.input.addEventListener('focus', () => this.root.classList.add('pise')); this.input.addEventListener('blur', () => { this.root.classList.remove('pise'); if (!this.input.value) this.close(true); });
    addEventListener('keydown', (e) => { if (e.key !== 'Enter' || e.repeat || e.isComposing || e.metaKey || e.ctrlKey || e.altKey || this.root.hidden || ['INPUT', 'BUTTON'].includes(e.target.tagName)) return; e.preventDefault(); this.write(); });
  }
  get others() { const c = this.app.client; return (c?.room?.slots || []).map((s, i) => ({ ...s, i })).filter((s) => s.i !== c.slot && s.type === 'human' && s.online); }
  get mine() { const c = this.app.client; return c?.room?.slots[c.slot]?.team; }
  // Komu jde psát. Spojence nabízí, jen když je u hry i soupeř, jinak by to bylo totéž co všem.
  get targets() { const o = this.others, L = [['all', 'Všem']]; if (o.some((s) => s.team === this.mine) && o.some((s) => s.team !== this.mine)) L.push(['team', 'Spojencům']); if (o.length > 1) for (const s of o) L.push([s.i, s.name]); return L; }
  refresh() {
    const c = this.app.client, net = !!c && c.room?.people > 1; this.root.hidden = !net; if (!net) { this.reset(); return; }
    this.root.classList.toggle('mistnost', !this.app.playing); const T = this.targets, o = this.others;
    // Vybraný příjemce zmizel: rozepsaná zpráva se nesmí sama poslat všem.
    if (!T.some(([k]) => k === this.to)) { this.to = 'all'; this.hold = !!this.input.value.trim(); }
    this.who.hidden = T.length < 2; this.who.replaceChildren(...T.map(([k, n]) => el('button', { type: 'button', tabIndex: -1, on: k === this.to, 'data-komu': k, onclick: () => this.pick(k) }, n)));
    this.input.placeholder = this.to === 'team' ? 'Zpráva jen spojencům' : this.to !== 'all' ? 'Jen pro: ' + T.find(([k]) => k === this.to)[1] : o.length ? 'Zpráva všem' : 'Zatím tu nikdo další není';
  }
  reset() { this.list.replaceChildren(); this.input.value = ''; this.to = 'all'; this.hold = false; this.root.classList.remove('psat'); }
  pick(k) { this.to = k; this.hold = false; this.refresh(); this.input.focus(); }
  next(d) { const T = this.targets, i = T.findIndex(([k]) => k === this.to); this.pick(T[(i + d + T.length) % T.length][0]); }
  write() { this.refresh(); if (this.root.hidden) return; this.root.classList.add('psat'); this.app.input.keys.clear(); this.input.focus(); this.list.scrollTop = 1e6; }
  close(soft) { this.root.classList.remove('psat'); if (!soft) { this.input.value = ''; this.input.blur(); } }
  submit() { const t = this.input.value.trim(); if (t && this.hold) { this.hold = false; this.note('Vybraný příjemce už tu není. Vyber jiného, nebo dalším stiskem Enter pošli zprávu všem.'); return; } if (t) this.app.client?.send({ k: 'chat', t, to: this.to }); this.input.value = ''; if (this.app.playing || !t) this.close(); }
  note(t) { const e = el('p', {}, t); this.list.append(e); this.list.scrollTop = 1e6; setTimeout(() => e.remove(), 9000); }
  add(m, old) {
    const c = this.app.client, own = m.slot === c.slot, faction = c.room?.slots[m.slot]?.faction, color = c.players.find((p) => p.slot === m.slot && this.app.playing)?.color || FACTIONS[faction]?.color || '#fff';
    const e = el('p', { class: old ? 'stara' : '', vars: { '--c': color } }, el('b', {}, m.name + (m.to === 'team' ? ' (jen spojencům)' : m.to === 'all' ? '' : own ? ` (jen pro: ${m.toName})` : ' (jen tobě)') + ': '), m.t); this.list.append(e); while (this.list.children.length > KEEP) this.list.firstChild.remove(); this.list.scrollTop = 1e6;
    if (old) return; setTimeout(() => e.classList.add('stara'), SHOW); if (!own) this.app.sound.play('signal', 0.5);
  }
  history(l) { this.list.replaceChildren(); for (const m of l) this.add(m, true); }
}
