// Herní data: frakce a jednotky. Žádné vykreslování, žádná síť.

export const EMPIRE = 3; // index místa Impéria (místa hráčů jsou 0-2)
export const EMPIRE_TEAM = 4;

export const FACTIONS = {
  unie: {
    name: 'Unie', leader: 'Petr', unit: 'strazce', harvester: 'vcela',
    color: '#2f7de1', accent: '#f2f6fb',
    desc: 'Málo drahých, ale velmi přesných jednotek. Silné letectvo a drony.',
  },
  dynastie: {
    name: 'Dynastie', leader: 'Filip', unit: 'buvol', harvester: 'krtek',
    color: '#2f8f4a', accent: '#d9ac3a',
    desc: 'Těžké tanky a dělostřelectvo. Vítězí silou a počtem.',
  },
  duna: {
    name: 'Duna', leader: 'Samuel', unit: 'jester', harvester: 'velbloud',
    color: '#d6913a', accent: '#22b8ae',
    desc: 'Rychlost, tunely a přepady. Obránci svého území.',
  },
  imperium: {
    name: 'Impérium', leader: 'Impérium', unit: 'kovadlina', harvester: 'mravenec',
    color: '#c22f35', accent: '#c22f35',
    desc: 'Pomalý, drtivý postup po celé frontě.',
  },
};
export const PLAYABLE = ['unie', 'dynastie', 'duna'];

// Náhradní barvy, když si dva hráči zvolí stejnou frakci.
export const SPARE_COLORS = ['#9a5be0', '#e65fa8', '#e8d23c'];

export const DIFFICULTY = {
  lehka: { name: 'Lehká' },
  stredni: { name: 'Střední' },
  tezka: { name: 'Těžká' },
};

// Vzdálenosti v herních metrech, rychlosti za sekundu, časy v sekundách.
export const UNITS = {
  strazce: {
    name: 'Strážce', role: 'Přesný tank s dlouhým dostřelem',
    cost: 850, time: 13, hp: 402, speed: 8.6, accel: 11, turn: 2.3, turretTurn: 2.8,
    range: 31, damage: 54, reload: 2.4, shell: 95, spread: 0.25, radius: 1.75,
  },
  buvol: {
    name: 'Buvol', role: 'Těžký pomalý tank s tlustým pancířem',
    cost: 730, time: 11.5, hp: 470, speed: 6.6, accel: 7, turn: 1.6, turretTurn: 1.7,
    range: 27, damage: 62, reload: 3.0, shell: 75, spread: 0.6, radius: 2.1,
  },
  jester: {
    name: 'Ještěr', role: 'Rychlý lehký tank do přepadů',
    cost: 720, time: 10.5, hp: 386, speed: 12.4, accel: 17, turn: 3.4, turretTurn: 3.6,
    range: 25, damage: 35, reload: 1.4, shell: 85, spread: 0.5, radius: 1.6,
  },
  kovadlina: {
    name: 'Kovadlina', role: 'Pancéřovaný stroj Impéria',
    cost: 680, time: 10.5, hp: 430, speed: 5.6, accel: 5, turn: 1.3, turretTurn: 1.5,
    range: 27, damage: 52, reload: 3.0, shell: 70, spread: 0.7, radius: 2.1,
  },
};
// Sběrače: stejné vlastnosti, každá frakce má vlastní jméno a vzhled.
const HARVESTER = {
  role: 'Vozí iridium do zpracovny', cost: 600, time: 9, hp: 520, speed: 8.4, accel: 9, turn: 2.6, turretTurn: 1,
  range: 0, damage: 0, reload: 1, shell: 1, spread: 0, radius: 1.9, cargo: 160, load: 6, unload: 2.2,
};
for (const [k, name] of [['vcela', 'Včela'], ['krtek', 'Krtek'], ['velbloud', 'Velbloud'], ['mravenec', 'Mravenec']]) UNITS[k] = { name, ...HARVESTER };
export const UNIT_KEYS = Object.keys(UNITS);

// Budovy. size = strana v políčkách (2 m), power = kolik energie dává (+) nebo bere (-).
export const BUILDINGS = {
  velitelstvi: { name: 'Velitelství', desc: 'Srdce základny. Bez něj nejde stavět.', cost: 2500, time: 30, hp: 3200, size: 6, power: 50, tall: 8 },
  elektrarna: { name: 'Elektrárna', desc: 'Dodává 100 energie.', cost: 600, time: 8, hp: 900, size: 4, power: 100, tall: 6 },
  zpracovna: { name: 'Zpracovna', desc: 'Mění iridium na peníze. Sběrač v ceně.', cost: 1400, time: 12, hp: 1500, size: 5, power: -20, tall: 6 },
  tovarna: { name: 'Továrna', desc: 'Vyrábí tanky.', cost: 1200, time: 14, hp: 1700, size: 5, power: -30, tall: 5 },
  vez: { name: 'Obranná věž', desc: 'Hlídá okolí. Bez energie nestřílí.', cost: 700, time: 8, hp: 1000, size: 2, power: -20, tall: 5,
    range: 35, damage: 52, reload: 1.35, shell: 110, spread: 0.3, turretTurn: 3.2 },
  vyzkum: { name: 'Výzkum', desc: 'Odemyká technologie.', cost: 1500, time: 16, hp: 1100, size: 4, power: -30, needs: 'tovarna', tall: 6 },
};
for (const b of Object.values(BUILDINGS)) b.radius = b.size; // polovina strany v metrech
export const BUILDING_KEYS = Object.keys(BUILDINGS);

export const TECHS = {
  pancir: { name: 'Zesílený pancíř', desc: 'Jednotky dostávají o 15 % menší poškození.', cost: 1500, time: 40 },
  munice: { name: 'Lepší munice', desc: 'Jednotky a věže střílí o 20 % silněji.', cost: 1500, time: 40 },
  tezba: { name: 'Účinná zpracovna', desc: 'O 25 % víc peněz z každého nákladu.', cost: 1200, time: 30 },
};
export const TECH_KEYS = Object.keys(TECHS);

export const ECONOMY = {
  start: 3500,        // peníze na začátku
  drip: 4,            // stálý příjem velitelství za sekundu, aby nikdo neuvízl bez peněz
  queue: 8,           // délka fronty výroby
  cap: 45,            // nejvíc jednotek na hráče
  slow: 0.35,         // nejnižší rychlost výroby při nedostatku energie
  reach: 24,          // jak daleko od vlastní budovy jde stavět (m)
  vsBuilding: 0.35, vsTower: 0.6, // účinnost tankových střel proti budovám a věžím
  sell: 0.5,          // kolik se vrátí při zbourání
};
// Co která budova vyrábí
export function makes(faction, kind) {
  const f = FACTIONS[faction];
  return kind === 'tovarna' ? [f.unit] : kind === 'velitelstvi' || kind === 'zpracovna' ? [f.harvester] : [];
}
