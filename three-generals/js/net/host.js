// Hostitel: spravuje místnost, počítá bitvu a rozesílá změny.
import { VERSION } from '../version.js';
import { EMPIRE, SEATS } from '../sim/data.js';
import { createBattle } from '../sim/setup.js';
import { packBattle, unpackBattle } from '../sim/save.js';
import { applyCommand } from '../sim/commands.js';
import { STEP } from '../sim/world.js';
import { HALF } from '../sim/map.js';
import { Bot } from '../sim/ai.js';
import { DeltaEncoder } from './snapshot.js';
import { SNAP_EVERY, DROP_AFTER } from './config.js';
import { newRoom, setMode, editSlot, editEmpire, editMap, editMoney, editPlace, canPlace, startProblem } from './room.js';

const SAVE_EVERY = 30000; // ms mezi automatickým uložením
const cleanName = (n) => (typeof n === 'string' ? n.replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, 16) : '') || 'Velitel';
const TALK = 5, TALK_T = 5000, TALK_LOG = 30; // nejvýš 5 zpráv za 5 sekund, 30 posledních se pamatuje

export class Host {
  constructor({ people = 1, tanks = 2, base = true, fog = base, now = () => performance.now() } = {}) {
    this.now = now; this.tanks = tanks; this.base = base; this.fog = fog;
    this.room = newRoom(people); this.state = 'lobby';
    this.clients = new Set(); this.tokens = Array(SEATS).fill(null);
    this.battle = null; this.acc = 0; this.lastTick = null; this.steps = 0;
    this.userPause = null; this.control = {}; // control[slot] = 'human' | 'ai' | číslo spojence
    this.talk = []; // poslední zprávy chatu
  }

  addLink(link) {
    const c = { link, slot: -1, seen: this.now(), enc: null, ping: 0, budget: 60, ok: false };
    this.clients.add(c);
    link.onmessage = (m) => this.receive(c, m);
    link.onclose = () => this.leave(c);
  }

  // ---- Příjem zpráv ----
  receive(c, m) {
    if (!this.clients.has(c) || !m || typeof m !== 'object') return;
    c.seen = this.now();
    if (!c.ok) { if (m.k === 'hello') this.hello(c, m); return; }
    const boss = c.link.local;
    switch (m.k) {
      case 'ping': c.ping = Number.isFinite(m.rtt) ? Math.max(0, Math.min(9999, Math.round(m.rtt))) : 0; c.link.send({ k: 'pong', t: m.t }); break;
      case 'bye': this.leave(c); break;
      case 'cmd':
        if (this.state !== 'play' || this.isPaused() || c.budget <= 0) break;
        c.budget--; applyCommand(this.battle.world, this.owners(c.slot), m.c); break;
      case 'mark': {
        // Značka na mapě pro spojence
        if (this.state !== 'play' || c.budget < 5 || !Number.isFinite(m.x) || !Number.isFinite(m.z)) break;
        c.budget -= 5; const team = this.room.slots[c.slot].team;
        for (const o of this.clients) if (o.slot >= 0 && this.room.slots[o.slot].team === team) o.link.send({ k: 'mark', x: Math.max(-HALF, Math.min(HALF, m.x)), z: Math.max(-HALF, Math.min(HALF, m.z)), slot: c.slot });
        break;
      }
      case 'chat': this.chat(c, m); break;
      case 'pause':
        if (this.state !== 'play') break;
        this.userPause = m.on ? this.room.slots[c.slot].name : null; this.sendStatus(); break;
      case 'me': if (this.state === 'lobby') { editSlot(this.room, c.slot, m.s, false); if (m.name) this.room.slots[c.slot].name = cleanName(m.name); this.sendRoom(); } break;
      // Dál už jen hostitel
      case 'slot': if (boss && this.state === 'lobby') { editSlot(this.room, m.i, m.s, true); this.sendRoom(); } break;
      case 'mode': if (boss && this.state === 'lobby' && setMode(this.room, m.mode)) { this.reseat(); this.sendRoom(); } break;
      case 'empire': if (boss && this.state === 'lobby') { editEmpire(this.room, m.s); this.sendRoom(); } break;
      case 'money': if (boss && this.state === 'lobby') { editMoney(this.room, m.n); this.sendRoom(); } break;
      case 'map': if (boss && this.state === 'lobby') { editMap(this.room, m.id); this.sendRoom(); } break;
      case 'place': if (this.state === 'lobby' && canPlace(this.room, m.i, c.slot, boss) && editPlace(this.room, m.i, m.p)) this.sendRoom(); break;
      case 'start': if (boss && this.state === 'lobby' && !startProblem(this.room)) this.start(); break;
      case 'lobby': if (boss && this.state === 'play') this.toLobby(); break;
      case 'drop': if (boss) this.dropChoice(m.slot, m.choice); break;
      default:
    }
  }

  // Zpráva pro všechny ('all'), pro vlastní tým ('team'), nebo pro jedno místo (číslo). Odesílatele určuje hostitel, nejde se vydávat za jiného.
  chat(c, m) {
    const t = typeof m.t === 'string' ? [...m.t.replace(/[\u0000-\u001f\u007f\u200b-\u200f\u2028-\u202e\u2066-\u2069]/g, ' ').trim()].slice(0, 200).join('') : '', now = this.now(), slots = this.room.slots, to = m.to; if (!t) return;
    // Neplatný příjemce se zahodí, nikdy se z něj nestane zpráva pro všechny.
    if (to !== 'all' && to !== 'team' && !(Number.isInteger(to) && to !== c.slot && slots[to]?.online)) return;
    c.said = (c.said || []).filter((x) => now - x < TALK_T); if (c.said.length >= TALK) return; c.said.push(now);
    const team = slots[c.slot].team, msg = { slot: c.slot, name: slots[c.slot].name, t, to, ...(Number.isInteger(to) ? { toName: slots[to].name } : {}) };
    const who = [...this.clients].filter((o) => o.slot >= 0 && (to === 'all' || o === c || (to === 'team' ? slots[o.slot].team === team : o.slot === to))); for (const o of who) o.link.send({ k: 'chat', ...msg });
    this.talk.push({ msg, keys: who.map((o) => this.tokens[o.slot]) }); if (this.talk.length > TALK_LOG) this.talk.shift();
  }

  hello(c, m) {
    const reject = (why) => { c.link.send({ k: 'reject', why, v: VERSION }); this.clients.delete(c); setTimeout(() => c.link.close(), 400); };
    if (m.v !== VERSION) return reject('version');
    const slots = this.room.slots, token = typeof m.token === 'string' ? m.token.slice(0, 64) : '', name = cleanName(m.name);
    // Návrat: nejdřív podle osobního klíče okna, pak podle jména, nakonec první opuštěné místo.
    let i = c.link.local ? 0 : token ? this.tokens.indexOf(token) : -1; // hostitel sedí vždy na prvním místě
    if (c.link.local) { /* místo je dané */ } else if (i >= 0) {
      const old = [...this.clients].find((x) => x !== c && x.slot === i);
      if (old) { this.clients.delete(old); old.link.close(); }
    } else if (this.state === 'play') {
      i = slots.findIndex((s) => s.lost && s.name === name);
      if (i < 0) i = slots.findIndex((s) => s.lost);
      if (i < 0) return reject('running');
    } else {
      i = slots.findIndex((s) => s.type === 'human' && !s.online);
      if (i < 0) {
        i = slots.findIndex((s) => s.type === 'empty'); if (i < 0) return reject('full'); slots[i].type = 'human';
        // Přišel někdo navíc: nabídnou se režimy pro víc hráčů a nový dostane správný tým.
        if (!slots.some((s) => s.type === 'ai') && i + 1 > this.room.people) { this.room.people = i + 1; if (!setMode(this.room, this.room.mode)) setMode(this.room, 'koop'); this.reseat(); }
      }
    }
    c.slot = i; c.ok = true; this.tokens[i] = token || null;
    Object.assign(slots[i], { online: true, lost: false, name });
    c.link.send({ k: 'welcome', slot: i, host: c.link.local });
    if (this.state === 'play') {
      this.control[i] = 'human'; this.battle.bots.delete(i);
      this.sendRoom(); this.join(c); this.sendStatus();
    } else this.sendRoom();
    // Po návratu dostane starší zprávy; neveřejné jen ten, komu už jednou přišly.
    c.link.send({ k: 'chats', l: this.talk.filter((x) => x.msg.to === 'all' || (token && x.keys.includes(token))).map((x) => x.msg) });
  }

  // Po změně režimu nech připojené hráče na jejich místech.
  reseat() {
    for (const c of this.clients) if (c.slot >= 0) this.room.slots[c.slot].type = 'human';
  }

  leave(c) {
    if (!this.clients.delete(c)) return;
    c.link.close();
    if (c.slot < 0) return;
    const s = this.room.slots[c.slot]; s.online = false;
    if (this.state === 'play') {
      s.lost = true; this.control[c.slot] = 'wait';
      // Kdo komu velel v zastoupení, o to přijde také.
      for (const k in this.control) if (this.control[k] === c.slot) this.control[k] = 'wait';
      this.sendRoom(); this.sendStatus();
    } else { this.tokens[c.slot] = null; s.name = ''; s.place = -1; this.sendRoom(); }
  }

  // ---- Výpadky ----
  dropChoice(slot, choice) {
    const s = this.room.slots[slot];
    if (this.state !== 'play' || !s || !s.lost) return;
    if (choice === 'ai') { this.control[slot] = 'ai'; this.battle.bots.set(slot, new Bot(slot, 'stredni', 1)); }
    else if (choice === 'wait') { this.control[slot] = 'wait'; this.battle.bots.delete(slot); }
    else if (Number.isInteger(choice)) {
      const a = this.room.slots[choice];
      if (choice === slot || !a?.online || a.team !== s.team) return;
      this.control[slot] = choice; this.battle.bots.delete(slot);
    } else return;
    this.sendStatus();
  }
  owners(slot) {
    const o = new Set([slot]);
    for (const k in this.control) if (this.control[k] === slot) o.add(Number(k));
    return o;
  }
  waiting() { return this.room.slots.map((_, i) => i).filter((i) => this.control[i] === 'wait' && (this.battle?.world.list.some((u) => u.owner === i) || this.battle?.world.blds.some((b) => b.owner === i))); }
  isPaused() { return this.userPause !== null || this.waiting().length > 0; }

  // ---- Bitva ----
  start() {
    this.battle = createBattle(this.room, { tanks: this.tanks, base: this.base, fog: this.fog, seed: (Math.random() * 2 ** 32) >>> 0 });
    this.state = 'play'; this.userPause = null; this.acc = 0; this.steps = 0; this.control = {};
    this.room.slots.forEach((s, i) => { if (s.type === 'human') this.control[i] = 'human'; if (s.type === 'ai') this.control[i] = 'ai'; });
    this.sendRoom();
    for (const c of this.clients) if (c.ok) this.join(c);
    this.sendStatus();
  }
  join(c) {
    c.enc = new DeltaEncoder(this.room.slots[c.slot].team);
    c.link.send({ k: 'battle', map: this.room.map, players: this.battle.players.map(({ slot, team, faction, color, name, type, start }) => ({ slot, team, faction, color, name: type === 'human' ? this.room.slots[slot].name : name, type, start })) });
    c.link.send(c.enc.encode(this.battle.world, this.owners(c.slot)));
  }
  // ---- Ukládání ----
  // Celá bitva i s místností jako prostá data. Klíče hráčů se do souboru nedávají.
  save(withTokens = true) {
    if (this.state !== 'play') return null; const w = this.battle.world;
    return { app: 'three-generals', v: VERSION, at: Date.now(), time: Math.round(w.time), room: JSON.parse(JSON.stringify(this.room)), tokens: withTokens ? [...this.tokens] : this.tokens.map(() => null), battle: packBattle(this.battle) };
  }
  // Pokračuje v uložené bitvě: hra stojí, dokud se nevrátí spoluhráči a někdo nezruší pauzu.
  load(d) {
    if (d?.app !== 'three-generals') throw new Error('format');
    const battle = unpackBattle(d.battle), r = newRoom([1, 2, 3, 4].includes(d.room?.people) ? d.room.people : 1);
    setMode(r, d.room.mode); if (!Array.isArray(d.room.slots) || ![3, SEATS].includes(d.room.slots.length)) throw new Error('format');
    r.slots.forEach((q) => { q.type = 'empty'; }); // do verze 0.15 byla jen tři místa
    d.room.slots.forEach((s, i) => { const t = r.slots[i]; t.type = i === 0 ? 'human' : ['human', 'ai', 'empty'].includes(s.type) ? s.type : 'empty'; editSlot(r, i, { faction: s.faction, team: s.team, difficulty: s.difficulty }, true); if (t.type === 'human') Object.assign(t, { name: cleanName(s.name), lost: true, online: false }); });
    editEmpire(r, d.room.empire); editMoney(r, d.room.money); editMap(r, d.battle.map); r.code = this.room.code;
    this.room = r; this.battle = battle; this.state = 'play'; this.acc = 0; this.steps = 0; this.control = {}; this.userPause = r.slots[0].name;
    this.tokens = r.slots.map((_, i) => (typeof d.tokens?.[i] === 'string' ? d.tokens[i].slice(0, 64) : null));
    r.slots.forEach((s, i) => { if (s.type === 'human') { this.control[i] = 'wait'; battle.bots.delete(i); } if (s.type === 'ai') this.control[i] = 'ai'; });
  }
  toLobby() {
    this.savedAt = undefined; this.state = 'lobby'; this.battle = null; this.control = {};
    this.room.slots.forEach((s, i) => { if (s.lost) { s.lost = false; s.name = ''; this.tokens[i] = null; } });
    this.sendRoom();
  }

  // Volá časovač zhruba 20x za sekundu.
  tick() {
    const now = this.now(), dt = this.lastTick === null ? 0 : (now - this.lastTick) / 1000;
    this.lastTick = now;
    for (const c of [...this.clients]) {
      c.budget = Math.min(60, c.budget + dt * 30);
      if (!c.link.local && now - c.seen > DROP_AFTER) this.leave(c);
    }
    if (this.state !== 'play' || this.isPaused()) { this.acc = 0; return; }
    if (!this.battle.world.over && now - (this.savedAt ??= now) > SAVE_EVERY) { this.savedAt = now; this.onsave?.(this.save()); }
    this.acc = Math.min(this.acc + dt, STEP * 8); // po uspání počítače nedoháněj minuty
    const { world, bots } = this.battle;
    while (this.acc >= STEP - 1e-6) {
      this.acc -= STEP; this.steps++;
      for (const b of bots.values()) b.update(world);
      world.step();
      for (const c of this.clients) {
        if (!c.enc) continue;
        c.enc.collect(world);
        if (!c.link.local && (this.steps % SNAP_EVERY || c.link.buffered() > 200000)) continue;
        c.link.send(c.enc.encode(world, this.owners(c.slot)));
      }
      world.events.length = 0;
    }
    if (this.steps % 40 === 0) this.sendPings();
  }

  // ---- Odesílání ----
  all(m) { for (const c of this.clients) if (c.ok) c.link.send(m); }
  sendRoom() { this.all({ k: 'room', state: this.state, room: this.room, problem: startProblem(this.room) }); }
  sendPings() { const p = Array(SEATS).fill(0); for (const c of this.clients) if (c.slot >= 0) p[c.slot] = c.ping; this.all({ k: 'pings', p }); }
  sendStatus() {
    this.all({ k: 'status', by: this.userPause, paused: this.isPaused(), waiting: this.waiting(), control: this.control });
  }
  // quiet = okno se jen obnovuje; spoluhráči se budou zkoušet vrátit
  close(quiet = false) { if (!quiet) this.all({ k: 'end' }); for (const c of this.clients) c.link.close(); this.clients.clear(); }
}
export { EMPIRE };
