// Stromy, keře, suché křoví a balvany. Větve jsou plochy s průhlednou texturou z textures.js (rostliny).
// Rostliny jsou jen ozdoba: jednotkám nepřekážejí. Vozidlo je porazí a na staveništi zmizí.
import * as THREE from 'three';
import { fogged, shared } from './warfog.js';
import { tex } from './textures.js';
import { EXT, HALF, LAND, CELL, WATER_Y, noise } from '../sim/map.js';

const cut = (v) => Math.min(1, Math.max(0, v)), { cos, sin, PI, hypot } = Math;
// Políčka textury rostlin 2 × 2: jehličí, listí, kůra, suché větvičky
const JEHLICI = [0, 0], LISTI = [0.5, 0], KURA = [0, 0.5], SUCHO = [0.5, 0.5];

class Plant { // trojúhelníky s vlastní barvou, normálou a místem v textuře
  constructor() { this.p = []; this.n = []; this.c = []; this.u = []; }
  v(p, n, c, cell, u, v) { const l = hypot(...n) || 1; this.p.push(...p); this.n.push(n[0] / l, n[1] / l, n[2] / l); this.c.push(...c); this.u.push(cell[0] + 0.012 + u * 0.476, cell[1] + 0.012 + v * 0.476); }
  // Plocha s větví: z bodu a do bodu b, šířka w, ohyb dolů
  card(a, b, w, side, n, c0, c1, cell, sag = 0) {
    const m = [0, 1, 2].map((i) => (a[i] + b[i]) / 2 + (i === 1 ? sag : 0)), row = (q, t, c) => [-1, 1].map((s) => [[q[0] + side[0] * w * s, q[1] + side[1] * w * s, q[2] + side[2] * w * s], (s + 1) / 2, t, c]);
    const cm = c0.map((d, i) => (d + c1[i]) / 2), R = [row(a, 0, c0), row(m, 0.5, cm), row(b, 1, c1)];
    for (let i = 0; i < 2; i++) for (const [r, s] of [[i, 0], [i, 1], [i + 1, 1], [i, 0], [i + 1, 1], [i + 1, 0]]) { const [p, u, t, c] = R[r][s]; this.v(p, n, c, cell, u, t); }
  }
  // Zužující se větev nebo kmen z bodu a do bodu b
  limb(a, b, r0, r1, c, seg = 5) {
    const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = hypot(...d) || 1, D = d.map((q) => q / l), X = Math.abs(D[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0], U = [D[1] * X[2] - D[2] * X[1], D[2] * X[0] - D[0] * X[2], D[0] * X[1] - D[1] * X[0]], ul = hypot(...U), A = U.map((q) => q / ul), B = [D[1] * A[2] - D[2] * A[1], D[2] * A[0] - D[0] * A[2], D[0] * A[1] - D[1] * A[0]];
    const at = (o, r, k) => { const t = (k / seg) * 2 * PI, n = [0, 1, 2].map((i) => A[i] * cos(t) + B[i] * sin(t)); return [[o[0] + n[0] * r, o[1] + n[1] * r, o[2] + n[2] * r], n]; };
    for (let i = 0; i < seg; i++) { const P = [at(a, r0, i), at(a, r0, i + 1), at(b, r1, i + 1), at(b, r1, i)], uv = [[i / seg, 0], [(i + 1) / seg, 0], [(i + 1) / seg, 1], [i / seg, 1]]; for (const k of [0, 1, 2, 0, 2, 3]) this.v(P[k][0], P[k][1], c, KURA, ...uv[k]); }
  }
  build() { const g = new THREE.BufferGeometry(); for (const [k, a, s] of [['position', this.p, 3], ['normal', this.n, 3], ['color', this.c, 3], ['uv', this.u, 2]]) g.setAttribute(k, new THREE.Float32BufferAttribute(a, s)); return g; }
}
const mul = (c, k) => c.map((q) => q * k);
// Jehličnan: patra převislých větví, uvnitř tmavší
function pine(seed, tone, H = 6.4) {
  const b = new Plant(), rnd = (i, k) => noise(i * 3.7 + 0.3, k * 5.1 + 0.7, seed), T = 9; b.limb([0, -0.2, 0], [0, H * 0.95, 0], 0.19, 0.03, [0.8, 0.7, 0.6]);
  for (let t = 0; t < T; t++) {
    const f = t / (T - 1), y = 0.95 + f ** 0.92 * (H - 1.75), R = 1.95 * (1 - f) ** 0.8 + 0.34, n = 8 - Math.round(f * 4);
    for (let i = 0; i < n; i++) { const a = ((i + (t % 2) * 0.5 + rnd(i, t) * 0.5) / n) * 2 * PI, r = R * (0.78 + 0.42 * rnd(i + 9, t)), x = cos(a), z = sin(a), c = tone * (0.75 + 0.5 * rnd(i, t + 20)), up = 0.42 + f * 0.5; b.card([0, y + up, 0], [x * r, y - r * 0.2, z * r], r * 0.44, [-z, 0, x], [x * 0.9, 0.75, z * 0.9], [0.34 * c, 0.36 * c, 0.34 * c], [1.15 * c, 1.15 * c, 1.0 * c], JEHLICI, 0.14); }
  }
  for (const a of [0.3, 1.87]) b.card([0, H - 1.0, 0], [0, H + 0.28, 0], 0.3, [cos(a), 0, sin(a)], [0.2, 1, 0.1], mul([1, 1, 0.9], tone * 0.7), mul([1.1, 1.1, 0.95], tone), JEHLICI);
  return b.build();
}
// Listnáč: kmen, pár větví a koruna z trsů listí; normály míří od středu koruny, takže je měkce stínovaná
function leafy(seed, tint, H = 4.6) {
  const b = new Plant(), rnd = (i) => noise(i * 2.9 + 0.4, seed * 3.3, 11), bark = [0.85, 0.75, 0.64], C = [[0, H * 0.72, 0, 1.5]]; b.limb([0, -0.2, 0], [0.12, H * 0.5, 0.05], 0.2, 0.13, bark, 6);
  for (let i = 0; i < 4; i++) { const a = i * 1.57 + rnd(i) * 1.2, e = [cos(a) * 1.05, H * (0.55 + 0.16 * rnd(i + 5)), sin(a) * 1.05]; b.limb([0.1, H * 0.42, 0.04], e, 0.1, 0.04, bark, 4); C.push([...e, 1.0 + 0.3 * rnd(i + 8)]); }
  let k = 0; for (const [cx, cy, cz, r] of C) for (let i = 0; i < 9; i++) {
    const a = k * 2.4, h = 1 - (2 * (i + 0.5)) / 9, q = Math.sqrt(1 - h * h); k++; const n = [cos(a) * q, h * 0.8 + 0.25, sin(a) * q], o = [cx + n[0] * r * 0.62, cy + n[1] * r * 0.55, cz + n[2] * r * 0.62], w = r * 0.72, s = [-sin(a), 0.3 * (rnd(k) - 0.5), cos(a)], d = [n[1] * s[2] - n[2] * s[1], n[2] * s[0] - n[0] * s[2], n[0] * s[1] - n[1] * s[0]];
    const lit = cut(0.42 + 0.4 * n[1] + (o[1] - H * 0.6) * 0.16) * (0.8 + 0.4 * rnd(k + 30)), c = tint.map((t) => t * (0.35 + lit)); b.card([o[0] - d[0] * w, o[1] - d[1] * w, o[2] - d[2] * w], [o[0] + d[0] * w, o[1] + d[1] * w, o[2] + d[2] * w], w, s, [o[0] * 0.7, o[1] - H * 0.42, o[2] * 0.7], c, c, LISTI);
  }
  return b.build();
}
// Uschlý strom: holé větve, které se dál větví
function dead(seed, H = 4.2) {
  const b = new Plant(), rnd = (i) => noise(i * 4.3 + 0.2, seed * 2.7 + 0.6, 23), bark = [1.25, 1.12, 0.98]; let k = 0;
  const grow = (a, dir, l, r, d) => {
    const e = [a[0] + dir[0] * l, a[1] + dir[1] * l, a[2] + dir[2] * l]; b.limb(a, e, r, r * (d ? 0.62 : 0.3), bark, d > 1 ? 6 : d ? 4 : 3); if (!d) return;
    for (let i = 0, n = d > 1 ? 4 : 3; i < n; i++) { const t = k++ * 2.4 + seed, s = 0.55 + 0.45 * rnd(k), q = [dir[0] * 0.75 + cos(t) * s, dir[1] * 0.75 + 0.18, dir[2] * 0.75 + sin(t) * s], m = hypot(...q), f = i ? 0.55 + 0.4 * rnd(k + 40) : 1; grow([a[0] + dir[0] * l * f, a[1] + dir[1] * l * f, a[2] + dir[2] * l * f], q.map((v) => v / m), l * (0.55 + 0.25 * rnd(k + 9)), r * 0.5, d - 1); }
  };
  grow([0, -0.2, 0], [0.12 * (rnd(1) - 0.5), 1, 0.2 * (rnd(2) - 0.5)], H * 0.46, 0.2, 2); return b.build();
}
// Keř: trs svislých ploch dokola
function bush(cell, seed, c0, c1, R, H, n = 7) {
  const b = new Plant(); for (let i = 0; i < n; i++) { const a = i * 2.4 + seed, t = i / n, x = cos(a), z = sin(a), o = 0.12 + t * R * 0.4, h = H * (0.75 + 0.4 * noise(i * 2.1, seed, 6)), k = 0.8 + 0.4 * noise(i * 3.3, seed, 7); b.card([x * o * 0.5, -0.06, z * o * 0.5], [x * (o + R * 0.45), h, z * (o + R * 0.45)], R * 0.62, [-z, 0, x], [x * 0.7, 1, z * 0.7], mul(c0, k), mul(c1, k), cell, h * 0.12); } return b.build();
}
// Trs suché trávy: úzká stébla
function tuft(seed) {
  const b = new Plant(), c = [1.5, 1.28, 0.86]; for (let i = 0; i < 16; i++) { const a = i * 2.4 + seed, l = 0.45 + 0.5 * noise(i * 1.7, seed, 4), x = cos(a), z = sin(a), o = 0.05 + (i % 4) * 0.05, w = 0.022; const P = [[x * o - z * w, 0, z * o + x * w], [x * o + z * w, 0, z * o - x * w], [x * (o + l * 0.55), l, z * (o + l * 0.55)]]; P.forEach((p, k) => b.v(p, [x * 0.4, 1, z * 0.4], mul(c, k > 1 ? 1.25 : 0.6), KURA, 0.5 + k * 0.05, k / 2)); } return b.build();
}
export function stoneGeo(seed, detail = 2) {
  const g = new THREE.IcosahedronGeometry(1, detail), a = g.attributes.position, uv = new Float32Array(a.count * 2); const pl = Array.from({ length: 9 }, (_, i) => new THREE.Vector3(noise(i * 5.1, seed, 1) - 0.5, noise(i * 3.3, seed, 2) - 0.4, noise(i * 7.7, seed, 3) - 0.5).normalize()), v = new THREE.Vector3();
  for (let i = 0; i < a.count; i++) { v.fromBufferAttribute(a, i).normalize(); let k = 1.05; for (const n of pl) { const d = v.dot(n); if (d > 0.1) k = Math.min(k, 0.72 / d); } k *= 0.95 + 0.12 * noise(v.x * 4 + seed, v.z * 4 + v.y * 3, 8); a.setXYZ(i, v.x * k * 1.25, v.y * k * 0.85, v.z * k); }
  g.computeVertexNormals(); const n = g.attributes.normal; for (let i = 0; i < a.count; i++) { const x = Math.abs(n.getX(i)), y = Math.abs(n.getY(i)), z = Math.abs(n.getZ(i)), P = [a.getX(i), a.getY(i), a.getZ(i)]; uv.set(y > x && y > z ? [P[0], P[2]] : x > z ? [P[2], P[1]] : [P[0], P[1]], i * 2); }
  for (let i = 0; i < uv.length; i++) uv[i] *= 0.28; g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); return g;
}

// base = velikost, fell = strom se porazí, squash = keř se jen zašlape
const kinds = () => ({
  pine: { geo: [pine(1, 1), pine(9, 0.8, 5.6), pine(5, 0.9, 7)], base: 0.95, fell: true }, leaf: { geo: [leafy(2, [0.62, 0.64, 0.5]), leafy(7, [0.78, 0.66, 0.42], 5)], base: 1, fell: true },
  dead: { geo: [dead(1), dead(4, 5), dead(8, 3.4)], base: 1, fell: true }, bush: { geo: [bush(LISTI, 1, [0.45, 0.5, 0.4], [1.05, 1.1, 0.8], 0.85, 0.95), bush(LISTI, 6, [0.4, 0.42, 0.32], [1.15, 1.05, 0.65], 0.7, 0.75)], base: 1 },
  dry: { geo: [bush(SUCHO, 2, [0.75, 0.7, 0.62], [1.35, 1.2, 1], 0.95, 0.95, 8), bush(SUCHO, 5, [0.8, 0.7, 0.55], [1.5, 1.25, 0.9], 0.75, 0.7, 7)], base: 1 }, tuft: { geo: [tuft(1), tuft(3)], base: 1, thin: true },
  stone: { geo: [stoneGeo(1), stoneGeo(5), stoneGeo(12)], base: 0.85, rock: true }, pebble: { geo: [stoneGeo(4, 1)], base: 0.85, rock: true },
});

// Kde co roste: spots[druh] = [x, y, z, velikost]
function plan(map) {
  const spots = { pine: [], leaf: [], dead: [], bush: [], dry: [], tuft: [], stone: [], pebble: [] }; let n = 1; const rnd = () => noise(n++ * 7.31 + 0.5, n * 3.17 + 0.5, 77), even = () => { const v = sin(n++ * 127.1) * 43758.5453; return v - Math.floor(v); };
  const { shore, grass, tops, deck, VN } = map, lx = LAND.x + 4, lz = LAND.z + 4, count = Math.round(4 * lx * lz * 0.06878), clear = [...map.wells.map((o) => [o, 9]), ...map.deposits.map((o) => [o, 12]), ...map.starts.map((o) => [o, 30])];
  for (let i = 0; i < count; i++) {
    const x = (rnd() * 2 - 1) * lx, z = (rnd() * 2 - 1) * lz, h = map.heightAt(x, z); if (h < WATER_Y + 0.7 || map.wells.some((o) => hypot(x - o.x, z - o.z) < 5)) continue;
    const out = shore(x, z) > -9, cell = map.cellOf(x, z), solid = cell >= 0 && map.blocked[cell], wood = noise(x * 0.06, z * 0.06, 41), free = map.starts.every((s) => hypot(x - s.x, z - s.z) > 28);
    if (deck?.[cell]) continue;
    if (grass) { // mapa OG: na písku uschlé stromy a suché křoví, na trávě živé
      const g = Math.round((z + EXT) / CELL) * VN + Math.round((x + EXT) / CELL), open = !solid && clear.every(([o, r]) => hypot(x - o.x, z - o.z) > r) && road(map, x, z) > 7 && !(tops[g] > 0.05 && tops[g] < 0.95), q = even(), s = 0.75 + 0.5 * even();
      if (solid && h > 1.5) { if (q > 0.35) spots.stone.push([x, h, z, 1.3 * (q > 0.9 ? 1.5 : 1)]); else if (q < 0.05) spots.dead.push([x, h, z, 0.75]); continue; }
      if (grass[g] < 0.5) {
        if (!open) { if (!solid && q > 0.93) spots.pebble.push([x, h, z, 0.24]); else if (!solid && q > 0.84 && map.starts.every((o) => hypot(x - o.x, z - o.z) > 11) && road(map, x, z) > 5) spots.tuft.push([x, h, z, s]); continue; }
        if (q > 0.978) spots.dead.push([x, h, z, s]); else if (q > 0.93) spots.dry.push([x, h, z, s]); else if (q > 0.8 && wood > 0.42) spots.tuft.push([x, h, z, s * 1.2]); else if (q > 0.74) spots.pebble.push([x, h, z, 0.24]); else if (q > 0.732) spots.stone.push([x, h, z, 0.75 * s]);
      } else if (open && !out) {
        if (wood > 0.55 && q > 0.85) spots[noise(x * 0.04, z * 0.04, 43) > 0.5 ? 'pine' : 'leaf'].push([x, h, z, s]); else if (q > 0.985) spots[q > 0.992 ? 'pine' : 'leaf'].push([x, h, z, s]); else if (wood > 0.4 && q > 0.74 && q < 0.84) spots.bush.push([x, h, z, s]); else if (q < 0.04) spots.pebble.push([x, h, z, 0.22]); else if (q < 0.047) spots.stone.push([x, h, z, 0.6]);
      } else if (!solid && q > 0.9) spots.bush.push([x, h, z, 0.6]);
      continue;
    }
    if (out) { if (solid && rnd() > 0.6) spots.stone.push([x, h, z, 0.8]); else if (rnd() > 0.7) spots[rnd() > 0.5 ? 'bush' : 'pebble'].push([x, h, z, rnd() > 0.5 ? 0.7 : 0.25]); }
    else if (solid && h > 3.5 && rnd() > (map.lush ? 0.5 + cut((h - 9) / 16) * 0.45 : 0.45)) spots.pine.push([x, h, z, 0.78]);
    else if (solid && rnd() > 0.45) spots.stone.push([x, h, z, 1.5]);
    else if (map.lush && !solid && free && wood > 0.64 && clear.every(([o, r]) => hypot(x - o.x, z - o.z) > r) && even() > 0.72) spots[noise(x * 0.04, z * 0.04, 43) > 0.5 ? 'pine' : 'leaf'].push([x, h, z, 0.9]); // hájky
    else if (!solid && wood > 0.54 && rnd() > 0.66 && free) spots.bush.push([x, h, z, 1]);
    else if (!solid && rnd() > 0.88) spots.pebble.push([x, h, z, 0.22]);
  }
  return spots;
}
// Vzdálenost od osy nejbližší cesty (cesty má jen mapa OG)
export const road = (map, x, z) => { let d = 99; for (const l of map.roads || []) for (let i = 1; i < l.length; i++) { const [ax, az] = l[i - 1], bx = l[i][0] - ax, bz = l[i][1] - az, t = cut(((x - ax) * bx + (z - az) * bz) / (bx * bx + bz * bz)); d = Math.min(d, hypot(x - ax - bx * t, z - az - bz * t)); } return d; };

const G = 6, key = (x, z) => Math.floor((x + HALF) / G) * 1000 + Math.floor((z + HALF) / G);
export class Plants {
  constructor(group, map) {
    this.grid = new Map(); this.moving = new Set(); this.touched = new Set(); this.M = new THREE.Matrix4(); this.R = new THREE.Matrix4(); this.q = new THREE.Quaternion(); this.e = new THREE.Euler(); this.ax = new THREE.Vector3(); this.s = new THREE.Vector3(); this.p = new THREE.Vector3(); let n = 1; const rnd = () => noise(n++ * 5.93 + 0.5, n * 2.71 + 0.5, 78);
    const green = new THREE.MeshLambertMaterial({ vertexColors: true, map: tex.rostliny, side: THREE.DoubleSide, alphaTest: 0.42, alphaToCoverage: true });
    green.onBeforeCompile = (s) => { Object.assign(s.uniforms, shared); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime;').replace('#include <begin_vertex>', `#include <begin_vertex>\nfloat wp=instanceMatrix[3].x*.3+instanceMatrix[3].z*.21; transformed.xz+=vec2(sin(uTime*1.3+wp),cos(uTime*1.1+wp)*.6)*position.y*position.y*.0045;`); s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', 'vec3 normal=normalize(vNormal); vec3 nonPerturbedNormal=normal;'); };
    const rock = new THREE.MeshStandardMaterial({ map: tex.skala, normalMap: tex.nSkala, roughness: 0.95, envMapIntensity: 0.5, color: '#d8cdbb' }); fogged(green); fogged(rock);
    // Rozdělení na dlaždice, aby se kreslilo jen to, co je v záběru
    const TILE = 110, K = kinds(), spots = plan(map);
    for (const k in K) {
      const D = K[k], tiles = {}; spots[k].forEach((s, i) => { (tiles[`${Math.floor(s[0] / TILE)},${Math.floor(s[2] / TILE)},${i % D.geo.length}`] ||= []).push(s); });
      for (const t in tiles) {
        const L = tiles[t], im = new THREE.InstancedMesh(D.geo[+t.split(',')[2]], D.rock ? rock : green, L.length);
        L.forEach(([x, y, z, z0], i) => {
          const s = D.base * z0 * (0.75 + rnd() * 0.55), o = { im, i, x, z, y: y - 0.1 * s, s, tall: 0.88 + rnd() * 0.3, h: rnd() * 6.3, tx: D.rock ? rnd() * 0.6 : (rnd() - 0.5) * 0.1, tz: D.rock ? rnd() * 0.5 : (rnd() - 0.5) * 0.1, fell: D.fell, down: 0, gone: false };
          this.place(o); if (!D.rock || z0 < 1) { const c = key(x, z); if (!this.grid.has(c)) this.grid.set(c, []); this.grid.get(c).push(o); } o.rock = D.rock;
        });
        im.castShadow = !D.thin && k !== 'pebble'; im.receiveShadow = true; im.computeBoundingSphere(); im.boundingSphere.radius += 4; group.add(im);
      }
    }
  }
  // Poskládá polohu: natočení, velikost a případný pád ve směru dir
  place(o) {
    const { M } = this, k = o.gone ? 0.0001 : 1; let tall = o.tall; if (o.down && !o.fell) tall *= 1 - 0.75 * o.down; this.s.set(o.s * k, o.s * tall * k, o.s * k); M.compose(this.p.set(0, 0, 0), this.q.setFromEuler(this.e.set(o.tx, o.h, o.tz)), this.s);
    if (o.down && o.fell) M.premultiply(this.R.makeRotationAxis(this.ax.set(cos(o.dir), 0, -sin(o.dir)), o.down * 1.5)); M.setPosition(o.x, o.y + (o.down && o.fell ? 0.15 * o.down : 0), o.z); o.im.setMatrixAt(o.i, M); o.im.instanceMatrix.needsUpdate = true;
  }
  near(x, z, r, fn) { const c = Math.ceil(r / G); for (let a = -c; a <= c; a++) for (let b = -c; b <= c; b++) for (const o of this.grid.get(key(x + a * G, z + b * G)) || []) if (!o.gone && hypot(o.x - x, o.z - z) < r) fn(o); }
  // Na staveništi nic neroste
  clear(list) { for (const b of list) this.near(b.x, b.z, b.def.radius + 1.6, (o) => { o.gone = true; this.touched.add(o); this.moving.delete(o); this.place(o); }); }
  // Vozidla lámou stromy a zašlapávají keře
  update(units, dt) {
    for (const u of units) if (u.speed > 0.8 && u.view?.vis && !u.def.air && !u.def.walk && !u.def.sea) this.near(u.x, u.z, u.def.radius * 0.85 + 0.35, (o) => { if (!o.down && !o.rock) { o.down = 0.001; o.v = 0; o.dir = u.h; this.touched.add(o); this.moving.add(o); } });
    for (const o of this.moving) { o.v += dt * 3.4; o.down = Math.min(1, o.down + o.v * dt); this.place(o); if (o.down >= 1) this.moving.delete(o); }
  }
  // Nová bitva: všechno zase stojí
  reset() { for (const o of this.touched) { o.gone = false; o.down = 0; this.place(o); } this.touched.clear(); this.moving.clear(); }
}
