// Z nastavení místnosti vytvoří bitvu: startovní rohy, armády a velitele počítače.
import { FACTIONS, typeOf, EMPIRE, EMPIRE_TEAM, SPARE_COLORS, ECONOMY } from './data.js';
import { createMap } from './map.js';
import { World } from './world.js';
import { Bot, aiIncome } from './ai.js';
import { snap } from './place.js';
import { placeCheck } from './economy.js';

const EMPIRE_SIZE = { beta: 0.6, lehka: 0.8, stredni: 1, tezka: 1.3 };

// Seznam účastníků podle nastavení místnosti.
export function participants(room) {
  const list = [], used = new Set(room.empire.on ? ['imperium'] : []); // červenou má počítačové Impérium
  room.slots.forEach((s, i) => {
    if (s.type === 'empty') return;
    let color = FACTIONS[s.faction].color;
    if (used.has(s.faction)) color = SPARE_COLORS[i];
    used.add(s.faction);
    list.push({ slot: i, team: s.team, faction: s.faction, color, name: s.type === 'ai' ? (room.empire.on && s.faction === 'imperium' ? 'Druhé Impérium' : FACTIONS[s.faction].name) : s.name, type: s.type, difficulty: s.difficulty, place: s.place ?? -1 });
  });
  if (room.empire.on) {
    list.push({ slot: EMPIRE, team: EMPIRE_TEAM, faction: 'imperium', color: FACTIONS.imperium.color,
      name: 'Impérium', type: 'ai', difficulty: room.empire.difficulty, place: room.empire.place ?? -1 });
  }
  return list;
}

const MIDDLE = 1000;
// Když hraje každý sám, rohy se losují: prostřední hráč má soupeře z obou stran.
function corners(list, seed) {
  const out = {}, people = list.filter((p) => p.slot !== EMPIRE).sort((a, b) => a.team - b.team || a.slot - b.slot), n = people.length;
  if (n > 2 && new Set(people.map((p) => p.team)).size === n) for (let i = seed % n; i > 0; i--) people.push(people.shift());
  if (list.some((p) => p.slot === EMPIRE)) {
    out[EMPIRE] = 0;
    people.forEach((p, i) => { out[p.slot] = [2, 1, 3][i]; });
  } else if (people.length === 2) { out[people[0].slot] = 0; out[people[1].slot] = 2; }
  else people.forEach((p, i) => { out[p.slot] = i; });
  return out;
}
// Startovní místa: co si kdo vybral, platí. Zbytek se rozdělí tak, aby soupeři byli daleko, spojenci blízko
// a nikdo neměl nejbližšího soupeře výrazně blíž než ostatní.
export function places(list, map, seed) {
  if (map.id === 'jezero' && list.every((p) => !(p.place >= 0))) return corners(list, seed);
  const S = map.starts, d = (a, b) => Math.hypot(S[a].x - S[b].x, S[a].z - S[b].z), at = {}, used = new Set();
  for (const p of list) if (p.place >= 0 && p.place < S.length && !used.has(p.place)) { at[p.slot] = p.place; used.add(p.place); }
  const rest = list.filter((p) => !(p.slot in at)); let best = null, bv = -Infinity, r = (seed >>> 0) || 1;
  const luck = () => { r = (Math.imul(r, 1664525) + 1013904223) >>> 0; return r / 4294967296; }; // stejně dobrá rozdělení se střídají
  const rate = () => {
    const near = [], pals = []; for (const p of list) { let f = Infinity; for (const q of list) if (q !== p) { const e = d(at[p.slot], at[q.slot]); if (q.team === p.team) pals.push(e); else f = Math.min(f, e); } near.push(f); }
    return Math.min(...near) * 2 + near.reduce((a, b) => a + b, 0) / near.length - (pals.length ? (pals.reduce((a, b) => a + b, 0) / pals.length) * 0.6 : 0) + luck() * 6;
  };
  const go = (i) => {
    if (i === rest.length) { const v = rate(); if (v > bv) { bv = v; best = { ...at }; } return; }
    for (let k = 0; k < S.length; k++) if (!used.has(k)) { used.add(k); at[rest[i].slot] = k; go(i + 1); used.delete(k); delete at[rest[i].slot]; }
  };
  go(0); return best;
}

// Impérium má od začátku elektrárnu a oblouk obranných věží směrem k protivníkům.
function fortify(world, slot, s, towers, people) {
  const a = Math.atan2(-s.x, -s.z), put = (kind, x, z) => {
    // Na mapě OG může být v cestě skalní lem plošiny: budova se posune blíž k velitelství.
    for (let k = 1; k > (world.map.id === 'jezero' ? 0.9 : 0.4); k -= 0.12) { const c = placeCheck(world, slot, kind, s.x + (x - s.x) * k, s.z + (z - s.z) * k); if (c.ok || c.why === 'needs') { world.addBuilding(kind, slot, c, true); return; } }
  };
  put('elektrarna', s.x - Math.sin(a) * 15, s.z - Math.cos(a) * 15);
  for (let i = 0; i < towers; i++) { const b = a + (i - (towers - 1) / 2) * 0.36; put('vez', s.x + Math.sin(b) * 41, s.z + Math.cos(b) * 41); }
  put('vez', s.x + Math.sin(a + 0.9) * 18, s.z + Math.cos(a + 0.9) * 18);
  // Proti víc hráčům má rovnou i výrobu, jinak by ho společný první útok hned smetl.
  if (people > 1) { put('elektrarna', s.x - Math.sin(a + 0.9) * 16, s.z - Math.cos(a + 0.9) * 16); put('tovarna', s.x + Math.sin(a - 0.9) * 20, s.z + Math.cos(a - 0.9) * 20); }
  if (people > 2) { put('elektrarna', s.x - Math.sin(a - 0.9) * 16, s.z - Math.cos(a - 0.9) * 16); put('kasarna', s.x + Math.sin(a + 1.5) * 20, s.z + Math.cos(a + 1.5) * 20); }
}

// tanks = tanky na začátku, base = začíná se základnou, fog = mlha války (false jen pro testy boje)
export function createBattle(room, { tanks = 2, seed = 1, base = true, fog = base } = {}) {
  const list = participants(room), map = createMap(room.map), at = places(list, map, seed), bots = new Map();
  const people = list.length - (room.empire.on ? 1 : 0); // hráči a počítačoví velitelé bez Impéria
  // Kolik protivníků drží při sobě: proti rozhádaným soupeřům (příměří) stačí Impériu menší síla.
  const foes = list.filter((p) => p.slot !== EMPIRE), united = Math.max(1, ...foes.map((p) => foes.filter((q) => q.team === p.team).length)), split = people > united;
  for (const p of list) {
    p.money = base ? room.money || ECONOMY.start : 0; p.income = p.type === 'ai' ? aiIncome(p.difficulty) : 1;
    if (base && !room.empire.on && map.id === 'jezero' && list.length === 3 && new Set(list.map((q) => q.team)).size === 3 && !list.some((q) => at[q.slot] === (at[p.slot] + 2) % 4)) p.money += MIDDLE; // vyrovnání nevýhody uprostřed
    if (p.type === 'ai') p.cap = ECONOMY.capAi;
    // Impérium sílí s počtem protivníků
    if (p.slot === EMPIRE) { p.income *= [split ? 1.1 : 0.95, 1.3, 2, 2.7][united - 1]; if (p.difficulty !== 'beta') p.money += [0, 2450, 5600, 9000][united - 1]; p.cap = 25 + 20 * united; }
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
      if (p.slot === EMPIRE) fortify(world, p.slot, s, [1, 2, 5, 7][united - 1] + { beta: united > 1 ? -1 : 0, lehka: 0, stredni: 1, tezka: 2 }[p.difficulty], united);
      // Buldozer staví, sběrač hned vyráží ke krystalům
      for (const [x, role] of [[-3, 'buldozer'], [3, 'sberac']]) { const h = world.spawn(typeOf(p.faction, role), p.slot, s.x + x, s.z + 11, 0); h.order = { k: 'idle', wait: 0 }; }
    }
    const cols = Math.min(n, Math.max(5, Math.ceil(Math.sqrt(n * 1.5)))), fwd = base ? 15 : 0;
    for (let i = 0; i < n; i++) {
      const c = (i % cols) - (Math.min(cols, n) - 1) / 2, r = Math.floor(i / cols);
      const side = c * 5.5, back = fwd - r * 5.5;
      world.spawn(typeOf(p.faction, 'tank'), p.slot, s.x + Math.cos(a) * side + Math.sin(a) * back, s.z - Math.sin(a) * side + Math.cos(a) * back, a);
    }
    if (p.type === 'ai') bots.set(p.slot, new Bot(p.slot, p.difficulty, undefined, p.slot === EMPIRE ? united - 1 : 0));
  }
  world.updateFog();
  return { world, bots, players: list };
}
