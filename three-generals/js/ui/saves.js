// Uložené hry: automatická, ruční (nejvýš 5) a soubory.
import { el, btn } from './dom.js';
import { MODES } from '../net/room.js';
import { FACTIONS } from '../sim/data.js';

const KEYS = ['auto', '1', '2', '3', '4', '5'], full = (k) => 'tg-save-' + k;
const read = (k) => { try { return JSON.parse(localStorage.getItem(full(k))); } catch { return null; } };
export const removeSave = (k) => { try { localStorage.removeItem(full(k)); } catch { /* nic */ } };
export const writeSave = (k, d) => { try { localStorage.setItem(full(k), JSON.stringify(d)); return true; } catch { return false; } };
export const listSaves = () => KEYS.map((k) => ({ k, d: read(k) })).filter((x) => x.d?.app === 'three-generals');
// Ruční uložení: volné místo, jinak přepíše nejstarší.
export function saveManual(d) {
  const l = listSaves().filter((x) => x.k !== 'auto'), free = KEYS.slice(1).find((k) => !l.some((x) => x.k === k)); return writeSave(free || l.sort((a, b) => a.d.at - b.d.at)[0].k, d);
}
const clock = (s) => Math.floor(s / 60) + ':' + String(Math.floor(s % 60)).padStart(2, '0');
export function saveFile(d) {
  const a = el('a', { href: URL.createObjectURL(new Blob([JSON.stringify(d)], { type: 'application/json' })), download: `three-generals-${new Date(d.at).toISOString().slice(0, 16).replace(/[T:]/g, '-')}.json` });
  document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
export function savesDialog(app) {
  const pick = el('input', { type: 'file', accept: '.json,application/json', id: 'soubor-hry', hidden: true, onchange: async () => { const f = pick.files[0]; if (!f) return; let d = null; try { d = f.size < 5e6 ? JSON.parse(await f.text()) : null; } catch { /* níže */ } app.resume(d); } });
  const row = ({ k, d }) => {
    let sure = false; const del = btn('Smazat', () => { if (!sure) { sure = true; del.textContent = 'Opravdu?'; return; } removeSave(k); savesDialog(app); });
    return el('div.save', {}, el('div', {}, el('b', {}, k === 'auto' ? 'Automaticky uložená' : 'Ručně uložená'), el('small', {}, `${new Date(d.at).toLocaleString('cs-CZ', { day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit' })}, ${MODES[d.room?.mode]?.name || 'bitva'}, ${FACTIONS[d.room?.slots?.[0]?.faction]?.name || ''}, čas ${clock(d.time || 0)}`)),
      btn('Hrát', () => app.resume(d), { class: 'main', 'data-load': k }), btn('Do souboru', () => saveFile({ ...d, tokens: [null, null, null] })), del);
  };
  const l = listSaves(); app.dialog('Uložené hry', el('div', { vars: { display: 'grid', gap: '8px' } }, l.length ? l.map(row) : el('p', {}, 'Zatím tu nic není. Hra se u hostitele ukládá sama každých 30 sekund.'), pick), [btn('Otevřít soubor', () => pick.click()), btn('Zavřít', () => app.closeModal(true))]);
}
