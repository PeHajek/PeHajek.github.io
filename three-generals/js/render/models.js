// Modely jednotek skládané v kódu. Každý má 4 úrovně detailů (0 = nejvíc).
// Barevné plochy hráče jsou označené atributem aTeam a obarví se až při kreslení.
import * as THREE from 'three';
import { tex } from './textures.js';
import { shared } from './warfog.js';

const TEAM = 'team';
// Povrchy podle barvy: [drsnost, kovovost, vlastní světlo]
const SURFACE = {}; const surf = (v, ...c) => c.forEach((k) => (SURFACE[k] = v));
surf([0.4, 0, 0.75], '#7fdcff', '#ffcf5a', '#58e0d6', '#5fd0ff', '#fff3c4'); surf([0.4, 0, 2.2], '#ff3b30', '#ff5a3c'); surf([0.4, 0, 1.3], '#5dffa0'); surf([0.15, 0.3, 0.1], '#5fd6e8');
surf([0.07, 0.75, 0], '#1d2a30', '#58d8cf'); surf([0.92, 0, 0], '#23262a', '#2a2521', '#1c1d1f'); surf([0.36, 0.8, 0], '#9fb0c2', '#7b7f86', '#55585e', '#aab6c4', '#a9b7c6', '#8d9196', '#2c3034'); surf([0.3, 0.9, 0], '#d9a934'); surf([0.5, 0.5, 0], '#39434f', '#1d211f', '#1b1c1f', '#26282c', '#303237', '#7a5426');
// Záporná kovovost = maskování, skvrny dokreslí grafická karta: -1 poušť (Duna), -2 šedé (Unie), -3 lesní (Dynastie), -4 tmavé (Impérium)
surf([0.7, -1, 0], '#b89a66', '#a88a58', '#b8915c'); surf([0.6, -2, 0], '#99a2a2'); surf([0.66, -3, 0], '#55643f'); surf([0.5, -4, 0], '#4b4e54');
const PAINT = [0.52, 0.12, 0], TEAMS = [0.4, 0.08, 0];

let DETAIL = 1; // 0 = zkosené hrany a oblejší válce, 0.5 = detaily bez zkosení (střední vzdálenost), 1 = hrubé tvary
let LEVEL = 0; export const level = () => LEVEL; // 0 zblízka až 3 z velké dálky
export const setDetail = (d, l = 0) => { DETAIL = d; LEVEL = l; };
// Konvexní kvádr se zkosenými hranami: 6 stěn, 12 hran, 8 rohů
const FACES = [], EDGES = [];
for (let a = 0; a < 3; a++) for (const s of [-1, 1]) { const u = (a + 1) % 3, v = (a + 2) % 3, c = (i, j) => { const k = [0, 0, 0]; k[a] = s; k[u] = i; k[v] = j; return [k, a]; }; FACES.push([c(-1, -1), c(1, -1), c(1, 1), c(-1, 1)]); }
for (let a = 0; a < 3; a++) { const u = (a + 1) % 3, v = (a + 2) % 3; for (const i of [-1, 1]) for (const j of [-1, 1]) { const c = (t, f) => { const k = [0, 0, 0]; k[a] = t; k[u] = i; k[v] = j; return [k, f]; }; EDGES.push([c(-1, u), c(1, u), c(1, v), c(-1, v)]); } }
const CORNERS = []; for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) CORNERS.push([[[x, y, z], 0], [[x, y, z], 1], [[x, y, z], 2]]);

const A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3(), Nn = new THREE.Vector3(), ID = new THREE.Matrix4();
export class Builder {
  constructor(uv = 1 / 3.2) { this.soft = uv === 1 / 3.2; // jednotky mají hladké hrany, budovy ostré
    this.pos = []; this.nor = []; this.col = []; this.team = []; this.mat3 = []; this.uv = []; this.rg = []; this.uvS = uv; this.y0 = 0; this.rig = [0, 0, 0, 0]; }
  tri(p, n, color, edge = 0) {
    const t = color === TEAM, c = new THREE.Color(t ? '#ffffff' : color), k = edge && !this.soft ? 1.3 : 1, m = SURFACE[color] || (t ? TEAMS : PAINT), ax = Math.abs(n[0].x + n[1].x + n[2].x), ay = Math.abs(n[0].y + n[1].y + n[2].y), az = Math.abs(n[0].z + n[1].z + n[2].z), S = this.uvS;
    for (let i = 0; i < 3; i++) { const q = p[i]; this.pos.push(q.x, q.y, q.z); this.nor.push(n[i].x, n[i].y, n[i].z); this.col.push(c.r * k + (k - 1) * 0.06, c.g * k + (k - 1) * 0.06, c.b * k + (k - 1) * 0.06); this.team.push(t ? 1 : 0); this.mat3.push(m[0], Math.min(1, m[1] + edge * 0.15), m[2], this.y0); this.rg.push(...this.rig); if (ay >= ax && ay >= az) this.uv.push(q.x * S, q.z * S); else if (ax > az) this.uv.push(q.z * S, q.y * S); else this.uv.push(q.x * S, q.y * S); }
  }
  // Vyhladí stínování všeho, co postaví fn: normály sousedních ploch se spojí, když svírají menší úhel než crease (stupně).
  smooth(crease, fn) {
    const s = this.pos.length / 9; fn(); const e = this.pos.length / 9, p = this.pos, lim = Math.cos((crease * Math.PI) / 180), N = [], at = new Map(), k = (q) => Math.round((p[q] + 30) * 2000) * 1.44e10 + Math.round((p[q + 1] + 30) * 2000) * 1.2e5 + Math.round((p[q + 2] + 30) * 2000);
    for (let i = s; i < e; i++) { const o = i * 9, ax = p[o + 3] - p[o], ay = p[o + 4] - p[o + 1], az = p[o + 5] - p[o + 2], bx = p[o + 6] - p[o], by = p[o + 7] - p[o + 1], bz = p[o + 8] - p[o + 2], x = ay * bz - az * by, y = az * bx - ax * bz, z = ax * by - ay * bx, l = Math.hypot(x, y, z) || 1; N.push([x / l, y / l, z / l, l]); for (let c = 0; c < 3; c++) { const q = k(o + c * 3), a = at.get(q); if (a) a.push(i - s); else at.set(q, [i - s]); } }
    for (let i = s; i < e; i++) { const n = N[i - s]; for (let c = 0; c < 3; c++) { const o = i * 9 + c * 3; let x = 0, y = 0, z = 0; for (const j of at.get(k(o))) { const m = N[j]; if (m[0] * n[0] + m[1] * n[1] + m[2] * n[2] >= lim) { x += m[0] * m[3]; y += m[1] * m[3]; z += m[2] * m[3]; } } const l = Math.hypot(x, y, z) || 1; this.nor[o] = x / l; this.nor[o + 1] = y / l; this.nor[o + 2] = z / l; } }
    return this;
  }
  add(geo, color, m = ID) {
    const g = geo.index ? geo.toNonIndexed() : geo; g.applyMatrix4(m); const p = g.attributes.position, n = g.attributes.normal;
    for (let i = 0; i < p.count; i += 3) this.tri([0, 1, 2].map((k) => new THREE.Vector3().fromBufferAttribute(p, i + k)), [0, 1, 2].map((k) => new THREE.Vector3().fromBufferAttribute(n, i + k)), color);
    return this;
  }
  // Kvádr; o.tx/o.tz = zúžení horní stěny, o.sz = posun horní stěny dopředu
  box(w, h, d, x, y, z, color, o = {}) {
    if (this.soft && DETAIL === 0 && !o.flat && !this.busy) { this.busy = true; this.smooth(50, () => this.box(w, h, d, x, y, z, color, o)); this.busy = false; return this; }
    const D = [w, h, d], lo = Math.min(w, h, d), b = DETAIL === 0 && !o.flat ? Math.min(o.b ?? (this.soft ? 0.12 : 0.09), lo * (this.soft ? 0.3 : 0.22)) : 0, M = this.mat(x, y, z, o);
    const P = ([k, f]) => { const q = k.map((s, a) => s * (D[a] / 2 - (a === f ? 0 : b))), t = q[1] / h + 0.5; return new THREE.Vector3(q[0] * (1 + ((o.tx ?? 1) - 1) * t), q[1], q[2] * (1 + ((o.tz ?? 1) - 1) * t) + (o.sz ?? 0) * t).applyMatrix4(M); };
    const mid = new THREE.Vector3(0, 0, (o.sz ?? 0) / 2).applyMatrix4(M), poly = (L, e) => { const v = L.map(P); Nn.crossVectors(A.subVectors(v[1], v[0]), B.subVectors(v[2], v[0])).normalize(); C.set(0, 0, 0); for (const q of v) C.add(q); C.divideScalar(v.length).sub(mid); if (Nn.dot(C) < 0) { v.reverse(); Nn.negate(); } const n = Nn.clone(); for (let i = 2; i < v.length; i++) this.tri([v[0], v[i - 1], v[i]], [n, n, n], color, e); };
    for (const f of FACES) poly(f, 0); if (b) { for (const f of EDGES) poly(f, 1); for (const f of CORNERS) poly(f, 1); } return this;
  }
  // Válec; osa podle o.axis ('x', 'y', 'z')
  cyl(r0, r1, len, seg, x, y, z, color, o = {}) {
    const g = new THREE.CylinderGeometry(r1, r0, len, DETAIL === 0 && seg >= 7 ? Math.min(28, Math.round(seg * 1.7)) : seg);
    if (o.axis === 'x') g.rotateZ(Math.PI / 2); if (o.axis === 'z') g.rotateX(Math.PI / 2); return this.add(g, color, this.mat(x, y, z, o));
  }
  ball(r, x, y, z, color, o = {}) { return this.add(new THREE.SphereGeometry(r, DETAIL ? 8 : 14, DETAIL ? 5 : 9, 0, 6.2832, 0, o.half ? 1.5708 : 3.1416).scale(o.x ?? 1, o.y ?? 1, o.z ?? 1), color, this.mat(x, y, z, o)); }
  mat(x, y, z, o) { return new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(o.rx || 0, o.ry || 0, o.rz || 0)), new THREE.Vector3(1, 1, 1)); }
  // Pohyblivá část: 1 = noha, 2 = kolo, 3 = otáčení kolem svislé osy, 4 a 5 = článek pásu, 7 = lodní šroub, 8 = vlajka
  moving(rig, fn) { const old = this.rig; this.rig = rig; fn(); this.rig = old; return this; }
  // y0 = výška nad zemí (kvůli blátu), pro letadla velké číslo
  build(y0 = 0) {
    for (let i = 3; i < this.mat3.length; i += 4) this.mat3[i] = y0;
    const g = new THREE.BufferGeometry(); for (const [k, a, n] of [['position', this.pos, 3], ['normal', this.nor, 3], ['color', this.col, 3], ['uv', this.uv, 2], ['aTeam', this.team, 1], ['aMat', this.mat3, 4], ['aRig', this.rg, 4]]) g.setAttribute(k, new THREE.Float32BufferAttribute(a, n));
    g.computeBoundingSphere(); return g;
  }
}
const both = (fn) => { fn(-1); fn(1); };

// ---- Společné drobnosti ----
export const F = { flat: 1 };
export const detail = () => DETAIL;
export const hatch = (b, x, y, z, r = 0.3, c = '#55585e') => { if (DETAIL) { b.cyl(r, r * 0.8, 0.11, 6, x, y + 0.055, z, c); return; } b.cyl(r, r, 0.07, 9, x, y + 0.03, z, c); b.cyl(r * 0.8, r * 0.7, 0.07, 9, x, y + 0.09, z, '#39434f'); b.box(r * 0.7, 0.05, 0.05, x, y + 0.15, z, '#8d9196', F); };
export const lamp = (b, x, y, z, r = 0.1) => { if (DETAIL) { b.box(r * 2, r * 2, 0.08, x, y, z + 0.05, '#fff3c4', F); return; } b.cyl(r * 1.25, r * 1.25, 0.12, 7, x, y, z, '#26282c', { axis: 'z' }); b.cyl(r, r, 0.03, 7, x, y, z + 0.07, '#fff3c4', { axis: 'z' }); };
export const grille = (b, x, y, z, w, d, n = 5) => { if (DETAIL) { b.box(w, 0.08, d, x, y, z, '#1c1d1f', F); return; } b.box(w, 0.05, d, x, y, z, '#1c1d1f', F); for (let i = 0; i < n; i++) b.box(w * 0.94, 0.05, (d / n) * 0.42, x, y + 0.045, z + ((i + 0.5) / n - 0.5) * d, '#55585e', { flat: 1, rx: 0.35 }); };
export const antenna = (b, x, y, z, h = 1.6) => { if (DETAIL) return; b.cyl(0.05, 0.04, 0.16, 5, x, y + 0.08, z, '#26282c'); b.cyl(0.018, 0.008, h, 4, x, y + h / 2, z, '#26282c'); };
export const roll = (b, x, y, z, len, c = '#6d6650') => { b.cyl(0.13, 0.13, len, 7, x, y, z, c, { axis: 'x' }); both((s) => b.cyl(0.136, 0.136, 0.05, 7, x + s * len * 0.28, y, z, '#39352c', { axis: 'x' })); };
export const cans = (b, x, y, z, n = 2, c = '#5b6148') => { for (let i = 0; i < n; i++) b.box(0.2, 0.32, 0.12, x + i * 0.23, y, z, c); };
export function tracks(b, lod, { x, w, h, len, y = 0, color = '#23262a', wheel = '#4a4f55', wheels = 5, fender }) {
  both((s) => {
    const X = s * x; if (lod || DETAIL) { b.box(w, h * 0.55, len * 0.98, X, y + h * 0.275, 0, color, { tz: 1.04 }); b.box(w, h * 0.45, len * 1.02, X, y + h * 0.775, 0, color, { tz: 0.88 }); if (!lod) { for (let i = 0; i < wheels; i++) b.cyl(h * 0.3, h * 0.24, 0.06, 7, X + s * w * 0.51, y + h * 0.36, ((i + 0.5) / wheels - 0.5) * (len - h) * 1.02, wheel, { axis: 'x', rz: s > 0 ? 0 : Math.PI }); if (fender) b.box(w * 1.12, 0.07, len * 0.94, X, y + h + 0.05, -0.02, fender); } return; }
    const r = h / 2 - 0.05, L = len - h, per = 2 * L + 6.2832 * r, n = Math.round(per / 0.27), sp = per / n, cy = y + h / 2, arc = Math.PI * r; b.box(w * 0.45, h * 0.62, L, X - s * w * 0.12, cy, 0, '#1c1d1f', F);
    for (let i = 0; i < n; i++) {
      let d = i * sp, Y, Z, a, rig; if (d < L) { Y = cy + r; Z = -L / 2 + d; a = 0; rig = [4 + sp, 1, 0, 0]; } else if ((d -= L) < arc) { a = d / r; Y = cy + Math.cos(a) * r; Z = L / 2 + Math.sin(a) * r; rig = [5 + sp, cy, L / 2, 1 / r]; } else if ((d -= arc) < L) { Y = cy - r; Z = L / 2 - d; a = Math.PI; rig = [4 + sp, -1, 0, 0]; } else { d -= L; a = Math.PI + d / r; Y = cy + Math.cos(a) * r; Z = -L / 2 + Math.sin(a) * r; rig = [5 + sp, cy, -L / 2, 1 / r]; }
      b.moving(rig, () => { b.box(w, 0.07, sp * 0.82, X, Y, Z, '#303237', { rx: a, flat: 1 }); b.box(w * 0.86, 0.06, sp * 0.24, X, Y + Math.cos(a) * 0.05, Z + Math.sin(a) * 0.05, '#55585e', { rx: a, flat: 1 }); });
    }
    const R = Math.min(r * 0.78, (L / wheels) * 0.56), wx = X + s * w * 0.2;
    for (let i = 0; i < wheels; i++) { const z = ((i + 0.5) / wheels - 0.5) * L * 1.02, wy = cy - r + R + 0.05; b.moving([2, wy, z, 1 / R], () => { b.cyl(R, R, w * 0.5, 9, wx, wy, z, '#26282c', { axis: 'x' }); b.cyl(R * 0.72, R * 0.6, 0.05, 9, wx + s * w * 0.26, wy, z, wheel, { axis: 'x', rz: s > 0 ? 0 : Math.PI }); for (let q = 0; q < 4; q++) b.box(0.05, R * 0.2, R * 0.2, wx + s * (w * 0.27 + 0.02), wy + Math.cos(q * 1.57) * R * 0.42, z + Math.sin(q * 1.57) * R * 0.42, '#1c1d1f', F); }); }
    for (const q of [-1, 1]) b.moving([2, cy, (q * L) / 2, 1 / r], () => { b.cyl(r * 0.8, r * 0.8, w * 0.42, 8, wx, cy, (q * L) / 2, wheel, { axis: 'x' }); for (let t = 0; t < 6; t++) b.box(0.06, r * 0.5, 0.09, wx + s * w * 0.22, cy + Math.cos(t * 1.047) * r * 0.45, (q * L) / 2 + Math.sin(t * 1.047) * r * 0.45, '#1c1d1f', { rx: t * 1.047, flat: 1 }); });
    if (fender) { b.box(w * 1.12, 0.07, len * 0.94, X, y + h + 0.05, -0.02, fender); both((q) => b.box(w * 1.12, 0.06, 0.4, X, y + h - 0.05, q * len * 0.49, fender, { rx: q * 0.5 })); }
  });
}

// Seznam modelů; plní ho tanks.js, cars.js, air.js, infantry.js, ships.js a subs.js
export const MODELS = {};
// Barvy frakcí
export const LOOK = {
  unie: { body: '#99a2a2', dark: '#39434f', metal: '#8d9196', glow: '#7fdcff', skin: '#c9a07c' },
  dynastie: { body: '#55643f', dark: '#1d211f', metal: '#d9a934', glow: '#ffcf5a', skin: '#d9b48a' },
  duna: { body: '#b8915c', dark: '#2a2521', metal: '#7a5426', glow: '#58e0d6', skin: '#b98a5c' },
  imperium: { body: '#4b4e54', dark: '#1b1c1f', metal: '#7b7f86', glow: '#ff3b30', skin: '#303237' },
};

// Příprava modelů dopředu ve volných chvílích, aby první výskyt jednotky nezadrhl hru
const ready = new Map(), idle = (fn) => (window.requestIdleCallback ? requestIdleCallback(fn, { timeout: 400 }) : setTimeout(fn, 60));
export function warmModels(types) { const Q = types.filter((t) => MODELS[t] && !ready.has(t)), step = () => { while (Q.length && prepare(Q[0])) Q.shift(); if (Q.length) idle(step); }; idle(step); }
export function buildModel(type) { while (!prepare(type)); const m = ready.get(type); ready.delete(type); return m; }
// Jeden malý krok přípravy (pár milisekund). Vrací true, když je model celý hotový; jinak se volá znovu v dalším snímku.
const part = new Map(), LODS = [[0, 0], [0, 0.5], [1, 1], [2, 1]];
export function prepare(type) {
  if (ready.has(type)) return true; let q = part.get(type); if (!q) part.set(type, (q = { lods: [], raw: null, hull: null })); const i = q.lods.length;
  if (!q.raw) { setDetail(LODS[i][1], i); q.raw = MODELS[type](LODS[i][0]); if (!i) return false; }
  const m = q.raw, far = m.spin || m.sea || m.fly ? 50 : 0; if (!q.hull) { q.hull = m.hull.build(far); if (!i) return false; }
  q.lods.push({ hull: q.hull, turret: m.turret.build(far || m.at[1]), top: m.top?.build(m.at[1] + m.topAt[1]), topAt: m.topAt, at: m.at, muzzle: m.muzzle, spin: !!m.spin }); q.raw = q.hull = null; if (i < 3) return false;
  const lods = q.lods, box = (lods[2].hull.computeBoundingBox(), lods[2].hull.boundingBox); part.delete(type); ready.set(type, { lods, at: lods[0].at, topAt: lods[0].topAt, muzzle: lods[0].muzzle, spin: lods[0].spin, half: [box.max.x, box.max.z] }); return true;
}

// Stín vrhá jednodušší tvar: přilepí se za podrobný model a kreslí se jen do mapy stínů. Stíny jsou díky tomu asi pětkrát levnější.
export function coarseShadow(mesh, coarse) {
  const g = mesh.geometry, n = g.attributes.position.count, m = coarse.attributes.position.count; if (m >= n) return;
  for (const k in g.attributes) { const a = g.attributes[k], c = coarse.attributes[k]; if (a.isInstancedBufferAttribute || !c) continue; const d = new Float32Array((n + m) * a.itemSize); d.set(a.array.subarray(0, n * a.itemSize)); d.set(c.array.subarray(0, m * a.itemSize), n * a.itemSize); g.setAttribute(k, new THREE.BufferAttribute(d, a.itemSize)); }
  g.setDrawRange(0, n); mesh.onBeforeShadow = () => g.setDrawRange(n, m); mesh.onAfterShadow = () => g.setDrawRange(0, n);
}

// Materiál, který míchá pevné barvy modelu s barvou hráče.
// kind: 'kov' (pancíř) nebo 'zed' (stěny budov)
export function teamMaterial(kind = 'kov') {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, map: kind === 'zed' ? tex.zed : tex.kov, normalMap: kind === 'zed' ? tex.nZed : tex.nKov, normalScale: new THREE.Vector2(1.1, 1.1), envMapIntensity: 1.1 });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, shared);
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
        attribute float aTeam, aAnim; attribute vec4 aMat; attribute vec4 aRig; varying vec3 vO; varying vec4 vM; varying float vTm; uniform float uTime;`)
      .replace('#include <color_vertex>', `#include <color_vertex>
        vM = aMat; vO = position; vTm = aTeam;
        #ifdef USE_INSTANCING_COLOR
          vColor.rgb = mix(color.rgb, mix(vec3(dot(instanceColor.rgb, vec3(0.3, 0.6, 0.1))), instanceColor.rgb, 0.8) * 0.62, aTeam);
        #endif`)
      .replace('#include <begin_vertex>', `vec3 transformed = position;
        if (aRig.x > 0.5) { float a; vec2 c = aRig.yz;
          if (aRig.x > 7.5) { float d = abs(position.z - c.y); transformed.x += sin(uTime * 5.0 - d * 3.6) * aRig.w * d * 0.6; transformed.y += sin(uTime * 3.7 - d * 2.0) * 0.05 * d; } // vlajka ve větru
          else if (aRig.x > 6.5) { a = aAnim * aRig.w + uTime * 1.5; vec2 d = position.xy - c; transformed.xy = c + vec2(d.x * cos(a) - d.y * sin(a), d.x * sin(a) + d.y * cos(a)); } // lodní šroub
          else if (aRig.x > 2.5 && aRig.x < 3.5) { a = uTime * aRig.w; vec2 d = position.xz - c; transformed.xz = c + vec2(d.x * cos(a) - d.y * sin(a), d.x * sin(a) + d.y * cos(a)); }
          else if (aRig.x > 4.0 && aRig.x < 5.0) transformed.z += mod(aAnim, fract(aRig.x)) * aRig.y;
          else { a = aRig.x < 1.5 ? sin(aAnim) * aRig.w : aRig.x < 2.5 ? aAnim * aRig.w : mod(aAnim, fract(aRig.x)) * aRig.w; vec2 d = position.yz - c; transformed.yz = c + vec2(d.x * cos(a) - d.y * sin(a), d.y * cos(a) + d.x * sin(a)); } }`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vO; varying vec4 vM; varying float vTm; vec4 pT; float pD;')
      .replace('#include <map_fragment>', 'pT = texture2D(map, vMapUv);')
      .replace('#include <color_fragment>', `float lit = step(0.3, vM.z); diffuseColor.rgb *= vColor.rgb;
        if (vM.y < -1.5) { // skvrny ve třech odstínech, na každé frakci jiné
          vec3 c = vO + vec3(0.0, vM.w, 0.0); vec2 q = c.xz * 0.055 + c.y * vec2(0.031, 0.047); vec4 k1 = texture2D(uCl, q), k2 = texture2D(uCl, q * 1.7 + 0.43); float a = smoothstep(0.50, 0.525, k1.g), e = smoothstep(0.54, 0.565, k2.g) * (1.0 - a);
          vec3 A = vM.y > -2.5 ? vec3(0.60, 0.64, 0.70) : vM.y > -3.5 ? vec3(0.62, 0.52, 0.42) : vec3(0.62), B = vM.y > -2.5 ? vec3(1.18, 1.17, 1.12) : vM.y > -3.5 ? vec3(1.50, 1.42, 1.02) : vec3(1.35, 1.3, 1.25); diffuseColor.rgb *= mix(mix(vec3(1.0), A, a), B, e);
        } else if (vM.y < -0.5) { vec3 c = vO + vec3(0.0, vM.w, 0.0); float a = sin(c.x * 2.3 + sin(c.z * 1.9 + c.y * 1.6) * 1.5) + sin(c.z * 2.1 + sin(c.x * 2.2 - c.y * 2.4) * 1.4), e = sin(c.x * 3.1 + 2.0 + sin(c.z * 2.6) * 1.2) + sin(c.z * 2.9 + c.y * 3.0 + sin(c.x * 2.4 + 1.0) * 1.5); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.30, 0.175, 0.085), smoothstep(0.42, 0.52, a)); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.55, 0.45, 0.29), smoothstep(0.95, 1.05, e) * (1.0 - smoothstep(0.36, 0.42, a))); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.13, 0.12, 0.07), smoothstep(1.28, 1.36, -a)); } vec3 base = diffuseColor.rgb; vec4 nz = texture2D(uCl, vMapUv * 0.61 + 0.2), gr = texture2D(uCl, vMapUv * vec2(2.3, 0.37) + 0.11); float wear = 1.0 - lit;
        diffuseColor.rgb *= mix(pow(pT.r, 1.5) * 1.22, 1.0, lit); // spáry mezi pláty výraznější
        diffuseColor.rgb *= 1.0 - wear * (${kind === 'zed' ? '0.2' : '0.32'} * smoothstep(0.50, 0.72, gr.g) + 0.2 * smoothstep(0.42, 0.62, nz.b)); // stékance a špína
        diffuseColor.rgb *= 1.0 - wear * 0.42 * smoothstep(-0.1, -0.9, dot(normalize(vNormal), normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz))); // spodky ve stínu

        float chip = pT.b * (1.0 - lit) * step(0.2, dot(base, vec3(0.4))) ; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.16, 0.15, 0.14), chip * ${kind === 'zed' ? '0.45' : '0.75'});
        pD = smoothstep(${kind === 'zed' ? '1.7, 0.1' : '1.25, 0.05'}, vO.y + vM.w + (nz.g - 0.5) * 1.3) * (0.35 + 0.65 * nz.b) * (1.0 - lit); pD = clamp(pD + smoothstep(${kind === 'zed' ? '0.62, 0.85, nz.r) * 0.16' : '0.50, 0.75, nz.r) * 0.34'} * step(vM.w, 20.0), 0.0, ${kind === 'zed' ? '0.55' : '0.72'}); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.27, 0.205, 0.13) * (0.7 + 0.6 * nz.b), pD);`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(vM.x * (0.55 + 0.95 * pT.g) + pD * 0.45, 0.05, 1.0);')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = clamp(vM.y + chip * 0.4, 0.0, 1.0) * (1.0 - pD);')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += base * vM.z * (0.92 + 0.08 * sin(uTime * 3.0 + vO.x));');
  };
  return m;
}
