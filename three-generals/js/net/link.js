// Spojení. Hostitel i klient znají jen rozhraní: send(obj), onmessage, onclose, close().
import { ROOM_PREFIX, CODE_CHARS, CODE_LEN, peerOptions } from './config.js';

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
      peer.on('connection', (c) => c.on('open', () => onLink(wrapPeer(c))));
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

// Připojení k místnosti podle kódu.
export function joinRoom(code, timeout = 25000) {
  return new Promise((resolve, reject) => {
    const peer = new window.Peer(peerOptions());
    let done = false;
    const fail = (w) => { if (!done) { done = true; clearTimeout(timer); peer.destroy(); reject(new Error(w)); } };
    const timer = setTimeout(() => fail('timeout'), timeout);
    peer.on('error', (e) => fail(e.type === 'peer-unavailable' ? 'noroom' : NET_ERRORS.has(e.type) ? 'offline' : e.type));
    peer.on('open', () => {
      const c = peer.connect(ROOM_PREFIX + code, { reliable: true, serialization: 'raw' });
      c.on('error', () => fail('timeout'));
      c.on('open', () => {
        if (done) return;
        done = true; clearTimeout(timer);
        const link = wrapPeer(c), close = link.close;
        link.close = () => { close(); setTimeout(() => peer.destroy(), 120); };
        resolve(link);
      });
    });
  });
}

// Umělé zpoždění pro testování. lag = funkce vracející ms (celkem tam i zpět).
export function withLag(link, lag) {
  const out = { local: link.local, get open() { return link.open; }, buffered: link.buffered, onmessage: null, onclose: null };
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
