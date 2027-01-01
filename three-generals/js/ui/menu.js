// Úvodní obrazovka a místnost.
import { el, btn } from './dom.js';
import { emblem } from './emblems.js';
import { FACTIONS, PLAYABLE, DIFFICULTY, TRAITS, MONEY, EMPIRE, limited } from '../sim/data.js';
import { MAPS, peekMap } from '../sim/map.js';
import { paintMap } from './minimap.js';
import { money } from './hud.js';
import { participants } from '../sim/setup.js';
import { MODES, placeOwner, canPlace } from '../net/room.js';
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
    el('div', {}, el('p.hint', { vars: { 'margin-bottom': '8px' } }, 'Kolik vás bude hrát?'), el('div.count', {}, card(1, 'hráč, bez internetu'), card(2, 'hráči po síti'), card(3, 'hráči po síti'), card(4, 'hráči po síti'))),
    auto && el('div', {}, btn('Pokračovat v uložené bitvě', () => app.resume(auto.d), { id: 'pokracovat' })),
    el('div.row.join', {}, el('label', {}, 'Nebo se připoj k místnosti', code), btn('Připojit se', join, { id: 'pripojit' })),
    el('div.foot', {}, el('button.link', { type: 'button', onclick: () => savesDialog(app), id: 'ulozene' }, 'Uložené hry'), el('button.link', { type: 'button', onclick: () => app.showHelp() }, 'Ovládání'), el('button.link', { type: 'button', onclick: () => app.showSettings() }, 'Nastavení'), el('span', {}, 'Verze ' + VERSION)));
}

const seg = (cls, options, current, pick, disabled) => el('div.seg' + cls, {}, options.map(([v, label, title]) =>
  el('button', { type: 'button', on: v === current, disabled, title: title || '', onclick: () => v !== current && pick(v) }, label)));
const field = (label, body) => el('div.f', {}, el('span', {}, label), body);

const traits = (f) => el('ul.traits', {}, TRAITS[f].map((t) => el('li', {}, t)), el('li.omezene', {}, 'Omezený počet: ' + limited(f).map(([n, k]) => `${n} (${k})`).join(', ') + '.'));

// Náhled mapy se spočítá jednou a pak se jen překresluje do stránky.
const previews = {};
function preview(id) {
  if (previews[id]) return previews[id]; const map = peekMap(id), c = paintMap(map), g = c.getContext('2d'), k = c.width / (map.HALF * 2), at = (v) => (v + map.HALF) * k, R = c.width / 60; c.id = 'nahled-mapy';
  for (const d of map.deposits) { g.fillStyle = '#5fe0f5'; g.beginPath(); g.arc(at(d.x), at(d.z), R, 0, 7); g.fill(); }
  for (const [r, col] of [[R * 1.5, '#0b0e0f'], [R, '#d8d2c0']]) for (const d of map.wells) { const x = at(d.x), z = at(d.z); g.fillStyle = col; g.beginPath(); g.moveTo(x, z - r); g.lineTo(x + r, z); g.lineTo(x, z + r); g.lineTo(x - r, z); g.fill(); }
  return (previews[id] = c);
}
// Barvy, které budou mít hráči opravdu v bitvě (stejná frakce dvakrát = druhý dostane náhradní)
const colors = (room) => Object.fromEntries(participants(room).map((p) => [p.slot, p.color]));
// Výběr mapy a startovních míst. app.placing = koho právě umisťuju.
function mapPicker(app, room, boss) {
  const c = app.client, map = MAPS[room.map], seat = (w) => (w === EMPIRE ? room.empire : room.slots[w]), C = colors(room);
  const who = [0, 1, 2, 3, EMPIRE].filter((w) => (w === EMPIRE ? room.empire.on : seat(w).type !== 'empty')), ais = who.filter((w) => w !== EMPIRE && seat(w).type === 'ai');
  const name = (w) => (w === EMPIRE ? 'Impérium' : w === c.slot ? 'Ty' : seat(w).type === 'ai' ? 'Počítač' + (ais.length > 1 ? ' ' + (ais.indexOf(w) + 1) : '') : seat(w).name || 'Hráč ' + (w + 1)), may = (w) => canPlace(room, w, c.slot, boss);
  if (!who.includes(app.placing) || !may(app.placing)) app.placing = c.slot; const cur = app.placing, put = (p) => c.send({ k: 'place', i: cur, p });
  const spots = map.starts.map((s, p) => {
    const o = placeOwner(room, p), mine = o === cur, col = o >= 0 ? C[o] : '';
    return el('button.spot', { type: 'button', class: o >= 0 ? 'taken' : '', 'data-place': p, disabled: o >= 0 && !mine, vars: { left: ((s.x + map.half) / (map.half * 2)) * 100 + '%', top: ((s.z + map.half) / (map.half * 2)) * 100 + '%', '--c': col || '#fff' }, onclick: () => put(mine ? -1 : p),
      title: mine ? 'Zrušit výběr, místo zase vybere hra' : o >= 0 ? `Místo ${p + 1}: ${name(o)}` : `Místo ${p + 1}: umístit sem (${name(cur)})` }, o >= 0 ? emblem(o === EMPIRE ? 'imperium' : seat(o).faction) : String(p + 1));
  });
  return el('section.maps', {},
    el('div.plan', {}, preview(room.map), spots),
    el('div', {},
      el('div', { id: 'penize-start' }, field('Peníze na začátku (stejně pro všechny)', seg('.plain', MONEY.map((n, i) => [n, money(n) + (i ? '' : ' (běžně)')]), room.money, (n) => c.send({ k: 'money', n }), !boss))),
      field('Mapa', seg('.plain', Object.entries(MAPS).map(([k, m]) => [k, m.name, m.desc]), room.map, (id) => c.send({ k: 'map', id }), !boss)),
      el('p.hint', { id: 'popis-mapy' }, map.desc),
      el('div.f', {}, el('span', {}, 'Kde kdo začne'), el('div.whos', {}, who.map((w) => el('button', { type: 'button', on: w === cur, disabled: !may(w), 'data-who': w, vars: { '--c': C[w] }, onclick: () => { app.placing = w; app.screen(lobbyScreen(app)); } },
        el('b', {}, name(w)), el('span', {}, seat(w).place >= 0 ? 'místo ' + (seat(w).place + 1) : 'vybere hra'))))),
      el('p.hint', {}, boss && who.some((w) => w !== c.slot && may(w)) ? 'Vyber, koho umisťuješ, a klikni na kroužek v mapě. Druhým kliknutím výběr zrušíš.' : 'Klikni na kroužek v mapě, kde chceš mít velitelství. Druhým kliknutím výběr zrušíš.')));
}

export function lobbyScreen(app) {
  const c = app.client, { room, problem } = c, boss = c.isHost, solo = room.people === 1;
  const levels = Object.entries(DIFFICULTY).map(([k, d]) => [k, d.name]), usual = levels.filter(([k]) => !DIFFICULTY[k].empire);
  const C = colors(room), slots = room.slots.map((s, i) => {
    const me = i === c.slot, f = FACTIONS[s.faction], can = me || (boss && s.type === 'ai'), edit = (ch) => (boss ? c.send({ k: 'slot', i, s: ch }) : c.send({ k: 'me', s: ch }));
    const title = s.type === 'empty' ? 'Prázdné místo' : s.type === 'ai' ? 'Počítač' : s.online ? s.name + (me ? ' (ty)' : '') : 'Čeká na hráče…';
    const types = [['human', 'Hráč'], ['ai', 'Počítač'], ['empty', 'Prázdné']].filter(([t]) => !solo || t !== 'human');
    return el('section.slot', { class: s.type === 'empty' ? 'off' : '', vars: { '--c': s.type === 'empty' ? '#666' : C[i] }, 'data-slot': i },
      el('div.who', {}, s.type !== 'empty' && emblem(s.faction, 'big'), el('div', {}, el('h3', {}, title), s.type !== 'empty' && el('p', {}, f.name))),
      boss && i > 0 && !s.online && field('Kdo tu hraje', seg('.plain', types, s.type, (v) => edit({ type: v }))),
      s.type !== 'empty' && field('Frakce', seg('', PLAYABLE.map((k) => [k, el('span', { vars: { color: k === s.faction ? '#fff' : FACTIONS[k].color, display: 'grid' } }, emblem(k)), FACTIONS[k].name]), s.faction, (v) => edit({ faction: v }), !can)),
      s.type !== 'empty' && field('Tým', seg('.plain', [1, 2, 3, 4].map((t) => [t, String(t)]), s.team, (v) => edit({ team: v }), !can)),
      s.type === 'ai' && field('Obtížnost', seg('.plain', usual, s.difficulty, (v) => edit({ difficulty: v }), !boss)),
      s.type !== 'empty' && el('div.grow', {}, el('p', {}, f.desc), traits(s.faction)));
  });
  const emp = room.empire, setE = (s) => c.send({ k: 'empire', s });
  slots.push(el('section.slot', { class: emp.on ? '' : 'off', vars: { '--c': emp.on ? FACTIONS.imperium.color : '#666' } },
    el('div.who', {}, emblem('imperium', 'big'), el('div', {}, el('h3', {}, 'Impérium'), el('p', {}, emp.on ? 'Útočí na všechny' : 'V této bitvě chybí'))),
    field('Účast', seg('.plain', [[true, 'Bojuje'], [false, 'Nebojuje']], emp.on, (v) => setE({ on: v }), !boss)),
    emp.on && field('Obtížnost', seg('.plain', levels, emp.difficulty, (v) => setE({ difficulty: v }), !boss)),
    el('div.grow', {}, el('p', {}, 'Tohle Impérium vždy řídí počítač a bojuje proti všem. Hrát za něj můžeš taky: vyber si ho nahoře jako svou frakci.'), traits('imperium'))));
  const modes = Object.entries(MODES).filter(([, m]) => m.people.includes(room.people));
  return el('main.lobby', {},
    el('header', {}, el('h2', {}, solo ? 'Příprava bitvy' : 'Místnost'),
      !solo && el('div.code', {}, el('div', {}, el('small', {}, 'Kód pro ostatní'), el('span.num', { id: 'kod-mistnosti' }, room.code)), btn('Kopírovat odkaz', (e) => app.copyLink(e.target)))),
    el('div', {}, el('div.modes', {}, modes.map(([k, m]) => btn(m.name, () => c.send({ k: 'mode', mode: k }), { on: room.mode === k, disabled: !boss && room.mode !== k, 'data-mode': k }))),
      el('p.hint', { vars: { 'margin-top': '8px' } }, MODES[room.mode].desc + (boss ? '' : ' Režim vybírá hostitel.'))),
    mapPicker(app, room, boss),
    el('div.slots', {}, slots),
    el('div.start', {}, el('span.warn', { id: 'problem' }, problem || (boss ? '' : 'Bitvu spustí hostitel.')), btn('Odejít', () => app.leave()),
      boss && btn('Do boje!', () => c.send({ k: 'start' }), { class: 'main', id: 'start', disabled: !!problem })));
}
