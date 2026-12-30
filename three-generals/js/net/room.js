// Nastavení místnosti: místa, týmy, režimy. Čistá data, mění je jen hostitel.
import { PLAYABLE, DIFFICULTY, EMPIRE, EMPIRE_TEAM, SEATS, MONEY } from '../sim/data.js';
import { MAPS } from '../sim/map.js';

// people = počet lidí, pro které se režim nabízí
export const MODES = {
  solo: { name: 'Sám proti Impériu', people: [1], desc: 'Ty proti armádě Impéria.' },
  spojenci: { name: 'Se spojenci proti Impériu', people: [1, 2, 3], desc: 'Počítačový spojenec bojuje po tvém boku.' },
  souperi: { name: 'Proti počítači', people: [1, 2, 3], desc: 'Bitva proti počítačovým frakcím.' },
  koop: { name: 'Kooperace proti Impériu', people: [2, 3, 4], desc: 'Všichni hráči spolu proti Impériu.' },
  duel: { name: 'Jeden na jednoho', people: [2], desc: 'Čestný souboj dvou velitelů.' },
  ffa: { name: 'Každý sám za sebe', people: [3, 4], desc: 'Každý bojuje proti všem ostatním, vítěz je jen jeden.' },
  dva: { name: 'Dva na jednoho', people: [3], desc: 'První dvě místa proti třetímu.' },
  dvojice: { name: 'Dva na dva', people: [4], desc: 'První dvě místa proti třetímu a čtvrtému.' },
  primeri: { name: 'Příměří', people: [2, 3, 4], desc: 'Soupeři, na které útočí i Impérium.' },
};

const slot = (type, i) => ({ type, faction: PLAYABLE[i % PLAYABLE.length], team: 1, difficulty: 'stredni', name: '', online: false, lost: false, place: -1 }); // place = vybrané startovní místo, -1 = vybere hra

export function newRoom(people) {
  const room = { people, mode: '', map: people > 3 ? 'og' : 'jezero', money: MONEY[0], code: '', slots: Array.from({ length: SEATS }, (_, i) => slot(i < people ? 'human' : 'empty', i)), empire: { on: false, difficulty: 'stredni', place: -1 } };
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
  if (mode === 'dvojice') s[2].team = s[3].team = 2;
  tidy(room);
  return true;
}

// Změna místa. byHost = smí měnit cokoli, jinak jen svou frakci a tým.
export function editSlot(room, i, change, byHost) {
  const s = room.slots[i];
  if (!s || !change || typeof change !== 'object') return false;
  if (PLAYABLE.includes(change.faction)) s.faction = change.faction;
  if (Number.isInteger(change.team) && change.team >= 1 && change.team <= SEATS) s.team = change.team;
  if (byHost) {
    if (Object.hasOwn(DIFFICULTY, change.difficulty) && !DIFFICULTY[change.difficulty].empire) s.difficulty = change.difficulty;
    // Místo obsazené připojeným hráčem nejde přepnout na počítač.
    if (['human', 'ai', 'empty'].includes(change.type) && !s.online && i > 0 && !(room.people === 1 && change.type === 'human')) s.type = change.type;
    tidy(room);
  }
  return true;
}
export function editEmpire(room, c) {
  if (typeof c?.on === 'boolean') room.empire.on = c.on;
  if (Object.hasOwn(DIFFICULTY, c?.difficulty)) room.empire.difficulty = c.difficulty;
  tidy(room);
}
export function editMoney(room, n) { if (MONEY.includes(n)) room.money = n; }
export function editMap(room, id) {
  if (!Object.hasOwn(MAPS, id) || id === room.map) return;
  room.map = id; for (const s of [...room.slots, room.empire]) s.place = -1; // každá mapa má jiná místa
}
// ---- Startovní místa ----
const seatOf = (room, who) => (who === EMPIRE ? room.empire : room.slots[who]);
const plays = (room, who) => (who === EMPIRE ? room.empire.on : !!room.slots[who] && room.slots[who].type !== 'empty');
// Kdo má vybrané místo p (-1 = nikdo)
export function placeOwner(room, p) { for (let i = 0; i <= EMPIRE; i++) if (plays(room, i) && seatOf(room, i).place === p) return i; return -1; }
// Smí hráč na místě by vybírat místo pro who? Sám sobě vždy, hostitel i počítačům a Impériu.
export const canPlace = (room, who, by, boss) => plays(room, who) && (who === by || (boss && (who === EMPIRE || room.slots[who].type === 'ai')));
export function editPlace(room, who, p) {
  if (!Number.isInteger(who) || !plays(room, who) || !Number.isInteger(p) || p < -1 || p >= MAPS[room.map].starts.length) return false;
  if (p >= 0 && placeOwner(room, p) >= 0) return false; // obsazené
  seatOf(room, who).place = p; return true;
}
// Kdo nehraje, nedrží žádné místo.
function tidy(room) { for (let i = 0; i <= EMPIRE; i++) if (seatOf(room, i) && !plays(room, i)) seatOf(room, i).place = -1; }

// Proč zatím nejde začít (prázdný text = jde).
export function startProblem(room) {
  if (room.slots.some((s) => s.type === 'human' && !s.online)) return 'Čekáme na připojení hráčů.';
  const n = room.slots.filter((s) => s.type !== 'empty').length + (room.empire.on ? 1 : 0), m = MAPS[room.map];
  if (n > m.starts.length) return `Na mapě ${m.name} je místo jen pro ${m.starts.length} velitele a vás je ${n}. Vyberte mapu ${MAPS.og.name}, nebo někoho uberte.`;
  const teams = new Set(room.slots.filter((s) => s.type !== 'empty').map((s) => s.team));
  if (room.empire.on) teams.add(EMPIRE_TEAM);
  if (teams.size < 2) return 'V bitvě není žádný soupeř. Změňte týmy, nebo přidejte počítač či Impérium.';
  return '';
}
