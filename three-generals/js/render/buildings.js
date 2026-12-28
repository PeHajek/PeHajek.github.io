// Modely a vykreslení budov, naleziští a trosek. Každá frakce staví vlastním slohem.
import * as THREE from 'three';
import { BUILDINGS, BUILDING_KEYS, FACTIONS } from '../sim/data.js';
import { Builder, teamMaterial } from './models.js';
import { fogged } from './warfog.js';

const T = 'team';
// Sloh frakce: barvy a tvar střechy
const STYLE = {
  // Unie: bílé čisté plochy a křídla
  unie: { wall: '#e4eaf1', dark: '#39434f', trim: '#a9b7c6', glow: '#7fdcff',
    roof(b, w, d, y, lod) { b.box(w * 0.98, 0.5, d * 0.98, 0, y + 0.25, 0, '#cdd8e4', { tx: 0.86, tz: 0.86 }); b.box(w * 0.5, 0.16, d * 0.5, 0, y + 0.55, 0, T); if (lod < 2) for (const s of [-1, 1]) b.box(0.22, 1.9, d * 0.42, s * w * 0.44, y + 0.95, -d * 0.2, T, { tz: 0.45, sz: -0.5, rz: -s * 0.3 }); } },
  // Dynastie: dvoustupňová střecha se zlatými rohy
  dynastie: { wall: '#46704a', dark: '#1d211f', trim: '#d9a934', glow: '#ffcf5a',
    roof(b, w, d, y, lod) { b.box(w * 1.16, 0.75, d * 1.16, 0, y + 0.37, 0, T, { tx: 0.72, tz: 0.72 }); b.box(w * 0.62, 0.6, d * 0.62, 0, y + 1.0, 0, '#46704a'); b.box(w * 0.84, 0.7, d * 0.84, 0, y + 1.6, 0, T, { tx: 0.35, tz: 0.35 }); if (lod < 2) for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.box(0.3, 0.75, 0.3, sx * w * 0.56, y + 0.45, sz * d * 0.56, '#d9a934', { tx: 0.3, tz: 0.3, rz: -sx * 0.35, rx: sz * 0.35 }); } },
  // Duna: oblé kupole a tyrkysové pásy
  duna: { wall: '#d3a05a', dark: '#6d4a24', trim: '#22b8ae', glow: '#58e0d6',
    roof(b, w, d, y, lod) { const r = Math.min(w, d) * 0.46, n = lod === 0 ? 14 : 8; b.cyl(r * 1.06, r * 1.06, 0.3, n, 0, y + 0.15, 0, '#22b8ae'); b.cyl(r, r * 0.78, r * 0.42, n, 0, y + 0.3 + r * 0.21, 0, '#e2b777'); b.cyl(r * 0.78, r * 0.12, r * 0.3, n, 0, y + 0.3 + r * 0.57, 0, T); if (lod < 2) b.cyl(0.08, 0.02, 1.5, 5, 0, y + r * 0.72 + 1, 0, '#6d4a24'); } },
  // Impérium: těžké hranoly s rudými průzory
  imperium: { wall: '#4b4e54', dark: '#26282c', trim: '#7b7f86', glow: '#ff3b30',
    roof(b, w, d, y, lod) { b.box(w * 1.06, 0.6, d * 1.06, 0, y + 0.3, 0, '#303237'); b.box(w * 0.7, 1.1, d * 0.7, 0, y + 1.1, 0, '#4b4e54', { tx: 0.8, tz: 0.8 }); b.box(w * 0.5, 0.2, d * 0.5, 0, y + 1.75, 0, T); if (lod < 2) for (const s of [-1, 1]) b.box(0.5, 1.7, 0.5, s * w * 0.45, y + 1.1, -d * 0.42, '#26282c', { tx: 0.7, tz: 0.7 }); } },
};
for (const f in STYLE) STYLE[f].id = f;
const slab = (b, s, st) => b.box(s, 1.6, s, 0, -0.62, 0, st.dark, { tx: 0.97, tz: 0.97 });
function door(b, st, w, h, z) { b.box(w + 0.5, h + 0.3, 0.3, 0, h / 2 + 0.15, z, st.dark); b.box(w, h, 0.34, 0, h / 2, z + 0.02, st.trim); }

const KIND = {
  velitelstvi(b, st, lod) {
    slab(b, 11.6, st); b.box(9.4, 3.0, 8.2, 0, 1.6, -0.6, st.wall, { tx: 0.94, tz: 0.94 }); b.box(9.0, 0.4, 0.2, 0, 2.3, 3.45, st.glow); door(b, st, 2.4, 1.9, 3.5);
    b.box(4.8, 2.6, 4.4, 0, 4.3, -1, st.wall, { tx: 0.9, tz: 0.9 }); st.roof(b, 4.8, 4.4, 5.6, lod); b.box(4.4, 0.45, 0.2, 0, 4.7, 1.12, st.glow);
    for (const s of [-1, 1]) { b.box(1.7, 3.8, 1.7, s * 4.3, 1.9, 2.9, st.dark, { tx: 0.8, tz: 0.8 }); b.box(1.5, 0.3, 1.5, s * 4.3, 3.9, 2.9, T); }
    if (lod === 0) { b.cyl(0.1, 0.06, 3.2, 6, 3.4, 4.7, -3.2, st.dark); b.cyl(0.15, 1.1, 0.5, 10, 3.4, 6.2, -3.2, st.trim, { rx: 0.7 }); }
  },
  elektrarna(b, st, lod) {
    slab(b, 7.6, st); b.box(6.6, 1.8, 3.0, 0, 1, 1.7, st.wall, { tx: 0.94, tz: 0.9 }); b.box(5.4, 0.3, 0.2, 0, 1.35, 3.2, st.glow);
    const n = lod === 0 ? 14 : 8; for (const s of [-1, 1]) { b.cyl(1.55, 1.1, 2.6, n, s * 1.75, 1.4, -1.6, st.wall); b.cyl(1.1, 1.35, 1.7, n, s * 1.75, 3.5, -1.6, st.wall); b.cyl(1.4, 1.4, 0.35, n, s * 1.75, 4.4, -1.6, T); b.cyl(1.1, 1.1, 0.05, n, s * 1.75, 4.6, -1.6, st.glow); }
    b.box(1.8, 0.9, 1.6, 0, 2.3, 1.7, T, { tx: 0.8, tz: 0.8 }); if (lod === 0) b.cyl(0.25, 0.25, 3.4, 7, 0, 2.6, -1.6, st.trim, { axis: 'x' });
  },
  zpracovna(b, st, lod) {
    slab(b, 9.6, st); b.box(5.2, 3.0, 7.6, -1.9, 1.6, -0.4, st.wall, { tx: 0.95, tz: 0.95 }); b.box(5.3, 0.5, 7.7, -1.9, 2.5, -0.4, T);
    const n = lod === 0 ? 14 : 8; b.cyl(1.6, 1.6, 4.4, n, 2.7, 2.2, -2.5, st.trim); b.cyl(1.7, 1.7, 0.4, n, 2.7, 3.3, -2.5, T); b.cyl(1.6, 0.5, 0.9, n, 2.7, 4.85, -2.5, st.wall);
    b.box(3.4, 0.5, 3.6, 2.6, 0.45, 2.5, st.dark); b.box(2.6, 0.2, 2.8, 2.6, 0.78, 2.5, '#5fd6e8'); door(b, st, 2.6, 1.8, 3.4);
    b.cyl(0.42, 0.36, 5.4, 8, -3.4, 4.0, -2.6, st.dark); if (lod === 0) { b.box(0.8, 0.8, 5, 1.1, 3.5, 0.2, st.dark, { rx: 0.35 }); b.cyl(0.46, 0.46, 0.3, 8, -3.4, 6.4, -2.6, T); }
  },
  tovarna(b, st, lod) {
    slab(b, 9.6, st); b.box(8.8, 3.1, 8.2, 0, 1.65, -0.3, st.wall, { tx: 0.95, tz: 0.95 }); door(b, st, 4.6, 2.5, 3.85); b.box(5.6, 0.35, 0.35, 0, 2.95, 3.95, st.glow);
    for (const z of [-2.9, 0, 2.6]) b.box(8.2, 1.1, 1.8, 0, 3.65, z - 0.4, T, { tz: 0.2, sz: -0.75 });
    if (lod < 2) for (const s of [-1, 1]) { b.box(0.7, 2.6, 6.8, s * 4.45, 1.5, -0.3, st.dark, { tx: 0.6 }); b.cyl(0.4, 0.34, 2.2, 8, s * 3.2, 5, -3.6, st.dark); }
    if (lod === 0) for (let i = -2; i <= 2; i++) b.box(0.5, 0.06, 1.1, i, 0.22, 4.4, i % 2 ? st.dark : '#e8c24a');
  },
  vyzkum(b, st, lod) {
    slab(b, 7.6, st); b.box(6.4, 2.4, 6.2, 0, 1.3, 0, st.wall, { tx: 0.86, tz: 0.86 }); b.box(5.7, 0.35, 5.6, 0, 1.75, 0, st.glow); door(b, st, 1.8, 1.6, 2.95); st.roof(b, 4.4, 4.2, 2.5, lod);
    const n = lod === 0 ? 12 : 7; b.cyl(0.3, 0.2, 2.6, 6, 2.5, 3.4, -2.3, st.dark); b.cyl(0.3, 1.5, 0.7, n, 2.5, 4.9, -2.3, st.trim, { rx: 0.6, rz: -0.3 });
  },
  kasarna(b, st, lod) {
    slab(b, 7.6, st); for (const s of [-1, 1]) { b.box(2.8, 2.1, 6.2, s * 1.85, 1.15, -0.3, st.wall, { tx: 0.95 }); b.box(3.0, 1.0, 6.4, s * 1.85, 2.7, -0.3, T, { tx: 0.15 }); b.box(1.1, 1.5, 0.2, s * 1.85, 0.9, 2.85, st.dark); b.box(1.8, 0.22, 0.2, s * 1.85, 1.95, 2.86, st.glow); }
    b.box(0.9, 1.5, 5.4, 0, 0.8, -0.5, st.dark); b.box(6.8, 0.5, 0.25, 0, 0.4, 3.5, st.trim); if (lod < 2) { b.cyl(0.09, 0.07, 4.6, 6, 0, 2.4, 3.0, st.dark); b.box(1.5, 0.85, 0.07, 0.8, 4.2, 3.0, T); }
    if (lod === 0) for (let i = 0; i < 5; i++) b.box(0.7, 0.4, 0.4, -3 + i * 0.75, 0.35, 3.1, st.trim);
  },
  letiste(b, st, lod) {
    slab(b, 9.6, st); const n = lod === 0 ? 24 : 12; b.cyl(3.1, 3.1, 0.2, n, 1.4, 0.32, 1.3, '#4a4f55'); b.cyl(2.5, 2.5, 0.06, n, 1.4, 0.46, 1.3, T); b.cyl(2.15, 2.15, 0.06, n, 1.4, 0.5, 1.3, '#4a4f55');
    for (const s of [-1, 1]) b.box(0.4, 0.05, 1.9, 1.4 + s * 0.6, 0.55, 1.3, '#f1ede2'); b.box(1.2, 0.05, 0.4, 1.4, 0.55, 1.3, '#f1ede2');
    b.box(8.6, 2.0, 2.7, 0, 1.15, -3.1, st.wall, { tx: 0.96, tz: 0.8 }); b.box(8.2, 0.35, 2.2, 0, 2.3, -3.1, T); b.box(1.5, 3.4, 1.5, -3.6, 1.8, 0.4, st.wall, { tx: 0.85, tz: 0.85 }); b.box(1.9, 0.8, 1.9, -3.6, 3.8, 0.4, st.glow, { tx: 1.12, tz: 1.12 }); b.box(2.2, 0.2, 2.2, -3.6, 4.3, 0.4, T);
    if (lod === 0) for (const [x, z] of [[-1.4, -1.4], [4.2, -1.4], [4.2, 4.1], [-1.4, 4.1]]) b.box(0.25, 0.35, 0.25, x, 0.35, z, '#ffcf5a');
  },
  protiletadlova(b, st, lod) {
    const n = lod === 0 ? 10 : 6; b.box(3.5, 1.5, 3.5, 0, 0.05, 0, st.dark, { tx: 0.85, tz: 0.85 }); b.box(1.9, 2.5, 1.9, 0, 2.0, 0, st.wall, { tx: 0.75, tz: 0.75 }); b.cyl(1.3, 1.3, 0.3, n, 0, 3.25, 0, T);
    const h = new Builder(); h.box(1.0, 0.8, 1.3, 0, 0.45, -0.1, st.wall); h.box(0.8, 0.12, 0.9, 0, 0.9, -0.1, T); if (lod < 2) h.cyl(0.1, 0.8, 0.35, n, 0, 1.35, -0.6, st.trim, { rx: 0.9 });
    for (const s of [-1, 1]) { h.box(0.5, 0.7, 1.0, s * 0.8, 0.5, 0, st.trim); for (const y of [0.35, 0.7]) h.cyl(0.08, 0.07, 1.9, lod ? 4 : 7, s * 0.8, y + 0.55, 1.15, st.dark, { axis: 'z', rx: -0.5 }); }
    return h;
  },
  // Ničivá zbraň: každá frakce má úplně jinou siluetu
  zbran(b, st, lod) {
    slab(b, 9.6, st); const n = lod === 0 ? 18 : 9;
    if (st.id === 'unie') { b.cyl(3.4, 2.6, 2.2, n, 0, 1.3, 0, st.wall); b.cyl(2.7, 2.7, 0.35, n, 0, 2.5, 0, T); b.cyl(0.6, 0.4, 2.6, 8, 0, 3.8, 0, st.dark); b.cyl(0.6, 3.5, 1.7, n, 0, 5.7, 0, st.trim, { rx: 0.35 }); b.cyl(2.9, 2.9, 0.1, n, 0, 6.55, 0.3, T, { rx: 0.35 }); b.cyl(1.9, 1.9, 0.12, n, 0, 6.6, 0.32, st.dark, { rx: 0.35 }); b.cyl(0.12, 0.05, 3.2, 6, 0, 7.4, 0.8, st.glow, { rx: 0.35 }); } else if (st.id === 'dynastie') {
      b.box(8.4, 1.6, 8.4, 0, 0.9, 0, st.wall, { tx: 0.9, tz: 0.9 }); for (const [x, z] of [[-2, -2], [2, -2], [-2, 2], [2, 2]]) { b.cyl(1.35, 1.35, 0.5, n, x, 1.9, z, T); b.cyl(0.85, 0.85, 3.6, n, x, 3.6, z, '#e6e0cc'); b.cyl(0.85, 0.05, 1.5, n, x, 6.1, z, st.trim); b.cyl(0.88, 0.88, 0.3, n, x, 4.6, z, st.dark); }
    } else if (st.id === 'duna') { b.cyl(4.2, 3.2, 1.8, n, 0, 1.0, 0, st.wall); b.cyl(3.3, 3.3, 0.3, n, 0, 2.0, 0, T); for (let i = 0; i < 4; i++) { const a = (i * Math.PI) / 2 + 0.78; b.box(0.5, 7.2, 0.5, Math.cos(a) * 2.0, 4.6, Math.sin(a) * 2.0, st.dark, { rx: -Math.sin(a) * 0.28, rz: Math.cos(a) * 0.28 }); } b.cyl(0.95, 0.95, 2.4, n, 0, 5.2, 0, st.trim); b.cyl(0.05, 0.9, 2.6, n, 0, 2.9, 0, st.trim); b.box(2.2, 0.6, 2.2, 0, 8.2, 0, T); } else {
      b.box(8.8, 2.2, 8.8, 0, 1.2, 0, st.wall, { tx: 0.86, tz: 0.86 }); b.cyl(2.8, 2.4, 1.2, n, 0, 2.9, 0, st.dark); b.box(2.8, 2.2, 3.2, 0, 4.0, -0.6, st.wall); b.box(2.9, 0.4, 3.3, 0, 4.7, -0.6, T); b.cyl(0.85, 0.62, 8.2, n, 0, 6.2, 2.2, st.dark, { axis: 'z', rx: -0.7 }); b.cyl(0.95, 0.95, 0.9, n, 0, 8.6, 5.0, T, { axis: 'z', rx: -0.7 });
    }
    door(b, st, 1.8, 1.5, 4.45); if (lod < 2) for (const [x, z] of [[-4.2, -4.2], [4.2, -4.2], [-4.2, 4.2], [4.2, 4.2]]) { b.box(0.5, 1.9, 0.5, x, 0.9, z, st.dark); b.box(0.36, 0.3, 0.36, x, 2.0, z, '#ff5a3c'); }
  },
  vez(b, st, lod) {
    if (st.id === 'duna') { b.box(2.2, 1.5, 1.8, 0, 0.55, 2.0, st.dark, { tx: 0.8 }); b.box(1.6, 1.1, 0.3, 0, 0.55, 2.85, '#120d08'); b.box(2.4, 0.25, 1.9, 0, 1.4, 2.0, T, { tx: 0.8 }); } // vchod do tunelu
    const n = lod === 0 ? 10 : 6; b.cyl(1.95, 1.75, 1.7, 8, 0, 0.1, 0, st.dark); b.cyl(1.25, 0.85, 2.4, n, 0, 2.1, 0, st.wall); b.cyl(1.35, 1.35, 0.35, n, 0, 3.2, 0, T);
    const h = new Builder(); h.box(1.7, 0.95, 1.9, 0, 0.5, -0.1, st.wall, { tx: 0.78, tz: 0.8 }); h.box(1.2, 0.12, 1.2, 0, 1.03, -0.1, T); h.box(1.1, 0.18, 0.1, 0, 0.68, 0.82, st.glow);
    for (const s of [-1, 1]) { h.cyl(0.13, 0.11, 2.1, lod ? 5 : 8, s * 0.42, 0.45, 1.75, st.dark, { axis: 'z' }); if (lod === 0) h.cyl(0.19, 0.19, 0.35, 8, s * 0.42, 0.45, 2.65, st.trim, { axis: 'z' }); }
    return h;
  },
};

const CAP = 48;
export class BuildingsView {
  constructor(scene, map, units) {
    this.scene = scene; this.map = map; this.units = units; this.sets = {}; this.mat = fogged(teamMaterial()); this.M = new THREE.Matrix4(); this.T = new THREE.Matrix4(); this.q = new THREE.Quaternion(); this.p = new THREE.Vector3(); this.s = new THREE.Vector3(); this.up = new THREE.Vector3(0, 1, 0);
    this.fr = new THREE.Frustum(); this.pm = new THREE.Matrix4(); this.sph = new THREE.Sphere(new THREE.Vector3(), 9); this.time = 0; this.falling = []; this.rubbleN = -1;
    this.ground = {}; // výška základů
    this.buildOre(); this.buildRubble(); this.buildGhost();
  }
  inst(geo, mat, n, shadow = true) { const i = new THREE.InstancedMesh(geo, mat, n); i.count = 0; i.frustumCulled = false; i.castShadow = i.receiveShadow = shadow; this.scene.add(i); return i; }
  // Modely se skládají, až když jsou poprvé potřeba.
  set(faction, kind) {
    const key = faction + kind; if (this.sets[key]) return this.sets[key];
    const lods = [0, 1, 2].map((lod) => {
      const b = new Builder(), head = KIND[kind](b, STYLE[faction], lod), o = { body: this.inst(b.build(), this.mat, CAP), n: 0 };
      o.body.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(CAP * 3), 3);
      if (head) { o.head = this.inst(head.build(), this.mat, CAP); o.head.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(CAP * 3), 3); }
      return o;
    });
    return (this.sets[key] = lods);
  }
  setPlayers(players) { this.faction = {}; for (const p of players) this.faction[p.slot] = p.faction; this.falling = []; this.rubbleN = -1; }
  baseY(b) {
    if (b.y !== undefined) return b.y; const r = b.def.radius * 0.7, H = this.map.heightAt;
    return (b.y = Math.max(H(b.x, b.z), (H(b.x - r, b.z - r) + H(b.x + r, b.z - r) + H(b.x - r, b.z + r) + H(b.x + r, b.z + r)) / 4));
  }

  // Budova se zřítí: ještě chvíli se kreslí, jak se propadá.
  collapse(b, sold) { this.falling.push({ ...b, t: 0, sold }); }

  update(list, camera, dt, { selB, hoverB }, fx, paused) {
    this.time += dt; this.fr.setFromProjectionMatrix(this.pm.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    for (const k in this.sets) for (const l of this.sets[k]) l.n = 0;
    const draw = (b, rise, tilt, sink) => {
      const y = this.baseY(b); this.sph.center.set(b.x, y + 2, b.z); b.vis = this.fr.intersectsSphere(this.sph); if (!b.vis) return;
      const f = this.faction[b.owner]; if (!f) return; const d = camera.position.distanceTo(this.sph.center), l = this.set(f, b.kind)[d < 75 ? 0 : d < 140 ? 1 : 2]; if (l.n >= CAP) return;
      this.q.setFromAxisAngle(this.p.set(1, 0, 0.6).normalize(), tilt); this.M.compose(this.p.set(b.x, y - sink, b.z), this.q, this.s.set(1, rise, 1)); l.body.setMatrixAt(l.n, this.M);
      const col = this.units.colors[b.owner]; if (col) l.body.setColorAt(l.n, col);
      if (l.head) { this.q.setFromAxisAngle(this.up, b.th || 0); this.M.compose(this.p.set(b.x, y - sink + 3.4 * rise, b.z), this.q, this.s.set(1, rise, 1)); l.head.setMatrixAt(l.n, this.M); if (col) l.head.setColorAt(l.n, col); b.view = b.view || { m: new THREE.Vector3(), kick: 0 }; b.view.m.set(0, 0.45, 2.8).applyMatrix4(this.M); }
      l.n++;
    };
    for (const b of list) {
      const p = b.prog < 1 ? 0.12 + 0.88 * b.prog : 1; draw(b, p, 0, 0); if (!b.vis) continue;
      const y = this.baseY(b), tall = b.def.tall;
      if (fx.lit && !fx.lit(b.x, b.z) && b.id !== hoverB) continue; // v mlze nevíme, co se s budovou děje
      if (b.prog < 1 || b.hp < b.maxHp || b.id === selB || b.id === hoverB) this.units.addBar(b.x, y + tall + 0.8, b.z, b.prog < 1 ? b.prog : b.hp / b.maxHp, this.units.colors[b.owner]);
      if (paused) continue; b.fxT = (b.fxT || 0) - dt; if (b.fxT > 0) continue; b.fxT = 0.16; const r = b.def.radius, R = () => (Math.random() - 0.5) * r * 1.5, k = b.hp / b.maxHp;
      if (b.prog < 1) fx.dust(b.x + R() * 1.3, b.z + R() * 1.3);
      else if (k < 0.3) { fx.fire(b.x + R(), y + tall * 0.5, b.z + R()); fx.smoke(b.x + R(), y + tall * 0.8, b.z + R(), true); } else if (k < 0.6 && Math.random() < 0.6) fx.smoke(b.x + R(), y + tall * 0.7, b.z + R(), true); else if (b.kind === 'elektrarna' && Math.random() < 0.3) fx.smoke(b.x + (Math.random() < 0.5 ? -1.75 : 1.75), y + 4.8, b.z - 1.6, false);
    }
    this.falling = this.falling.filter((b) => (b.t += dt) < 1.3); for (const b of this.falling) { const k = (b.t / 1.3) ** 2; draw(b, 1 - k * 0.55, b.sold ? 0 : k * 0.16, k * b.def.tall * 0.75); }
    for (const k in this.sets) for (const l of this.sets[k]) for (const m of [l.body, l.head]) if (m) { m.count = l.n; m.visible = l.n > 0; if (l.n) { m.instanceMatrix.needsUpdate = true; m.instanceColor.needsUpdate = true; } }
    const sb = selB && list.find((b) => b.id === selB); this.frame.visible = !!sb; if (sb) { const s = sb.def.radius * 2 + 1; this.frame.position.set(sb.x, this.baseY(sb) + 0.3, sb.z); this.frame.scale.set(s, 1, s); }
  }

  // ---- Naleziště krystalů ----
  buildOre() {
    const g = new THREE.InstancedMesh(new THREE.OctahedronGeometry(0.62, 0).scale(1, 1.25, 1), fogged(new THREE.MeshStandardMaterial({ color: '#48c9e6', roughness: 0.25, metalness: 0.55, emissive: '#0c5f78', emissiveIntensity: 0.6, flatShading: true })), this.map.deposits.length * 26);
    const rock = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(1.25, 0), fogged(new THREE.MeshLambertMaterial({ color: '#5d5a58', flatShading: true })), this.map.deposits.length * 6);
    g.castShadow = rock.castShadow = rock.receiveShadow = true; g.frustumCulled = rock.frustumCulled = false; this.ore = g; this.oreLeft = new Map(); this.scene.add(g, rock);
    this.map.deposits.forEach((d, n) => { for (let i = 0; i < 6; i++) { const a = i * 1.05 + n, r = i ? 2 + (i % 2) * 0.7 : 0, x = d.x + Math.cos(a) * r, z = d.z + Math.sin(a) * r, s = i ? 0.75 : 1.25; rock.setMatrixAt(n * 6 + i, this.M.compose(this.p.set(x, this.map.heightAt(x, z) + 0.15, z), this.q.setFromAxisAngle(this.up, a * 3), this.s.set(s, s * 0.7, s))); } });
    for (const d of this.map.deposits) this.setOre(d, 100);
  }
  setOre(d, pct) {
    if (this.oreLeft.get(d.id) === pct) return; this.oreLeft.set(d.id, pct); const n = this.map.deposits.indexOf(d), show = pct <= 0 ? 0 : Math.max(2, Math.ceil(pct * 0.26));
    for (let i = 0; i < 26; i++) { const a = i * 2.4 + n, r = 0.5 + Math.sqrt(i) * 0.72, x = d.x + Math.cos(a) * r, z = d.z + Math.sin(a) * r, s = i < show ? 0.75 + ((i * 7) % 5) * 0.16 : 0; this.ore.setMatrixAt(n * 26 + i, this.M.compose(this.p.set(x, this.map.heightAt(x, z) + 0.75 - r * 0.12, z), this.q.setFromAxisAngle(this.p.clone().set(Math.cos(a), 0.4, Math.sin(a)).normalize(), 0.5 + (i % 4) * 0.3), this.s.set(s, s, s))); }
    this.ore.instanceMatrix.needsUpdate = true;
  }
  ores(deposits) { for (const d of this.map.deposits) this.setOre(d, deposits.get(d.id) ?? 100); }

  // ---- Trosky ----
  buildRubble() { this.rub = this.inst(new THREE.BoxGeometry(1, 1, 1), fogged(new THREE.MeshLambertMaterial({ color: '#57504a', flatShading: true })), 60 * 14); }
  setRubble(list) {
    if (list.length === this.rubbleN) return; this.rubbleN = list.length; let n = 0;
    for (const r of list.slice(-60)) for (let i = 0; i < 14; i++) { const a = i * 2.4 + r.x, q = Math.sqrt(i / 14) * r.size * 0.95, x = r.x + Math.cos(a) * q, z = r.z + Math.sin(a) * q, s = r.size * (0.12 + ((i * 5) % 7) * 0.035); this.rub.setMatrixAt(n++, this.M.compose(this.p.set(x, this.map.heightAt(x, z) + s * 0.2, z), this.q.setFromEuler(new THREE.Euler(i * 0.7, a, i * 0.4)), this.s.set(s * 1.5, s * 0.6, s))); }
    this.rub.count = n; this.rub.instanceMatrix.needsUpdate = true;
  }

  // ---- Náhled stavby a rámeček výběru ----
  buildGhost() {
    this.ghostMat = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.45, depthWrite: false }); this.ghost = new THREE.Mesh(new THREE.BufferGeometry(), this.ghostMat); this.ghost.visible = false; this.ghost.renderOrder = 6;
    this.pad = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.35, depthTest: false })); this.pad.visible = false; this.pad.renderOrder = 5;
    this.frame = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2)), new THREE.LineBasicMaterial({ color: '#b8ff8a' })); this.frame.visible = false;
    this.flag = new THREE.Mesh(new Builder().box(0.12, 3.4, 0.12, 0, 1.7, 0, '#e8e4d8').box(1.5, 0.9, 0.08, 0.8, 2.9, 0, '#b8ff8a').build(), new THREE.MeshBasicMaterial({ vertexColors: true })); this.flag.visible = false; this.scene.add(this.ghost, this.pad, this.frame, this.flag);
  }
  // spot = výsledek pravidel umístění nebo null
  setGhost(faction, kind, spot) {
    this.ghost.visible = this.pad.visible = !!spot; if (!spot) return;
    const key = faction + kind; if (this.ghostKey !== key) { this.ghostKey = key; this.ghost.geometry = this.set(faction, kind)[1].body.geometry; }
    const y = this.map.heightAt(spot.x, spot.z), c = spot.ok ? '#7dff7a' : '#ff5a48', s = BUILDINGS[kind].size * 2; this.ghost.position.set(spot.x, y, spot.z); this.ghostMat.color.set(c); this.pad.material.color.set(c); this.pad.position.set(spot.x, y + 0.25, spot.z); this.pad.scale.set(s, 1, s);
  }
  setFlag(p) { this.flag.visible = !!p; if (p) this.flag.position.set(p.x, this.map.heightAt(p.x, p.z), p.z); }
}
export { BUILDING_KEYS, FACTIONS };
