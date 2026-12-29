// Malá místní předávací služba (MQTT přes WebSocket) pro zkoušky náhradní cesty. loss = podíl ztracených zpráv, delay = zdržení v ms.
import { WebSocketServer } from 'ws';
const len = (n) => { const o = []; do { let b = n % 128; n = Math.floor(n / 128); if (n) b |= 128; o.push(b); } while (n); return o; };
export const serveRelay = ({ loss = 0, delay = 0 } = {}) => new Promise((res) => {
  const w = new WebSocketServer({ port: 0, host: '127.0.0.1', handleProtocols: () => 'mqtt' }), subs = new Map(); let seen = 0;
  w.on('connection', (s) => {
    s.on('close', () => subs.delete(s)); s.on('error', () => {});
    s.on('message', (d) => { // klient posílá vždy celý balíček v jedné zprávě
      let i = 1, n = 0, m = 1, b; do { b = d[i++]; n += (b & 127) * m; m *= 128; } while (b & 128); const k = d[0] >> 4, body = d.subarray(i, i + n);
      if (k === 1) s.send(Uint8Array.of(0x20, 2, 0, 0)); else if (k === 8) { subs.set(s, body.subarray(4, 4 + body.readUInt16BE(2)).toString()); s.send(Uint8Array.of(0x90, 3, body[0], body[1], 0)); } else if (k === 12) s.send(Uint8Array.of(0xd0, 0));
      else if (k === 3) { seen++; if (Math.random() < loss) return; const t = body.subarray(2, 2 + body.readUInt16BE(0)).toString(), out = Buffer.concat([Buffer.from([0x30, ...len(n)]), body]); setTimeout(() => { for (const [q, topic] of subs) if (topic === t && q.readyState === 1) q.send(out); }, delay * (0.5 + Math.random())); }
    });
  });
  w.on('listening', () => res({ port: w.address().port, seen: () => seen, cut: () => { for (const s of w.clients) s.terminate(); }, close: () => w.close() }));
});
