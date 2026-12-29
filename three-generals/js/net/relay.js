// Náhradní cesta: když se počítače nespojí přímo, jdou data přes veřejnou předávací službu (MQTT přes WebSocket).
// Služba vidí jen zašifrované balíčky. Klíč a název kanálu vymyslí připojující se hráč a hostitel je dostane při seznámení, ne přes tuto službu.
import { relayUrls } from './config.js';

const enc = new TextEncoder(), dec = new TextDecoder(), CHUNK = 4000, RESEND = 800, GIVE_UP = 15000;
const b64 = (a) => btoa(String.fromCharCode(...a)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=/g, '');
const unb64 = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));

export const newSecret = () => ({ id: b64(crypto.getRandomValues(new Uint8Array(16))), key: b64(crypto.getRandomValues(new Uint8Array(16))) });
export const validSecret = (s) => !!s && [s.id, s.key].every((x) => typeof x === 'string' && /^[\w-]{22}$/.test(x));

// ---- Nejmenší možný klient MQTT 3.1.1 (jen odběr a posílání bez potvrzení) ----
const str = (s) => { const b = enc.encode(s); return [b.length >> 8, b.length & 255, ...b]; };
function packet(head, start, data = []) {
  let n = start.length + data.length; const size = []; do { let b = n % 128; n = Math.floor(n / 128); if (n) b |= 128; size.push(b); } while (n);
  const p = new Uint8Array(1 + size.length + start.length + data.length); p[0] = head; p.set(size, 1); p.set(start, 1 + size.length); p.set(data, 1 + size.length + start.length); return p;
}
function broker(url, topic, onData) {
  const me = { ready: false, heard: -1e9, send: null, close: null, buffered: () => ws?.bufferedAmount || 0 }; let ws, closed = false, buf = new Uint8Array(0), ping, wait = 500;
  const open = () => {
    if (closed) return; buf = new Uint8Array(0); try { ws = new WebSocket(url, 'mqtt'); } catch { return; } ws.binaryType = 'arraybuffer'; const s = ws;
    s.onopen = () => s.send(packet(0x10, [...str('MQTT'), 4, 2, 0, 60, ...str('tg' + newSecret().id.replace(/\W/g, '').slice(0, 18))]));
    s.onclose = () => { me.ready = false; clearInterval(ping); if (!closed) { setTimeout(open, wait); wait = Math.min(5000, wait * 2); } };
    s.onmessage = (e) => {
      const d = new Uint8Array(e.data), n = new Uint8Array(buf.length + d.length); n.set(buf); n.set(d, buf.length); buf = n;
      while (buf.length > 1) {
        let len = 0, mul = 1, i = 1, b; do { if (i >= buf.length) return; b = buf[i++]; len += (b & 127) * mul; mul *= 128; } while (b & 128 && i < 6);
        if (len > 200000) return s.close(); if (buf.length < i + len) return; const kind = buf[0] >> 4, body = buf.slice(i, i + len); buf = buf.slice(i + len);
        if (kind === 2) { if (body[1]) return s.close(); s.send(packet(0x82, [0, 1, ...str(topic), 0])); }
        else if (kind === 9) { me.ready = true; wait = 500; clearInterval(ping); ping = setInterval(() => s.readyState === 1 && s.send(Uint8Array.of(0xc0, 0)), 25000); }
        else if (kind === 3) onData(body.slice(2 + body[0] * 256 + body[1]));
      }
    };
  };
  me.send = (to, data) => { if (me.ready && ws.readyState === 1) ws.send(packet(0x30, str(to), data)); };
  me.close = () => { closed = true; clearInterval(ping); if (ws && ws.readyState < 2) ws.close(); }; open(); return me;
}

// Spolehlivé šifrované spojení. host = strana hostitele. Vrací { link, ready }; ready se splní, až se obě strany slyší.
// Balíček: { t } řízení, nebo { f: [[pořadí, kus zprávy], …], a: poslední přijaté }. Ztracené balíčky se posílají znovu.
export async function relayPair(secret, host) {
  const key = await crypto.subtle.importKey('raw', unb64(secret.key), 'AES-GCM', false, ['encrypt', 'decrypt']), side = host ? 'h' : 'c', other = host ? 'c' : 'h', base = 'three-generals/' + secret.id + '/';
  const link = { local: false, relay: true, open: true, onmessage: null, onclose: null }, out = new Map(), early = new Map(); let closing = 0, stopped = false, sent = 0, got = 0, acked = 0, ackAt = 0, bytes = 0, parts = [], known = false, heard = performance.now(), live = false, ok; const ready = new Promise((r) => { ok = r; });
  const post = async (o, all) => {
    const iv = crypto.getRandomValues(new Uint8Array(12)), c = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: enc.encode(side) }, key, enc.encode(JSON.stringify(o)))), p = new Uint8Array(12 + c.length); p.set(iv); p.set(c, 12);
    const one = all ? null : best(); for (const w of one ? [one] : ways) w.send(base + other, p);
  };
  // Služby jsou seřazené od nejlepší. Používá se první, přes kterou se protějšek v posledních vteřinách ozval.
  const best = () => { const now = performance.now(); return ways.find((w) => w.ready && now - w.heard < 4500); };
  const ack = () => { acked = got; ackAt = performance.now(); post(early.size ? { a: got, g: 1 } : { a: got }); };
  const end = () => { const was = link.open; link.open = false; stop(); if (was) link.onclose?.(); };
  const deliver = (d) => { parts.push(d.slice(1)); if (parts.length > 2000) { parts = []; return end(); } if (d[0] !== '.') return; const s = parts.join(''); parts = []; let m; try { m = JSON.parse(s); } catch { return; } if (m && typeof m === 'object') link.onmessage?.(m); };
  const receive = async (way, raw) => {
    let m; try { m = JSON.parse(dec.decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: raw.slice(0, 12), additionalData: enc.encode(other) }, key, raw.slice(12)))); } catch { return; } // cizí nebo poškozený balíček
    if (stopped) return; heard = way.heard = performance.now(); known = true;
    if (m.t === 'hi') { if (host && link.open) post({ t: 'yo' }, true); return; } if (m.t === 'yo') { if (!host) ok(); return; } if (m.t === 'end') return end();
    if (m.a > 0) for (const [n, q] of out) { if (n > m.a) break; out.delete(n); bytes -= q.d.length; }
    if (m.g) { const q = out.get(m.a + 1), now = performance.now(); if (q && now - q.t > 250) { q.t = now; post({ f: [[m.a + 1, q.d]], a: got }, true); } } // chybí jen jeden kousek, hned ho zopakuje
    if (!Array.isArray(m.f)) return; if (host) { if (!live) { live = true; ok(); await 0; } }
    for (const [n, d] of m.f) if (n > got && n < got + 3000 && typeof d === 'string') early.set(n, d);
    while (early.has(got + 1)) { const d = early.get(++got); early.delete(got); if (link.open) deliver(d); }
    if (performance.now() - ackAt > (best() === ways[0] ? 90 : 350)) ack();
  };
  const ways = relayUrls().map((u) => { const w = broker(u, base + side, (d) => receive(w, d)); return w; });
  // Kousky se posílají po balících; pomalejší záložní služba dostává méně, ale větších.
  let line = [], pushAt = -1e9, later = 0;
  const push = () => {
    const now = performance.now(), gap = best() === ways[0] ? 40 : 180; if (!line.length || stopped) return;
    if (now - pushAt < gap) { later ||= setTimeout(() => { later = 0; push(); }, gap - now + pushAt); return; }
    pushAt = now; acked = got; ackAt = now; while (line.length) { const f = []; let size = 0; while (line.length && size < 6000) { f.push(line[0]); size += line.shift()[1].length; } post({ f, a: got }); }
  };
  link.send = (m) => { if (!link.open) return; const s = JSON.stringify(m); for (let i = 0; i < s.length; i += CHUNK) { const n = ++sent, d = (i + CHUNK >= s.length ? '.' : '+') + s.slice(i, i + CHUNK); out.set(n, { d, t: performance.now() }); bytes += d.length; line.push([n, d]); } push(); };
  link.buffered = () => bytes + (best()?.buffered() || 0);
  let tick = 0; const beat = setInterval(() => {
    const now = performance.now(); tick++; if (!host && !known && tick % 3 === 1) post({ t: 'hi' }, true); if (known && tick % 8 === 0) post({ t: 'tu' }, true); // ozývá se přes všechny služby, ať je vidět, které fungují if (acked < got && now - ackAt > 90) ack();
    if ((live || out.size) && now - heard > GIVE_UP) return end();
    if (closing && (!out.size || now > closing)) { post({ t: 'end' }, true); return stop(); }
    const old = []; for (const [n, q] of out) { if (now - q.t < RESEND || old.length > 20) break; q.t = now; old.push([n, q.d]); } while (old.length) post({ f: old.splice(0, 2), a: got }, true);
  }, 200);
  const stop = () => { if (stopped) return; stopped = true; clearInterval(beat); setTimeout(() => ways.forEach((w) => w.close()), 400); };
  link.close = () => { if (link.open) { link.open = false; closing = performance.now() + 3000; } }; // nejdřív doručí, co už bylo odeslané
  return { link, ready };
}
