// Herní data: frakce a jednotky. Žádné vykreslování, žádná síť.

export const EMPIRE = 3; // index místa Impéria (místa hráčů jsou 0-2)
export const EMPIRE_TEAM = 4;

export const FACTIONS = {
  unie: {
    name: 'Unie', leader: 'Petr', unit: 'strazce',
    color: '#2f7de1', accent: '#f2f6fb',
    desc: 'Málo drahých, ale velmi přesných jednotek. Silné letectvo a drony.',
  },
  dynastie: {
    name: 'Dynastie', leader: 'Filip', unit: 'buvol',
    color: '#2f8f4a', accent: '#d9ac3a',
    desc: 'Těžké tanky a dělostřelectvo. Vítězí silou a počtem.',
  },
  duna: {
    name: 'Duna', leader: 'Samuel', unit: 'jester',
    color: '#d6913a', accent: '#22b8ae',
    desc: 'Rychlost, tunely a přepady. Obránci svého území.',
  },
  imperium: {
    name: 'Impérium', leader: 'Impérium', unit: 'kovadlina',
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
    hp: 402, speed: 8.6, accel: 11, turn: 2.3, turretTurn: 2.8,
    range: 31, damage: 54, reload: 2.4, shell: 95, spread: 0.25, radius: 1.75,
  },
  buvol: {
    name: 'Buvol', role: 'Těžký pomalý tank s tlustým pancířem',
    hp: 467, speed: 6.6, accel: 7, turn: 1.6, turretTurn: 1.7,
    range: 27, damage: 62, reload: 3.0, shell: 75, spread: 0.6, radius: 2.1,
  },
  jester: {
    name: 'Ještěr', role: 'Rychlý lehký tank do přepadů',
    hp: 390, speed: 12.4, accel: 17, turn: 3.4, turretTurn: 3.6,
    range: 25, damage: 35, reload: 1.4, shell: 85, spread: 0.5, radius: 1.6,
  },
  kovadlina: {
    name: 'Kovadlina', role: 'Pancéřovaný stroj Impéria',
    hp: 430, speed: 5.6, accel: 5, turn: 1.3, turretTurn: 1.5,
    range: 27, damage: 52, reload: 3.0, shell: 70, spread: 0.7, radius: 2.1,
  },
};
export const UNIT_KEYS = Object.keys(UNITS);
