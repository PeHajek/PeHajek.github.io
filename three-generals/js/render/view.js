// Scéna, kamera, světla a hlavní vykreslování.
import * as THREE from 'three';
import { HALF, WATER_Y, createMap } from '../sim/map.js';
import { WellsView } from './wells.js';
import { buildTerrain } from './terrain.js';
import { UnitsView } from './units.js';
import { Effects } from './effects.js';
import { Fields } from './fields.js';
import { BuildingsView } from './buildings.js';
import { buildBridges } from './bridge.js';
import { BUILDINGS, BUILDING_KEYS, UNITS, ALTITUDE, buildable, upgradeOf } from '../sim/data.js';
import { WEAPONS, BLASTS, POWER_KEYS, unpackWreck } from '../net/snapshot.js';
import { cellAt } from '../sim/fog.js';
import { updateFog, shared } from './warfog.js';
import { bakeTextures, tex } from './textures.js';
import { Post } from './post.js';
import { prepare } from './models.js';
import { buildSky, bakeEnvironment, SUN } from './sky.js';

// Měkký okraj stínu: čtyři vzorky s jedním otočením místo pěti samostatně počítaných (na M1 znatelně levnější, vypadá stejně)
const chunk = THREE.ShaderChunk.shadowmap_pars_fragment, cheap = chunk.replace(/float phi = interleavedGradientNoise\( gl_FragCoord\.xy \) \* PI2;\s*shadow = \([\s\S]*?\) \* 0\.2;/, `float phi = interleavedGradientNoise( gl_FragCoord.xy ) * PI2; vec2 sa = vec2( cos( phi ), sin( phi ) ) * radius, sb = vec2( -sa.y, sa.x );
  shadow = ( texture( shadowMap, vec3( shadowCoord.xy + sa * 0.9, shadowCoord.z ) ) + texture( shadowMap, vec3( shadowCoord.xy - sa * 0.75, shadowCoord.z ) ) + texture( shadowMap, vec3( shadowCoord.xy + sb * 0.6, shadowCoord.z ) ) + texture( shadowMap, vec3( shadowCoord.xy - sb * 0.4, shadowCoord.z ) ) ) * 0.25;`);
THREE.ShaderChunk.shadowmap_pars_fragment = cheap;

const GUNS = ['kulky', 'kulomet', 'vezak', 'protiletadlo', 'obranaletadel', 'clunove', 'odstrelovac']; // zbraně s drobnými zásahy
export class View {
  constructor(canvas) {
    this.canvas = canvas;
    const r = (this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' }));
    r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap; r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.05; r.info.autoReset = true;
    bakeTextures(r); shared.uCl.value = tex.sum; this.post = new Post(r); this.over = new THREE.Scene();
    canvas.addEventListener('webglcontextrestored', () => { bakeTextures(r); this.scene.environment = bakeEnvironment(r); });
    this.dpr = Math.min(2, window.devicePixelRatio || 1); this.ratio = Math.min(1.4, this.dpr); this.miss = 0; this.quality = 'auto'; this.avg = 16; this.slow = 0; this.step = 0;
    const s = (this.scene = new THREE.Scene()), sky = '#b9c4c4'; s.fog = new THREE.Fog(sky, 130, 460); this.sky = buildSky(); s.add(this.sky); s.environment = bakeEnvironment(r); s.environmentIntensity = 0.75;
    s.add(new THREE.HemisphereLight('#c9dcf2', '#7a6a48', 0.85));
    this.sun = new THREE.DirectionalLight('#ffe3b8', 4.1); this.sun.castShadow = true; this.sun.shadow.mapSize.set(2048, 2048); this.sun.shadow.bias = -0.0004; this.sun.shadow.normalBias = 0.06; s.add(this.sun, this.sun.target);
    this.camera = new THREE.PerspectiveCamera(38, 1, 1, 700);
    this.cam = { x: 0, z: 0, d: 62, gx: 0, gz: 0, gd: 62 }; this.orbit = null; this.size = { w: 1, h: 1 };
    this.setMap('jezero');
    this.marks = Array.from({ length: 10 }, () => { const m = new THREE.Mesh(new THREE.RingGeometry(0.72, 1, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ transparent: true, depthTest: false })); m.visible = false; m.renderOrder = 4; m.t = 9; s.add(m); return m; }); this.markI = 0;
    // Kruhy: mířená schopnost (bílý) a místa dopadu ničivých zbraní (rudé)
    const ring = (c) => { const m = new THREE.Mesh(new THREE.RingGeometry(0.965, 1, 72).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: c, transparent: true, depthTest: false, opacity: 0.9 })); m.visible = false; m.renderOrder = 6; m.frustumCulled = false; s.add(m); return m; };
    this.aim = ring('#ffffff'); this.goal = new THREE.Mesh(new THREE.RingGeometry(0.84, 1, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#ff4a30', transparent: true, depthTest: false, opacity: 0.95 })); this.goal.visible = false; this.goal.renderOrder = 6; s.add(this.goal); this.drops = Array.from({ length: 4 }, () => { const a = ring('#ff3b24'), b = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 60, 6), new THREE.MeshBasicMaterial({ color: '#ff3b24', transparent: true, opacity: 0.6, depthWrite: false })); b.position.y = 30; a.add(b); return a; });
    this.reach = [0, 1].map(() => { const N = 96, g = new THREE.BufferGeometry(), ix = []; g.setAttribute('position', new THREE.BufferAttribute(new Float32Array((N + 1) * 9), 3)); g.setAttribute('color', new THREE.BufferAttribute(new Float32Array((N + 1) * 12), 4)); for (let i = 0; i < N; i++) for (const r of [0, 1]) { const a = i * 3 + r; ix.push(a, a + 1, a + 3, a + 1, a + 4, a + 3); } g.setIndex(ix); const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide })); m.visible = false; m.frustumCulled = false; m.renderOrder = 5; s.add(m); return m; });
    this.sound = null; this.ray = new THREE.Raycaster(); this.tmp = new THREE.Vector3(); this.wreckN = -1; this.wreckV = -1; this.auto = true;
    this.resize(); addEventListener('resize', () => this.resize());
  }
  setMap(id) {
    if (this.mapId === id) return; this.mapId = id; this.map = createMap(id);
    // Krajina, naleziště, vrty a mosty se postaví znovu a staré se uvolní; jednotky, budovy a efekty zůstávají.
    if (this.place) { this.scene.remove(this.place); this.place.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); o.dispose?.(); }); }
    const map = this.map, g = (this.place = new THREE.Group()), wet = (x, z) => map.heightAt(x, z) < WATER_Y - 0.1; this.scene.add(g); this.land = buildTerrain(map); g.add(this.land); buildBridges(g, map);
    if (!this.world) {
      this.world = new THREE.Group(); this.scene.add(this.world); this.units = new UnitsView(this.world, map, this.over); this.base = new BuildingsView(this.world, map, this.units);
      this.units.deck = (x, z) => this.base.deck(x, z); this.fx = new Effects(this.world, map.topAt, wet); this.fields = new Fields(this.world, this.fx, map.topAt);
    }
    this.units.map = this.base.map = map; this.fx.h = this.fields.h = map.topAt; this.fx.wet = wet; this.base.buildOre(g); this.wells = new WellsView(g, map, this.units); if (this.ray) this.applyStep();
  }
  resize() {
    const w = innerWidth, h = innerHeight; this.size = { w, h };
    this.renderer.setPixelRatio(this.ratio); this.renderer.setSize(w, h, false); const c = this.canvas; this.post.setSize(c.width, c.height); this.camera.aspect = w / h; this.camera.clearViewOffset(); this.camera.updateProjectionMatrix();
  }

  // ---- Kamera ----
  jump(x, z, d) { const c = this.cam; c.gx = c.x = x; c.gz = c.z = z; if (d) c.gd = c.d = d; this.limit(); c.x = c.gx; c.z = c.gz; }
  look(x, z) { this.cam.gx = x; this.cam.gz = z; this.limit(); }
  pan(dx, dz, soft) { this.cam.gx += dx; this.cam.gz += dz; if (soft) this.cam.soft = 0.5; this.limit(); } // soft = dojezd po skocích kolečka
  zoom(k, soft) { if (soft) this.cam.soft = 0.5; this.cam.gd = Math.min(135, Math.max(24, this.cam.gd * k)); }
  limit() { const m = HALF - 6, c = this.cam; c.gx = Math.min(m, Math.max(-m, c.gx)); c.gz = Math.min(m, Math.max(-m, c.gz)); }
  placeCamera(dt) {
    const c = this.cam; c.soft = Math.max(0, (c.soft || 0) - dt); const k = 1 - Math.exp(-dt * (c.soft ? 7 : 14)); c.x += (c.gx - c.x) * k; c.z += (c.gz - c.z) * k; c.d += (c.gd - c.d) * k;
    const o = this.orbit, cam = this.camera;
    if (o) { o.t = (o.t || 0) + dt; o.a = 0.25 + Math.sin(o.t * 0.12) * 0.4; if (!cam.view?.enabled) cam.setViewOffset(this.size.w, this.size.h, -this.size.w * 0.15, 0, this.size.w, this.size.h); const y = this.map.topAt(o.x, o.z); cam.position.set(o.x + Math.sin(o.a) * o.r, y + o.h, o.z + Math.cos(o.a) * o.r); cam.lookAt(o.x, y + 1.6, o.z); this.focus = { x: o.x, z: o.z, d: 30 }; }
    else {
      if (cam.view?.enabled) cam.clearViewOffset();
      const p = 0.86 + ((c.d - 24) / 111) * 0.24, y = Math.max(0, this.map.topAt(c.x, c.z) * 0.3), s = this.fx.shake ** 2 * 0.35;
      cam.position.set(c.x + (Math.random() - 0.5) * s, y + Math.sin(p) * c.d + (Math.random() - 0.5) * s, c.z + Math.cos(p) * c.d); cam.lookAt(c.x, y, c.z); this.focus = { x: c.x, z: c.z, d: c.d };
    }
    cam.updateMatrixWorld();
    const f = this.focus, R = Math.min(120, 16 + f.d * 0.85), sh = this.sun.shadow.camera, step = (R * 2) / 2048;
    if (sh.right !== R) { sh.left = -R; sh.right = R; sh.top = R; sh.bottom = -R; sh.near = 10; sh.far = 320; sh.updateProjectionMatrix(); }
    const sx = Math.round(f.x / step) * step, sz = Math.round((f.z - f.d * 0.1) / step) * step; this.sun.target.position.set(sx, 0, sz); this.sun.position.set(sx + SUN.x * 150, SUN.y * 150, sz + SUN.z * 150);
  }

  // ---- Převody mezi obrazovkou a mapou ----
  screen(x, y, z) { const v = this.tmp.set(x, y, z).project(this.camera); return { x: (v.x + 1) / 2 * this.size.w, y: (1 - v.y) / 2 * this.size.h, ok: v.z < 1 }; }
  unitScreen(u) { return this.screen(u.x, u.def.air ? u.view?.y ?? this.units.flightY(u) : u.def.sub && u.view?.y ? u.view.y + 0.9 : (u.def.sea ? WATER_Y : this.map.topAt(u.x, u.z)) + 1.1, u.z); }
  ground(mx, my) {
    this.ray.setFromCamera({ x: (mx / this.size.w) * 2 - 1, y: 1 - (my / this.size.h) * 2 }, this.camera); const { origin: o, direction: d } = this.ray.ray;
    if (d.y > -0.02) return null;
    let a = Math.max(0, (o.y - 30) / -d.y), b = a;
    for (let i = 0; i < 400; i++) { b = a + 1; if (o.y + d.y * b <= this.map.topAt(o.x + d.x * b, o.z + d.z * b)) break; a = b; }
    for (let i = 0; i < 8; i++) { const m = (a + b) / 2; if (o.y + d.y * m <= this.map.topAt(o.x + d.x * m, o.z + d.z * m)) b = m; else a = m; }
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
  setAim(p, r) { this.aim.visible = !!p; if (p) { this.aim.position.set(p.x, this.map.topAt(p.x, p.z) + 0.6, p.z); this.aim.scale.set(r, 1, r); } }
  // Kruh dostřelu věže: kopíruje terén, k okraji sílí. list = [{ x, z, r, color }]
  setTarget(o) { const m = this.goal; m.visible = !!o; if (o) { m.position.set(o.x, this.map.topAt(o.x, o.z) + 0.5, o.z); m.scale.setScalar(o.r * (1 + 0.06 * Math.sin(performance.now() / 160))); } } // určený cíl střílny
  setReach(list) {
    this.reach.forEach((m, k) => {
      const o = list[k]; m.visible = !!o; if (!o) return; const key = [o.x, o.z, o.r, o.color, this.mapId].join(); if (m.key === key) return; m.key = key;
      const p = m.geometry.attributes.position, c = m.geometry.attributes.color, col = new THREE.Color(o.color), n = p.count / 3;
      for (let i = 0; i < n; i++) { const a = (i / (n - 1)) * Math.PI * 2; [[o.r - 3.2, 0], [o.r - 0.35, 0.3], [o.r, 1]].forEach(([r, al], j) => { const x = o.x + Math.cos(a) * r, z = o.z + Math.sin(a) * r, L = HALF - 1, cx = Math.min(L, Math.max(-L, x)), cz = Math.min(L, Math.max(-L, z)); p.setXYZ(i * 3 + j, x, this.map.topAt(cx, cz) + 0.4, z); c.setXYZW(i * 3 + j, col.r, col.g, col.b, al); }); }
      p.needsUpdate = c.needsUpdate = true;
    });
  }
  // Hlasitost podle vzdálenosti od středu obrazu
  noise(kind, x, z, k = 1) { if (!this.sound || !this.focus) return; const d = Math.hypot(x - this.focus.x, z - this.focus.z), far = 40 + this.focus.d; if (d < far * 1.6) this.sound.play(kind, k * Math.max(0.04, 1 - d / (far * 1.6)) ** 1.5, (x - this.focus.x) / far, d / (far * 1.6)); }
  mark(x, z, color) { const m = this.marks[this.markI++ % 10]; m.position.set(x, this.map.topAt(x, z) + 0.3, z); m.material.color.set(color); m.t = 0; m.visible = true; }

  // ---- Snímek ----
  reset(players) { this.units.setPlayers(players); this.base.setPlayers(players); this.base.setRubble([]); this.base.setGhost('', '', null); this.base.setFlag(null); this.setReach([]); this.base.ores(new Map()); this.fx.clear(); this.fields.clear(); this.land.plants.reset(); this.fresh = true; this.base.wornKey = ''; this.teams = Object.fromEntries(players.map((p) => [p.slot, p.team])); this.wreckN = -1; this.units.setWrecks([]); this.warm = players.filter((p) => p.faction).flatMap((p) => [...Object.keys(UNITS).filter((t) => t.endsWith('_' + p.faction)).map((t) => () => { if (!this.units.models[t] && !prepare(t)) return true; this.units.model(t); }), ...buildable(p.faction).flatMap((k) => [1, 2].slice(0, upgradeOf(k) ? 2 : 1).map((lv) => () => this.base.prepare(p.faction, k, lv)))]); }
  frame(dt, units, state, cw) {
    this.placeCamera(dt); const w0 = performance.now(); while (this.warm?.length && performance.now() - w0 < 5) if (this.warm[0]() !== true) this.warm.shift(); // modely se chystají postupně dopředu
    if (cw) {
      for (const e of cw.takeEvents()) this.event(e, cw);
      if (cw.wrecks.length !== this.wreckN || cw.version !== this.wreckV) { this.wreckN = cw.wrecks.length; this.wreckV = cw.version; this.units.setWrecks(cw.wrecks); }
      this.base.setRubble(cw.rubble); this.base.ores(cw.deposits);
    }
    updateFog(cw?.fog || null, dt); this.fx.noise = (...a) => this.noise(...a); this.fx.lit = cw?.fog ? (x, z) => cw.fog.now[cellAt(x, z)] === 1 : null;
    this.units.update(units, this.camera, dt, state, this.size);
    this.base.update(cw ? [...cw.blds.values()] : [], this.camera, dt, state, this.fx, !!cw?.paused);
    this.wells.update(cw?.wells, this.camera, dt, !!cw?.paused);
    if (cw && !cw.paused) for (const u of units) if (u.speed > 2 && u.view.vis && !u.def.air && !u.def.walk && !u.def.sea && (u.view.dust -= dt * u.speed) < 0) { u.view.dust = 1.4; this.trail(u); if (Math.random() < 0.6) this.fx.dust(u.x - Math.sin(u.h) * 2, u.z - Math.cos(u.h) * 2); }
    if (cw && !cw.paused) this.land.plants.update(units, dt);
    if (cw) { this.fields.update([...cw.blds.values()], units, dt, this.teams || {}, cw.paused); this.fx.domes = this.fields.list; if (!cw.paused && units.some((u) => u.fl & 128 && u.view?.vis)) this.noise('magnet', this.focus.x, this.focus.z, 0.5); }
    // Lodě: brázda a pěna u přídě, u ponořené ponorky jen slabé bublinky
    if (cw && !cw.paused) for (const u of units) if (u.def.sea && u.view.vis && u.speed > 1 && (u.view.dust -= dt * u.speed) < 0) { u.view.dust = 0.9; this.trail(u); const R = u.def.radius, s = Math.sin(u.h), c = Math.cos(u.h); if (u.def.sub) { const p = this.units.model(u.type).at[2]; for (const q of [-1, 1]) this.fx.spray(u.x + s * p, u.z + c * p, (c * q - s * 0.5) * 0.9, (-s * q - c * 0.5) * 0.9, 0.24); } /* pěna za periskopem */ else for (const q of [-1, 1]) this.fx.spray(u.x + s * R * 1.25 + c * q * R * 0.3, u.z + c * R * 1.25 - s * q * R * 0.3, (c * q + s * 0.3) * u.speed * 0.16, (-s * q + c * 0.3) * u.speed * 0.16, 0.5 + R * 0.16); }
    // Buldozer při stavění svařuje: jiskry před radlicí
    if (cw && !cw.paused) for (const u of units) if (u.fl & 32 && u.def.dozer && u.view.vis && Math.random() < dt * 9) { const x = u.x + Math.sin(u.h) * 3.6 + Math.random() - 0.5, z = u.z + Math.cos(u.h) * 3.6 + Math.random() - 0.5; this.fx.ping(x, this.map.topAt(u.x, u.z) + 1 + Math.random() * 1.6, z); }
    // Oprava u továrny a léčení u kasáren: zelené jiskřičky
    if (cw && !cw.paused) for (const u of units) if (u.fl & 65536 && u.view?.vis && Math.random() < dt * 1.6) this.fx.sparkle(u.x, (u.view.y ?? 0) + (u.def.walk ? 0.6 : 1.2), u.z, [0.45, 1, 0.5], 4);
    // Zamaskovaný hacker se sotva znatelně třpytí (vidí to jen jeho strana nebo nepřítel těsně u něj)
    if (cw && !cw.paused) for (const u of units) if (u.def.cloak && u.fl & 4 && u.view?.vis && Math.random() < dt * 2.5) this.fx.sparkle(u.x, (u.view.y ?? 0) + 0.8, u.z, [0.3, 0.95, 0.7], 2);
    // Místa dopadu a písečné bouře
    const g = cw?.g, now = cw?.renderT || 0; this.drops.forEach((m, i) => { const s = g?.st[i]; m.visible = !!s && s[3] > now; if (m.visible) { const k = (s[5] || 20) + Math.sin(now / 90) * 1.5; m.position.set(s[1], this.map.topAt(s[1], s[2]) + 0.8, s[2]); m.scale.set(k, 1, k); } });
    if (g && !cw.paused) for (const [x, z, r, until] of g.zn) if (until > now && (!this.fx.lit || this.fx.lit(x, z))) this.fx.storm(x, z, r, dt);
    for (const m of this.marks) if (m.visible) { m.t += dt; const k = m.t / 0.55; if (k >= 1) m.visible = false; else { const s = 2.6 - k * 1.7; m.scale.set(s, 1, s); m.material.opacity = 1 - k * k; } }
    if (!cw?.paused) this.fx.update(dt, (this.size.h * this.ratio) / (2 * Math.tan((this.camera.fov * Math.PI) / 360)));
    shared.uTime.value += dt; this.sky.material.uniforms.uT.value = shared.uTime.value; this.land.grass.update(this.focus.x, this.focus.z - this.focus.d * 0.16, this.focus.d);
    if (this.fresh && cw) { this.fresh = false; this.renderer.setRenderTarget(this.post.main); this.renderer.compile(this.scene, this.camera); this.renderer.setRenderTarget(null); for (const p of this.renderer.info.programs) p.getUniforms(); } // i zatím skryté efekty se připraví hned, ne až při prvním výbuchu
    this.post.render(this.scene, this.camera, this.over); this.adapt(dt);
  }
  event(e, cw) {
    if (e[0] === 's') {
      const u = cw.units.get(e[1]) || cw.blds.get(e[1]), salvo = e[10] === 2, mg = e[10] === 1 && u?.def.mg, W = mg ? mg.weapon : salvo ? 'baraz' : e[7] && u?.def.aa ? u.def.aa.weapon : u?.def.weapon, at = mg ? u.view?.mg : u?.view?.m, p = at?.lengthSq() ? at.clone() : new THREE.Vector3(e[2] / 10, this.map.topAt(e[2] / 10, e[3] / 10) + 1.8, e[3] / 10);
      const x = e[4] / 10, z = e[5] / 10, d = Math.hypot(x - p.x, z - p.z) || 1, t = cw.units.get(e[8]); if (mg && u.view) u.view.mgA = { a: Math.atan2(x - p.x, z - p.z), t: 1.5 }; else if (u?.view) u.view.kick = 1;
      if (salvo && u?.view) { u.view.gun = -(u.view.gun || 1); p.x += Math.cos(u.h) * 1.9 * u.view.gun; p.z -= Math.sin(u.h) * 1.9 * u.view.gun; } // rakety z levé a pravé raketnice
      if (u?.def.erect && u.view) { u.view.gone = u.def.reload * 0.72; this.fx.liftoff(u.x - Math.sin(u.h) * 2, (u.view.y ?? 0) + 2, u.z - Math.cos(u.h) * 2); } // kolébka je prázdná, než se naloží další raketa
      if (u?.def.twin && u.view && !mg) { u.view.gun = -(u.view.gun || 1); const k = u.def.twin * (u.view.gun - 1), a = u.th; p.x += Math.cos(a) * k; p.z -= Math.sin(a) * k; } // střídá hlavně
      if (u?.def.glide && !u.def.jet) { /* pumy jen vypadnou z trupu */ this.noise('prelet', p.x, p.z, 0.8); } else if (u?.def.sub) this.fx.splash(p.x, p.z, 0.6); else this.fx.muzzle(p, (x - p.x) / d, (z - p.z) / d, mg || u?.def.walk || u?.def.role === 'dzip' ? -1 : ['tank_dynastie', 'zvlastni_dynastie', 'zvlastni_imperium', 'lod_dynastie', 'lod_imperium', 'specialista_dynastie', 'elita_dynastie'].includes(u?.type) || u?.kind === 'minomet' ? 1 : 0, W === 'plazma'); this.noise(W || 'granat', p.x, p.z); this.fx.shell(p, x, z, e[6] / 1000, { kind: W, to: t, team: e[9], y: e[7] ? this.airY(t, x, z) : undefined });
    } else if (e[0] === 'h') {
      const x = e[1] / 10, z = e[2] / 10, w = WEAPONS[e[4]], t = cw.units.get(e[3]), y = e[5] ? this.airY(t, x, z) : undefined;
      this.noise(GUNS.includes(w) ? 'tik' : 'zasah', x, z, 0.6);
      if (GUNS.includes(w)) this.fx.ping(x, y ?? this.map.topAt(x, z) + 1.1, z, !!e[5]); else this.fx.hit(x, z, e[3] > 0, y, w === 'torpedo' || w === 'lodnidelo'); if (w === 'pumy') { this.fx.explode(x, z); this.noise('vybuch', x, z, 0.8); } else if (w === 'baraz') this.fx.pop(x, z); else if (w === 'balistika') { this.fx.blast(x, z, 7, 'raketa'); this.fx.explode(x, z); this.noise('vybuch', x, z, 1.2); } else if (w === 'plazma') this.fx.plasma(x, y ?? this.map.topAt(x, z) + 1, z); else if (w === 'minomet') { this.fx.blast(x, z, 6, 'granat'); this.noise('vybuch', x, z, 0.55); }
    }
    else if (e[0] === 'd') { this.fields.hit(e[1], e[2] / 10, e[3] / 10, e[4]); this.noise(e[4] ? 'stitpad' : 'stit', e[2] / 10, e[3] / 10, e[4] ? 1.1 : 0.8); }
    else if (e[0] === 'a') { const x = e[2] / 10, z = e[3] / 10; this.fields.skill(e[1], x, z); this.noise(['vypadek', 'povel', 'signal', 'strela', 'kovarna'][e[1]], x, z, 1.1); }
    else if (e[0] === 'u') { if (!this.fx.lit || this.fx.lit(e[1], e[2])) for (let i = 0; i < 7; i++) this.fx.dust(e[1] + (Math.random() - 0.5) * 3, e[2] + (Math.random() - 0.5) * 3); }
    else if (e[0] === 'y') { const b = cw.blds.get(e[1]); if (e[4] && b) this.fields.hack(b); this.noise(e[4] ? 'obsazeno' : 'signal', e[5] / 10, e[6] / 10, 1.1); this.onHack?.(e, b); }
    else if (e[0] === 'f') { this.fields.forge(e[1] / 10, e[2] / 10); this.noise('kovarna', e[1] / 10, e[2] / 10, 1.2); }
    else if (e[0] === 'b') { const x = e[1] / 10, z = e[2] / 10, k = BLASTS[e[4]]; this.fx.blast(x, z, e[3] / 10, k, e[5]); if (e[5] && this.sound) this.sound.play('obri', 0.35); this.noise(k === 'paprsek' ? 'paprsek' : e[5] ? 'obri' : 'vybuch', x, z); }
    else if (e[0] === 'g') { for (let i = 0; i < 16; i++) this.fx.dust(e[1] / 10 + (Math.random() - 0.5) * 4, e[2] / 10 + (Math.random() - 0.5) * 4); this.noise('prach', e[1] / 10, e[2] / 10); }
    else if (e[0] === 'z') { const x = e[4] / 10, z = e[5] / 10, u = cw.units.get(e[1]), y = this.map.topAt(x, z) + 1.5; if (u) u.owner = e[2]; this.fx.sparkle(x, y, z, [0.2, 0.95, 0.85], 26); this.noise('obsazeno', x, z, 1.1); this.onSeize?.(e); }
    else if (e[0] === 'x') { const x = e[4] / 10, z = e[5] / 10; this.fx.sparkle(x, this.map.topAt(x, z) + 2, z, [1, 0.35, 0.2], 14); this.onUnman?.(e); }
    else if (e[0] === 'w') { const o = this.map.wells.find((q) => q.id === e[1]); if (o) this.noise('obsazeno', o.x, o.z); this.onWell?.(e, o); }
    else if (e[0] === 'c') { const x = e[1] / 10, z = e[2] / 10; this.fx.sparkle(x, this.map.topAt(x, z) + 0.5, z, [1, 0.8, 0.3], 8); this.noise('penize', x, z, 0.6); }
    else if (e[0] === 'q') { const u = cw.units.get(e[1]); if (u) { this.fx.sparkle(u.x, (u.view?.y ?? 0) + 3, u.z, [1, 0.85, 0.35], 22); this.noise('hodnost', u.x, u.z, 0.8); } } // nový kulomet na Overloadu
    else if (e[0] === 'l') { const u = cw.units.get(e[1]); if (u) { this.fx.sparkle(u.x, (u.view?.y ?? 0) + 1, u.z, [1, 0.85, 0.35], 18); this.noise('hodnost', u.x, u.z, 0.8); } }
    else if (e[0] === 'p') { const x = e[3] / 10, z = e[4] / 10; if (POWER_KEYS[e[2]] === 'oprava') for (let i = 0; i < 14; i++) { const a = i * 0.45, r = 3 + (i % 4) * 3.5; this.fx.sparkle(x + Math.cos(a) * r, this.map.topAt(x, z) + 0.8, z + Math.sin(a) * r, [0.5, 1, 0.55], 5); } this.noise(['nalet', 'drony', 'pruzkum'].includes(POWER_KEYS[e[2]]) ? 'prelet' : 'signal', x, z); }
    else if (e[0] === 'r') { this.noise(e[5] ? 'prach' : 'vybuch', e[3] / 10, e[4] / 10, 1.2); const def = BUILDINGS[BUILDING_KEYS[e[2]]], x = e[3] / 10, z = e[4] / 10, b = cw.razed.get(e[1]); cw.razed.delete(e[1]); if (b) this.base.collapse(b, e[5]); if (!e[5]) this.fx.collapse(x, z, def.radius); else for (let i = 0; i < 14; i++) this.fx.dust(x + (Math.random() - 0.5) * def.size * 2, z + (Math.random() - 0.5) * def.size * 2); }
    else if (e[0] === 'k' && UNITS[unpackWreck(e, 1).type].walk) { this.fx.fall(e[4] / 10, e[5] / 10); this.noise('prach', e[4] / 10, e[5] / 10, 0.5); }
    else if (e[0] === 'k' && UNITS[unpackWreck(e, 1).type].sea) { const w = unpackWreck(e, 1); this.units.sinking.push({ ...w, t: 0 }); this.noise('vybuch', w.x, w.z); this.noise('voda', w.x, w.z); this.fx.explode(w.x, w.z); this.fx.splash(w.x, w.z, 2.2); }
    else if (e[0] === 'k') { this.noise('vybuch', e[4] / 10, e[5] / 10); const near = this.focus ? Math.hypot(e[4] / 10 - this.focus.x, e[5] / 10 - this.focus.z) : 0, s = this.fx.shake; this.fx.explode(e[4] / 10, e[5] / 10, UNITS[unpackWreck(e, 1).type].air ? this.airY(null, e[4] / 10, e[5] / 10, this.base.deck(e[4] / 10, e[5] / 10)) : undefined); if (near > 40) this.fx.shake = s; }
  }
  airY(u, x, z, deck) { return deck != null ? deck + 1 : (u?.view?.fly < 0.6 ? u.view.y : u?.view?.fy) ?? Math.max(0, this.map.topAt(x, z)) * 0.75 + ALTITUDE; }
  // Stopa navazuje na předchozí otisk, takže je souvislá při každé rychlosti
  trail(u) {
    const R = u.def.radius, v = u.view, x = u.x - Math.sin(u.h) * R * 0.7, z = u.z - Math.cos(u.h) * R * 0.7, dx = x - v.tx, dz = z - v.tz, l = Math.hypot(dx, dz);
    if (l < 0.5) return; if (u.def.sea) { if (l < 7) this.fx.wake((x + v.tx) / 2, (z + v.tz) / 2, Math.atan2(dx, dz), R * (u.def.sub ? 0.4 : 1.25), l * 2.6 + 0.8, u.def.sub ? (u.fl & 4 ? 0.3 : 0.5) : 1); } else if (l < 6) this.fx.track((x + v.tx) / 2, (z + v.tz) / 2, Math.atan2(dx, dz), R * 1.75, l + 0.15); v.tx = x; v.tz = z;
  }
  // Kvalita obrazu: 'auto' (podle rychlosti počítače), 'nej' (vše naplno), 'uspora'
  setQuality(q) { this.quality = q; this.step = 0; this.slow = 0; this.miss = 0; this.avg = 16; this.locked = false; this.applyStep(); }
  applyStep() {
    const low = this.quality === 'uspora', S = [[1.4, 1, 1], [1.25, 1, 1], [1.1, 1, 1], [1.1, 0, 1], [1, 0, 1], [1, 0, 0]][low ? 5 : this.step], top = this.quality === 'nej';
    this.ratio = top ? this.dpr : Math.min(this.dpr, S[0]); this.post.ao = top || !!S[1]; this.post.msaa = low ? 2 : 4; this.land.grass.on = top || !!S[2]; const n = low ? 1024 : 2048, sh = this.sun.shadow; if (sh.mapSize.x !== n) { sh.mapSize.set(n, n); sh.map?.dispose(); sh.map = null; } this.resize();
  }
  // Když počítač nestíhá, zjednoduší se obraz, ne plynulost.
  adapt(dt) {
    if (dt > 0.1 || this.auto === false || this.quality !== 'auto' || this.locked) return; this.avg += (dt * 1000 - this.avg) * 0.05;
    this.miss += ((dt > 0.024 ? 1 : 0) - this.miss) * 0.015; // podíl vynechaných snímků: i pár z nich je při posunu mapy vidět jako trhání
    this.slow = this.avg > 18.5 || this.miss > 0.05 ? this.slow + dt : 0; if (this.slow < 1.5) return;
    // Po dvou krocích bez zlepšení brzdí něco jiného (třeba úsporný režim displeje), takže se kvalita vrátí.
    if (this.step >= 2 && this.avg > this.before * 0.96 && this.miss > this.missed * 0.7) { this.locked = true; this.step = 0; this.applyStep(); return; }
    if (this.step === 0) { this.before = this.avg; this.missed = this.miss; } if (this.step < 5) { this.step++; this.applyStep(); } this.slow = 0; this.miss = 0; this.avg = 16;
  }
}
