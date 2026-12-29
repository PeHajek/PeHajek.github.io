// Modely jednotek skládané v kódu. Každý má 4 úrovně detailů (0 = nejvíc).
// Barevné plochy hráče jsou označené atributem aTeam a obarví se až při kreslení.
import * as THREE from 'three';
import { tex } from './textures.js';
import { shared } from './warfog.js';

const TEAM = 'team';
// Povrchy podle barvy: [drsnost, kovovost, vlastní světlo]
const SURFACE = {}; const surf = (v, ...c) => c.forEach((k) => (SURFACE[k] = v));
surf([0.4, 0, 0.75], '#7fdcff', '#ffcf5a', '#58e0d6', '#5fd0ff', '#fff3c4'); surf([0.4, 0, 2.2], '#ff3b30', '#ff5a3c'); surf([0.15, 0.3, 0.1], '#5fd6e8');
surf([0.07, 0.75, 0], '#1d2a30', '#58d8cf'); surf([0.92, 0, 0], '#23262a', '#2a2521', '#1c1d1f'); surf([0.36, 0.8, 0], '#9fb0c2', '#7b7f86', '#55585e', '#aab6c4', '#a9b7c6', '#8d9196', '#2c3034'); surf([0.3, 0.9, 0], '#d9a934'); surf([0.5, 0.5, 0], '#39434f', '#1d211f', '#1b1c1f', '#26282c', '#303237', '#7a5426');
const PAINT = [0.52, 0.12, 0], TEAMS = [0.4, 0.08, 0];

let DETAIL = 1; // 0 = zkosené hrany a oblejší válce, 0.5 = detaily bez zkosení (střední vzdálenost), 1 = hrubé tvary
export const setDetail = (d) => { DETAIL = d; };
// Konvexní kvádr se zkosenými hranami: 6 stěn, 12 hran, 8 rohů
const FACES = [], EDGES = [];
for (let a = 0; a < 3; a++) for (const s of [-1, 1]) { const u = (a + 1) % 3, v = (a + 2) % 3, c = (i, j) => { const k = [0, 0, 0]; k[a] = s; k[u] = i; k[v] = j; return [k, a]; }; FACES.push([c(-1, -1), c(1, -1), c(1, 1), c(-1, 1)]); }
for (let a = 0; a < 3; a++) { const u = (a + 1) % 3, v = (a + 2) % 3; for (const i of [-1, 1]) for (const j of [-1, 1]) { const c = (t, f) => { const k = [0, 0, 0]; k[a] = t; k[u] = i; k[v] = j; return [k, f]; }; EDGES.push([c(-1, u), c(1, u), c(1, v), c(-1, v)]); } }
const CORNERS = []; for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) CORNERS.push([[[x, y, z], 0], [[x, y, z], 1], [[x, y, z], 2]]);

const A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3(), Nn = new THREE.Vector3(), ID = new THREE.Matrix4();
export class Builder {
  constructor(uv = 1 / 3.2) { this.pos = []; this.nor = []; this.col = []; this.team = []; this.mat3 = []; this.uv = []; this.rg = []; this.uvS = uv; this.y0 = 0; this.rig = [0, 0, 0, 0]; }
  tri(p, n, color, edge = 0) {
    const t = color === TEAM, c = new THREE.Color(t ? '#ffffff' : color), k = edge ? 1.3 : 1, m = SURFACE[color] || (t ? TEAMS : PAINT), ax = Math.abs(n[0].x + n[1].x + n[2].x), ay = Math.abs(n[0].y + n[1].y + n[2].y), az = Math.abs(n[0].z + n[1].z + n[2].z), S = this.uvS;
    for (let i = 0; i < 3; i++) { const q = p[i]; this.pos.push(q.x, q.y, q.z); this.nor.push(n[i].x, n[i].y, n[i].z); this.col.push(c.r * k + edge * 0.02, c.g * k + edge * 0.02, c.b * k + edge * 0.02); this.team.push(t ? 1 : 0); this.mat3.push(m[0], Math.min(1, m[1] + edge * 0.15), m[2], this.y0); this.rg.push(...this.rig); if (ay >= ax && ay >= az) this.uv.push(q.x * S, q.z * S); else if (ax > az) this.uv.push(q.z * S, q.y * S); else this.uv.push(q.x * S, q.y * S); }
  }
  add(geo, color, m = ID) {
    const g = geo.index ? geo.toNonIndexed() : geo; g.applyMatrix4(m); const p = g.attributes.position, n = g.attributes.normal;
    for (let i = 0; i < p.count; i += 3) this.tri([0, 1, 2].map((k) => new THREE.Vector3().fromBufferAttribute(p, i + k)), [0, 1, 2].map((k) => new THREE.Vector3().fromBufferAttribute(n, i + k)), color);
    return this;
  }
  // Kvádr; o.tx/o.tz = zúžení horní stěny, o.sz = posun horní stěny dopředu
  box(w, h, d, x, y, z, color, o = {}) {
    const D = [w, h, d], lo = Math.min(w, h, d), b = DETAIL === 0 && !o.flat ? Math.min(o.b ?? 0.09, lo * 0.22) : 0, M = this.mat(x, y, z, o);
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
  // Pohyblivá část: 1 = noha, 2 = kolo, 3 = otáčení kolem svislé osy, 4 a 5 = článek pásu, 7 = lodní šroub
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
const smokes = (b, x, y, z, s) => { if (DETAIL) return; for (let i = 0; i < 3; i++) b.cyl(0.055, 0.055, 0.22, 6, x, y + (i % 2) * 0.05, z + i * 0.14, '#303237', { axis: 'z', ry: s * 0.6, rx: -0.4 }); };
export const roll = (b, x, y, z, len, c = '#6d6650') => { b.cyl(0.13, 0.13, len, 7, x, y, z, c, { axis: 'x' }); both((s) => b.cyl(0.136, 0.136, 0.05, 7, x + s * len * 0.28, y, z, '#39352c', { axis: 'x' })); };
export const cans = (b, x, y, z, n = 2, c = '#5b6148') => { for (let i = 0; i < n; i++) b.box(0.2, 0.32, 0.12, x + i * 0.23, y, z, c); };
function tire(b, lod, x, y, z, r, w, hub = '#7b7f86') {
  if (lod || DETAIL) { b.cyl(r, r, w, lod ? 8 : 11, x, y, z, '#23262a', { axis: 'x' }); if (!lod) b.cyl(r * 0.5, r * 0.42, 0.06, 7, x + Math.sign(x) * w * 0.5, y, z, hub, { axis: 'x', rz: x > 0 ? 0 : Math.PI }); return; }
  b.moving([2, y, z, 1 / r], () => {
    const s = Math.sign(x); b.cyl(r, r, w * 0.62, 11, x, y, z, '#23262a', { axis: 'x' }); both((q) => b.cyl(q < 0 ? r * 0.8 : r, q < 0 ? r : r * 0.8, w * 0.2, 11, x - q * w * 0.4, y, z, '#23262a', { axis: 'x' }));
    for (let i = 0; i < 12; i++) { const a = (i / 12) * 6.283; b.box(w * 0.72, 0.06, r * 0.2, x, y + Math.cos(a) * r, z + Math.sin(a) * r, '#1c1d1f', { rx: a, flat: 1 }); }
    b.cyl(r * 0.52, r * 0.46, 0.06, 9, x + s * w * 0.5, y, z, hub, { axis: 'x', rz: s > 0 ? 0 : Math.PI }); b.cyl(r * 0.18, r * 0.14, 0.1, 7, x + s * (w * 0.5 + 0.04), y, z, '#39434f', { axis: 'x' });
    for (let i = 0; i < 5; i++) { const a = i * 1.257; b.box(0.05, r * 0.13, r * 0.13, x + s * (w * 0.5 + 0.03), y + Math.cos(a) * r * 0.33, z + Math.sin(a) * r * 0.33, '#26282c', F); }
  });
}
function tracks(b, lod, { x, w, h, len, y = 0, color = '#23262a', wheel = '#4a4f55', wheels = 5, fender }) {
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

export const MODELS = {
  // Unie: nízký klín s dvojicí ocasních křídel a dlouhou tenkou hlavní
  tank_unie(lod) {
    const h = new Builder(), t = new Builder(), W = '#bcc5cc', G = '#aab6c4', D = '#39434f';
    if (lod < 2) tracks(h, lod, { x: 1.12, w: 0.56, h: 0.78, len: 4.2 });
    h.box(2.5, 0.62, 4.3, 0, 0.78, 0, W, { tx: 0.78, tz: 0.8, sz: -0.25 });
    h.box(1.7, 0.1, 1.2, 0, 1.12, -1.15, TEAM);
    both((s) => {
      h.box(0.12, 0.5, 3.7, s * 1.36, 0.72, -0.1, TEAM, { tz: 0.86 });
      h.box(0.1, 0.95, 0.95, s * 0.98, 1.5, -1.85, TEAM, { tz: 0.45, sz: -0.35, rz: -s * 0.32 });
      if (lod === 0) { h.box(0.34, 0.1, 0.12, s * 0.75, 0.86, 1.98, '#fff3c4'); h.box(0.5, 0.05, 0.8, s * 0.45, 1.13, -0.3, G); }
    });
    if (lod === 0) { h.box(1.3, 0.16, 0.12, 0, 0.98, -2.05, D); grille(h, 0, 1.18, -1.15, 1.2, 0.85); both((s) => { lamp(h, s * 0.7, 0.86, 1.98); h.box(0.3, 0.2, 0.9, s * 1.12, 1.16, 0.2, G); h.cyl(0.09, 0.09, 0.4, 7, s * 0.55, 0.85, -2.15, '#26282c', { axis: 'z' }); }); h.box(1.0, 0.07, 0.5, 0, 1.12, 0.9, G, { rx: 0.12 }); h.box(0.5, 0.12, 0.08, 0, 1.18, 0.98, '#1d2a30'); }
    t.box(1.62, 0.46, 2.0, 0, 0.24, -0.1, W, { tx: 0.66, tz: 0.7, sz: -0.16 });
    t.box(1.0, 0.08, 0.9, 0, 0.5, -0.35, TEAM);
    t.cyl(0.085, 0.075, 2.9, lod ? 5 : 8, 0, 0.27, 2.2, D, { axis: 'z' });
    if (lod === 0) {
      t.cyl(0.14, 0.14, 0.42, 8, 0, 0.27, 3.5, G, { axis: 'z' }); t.box(0.42, 0.36, 0.5, 0, 0.27, 0.9, G);
      t.cyl(0.035, 0.035, 0.75, 5, 0.5, 0.85, -0.65, D); t.cyl(0.02, 0.2, 0.14, 8, 0.5, 1.25, -0.65, '#5fd0ff'); hatch(t, -0.34, 0.5, -0.5, 0.24); both((s) => { t.box(0.16, 0.26, 1.1, s * 0.82, 0.22, -0.1, G, { rz: s * 0.3 }); smokes(t, s * 0.72, 0.42, 0.45, s); }); t.box(1.1, 0.26, 0.4, 0, 0.26, -1.15, G); t.box(0.2, 0.18, 0.3, 0.42, 0.52, 0.35, D); t.box(0.14, 0.1, 0.03, 0.42, 0.54, 0.51, '#58d8cf', F); t.cyl(0.1, 0.1, 0.5, 9, 0, 0.27, 1.55, W, { axis: 'z' }); antenna(t, -0.55, 0.4, -1.1, 1.5);
    }
    return { hull: h, turret: t, at: [0, 1.08, 0.1], muzzle: [0, 0.27, 3.75] };
  },

  // Dynastie: široká masa, kulatá věž, zlaté rohy a krátká tlustá hlaveň
  tank_dynastie(lod) {
    const h = new Builder(), t = new Builder(), G = '#55643f', K = '#1d211f', A = '#d9a934';
    tracks(h, lod, { x: 1.55, w: 0.95, h: 1.12, len: 4.9, color: K, wheels: 6, wheel: '#5c5340' });
    if (lod === 0) { grille(h, 0, 1.48, -1.7, 1.7, 0.8, 6); both((s) => { lamp(h, s * 0.85, 1.3, 2.2, 0.12); h.box(0.5, 0.3, 1.1, s * 1.6, 1.42, -1.2, G); h.box(0.5, 0.26, 0.7, s * 1.6, 1.4, 0.9, '#6d6650'); h.cyl(0.05, 0.05, 1.7, 5, s * 1.25, 1.36, 0.6, '#39352c', { axis: 'z' }); }); roll(h, 0, 1.55, -2.35, 1.5); h.box(0.7, 0.1, 0.5, 0, 1.48, 1.35, '#55585e'); for (const z of [-0.4, 0, 0.4]) h.box(0.4, 0.34, 0.12, z * 1.8, 1.1, 2.28, '#55585e', { rx: -0.35 }); }
    h.box(2.5, 0.95, 4.5, 0, 0.98, 0, G, { tx: 0.9, tz: 0.88 });
    both((s) => {
      h.box(1.12, 0.14, 4.7, s * 1.55, 1.24, -0.05, TEAM);
      if (lod === 0) { h.box(0.1, 0.42, 3.9, s * 2.08, 0.98, 0, G); for (const z of [-1.4, 0, 1.4]) h.box(0.14, 0.2, 0.2, s * 2.1, 1.0, z, A); h.cyl(0.13, 0.16, 0.8, 7, s * 0.8, 1.5, -2.15, K, { rx: -0.5 }); }
    });
    h.box(2.2, 0.5, 0.35, 0, 0.95, 2.3, K, { rx: -0.35 });
    t.cyl(1.32, 0.92, 0.82, lod === 0 ? 14 : 8, 0, 0.42, -0.1, G); t.cyl(1.36, 1.36, 0.16, lod === 0 ? 14 : 8, 0, 0.08, -0.1, TEAM);
    t.cyl(0.26, 0.24, 1.75, lod ? 6 : 10, 0, 0.42, 1.75, K, { axis: 'z' }); t.cyl(0.36, 0.36, 0.42, lod ? 6 : 10, 0, 0.42, 2.6, A, { axis: 'z' });
    both((s) => {
      t.cyl(0.17, 0.12, 0.85, 6, s * 1.2, 0.62, 0.62, A, { rz: -s * 1.0, rx: 0.2 });
      t.cyl(0.12, 0.015, 0.85, 6, s * 1.62, 1.12, 0.78, A, { rz: -s * 0.12, rx: 0.25 });
    });
    if (lod === 0) { hatch(t, -0.35, 0.83, -0.35, 0.32); hatch(t, 0.42, 0.83, -0.2, 0.24); t.cyl(0.06, 0.05, 0.9, 6, 0.42, 1.12, 0.3, K, { axis: 'z' }); t.box(0.14, 0.18, 0.34, 0.42, 1.1, -0.1, K); t.cyl(0.3, 0.27, 0.35, 9, 0, 0.42, 1.12, G, { axis: 'z' }); for (let i = 0; i < 7; i++) { const a = 2.2 + i * 0.31; t.box(0.34, 0.36, 0.1, Math.sin(a) * 1.18, 0.38, Math.cos(a) * 1.18 - 0.1, '#6d6650', { ry: a }); } both((s) => smokes(t, s * 0.95, 0.72, 0.35, s)); antenna(t, 0.7, 0.75, -0.8, 1.9); t.box(1.3, 0.4, 0.5, 0, 0.42, -1.3, K); }
    return { hull: h, turret: t, at: [0, 1.45, -0.15], muzzle: [0, 0.42, 2.9] };
  },

  // Duna: kolový podvozek s klepety, dělo na rameni zahnutém jako ocas štíra
  tank_duna(lod) {
    const h = new Builder(), t = new Builder(), O = '#b8915c', B = '#7a5426', K = '#2a2521';
    const wheels = lod === 2 ? [-1.1, 1.1] : [-1.45, 0, 1.45];
    both((s) => {
      for (const z of wheels) { tire(h, lod, s * 1.22, 0.56, z, 0.56, 0.42, TEAM); if (lod === 0) { h.cyl(0.06, 0.06, 0.6, 5, s * 0.85, 0.62, z, '#55585e', { axis: 'x' }); h.cyl(0.05, 0.05, 0.6, 5, s * 0.92, 0.9, z + 0.15, '#8d9196', { rz: s * 0.5 }); } }
      if (lod === 0) { h.box(0.36, 0.05, 3.9, s * 1.16, 1.2, 0, O); lamp(h, s * 0.5, 1.0, 1.75); }
      h.box(0.34, 0.26, 1.1, s * 0.86, 0.72, 2.35, TEAM, { ry: -s * 0.35 }); h.box(0.24, 0.2, 0.6, s * 0.86, 0.72, 3.0, B, { ry: s * 0.5 });
    });
    h.box(1.75, 0.55, 3.7, 0, 0.92, 0, O, { tx: 0.72, tz: 0.8 });
    h.box(1.1, 0.42, 1.0, 0, 1.3, 1.0, B, { tx: 0.7, tz: 0.6, sz: -0.1 });
    if (lod === 0) { h.box(0.85, 0.16, 0.1, 0, 1.33, 1.42, '#58d8cf', { rx: -0.5 }); h.box(1.3, 0.3, 0.7, 0, 1.25, -0.2, '#93714a'); roll(h, 0, 1.28, -1.75, 1.3, '#8a7350'); cans(h, -0.35, 1.3, -1.35, 4, '#6b5a3a'); grille(h, 0, 1.42, -0.2, 1.0, 0.5, 4); antenna(h, 0.6, 1.3, -1.2, 1.8); }
    t.cyl(0.55, 0.45, 0.24, lod === 0 ? 10 : 6, 0, 0.12, 0, K);
    t.box(0.42, 0.42, 1.15, 0, 0.55, -0.55, O, { rx: 0.95 }); t.box(0.38, 0.38, 1.05, 0, 1.35, -0.88, TEAM, { rx: 1.75 });
    t.box(0.42, 0.4, 1.15, 0, 1.92, -0.25, O, { rx: 0.05 });
    t.cyl(0.12, 0.1, 1.9, lod ? 5 : 8, 0, 1.9, 1.15, K, { axis: 'z' });
    if (lod === 0) { t.cyl(0.18, 0.18, 0.3, 8, 0, 1.9, 1.95, B, { axis: 'z' }); both((s) => { t.cyl(0.06, 0.06, 0.95, 6, s * 0.3, 1.75, 0.25, B, { axis: 'z' }); t.cyl(0.05, 0.05, 1.1, 6, s * 0.26, 0.85, -0.5, '#8d9196', { rx: 0.45 }); t.box(0.06, 0.5, 0.6, s * 0.3, 1.95, -0.1, '#8d9196'); }); t.cyl(0.16, 0.16, 0.55, 9, 0, 1.9, 0.5, O, { axis: 'z' }); t.box(0.2, 0.2, 0.3, 0.28, 2.18, 0.1, K); t.box(0.14, 0.12, 0.03, 0.28, 2.2, 0.27, '#58d8cf', F); }
    return { hull: h, turret: t, at: [0, 1.15, -0.75], muzzle: [0, 1.9, 2.15] };
  },

  // Impérium: vysoký hranatý kolos s radlicí, komíny a rudým průzorem
  tank_imperium(lod) {
    const h = new Builder(), t = new Builder(), S = '#4b4e54', D = '#303237', K = '#1b1c1f';
    tracks(h, lod, { x: 1.4, w: 0.8, h: 1.0, len: 4.4, color: K, wheels: 4, wheel: '#55585e' });
    h.box(2.3, 1.35, 4.0, 0, 1.15, -0.1, S, { tx: 0.92, tz: 0.9 });
    h.box(4.3, 1.15, 0.28, 0, 0.72, 2.6, D, { rx: -0.22 }); h.box(4.3, 0.16, 0.34, 0, 0.22, 2.75, TEAM);
    both((s) => {
      h.box(0.2, 0.2, 0.9, s * 1.2, 0.8, 2.1, K); h.cyl(0.22, 0.2, 1.3, lod ? 6 : 9, s * 0.72, 2.35, -1.75, K);
      if (lod === 0) { h.cyl(0.25, 0.25, 0.14, 9, s * 0.72, 2.95, -1.75, TEAM); h.box(0.1, 0.7, 2.6, s * 1.16, 1.35, 0, D); lamp(h, s * 0.8, 1.55, 1.85, 0.13); h.cyl(0.08, 0.08, 1.3, 6, s * 1.25, 0.95, 2.05, '#8d9196', { axis: 'z', rx: 0.25 }); for (const z of [-0.9, -0.3, 0.3, 0.9]) h.box(0.08, 0.5, 0.1, s * 1.23, 1.35, z, '#55585e'); h.box(0.6, 0.34, 1.0, s * 1.45, 1.22, -0.6, S); }
    });
    t.box(1.85, 1.1, 2.0, 0, 0.55, -0.1, S, { tx: 0.86, tz: 0.86 }); t.box(1.3, 0.16, 0.1, 0, 0.72, 0.86, '#ff3b30');
    t.box(1.5, 0.14, 1.5, 0, 1.16, -0.1, TEAM); if (lod === 0) { hatch(h, 0, 1.83, -1.2, 0.3); grille(h, 0, 1.84, -1.75, 1.0, 0.5, 4); hatch(t, -0.35, 1.23, -0.3, 0.32); t.box(0.3, 0.3, 0.4, 0.45, 1.36, -0.1, D); t.cyl(0.05, 0.05, 0.9, 6, 0.45, 1.4, 0.5, K, { axis: 'z' }); both((s) => { t.box(0.14, 0.6, 1.3, s * 0.96, 0.55, -0.1, D); for (const z of [-0.6, -0.1, 0.4]) t.box(0.08, 0.16, 0.16, s * 1.04, 0.72, z, '#8d9196'); }); t.box(1.4, 0.5, 0.3, 0, 0.5, -1.15, D); antenna(t, -0.7, 1.15, -0.8, 1.7); for (let i = 0; i < 9; i++) h.box(0.26, 0.2, 0.1, -1.9 + i * 0.475, 0.18, 2.94, '#8d9196', { rx: -0.22 }); }
    t.box(0.42, 0.42, 1.9, 0, 0.35, 1.6, D); t.box(0.56, 0.56, 0.4, 0, 0.35, 2.55, K);
    return { hull: h, turret: t, at: [0, 1.82, 0], muzzle: [0, 0.35, 2.85] };
  },
};

// Sběrač: kabina, korba na krystaly a vpředu nakládací buben; vzhled podle frakce
function harvester(st) {
  return (lod) => {
    const h = new Builder(), t = new Builder();
    if (st.wheels) both((s) => { for (const z of [-1.7, 0, 1.7]) tire(h, lod, s * 1.35, 0.62, z, 0.62, 0.5); });
    else tracks(h, lod, { x: 1.35, w: 0.62, h: 0.95, len: 4.9, color: st.dark });
    h.box(2.3, 0.5, 4.8, 0, 0.98, 0, st.body); h.box(2.5, 1.25, 2.9, 0, 1.75, -0.85, st.body, { tx: st.flare, tz: 1.06 });
    h.box(2.1, 0.3, 2.4, 0, 2.38, -0.85, '#5fd6e8', { tx: 0.6, tz: 0.6 });
    h.box(1.7, 1.15, 1.1, 0, 1.75, 1.25, TEAM, { tx: 0.82, tz: 0.7, sz: -0.12 }); h.box(1.3, 0.42, 0.1, 0, 1.95, 1.74, '#1d2a30', { rx: -0.25 });
    h.cyl(0.52, 0.52, 2.5, lod ? 6 : 10, 0, 0.75, 2.75, st.metal, { axis: 'x' });
    if (lod === 0) { for (let i = 0; i < 6; i++) { const a = (i / 6) * 6.283; h.box(2.5, 0.12, 0.3, 0, 0.75 + Math.sin(a) * 0.55, 2.75 + Math.cos(a) * 0.55, st.dark, { rx: -a }); } both((s) => { h.box(0.14, 0.2, 1.3, s * 1.1, 0.9, 2.2, st.metal); h.box(0.12, 0.9, 2.5, s * 1.32, 1.7, -0.85, TEAM); lamp(h, s * 0.65, 2.42, 1.6, 0.12); for (const z of [-1.9, -1.2, -0.5, 0.2]) h.box(0.1, 1.2, 0.14, s * 1.36, 1.75, z, st.metal); h.cyl(0.08, 0.08, 1.6, 6, s * 0.95, 1.15, 2.0, '#8d9196', { axis: 'z', rx: 0.35 }); h.cyl(0.1, 0.1, 1.0, 7, s * 0.72, 2.6, 0.75, '#26282c'); }); for (let i = 0; i < 12; i++) h.box(0.34, 0.34, 0.34, ((i * 7) % 5 - 2) * 0.36, 2.46 + (i % 3) * 0.08, -1.75 + (i % 6) * 0.36, '#5fd6e8', { rx: i, ry: i * 2, rz: i * 0.7 }); grille(h, 0, 2.36, 0.95, 0.9, 0.4, 3); antenna(h, 0.7, 2.3, 1.0, 1.4); h.moving([3, 0, 1.2, 5], () => { h.box(0.2, 0.16, 0.12, 0, 2.55, 1.2, '#ff5a3c'); }); }
    t.box(0.5, 0.18, 0.5, 0, 0, 0, st.metal);
    return { hull: h, turret: t, at: [0, 2.4, 1.1], muzzle: [0, 0, 0] };
  };
}
MODELS.sberac_unie = harvester({ body: '#b7c0c8', dark: '#39434f', metal: '#9fb0c2', flare: 1.12 });
MODELS.sberac_dynastie = harvester({ body: '#55643f', dark: '#1d211f', metal: '#d9a934', flare: 1.0 });
MODELS.sberac_duna = harvester({ body: '#b8915c', dark: '#2a2521', metal: '#7a5426', flare: 1.2, wheels: true });
MODELS.sberac_imperium = harvester({ body: '#4b4e54', dark: '#1b1c1f', metal: '#7b7f86', flare: 0.94 });

// ---- Pěchota, džípy, protiletadlové vozy a vrtulníky ----
// Základ je společný, barvy a doplňky dávají každé frakci vlastní siluetu.
export const LOOK = {
  unie: { body: '#b7c0c8', dark: '#39434f', metal: '#9fb0c2', glow: '#7fdcff', skin: '#aab6c4' },
  dynastie: { body: '#55643f', dark: '#1d211f', metal: '#d9a934', glow: '#ffcf5a', skin: '#d9b48a' },
  duna: { body: '#b8915c', dark: '#2a2521', metal: '#7a5426', glow: '#58e0d6', skin: '#b98a5c' },
  imperium: { body: '#4b4e54', dark: '#1b1c1f', metal: '#7b7f86', glow: '#ff3b30', skin: '#303237' },
};
// Pěšák: trup = nohy, věž = tělo se zbraní. Je schválně větší než ve skutečnosti, aby byl vidět.
function soldier(f, rocket) {
  const st = LOOK[f];
  return (lod) => {
    const h = new Builder(), t = new Builder(), n = lod === 0 ? 8 : 5, cloth = f === 'imperium' ? '#3a3d42' : f === 'unie' ? '#8d99a5' : f === 'dynastie' ? '#5f6a45' : '#a58a5e';
    both((s) => h.moving([1, 1.0, 0, s * 0.55], () => { // nohy se při chůzi střídají
      h.box(0.3, 0.52, 0.34, s * 0.22, 0.76, 0, cloth, { tx: 1.12, tz: 1.12 }); h.box(0.25, 0.46, 0.28, s * 0.22, 0.32, -0.02, cloth); h.box(0.29, 0.2, 0.48, s * 0.22, 0.1, 0.05, '#23262a'); if (lod === 0) h.box(0.24, 0.17, 0.12, s * 0.22, 0.54, 0.17, st.dark);
    }));
    t.box(0.72, 0.36, 0.42, 0, 0.12, 0, cloth, { tx: 1.05 }); t.box(0.84, 0.56, 0.52, 0, 0.55, 0, f === 'imperium' ? st.dark : st.body, { tx: 1.08, tz: 0.9 }); both((s) => t.box(0.3, 0.24, 0.44, s * 0.52, 0.76, 0, TEAM, { tx: 0.8, tz: 0.8 })); t.box(0.5, 0.2, 0.08, 0, 0.72, 0.26, TEAM);
    if (lod < 2) { t.box(0.56, 0.62, 0.28, 0, 0.52, -0.38, rocket ? st.dark : cloth); if (lod === 0) { roll(t, 0, 0.9, -0.38, 0.6); for (const x of [-0.26, 0, 0.26]) t.box(0.18, 0.2, 0.12, x, 0.3, 0.26, st.dark); t.box(0.78, 0.08, 0.46, 0, 0.2, 0, '#26282c'); } }
    if (f === 'unie') { t.ball(0.31, 0, 1.18, 0, st.body, { y: 1.05 }); t.box(0.46, 0.16, 0.12, 0, 1.18, 0.25, st.glow); if (lod === 0) both((s) => t.cyl(0.09, 0.09, 0.08, 6, s * 0.3, 1.16, 0, st.dark, { axis: 'x' })); }
    if (f === 'dynastie') { t.ball(0.22, 0, 1.1, 0, st.skin, { y: 1.15 }); t.cyl(0.5, 0.1, 0.28, n, 0, 1.36, 0, '#8a7a45'); t.cyl(0.52, 0.5, 0.04, n, 0, 1.22, 0, st.metal); }
    if (f === 'duna') { t.ball(0.23, 0, 1.12, 0, st.skin, { y: 1.1 }); t.ball(0.32, 0, 1.2, -0.04, TEAM, { half: 1 }); t.box(0.42, 0.18, 0.14, 0, 1.02, 0.18, TEAM); t.box(0.66, 1.15, 0.07, 0, 0.25, -0.56, TEAM, { tx: 0.75, rx: 0.2 }); if (lod === 0) t.box(0.36, 0.1, 0.1, 0, 1.17, 0.2, '#1d2a30'); }
    if (f === 'imperium') { t.ball(0.3, 0, 1.18, 0, '#55585e', { y: 1.1 }); t.box(0.5, 0.1, 0.1, 0, 1.18, 0.27, st.glow); both((s) => t.box(0.38, 0.36, 0.56, s * 0.6, 0.82, 0, '#55585e', { tx: 0.75 })); if (lod === 0) t.cyl(0.12, 0.1, 0.16, 7, 0, 1.04, 0.28, '#26282c', { axis: 'z' }); }
    if (rocket) { t.cyl(0.14, 0.14, 1.9, lod ? 5 : 9, 0.42, 1.08, 0.15, '#5b6148', { axis: 'z' }); t.cyl(0.21, 0.15, 0.3, lod ? 5 : 9, 0.42, 1.08, 1.1, TEAM, { axis: 'z' }); if (lod === 0) { t.cyl(0.15, 0.22, 0.22, 9, 0.42, 1.08, -0.85, st.dark, { axis: 'z', rx: Math.PI }); t.box(0.1, 0.24, 0.12, 0.42, 0.88, 0.4, st.dark); t.box(0.12, 0.16, 0.26, 0.24, 1.18, 0.35, '#26282c'); } } else { t.box(0.12, 0.17, 0.72, 0.26, 0.56, 0.5, '#26282c'); t.cyl(0.04, 0.04, 0.6, 5, 0.26, 0.59, 1.1, '#55585e', { axis: 'z' }); if (lod === 0) { t.box(0.08, 0.26, 0.12, 0.26, 0.38, 0.55, '#39434f', { rx: 0.2 }); t.box(0.1, 0.13, 0.36, 0.26, 0.5, 0.0, st.dark); t.box(0.07, 0.09, 0.24, 0.26, 0.7, 0.5, '#1d2a30'); } }
    if (lod < 2) { const gy = rocket ? 0.95 : 0.52; both((s) => { t.box(0.2, 0.4, 0.22, s * 0.54, 0.52, 0.06, cloth, { rx: -0.3 }); t.box(0.17, 0.17, 0.52, s * 0.44, (0.36 + gy) / 2, 0.36, cloth, { rx: -(gy - 0.36) * 1.1, ry: -s * (s < 0 ? 0.75 : 0.35) }); t.box(0.15, 0.15, 0.16, s < 0 ? 0.0 : 0.3, gy, s < 0 ? 0.68 : 0.42, '#26282c'); }); }
    return { hull: h, turret: t, at: [0, 1.0, 0], muzzle: rocket ? [0.42, 1.08, 1.3] : [0.26, 0.59, 1.4] };
  };
}
const wheels = (h, lod, st, list, x, r) => both((s) => { for (const z of list) { tire(h, lod, s * x, r, z, r, 0.4, st.metal); if (lod === 0) h.box(0.46, 0.07, r * 2.1, s * x, r * 2.12, z, st.body, { tz: 0.8 }); } });
function jeep(f) {
  const st = LOOK[f];
  return (lod) => {
    const h = new Builder(), t = new Builder(); wheels(h, lod, st, [-1.15, 1.2], 0.98, 0.52);
    h.box(1.7, 0.5, 3.5, 0, 0.86, 0, st.body, { tx: 0.92, tz: 0.94 }); h.box(1.5, 0.28, 1.1, 0, 1.18, 1.05, TEAM, { tx: 0.9, tz: 0.85, sz: -0.08 }); h.box(1.45, 0.5, 0.06, 0, 1.42, 0.42, '#1d2a30', { rx: -0.35 }); h.box(1.55, 0.06, 0.1, 0, 1.66, 0.34, st.dark);
    if (lod === 0) { both((s) => { lamp(h, s * 0.6, 0.98, 1.78); h.box(0.07, 0.5, 0.07, s * 0.68, 1.4, 0.38, st.dark, { rx: -0.35 }); h.box(0.42, 0.34, 0.4, s * 0.38, 1.22, -0.1, '#39352c'); h.box(0.42, 0.42, 0.12, s * 0.38, 1.48, -0.32, '#39352c', { rx: -0.15 }); h.box(0.08, 0.3, 1.2, s * 0.86, 1.18, -0.9, st.body); }); h.box(1.3, 0.22, 0.08, 0, 0.82, 1.78, '#1c1d1f'); for (let i = -2; i <= 2; i++) h.box(0.05, 0.2, 0.05, i * 0.24, 0.82, 1.83, '#8d9196', F); h.box(1.6, 0.14, 0.14, 0, 0.62, 1.9, st.dark); cans(h, -0.3, 1.1, -1.82, 3); h.moving([2, 1.0, -1.95, 0], () => h.cyl(0.36, 0.36, 0.22, 11, 0.0, 1.05, -2.0, '#23262a', { axis: 'z' })); antenna(h, -0.75, 1.1, -1.6, 1.9); }
    if (f === 'unie') both((s) => h.box(0.1, 0.6, 0.6, s * 0.75, 1.4, -1.45, TEAM, { tz: 0.5, sz: -0.2, rz: -s * 0.3 }));
    if (f === 'dynastie') h.box(1.9, 0.35, 0.25, 0, 0.75, 1.85, st.metal);
    if (f === 'duna') both((s) => { h.box(0.12, 0.12, 2.2, s * 0.78, 1.75, -0.6, st.metal); h.box(0.12, 0.7, 0.12, s * 0.78, 1.42, -1.65, st.metal); });
    if (f === 'imperium') h.box(1.9, 0.75, 0.2, 0, 0.75, 1.95, st.metal, { rx: -0.3 });
    t.cyl(0.4, 0.34, 0.3, lod ? 6 : 10, 0, 0.15, 0, st.dark); t.box(0.34, 0.36, 0.7, 0, 0.45, 0.05, st.metal); t.box(0.9, 0.55, 0.08, 0, 0.5, 0.35, TEAM); both((s) => t.cyl(0.06, 0.05, 1.2, lod ? 4 : 7, s * 0.12, 0.5, 0.95, st.dark, { axis: 'z' }));
    return { hull: h, turret: t, at: [0, 1.25, -0.75], muzzle: [0, 0.5, 1.6] };
  };
}
function flak(f) {
  const st = LOOK[f];
  return (lod) => {
    const h = new Builder(), t = new Builder();
    if (f === 'duna' || f === 'unie') wheels(h, lod, st, [-1.5, 0, 1.5], 1.12, 0.55); else tracks(h, lod, { x: 1.15, w: 0.5, h: 0.8, len: 4.1, color: st.dark });
    h.box(2.0, 0.65, 4.1, 0, 0.98, 0, st.body, { tx: 0.9, tz: 0.9 }); h.box(1.6, 0.4, 0.9, 0, 1.45, 1.3, TEAM, { tx: 0.85, tz: 0.7, sz: -0.1 });
    t.cyl(0.8, 0.7, 0.4, lod ? 7 : 12, 0, 0.2, 0, st.dark); t.box(1.0, 0.6, 1.1, 0, 0.6, -0.1, st.body, { tx: 0.8 }); t.box(0.8, 0.12, 0.8, 0, 0.95, -0.1, TEAM);
    both((s) => { t.box(0.4, 0.55, 0.95, s * 0.78, 0.62, 0.05, st.metal); for (const y of lod < 2 ? [0.48, 0.76] : [0.62]) t.cyl(0.075, 0.065, 1.7, lod ? 4 : 7, s * 0.78, y + 0.42, 1.15, st.dark, { axis: 'z', rx: -0.38 }); });
    if (lod === 0) { t.cyl(0.05, 0.05, 0.6, 5, 0, 1.25, -0.5, st.dark); t.box(1.0, 0.4, 0.08, 0, 1.6, -0.5, st.metal, { rx: 0.25 }); for (let i = -2; i <= 2; i++) t.box(0.04, 0.4, 0.05, i * 0.2, 1.6, -0.45, st.dark, { rx: 0.25, flat: 1 }); h.box(1.35, 0.3, 0.08, 0, 1.5, 1.72, '#1d2a30', { rx: -0.5 }); grille(h, 0, 1.32, -1.5, 1.2, 0.8); both((s) => { lamp(h, s * 0.75, 1.1, 2.0); h.box(0.3, 0.34, 1.0, s * 1.05, 1.35, -0.9, st.body); h.box(0.26, 0.26, 0.5, s * 0.78, 1.0, -0.4, '#5b6148'); for (const y of [0.48, 0.76]) t.cyl(0.11, 0.11, 0.22, 7, s * 0.78, y + 0.72, 1.86, '#26282c', { axis: 'z', rx: -0.38 }); }); hatch(h, 0, 1.64, 1.2, 0.24); antenna(h, 0.8, 1.3, -1.8, 1.8); }
    return { hull: h, turret: t, at: [0, 1.25, -0.5], muzzle: [0, 1.4, 1.9] };
  };
}
// Vrtulník: trup míří dopředu, "věž" je točící se rotor.
function heli(f) {
  const st = LOOK[f];
  return (lod) => {
    const h = new Builder(), t = new Builder(), n = lod === 0 ? 10 : 6;
    h.box(1.25, 1.15, 3.1, 0, 0, 0.4, st.body, { tx: 0.75, tz: 0.82 }); h.box(0.95, 0.7, 1.0, 0, 0.12, 1.75, '#1d2a30', { tx: 0.7, tz: 0.5, sz: -0.2 }); h.box(1.32, 0.26, 2.4, 0, -0.12, 0.2, TEAM);
    h.box(0.4, 0.45, 2.7, 0, 0.22, -2.4, st.body, { tz: 1 }); h.box(0.12, 1.15, 0.7, 0, 0.75, -3.6, TEAM, { tz: 0.6, sz: -0.2 }); h.cyl(0.55, 0.55, 0.06, n, 0.2, 0.62, -3.55, st.dark, { axis: 'x' });
    if (lod === 0) { h.box(0.98, 0.05, 0.05, 0, 0.36, 1.75, st.dark); h.box(0.05, 0.5, 0.7, 0, 0.3, 1.8, st.dark, { rx: -0.5 }); both((s) => { h.cyl(0.24, 0.2, 1.3, 8, s * 0.42, 0.62, -0.35, st.dark, { axis: 'z' }); h.cyl(0.16, 0.2, 0.3, 8, s * 0.42, 0.62, -1.1, '#8d9196', { axis: 'z' }); h.box(0.06, 0.5, 0.06, s * 0.6, -0.72, 0.9, '#55585e'); h.box(0.06, 0.5, 0.06, s * 0.6, -0.72, -0.5, '#55585e'); h.box(0.7, 0.07, 0.35, s * 0.45, 0.3, -2.9, st.body); h.box(0.06, 0.55, 0.8, s * 0.62, 0.05, 0.4, st.dark); }); h.ball(0.24, 0, -0.45, 1.75, st.dark); h.cyl(0.05, 0.05, 0.6, 6, 0, -0.5, 2.05, '#55585e', { axis: 'z' }); h.moving([2, 0.62, -3.55, 9], () => { for (let i = 0; i < 2; i++) h.box(0.03, 1.5, 0.12, 0.27, 0.62, -3.55, '#2c3034', { rx: i * 1.57, flat: 1 }); }); h.cyl(0.07, 0.07, 0.05, 6, 0, 0.62, -2.2, '#ff5a3c'); }
    const wing = f === 'imperium' ? 1.5 : f === 'unie' ? 1.7 : 1.35;
    both((s) => { h.box(wing, 0.14, 0.75, s * (0.5 + wing / 2), -0.1, 0.05, f === 'unie' ? TEAM : st.metal, { rz: s * (f === 'unie' ? 0.18 : -0.08) }); h.cyl(0.24, 0.24, 1.1, n, s * (0.35 + wing), -0.3, 0.1, st.dark, { axis: 'z' }); if (lod === 0) { h.box(0.1, 0.1, 2.2, s * 0.6, -0.95, 0.2, st.dark); for (let i = 0; i < 6; i++) h.cyl(0.05, 0.05, 0.04, 5, s * (0.35 + wing) + Math.cos(i * 1.047) * 0.13, -0.3 + Math.sin(i * 1.047) * 0.13, 0.67, '#7b7f86', { axis: 'z' }); h.cyl(0.07, 0.03, 0.9, 6, s * (0.1 + wing), -0.36, 0.25, '#8d9196', { axis: 'z' }); } });
    h.cyl(0.16, 0.16, 0.5, 6, 0, 0.75, 0.1, st.dark);
    for (let i = 0; i < 2; i++) t.box(0.26, 0.05, 6.4, 0, 0, 0, '#2c3034', { ry: (i * Math.PI) / 2, flat: 1 }); t.cyl(0.24, 0.24, 0.2, 7, 0, 0, 0, st.metal);
    return { hull: h, turret: t, at: [0, 1.05, 0.1], muzzle: [0, -0.3, 1.2], spin: true };
  };
}
for (const f of Object.keys(LOOK)) { MODELS['strelec_' + f] = soldier(f, false); MODELS['raketak_' + f] = soldier(f, true); MODELS['dzip_' + f] = jeep(f); MODELS['protiletadlo_' + f] = flak(f); MODELS['vrtulnik_' + f] = heli(f); }

// ---- Zvláštní jednotky frakcí ----
// Dron Unie: ploché křídlo se dvěma rotory
MODELS.zvlastni_unie = (lod) => {
  const st = LOOK.unie, h = new Builder(), t = new Builder(), n = lod === 0 ? 14 : 7;
  h.box(0.7, 0.4, 1.9, 0, 0, 0.1, st.body, { tx: 0.6, tz: 0.7 }); h.box(0.4, 0.2, 0.3, 0, 0.02, 0.95, st.glow); both((s) => { h.box(1.0, 0.1, 0.7, s * 0.75, 0.05, 0, TEAM, { tz: 0.6 }); h.cyl(0.62, 0.62, 0.16, n, s * 1.45, 0.08, 0, st.dark); h.cyl(0.52, 0.52, 0.18, n, s * 1.45, 0.08, 0, st.metal); });
  if (lod === 0) { both((s) => { for (let i = 0; i < 6; i++) h.box(0.03, 0.06, 0.5, s * 1.45, 0.2, 0, st.dark, { ry: i * 1.047, flat: 1 }); h.cyl(0.05, 0.05, 0.5, 5, s * 0.3, -0.35, 0.1, '#55585e', { rz: s * 0.4 }); h.box(0.06, 0.06, 0.9, s * 0.42, -0.58, 0.1, '#55585e'); h.cyl(0.06, 0.06, 0.05, 6, s * 2.05, 0.1, 0, s < 0 ? '#ff5a3c' : '#5fd0ff'); }); h.ball(0.16, 0, -0.18, 0.62, '#1d2a30'); grille(h, 0, 0.21, -0.35, 0.36, 0.6, 4); }
  h.box(0.08, 0.45, 0.4, 0, 0.3, -0.75, TEAM, { tz: 0.5, sz: -0.12 }); h.cyl(0.06, 0.05, 0.8, 6, 0, -0.24, 0.7, st.dark, { axis: 'z' }); t.box(0.1, 0.05, 0.9, 0, 0, 0, '#2c3034');
  return { hull: h, turret: t, at: [0, 0.32, 0], muzzle: [0, -0.24, 1.2], spin: true };
};
// Samohybné dělo Dynastie: dlouhá hlaveň zvednutá k nebi
MODELS.zvlastni_dynastie = (lod) => {
  const st = LOOK.dynastie, h = new Builder(), t = new Builder(); tracks(h, lod, { x: 1.35, w: 0.7, h: 0.95, len: 5.2, color: st.dark, wheels: 6, wheel: '#5c5340' });
  h.box(2.3, 0.7, 5.0, 0, 1.05, 0, st.body, { tx: 0.92, tz: 0.94 }); h.box(2.0, 0.6, 1.1, 0, 1.6, 1.8, TEAM, { tx: 0.9, tz: 0.8 }); both((s) => h.box(0.3, 0.9, 0.3, s * 0.95, 0.5, -2.7, st.metal, { rx: 0.5 }));
  if (lod === 0) { both((s) => { lamp(h, s * 0.8, 1.55, 2.45, 0.12); h.box(0.7, 0.07, 4.9, s * 1.36, 1.06, 0, st.body); h.box(0.45, 0.35, 1.2, s * 1.36, 1.28, -1.2, st.body); h.cyl(0.05, 0.05, 1.8, 5, s * 1.36, 1.15, 0.6, '#39352c', { axis: 'z' }); }); h.box(1.6, 0.3, 0.06, 0, 1.72, 2.32, '#1d2a30', { rx: -0.3 }); hatch(h, 0.5, 1.92, 1.7, 0.24); h.box(2.4, 0.9, 0.16, 0, 0.6, -3.05, st.metal, { rx: 0.4 }); grille(h, 0, 1.42, 0.7, 1.5, 0.7); }
  if (lod === 0) { hatch(t, -0.45, 1.31, -0.4, 0.26); t.box(1.4, 0.5, 0.5, 0, 0.8, -1.2, '#6d6650'); both((s) => { t.cyl(0.09, 0.09, 1.7, 7, s * 0.34, 1.35, 1.0, '#8d9196', { axis: 'z', rx: -0.42 }); smokes(t, s * 0.8, 1.0, 0.3, s); }); t.cyl(0.34, 0.34, 1.3, 9, 0, 1.18, 0.75, st.body, { axis: 'z', rx: -0.42 }); antenna(t, 0.7, 1.2, -0.9, 2); }
  t.cyl(0.95, 0.8, 0.5, lod ? 7 : 12, 0, 0.2, 0, st.dark); t.box(1.6, 0.9, 1.5, 0, 0.75, -0.3, st.body, { tx: 0.85 }); t.box(1.3, 0.12, 1.2, 0, 1.25, -0.3, TEAM); t.cyl(0.24, 0.17, 5.4, lod ? 6 : 10, 0, 1.9, 2.4, st.dark, { axis: 'z', rx: -0.42 }); t.cyl(0.3, 0.3, 0.5, lod ? 6 : 10, 0, 2.95, 4.75, st.metal, { axis: 'z', rx: -0.42 });
  return { hull: h, turret: t, at: [0, 1.35, -1.1], muzzle: [0, 3.05, 5.0] };
};
// Raketová bugina Duny: trubkový rám a dvojice raketnic
MODELS.zvlastni_duna = (lod) => {
  const st = LOOK.duna, h = new Builder(), t = new Builder(); wheels(h, lod, st, [-1.3, 1.45], 1.05, 0.58); h.box(1.1, 0.4, 3.3, 0, 0.8, 0, st.body, { tx: 0.8, tz: 0.85 }); h.box(0.95, 0.3, 0.9, 0, 1.1, 1.0, TEAM, { tz: 0.6 });
  both((s) => { h.box(0.1, 0.1, 1.5, s * 0.55, 1.75, -0.1, st.metal); h.box(0.1, 0.8, 0.1, s * 0.55, 1.38, 0.6, st.metal, { rx: -0.3 }); h.box(0.1, 0.8, 0.1, s * 0.55, 1.38, -0.8, st.metal); }); h.box(0.7, 0.4, 0.06, 0, 1.3, 0.75, '#1d2a30', { rx: -0.5 });
  if (lod === 0) { both((s) => { lamp(h, s * 0.4, 1.2, 1.48); h.cyl(0.05, 0.05, 1.3, 6, s * 0.75, 0.75, 1.1, st.metal, { rz: s * 1.1 }); h.cyl(0.05, 0.05, 0.6, 6, s * 0.8, 1.0, -1.1, '#8d9196', { rz: s * 0.5 }); h.cyl(0.08, 0.1, 0.8, 7, s * 0.3, 1.05, -1.8, '#8d9196', { axis: 'z' }); lamp(h, s * 0.3, 1.88, 0.62, 0.08); h.box(0.36, 0.5, 0.12, s * 0.27, 1.3, -0.35, '#39352c', { rx: -0.2 }); }); h.box(0.8, 0.5, 0.9, 0, 0.95, -1.2, '#39434f'); cans(h, -0.1, 1.35, -1.55, 2, '#6b5a3a'); antenna(h, -0.5, 1.75, -0.8, 2); }
  t.cyl(0.35, 0.3, 0.3, 7, 0, 0.1, 0, st.dark); both((s) => { t.box(0.5, 0.5, 1.5, s * 0.5, 0.5, 0.1, TEAM, { rx: -0.15 }); if (lod < 2) for (const y of [0.4, 0.68]) t.cyl(0.1, 0.1, 0.2, 6, s * 0.5, y + 0.08, 0.9, st.dark, { axis: 'z' }); });
  return { hull: h, turret: t, at: [0, 1.55, -1.1], muzzle: [0.5, 0.65, 1.1] };
};
// Obří tank Impéria: čtyři pásy a dvě hlavně
MODELS.zvlastni_imperium = (lod) => {
  const st = LOOK.imperium, h = new Builder(), t = new Builder(); tracks(h, lod, { x: 2.1, w: 1.1, h: 1.35, len: 6.4, color: st.dark, wheels: 6, wheel: '#55585e' });
  h.box(3.4, 1.5, 6.0, 0, 1.55, 0, st.body, { tx: 0.92, tz: 0.9 }); h.box(5.6, 1.3, 0.35, 0, 0.85, 3.6, '#303237', { rx: -0.25 }); h.box(5.6, 0.2, 0.4, 0, 0.3, 3.8, TEAM); both((s) => { h.box(1.2, 0.2, 5.4, s * 2.1, 1.5, 0, TEAM); h.cyl(0.32, 0.28, 1.8, lod ? 6 : 9, s * 1.1, 3.0, -2.5, st.dark); });
  t.box(3.0, 1.4, 3.2, 0, 0.7, -0.2, st.body, { tx: 0.82, tz: 0.82 }); t.box(2.2, 0.2, 0.12, 0, 0.95, 1.3, st.glow); t.box(2.2, 0.16, 2.2, 0, 1.46, -0.2, TEAM); both((s) => { t.cyl(0.27, 0.25, 3.4, lod ? 6 : 10, s * 0.55, 0.5, 2.8, st.dark, { axis: 'z' }); t.cyl(0.36, 0.36, 0.5, lod ? 6 : 10, s * 0.55, 0.5, 4.3, st.metal, { axis: 'z' }); });
  if (lod === 0) { hatch(t, -0.7, 1.55, -0.6, 0.42); hatch(t, 0.6, 1.55, -0.9, 0.32); antenna(t, 1.0, 1.4, -1.0, 2.2); t.box(0.5, 0.4, 0.7, 0.7, 1.75, 0.2, st.dark); both((s) => { t.cyl(0.05, 0.05, 1.2, 6, 0.7 + s * 0.12, 1.8, 1.0, '#26282c', { axis: 'z' }); t.box(0.2, 0.8, 2.2, s * 1.42, 0.7, -0.2, st.dark); smokes(t, s * 1.2, 1.35, 0.6, s); lamp(h, s * 1.2, 2.1, 2.85, 0.17); h.cyl(0.36, 0.36, 0.2, 9, s * 1.1, 3.8, -2.5, TEAM); h.cyl(0.13, 0.13, 1.9, 7, s * 1.7, 1.2, 3.0, '#8d9196', { axis: 'z', rx: 0.2 }); h.box(0.8, 0.5, 1.6, s * 2.1, 1.85, -1.4, st.body); for (const z of [-2, -1, 0, 1, 2]) h.box(0.1, 0.7, 0.16, s * 2.68, 1.25, z, st.metal); }); grille(h, 0, 2.34, -2.3, 1.8, 0.9, 6); for (let i = 0; i < 11; i++) h.box(0.3, 0.26, 0.12, -2.5 + i * 0.5, 0.25, 4.02, '#8d9196', { rx: -0.25 }); }
  return { hull: h, turret: t, at: [0, 2.3, -0.3], muzzle: [0.55, 0.5, 4.7] };
};

export function buildModel(type) {
  const lods = [[0, 0], [0, 0.5], [1, 1], [2, 1]].map(([lod, d]) => { setDetail(d); const m = MODELS[type](lod); return { hull: m.hull.build(m.spin || m.sea ? 50 : 0), turret: m.turret.build(m.spin || m.sea ? 50 : m.at[1]), at: m.at, muzzle: m.muzzle, spin: !!m.spin }; });
  return { lods, at: lods[0].at, muzzle: lods[0].muzzle, spin: lods[0].spin, half: ((q) => (q.computeBoundingBox(), [q.boundingBox.max.x, q.boundingBox.max.z]))(lods[2].hull) };
}

// Materiál, který míchá pevné barvy modelu s barvou hráče.
// kind: 'kov' (pancíř) nebo 'zed' (stěny budov)
export function teamMaterial(kind = 'kov') {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, map: kind === 'zed' ? tex.zed : tex.kov, normalMap: kind === 'zed' ? tex.nZed : tex.nKov, normalScale: new THREE.Vector2(0.75, 0.75), envMapIntensity: 1 });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, shared);
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
        attribute float aTeam, aAnim; attribute vec4 aMat; attribute vec4 aRig; varying vec3 vO; varying vec4 vM; varying float vTm; uniform float uTime;`)
      .replace('#include <color_vertex>', `#include <color_vertex>
        vM = aMat; vO = position; vTm = aTeam;
        #ifdef USE_INSTANCING_COLOR
          vColor.rgb = mix(color.rgb, mix(vec3(dot(instanceColor.rgb, vec3(0.3, 0.6, 0.1))), instanceColor.rgb, 0.86) * 0.8, aTeam);
        #endif`)
      .replace('#include <begin_vertex>', `vec3 transformed = position;
        if (aRig.x > 0.5) { float a; vec2 c = aRig.yz;
          if (aRig.x > 6.5) { a = aAnim * aRig.w + uTime * 1.5; vec2 d = position.xy - c; transformed.xy = c + vec2(d.x * cos(a) - d.y * sin(a), d.x * sin(a) + d.y * cos(a)); } // lodní šroub
          else if (aRig.x > 2.5 && aRig.x < 3.5) { a = uTime * aRig.w; vec2 d = position.xz - c; transformed.xz = c + vec2(d.x * cos(a) - d.y * sin(a), d.x * sin(a) + d.y * cos(a)); }
          else if (aRig.x > 4.0 && aRig.x < 5.0) transformed.z += mod(aAnim, fract(aRig.x)) * aRig.y;
          else { a = aRig.x < 1.5 ? sin(aAnim) * aRig.w : aRig.x < 2.5 ? aAnim * aRig.w : mod(aAnim, fract(aRig.x)) * aRig.w; vec2 d = position.yz - c; transformed.yz = c + vec2(d.x * cos(a) - d.y * sin(a), d.y * cos(a) + d.x * sin(a)); } }`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vO; varying vec4 vM; varying float vTm; vec4 pT; float pD;')
      .replace('#include <map_fragment>', 'pT = texture2D(map, vMapUv);')
      .replace('#include <color_fragment>', `float lit = step(0.3, vM.z); diffuseColor.rgb *= vColor.rgb; vec3 base = diffuseColor.rgb; diffuseColor.rgb *= mix(pT.r * 1.12, 1.0, lit); vec4 nz = texture2D(uCl, vMapUv * 0.61 + 0.2);
        float chip = pT.b * (1.0 - lit) * step(0.2, dot(base, vec3(0.4))) ; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.16, 0.15, 0.14), chip * ${kind === 'zed' ? '0.35' : '0.6'});
        pD = smoothstep(${kind === 'zed' ? '1.7, 0.1' : '1.25, 0.05'}, vO.y + vM.w + (nz.g - 0.5) * 1.3) * (0.35 + 0.65 * nz.b) * (1.0 - lit); pD = clamp(pD + smoothstep(0.62, 0.85, nz.r) * 0.22 * step(vM.w, 20.0), 0.0, ${kind === 'zed' ? '0.55' : '0.72'}); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.27, 0.205, 0.13) * (0.7 + 0.6 * nz.b), pD);`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(vM.x * (0.62 + 0.75 * pT.g) + pD * 0.45, 0.05, 1.0);')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = clamp(vM.y + chip * 0.4, 0.0, 1.0) * (1.0 - pD);')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += base * vM.z * (0.92 + 0.08 * sin(uTime * 3.0 + vO.x));');
  };
  return m;
}
