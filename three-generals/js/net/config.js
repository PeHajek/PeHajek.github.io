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

// Veřejné předávací služby pro náhradní cestu (relay.js). Nepotřebují účet, ale nikdo za ně neručí.
const RELAYS = ['wss://broker.hivemq.com:8884/mqtt', 'wss://broker.emqx.io:8084/mqtt'];
export const DIRECT_WAIT = 3500;  // ms, po kterých se vedle přímého spojení začne zkoušet náhradní cesta

const params = () => new URLSearchParams(location.search), LOCAL = /^(localhost|127\.0\.0\.1):\d+$/;
// Pro testy: ?signal=localhost:9000 místní seznamovací server, ?predavac=localhost:9001 místní předávací služba, ?oklikou=1 zakáže přímé spojení
export function relayUrls() {
  const q = params(), p = q.get('predavac'); if (p && LOCAL.test(p)) return ['ws://' + p];
  return q.has('signal') ? [] : RELAYS;
}
export function peerOptions() {
  const o = { debug: 0, config: { iceServers: ICE_SERVERS } }, q = params(), s = q.get('signal');
  if (s && LOCAL.test(s)) {
    const [host, port] = s.split(':');
    Object.assign(o, { host, port: Number(port), path: '/', secure: false });
    o.config = { iceServers: [] };
  }
  if (q.has('oklikou')) o.config.iceTransportPolicy = 'relay';
  return o;
}
