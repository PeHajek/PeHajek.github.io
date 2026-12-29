// Spojení. Hostitel i klient znají jen rozhraní: send(obj), onmessage, onclose, close().
import { ROOM_PREFIX, CODE_CHARS, CODE_LEN, DIRECT_WAIT, peerOptions, relayUrls } from './config.js';
import { relayPair, newSecret, validSecret } from './relay.js';

// Místní spojení uvnitř jednoho okna (hra jednoho hráče a hostitel sám).
export function localPair() {
  const make = () => ({ local: true, open: true, buffered: () => 0, onmessage: null, onclose: null });
  const a = make(), b = make();
  const wire = (from, to) => {
    from.send = (m) => { if (to.open) { const s = JSON.stringify(m); queueMicrotask(() => to.open && to.onmessage?.(JSON.parse(s))); } };
    from.close = () => { if (!from.open) return; from.open = to.open = false; to.onclose?.(); };
  };
  wire(a, b); wire(b, a);
  return [a, b];
}

const CHUNK = 5000;
// Obal nad PeerJS spojením: JSON a dělení velkých zpráv.
function wrapPeer(conn) {
  const link = { local: false, open: true, onmessage: null, onclose: null };
  let parts = [];
  link.send = (m) => {
    if (!link.open || !conn.open) return;
    const s = JSON.stringify(m);
    for (let i = 0; i < s.length; i += CHUNK) conn.send((i + CHUNK >= s.length ? '.' : '+') + s.slice(i, i + CHUNK));
  };
  link.buffered = () => conn.dataChannel?.bufferedAmount || 0;
  const end = () => { if (link.open) { link.open = false; link.onclose?.(); } };
  link.close = () => { const was = link.open; link.open = false; setTimeout(() => conn.close(), was ? 60 : 0); };
  conn.on('data', (d) => {
    if (typeof d !== 'string' || parts.length > 400) { parts = []; return; }
    parts.push(d.slice(1));
    if (d[0] !== '.') return;
    const s = parts.join(''); parts = [];
    let m; try { m = JSON.parse(s); } catch { return; }
    if (m && typeof m === 'object') link.onmessage?.(m);
  });
  conn.on('close', end); conn.on('error', end);
  conn.on('iceStateChanged', (s) => { if (s === 'failed' || s === 'closed') end(); });
  return link;
}

const randomCode = () => {
  const r = crypto.getRandomValues(new Uint32Array(CODE_LEN));
  return [...r].map((v) => CODE_CHARS[v % CODE_CHARS.length]).join('');
};

const NET_ERRORS = new Set(['network', 'server-error', 'socket-error', 'socket-closed']);

// Hostitel otevře místnost. Vrátí { code, close }. want = kód z uložené hry, aby spoluhráčům platil starý odkaz.
export function openRoom(onLink, want = '') {
  return new Promise((resolve, reject) => {
    let tries = 0, peer, closed = false;
    const attempt = () => {
      const code = want && tries < 3 ? want : randomCode(); let ready = false;
      peer = new window.Peer(ROOM_PREFIX + code, peerOptions());
      peer.on('open', () => { if (!ready) { ready = true; resolve({ code, close: () => { closed = true; peer.destroy(); } }); } });
      peer.on('connection', (c) => { c.on('open', () => { c.met = true; onLink(wrapPeer(c)); }); offerRelay(c, onLink, () => closed); });
      // Seznamovací server může vypadnout; hotová spojení běží dál, jen se znovu přihlásíme.
      peer.on('disconnected', () => { if (!closed && ready) setTimeout(() => { if (!closed && !peer.destroyed) peer.reconnect(); }, 2000); });
      peer.on('error', (e) => {
        if (ready) return;
        peer.destroy();
        if (e.type === 'unavailable-id' && ++tries < 8) setTimeout(attempt, want && tries < 3 ? 1200 : 0);
        else reject(new Error(NET_ERRORS.has(e.type) ? 'offline' : e.type));
      });
    };
    attempt();
  });
}

// Hostitel: když se hráč do chvíle nepřipojí přímo, počká na něj i na náhradní cestě.
let waiting = 0;
function offerRelay(c, onLink, closed) {
  const s = c.metadata?.relay; if (!validSecret(s) || !relayUrls().length) return;
  setTimeout(async () => {
    if (c.met || closed() || waiting > 5) return; waiting++; let used = false;
    try { const { link, ready } = await relayPair(s, true), t = setTimeout(() => { if (!used) link.close(); }, 30000); ready.then(() => { used = true; clearTimeout(t); if (!closed()) onLink(link); else link.close(); }); setTimeout(() => { waiting--; }, 30000); } catch { waiting--; }
  }, c.metadata.now ? 0 : DIRECT_WAIT - 700);
}

// Připojení k místnosti podle kódu. Nejdřív přímo, po chvíli se přidá náhradní cesta a použije se ta, která se ozve první.
let relayed = false; // minule přímé spojení nešlo, při návratu se na něj už nečeká
export function joinRoom(code, timeout = 30000) {
  return new Promise((resolve, reject) => {
    const peer = new window.Peer(peerOptions()), secret = newSecret(), can = relayUrls().length > 0;
    let done = false, relay = null, started = false, timer2 = 0;
    const settle = () => { done = true; clearTimeout(timer); clearTimeout(timer2); };
    const fail = (w) => { if (done) return; settle(); relay?.close(); peer.destroy(); reject(new Error(w)); };
    const timer = setTimeout(() => fail('timeout'), timeout);
    const detour = async () => {
      if (started || done) return; started = true;
      try {
        const { link, ready } = await relayPair(secret, false); if (done) return link.close(); relay = link; await ready;
        if (done) return link.close(); settle(); relayed = true; resolve(link); setTimeout(() => peer.destroy(), 1000);
      } catch { /* zbývá přímé spojení */ }
    };
    peer.on('error', (e) => { if (e.type === 'peer-unavailable') fail('noroom'); else if (!started) fail(NET_ERRORS.has(e.type) ? 'offline' : e.type); });
    peer.on('open', () => {
      const c = peer.connect(ROOM_PREFIX + code, { reliable: true, serialization: 'raw', metadata: can ? { relay: secret, now: relayed } : {} });
      if (can) timer2 = setTimeout(detour, relayed ? 0 : DIRECT_WAIT);
      c.on('error', () => { if (can) detour(); else fail('timeout'); });
      c.on('open', () => {
        if (done) return;
        settle(); relay?.close(); relayed = false;
        const link = wrapPeer(c), close = link.close;
        link.close = () => { close(); setTimeout(() => peer.destroy(), 120); };
        resolve(link);
      });
    });
  });
}

// Umělé zpoždění pro testování. lag = funkce vracející ms (celkem tam i zpět).
export function withLag(link, lag) {
  const out = { local: link.local, relay: link.relay, get open() { return link.open; }, buffered: link.buffered, onmessage: null, onclose: null };
  const later = (fn) => {
    let free = 0; // zachovej pořadí zpráv, i když se zpoždění změní
    return (m) => {
      const ms = lag() / 2, now = performance.now();
      if (ms <= 0 && now >= free) return fn(m);
      free = Math.max(free, now + ms);
      setTimeout(() => fn(m), free - now);
    };
  };
  out.send = later((m) => link.send(m));
  link.onmessage = later((m) => out.onmessage?.(m));
  link.onclose = () => out.onclose?.();
  out.close = () => link.close();
  return out;
}
