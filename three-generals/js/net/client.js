// Klient: drží spojení s hostitelem a obraz bitvy. Posílá jen příkazy.
import { VERSION } from '../version.js';
import { ClientWorld } from './clientWorld.js';
import { createMap } from '../sim/map.js';
import { withLag } from './link.js';
import { startTicker } from './ticker.js';

const newToken = () => [...crypto.getRandomValues(new Uint8Array(12))].map((b) => b.toString(16).padStart(2, '0')).join('');
function windowToken() {
  try {
    let t = sessionStorage.getItem('tg-token');
    if (!t) sessionStorage.setItem('tg-token', (t = newToken()));
    return t;
  } catch { return newToken(); }
}

export class GameClient {
  // connect: async () => link; on: { room, battle, status, pings, reject, lost, back, end }
  constructor({ connect, name, on, lag }) {
    this.connect = connect; this.name = name; this.on = on; this.lag = lag || (() => 0);
    this.slot = -1; this.isHost = false; this.world = null; this.players = []; this.rtt = 0;
    this.room = null; this.state = 'lobby'; this.status = { paused: false, waiting: [], control: {} };
    this.closed = false; this.token = windowToken(); this.heard = 0; this.bytes = 0;
  }

  async open() {
    this.use(await this.connect());
    this.stopTick = startTicker(1000, () => this.beat());
  }
  use(raw) {
    const link = raw.local ? raw : withLag(raw, this.lag);
    this.link = link; this.heard = performance.now();
    link.onmessage = (m) => { if (this.link === link) this.receive(m); };
    link.onclose = () => { if (this.link === link) this.lost(); };
    link.send({ k: 'hello', v: VERSION, name: this.name, token: this.token });
  }
  send(m) { this.link?.send(m); }
  command(c) { this.send({ k: 'cmd', c }); }

  beat() {
    if (this.closed || !this.link) return;
    this.send({ k: 'ping', t: performance.now(), rtt: this.rtt });
    if (!this.link.local && performance.now() - this.heard > 7000) this.lost();
  }

  async lost() {
    if (this.closed || this.retrying) return;
    this.retrying = true; const old = this.link; this.link = null; old?.close(); this.on.lost?.();
    const until = Date.now() + 10 * 60 * 1000;
    while (!this.closed && Date.now() < until) {
      try { const l = await this.connect(); if (this.closed) { l.close(); return; } this.retrying = false; this.use(l); return; }
      catch { await new Promise((r) => setTimeout(r, 2500)); }
    }
    if (!this.closed) { this.close(); this.on.end?.('lost'); }
  }

  receive(m) {
    this.heard = performance.now();
    switch (m.k) {
      case 'welcome': this.slot = m.slot; this.isHost = m.host; this.on.back?.(); break;
      case 'reject': this.close(); this.on.reject?.(m.why, m.v); break;
      case 'room': this.room = m.room; this.state = m.state; this.problem = m.problem; if (m.state === 'lobby') this.world = null; this.on.room?.(m); break;
      case 'battle':
        this.players = m.players; this.state = 'play'; createMap(m.map); // podle mapy se řídí i velikost mlhy
        this.world = new ClientWorld(this.link.local ? 70 : this.link.relay ? 260 : 150, Object.fromEntries(m.players.map((p) => [p.slot, p.faction]))); this.on.battle?.(m); break;
      case 'snap': this.world?.apply(m, performance.now()); break;
      case 'status': this.status = m; if (this.world) this.world.paused = m.paused; this.on.status?.(m); break;
      case 'pong': this.rtt = this.rtt ? this.rtt * 0.6 + (performance.now() - m.t) * 0.4 : performance.now() - m.t; this.on.pong?.(); break;
      case 'mark': this.on.mark?.(m); break;
      case 'chat': this.on.chat?.(m); break;
      case 'chats': this.on.chats?.(m.l); break;
      case 'pings': this.on.pings?.(m.p); break;
      case 'end': this.close(); this.on.end?.('host'); break;
      default:
    }
  }
  // Místa, kterým smím velet (své a případně svěřené armády).
  owners() {
    const o = new Set([this.slot]);
    for (const k in this.status.control) if (this.status.control[k] === this.slot) o.add(Number(k));
    return o;
  }
  close() {
    if (this.closed) return;
    this.closed = true; this.stopTick?.(); this.send({ k: 'bye' }); const l = this.link; this.link = null; setTimeout(() => l?.close(), 100);
  }
}
