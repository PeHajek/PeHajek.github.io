// Znaky frakcí (vlastní kresba). Barva se bere z currentColor. Draka používá i vlajka velitelského tanku (render/specials.js).
const GOLD = '#d9ac3a';
// Hladká křivka přes body
const curve = (P, n = 6) => { const r = []; for (let i = 0; i < P.length - 1; i++) { const a = P[Math.max(0, i - 1)], b = P[i], c = P[i + 1], d = P[Math.min(P.length - 1, i + 2)]; for (let j = 0; j < n; j++) { const t = j / n; r.push([0, 1].map((k) => 0.5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t ** 3))); } } r.push(P.at(-1)); return r; };
// Pás proměnlivé šířky kolem křivky; vrací obrys. W = poloviční šířky v bodech
const frame = (P, W, n) => { const c = curve(P, n), m = c.length - 1; return c.map(([x, y], i) => { const a = c[Math.max(0, i - 1)], b = c[Math.min(m, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, q = (i / m) * (W.length - 1), k = Math.min(W.length - 2, Math.floor(q)), w = W[k] + (W[k + 1] - W[k]) * (q - k); return { x, y, nx: -(b[1] - a[1]) / l, ny: (b[0] - a[0]) / l, w }; }); };
const taper = (P, W, n = 6) => { const f = frame(P, W, n); return [...f.map((q) => [q.x + q.nx * q.w, q.y + q.ny * q.w]), ...f.reverse().map((q) => [q.x - q.nx * q.w, q.y - q.ny * q.w])]; };

// Drak stočený do S: rohatá hlava s otevřenou tlamou, hřeben z ostnů, tlapy s drápy a ocas s plamenem
const SPINE = [[36.5, 17.5], [29, 12.8], [20.5, 15.5], [17.5, 22.5], [22, 29.5], [31, 32.8], [40.5, 36.5], [44.5, 43.5], [40, 50.5], [31, 53], [22.5, 50], [18, 44.5]], GIRTH = [3.6, 4, 4.2, 4.4, 4.6, 4.7, 4.6, 4.2, 3.6, 2.8, 1.9, 0.9];
export const DRAGON = (() => {
  const out = [], add = (pts, c) => out.push({ pts, c }), f = frame(SPINE, GIRTH, 6), claw = (x, y, a, l = 4.2) => { for (const d of [-0.6, 0, 0.6]) add(taper([[x, y], [x + Math.cos(a + d) * l * 0.6, y + Math.sin(a + d) * l * 0.6], [x + Math.cos(a + d * 1.25) * l, y + Math.sin(a + d * 1.25) * l + 0.7]], [1.1, 0.8, 0.05], 3), GOLD); };
  // hřeben
  for (let i = 5; i < f.length - 5; i += 4) { const q = f[i], p = f[i - 2], n = f[i + 2], h = 3.3 * (0.55 + q.w / 9); add([[p.x + p.nx * p.w * 0.7, p.y + p.ny * p.w * 0.7], [n.x + n.nx * (n.w + h) + (n.x - q.x) * 0.5, n.y + n.ny * (n.w + h) + (n.y - q.y) * 0.5], [n.x + n.nx * n.w * 0.7, n.y + n.ny * n.w * 0.7]], GOLD); }
  // tlapy
  add(taper([[21, 24], [13.5, 27], [10.5, 32.5]], [2.8, 2.2, 1.3]), 'currentColor'); claw(10.6, 32.2, 1.9);
  add(taper([[27, 27], [32, 24.6], [37.5, 26.4]], [2.6, 2, 1.2]), 'currentColor'); claw(37.2, 26.2, 0.25, 3.8);
  add(taper([[42.5, 40], [49.5, 38], [53, 32.5]], [2.8, 2.2, 1.3]), 'currentColor'); claw(52.9, 32.8, -1.2);
  // tělo a plamen na ocase
  add(taper(SPINE, GIRTH), 'currentColor'); add([[19.4, 45.5], [20.8, 40.8], [17.6, 42.6], [16.6, 36.6], [14.2, 41.6], [10.6, 39.6], [13.2, 45], [11.4, 47.6], [16.6, 47]], GOLD);
  // rohy a hříva
  add(taper([[41.5, 13], [36, 8.4], [28.5, 6.6]], [1.7, 1.2, 0.05]), GOLD); add(taper([[43.4, 12], [40, 6.8], [34.5, 4.2]], [1.6, 1.1, 0.05]), GOLD); for (const [x, y, u, v] of [[38, 19.5, 33, 24.5], [40, 21, 36.5, 27], [36.5, 16.5, 30, 19.6]]) add([[x - 1.6, y - 1.8], [u, v], [x + 1.6, y + 1.4]], GOLD);
  // hlava s čelistmi a zuby
  add([[36.5, 13.2], [40.5, 11.2], [44, 11.4], [46.4, 13.4], [49.4, 13.8], [51.2, 12.4], [53.2, 13.6], [54.2, 16], [53, 18], [51.8, 18], [51, 20.4], [50, 18], [47.6, 17.8], [46.8, 19.8], [45.8, 18], [44.2, 18.6], [46, 20.6], [48, 21.2], [48.8, 19.4], [49.8, 21.6], [51.8, 22.2], [51, 24.6], [47.6, 25.2], [42.4, 23.8], [37.6, 21.6]], 'currentColor');
  add(taper([[52.4, 17.6], [56.4, 20.4], [55, 25], [57.2, 28]], [0.75, 0.6, 0.45, 0.05]), GOLD); // vous
  return out;
})();
const poly = ({ pts, c }) => `<path d="M${pts.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join('L')}z" fill="${c}"/>`;

// Štír shora: klepeta nahoře, článkované tělo, osm nohou a ocas s bodcem stočený na stranu
const SCORPION = (() => {
  const C = 'currentColor', T = '#22b8ae', s = [], add = (pts, c) => s.push(poly({ pts, c })), side = (fn) => { for (const k of [-1, 1]) fn((x) => 28 + k * x); }, bead = (x, y, r, q, a, c) => s.push(`<ellipse cx="${x}" cy="${y}" rx="${r}" ry="${q}" transform="rotate(${a} ${x} ${y})" fill="${c}" stroke="#12171a" stroke-width="1.1"/>`);
  side((X) => {
    for (const [a, b, c] of [[[5, 26], [14, 21.5], [19, 26]], [[6, 30], [16, 28], [21.5, 34]], [[6, 34], [15.5, 35], [20, 42.5]], [[5, 38], [12.5, 41.5], [14.5, 50]]]) s.push(`<path d="M${X(a[0])} ${a[1]}L${X(b[0])} ${b[1]}L${X(c[0])} ${c[1]}" fill="none" stroke="${C}" stroke-width="2.7" stroke-linejoin="round" stroke-linecap="round"/>`);
    // rameno a klepeto se dvěma prsty
    s.push(`<path d="M${X(4)} 22L${X(12.5)} 19.5L${X(14.5)} 14" fill="none" stroke="${C}" stroke-width="4.2" stroke-linejoin="round" stroke-linecap="round"/>`);
    add([[14.5, 16.5], [19.5, 13.5], [21, 9], [19.5, 4.5], [15.5, 1.5], [16.8, 5.5], [15.6, 9], [13.4, 10.2], [12.2, 8], [12.6, 4], [9.2, 6.6], [8.2, 11], [10.4, 15]].map(([x, y]) => [X(x), y]), C);
  });
  // ocas: články od těla dolů, doprava a nahoru
  for (const [x, y, r, q, a] of [[29, 52.4, 3.9, 3.2, 8], [34, 56.6, 3.8, 3.2, 28], [40.6, 58.2, 3.8, 3.1, -4], [47, 56.4, 3.7, 3.1, -34], [51.6, 51.6, 3.6, 3, -64], [53.4, 45.4, 3.5, 3, -88]]) bead(x, y, r, q, a, C);
  add(taper([[53.6, 41], [53.4, 36], [50, 31.6], [44.4, 31.4]], [3.2, 4, 2.2, 0.1]), T);
  // tělo: hlavohruď a zužující se články
  for (const [y, r, q] of [[48, 4.6, 3.4], [43.4, 6.2, 3.6], [38.8, 7.2, 3.7], [34, 7.6, 3.8]]) bead(28, y, r, q, 0, C); add([[20.6, 30], [21, 23.5], [24, 19.4], [28, 18.4], [32, 19.4], [35, 23.5], [35.4, 30], [28, 32.4]], C);
  s.push(`<circle cx="25.6" cy="22.8" r="1.35" fill="#12171a"/><circle cx="30.4" cy="22.8" r="1.35" fill="#12171a"/><path d="M28 26v3.6M24.4 27.6l1 1.8M31.6 27.6l-1 1.8" stroke="${T}" stroke-width="1.5" stroke-linecap="round"/>`);
  return s.join('');
})();
const SHAPES = {
  // ostrá čtyřcípá hvězda z rovných hran; křídla začínají až vedle ní, takže z ní nic nezakrývají
  unie: `<path d="M32 4L37.6 25.4L48 32L37.6 38.6L32 62L26.4 38.6L16 32L26.4 25.4z" fill="currentColor"/><path d="M32 21L35.6 32L32 43.5L28.4 32z" fill="#12171a"/>
    <path d="M22.2 24.8L10.4 0.4C8.4 5.9 8.6 11.4 11.8 17.0L4.4 10.8C4.6 14.8 6.2 18.2 9.4 21.2L3.0 17.4C4.4 23.8 8.2 28.2 14.0 30.2C17.4 28.8 20.2 27.0 22.2 24.8z" fill="#f2f6fb"/><path d="M22.2 24.8L10.4 0.4C8.4 5.9 8.6 11.4 11.8 17.0L4.4 10.8C4.6 14.8 6.2 18.2 9.4 21.2L3.0 17.4C4.4 23.8 8.2 28.2 14.0 30.2C17.4 28.8 20.2 27.0 22.2 24.8z" transform="matrix(-1 0 0 1 64 0)" fill="#f2f6fb"/>`,
  dynastie: `<circle cx="32" cy="32" r="30" fill="none" stroke="${GOLD}" stroke-width="2.6"/>${DRAGON.map(poly).join('')}<circle cx="43.6" cy="15" r="1.25" fill="#12171a"/>`,
  duna: SCORPION,
  imperium: `<path d="M32 3l25 14v30L32 61 7 47V17z" fill="none" stroke="currentColor" stroke-width="4"/><path d="M14 23h36v7c-8 0-12 3-13 8l6 9H21l6-9c-1-4-4-6-9-6-2-3-4-5-4-9z" fill="currentColor"/><path d="M18 15h28v4H18z" fill="#8b9096"/>`,
};
export function emblem(f, cls = '') {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  s.setAttribute('viewBox', '0 0 64 64'); s.setAttribute('aria-hidden', 'true'); if (cls) s.setAttribute('class', cls);
  s.innerHTML = SHAPES[f]; return s; // pevné kresby výše, nikdy text od hráče
}
