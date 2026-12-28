// Nastavení sítě. Pro hru přes internet za přísnými firewally stačí doplnit TURN server
// do seznamu ICE_SERVERS, např. { urls: 'turn:turn.priklad.cz:3478', username: '...', credential: '...' }.
export const ICE_SERVERS = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun.cloudflare.com:3478' },
];
export const ROOM_PREFIX = 'three-generals-1-';
export const CODE_CHARS = 'ABCDEFGHJKLMNPRSTUVXYZ'; // bez zaměnitelných znaků
export const CODE_LEN = 4;

export const SNAP_EVERY = 2;      // klientům po síti každý druhý krok = 10x za sekundu
export const DROP_AFTER = 6000;   // ms ticha, po kterých je spojení považováno za ztracené

// Seznamovací server PeerJS. Pro místní testy: ?signal=localhost:9000
export function peerOptions() {
  const o = { debug: 0, config: { iceServers: ICE_SERVERS } };
  const s = new URLSearchParams(location.search).get('signal');
  if (s && /^(localhost|127\.0\.0\.1):\d+$/.test(s)) {
    const [host, port] = s.split(':');
    Object.assign(o, { host, port: Number(port), path: '/', secure: false });
    o.config = { iceServers: [] };
  }
  return o;
}
