// Z nastavení místnosti vytvoří bitvu: startovní rohy, armády a velitele počítače.
import { FACTIONS, EMPIRE, EMPIRE_TEAM, SPARE_COLORS } from './data.js';
import { createMap } from './map.js';
import { World } from './world.js';
import { Bot } from './ai.js';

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

function corners(list) {
  const out = {}, people = list.filter((p) => p.slot !== EMPIRE).sort((a, b) => a.team - b.team || a.slot - b.slot);
  if (list.some((p) => p.slot === EMPIRE)) {
    out[EMPIRE] = 0;
    people.forEach((p, i) => { out[p.slot] = [2, 1, 3][i]; });
  } else if (people.length === 2) { out[people[0].slot] = 0; out[people[1].slot] = 2; }
  else people.forEach((p, i) => { out[p.slot] = i; });
  return out;
}

export function createBattle(room, { tanks = 5, seed = 1 } = {}) {
  const list = participants(room), map = createMap(room.map);
  const world = new World(map, list, seed), at = corners(list), bots = new Map();
  const humansAndAllies = list.length - (room.empire.on ? 1 : 0);
  for (const p of list) {
    let n = tanks;
    if (p.slot === EMPIRE) n = Math.max(3, Math.round(tanks * humansAndAllies * EMPIRE_SIZE[p.difficulty]));
    const s = map.starts[at[p.slot]], a = Math.atan2(-s.x, -s.z);
    p.start = s;
    const cols = Math.min(n, Math.max(5, Math.ceil(Math.sqrt(n * 1.5))));
    for (let i = 0; i < n; i++) {
      const c = (i % cols) - (Math.min(cols, n) - 1) / 2, r = Math.floor(i / cols);
      const side = c * 5.5, back = -r * 5.5;
      world.spawn(FACTIONS[p.faction].unit, p.slot,
        s.x + Math.cos(a) * side + Math.sin(a) * back, s.z - Math.sin(a) * side + Math.cos(a) * back, a);
    }
    if (p.type === 'ai') bots.set(p.slot, new Bot(p.slot, p.difficulty));
  }
  return { world, bots, players: list };
}
