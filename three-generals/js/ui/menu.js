// Úvodní obrazovka a místnost.
import { el, btn } from './dom.js';
import { emblem } from './emblems.js';
import { FACTIONS, PLAYABLE, DIFFICULTY, TRAITS, UNITS, MONEY } from '../sim/data.js';
import { money } from './hud.js';
import { MODES } from '../net/room.js';
import { VERSION } from '../version.js';
import { listSaves, savesDialog } from './saves.js';

export function homeScreen(app) {
  const name = el('input', { type: 'text', maxLength: 16, value: app.prefs.name, placeholder: 'Velitel', id: 'jmeno', oninput: () => app.setPref('name', name.value.trim()) });
  const code = el('input', { type: 'text', maxLength: 4, id: 'kod', placeholder: 'KÓD', autocomplete: 'off', spellcheck: false, value: app.urlCode || '' });
  const join = () => app.join(code.value);
  code.addEventListener('keydown', (e) => { if (e.key === 'Enter') join(); });
  const card = (n, t) => el('button', { type: 'button', id: 'hraci' + n, onclick: () => app.host(n) }, el('b', {}, String(n)), el('span', {}, t));
  const auto = listSaves().find((s) => s.k === 'auto');
  return el('main.home', {},
    el('h1', {}, 'Three', el('span', {}, 'Generals')),
    el('label', {}, 'Tvoje jméno', name),
    el('div', {}, el('p.hint', { vars: { 'margin-bottom': '8px' } }, 'Kolik vás bude hrát?'), el('div.count', {}, card(1, 'hráč, bez internetu'), card(2, 'hráči po síti'), card(3, 'hráči po síti'))),
    auto && el('div', {}, btn('Pokračovat v uložené bitvě', () => app.resume(auto.d), { id: 'pokracovat' })),
    el('div.row.join', {}, el('label', {}, 'Nebo se připoj k místnosti', code), btn('Připojit se', join, { id: 'pripojit' })),
    el('div.foot', {}, el('button.link', { type: 'button', onclick: () => savesDialog(app), id: 'ulozene' }, 'Uložené hry'), el('button.link', { type: 'button', onclick: () => app.showHelp() }, 'Ovládání'), el('button.link', { type: 'button', onclick: () => app.showSettings() }, 'Nastavení'), el('span', {}, 'Verze ' + VERSION)));
}

const seg = (cls, options, current, pick, disabled) => el('div.seg' + cls, {}, options.map(([v, label, title]) =>
  el('button', { type: 'button', on: v === current, disabled, title: title || '', onclick: () => v !== current && pick(v) }, label)));
const field = (label, body) => el('div.f', {}, el('span', {}, label), body);

const traits = (f) => el('ul.traits', {}, TRAITS[f].map((t) => el('li', {}, t)), el('li', {}, 'Zvláštní jednotka: ' + UNITS['zvlastni_' + f].name.toLowerCase() + '.'));

export function lobbyScreen(app) {
  const c = app.client, { room, problem } = c, boss = c.isHost, solo = room.people === 1;
  const levels = Object.entries(DIFFICULTY).map(([k, d]) => [k, d.name]), usual = levels.filter(([k]) => !DIFFICULTY[k].empire);
  const slots = room.slots.map((s, i) => {
    const me = i === c.slot, f = FACTIONS[s.faction], can = me || (boss && s.type === 'ai'), edit = (ch) => (boss ? c.send({ k: 'slot', i, s: ch }) : c.send({ k: 'me', s: ch }));
    const title = s.type === 'empty' ? 'Prázdné místo' : s.type === 'ai' ? 'Počítač' : s.online ? s.name + (me ? ' (ty)' : '') : 'Čeká na hráče…';
    const types = [['human', 'Hráč'], ['ai', 'Počítač'], ['empty', 'Prázdné']].filter(([t]) => !solo || t !== 'human');
    return el('section.slot', { class: s.type === 'empty' ? 'off' : '', vars: { '--c': s.type === 'empty' ? '#666' : f.color }, 'data-slot': i },
      el('div.who', {}, s.type !== 'empty' && emblem(s.faction, 'big'), el('div', {}, el('h3', {}, title), s.type !== 'empty' && el('p', {}, f.name))),
      s.type !== 'empty' && el('div.grow', {}, el('p', {}, f.desc), traits(s.faction)), s.type === 'empty' && el('div.grow'),
      boss && i > 0 && !s.online && field('Kdo tu hraje', seg('.plain', types, s.type, (v) => edit({ type: v }))),
      s.type !== 'empty' && field('Frakce', seg('', PLAYABLE.map((k) => [k, el('span', { vars: { color: k === s.faction ? '#fff' : FACTIONS[k].color, display: 'grid' } }, emblem(k)), FACTIONS[k].name]), s.faction, (v) => edit({ faction: v }), !can)),
      s.type !== 'empty' && field('Tým', seg('.plain', [1, 2, 3].map((t) => [t, String(t)]), s.team, (v) => edit({ team: v }), !can)),
      s.type === 'ai' && field('Obtížnost', seg('.plain', usual, s.difficulty, (v) => edit({ difficulty: v }), !boss)));
  });
  const emp = room.empire, setE = (s) => c.send({ k: 'empire', s });
  slots.push(el('section.slot', { class: emp.on ? '' : 'off', vars: { '--c': emp.on ? FACTIONS.imperium.color : '#666' } },
    el('div.who', {}, emblem('imperium', 'big'), el('div', {}, el('h3', {}, 'Impérium'), el('p', {}, emp.on ? 'Útočí na všechny' : 'V této bitvě chybí'))),
    el('div.grow', {}, el('p', {}, FACTIONS.imperium.desc + ' Vždy ho řídí počítač.'), traits('imperium')),
    field('Účast', seg('.plain', [[true, 'Bojuje'], [false, 'Nebojuje']], emp.on, (v) => setE({ on: v }), !boss)),
    emp.on && field('Obtížnost', seg('.plain', levels, emp.difficulty, (v) => setE({ difficulty: v }), !boss))));
  const modes = Object.entries(MODES).filter(([, m]) => m.people.includes(room.people));
  return el('main.lobby', {},
    el('header', {}, el('h2', {}, solo ? 'Příprava bitvy' : 'Místnost'),
      !solo && el('div.code', {}, el('div', {}, el('small', {}, 'Kód pro ostatní'), el('span.num', { id: 'kod-mistnosti' }, room.code)), btn('Kopírovat odkaz', (e) => app.copyLink(e.target)))),
    el('div', {}, el('div.modes', {}, modes.map(([k, m]) => btn(m.name, () => c.send({ k: 'mode', mode: k }), { on: room.mode === k, disabled: !boss && room.mode !== k, 'data-mode': k }))),
      el('p.hint', { vars: { 'margin-top': '8px' } }, MODES[room.mode].desc + (boss ? '' : ' Režim vybírá hostitel.')),
      el('div', { id: 'penize-start', vars: { 'margin-top': '14px', 'max-width': '560px' } }, field('Peníze na začátku (stejně pro všechny)', seg('.plain', MONEY.map((n, i) => [n, money(n) + (i ? '' : ' (běžně)')]), room.money, (n) => c.send({ k: 'money', n }), !boss)))),
    el('div.slots', {}, slots),
    el('div.start', {}, el('span.warn', { id: 'problem' }, problem || (boss ? '' : 'Bitvu spustí hostitel.')), btn('Odejít', () => app.leave()),
      boss && btn('Do boje!', () => c.send({ k: 'start' }), { class: 'main', id: 'start', disabled: !!problem })));
}
