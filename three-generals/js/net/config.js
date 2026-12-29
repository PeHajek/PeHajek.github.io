// Nastavení sítě. Počítače se spojují přímo; když to jejich sítě nedovolí, převádí data prostředník (TURN server).
// Údaje prostředníka vidí každý, kdo si stránku otevře, proto sem patří jen údaje k bezplatné službě, nikdy heslo k účtu.
// Vyplněný řádek vypadá takto: { urls: ['turn:adresa:3478?transport=udp', 'turn:adresa:3478?transport=tcp'], username: '...', credential: '...' }
export const TURN_SERVERS = [];
export const ICE_SERVERS = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun.cloudflare.com:3478' },
  ...TURN_SERVERS,
];
export const ROOM_PREFIX = 'three-generals-1-';
export const CODE_CHARS = 'ABCDEFGHJKLMNPRSTUVXYZ'; // bez zaměnitelných znaků
export const CODE_LEN = 4;

export const SNAP_EVERY = 2;      // klientům po síti každý druhý krok = 10x za sekundu
export const DROP_AFTER = 6000;   // ms ticha, po kterých je spojení považováno za ztracené

// Seznamovací server PeerJS. Pro místní testy: ?signal=localhost:9000, spojení jen přes prostředníka: ?prostrednik=1
export function peerOptions() {
  const o = { debug: 0, config: { iceServers: ICE_SERVERS } };
  const q = new URLSearchParams(location.search), s = q.get('signal');
  if (q.has('prostrednik')) o.config.iceTransportPolicy = 'relay';
  if (s && /^(localhost|127\.0\.0\.1):\d+$/.test(s)) {
    const [host, port] = s.split(':');
    Object.assign(o, { host, port: Number(port), path: '/', secure: false });
    o.config = { iceServers: [] };
  }
  return o;
}
