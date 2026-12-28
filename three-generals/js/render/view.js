// Scéna, kamera, světla a hlavní vykreslování.
import * as THREE from 'three';
import { HALF, createMap } from '../sim/map.js';
import { buildTerrain } from './terrain.js';
import { UnitsView } from './units.js';
import { Effects } from './effects.js';
import { BuildingsView } from './buildings.js';
import { BUILDINGS, BUILDING_KEYS, UNITS, ALTITUDE } from '../sim/data.js';
import { WEAPONS, BLASTS, POWER_KEYS, unpackWreck } from '../net/snapshot.js';
import { cellAt } from '../sim/fog.js';
import { updateFog } from './warfog.js';

export class View {
  constructor(canvas) {
    this.canvas = canvas;
    const r = (this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' }));
    r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap; r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.12;
    this.ratio = Math.min(2, window.devicePixelRatio || 1);
    const s = (this.scene = new THREE.Scene()), sky = '#c5d0cf'; s.background = new THREE.Color(sky); s.fog = new THREE.Fog(sky, 150, 420);
    s.add(new THREE.HemisphereLight('#dfeaf2', '#8a7a55', 1.55));
    this.sun = new THREE.DirectionalLight('#ffeccb', 2.9); this.sun.castShadow = true; this.sun.shadow.mapSize.set(2048, 2048); this.sun.shadow.bias = -0.0004; this.sun.shadow.normalBias = 0.06; s.add(this.sun, this.sun.target);
    this.camera = new THREE.PerspectiveCamera(38, 1, 1, 700);
    this.cam = { x: 0, z: 0, d: 62, gx: 0, gz: 0, gd: 62 }; this.orbit = null; this.size = { w: 1, h: 1 };
    this.setMap('jezero');
    this.marks = Array.from({ length: 10 }, () => { const m = new THREE.Mesh(new THREE.RingGeometry(0.72, 1, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ transparent: true, depthTest: false })); m.visible = false; m.renderOrder = 4; m.t = 9; s.add(m); return m; }); this.markI = 0;
    // Kruhy: mířená schopnost (bílý) a místa dopadu ničivých zbraní (rudé)
    const ring = (c) => { const m = new THREE.Mesh(new THREE.RingGeometry(0.965, 1, 72).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: c, transparent: true, depthTest: false, opacity: 0.9 })); m.visible = false; m.renderOrder = 6; m.frustumCulled = false; s.add(m); return m; };
    this.aim = ring('#ffffff'); this.drops = Array.from({ length: 4 }, () => { const a = ring('#ff3b24'), b = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 60, 6), new THREE.MeshBasicMaterial({ color: '#ff3b24', transparent: true, opacity: 0.6, depthWrite: false })); b.position.y = 30; a.add(b); return a; });
    this.sound = null; this.ray = new THREE.Raycaster(); this.tmp = new THREE.Vector3(); this.wreckN = -1; this.wreckV = -1; this.avg = 16; this.slow = 0; this.auto = true;
    this.resize(); addEventListener('resize', () => this.resize());
  }
  setMap(id) {
    if (this.mapId === id) return; this.mapId = id; this.map = createMap(id);
    if (this.world) this.scene.remove(this.world);
    this.world = new THREE.Group(); this.scene.add(this.world); this.world.add(buildTerrain(this.map));
    this.units = new UnitsView(this.world, this.map); this.base = new BuildingsView(this.world, this.map, this.units); this.fx = new Effects(this.world, this.map.heightAt);
  }
  resize() {
    const w = innerWidth, h = innerHeight; this.size = { w, h };
    this.renderer.setPixelRatio(this.ratio); this.renderer.setSize(w, h, false); this.camera.aspect = w / h; this.camera.clearViewOffset(); this.camera.updateProjectionMatrix();
  }

  // ---- Kamera ----
  jump(x, z, d) { const c = this.cam; c.gx = c.x = x; c.gz = c.z = z; if (d) c.gd = c.d = d; this.limit(); c.x = c.gx; c.z = c.gz; }
  look(x, z) { this.cam.gx = x; this.cam.gz = z; this.limit(); }
  pan(dx, dz) { this.cam.gx += dx; this.cam.gz += dz; this.limit(); }
  zoom(k) { this.cam.gd = Math.min(135, Math.max(24, this.cam.gd * k)); }
  limit() { const m = HALF - 6, c = this.cam; c.gx = Math.min(m, Math.max(-m, c.gx)); c.gz = Math.min(m, Math.max(-m, c.gz)); }
  placeCamera(dt) {
    const c = this.cam, k = Math.min(1, dt * 14); c.x += (c.gx - c.x) * k; c.z += (c.gz - c.z) * k; c.d += (c.gd - c.d) * k;
    const o = this.orbit, cam = this.camera;
    if (o) { o.t = (o.t || 0) + dt; o.a = 0.25 + Math.sin(o.t * 0.12) * 0.4; if (!cam.view?.enabled) cam.setViewOffset(this.size.w, this.size.h, -this.size.w * 0.15, 0, this.size.w, this.size.h); const y = this.map.heightAt(o.x, o.z); cam.position.set(o.x + Math.sin(o.a) * o.r, y + o.h, o.z + Math.cos(o.a) * o.r); cam.lookAt(o.x, y + 1.6, o.z); this.focus = { x: o.x, z: o.z, d: 30 }; }
    else {
      if (cam.view?.enabled) cam.clearViewOffset();
      const p = 0.86 + ((c.d - 24) / 111) * 0.24, y = Math.max(0, this.map.heightAt(c.x, c.z) * 0.3), s = this.fx.shake ** 2 * 0.7;
      cam.position.set(c.x + (Math.random() - 0.5) * s, y + Math.sin(p) * c.d + (Math.random() - 0.5) * s, c.z + Math.cos(p) * c.d); cam.lookAt(c.x, y, c.z); this.focus = { x: c.x, z: c.z, d: c.d };
    }
    cam.updateMatrixWorld();
    const f = this.focus, R = Math.min(120, 16 + f.d * 0.85), sh = this.sun.shadow.camera, step = (R * 2) / 2048;
    if (sh.right !== R) { sh.left = -R; sh.right = R; sh.top = R; sh.bottom = -R; sh.near = 10; sh.far = 320; sh.updateProjectionMatrix(); }
    const sx = Math.round(f.x / step) * step, sz = Math.round((f.z - f.d * 0.1) / step) * step; this.sun.target.position.set(sx, 0, sz); this.sun.position.set(sx - 70, 125, sz - 55);
  }

  // ---- Převody mezi obrazovkou a mapou ----
  screen(x, y, z) { const v = this.tmp.set(x, y, z).project(this.camera); return { x: (v.x + 1) / 2 * this.size.w, y: (1 - v.y) / 2 * this.size.h, ok: v.z < 1 }; }
  unitScreen(u) { return this.screen(u.x, u.def.air ? u.view?.y ?? this.units.flightY(u) : this.map.heightAt(u.x, u.z) + 1.1, u.z); }
  ground(mx, my) {
    this.ray.setFromCamera({ x: (mx / this.size.w) * 2 - 1, y: 1 - (my / this.size.h) * 2 }, this.camera); const { origin: o, direction: d } = this.ray.ray;
    if (d.y > -0.02) return null;
    let a = Math.max(0, (o.y - 30) / -d.y), b = a;
    for (let i = 0; i < 400; i++) { b = a + 1; if (o.y + d.y * b <= this.map.heightAt(o.x + d.x * b, o.z + d.z * b)) break; a = b; }
    for (let i = 0; i < 8; i++) { const m = (a + b) / 2; if (o.y + d.y * m <= this.map.heightAt(o.x + d.x * m, o.z + d.z * m)) b = m; else a = m; }
    const L = HALF - 1; return { x: Math.min(L, Math.max(-L, o.x + d.x * b)), z: Math.min(L, Math.max(-L, o.z + d.z * b)) };
  }
  // Budova pod kurzorem: průsečík paprsku s kvádrem budovy
  pickBuilding(mx, my, list) {
    this.ray.setFromCamera({ x: (mx / this.size.w) * 2 - 1, y: 1 - (my / this.size.h) * 2 }, this.camera); const o = this.ray.ray.origin, d = this.ray.ray.direction; let best = null, bt = Infinity;
    for (const b of list) {
      if (b.gone || !b.vis) continue; const r = b.def.radius, y = b.y || 0; let a = 0, e = Infinity;
      for (const [p, v, lo, hi] of [[o.x, d.x, b.x - r, b.x + r], [o.y, d.y, y, y + b.def.tall * (0.3 + 0.6 * b.prog)], [o.z, d.z, b.z - r, b.z + r]]) { const t0 = (lo - p) / v, t1 = (hi - p) / v; a = Math.max(a, Math.min(t0, t1)); e = Math.min(e, Math.max(t0, t1)); }
      if (a <= e && a < bt) { bt = a; best = b; }
    }
    return best;
  }
  setAim(p, r) { this.aim.visible = !!p; if (p) { this.aim.position.set(p.x, this.map.heightAt(p.x, p.z) + 0.6, p.z); this.aim.scale.set(r, 1, r); } }
  // Hlasitost podle vzdálenosti od středu obrazu
  noise(kind, x, z, k = 1) { if (!this.sound || !this.focus) return; const d = Math.hypot(x - this.focus.x, z - this.focus.z), far = 40 + this.focus.d; if (d < far * 1.6) this.sound.play(kind, k * Math.max(0.04, 1 - d / (far * 1.6)) ** 1.5, (x - this.focus.x) / far); }
  mark(x, z, color) { const m = this.marks[this.markI++ % 10]; m.position.set(x, this.map.heightAt(x, z) + 0.3, z); m.material.color.set(color); m.t = 0; m.visible = true; }

  // ---- Snímek ----
  reset(players) { this.units.setPlayers(players); this.base.setPlayers(players); this.base.setRubble([]); this.base.setGhost('', '', null); this.base.setFlag(null); this.base.ores(new Map()); this.fx.clear(); this.wreckN = -1; this.units.setWrecks([]); }
  frame(dt, units, state, cw) {
    this.placeCamera(dt);
    if (cw) {
      for (const e of cw.takeEvents()) this.event(e, cw);
      if (cw.wrecks.length !== this.wreckN || cw.version !== this.wreckV) { this.wreckN = cw.wrecks.length; this.wreckV = cw.version; this.units.setWrecks(cw.wrecks); }
      this.base.setRubble(cw.rubble); this.base.ores(cw.deposits);
    }
    updateFog(cw?.fog || null, dt); this.fx.lit = cw?.fog ? (x, z) => cw.fog.now[cellAt(x, z)] === 1 : null;
    this.units.update(units, this.camera, dt, state, this.size);
    this.base.update(cw ? [...cw.blds.values()] : [], this.camera, dt, state, this.fx, !!cw?.paused);
    if (cw && !cw.paused) for (const u of units) if (u.speed > 2 && u.view.vis && !u.def.air && !u.def.walk && (u.view.dust -= dt * u.speed) < 0) { u.view.dust = 2.6; this.fx.dust(u.x - Math.sin(u.h) * 2, u.z - Math.cos(u.h) * 2); }
    // Místa dopadu a písečné bouře
    const g = cw?.g, now = cw?.renderT || 0; this.drops.forEach((m, i) => { const s = g?.st[i]; m.visible = !!s && s[3] > now; if (m.visible) { const k = 20 + Math.sin(now / 90) * 2.5; m.position.set(s[1], this.map.heightAt(s[1], s[2]) + 0.8, s[2]); m.scale.set(k, 1, k); } });
    if (g && !cw.paused) for (const [x, z, r, until] of g.zn) if (until > now && (!this.fx.lit || this.fx.lit(x, z))) this.fx.storm(x, z, r, dt);
    for (const m of this.marks) if (m.visible) { m.t += dt; const k = m.t / 0.55; if (k >= 1) m.visible = false; else { const s = 2.6 - k * 1.7; m.scale.set(s, 1, s); m.material.opacity = 1 - k * k; } }
    if (!cw?.paused) this.fx.update(dt, (this.size.h * this.ratio) / (2 * Math.tan((this.camera.fov * Math.PI) / 360)));
    this.renderer.render(this.scene, this.camera); this.adapt(dt);
  }
  event(e, cw) {
    if (e[0] === 's') {
      const u = cw.units.get(e[1]) || cw.blds.get(e[1]), p = u?.view?.m.lengthSq() ? u.view.m.clone() : new THREE.Vector3(e[2] / 10, this.map.heightAt(e[2] / 10, e[3] / 10) + 1.8, e[3] / 10);
      const x = e[4] / 10, z = e[5] / 10, d = Math.hypot(x - p.x, z - p.z) || 1, t = cw.units.get(e[8]); if (u?.view) u.view.kick = 1;
      this.fx.muzzle(p, (x - p.x) / d, (z - p.z) / d, u?.def.walk || u?.def.role === 'dzip' ? -1 : ['tank_dynastie', 'zvlastni_dynastie', 'zvlastni_imperium'].includes(u?.type) ? 1 : 0); this.noise(u?.def.weapon || 'granat', p.x, p.z); this.fx.shell(p, x, z, e[6] / 1000, { kind: u?.def.weapon, to: t, y: e[7] ? this.airY(t, x, z) : undefined });
    } else if (e[0] === 'h') {
      const x = e[1] / 10, z = e[2] / 10, w = WEAPONS[e[4]], t = cw.units.get(e[3]), y = e[5] ? this.airY(t, x, z) : undefined;
      this.noise(['kulky', 'kulomet', 'protiletadlo', 'obranaletadel'].includes(w) ? 'tik' : 'zasah', x, z, 0.6);
      if (['kulky', 'kulomet', 'protiletadlo', 'obranaletadel'].includes(w)) this.fx.ping(x, y ?? this.map.heightAt(x, z) + 1.1, z, !!e[5]); else this.fx.hit(x, z, e[3] > 0, y);
    }
    else if (e[0] === 'b') { const x = e[1] / 10, z = e[2] / 10, k = BLASTS[e[4]]; this.fx.blast(x, z, e[3] / 10, k, e[5]); if (e[5] && this.sound) this.sound.play('obri', 0.35); this.noise(k === 'paprsek' ? 'paprsek' : e[5] ? 'obri' : 'vybuch', x, z); }
    else if (e[0] === 'g') { for (let i = 0; i < 16; i++) this.fx.dust(e[1] / 10 + (Math.random() - 0.5) * 4, e[2] / 10 + (Math.random() - 0.5) * 4); this.noise('prach', e[1] / 10, e[2] / 10); }
    else if (e[0] === 'c') { const x = e[1] / 10, z = e[2] / 10; this.fx.sparkle(x, this.map.heightAt(x, z) + 0.5, z, [1, 0.8, 0.3], 8); this.noise('penize', x, z, 0.6); }
    else if (e[0] === 'l') { const u = cw.units.get(e[1]); if (u) { this.fx.sparkle(u.x, (u.view?.y ?? 0) + 1, u.z, [1, 0.85, 0.35], 18); this.noise('hodnost', u.x, u.z, 0.8); } }
    else if (e[0] === 'p') { const x = e[3] / 10, z = e[4] / 10; if (POWER_KEYS[e[2]] === 'oprava') for (let i = 0; i < 14; i++) { const a = i * 0.45, r = 3 + (i % 4) * 3.5; this.fx.sparkle(x + Math.cos(a) * r, this.map.heightAt(x, z) + 0.8, z + Math.sin(a) * r, [0.5, 1, 0.55], 5); } this.noise(['nalet', 'drony', 'pruzkum'].includes(POWER_KEYS[e[2]]) ? 'prelet' : 'signal', x, z); }
    else if (e[0] === 'r') { this.noise(e[5] ? 'prach' : 'vybuch', e[3] / 10, e[4] / 10, 1.2); const def = BUILDINGS[BUILDING_KEYS[e[2]]], x = e[3] / 10, z = e[4] / 10, b = cw.razed.get(e[1]); cw.razed.delete(e[1]); if (b) this.base.collapse(b, e[5]); if (!e[5]) this.fx.collapse(x, z, def.radius); else for (let i = 0; i < 14; i++) this.fx.dust(x + (Math.random() - 0.5) * def.size * 2, z + (Math.random() - 0.5) * def.size * 2); }
    else if (e[0] === 'k' && UNITS[unpackWreck(e, 1).type].walk) { this.fx.fall(e[4] / 10, e[5] / 10); this.noise('prach', e[4] / 10, e[5] / 10, 0.5); }
    else if (e[0] === 'k') { this.noise('vybuch', e[4] / 10, e[5] / 10); const near = this.focus ? Math.hypot(e[4] / 10 - this.focus.x, e[5] / 10 - this.focus.z) : 0, s = this.fx.shake; this.fx.explode(e[4] / 10, e[5] / 10, UNITS[unpackWreck(e, 1).type].air ? this.airY(null, e[4] / 10, e[5] / 10) : undefined); if (near > 60) this.fx.shake = s; }
  }
  airY(u, x, z) { return u?.view?.fy ?? Math.max(0, this.map.heightAt(x, z)) * 0.75 + ALTITUDE; }
  // Když počítač nestíhá, sniž rozlišení, ne plynulost.
  adapt(dt) {
    if (dt > 0.1) return; this.avg += (dt * 1000 - this.avg) * 0.05;
    this.slow = this.avg > 19 ? this.slow + dt : 0;
    if (this.auto && this.slow > 1.5 && this.ratio > 1) { this.ratio = Math.max(1, this.ratio - 0.25); this.slow = 0; this.avg = 16; this.resize(); }
  }
}
