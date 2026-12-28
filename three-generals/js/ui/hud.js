// Herní panel během bitvy.
import { el, btn } from './dom.js';
import { emblem } from './emblems.js';
import { UNITS } from '../sim/data.js';

const CMDS = [['move', 'Přesun', 'M'], ['amove', 'Útok', 'A'], ['patrol', 'Hlídka', 'H'], ['stop', 'Stop', 'S'], ['all', 'Vše', 'Q']];
export class Hud {
  constructor(app) {
    this.app = app; const c = app.client; this.next = 0;
    this.armies = new Map();
    const chips = c.players.map((p) => {
      const n = el('b', {}, '0'), sub = el('small', {}, ''), e = el('div.army', { vars: { '--c': p.color }, 'data-army': p.slot }, emblem(p.faction), el('div', {}, p.name + (p.slot === c.slot ? ' (ty)' : ''), sub), n);
      this.armies.set(p.slot, { e, n, sub, p }); return e;
    });
    this.clock = el('span.clock', {}, '0:00'); this.ping = el('span.clock', { id: 'odezva', title: 'Odezva spojení s hostitelem' }, '');
    this.pauseB = btn('Pauza (P)', () => app.togglePause()); this.sel = el('div.sel');
    this.cmds = CMDS.map(([k, t, key]) => el('button', { type: 'button', 'data-cmd': k, onclick: () => app.input.command(k) }, t, el('span.key', {}, key)));
    const me = c.players.find((p) => p.slot === c.slot);
    this.note = el('div.note', { hidden: true });
    this.root = el('div', { id: 'hud', vars: { '--me': me?.color || '#e2b04a' } },
      el('div.top', {}, el('div.armies', {}, chips), el('div.tools', {}, !c.isHost && this.ping, this.clock, this.pauseB, btn('Menu (Esc)', () => app.showMenu()))),
      this.note, el('div.bottom', {}, this.sel, el('div.cmds', {}, this.cmds)));
    this.root.querySelectorAll('button').forEach((b) => { b.tabIndex = -1; b.addEventListener('mousedown', (e) => e.preventDefault()); });
    this.sig = null;
  }
  update(now) {
    if (now < this.next) return; this.next = now + 120;
    const { app } = this, c = app.client, w = c.world; if (!w) return;
    const count = {}; for (const u of w.units.values()) count[u.owner] = (count[u.owner] || 0) + 1;
    for (const [slot, a] of this.armies) {
      const n = count[slot] || 0; a.n.textContent = n; a.e.classList.toggle('out', !n);
      const ctl = c.status.control[slot], ping = app.pings?.[slot];
      a.sub.textContent = ctl === 'wait' ? 'výpadek' : a.p.type === 'human' && ctl === 'ai' ? 'velí počítač' : Number.isInteger(ctl) ? 'velí spojenec' : a.p.type === 'ai' ? 'počítač' : 'tým ' + a.p.team + (ping ? ` · ${ping} ms` : '');
    }
    const s = Math.max(0, Math.floor((w.renderT || 0) / 1000)); this.clock.textContent = Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
    this.ping.textContent = 'Odezva ' + Math.round(c.rtt) + ' ms'; this.pauseB.textContent = c.status.by ? 'Pokračovat (P)' : 'Pauza (P)';
    const sel = app.input.selected(), sig = sel.map((u) => u.id + ':' + u.hp).join() + app.input.mode;
    if (sig !== this.sig) { this.sig = sig; this.drawSel(sel); }
    let t = '', big = false;
    if (c.status.by) { t = 'Pauza – ' + c.status.by; big = true; }
    else if (app.input.mode) t = { move: 'Klikni, kam se mají přesunout', amove: 'Klikni, kam mají postupovat a cestou útočit', patrol: 'Klikni, kam mají jezdit na hlídku' }[app.input.mode] + ' (Esc zruší)';
    else if (!w.over && w.snaps > 5 && !count[c.slot]) t = 'Tvoje armáda padla. Bitvu můžeš sledovat dál.';
    this.note.hidden = !t; this.note.textContent = t; this.note.classList.toggle('big', big);
  }
  drawSel(sel) {
    const any = sel.length > 0; for (const b of this.cmds) { const k = b.dataset.cmd; b.disabled = !any && k !== 'all'; b.classList.toggle('on', this.app.input.mode === k); }
    if (!any) return this.sel.replaceChildren(el('div', {}, el('h3', {}, 'Nic není vybráno'), el('p', {}, 'Vyber tanky tažením, nebo stiskni Q.')));
    const one = sel.length === 1 && sel[0], kinds = new Set(sel.map((u) => u.type));
    const tile = (u) => { const k = u.hp / u.maxHp; return el('i', { vars: { '--h': Math.round(k * 100) + '%', '--t': k > 0.6 ? '#6fc552' : k > 0.3 ? '#efba3a' : '#e8533c' } }); };
    this.sel.replaceChildren(el('div', {}, el('h3', {}, one ? UNITS[one.type].name : `${kinds.size === 1 ? UNITS[sel[0].type].name : 'Smíšená skupina'} × ${sel.length}`), el('p', {}, one ? `${UNITS[one.type].role}. Životy ${one.hp} z ${one.maxHp}` : 'Klik dvěma prsty: přesun nebo útok')), el('div.tiles', {}, sel.slice(0, 36).map(tile)));
  }
}
