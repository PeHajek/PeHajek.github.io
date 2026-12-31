// Modely a vykreslení budov, naleziští a trosek. Každá frakce staví vlastním slohem.
import * as THREE from 'three';
import { BUILDINGS, BUILDING_KEYS, FACTIONS, defOf } from '../sim/data.js';
import { Builder, teamMaterial, setDetail, coarseShadow, F } from './models.js';
import { SPECIAL } from './specials.js';
import { both, plate, door, pipe, fan, HAZ, CON } from './parts.js';
import { UNIE } from './base-unie.js';
import { DYNASTIE } from './base-dynastie.js';
import { DUNA } from './base-duna.js';
import { IMPERIUM } from './base-imperium.js';
import { LEVEL2 } from './towers2.js';
import { setWorn } from './terrain.js';
import { stoneGeo } from './plants.js';
import { tex } from './textures.js';
import { sendOnly } from './units.js';
import { fogged } from './warfog.js';
import { WATER_Y, seaDir } from '../sim/map.js';

const T = 'team';
// Barvy frakce pro společné díly
const STYLE = {
  unie: { wall: '#b3b9b7', dark: '#394045', trim: '#8d9196', glow: '#7fdcff' },
  dynastie: { wall: '#77806a', dark: '#1d211f', trim: '#d9a934', glow: '#ffcf5a' },
  duna: { wall: '#c2a27a', dark: '#6d4a24', trim: '#2f9c93', glow: '#58e0d6' },
  imperium: { wall: '#4b4e54', dark: '#26282c', trim: '#7b7f86', glow: '#ff3b30' },
};
for (const f in STYLE) STYLE[f].id = f;
// Budovy každé frakce mají vlastní tvary (base-*.js); společná je jen ničivá zbraň a zvláštní obrana.
const OWN = { unie: UNIE, dynastie: DYNASTIE, duna: DUNA, imperium: IMPERIUM };
// Nábřeží: vzadu plocha, vpředu dvě mola na pilotech a mezi nimi dok. Moře je ve směru +z.
const quay = (b, deck, stone = CON) => { b.box(11.6, 6.4, 5.6, 0, -3.0, -3.0, stone, { tx: 0.99, tz: 0.99 }); b.box(11.3, 0.12, 5.3, 0, 0.24, -3.0, deck); both((s) => { b.box(2.7, 1.0, 6.4, s * 4.45, -0.3, 2.6, stone); b.box(2.9, 0.14, 6.5, s * 4.45, 0.24, 2.6, deck); for (const z of [1.2, 3.4, 5.4]) for (const x of [-1, 1]) b.cyl(0.28, 0.28, 5.4, 7, s * 4.45 + x, -3.3, z, '#4a4742'); }); };
// Odkud se kouří z elektrárny
const SMOKE = { dynastie: [1.75, 4.8, -1.6], imperium: [1.75, 5.8, -1.9] };
const KIND = {
  // Ničivá zbraň: každá frakce má úplně jinou siluetu
  zbran(b, st, lod) {
    plate(b, 9.6, st, lod); const n = lod === 0 ? 18 : 9;
    if (st.id === 'unie') { b.cyl(3.4, 2.6, 2.2, n, 0, 1.3, 0, st.wall); b.cyl(2.7, 2.7, 0.35, n, 0, 2.5, 0, T); b.cyl(0.6, 0.4, 2.6, 8, 0, 3.8, 0, st.dark); b.cyl(0.6, 3.5, 1.7, n, 0, 5.7, 0, st.trim, { rx: 0.35 }); b.cyl(2.9, 2.9, 0.1, n, 0, 6.55, 0.3, T, { rx: 0.35 }); b.cyl(1.9, 1.9, 0.12, n, 0, 6.6, 0.32, st.dark, { rx: 0.35 }); b.cyl(0.12, 0.05, 3.2, 6, 0, 7.4, 0.8, st.glow, { rx: 0.35 }); } else if (st.id === 'dynastie') {
      b.box(8.4, 1.6, 8.4, 0, 0.9, 0, st.wall, { tx: 0.9, tz: 0.9 }); for (const [x, z] of [[-2, -2], [2, -2], [-2, 2], [2, 2]]) { b.cyl(1.35, 1.35, 0.5, n, x, 1.9, z, T); b.cyl(0.85, 0.85, 3.6, n, x, 3.6, z, '#e6e0cc'); b.cyl(0.85, 0.05, 1.5, n, x, 6.1, z, st.trim); b.cyl(0.88, 0.88, 0.3, n, x, 4.6, z, st.dark); }
    } else if (st.id === 'duna') { b.cyl(4.2, 3.2, 1.8, n, 0, 1.0, 0, st.wall); b.cyl(3.3, 3.3, 0.3, n, 0, 2.0, 0, T); for (let i = 0; i < 4; i++) { const a = (i * Math.PI) / 2 + 0.78; b.box(0.5, 7.2, 0.5, Math.cos(a) * 2.0, 4.6, Math.sin(a) * 2.0, st.dark, { rx: -Math.sin(a) * 0.28, rz: Math.cos(a) * 0.28 }); } b.cyl(0.95, 0.95, 2.4, n, 0, 5.2, 0, st.trim); b.cyl(0.05, 0.9, 2.6, n, 0, 2.9, 0, st.trim); b.box(2.2, 0.6, 2.2, 0, 8.2, 0, T); } else {
      b.box(8.8, 2.2, 8.8, 0, 1.2, 0, st.wall, { tx: 0.86, tz: 0.86 }); b.cyl(2.8, 2.4, 1.2, n, 0, 2.9, 0, st.dark); b.box(2.8, 2.2, 3.2, 0, 4.0, -0.6, st.wall); b.box(2.9, 0.4, 3.3, 0, 4.7, -0.6, T); b.cyl(0.85, 0.62, 8.2, n, 0, 6.2, 2.2, st.dark, { axis: 'z', rx: -0.7 }); b.cyl(0.95, 0.95, 0.9, n, 0, 8.6, 5.0, T, { axis: 'z', rx: -0.7 });
    }
    if (lod === 0) { both((s) => { pipe(b, s * 4.2, 0.45, 0, 6.4, 0.18); fan(b, s * 3.6, 0.2, 3.1, 0.4); b.moving([3, s * 4.2, 4.2, 6], () => b.box(0.5, 0.12, 0.12, s * 4.2, 2.25, 4.2, '#ff5a3c')); }); for (let i = 0; i < 9; i++) b.box(0.5, 0.05, 0.5, -4 + i, 0.2, -4.5, i % 2 ? '#26282c' : HAZ, F); }
    door(b, st, 1.8, 1.5, 4.45, lod); if (lod < 2) for (const [x, z] of [[-4.2, -4.2], [4.2, -4.2], [-4.2, 4.2], [4.2, 4.2]]) { b.box(0.5, 1.9, 0.5, x, 0.9, z, st.dark); b.box(0.36, 0.3, 0.36, x, 2.0, z, '#ff5a3c'); }
  },
  ...SPECIAL,
};
// Výška otočné věže nad zemí a ústí hlavně; výsuvná věž zajíždí pod písek.
const HEAD = { minomet: 1.1, vysuvna: 3.3 }, MUZ = { minomet: [0, 2.1, 0.9], vysuvna: [0, -0.74, 3.3] };

const CAP = 48;
export class BuildingsView {
  constructor(scene, map, units) {
    this.scene = scene; this.map = map; this.units = units; this.sets = {}; this.parts = {}; this.mat = fogged(teamMaterial('zed')); this.M = new THREE.Matrix4(); this.T = new THREE.Matrix4(); this.q = new THREE.Quaternion(); this.q2 = new THREE.Quaternion(); this.p = new THREE.Vector3(); this.s = new THREE.Vector3(); this.up = new THREE.Vector3(0, 1, 0);
    this.fr = new THREE.Frustum(); this.pm = new THREE.Matrix4(); this.sph = new THREE.Sphere(new THREE.Vector3(), 9); this.time = 0; this.falling = []; this.rubbleN = -1;
    this.ground = {}; // výška základů
    this.buildRubble(); this.buildGhost();
  }
  inst(geo, mat, n, shadow = true) { const i = new THREE.InstancedMesh(geo, mat, n); i.count = 0; i.frustumCulled = false; i.castShadow = i.receiveShadow = shadow; this.scene.add(i); return i; }
  // Modely se skládají, až když jsou poprvé potřeba.
  // lv = úroveň obrany
  set(faction, kind, lv = 1) { const key = faction + kind + (lv > 1 ? lv : ''); while (!this.sets[key]) this.prepare(faction, kind, lv); return this.sets[key]; }
  // Jeden krok přípravy = jedna úroveň detailů; vrací true, dokud něco zbývá.
  prepare(faction, kind, lv = 1) {
    const key = faction + kind + (lv > 1 ? lv : ''); if (this.sets[key]) return false; const lods = (this.parts[key] ||= []), lod = lods.length;
    setDetail(lod, lod); const b = new Builder(1 / 6), make = lv > 1 && (LEVEL2[faction][kind] || LEVEL2[kind]), head = make ? make(b, STYLE[faction]) : OWN[faction][kind] ? OWN[faction][kind](b, STYLE[faction], quay) : KIND[kind](b, STYLE[faction], lod), o = { body: this.inst(b.build(0), this.mat, CAP), n: 0 };
    o.body.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(CAP * 3), 3);
    if (head) { o.y = head.y ?? HEAD[kind] ?? 3.4; o.muz = head.muz || MUZ[kind] || [0, 0.45, 2.8]; o.head = this.inst(head.build(3.4), this.mat, CAP); o.head.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(CAP * 3), 3); }
    lods.push(o); if (lods.length < 3) return true; for (const i of [0, 1]) for (const k of ['body', 'head']) if (lods[i][k] && lods[i + 1][k]) coarseShadow(lods[i][k], lods[i + 1][k].geometry); this.sets[key] = lods; delete this.parts[key]; return false;
  }
  // Výška plochy letiště pod stojícím letadlem
  deck(x, z) { let y = null; for (const b of this.fields || []) if (Math.abs(b.x - x) <= b.def.radius + 1 && Math.abs(b.z - z) <= b.def.radius + 1) y = this.baseY(b) + 0.24; return y; }
  setPlayers(players) { this.fields = []; this.faction = {}; for (const p of players) this.faction[p.slot] = p.faction; this.falling = []; this.rubbleN = -1; }
  baseY(b) {
    if (b.y !== undefined) return b.y; if (b.def.coast) return (b.y = WATER_Y + 1.15); const r = b.def.radius * 0.7, H = this.map.heightAt;
    if (b.kind === 'letiste') { let m = -9, k = b.def.radius / 3; for (let i = -3; i <= 3; i++) for (let j = -3; j <= 3; j++) m = Math.max(m, H(b.x + i * k, b.z + j * k)); return (b.y = m); } // plocha letiště nesmí nikde zmizet pod kopcem
    return (b.y = Math.max(H(b.x, b.z), (H(b.x - r, b.z - r) + H(b.x + r, b.z - r) + H(b.x - r, b.z + r) + H(b.x + r, b.z + r)) / 4));
  }

  // Budova se zřítí: ještě chvíli se kreslí, jak se propadá.
  collapse(b, sold) { this.falling.push({ ...b, t: 0, sold }); }

  update(list, camera, dt, { selB, hoverB }, fx, paused) {
    this.fields = list.filter((b) => b.kind === 'letiste' && !b.gone); this.time += dt; this.fr.setFromProjectionMatrix(this.pm.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    for (const k in this.sets) for (const l of this.sets[k]) l.n = 0;
    const draw = (b, rise, tilt, sink) => {
      const y = this.baseY(b); this.sph.center.set(b.x, y + 2, b.z); this.sph.radius = b.def.radius > 7 ? 13 : 9; b.vis = this.fr.intersectsSphere(this.sph); if (!b.vis) return;
      const f = b.f || this.faction[b.owner]; if (!f) return; const d = camera.position.distanceTo(this.sph.center), l = this.set(f, b.kind, b.lv)[d < 108 ? 0 : d < 165 ? 1 : 2]; if (l.n >= CAP) return;
      this.q.setFromAxisAngle(this.p.set(1, 0, 0.6).normalize(), tilt); if (b.def.coast) this.q.multiply(this.q2.setFromAxisAngle(this.up, (b.yaw ??= seaDir(b.x, b.z)))); this.M.compose(this.p.set(b.x, y - sink, b.z), this.q, this.s.set(b.small ? 0.625 : 1, rise, b.small ? 0.625 : 1)); l.body.setMatrixAt(l.n, this.M);
      const col = this.units.colors[b.owner]; if (col) l.body.setColorAt(l.n, col);
      if (l.head) { this.q.setFromAxisAngle(this.up, b.th || 0); this.M.compose(this.p.set(b.x, y - sink + l.y * rise - (b.def.popup ? (1 - (b.up ?? 1)) * 3.05 : 0), b.z), this.q, this.s.set(1, rise, 1)); l.head.setMatrixAt(l.n, this.M); if (col) l.head.setColorAt(l.n, col); b.view = b.view || { m: new THREE.Vector3(), kick: 0 }; b.view.m.set(...l.muz).applyMatrix4(this.M); }
      l.n++;
    };
    const key = list.reduce((a, b) => a + b.id * 31 + Math.round(b.x), list.length); if (key !== this.wornKey) { this.wornKey = key; setWorn(list); }
    for (const b of list) {
      if (b.rose && !b.cheer) { b.cheer = 1; if (b.vis) { fx.sparkle(b.x, this.baseY(b) + b.def.tall * 0.7, b.z, [1, 0.85, 0.35], 40); fx.noise?.('hodnost', b.x, b.z, 0.8); } } // dokončené vylepšení
      if (b.def.popup && b.prog >= 1) { if (b.st && b.wasUp === 0) { fx.noise?.('vysun', b.x, b.z); for (let i = 0; i < 12; i++) fx.dust(b.x + (Math.random() - 0.5) * 4, b.z + (Math.random() - 0.5) * 4); } b.wasUp = b.st; }
      if (b.def.popup) { const w = b.prog < 1 ? 1 : (b.st ?? 10) / 10; b.up = b.up === undefined ? w : b.up + Math.max(-dt * 1.4, Math.min(dt * 1.6, w - b.up)); }
      const p = b.prog < 1 ? 0.12 + 0.88 * b.prog : 1; draw(b, p, 0, 0); if (!b.vis) continue;
      const y = this.baseY(b), tall = b.def.popup ? 0.8 + 2.7 * (b.up ?? 1) : b.def.tall;
      if (fx.lit && !fx.lit(b.x, b.z) && b.id !== hoverB) continue; // v mlze nevíme, co se s budovou děje
      if (b.prog < 1 || b.hp < b.maxHp || b.id === selB || b.id === hoverB) this.units.addBar(b.x, y + tall + 0.8, b.z, b.prog < 1 ? b.prog : b.hp / b.maxHp, this.units.colors[b.owner]);
      if (paused) continue; b.fxT = (b.fxT || 0) - dt; if (b.fxT > 0) continue; b.fxT = 0.16; const r = b.def.radius, R = () => (Math.random() - 0.5) * r * 1.5, k = b.hp / b.maxHp;
      if (b.prog < 1) { if (performance.now() - (b.busy || -1e9) < 1500) fx.dust(b.x + R() * 1.3, b.z + R() * 1.3); }
      else if (k < 0.3) { fx.fire(b.x + R(), y + tall * 0.5, b.z + R()); fx.smoke(b.x + R(), y + tall * 0.8, b.z + R(), true); } else if (k < 0.6 && Math.random() < 0.6) fx.smoke(b.x + R(), y + tall * 0.7, b.z + R(), true); else if (b.kind === 'elektrarna' && SMOKE[this.faction[b.owner]] && Math.random() < 0.3) { const [sx, sy, sz] = SMOKE[this.faction[b.owner]]; fx.smoke(b.x + (Math.random() < 0.5 ? -sx : sx), y + sy, b.z + sz, false); }
    }
    this.falling = this.falling.filter((b) => (b.t += dt) < 1.3); for (const b of this.falling) { const k = (b.t / 1.3) ** 2; draw(b, 1 - k * 0.55, b.sold ? 0 : k * 0.16, k * b.def.tall * 0.75); }
    for (const k in this.sets) for (const l of this.sets[k]) for (const m of [l.body, l.head]) if (m) { m.count = l.n; m.visible = l.n > 0; if (l.n) { sendOnly(m.instanceMatrix, l.n); sendOnly(m.instanceColor, l.n); } }
    const sb = selB && list.find((b) => b.id === selB); this.frame.visible = !!sb; if (sb) { const s = sb.def.radius * 2 + 1; this.frame.position.set(sb.x, this.baseY(sb) + 0.3, sb.z); this.frame.scale.set(s, 1, s); }
  }

  // ---- Naleziště krystalů ----
  buildOre(scene) {
    // Krystaly: šestiboké hranoly se špičkou, uvnitř slabě svítí
    const cg = (() => { const p = [], n = [], V = (r, y, i) => { const a = (i / 6) * 6.283; return new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r); }, t = (a, b, c) => { const m = new THREE.Vector3().crossVectors(b.clone().sub(a), c.clone().sub(a)).normalize(); for (const q of [a, b, c]) { p.push(q.x, q.y, q.z); n.push(m.x, m.y, m.z); } }; for (let i = 0; i < 6; i++) { const a = V(0.26, -0.5, i), b = V(0.26, -0.5, i + 1), c = V(0.36, 0.55, i), d = V(0.36, 0.55, i + 1), e = new THREE.Vector3(0.06, 1.15, 0.03); t(a, c, b); t(b, c, d); t(c, e, d); } const g0 = new THREE.BufferGeometry(); g0.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g0.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); return g0; })();
    const cm = new THREE.MeshStandardMaterial({ color: '#2fb4d8', roughness: 0.12, metalness: 0.2, envMapIntensity: 1.6, emissive: '#1590b8' }); cm.onBeforeCompile = (q) => { q.vertexShader = q.vertexShader.replace('#include <common>', '#include <common>\nvarying float vY;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvY=position.y;'); q.fragmentShader = q.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vY;').replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance *= smoothstep(-.4,1.1,vY)*.95+.06; diffuseColor.rgb*=mix(.35,1.1,smoothstep(-.4,.8,vY));'); };
    const g = new THREE.InstancedMesh(cg, fogged(cm), this.map.deposits.length * 26);
    const rock = new THREE.InstancedMesh(stoneGeo(3), fogged(new THREE.MeshStandardMaterial({ map: tex.skala, normalMap: tex.nSkala, roughness: 0.95, color: '#a8a4a0' })), this.map.deposits.length * 6);
    g.castShadow = rock.castShadow = rock.receiveShadow = true; g.frustumCulled = rock.frustumCulled = false; this.ore = g; this.oreLeft = new Map(); scene.add(g, rock);
    this.map.deposits.forEach((d, n) => { for (let i = 0; i < 6; i++) { const a = i * 1.05 + n, r = i ? 2 + (i % 2) * 0.7 : 0, x = d.x + Math.cos(a) * r, z = d.z + Math.sin(a) * r, s = i ? 0.75 : 1.25; rock.setMatrixAt(n * 6 + i, this.M.compose(this.p.set(x, this.map.heightAt(x, z) + 0.15, z), this.q.setFromAxisAngle(this.up, a * 3), this.s.set(s, s * 0.7, s))); } });
    for (const d of this.map.deposits) this.setOre(d, 100);
  }
  setOre(d, pct) {
    if (this.oreLeft.get(d.id) === pct) return; this.oreLeft.set(d.id, pct); const n = this.map.deposits.indexOf(d), show = pct <= 0 ? 0 : Math.max(2, Math.ceil(pct * 0.26));
    for (let i = 0; i < 26; i++) { const a = i * 2.4 + n, r = 0.5 + Math.sqrt(i) * 0.72, x = d.x + Math.cos(a) * r, z = d.z + Math.sin(a) * r, s = i < show ? 0.85 + ((i * 7) % 5) * 0.2 : 0; this.ore.setMatrixAt(n * 26 + i, this.M.compose(this.p.set(x, this.map.heightAt(x, z) + 0.75 - r * 0.12, z), this.q.setFromAxisAngle(this.p.clone().set(Math.cos(a), 0.4, Math.sin(a)).normalize(), 0.5 + (i % 4) * 0.3), this.s.set(s, s, s))); }
    this.ore.instanceMatrix.needsUpdate = true;
  }
  ores(deposits) { for (const d of this.map.deposits) this.setOre(d, deposits.get(d.id) ?? 100); }

  // ---- Trosky ----
  buildRubble() { this.rub = this.inst(stoneGeo(8).scale(0.55, 0.7, 0.55), fogged(new THREE.MeshStandardMaterial({ map: tex.zed, normalMap: tex.nZed, roughness: 0.95, color: '#7a7068' })), 60 * 14); }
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
    const coast = BUILDINGS[kind].coast, y = coast ? WATER_Y + 1.15 : this.map.heightAt(spot.x, spot.z), c = spot.ok ? '#7dff7a' : '#ff5a48', s = defOf(faction, kind).size * 2; this.ghost.position.set(spot.x, y, spot.z); this.ghost.rotation.y = coast ? seaDir(spot.x, spot.z) : 0; this.ghostMat.color.set(c); this.pad.material.color.set(c); this.pad.position.set(spot.x, y + 0.25, spot.z); this.pad.scale.set(s, 1, s);
  }
  setFlag(p) { this.flag.visible = !!p; if (p) this.flag.position.set(p.x, this.map.topAt(p.x, p.z), p.z); }
}
export { BUILDING_KEYS, FACTIONS };
