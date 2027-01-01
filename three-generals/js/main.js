// Spojuje logiku, síť, obraz a ovládání.
import { VERSION } from './version.js';
import { Host } from './net/host.js';
import { GameClient } from './net/client.js';
import { localPair, openRoom, joinRoom } from './net/link.js';
import { startTicker } from './net/ticker.js';
import { CODE_LEN } from './net/config.js';
import { UNITS, FACTIONS } from './sim/data.js';
import { writeSave, removeSave, saveManual, saveFile } from './ui/saves.js';
import { View } from './render/view.js';
import { homeScreen, lobbyScreen } from './ui/menu.js';
import { Hud, money } from './ui/hud.js';
import { Input } from './ui/input.js';
import { el, btn } from './ui/dom.js';
import { Sound } from './ui/sound.js';
import { Chat } from './ui/chat.js';

const params = new URLSearchParams(location.search), ui = document.getElementById('ui'), dialogs = document.getElementById('dialogs');
const store = { get(k, d) { try { return localStorage.getItem('tg-' + k) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem('tg-' + k, v); } catch { /* soukromé okno */ } } };
const cleanCode = (c) => String(c || '').toUpperCase().replace(/[^A-Z]/g, '').slice(0, CODE_LEN);

const ERRORS = {
  noroom: ['Místnost neexistuje', 'Zkontroluj kód. Místnost funguje, jen dokud ji má hostitel otevřenou.'],
  offline: ['Není spojení k internetu', 'Pro hru ve více lidech je potřeba internet, aby se počítače našly. Hra jednoho hráče funguje i bez něj.'],
  timeout: ['Spojení se nepodařilo', 'Nešlo to přímo ani náhradní cestou. Obnovte stránku u všech hráčů a zkuste to znovu. Když to nepomůže, zkuste jinou síť nebo ať místnost založí někdo jiný.'],
  version: ['Rozdílná verze hry', 'Hostitel má jinou verzi hry. Obnovte stránku u všech (Cmd + R). Pokud to nepomůže, počkejte 10 minut a zkuste to znovu.'],
  full: ['Místnost je plná', 'Všechna místa jsou obsazená.'], running: ['Bitva už běží', 'V této bitvě není volné místo.'],
  format: ['Uloženou hru nejde načíst', 'Hra je ze starší verze s jinou mapou, nebo je soubor poškozený.'],
  host: ['Hostitel ukončil hru', 'Místnost už neexistuje.'], lost: ['Hostitel se neozývá', 'Spojení se nepodařilo obnovit.'],
};

class App {
  constructor() {
    this.prefs = { name: store.get('name', ''), device: store.get('device', 'trackpad'), okraj: store.get('okraj', '1') !== '0', sound: Math.min(1, Math.max(0, Number(store.get('sound', '0.7')) || 0)), quality: ['nej', 'uspora'].includes(store.get('quality')) ? store.get('quality') : 'auto', lag: Number(params.get('lag')) || 0 };
    this.urlCode = cleanCode(params.get('room')); this.sound = new Sound(this.prefs.sound); this.view = new View(document.getElementById('scene')); this.view.sound = this.sound; this.view.setQuality(this.prefs.quality); this.input = new Input(this); this.client = null; this.chat = new Chat(this); this.server = null; this.playing = false; this.modal = null; this.locked = null;
    this.demo = [['tank_unie', 0, -7.5, 2.5, 0.5], ['tank_dynastie', 1, -1.2, -1.8, 0.2], ['tank_duna', 2, 5.2, 2.2, -0.35], ['tank_imperium', 3, 1.5, -10, 0.1], ['raketak_unie', 0, -3.4, 3.6, 0.3], ['strelec_dynastie', 1, 2.6, 0.6, 0.1], ['strelec_duna', 2, 1.4, 4.4, -0.2], ['vrtulnik_unie', 0, -11, -9, 0.6], ['zvlastni_duna', 2, 9.5, -2.5, -0.5]].map(([type, owner, x, z, h], i) => ({ id: i + 1, type, owner, def: UNITS[type], dx: x, dz: z, x, z, h, th: h - 0.25, hp: 1, maxHp: 1, speed: 0 }));
    this.home(); this.last = performance.now(); requestAnimationFrame((t) => this.loop(t));
    addEventListener('beforeunload', (e) => { if (this.playing && this.client?.isHost) e.preventDefault(); });
    addEventListener('pagehide', () => { this.autosave(); this.client?.send({ k: 'bye' }); if (this.server) this.server.host.close(this.playing); });
    // Po obnovení stránky se klient sám vrátí do rozehrané hry.
    let back = ''; try { back = sessionStorage.getItem('tg-active') || ''; } catch { /* nic */ } if (back && back === this.urlCode) this.join(back);
  }
  setPref(k, v) { this.prefs[k] = v; if (k !== 'lag') store.set(k, v === true ? '1' : v === false ? '0' : v); }

  // ---- Obrazovky ----
  screen(e) { const y = ui.querySelector('.lobby')?.scrollTop || 0; ui.replaceChildren(e); if (y) e.scrollTop = y; } // po změně v místnosti stránka neodskočí nahoru
  home() { this.playing = false; this.chat.refresh(); this.homeView(); this.screen(homeScreen(this)); }
  setUrl(code) { const p = new URLSearchParams(location.search); if (code) p.set('room', code); else p.delete('room'); const q = p.toString(); history.replaceState(null, '', location.pathname + (q ? '?' + q : '')); this.urlCode = code; try { if (code && !this.server) sessionStorage.setItem('tg-active', code); else sessionStorage.removeItem('tg-active'); } catch { /* nic */ } }
  dialog(title, body, buttons, { close = true, lock = false } = {}) {
    this.closeModal(true); const e = el('div.shade', { role: 'dialog' }, el('div.dialog', {}, el('h2', {}, title), body, el('div.btns', {}, buttons))); dialogs.append(e); this.modal = { e, close, lock }; return e;
  }
  closeModal(force) { if (this.modal && (force || this.modal.close)) { this.modal.e.remove(); this.modal = null; } }
  error(why) { const [t, d] = ERRORS[why] || ['Něco se nepovedlo', 'Zkus to prosím znovu. (' + why + ')']; this.dialog(t, el('p', {}, d), [btn('Rozumím', () => this.closeModal(true), { class: 'main' })]); }

  // ---- Založení a připojení ----
  // Pokračování v uložené hře (z prohlížeče nebo ze souboru)
  resume(d) { if (d?.app !== 'three-generals') return this.error('format'); this.closeModal(true); this.host(d.room?.people, d); }
  autosave() { const h = this.server?.host; if (h?.state === 'play' && !h.battle.world.over) writeSave('auto', h.save()); }
  saveNow(file) {
    const h = this.server?.host; if (!this.playing) return; if (!h) return this.toast('Uložit hru může jen hostitel'); if (h.battle?.world.over) return; const d = h.save(!file);
    if (file) { saveFile(d); this.toast('Hra uložena do souboru ve Stahování'); } else this.toast(saveManual(d) ? 'Hra uložena. Najdeš ji na úvodní obrazovce v Uložených hrách.' : 'Prohlížeč hru neuložil. Zkus uložení do souboru (Esc).');
  }
  async host(people, saved) {
    if (this.busy) return; this.busy = true;
    const host = new Host({ people, tanks: Math.min(70, Math.max(1, Number(params.get('tanky')) || 2)), base: params.get('zaklad') !== '0', ...(params.get('mlha') === '0' ? { fog: false } : {}) }), [a, b] = localPair(); this.server = { host, room: null, stop: null };
    try {
      if (saved) { try { host.load(saved); } catch { throw new Error('format'); } } host.onsave = (d) => writeSave('auto', d);
      if (people > 1) { this.dialog('Otevírám místnost…', el('p', {}, 'Chvilku strpení.'), [], { close: false }); this.server.room = await openRoom((l) => host.addLink(l), cleanCode(saved?.room?.code)); host.room.code = this.server.room.code; this.closeModal(true); }
      host.addLink(a); this.server.stop = startTicker(50, () => host.tick()); await this.enter(async () => b);
    } catch (e) { this.closeModal(true); this.leave(); this.error(e.message); } finally { this.busy = false; }
  }
  async join(raw) {
    const code = cleanCode(raw); if (code.length !== CODE_LEN) return this.error('noroom'); if (this.busy) return; this.busy = true;
    this.dialog('Připojuji se…', el('p', {}, 'Hledám místnost ' + code + '.'), [], { close: false });
    try { await this.enter(() => joinRoom(code)); this.closeModal(true); this.setUrl(code); } catch (e) { this.closeModal(true); this.leave(); this.error(e.message); } finally { this.busy = false; }
  }
  async enter(connect) {
    const c = (this.client = new GameClient({ connect, name: this.prefs.name || 'Velitel', lag: () => this.prefs.lag, on: {
      room: (m) => { if (m.state === 'lobby') { if (this.playing) { this.playing = false; this.closeModal(true); this.input.reset(); this.view.orbit = null; this.homeView(); } this.locked = null; this.screen(lobbyScreen(this)); } this.chat.refresh(); },
      battle: (m) => this.battle(m), status: () => this.checkDrops(), pings: (p) => { this.pings = p; }, chat: (m) => this.chat.add(m), chats: (l) => this.chat.history(l),
      mark: (m) => { const p = this.client.players.find((q) => q.slot === m.slot); if (!this.playing || !p) return; this.view.mark(m.x, m.z, p.color); this.hud.mini.flash(m.x, m.z, p.color); this.input.alert = { x: m.x, z: m.z }; if (m.slot !== this.client.slot) this.toast(p.name + ' ukazuje místo na mapě (mezerník = podívat se)'); },
      reject: (why) => { this.leave(); this.error(why); }, end: (why) => { this.leave(); this.error(why); },
      lost: () => { this.locked = 'net'; this.dialog('Spojení se přerušilo', el('p', {}, 'Zkouším se znovu připojit. Hra počká. Pokud hostitel zavřel stránku, stačí, když ji otevře a zvolí Pokračovat v uložené bitvě.'), [btn('Odejít', () => this.leave())], { close: false }); },
      back: () => { if (this.locked === 'net') { this.locked = null; this.closeModal(true); } },
    } })); await c.open();
  }
  // Úvodní obrazovka: jednotky na ukázku stojí na startovním místě té mapy, která je zrovna vidět.
  homeView() { const m = this.view.map, s = m.starts[2]; for (const u of this.demo) { u.x = s.x + u.dx; u.z = s.z + u.dz; if (u.view) u.view = undefined; } this.view.orbit = { x: s.x - 3, z: s.z - 2, r: 27, h: 8, a: 0.25 }; this.view.reset(Object.entries(FACTIONS).map(([, f], slot) => ({ slot, color: f.color }))); }
  leave() { this.autosave(); this.client?.close(); this.client = null; if (this.server) { this.server.stop?.(); this.server.host.close(); const r = this.server.room; setTimeout(() => r?.close(), 200); this.server = null; } this.locked = null; this.input.reset(); this.closeModal(true); this.setUrl(''); this.home(); }
  async copyLink(b) {
    const u = new URL(location.href); u.search = ''; u.searchParams.set('room', this.client.room.code); const sig = params.get('signal'); if (sig) u.searchParams.set('signal', sig); let ok = false; try { await navigator.clipboard.writeText(u.href); ok = true; } catch { /* níže */ }
    if (ok) { b.textContent = 'Zkopírováno'; return; } this.dialog('Odkaz do místnosti', el('input', { type: 'text', value: u.href, readOnly: true, onfocus: (e) => e.target.select() }), [btn('Zavřít', () => this.closeModal(true))]);
  }

  // ---- Bitva ----
  battle(m) {
    const again = this.playing; this.playing = true; this.pings = null; this.shownEnd = this.shownOut = false; if (!again) this.closeModal(true); this.view.orbit = null; this.view.setMap(m.map); this.view.reset(m.players); if (!again) this.input.reset(); this.hud = new Hud(this); this.view.onSeize = (e) => this.hud.seized(e); this.view.onUnman = (e) => this.hud.unmanned(e); this.view.onHack = (e, b) => this.hud.hacked(e, b); this.view.onWell = (e, o) => this.hud.well(e, o); this.screen(this.hud.root); this.chat.refresh();
    const me = m.players.find((p) => p.slot === this.client.slot); if (me && !again) { const k = 1 - 16 / Math.hypot(me.start.x, me.start.z); this.view.jump(me.start.x * k, me.start.z * k, 74); }
  }
  toast(t, sound) { this.hud?.toast(t, sound); }
  no(t) { this.toast(t, 'chyba'); } // odmítnutý rozkaz
  setSound(v) { if (v) this.lastSound = v; this.setPref('sound', v); this.sound.setVolume(v); }
  toggleSound() { const v = this.prefs.sound ? 0 : this.lastSound || 0.7; if (this.prefs.sound) this.lastSound = this.prefs.sound; this.setSound(v); this.toast(v ? 'Zvuk zapnutý' : 'Zvuk vypnutý (I = zapnout)', v ? 'signal' : ''); }
  // Napadení vlastní základny nebo jednotky
  alarm(u) { this.input.alert = { x: u.x, z: u.z }; const n = performance.now(); if (n - (this.alarmT || -1e9) < 12000) return; this.alarmT = n; this.hud.mini.flash(u.x, u.z, '#ff4a30'); const what = u.def.size ? 'tvou základnu' : u.def.cargo ? 'tvůj sběrač' : u.def.dozer ? 'tvůj buldozer' : ''; if (what) this.toast(`Nepřítel útočí na ${what}! (mezerník = podívat se)`, 'poplach'); }
  showGive() {
    const c = this.client, allies = this.hud?.allies || []; if (!allies.length) return this.toast('Nemáš spojence, kterému by šly poslat peníze'); const have = c.world.me[c.slot]?.m || 0;
    this.dialog('Poslat peníze', el('div', { vars: { display: 'grid', gap: '14px' } }, el('p', {}, 'Máš ' + money(have) + '.'), ...allies.map((p) => el('div.f', {}, el('span', {}, p.name), el('div.btns', {}, [500, 1000, 2000].map((n) => btn(money(n), () => { c.command({ k: 'give', o: c.slot, to: p.slot, n }); this.closeModal(true); this.toast(`Posláno ${money(n)}, příjemce: ${p.name}`); }, { disabled: have < n, 'data-give': p.slot + '-' + n })))))), [btn('Zavřít', () => this.closeModal(true))]);
  }
  togglePause() { this.client?.send({ k: 'pause', on: !this.client.status.by }); }
  checkDrops() {
    const c = this.client, w = c.status.waiting; if (!w.length) { if (this.locked === 'drop') { this.locked = null; this.closeModal(true); } return; }
    if (this.locked === 'net') return; this.locked = 'drop'; const slot = w[0], name = c.room.slots[slot].name || 'Hráč';
    if (!c.isHost) return this.dialog('Výpadek: ' + name, el('p', {}, 'Hra stojí. Hostitel rozhodne, co dál.'), [btn('Skrýt', () => this.closeModal(true))]);
    const team = c.room.slots[slot].team, pick = (choice) => c.send({ k: 'drop', slot, choice }), allies = c.room.slots.map((s, i) => ({ s, i })).filter(({ s, i }) => i !== slot && s.online && s.team === team);
    this.dialog('Výpadek: ' + name, el('p', {}, 'Hra stojí. Až se vrátí, dostane svou armádu zpět. Stačí, když znovu otevře odkaz do místnosti nebo zadá kód ', el('b', { id: 'kod-navrat' }, c.room.code), '.'), [btn('Počkat', () => { this.closeModal(true); this.waitNote(slot, name); }, { class: 'main', id: 'pockat' }), btn('Kopírovat odkaz', (e) => this.copyLink(e.target)), btn('Předat počítači', () => pick('ai'), { id: 'predat-ai' }), ...allies.map(({ s, i }) => btn('Předat: ' + s.name, () => pick(i), { 'data-ally': i }))], { close: false });
  }
  waitNote(slot, name) { const n = el('div.note', { vars: { top: '140px', 'z-index': 2 } }, `Čekáme na hráče ${name}. `, btn('Rozhodnout jinak', () => { n.remove(); this.checkDrops(); })); this.hud.root.append(n); const t = setInterval(() => { if (!this.client?.status.waiting.includes(slot)) { n.remove(); clearInterval(t); } }, 300); }
  showEnd() {
    const c = this.client, o = c.world.over, me = c.players.find((p) => p.slot === c.slot), win = o.team === me.team; this.sound.play(win ? 'vyhra' : 'prohra');
    const rows = c.players.map((p) => { const s = o.stats.find((x) => x.slot === p.slot) || { kills: 0, lost: 0, razed: 0, earned: 0, made: 0 }; return el('tr', {}, el('td', {}, p.name), el('td', {}, FACTIONS[p.faction].name), el('td.num', {}, s.kills), el('td.num', {}, s.lost), el('td.num', {}, s.razed), el('td.num', {}, s.made), el('td.num', {}, money(s.earned))); });
    const min = Math.floor(o.time / 60), text = o.team === 0 ? 'Nikdo nepřežil.' : win ? 'Všechny nepřátelské základny jsou zničené.' : 'Tvůj tým přišel o všechny budovy.'; if (this.server) removeSave('auto');
    this.dialog(o.team === 0 ? 'Remíza' : win ? 'Vítězství!' : 'Porážka', el('div', { vars: { display: 'grid', gap: '14px' } }, el('p', {}, `${text} Bitva trvala ${min}:${String(Math.floor(o.time % 60)).padStart(2, '0')}.`), el('table', {}, el('tr', {}, el('th', {}, 'Velitel'), el('th', {}, 'Frakce'), el('th.num', {}, 'Zničil'), el('th.num', {}, 'Ztratil'), el('th.num', {}, 'Zboural'), el('th.num', {}, 'Vyrobil'), el('th.num', {}, 'Vytěžil')), rows)), [c.isHost && btn('Zpět do místnosti', () => c.send({ k: 'lobby' }), { class: 'main', id: 'do-mistnosti' }), btn('Prohlédnout bojiště', () => this.closeModal(true)), btn('Odejít', () => this.leave())]);
  }
  // Moje armáda padla, ale bitva ostatních pokračuje.
  showOut() { const c = this.client; this.dialog('Porážka', el('p', {}, 'Tvoje základna i armáda padly, bitva ale pokračuje. Teď vidíš celou mapu.'), [btn('Sledovat bitvu', () => this.closeModal(true), { class: 'main', id: 'sledovat' }), c.isHost && btn('Ukončit bitvu', () => c.send({ k: 'lobby' })), btn('Odejít', () => this.leave())]); }
  confirmGiveUp() { this.dialog('Vzdát se?', el('p', {}, 'Tvoje základna i armáda budou zničeny. Spojenci hrají dál.'), [btn('Bojovat dál', () => this.closeModal(true), { class: 'main' }), btn('Vzdát se', () => { this.client.command({ k: 'giveup' }); this.closeModal(true); }, { id: 'vzdat-ano' })]); }
  showMenu() {
    const c = this.client; this.dialog('Menu', el('p', {}, this.server?.room ? 'Hra běží dál. Zastavíš ji klávesou P.' : 'Hru zastavíš klávesou P.'), [btn('Zpět do boje', () => this.closeModal(true), { class: 'main' }), c.isHost && btn('Uložit hru (U)', () => { this.closeModal(true); this.saveNow(); }, { id: 'ulozit' }), c.isHost && btn('Uložit do souboru', () => { this.closeModal(true); this.saveNow(true); }, { id: 'ulozit-soubor' }), btn('Ovládání', () => this.showHelp()), btn('Nastavení', () => this.showSettings()), !c.world.over && !c.world.out.has(c.slot) && btn('Vzdát se', () => this.confirmGiveUp(), { id: 'vzdat' }), c.isHost && btn('Ukončit bitvu', () => c.send({ k: 'lobby' })), btn('Odejít ze hry', () => this.leave())]);
  }
  showHelp() {
    const R = [['Vybrat jednotky', 'klik nebo tažení, dvojklik vybere stejné, Shift přidává'], ['Vybrat vše', 'Q'], ['Přesun nebo útok', 'vyber jednotky a klikni na místo nebo na nepřítele'], ['Zrušit výběr', 'pravé tlačítko (klik dvěma prsty) nebo Esc'], ['Postup s útokem', 'A a klik'], ['Přesun', 'M a klik'], ['Hlídka', 'W a klik'], ['Stop', 'S'], ['Stavět', 'vyber buldozer a klikni na budovu dole v nabídce, nebo stiskni E a číslo (0 = ničivá zbraň, L = přístav, K = zvláštní obrana tvé frakce); pak klikni na místo'], ['Vylepšit obranu nebo elektrárnu', 'vyber hotovou věž, jinou obranu nebo elektrárnu a stiskni K'], ['Pokračovat ve stavbě', 'vyber buldozer a klikni na rozestavěnou budovu'], ['Vyrábět', 'T a číslo jednotky (9 = hlídkový člun, 0 = ponorka, L = velká loď, K = jednotka se schopností, J = buldozer, O = nejsilnější jednotka tvé frakce, M = lepší tank nebo stíhačka, N = Karel nebo hacker, B = odpalovač raket)'], ['Ropné vrty', 'pošli k vrtu pěšáky a nech je tam pár sekund stát; obsazený vrt přidává peníze pořád dál, i když pěšáci odejdou'], ['Letadla a letiště', 'nová letadla stojí na letišti; pošli je kamkoli a vzlétnou, zpět je vrátíš klikem na letiště nebo klávesou J'], ['Bombardér (Unie)', 'klikni na budovu nebo vozidlo, shodí na ně pumy a sám se vrátí na letiště'], ['Raketová baráž (Unie)', 've výzkumném centru ji jednou vyzkoumej (B), platí pro všechny vrtulníky; pak vyber vrtulníky, stiskni J a klikni na místo. Další baráž jde až za 40 sekund'], ['Raketový křižník (Unie)', 'kulomet proti letadlům jí přikoupíš tlačítkem dole nebo klávesou K, každé lodi zvlášť'], ['Odpalovač raket (Duna)', 'klikni na cíl: zastaví, zvedne raketu a vystřelí na velkou dálku. Zblízka se neubrání, hlídej ho. Můžeš mít nejvýš 2'], ['Karel (Duna)', 'pěšáky odstřelí sám; na řidiče mu dej rozkaz: tlačítko Sestřelit řidiče (J) a klik na nepřátelské vozidlo'], ['Overload (Dynastie)', 'kulomet mu přikoupíš tlačítkem dole nebo klávesou K, každému tanku zvlášť; montáž trvá 10 sekund'], ['Prázdné vozidlo', 'vyber pěšáka a klikni na něj: nastoupí a vozidlo začne patřit tobě'], ['Tankový pirát (Duna)', 'vyber ho a klikni na nepřátelské vozidlo: vyleze na něj a začne ti patřit'], ['Schopnost jednotky', 'vyber rušicí vůz nebo velitelský tank a stiskni J'], ['Velitelský tank (Dynastie)', 'sám od sebe opravuje přátelské tanky do 15 metrů, 1 % zdraví za sekundu; sám sebe neopraví'], ['Výbušný vůz (Duna)', 'klikni na nepřítele nebo na jeho budovu: vůz do ní najede a vybouchne; klávesa J ho odpálí hned'], ['Hacker (Dynastie)', 'klikni na cizí budovu: hacker k ní dojde a za 10 sekund ji ovládne; dokud nehackuje, nepřítel ho uvidí až na 5 metrů'], ['Stíhačka (Dynastie)', 'klikni na letadlo, vozidlo nebo do mapy; po boji se sama vrátí na letiště'], ['Lodě', 'postav přístav na břehu moře; poškozená loď se u něj sama opraví'], ['Ponorky', 'nepřítel je nevidí, dokud nevystřelí; najde je jen hlídkový člun, ponorka a přístav'], ['Vyrobit sběrač', 'R'], ['Ukázat kasárna, továrnu, letiště, přístav', 'C (opakovaně)'], ['Ukázat výzkum', 'V'], ['Opravit vybranou budovu', 'O: přijede buldozer; nebo vyber buldozer a klikni na poškozenou budovu'], ['Opravit vozidla, vyléčit vojáky', 'pošli vozidla k továrně a vojáky ke kasárnám, do 10 metrů od zdi se sami opraví a vyléčí (když zrovna nebojují)'], ['Přejet pěchotu', 'pošli jakékoli vozidlo přes nepřátelské vojáky'], ['Zkoumat', 'J, K, L (když je vybraný výzkum)'], ['Zbourat vybranou budovu', 'dvakrát ⌫'], ['Shromaždiště', 'vyber budovu a klikni do mapy'], ['Poslat peníze, dát značku', 'D, G (se spojencem)'], ['Dát jednotkám číslo', 'vyber je a stiskni 1 až 9 (obsazené číslo přepíše Shift + číslo)'], ['Vybrat skupinu', 'její číslo, dvakrát rychle = ukázat'], ['Dostřel věže', 'klikni na věž, u nepřátelské stačí najet myší; na letadla dostřelí obyčejné věže ještě o kus dál'], ['Posun mapy', 'myš na okraj okna, dva prsty na trackpadu nebo šipky'], ['Přiblížení', 'roztažení dvěma prsty nebo + a −'], ['Zpět na svou základnu', 'H'], ['Schopnosti velitele a ničivá zbraň', 'X a číslo, pak klik na místo'], ['Schovat jednotky do tunelu (Duna)', 'vyber je a klikni na vstup do tunelu'], ['Vyjet z tunelu ven', 'klikni dvakrát na kterýkoli svůj vstup do tunelu, nebo na něj klikni a stiskni J'], ['Určit střílně cíl', 'klikni na svou střílnu a pak na nepřítele'], ['Napsat spoluhráčům', 'Enter, Tab přepne příjemce (všem nebo spojencům)'], ['Zvuk zapnout a vypnout', 'I'], ['Ukázat své jednotky', 'B'], ['Kde se bojuje', 'mezerník'], ['Pauza', 'P'], ['Uložit hru (hostitel)', 'U'], ['Celá obrazovka', 'F'], ['Tato nápověda', 'N'], ['Zrušit, menu', 'Esc']];
    this.dialog('Ovládání', el('table', {}, R.map(([a, b]) => el('tr', {}, el('td', {}, a), el('td', {}, b)))), [btn('Zavřít', () => this.closeModal(true), { class: 'main' })]);
  }
  showSettings() {
    const seg = (opts, cur, pick) => { const d = el('div.seg.plain', {}, opts.map(([v, t]) => el('button', { type: 'button', on: v === cur, onclick: (e) => { pick(v); d.querySelectorAll('.on').forEach((x) => x.classList.remove('on')); e.currentTarget.classList.add('on'); } }, t))); return d; };
    const f = (t, b) => el('div.f', {}, el('span', {}, t), b);
    this.dialog('Nastavení', el('div', { vars: { display: 'grid', gap: '16px' } }, f('Zvuk (klávesa I ho zapne a vypne)', seg([[0, 'Vypnuto'], [0.35, 'Tiše'], [0.7, 'Středně'], [1, 'Nahlas']], this.prefs.sound, (v) => { this.setSound(v); setTimeout(() => this.sound.play('hodnost'), 120); })), f('Kvalita obrazu', seg([['auto', 'Automaticky'], ['nej', 'Nejvyšší'], ['uspora', 'Úsporně']], this.prefs.quality, (v) => { this.setPref('quality', v); this.view.setQuality(v); })), f('Čím hraješ (co dělá posun dvěma prsty nebo kolečko)', seg([['trackpad', 'Trackpad: posouvá mapu'], ['mys', 'Myš: přibližuje']], this.prefs.device, (v) => this.setPref('device', v))), f('Posun mapy najetím myší na okraj okna', seg([[false, 'Vypnuto'], [true, 'Zapnuto']], this.prefs.okraj, (v) => this.setPref('okraj', v))), f('Umělé zpoždění sítě, jen pro testování', seg([0, 50, 100, 200, 400].map((v) => [v, v + ' ms']), this.prefs.lag, (v) => this.setPref('lag', v)))), [btn('Hotovo', () => this.closeModal(true), { class: 'main' })]);
  }
  fullscreen() { if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen?.().catch(() => {}); }

  // ---- Smyčka vykreslování ----
  loop(now) {
    requestAnimationFrame((t) => this.loop(t)); const ms = Math.max(0, now - this.last), dt = Math.min(0.1, ms / 1000); this.last = now; const cw = this.playing ? this.client?.world : null;
    if (cw) {
      cw.advance(performance.now(), ms); const own = this.client.owners(), team = this.client.players.find((p) => p.slot === this.client.slot)?.team;
      cw.updateFog(now, new Set(this.client.players.filter((p) => p.team === team).map((p) => p.slot)), !!cw.over || this.client.players.every((p) => p.team !== team || cw.out.has(p.slot)));
      if (!cw.over && cw.out.has(this.client.slot) && !this.shownOut) { this.shownOut = true; this.showOut(); } this.input.update(dt);
      for (const e of cw.events) if (e[0] === 'h' && e[3]) { const u = cw.units.get(e[3]) || cw.blds.get(e[3]); if (u && own.has(u.owner)) this.alarm(u); }
      this.view.frame(dt, cw.units.values().toArray?.() || [...cw.units.values()], { selected: this.input.sel, hover: this.input.hover, groups: this.input.groupOf, own, selB: this.input.bsel, hoverB: this.input.hoverB }, cw); this.hud.update(now); if (cw.over && !this.shownEnd) { this.shownEnd = true; setTimeout(() => { if (this.playing && this.client?.world === cw) this.showEnd(); }, 1800); }
    } else this.view.frame(dt, this.demo, {}, null);
  }
}

try { window.tg = new App(); window.tg.VERSION = VERSION; } catch (e) {
  console.error(e); ui.replaceChildren(el('p.loading', {}, 'Hru se nepodařilo spustit. Zkus aktuální Chrome nebo Safari.'));
}
