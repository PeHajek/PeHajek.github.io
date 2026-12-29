// Nastavení místnosti: místa, týmy, režimy. Čistá data, mění je jen hostitel.
import { PLAYABLE, DIFFICULTY, EMPIRE_TEAM, MONEY } from '../sim/data.js';
import { MAPS } from '../sim/map.js';

// people = počet lidí, pro které se režim nabízí
export const MODES = {
  solo: { name: 'Sám proti Impériu', people: [1], desc: 'Ty proti armádě Impéria.' },
  spojenci: { name: 'Se spojenci proti Impériu', people: [1, 2], desc: 'Počítačový spojenec bojuje po tvém boku.' },
  souperi: { name: 'Proti počítači', people: [1, 2], desc: 'Bitva proti počítačovým frakcím.' },
  koop: { name: 'Kooperace proti Impériu', people: [2, 3], desc: 'Všichni hráči spolu proti Impériu.' },
  duel: { name: 'Jeden na jednoho', people: [2], desc: 'Čestný souboj dvou velitelů.' },
  ffa: { name: 'Každý sám za sebe', people: [3], desc: 'Tři armády, jeden vítěz.' },
  dva: { name: 'Dva na jednoho', people: [3], desc: 'První dvě místa proti třetímu.' },
  primeri: { name: 'Příměří', people: [2, 3], desc: 'Soupeři, na které útočí i Impérium.' },
};

const slot = (type, i) => ({ type, faction: PLAYABLE[i], team: 1, difficulty: 'stredni', name: '', online: false, lost: false });

export function newRoom(people) {
  const room = { people, mode: '', map: 'jezero', money: MONEY[0], code: '', slots: [0, 1, 2].map((i) => slot(i < people ? 'human' : 'empty', i)), empire: { on: false, difficulty: 'stredni' } };
  setMode(room, people === 1 ? 'solo' : 'koop');
  return room;
}

export function setMode(room, mode) {
  const m = MODES[mode];
  if (!m || !m.people.includes(room.people)) return false;
  room.mode = mode;
  const s = room.slots, n = room.people;
  s.forEach((x, i) => { x.type = i < n ? 'human' : 'empty'; x.team = 1; });
  room.empire.on = ['solo', 'spojenci', 'koop', 'primeri'].includes(mode);
  if (mode === 'spojenci') s[n].type = 'ai';
  if (mode === 'souperi') { s[n].type = 'ai'; s[n].team = 2; }
  if (mode === 'duel') s[1].team = 2;
  if (mode === 'ffa' || mode === 'primeri') for (let i = 0; i < n; i++) s[i].team = i + 1;
  if (mode === 'dva') s[2].team = 2;
  return true;
}

// Změna místa. byHost = smí měnit cokoli, jinak jen svou frakci a tým.
export function editSlot(room, i, change, byHost) {
  const s = room.slots[i];
  if (!s || !change || typeof change !== 'object') return false;
  if (PLAYABLE.includes(change.faction)) s.faction = change.faction;
  if ([1, 2, 3].includes(change.team)) s.team = change.team;
  if (byHost) {
    if (Object.hasOwn(DIFFICULTY, change.difficulty) && !DIFFICULTY[change.difficulty].empire) s.difficulty = change.difficulty;
    // Místo obsazené připojeným hráčem nejde přepnout na počítač.
    if (['human', 'ai', 'empty'].includes(change.type) && !s.online && i > 0 && !(room.people === 1 && change.type === 'human')) s.type = change.type;
  }
  return true;
}
export function editEmpire(room, c) {
  if (typeof c?.on === 'boolean') room.empire.on = c.on;
  if (Object.hasOwn(DIFFICULTY, c?.difficulty)) room.empire.difficulty = c.difficulty;
}
export function editMoney(room, n) { if (MONEY.includes(n)) room.money = n; }
export function editMap(room, id) { if (Object.hasOwn(MAPS, id)) room.map = id; }

// Proč zatím nejde začít (prázdný text = jde).
export function startProblem(room) {
  if (room.slots.some((s) => s.type === 'human' && !s.online)) return 'Čekáme na připojení hráčů.';
  const teams = new Set(room.slots.filter((s) => s.type !== 'empty').map((s) => s.team));
  if (room.empire.on) teams.add(EMPIRE_TEAM);
  if (teams.size < 2) return 'V bitvě není žádný soupeř. Změňte týmy, nebo přidejte počítač či Impérium.';
  return '';
}
