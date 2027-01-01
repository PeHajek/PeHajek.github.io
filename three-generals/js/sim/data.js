// Herní data: frakce, jednotky, budovy a účinnost zbraní. Žádné vykreslování, žádná síť.

export const SEATS = 4;       // nejvíc hráčů, jejich místa jsou 0 až 3
export const EMPIRE = 4;      // číslo místa Impéria
export const EMPIRE_TEAM = 5; // hráči mají týmy 1 až 4

export const FACTIONS = {
  unie: {
    name: 'Unie', leader: 'Petr', color: '#2f7de1', accent: '#f2f6fb',
    desc: 'Dražší, ale velmi přesné jednotky. Vládne ve vzduchu a z moře střílí na velkou dálku.',
  },
  dynastie: {
    name: 'Dynastie', leader: 'Filip', color: '#2f8f4a', accent: '#d9ac3a',
    desc: 'Nejsilnější tanky a dělostřelectvo. Vítězí silou a počtem.',
  },
  duna: {
    name: 'Duna', leader: 'Samuel', color: '#d6913a', accent: '#22b8ae',
    desc: 'Levné a rychlé jednotky, tunely a přepady. Soupeři krade vozidla a střílí z velké dálky.',
  },
  imperium: {
    name: 'Impérium', leader: 'Impérium', color: '#c22f35', accent: '#c22f35',
    desc: 'Levné a odolné, ale pomalé tanky. Z vraků si vyrábí další.',
  },
};
export const PLAYABLE = ['unie', 'dynastie', 'duna', 'imperium']; // Impérium na místě EMPIRE navíc pořád řídí počítač

// Náhradní barvy, když si dva hráči zvolí stejnou frakci.
export const SPARE_COLORS = ['#9a5be0', '#e65fa8', '#e8d23c', '#9be82e'];

export const DIFFICULTY = {
  beta: { name: 'Beta', empire: true }, // nejlehčí, jen pro Impérium
  lehka: { name: 'Lehká' },
  stredni: { name: 'Střední' },
  tezka: { name: 'Těžká' },
};

// Účinnost zbraně proti druhu cíle: raketomety > tanky > lehká vozidla > pěchota.
// 0 = na cíl vůbec nejde střílet.
export const EFFECT = {
  granat: { pechota: 0.34, lehke: 1.3, tezke: 1, vzduch: 0, budova: 0.7, vez: 0.6, lod: 0.7 },
  kulky: { pechota: 1, lehke: 0.45, tezke: 0.13, vzduch: 0, budova: 0.12, vez: 0.12, lod: 0.12 },
  kulomet: { pechota: 1.5, lehke: 0.55, tezke: 0.16, vzduch: 0, budova: 0.14, vez: 0.14, lod: 0.3 },
  raketa: { pechota: 0.3, lehke: 0.55, tezke: 1.3, vzduch: 0.75, budova: 0.4, vez: 0.8, lod: 1 },
  protiletadlo: { pechota: 0.45, lehke: 0.35, tezke: 0.12, vzduch: 1, budova: 0.08, vez: 0.08, lod: 0.2 },
  strela: { pechota: 0.45, lehke: 1.05, tezke: 1, vzduch: 0, budova: 0.45, vez: 0.6, lod: 1.1 },
  delo: { pechota: 0.7, lehke: 1.2, tezke: 1, vzduch: 0, budova: 0.3, vez: 0.4, lod: 1 },
  houfnice: { pechota: 1, lehke: 1.1, tezke: 0.6, vzduch: 0, budova: 0.8, vez: 1.1, lod: 0.9 },
  obridelo: { pechota: 0.8, lehke: 1.2, tezke: 1, vzduch: 0, budova: 0.7, vez: 0.8, lod: 1 },
  vybuch: { pechota: 1, lehke: 1, tezke: 1, vzduch: 0.5, budova: 1, vez: 1, lod: 1, ponorka: 0.8 }, // schopnosti velitele a ničivé zbraně
  obranaletadel: { pechota: 0, lehke: 0, tezke: 0, vzduch: 1.25, budova: 0, vez: 0, lod: 0 },
  // Lodní zbraně. Na ponorku pod hladinou stačí jen hlídkový člun, torpédo a výbuch.
  clunove: { pechota: 0.9, lehke: 0.8, tezke: 0.3, vzduch: 0.6, budova: 0.15, vez: 0.2, lod: 0.7, ponorka: 1.7 },
  torpedo: { pechota: 0, lehke: 0, tezke: 0, vzduch: 0, budova: 0, vez: 0, lod: 1.25, ponorka: 1, pristav: 1 },
  lodnidelo: { pechota: 0.9, lehke: 1, tezke: 0.7, vzduch: 0, budova: 1, vez: 1.2, lod: 1 },
  lodniraketa: { pechota: 0.6, lehke: 1, tezke: 0.9, vzduch: 0, budova: 0.95, vez: 1.15, lod: 1.1 },
  minomet: { pechota: 1.1, lehke: 1, tezke: 0.65, vzduch: 0, budova: 0.8, vez: 0.8, lod: 0.9 },
  plazma: { pechota: 1, lehke: 1.2, tezke: 1.15, vzduch: 0, budova: 0.4, vez: 0.5, lod: 1.1 }, // vylepšená věž Unie
  salva: { pechota: 0.55, lehke: 0.9, tezke: 1, vzduch: 1.05, budova: 0, vez: 0, lod: 0.7 }, // raketometčíci ve střílně Duny
  vezak: { pechota: 1.4, lehke: 0.6, tezke: 0.17, vzduch: 0.9, budova: 0.1, vez: 0.1, lod: 0.2 }, // kulomet na věži Overloadu
  odstrelovac: { pechota: 1, lehke: 1, tezke: 1, vzduch: 0, budova: 0, vez: 0, lod: 0 }, // pěšáka zabije, u vozidla sestřelí řidiče
  pumy: { pechota: 0.9, lehke: 1, tezke: 0.8, vzduch: 0, budova: 1.15, vez: 1.2, lod: 0.9, ponorka: 0.3 }, // bombardér
  dvojdelo: { pechota: 0.8, lehke: 1.2, tezke: 1, vzduch: 0, budova: 3.15, vez: 0.8, lod: 1 }, // Overload: sám zboří velitelství asi za 25 s (přání hráčů)
  letecka: { pechota: 0.5, lehke: 0.8, tezke: 0.45, vzduch: 1.3, budova: 0.15, vez: 0.2, lod: 0.5 }, // rakety stíhačky
  naloz: { pechota: 1, lehke: 1, tezke: 1, vzduch: 0, budova: 1.2, vez: 1.2, lod: 0.8 }, // výbušný vůz
  baraz: { pechota: 0.9, lehke: 1.1, tezke: 0.9, vzduch: 0, budova: 0.5, vez: 0.7, lod: 0.8 }, // raketová baráž vrtulníků Unie
  balistika: { pechota: 0.4, lehke: 1, tezke: 1, vzduch: 0, budova: 0.75, vez: 0.9, lod: 0.8 }, // odpalovač raket Duny
  pisek: { pechota: 0.75, lehke: 1, tezke: 1, vzduch: 1, budova: 0.8, vez: 0.8, lod: 0.6 }, // písečná bouře
};
for (const e of Object.values(EFFECT)) { e.ponorka ??= 0; e.pristav ??= e.budova; } // přístav je budova, na kterou platí i torpéda
// Zbraně, jejichž střela letí za cílem (ostatní míří na místo a dá se jim ujet).
export const HOMING = new Set(['kulky', 'kulomet', 'raketa', 'protiletadlo', 'strela', 'obranaletadel', 'clunove', 'torpedo', 'lodniraketa', 'salva', 'odstrelovac', 'vezak', 'letecka', 'balistika']);
// Zbraně, které zasáhnou víc cílů najednou (poloměr v metrech)
export const SPLASH = { houfnice: 5, obridelo: 3, dvojdelo: 3, lodnidelo: 4.5, minomet: 6, pumy: 6.5, plazma: 2.4, baraz: 3.4 };
export const ARC = new Set(['houfnice', 'minomet', 'lodnidelo', 'lodniraketa', 'balistika']); // střely vysokým obloukem
export const BLOCKED = { kulky: 0.5, kulomet: 0.5, protiletadlo: 0.5, clunove: 0.5, vezak: 0.5, odstrelovac: 0.05 }; // drobné střely vyčerpávají štít méně
// Letadlo stojící na letišti je obyčejný lehký cíl, dostřelí na něj i tanky.
export const flying = (u) => !!u.def.air && !(u.land >= 0.5);
export const armorOf = (u) => (u.def.air && u.land >= 0.5 ? 'lehke' : u.def.armor);
// Čím se střílí na daný cíl: věže mají na letadla ve vzduchu druhou zbraň (aa).
export const gunOf = (def, target) => (def.aa && flying(target) ? def.aa : def);
export const effect = (def, target) => { const g = gunOf(def, target); return g.weapon ? EFFECT[g.weapon][armorOf(target)] : 0; };
export const isTank = (def) => def.armor === 'tezke' && def.damage > 0; // tanky (bez sběračů, buldozerů a kovárny)
export const antiAir = (def) => !!def.aa || EFFECT[def.weapon]?.vzduch > 0;

// Role jednotek v pořadí, v jakém jsou v nabídce výroby.
export const ROLES = ['strelec', 'raketak', 'karel', 'hacker', 'dzip', 'tank', 'tank2', 'protiletadlo', 'vrtulnik', 'stihac', 'sberac', 'zvlastni', 'clun', 'ponorka', 'lod', 'specialista', 'odpalovac', 'buldozer', 'elita'];
export const typeOf = (faction, role) => role + '_' + faction;
export const rolesOf = (faction) => ROLES.filter((r) => UNITS[typeOf(faction, r)]); // každá frakce má jen některé
// Klávesa, kterou se jednotka vyrobí v nabídce (T)
export const ROLE_KEY = { strelec: '1', raketak: '2', dzip: '3', tank: '4', protiletadlo: '5', vrtulnik: '6', sberac: '7', zvlastni: '8', clun: '9', ponorka: '0', lod: 'L', specialista: 'K', buldozer: 'J', elita: 'O', tank2: 'M', karel: 'N', hacker: 'N', stihac: 'M', odpalovac: 'B' };

// Vzdálenosti v herních metrech, rychlosti za sekundu, časy v sekundách.
const BASE = {
  strelec: {
    name: 'Střelec', desc: 'Levná pěchota. Dobrý proti jiné pěchotě.', from: 'kasarna', armor: 'pechota', weapon: 'kulky', walk: true, sight: 36,
    cost: 140, time: 4, hp: 120, speed: 5.6, accel: 20, turn: 7, turretTurn: 8,
    range: 23, damage: 13, reload: 0.85, shell: 170, spread: 0, radius: 0.75,
  },
  raketak: {
    name: 'Raketometčík', desc: 'Pěchota s raketami. Ničí tanky a střílí i na vrtulníky.', from: 'kasarna', armor: 'pechota', weapon: 'raketa', walk: true, sight: 36,
    cost: 270, time: 6, hp: 95, speed: 4.9, accel: 18, turn: 6, turretTurn: 6,
    range: 29, damage: 46, reload: 2.7, shell: 48, spread: 0, radius: 0.75,
  },
  dzip: {
    name: 'Bojový džíp', desc: 'Rychlý vůz s kulometem. Ničí pěchotu a daleko vidí.', from: 'tovarna', armor: 'lehke', weapon: 'kulomet', sight: 48,
    cost: 420, time: 7, hp: 235, speed: 14, accel: 18, turn: 3.6, turretTurn: 6,
    range: 25, damage: 27, reload: 0.9, shell: 170, spread: 0, radius: 1.5,
  },
  protiletadlo: {
    name: 'Protiletadlový vůz', desc: 'Sestřeluje vrtulníky. Proti tankům je slabý.', from: 'tovarna', armor: 'lehke', weapon: 'protiletadlo', sight: 40,
    cost: 560, time: 8.5, hp: 270, speed: 9.6, accel: 12, turn: 2.8, turretTurn: 6,
    range: 37, damage: 38, reload: 0.8, shell: 190, spread: 0, radius: 1.75,
  },
  vrtulnik: {
    name: 'Bitevní vrtulník', desc: 'Létá přes skály a ničí vozidla. Bojí se protiletadlové obrany.', from: 'letiste', armor: 'vzduch', weapon: 'strela', air: true, sight: 46,
    cost: 1150, time: 16, hp: 300, speed: 15, accel: 11, turn: 2.6, turretTurn: 2.6,
    range: 27, damage: 44, reload: 1.7, shell: 60, spread: 0, radius: 2.1,
  },
  sberac: {
    name: 'Sběrač', desc: 'Vozí krystaly do rafinerie a vydělává peníze.', from: 'zpracovna', armor: 'tezke', sight: 32,
    cost: 600, time: 9, hp: 520, speed: 8.4, accel: 9, turn: 2.6, turretTurn: 1,
    range: 0, damage: 0, reload: 1, shell: 1, spread: 0, radius: 1.9, cargo: 160, load: 6, unload: 2.2,
  },
  // Jediná jednotka, která staví budovy
  buldozer: {
    name: 'Buldozer', desc: 'Staví a opravuje budovy. Víc buldozerů pracuje rychleji.', from: 'velitelstvi', armor: 'tezke', dozer: true, sight: 32,
    cost: 500, time: 8, hp: 480, speed: 8.6, accel: 9, turn: 2.6, turretTurn: 1,
    range: 0, damage: 0, reload: 1, shell: 1, spread: 0, radius: 1.8,
  },
  // Lodě: sea = pluje po moři, sonar = na jakou dálku odhalí ponorku, sub = pluje pod hladinou
  clun: {
    name: 'Hlídkový člun', desc: 'Rychlá loď. Najde a potopí ponorky, brání se i vrtulníkům.', from: 'pristav', armor: 'lod', weapon: 'clunove', sea: true, sonar: 34, sight: 50,
    cost: 520, time: 8, hp: 350, speed: 14, accel: 9, turn: 2.2, turretTurn: 5,
    range: 31, damage: 23, reload: 0.8, shell: 160, spread: 0, radius: 2.3,
  },
  ponorka: {
    name: 'Ponorka', desc: 'Pod hladinou ji nikdo nevidí, dokud nevystřelí. Torpéda ničí jen lodě a přístavy.', from: 'pristav', armor: 'ponorka', weapon: 'torpedo', sea: true, sub: true, sonar: 20, sight: 36,
    cost: 820, time: 12, hp: 330, speed: 9, accel: 6, turn: 1.7, turretTurn: 3,
    range: 30, damage: 100, reload: 4.2, shell: 26, spread: 0, radius: 2.5,
  },
};
// Povaha frakce: násobky základních hodnot. Zvláštní vlastnosti jsou v TRAITS.
const NATURE = {
  unie: { cost: 1.08, time: 1.02, hp: 1.05, damage: 1.1, range: 1.08, speed: 1.02 },
  dynastie: { cost: 1, time: 1, hp: 1.12, damage: 1, range: 1, speed: 0.9 },
  duna: { cost: 0.92, time: 0.9, hp: 0.96, damage: 1, range: 1, speed: 1.18 },
  imperium: { cost: 0.93, time: 0.96, hp: 1.12, damage: 1.03, range: 1, speed: 0.86 },
};
const TANK = { from: 'tovarna', armor: 'tezke', weapon: 'granat', sight: 38 };
export const UNITS = {
  tank_unie: {
    ...TANK, name: 'Bojový tank', desc: 'Přesný tank s dlouhým dostřelem.',
    cost: 780, time: 12.5, hp: 440, speed: 8.6, accel: 11, turn: 2.3, turretTurn: 2.8,
    range: 31, damage: 54, reload: 2.4, shell: 95, spread: 0.25, radius: 1.75,
  },
  tank_dynastie: {
    ...TANK, name: 'Těžký tank', desc: 'Pomalý tank s tlustým pancířem.',
    cost: 730, time: 11.5, hp: 470, speed: 6.6, accel: 7, turn: 1.6, turretTurn: 1.7,
    range: 27, damage: 62, reload: 3.0, shell: 75, spread: 0.6, radius: 2.1,
  },
  tank_duna: {
    ...TANK, name: 'Lehký tank', desc: 'Rychlý tank do přepadů.',
    cost: 620, time: 10.5, hp: 386, speed: 12.4, accel: 17, turn: 3.4, turretTurn: 3.6,
    range: 25, damage: 35, reload: 1.4, shell: 85, spread: 0.5, radius: 1.6,
  },
  tank2_unie: {
    ...TANK, name: 'Těžký tank', desc: 'Silnější než bojový tank: větší dělo a tlustší pancíř.',
    cost: 1060, time: 15.5, hp: 595, speed: 7.8, accel: 9, turn: 2.1, turretTurn: 2.4,
    range: 32, damage: 70, reload: 2.45, shell: 100, spread: 0.25, radius: 2.05,
  },
  tank2_duna: {
    ...TANK, name: 'Pouštní tank', desc: 'Pořádný tank s velkým dělem. Vydrží víc než lehký tank a pořád je rychlý.',
    cost: 970, time: 14, hp: 520, speed: 10.2, accel: 12, turn: 2.8, turretTurn: 2.8,
    range: 27, damage: 52, reload: 1.75, shell: 88, spread: 0.4, radius: 1.95,
  },
  tank_imperium: {
    ...TANK, name: 'Obrněný tank', desc: 'Pancéřovaný stroj Impéria.',
    cost: 680, time: 10.5, hp: 474, speed: 6.1, accel: 6, turn: 1.4, turretTurn: 1.7,
    range: 27, damage: 55, reload: 2.72, shell: 70, spread: 0.7, radius: 2.1,
  },
};
// Zvláštní jednotka každé frakce. needs = budova, kterou je potřeba mít.
Object.assign(UNITS, {
  zvlastni_unie: {
    name: 'Útočný dron', desc: 'Levný a rychlý stroj, který daleko vidí. Ničí pěchotu a lehká vozidla.', from: 'letiste', armor: 'vzduch', weapon: 'kulomet', air: true, small: true, sight: 54,
    cost: 480, time: 8, hp: 135, speed: 19, accel: 16, turn: 4, turretTurn: 4,
    range: 23, damage: 21, reload: 0.85, shell: 170, spread: 0, radius: 1.3,
  },
  zvlastni_dynastie: {
    name: 'Samohybné dělo', desc: 'Střílí přes skály na obrovskou dálku. Zblízka je bezbranné, potřebuje ochranu.', from: 'tovarna', needs: 'vyzkum', armor: 'lehke', weapon: 'houfnice', arc: true, min: 16, sight: 34,
    cost: 980, time: 14, hp: 250, speed: 6, accel: 6, turn: 1.6, turretTurn: 1.4,
    range: 60, damage: 82, reload: 5, shell: 38, spread: 1.7, radius: 2.1,
  },
  zvlastni_duna: {
    name: 'Raketová bugina', desc: 'Velmi rychlé vozidlo s raketami. Udeří na tanky i vrtulníky a zmizí.', from: 'tovarna', armor: 'lehke', weapon: 'raketa', sight: 44,
    cost: 540, time: 8, hp: 215, speed: 17, accel: 20, turn: 3.8, turretTurn: 5,
    range: 30, damage: 42, reload: 2.1, shell: 52, spread: 0, radius: 1.5,
  },
  zvlastni_imperium: {
    name: 'Obří tank', desc: 'Pomalý kolos, který drtí všechno před sebou. Zastaví ho rakety a letectvo.', from: 'tovarna', needs: 'vyzkum', armor: 'tezke', weapon: 'obridelo', sight: 38,
    cost: 1850, time: 25, hp: 1160, speed: 4.4, accel: 4, turn: 1, turretTurn: 1.1,
    range: 30, damage: 118, reload: 3.4, shell: 70, spread: 0.6, radius: 2.7,
  },
});
// Velká loď: každá frakce má jinou. Střílí přes skály na budovy i jednotky na břehu.
const SHIP = { from: 'pristav', max: 3, armor: 'lod', sea: true, arc: true, min: 7, turretTurn: 1.6 };
Object.assign(UNITS, {
  lod_unie: {
    ...SHIP, name: 'Raketový křižník', desc: 'Přesnými střelami ničí z moře budovy, věže i vozidla. Kulomet proti letadlům mu přikoupíš tlačítkem.', weapon: 'lodniraketa', sight: 48,
    cost: 1750, time: 22, hp: 900, speed: 8.5, accel: 4.5, turn: 1.1, range: 56, damage: 88, reload: 4, shell: 55, spread: 0, radius: 3.2,
    mg: { cost: 500, time: 10, weapon: 'vezak', range: 38, damage: 36, reload: 0.42, shell: 190, spread: 0 }, // jen Unie: obrana lodi proti letadlům
  },
  lod_dynastie: {
    ...SHIP, name: 'Bitevní loď', desc: 'Těžká děla zasáhnou z moře celou skupinu cílů daleko ve vnitrozemí.', weapon: 'lodnidelo', sight: 42,
    cost: 1800, time: 24, hp: 1250, speed: 6, accel: 3, turn: 0.85, range: 60, damage: 115, reload: 5, shell: 42, spread: 1.6, radius: 3.4,
  },
  lod_duna: {
    ...SHIP, name: 'Raketový člun', desc: 'Rychlý a levný. Připluje, odpálí rakety na pobřeží a zmizí.', weapon: 'lodniraketa', sight: 46,
    cost: 1150, time: 15, hp: 560, speed: 12.5, accel: 8, turn: 1.8, range: 47, damage: 66, reload: 3.6, shell: 60, spread: 0, radius: 2.7,
  },
  lod_imperium: {
    ...SHIP, name: 'Obrněná loď', desc: 'Plovoucí pevnost s obrovskými děly. Pomalá, ale skoro nepotopitelná.', weapon: 'lodnidelo', sight: 40,
    cost: 1850, time: 26, hp: 1500, speed: 5, accel: 2.6, turn: 0.75, range: 54, damage: 125, reload: 5.4, shell: 40, spread: 1.8, radius: 3.5,
  },
});
// Jednotka se schopností (skill). Každý hráč smí mít nejvýš max kusů najednou.
const SPEC = { from: 'tovarna', needs: 'vyzkum', max: 2, spread: 0, reload: 1, shell: 1, range: 0, damage: 0, turretTurn: 2 };
Object.assign(UNITS, {
  specialista_unie: {
    ...SPEC, name: 'Rušicí vůz', desc: 'Schopnost Výpadek vypne nepřátelská vozidla a věže v okolí. Nemá zbraň a málo vydrží.', skill: 'vypadek', armor: 'lehke', sight: 44,
    cost: 1100, time: 16, hp: 260, speed: 9.6, accel: 11, turn: 2.6, radius: 1.85,
  },
  specialista_dynastie: {
    ...SPEC, name: 'Velitelský tank', desc: 'Schopnost Bojový povel zrychlí střelbu vlastních jednotek v okolí a ochrání je. Přátelské tanky do 15 metrů pomalu opravuje, sám sebe ne.', skill: 'povel', fixer: { r: 15, k: 0.01 }, armor: 'tezke', weapon: 'granat', sight: 42,
    cost: 1500, time: 20, hp: 620, speed: 6.6, accel: 7, turn: 1.7, turretTurn: 1.9, range: 28, damage: 56, reload: 2.7, shell: 80, spread: 0.5, radius: 2.15,
  },
  specialista_duna: {
    ...SPEC, name: 'Výbušný vůz', desc: 'Rychlý náklaďák plný výbušnin. Jakmile narazí na nepřítele, vybouchne a zničí všechno kolem.', skill: 'naloz', weapon: 'naloz', armor: 'lehke', sight: 36, max: 3,
    cost: 1000, time: 10, hp: 300, speed: 15, accel: 15, turn: 3, radius: 1.7, boom: { dmg: 800, r: 9 },
  },
  specialista_imperium: {
    ...SPEC, name: 'Pojízdná kovárna', desc: 'Schopnost Překování udělá ze tří vraků nový tank.', skill: 'prekovani', armor: 'tezke', sight: 34,
    cost: 1250, time: 18, hp: 900, speed: 4.4, accel: 4, turn: 1.1, radius: 2.5,
  },
});
// Vrcholná jednotka každého hráče: letadlo, tank a pěšák
const TOP = { needs: 'vyzkum', shell: 1, spread: 0 };
Object.assign(UNITS, {
  elita_unie: {
    ...TOP, name: 'Letecký bombardér', desc: 'Přeletí cíl a shodí řadu těžkých pum. Jeden nálet zničí i několik tanků. Hodně vydrží, na místě ale stát neumí.', from: 'letiste', max: 2, armor: 'vzduch', weapon: 'pumy', air: true, high: 5, glide: true, sight: 46,
    cost: 2200, time: 26, hp: 1275, speed: 21, accel: 9, turn: 1.25, turretTurn: 1, range: 24, damage: 280, reload: 7.5, spread: 0.8, radius: 3,
  },
  elita_dynastie: {
    ...TOP, name: 'Overload', desc: 'Nejsilnější tank na mapě se dvěma hlavněmi. Je drahý a pomalý. Kulomet proti pěchotě a letadlům mu přikoupíš tlačítkem.', from: 'tovarna', max: 5, armor: 'tezke', weapon: 'dvojdelo', twin: 0.62, sight: 40,
    cost: 2300, time: 30, hp: 1450, speed: 4.6, accel: 4, turn: 1, turretTurn: 1.2, range: 30, damage: 104, reload: 2, shell: 78, spread: 0.5, radius: 2.75,
    mg: { cost: 600, time: 10, weapon: 'vezak', range: 31, damage: 24, reload: 0.42, shell: 180, spread: 0 }, // přikupuje se každému tanku zvlášť
  },
  elita_duna: {
    ...TOP, name: 'Tankový pirát', desc: 'Doběhne k nepřátelskému vozidlu, vyleze na něj a od té chvíle poslouchá tebe. Nemá zbraň a málo vydrží.', from: 'kasarna', max: 3, armor: 'pechota', walk: true, seize: true, sight: 40,
    cost: 850, time: 13, hp: 150, speed: 8.2, accel: 24, turn: 8, turretTurn: 8, range: 0, damage: 0, reload: 1, radius: 0.75,
  },
});
// Karel: ghost = zamaskovaný i za chůze, sniper = pěšáka zabije jednou ranou, u vozidla sestřelí řidiče
UNITS.karel_duna = {
  name: 'Karel', desc: 'Maskovaný odstřelovač. Každého pěšáka zabije jednou ranou. Tlačítkem Sestřelit řidiče zastaví vozidlo. Po výstřelu je 5 sekund vidět.', from: 'kasarna', needs: 'vyzkum', max: 1, armor: 'pechota', weapon: 'odstrelovac', walk: true, ghost: true, sniper: true, sight: 46,
  cost: 1000, time: 14, hp: 110, speed: 5.6, accel: 20, turn: 7, turretTurn: 7, range: 40, damage: 1000, reload: 2.6, shell: 260, spread: 0, radius: 0.75,
};
// Hacker: hack = umí ovládnout cizí budovu, cloak = za jak dlouho se zamaskuje (s), spot = odkud ho nepřítel uvidí (m)
UNITS.hacker_dynastie = {
  name: 'Hacker', desc: 'Přijde blízko k cizí budově a za 10 sekund ji ovládne. Nepřítel ho nevidí, dokud nezačne hackovat nebo dokud k němu nepřijde na 5 metrů. Nemá zbraň.', from: 'kasarna', needs: 'vyzkum', max: 1, armor: 'pechota', walk: true, hack: true, cloak: 2, spot: 5, sight: 40,
  cost: 1200, time: 16, hp: 130, speed: 5.8, accel: 20, turn: 7, turretTurn: 7, range: 0, damage: 0, reload: 1, shell: 1, spread: 0, radius: 0.75,
};
// Odpalovač raket: erect = jak dlouho zvedá raketu (s), steady = poškození se nemění náhodou ani zálohou a výzkum se zkušenostmi přidá nejvýš 12 %, aby dva zásahy Overload nikdy nezničily (stačí na to 2,25 rakety)
UNITS.odpalovac_duna = {
  name: 'Odpalovač raket', desc: 'Obrovská raketa na osmikolovém voze. Tři zásahy zničí i Overload. Před výstřelem musí zastavit a raketu zvednout. Zblízka je bezbranný.', from: 'tovarna', needs: 'vyzkum', max: 3, armor: 'lehke', weapon: 'balistika', arc: true, min: 18, erect: 2.6, steady: true, sight: 36,
  cost: 2200, time: 28, hp: 420, speed: 7.2, accel: 6, turn: 1.5, turretTurn: 1.5, range: 62, damage: 644, reload: 12, shell: 34, spread: 0, radius: 2.7,
};
export const HACK = { range: 10, time: 10 }; // na jakou dálku od zdi budovy (m) a za jak dlouho (s)
// Stíhačka: jet = pořád letí a střílí rakety dopředu
UNITS.stihac_dynastie = {
  name: 'Stíhačka', desc: 'Rychlé letadlo s raketami. Sestřeluje vrtulníky, drony i bombardéry, na zemi ničí hlavně lehká vozidla.', from: 'letiste', armor: 'vzduch', weapon: 'letecka', air: true, high: 3, glide: true, jet: true, sight: 50,
  cost: 1250, time: 16, hp: 340, speed: 25, accel: 13, turn: 2.2, turretTurn: 1, range: 32, damage: 40, salvo: 2, reload: 2, shell: 75, spread: 0, radius: 2.2,
};
export const GHOST = 5; // za jak dlouho po výstřelu nebo zásahu je Karel znovu zamaskovaný (s)
export const BOARD = { time: 1.1 }; // za jak dlouho pěšák nastoupí do prázdného vozidla (s)
// n = počet pum, gap = rozestup dopadů (m), fall = jak dlouho padají (s), back = odkud se vrací, near/see = na jakou dálku si najde cíl, ring = kroužení
export const BOMB = { n: 6, gap: 4.4, fall: 1.1, glide: 0.75, turn: 30, back: 44, near: 30, see: 46, ring: 15 };
export const SEIZE = { time: 1.6 }; // za jak dlouho pirát vozidlo obsadí (s)
// cd = nabíjení (s), r = dosah (m), dur = jak dlouho působí (s), aim = vybírá se místo na mapě
export const SKILLS = {
  vypadek: { name: 'Výpadek', desc: 'Na 6 sekund vypne nepřátelská vozidla a věže v okolí. Na pěchotu, lodě a letadla neplatí.', cd: 60, r: 26, dur: 6 },
  povel: { name: 'Bojový povel', desc: 'Na 10 sekund zrychlí střelbu všem tvým jednotkám v okolí a trochu je ochrání.', cd: 60, r: 24, dur: 10 },
  naloz: { name: 'Odpálit nálož', desc: 'Vůz hned vybouchne tam, kde stojí. Sám vybouchne, jakmile narazí na nepřítele.', cd: 0, r: 9 },
  // need tech = nejdřív výzkum, all = vystřelí všechny vybrané jednotky, reach = odkud (m), n = počet raket, gap = rozestup (s)
  baraz: { name: 'Raketová baráž', desc: 'Klikni na místo a vrtulník na něj vypálí dvanáct raket. Nejdřív ji musíš vyzkoumat.', cd: 40, r: 7, aim: true, all: true, tech: 'baraz', reach: 30, n: 12, gap: 0.12, dmg: 68, shell: 55 },
  prekovani: { name: 'Překování', desc: 'Udělá ze tří vraků v okolí nový tank.', cd: 60, r: 18, dur: 3.5, need: 3 },
};
const SUBS = { unie: 'Tichá ponorka', dynastie: 'Útočná ponorka', duna: 'Miniponorka', imperium: 'Těžká ponorka' };
for (const f of Object.keys(FACTIONS)) {
  for (const role of ROLES) {
    const key = typeOf(f, role); if (!BASE[role] && !UNITS[key]) continue;
    if (BASE[role]) {
      const d = { ...BASE[role] };
      // Sběrače a buldozery jsou u všech stejné, aby měl každý stejný příjem a stavěl stejně rychle.
      if (role !== 'sberac' && role !== 'buldozer') for (const k in NATURE[f]) { const r = k === 'cost' ? 10 : k === 'hp' ? 1 : 0.1; d[k] = Number((Math.round((d[k] * NATURE[f][k]) / r) * r).toFixed(1)); }
      UNITS[key] = d;
    }
    Object.assign(UNITS[key], { role, faction: f });
    if (key === 'vrtulnik_unie') Object.assign(UNITS[key], { skill: 'baraz', desc: 'Létá přes skály a ničí vozidla. Po výzkumu umí raketovou baráž. Bojí se protiletadlové obrany.' });
  }
  UNITS['ponorka_' + f].name = SUBS[f];
}
export const UNIT_KEYS = Object.keys(UNITS);

// Budovy. size = strana v políčkách (2 m), power = kolik energie dává (+) nebo bere (-).
export const BUILDINGS = {
  velitelstvi: { name: 'Velitelství', desc: 'Srdce základny. Bez něj nejde stavět.', cost: 2500, time: 30, hp: 4150, size: 6, power: 50, tall: 8, sight: 46 },
  elektrarna: { name: 'Elektrárna', desc: 'Dodává 100 energie.', cost: 600, time: 8, hp: 1150, size: 4, power: 100, tall: 6 },
  zpracovna: { name: 'Rafinerie', desc: 'Mění krystaly na peníze. Sběrač v ceně.', cost: 1400, time: 12, hp: 1950, size: 5, power: -20, tall: 6 },
  kasarna: { name: 'Kasárna', desc: 'Cvičí pěchotu. Zranění vojáci se u nich vyléčí.', cost: 500, time: 8, hp: 1450, size: 4, power: -10, tall: 5 },
  tovarna: { name: 'Továrna na vozidla', desc: 'Vyrábí tanky a vozidla. Poškozená vozidla se u ní opraví.', cost: 1200, time: 14, hp: 2200, size: 5, power: -30, tall: 5 },
  letiste: { name: 'Letiště', desc: 'Vyrábí letadla a vrtulníky. Šest jich na něm může stát a opraví se tu.', cost: 1300, time: 15, hp: 2000, size: 8, power: -30, needs: 'tovarna', tall: 4 },
  vez: { name: 'Obranná věž', desc: 'Dělo proti pozemním jednotkám a rychlopalná zbraň proti letadlům.', cost: 700, time: 8, hp: 1300, size: 2, power: -20, tall: 5, sight: 42,
    weapon: 'delo', range: 35, damage: 52, reload: 1.35, shell: 110, spread: 0.3, turretTurn: 3.2,
    aa: { weapon: 'obranaletadel', range: 40, damage: 44, reload: 0.66, shell: 190, spread: 0, turretTurn: 6 } },
  // Jen Duna; do verze 0.12 měly ostatní frakce na jejím místě protiletadlovou věž
  protiletadlova: { name: 'Raketová střílna', desc: 'Krytý zákop s raketometčíky. Ničí vozidla i letadla.', just: 'duna', cost: 600, time: 8, hp: 1200, size: 2, power: 0, tall: 3.4, sight: 44,
    weapon: 'salva', range: 37, damage: 25, reload: 0.45, shell: 62, spread: 0, turretTurn: 5 },
  vyzkum: { name: 'Výzkumné centrum', desc: 'Vylepšuje celou armádu.', cost: 1500, time: 16, hp: 1450, size: 4, power: -30, needs: 'tovarna', tall: 6 },
  zbran: { name: 'Ničivá zbraň', desc: 'Ničivá zbraň.', cost: 5000, time: 45, hp: 2600, size: 5, power: -70, needs: 'vyzkum', tall: 9, max: 1 },
  pristav: { name: 'Přístav', desc: 'Staví a opravuje lodě. Musí stát na břehu moře.', cost: 1000, time: 12, hp: 1900, size: 6, power: -20, tall: 6, sight: 42, coast: true, sonar: 24 },
  // Zvláštní obrana: každá frakce má jinou (only)
  stit: { name: 'Štítová věž', desc: 'Kopule zastaví střely, granáty i rakety zvenku, dokud ji nepřetíží. Sama nestřílí.', only: 'unie', cost: 1250, time: 14, hp: 1800, size: 2, power: -50, needs: 'vyzkum', tall: 6, sight: 42,
    dome: { r: 19, hp: 3200, regen: 75, down: 16 } },
  minomet: { name: 'Minometná pevnost', desc: 'Střílí přes skály daleko před základnu a zasáhne celou skupinu. Zblízka neumí střílet.', only: 'dynastie', cost: 1500, time: 15, hp: 1500, size: 3, power: -30, needs: 'vyzkum', tall: 4, sight: 44,
    weapon: 'minomet', arc: true, min: 22, range: 57, damage: 36, salvo: 3, reload: 7, shell: 32, spread: 3.2, turretTurn: 1.1 },
  vysuvna: { name: 'Dělo v písku', desc: 'Pod pískem ji soupeř nevidí. Vyjede, až když je blízko, a první rána je extra silná.', only: 'duna', cost: 750, time: 9, hp: 900, size: 2, power: -15, needs: 'vyzkum', tall: 3.5, sight: 36,
    weapon: 'delo', range: 31, damage: 50, reload: 1.3, shell: 110, spread: 0.3, turretTurn: 4, popup: { near: 25, rise: 0.8, sink: 1.6, wait: 6, first: 2.4, air: 15 } },
  magnet: { name: 'Magnetická věž', desc: 'Přitahuje a brzdí nepřátelská vozidla. Na pěchotu a letadla neplatí.', only: 'imperium', cost: 1200, time: 13, hp: 1600, size: 2, power: -40, needs: 'vyzkum', tall: 7, sight: 42,
    pull: { r: 28, force: 1.7 } },
};
for (const b of Object.values(BUILDINGS)) { b.radius = b.size; b.armor = b.range || b.only ? 'vez' : b.coast ? 'pristav' : 'budova'; b.sight = b.sight || 34; } // radius = polovina strany v metrech
export const BUILDING_KEYS = Object.keys(BUILDINGS);
const forWhom = (k) => BUILDINGS[k].only || BUILDINGS[k].just; // stavba jen pro jednu frakci
export const allowed = (faction, kind) => !forWhom(kind) || forWhom(kind) === faction;
export const buildable = (faction) => BUILDING_KEYS.filter((k) => allowed(faction, k)); // nabídka stavění
// Klávesa v nabídce staveb (E); u všech frakcí stejná, i když některá stavba chybí
const BKEYS = { velitelstvi: '1', elektrarna: '2', zpracovna: '3', kasarna: '4', tovarna: '5', letiste: '6', vez: '7', protiletadlova: '8', vyzkum: '9', zbran: '0', pristav: 'L' };
export const buildKey = (kind) => BKEYS[kind] || 'K';
export const defenseOf = (faction) => BUILDING_KEYS.find((k) => BUILDINGS[k].only === faction);

// Obrana, která je u některé frakce jiná než u ostatních
const LOCAL = {
  duna: {
    vez: { hp: 1450, tall: 3.4, aa: null, power: 0 }, // vstup do tunelu střílí jen po zemi a energii nepotřebuje
  },
};
// Druhá úroveň obrany: cost a time jsou navíc k první, ostatní hodnoty platí po vylepšení. twin = rozteč dvou hlavní
const HIGHER = {
  elektrarna: { cost: 300, time: 8, hp: 1500, power: 150 },
  vez: { cost: 650, time: 10, hp: 2050, damage: 56, reload: 0.95, range: 38, power: -30, twin: 0.45, aa: { weapon: 'obranaletadel', range: 46, damage: 60, reload: 0.55, shell: 190, spread: 0, turretTurn: 6 } },
  protiletadlova: { cost: 500, time: 9, hp: 1800, damage: 26, reload: 0.55, salvo: 2, range: 43 },
  stit: { cost: 1100, time: 14, hp: 2900, power: -70, dome: { r: 25, hp: 6000, regen: 130, down: 11 } },
  minomet: { cost: 1100, time: 12, hp: 2300, damage: 43, salvo: 4, reload: 7, range: 63, power: -40 },
  vysuvna: { cost: 600, time: 9, hp: 1450, damage: 54, reload: 0.85, range: 35, twin: 0.45, power: -25 },
  magnet: { cost: 900, time: 12, hp: 2500, power: -55, pull: { r: 36, force: 2.4 } },
};
const LOCAL2 = {
  unie: { vez: { weapon: 'plazma', damage: 122, reload: 1.95, range: 41, shell: 85, spread: 0.1, power: -40, twin: 0 } },
  duna: { vez: { hp: 2200, tall: 3.8, aa: null, power: 0 } },
};
export const upgradeOf = (kind) => HIGHER[kind]; // co stojí vylepšení, undefined = vylepšit nejde
const DEFS = {};
// Hodnoty budovy podle frakce a úrovně. small = menší letiště z bitev uložených do verze 0.11
export function defOf(faction, kind, lv = 1, small = 0) {
  const key = [faction, kind, lv, small ? 1 : 0].join(); if (DEFS[key]) return DEFS[key]; const d = { ...BUILDINGS[kind], ...LOCAL[faction]?.[kind] };
  if (lv > 1 && HIGHER[kind]) Object.assign(d, HIGHER[kind], LOCAL2[faction]?.[kind], { cost: d.cost + HIGHER[kind].cost, time: d.time });
  if (small) d.size = d.radius = 5; return (DEFS[key] = d);
}

// Vzhled názvů podle frakce: ničivá zbraň má každá jinou, Duna má ve věžích tunely.
const OWN = {
  unie: { zbran: { name: 'Bojová družice', desc: 'Po nabití spálí jedno místo paprskem z oběžné dráhy. Všichni vidí odpočet.' } },
  dynastie: { zbran: { name: 'Jaderné silo', desc: 'Po nabití odpálí jadernou hlavici. V místě dopadu zničí všechno, dál od něj výbuch slábne. Všichni vidí odpočet.' } },
  duna: { zbran: { name: 'Raketová smršť', desc: 'Po nabití zasype velký kruh raketami. Všude uvnitř ničí stejně silně. Všichni vidí odpočet.' },
    vez: { name: 'Vstup do tunelu', desc: 'Kryt s dělem a vjezdem do podzemí. Vojáci i tanky se schovají uvnitř a vyjedou u kteréhokoli tvého vstupu. Vejde se 10 vojáků nebo 5 vozidel. Na letadla nestřílí.' } },
  imperium: { zbran: { name: 'Obří dělo', desc: 'Po nabití rozstřílí širokou plochu. Všichni vidí odpočet.' } },
};
const OWN2 = {
  elektrarna: { name: 'Velká elektrárna', desc: 'Dodává 150 energie místo 100 a víc vydrží.' },
  vez: { name: 'Těžká obranná věž', desc: 'Dvě děla, silnější zbraň proti letadlům, delší dostřel a pevnější zdi.' }, protiletadlova: { name: 'Velká raketová střílna', desc: 'Víc raketometčíků, dvě rakety najednou a delší dostřel.' },
  stit: { name: 'Velká štítová věž', desc: 'Větší kopule, která vydrží skoro dvojnásobek.' }, minomet: { name: 'Těžká minometná pevnost', desc: 'Čtyři miny v jedné salvě a delší dostřel.' },
  vysuvna: { name: 'Dvojité dělo v písku', desc: 'Dvě hlavně, delší dostřel a silnější pancíř.' }, magnet: { name: 'Velká magnetická věž', desc: 'Přitahuje silněji a na větší dálku.' },
  unie: { vez: { name: 'Plazmová věž', desc: 'Místo děla střílí žhavé koule plazmy: velká síla proti tankům, delší dostřel a silnější zbraň proti letadlům.' } },
  duna: { vez: { name: 'Opevněný vstup do tunelu', desc: 'Dvě děla, silnější zdi a pořád stejný tunel.' } },
};
export const buildingText = (faction, kind, lv = 1) => (lv > 1 && (OWN2[faction]?.[kind] || OWN2[kind])) || OWN[faction]?.[kind] || BUILDINGS[kind];
export const hasTunnel = (faction, kind) => faction === 'duna' && kind === 'vez';
export const tunnelSize = (def) => (def.walk ? 1 : 2); // voják zabere v tunelu jedno místo, tank a každé jiné vozidlo dvě
export const TUNNEL = { cap: 10, gap: 0.25, heal: 0.015, speed: 90 }; // kolik míst má hráč uvnitř, rozestup ve dveřích (s), léčení za sekundu, rychlost pod zemí
export const MEND = { r: 10, k: 0.04 }; // oprava vozidel u továrny a léčení vojáků u kasáren: dálka od zdi (m), část životů za sekundu
export const WRECK = 15; // za jak dlouho zmizí vrak (s)
export const SUPER = { charge: 240, warn: 9 }; // nabíjení a varování před dopadem (s)
// Dopad ničivé zbraně podle frakce: n = počet zásahů, gap = rozestup (s), r = poloměr (m), dmg = síla jednoho zásahu, area = rozptyl (m)
// fade: jak poškození slábne k okraji (0 = všude stejné), aim = kruh při míření
export const STRIKE = {
  unie: { k: 'paprsek', n: 12, gap: 0.35, r: 12, dmg: 500, aim: 14 },
  dynastie: { k: 'hlavice', n: 1, gap: 0, r: 38, dmg: 5000, fade: 1.7, aim: 38 },
  duna: { k: 'smrst', n: 12, gap: 0.35, r: 29, dmg: 342, fade: 0, aim: 29 },
  imperium: { k: 'delo', n: 10, gap: 0.32, r: 10, dmg: 430, area: 16, aim: 24 },
};

// Vlastnosti frakcí (co dělají, je v traits.js)
export const TRAITS = {
  unie: ['Letecký bombardér zničí jedním náletem i několik tanků.', 'Rušicí vůz vypne nepřátelská vozidla a věže kolem sebe.', 'Bitevní vrtulníky umí po výzkumu raketovou baráž.', 'Štítová věž zastaví střely a rakety nad základnou.', 'Jednotky rychleji získávají zkušenosti.'],
  dynastie: ['Overload je nejsilnější tank ve hře a boří i velitelství.', 'Velitelský tank zrychlí střelbu a opravuje tanky kolem sebe.', 'Hacker ovládne cizí budovu.', 'Samohybná děla a minometná pevnost střílí přes skály.', 'Pět a víc jednotek pohromadě střílí rychleji.'],
  duna: ['Odpalovač raket zničí třemi zásahy i Overload.', 'Karel zabije pěšáka jednou ranou a umí sestřelit řidiče.', 'Tankový pirát krade nepřátelská vozidla.', 'Vojáci i tanky projedou tunelem k jinému vstupu.', 'Stojící jednotky se zamaskují, z vraků jsou peníze.'],
  imperium: ['Pojízdná kovárna udělá ze tří vraků nový tank.', 'Obří tank je po Overloadu nejsilnější a není omezený počtem.', 'Magnetická věž přitahuje a brzdí nepřátelská vozidla.', 'Jednotky se mimo boj samy opravují.'],
};

// Jednotky, kterých smí mít hráč jen pár najednou (bez lodí, ty mají všichni stejně): [název, nejvýš]
export const limited = (faction) => rolesOf(faction).map((r) => UNITS[typeOf(faction, r)]).filter((d) => d.max && !d.sea).sort((a, b) => b.cost - a.cost).map((d) => [d.name, d.max]);

// Zkušenosti: kolikanásobek své ceny musí jednotka zničit a co za to dostane
export const LEVELS = [
  { name: '', need: 0, damage: 1, taken: 1, heal: 0 },
  { name: 'Zkušená', need: 1, damage: 1.12, taken: 0.92, heal: 0 },
  { name: 'Veterán', need: 2.5, damage: 1.25, taken: 0.85, heal: 0 },
  { name: 'Elitní', need: 5, damage: 1.4, taken: 0.78, heal: 0.012 },
];

// Schopnosti velitele. cost = body, cd = za jak dlouho jde použít znovu (s), r = poloměr, see = jen tam, kam vidím
export const RANKS = [1200, 3000, 5500, 9000, 13500, 19000]; // za každý stupeň jeden bod
export const POWERS = {
  pruzkum: { name: 'Letecký průzkum', desc: 'Na 15 sekund odkryje kus mapy.', cost: 1, cd: 45, r: 34 },
  oprava: { name: 'Polní opravna', desc: 'Opraví jednotky a budovy v okolí.', cost: 1, cd: 110, r: 16 },
  nalet: { name: 'Přesný nálet', desc: 'Za 3 sekundy dopadnou čtyři bomby v řadě.', cost: 1, cd: 130, r: 13 },
  drony: { name: 'Roj dronů', desc: 'Na místo přiletí tři útočné drony.', cost: 2, cd: 200, r: 6, see: true },
  palba: { name: 'Dělostřelecká palba', desc: 'Pět sekund buší do širokého okolí.', cost: 1, cd: 140, r: 17 },
  posily: { name: 'Tanková posila', desc: 'Na místo dorazí dva tanky a tři střelci.', cost: 2, cd: 240, r: 7, see: true },
  boure: { name: 'Písečná bouře', desc: 'Na 16 sekund: písek nepřátele obrušuje, zpomalí je a věže uvnitř přestanou střílet.', cost: 1, cd: 120, r: 24, dur: 16, hurt: 16 },
  prepad: { name: 'Přepad', desc: 'Ze země vyjedou čtyři raketometčíci a bugina.', cost: 2, cd: 200, r: 6, see: true },
};
const SPECIAL = { unie: ['nalet', 'drony'], dynastie: ['palba', 'posily'], duna: ['boure', 'prepad'], imperium: ['palba', 'posily'] };
export const powersOf = (faction) => ['pruzkum', 'oprava', ...SPECIAL[faction]];

export const TECHS = {
  pancir: { name: 'Silnější pancíř', desc: 'Jednotky dostávají o 15 % menší poškození.', cost: 1500, time: 40 },
  munice: { name: 'Silnější střelivo', desc: 'Jednotky a věže střílí o 20 % silněji.', cost: 1500, time: 40 },
  tezba: { name: 'Lepší těžba', desc: 'O 25 % víc peněz z každého nákladu.', cost: 1200, time: 30 },
  baraz: { name: 'Raketová baráž', desc: 'Všechny tvoje bitevní vrtulníky, i ty budoucí, umí vypálit dvanáct raket na jedno místo. Znovu za 40 sekund.', cost: 1800, time: 45, only: 'unie' },
};
export const TECH_KEYS = Object.keys(TECHS);
export const techsOf = (faction) => TECH_KEYS.filter((k) => !TECHS[k].only || TECHS[k].only === faction); // co frakce může zkoumat
// Umí jednotka svou schopnost hned, nebo ji musí hráč nejdřív vyzkoumat?
export const skillOf = (def, tech) => (def.skill && (!SKILLS[def.skill].tech || tech?.includes(SKILLS[def.skill].tech)) ? def.skill : '');

export const MONEY = [5000, 10000, 20000]; // volby peněz na začátku, první je běžná
export const ECONOMY = {
  start: 5000,        // peníze na začátku
  crystal: 2,         // kolik peněz dá jeden díl nákladu (plný sběrač veze 160 dílů, tedy 320 peněz)
  queue: 8,           // délka fronty výroby
  cap: 100,           // nejvíc jednotek na hráče (brání přetížení počítače)
  capAi: 45,          // totéž pro počítačového velitele
  slow: 0.35,         // nejnižší rychlost výroby při nedostatku energie
  sell: 0.5,          // kolik se vrátí při zbourání
  repair: 0.03,       // jakou část životů budovy opraví jeden buldozer za sekundu
  repairCost: 0.4,    // cena opravy z nuly na plno jako část ceny budovy
};
export const ALTITUDE = 9; // výška letu vrtulníků (m)

// Co která budova vyrábí
export function makes(faction, kind) {
  return rolesOf(faction).filter((r) => { const from = UNITS[typeOf(faction, r)].from; return from === kind || (r === 'sberac' && kind === 'velitelstvi') || (r === 'buldozer' && kind === 'tovarna'); }).map((r) => typeOf(faction, r));
}
