// Z nastavení místnosti vytvoří bitvu: startovní rohy, armády a velitele počítače.
import { FACTIONS, typeOf, EMPIRE, EMPIRE_TEAM, SPARE_COLORS, ECONOMY } from './data.js';
import { createMap } from './map.js';
import { World } from './world.js';
import { Bot, aiIncome } from './ai.js';
import { snap } from './place.js';
import { placeCheck } from './economy.js';

const EMPIRE_SIZE = { lehka: 0.8, stredni: 1, tezka: 1.3 };

// Seznam účastníků podle nastavení místnosti.
export function participants(room) {
  const list = [], used = new Set();
  room.slots.forEach((s, i) => {
    if (s.type === 'empty') return;
    let color = FACTIONS[s.faction].color;
    if (used.has(s.faction)) color = SPARE_COLORS[i];
    used.add(s.faction);
    list.push({ slot: i, team: s.team, faction: s.faction, color, name: s.type === 'ai' ? FACTIONS[s.faction].name : s.name, type: s.type, difficulty: s.difficulty });
  });
  if (room.empire.on) {
    list.push({ slot: EMPIRE, team: EMPIRE_TEAM, faction: 'imperium', color: FACTIONS.imperium.color,
      name: 'Impérium', type: 'ai', difficulty: room.empire.difficulty });
  }
  return list;
}

const MIDDLE = 1000;
// Když hraje každý sám, rohy se losují: prostřední hráč má soupeře z obou stran.
function corners(list, seed) {
  const out = {}, people = list.filter((p) => p.slot !== EMPIRE).sort((a, b) => a.team - b.team || a.slot - b.slot);
  if (new Set(people.map((p) => p.team)).size === 3) for (let i = seed % 3; i > 0; i--) people.push(people.shift());
  if (list.some((p) => p.slot === EMPIRE)) {
    out[EMPIRE] = 0;
    people.forEach((p, i) => { out[p.slot] = [2, 1, 3][i]; });
  } else if (people.length === 2) { out[people[0].slot] = 0; out[people[1].slot] = 2; }
  else people.forEach((p, i) => { out[p.slot] = i; });
  return out;
}

// Impérium má od začátku elektrárnu a oblouk obranných věží směrem k protivníkům.
function fortify(world, slot, s, towers, people) {
  const a = Math.atan2(-s.x, -s.z), put = (kind, x, z) => { const c = placeCheck(world, slot, kind, x, z); if (c.ok || c.why === 'daleko' || c.why === 'needs') world.addBuilding(kind, slot, c, true); }; // předsunuté věže smí stát dál, než jde běžně stavět
  put('elektrarna', s.x - Math.sin(a) * 15, s.z - Math.cos(a) * 15);
  for (let i = 0; i < towers; i++) { const b = a + (i - (towers - 1) / 2) * 0.36; put('vez', s.x + Math.sin(b) * 41, s.z + Math.cos(b) * 41); }
  put('protiletadlova', s.x + Math.sin(a + 0.9) * 18, s.z + Math.cos(a + 0.9) * 18);
  // Proti víc hráčům má rovnou i výrobu, jinak by ho společný první útok hned smetl.
  if (people > 1) { put('elektrarna', s.x - Math.sin(a + 0.9) * 16, s.z - Math.cos(a + 0.9) * 16); put('tovarna', s.x + Math.sin(a - 0.9) * 20, s.z + Math.cos(a - 0.9) * 20); }
  if (people > 2) { put('elektrarna', s.x - Math.sin(a - 0.9) * 16, s.z - Math.cos(a - 0.9) * 16); put('kasarna', s.x + Math.sin(a + 1.5) * 20, s.z + Math.cos(a + 1.5) * 20); }
}

// tanks = tanky na začátku, base = začíná se základnou, fog = mlha války (false jen pro testy boje)
export function createBattle(room, { tanks = 2, seed = 1, base = true, fog = base } = {}) {
  const list = participants(room), map = createMap(room.map), at = corners(list, seed), bots = new Map();
  const people = list.length - (room.empire.on ? 1 : 0); // hráči a počítačoví velitelé bez Impéria
  // Kolik protivníků drží při sobě: proti rozhádaným soupeřům (příměří) stačí Impériu menší síla.
  const foes = list.filter((p) => p.slot !== EMPIRE), united = Math.max(1, ...foes.map((p) => foes.filter((q) => q.team === p.team).length)), split = people > united;
  for (const p of list) {
    p.money = base ? room.money || ECONOMY.start : 0; p.income = p.type === 'ai' ? aiIncome(p.difficulty) : 1;
    if (base && !room.empire.on && list.length === 3 && new Set(list.map((q) => q.team)).size === 3 && at[p.slot] === 1) p.money += MIDDLE; // vyrovnání nevýhody uprostřed
    // Impérium sílí s počtem protivníků
    if (p.slot === EMPIRE) { p.income *= [split ? 1.1 : 0.95, 1.3, 2][united - 1]; p.money += ECONOMY.start * [0, 0.7, 1.6][united - 1]; p.cap = 25 + 20 * united; }
  }
  const world = new World(map, list, seed, fog);
  // Víc hráčů = víc surovin
  for (const d of world.deposits) d.left = d.max = Math.round(d.left * (0.8 + 0.1 * list.length));
  for (const p of list) {
    let n = tanks;
    if (p.slot === EMPIRE) n = Math.max(base ? 2 : 3, Math.round(tanks * people * EMPIRE_SIZE[p.difficulty]));
    const s = map.starts[at[p.slot]], a = Math.atan2(-s.x, -s.z);
    p.start = s;
    if (base) {
      world.addBuilding('velitelstvi', p.slot, snap('velitelstvi', s.x, s.z), true);
      if (p.slot === EMPIRE) fortify(world, p.slot, s, [1, 2, 5][united - 1] + (p.difficulty === 'tezka' ? 2 : p.difficulty === 'lehka' ? 0 : 1), united);
      // Buldozer staví, sběrač hned vyráží ke krystalům
      for (const [x, role] of [[-3, 'buldozer'], [3, 'sberac']]) { const h = world.spawn(typeOf(p.faction, role), p.slot, s.x + x, s.z + 11, 0); h.order = { k: 'idle', wait: 0 }; }
    }
    const cols = Math.min(n, Math.max(5, Math.ceil(Math.sqrt(n * 1.5)))), fwd = base ? 15 : 0;
    for (let i = 0; i < n; i++) {
      const c = (i % cols) - (Math.min(cols, n) - 1) / 2, r = Math.floor(i / cols);
      const side = c * 5.5, back = fwd - r * 5.5;
      world.spawn(typeOf(p.faction, 'tank'), p.slot, s.x + Math.cos(a) * side + Math.sin(a) * back, s.z - Math.sin(a) * side + Math.cos(a) * back, a);
    }
    if (p.type === 'ai') bots.set(p.slot, new Bot(p.slot, p.difficulty, undefined, p.slot === EMPIRE ? [0, 1, 2][united - 1] : 0));
  }
  world.updateFog();
  return { world, bots, players: list };
}
