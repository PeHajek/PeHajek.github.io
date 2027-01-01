// Vykreslení jednotek: jedna dávka na typ a úroveň detailů, takže zvládne stovky tanků.
import * as THREE from 'three';
import { ALTITUDE, rolesOf, UNITS, typeOf } from '../sim/data.js';
import { fogged, shared, SUBS } from './warfog.js';
import { buildModel, teamMaterial, warmModels, coarseShadow } from './models.js';
import './ships.js';
import './subs.js';
import './tanks.js';
import './tanks2.js';
import './cars.js';
import './air.js';
import './infantry.js';
import './specials.js';
import './elite.js';
import { WATER_Y } from '../sim/map.js';
import { tex } from './textures.js';

// Do grafické karty se pošlou jen první n položek, které se opravdu kreslí, ne celá rezerva
export const sendOnly = (a, n) => { a.clearUpdateRanges(); a.addUpdateRange(0, n * a.itemSize); a.needsUpdate = true; };
const CAP = 440;
export { CAP };
export class UnitsView {
  constructor(scene, map, over = scene) {
    this.map = map; this.sinking = []; this.models = {}; this.sets = []; this.time = 0;
    const mat = teamMaterial('kov'), burnt = fogged(new THREE.MeshStandardMaterial({ color: '#4a3f37', map: tex.kov, normalMap: tex.nKov, roughness: 0.95, metalness: 0.25 })); fogged(mat);
    const inst = (geo, m, n, shadow) => {
      const i = new THREE.InstancedMesh(geo, m, n); i.count = 0; i.frustumCulled = false; i.castShadow = shadow; i.receiveShadow = shadow;
      if (m === mat) i.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3);
      scene.add(i); return i;
    };
    // Modely se skládají, až když jsou poprvé potřeba.
    this.model = (t) => {
      if (this.models[t]) return this.models[t]; const m = buildModel(t);
      for (const l of m.lods) l.hull.setAttribute('aAnim', (l.anim = new THREE.InstancedBufferAttribute(new Float32Array(CAP), 1).setUsage(THREE.DynamicDrawUsage)));
      m.draw = m.lods.map((l, i) => ({ anim: l.anim, hull: inst(l.hull, mat, CAP, true), turret: inst(l.turret, mat, CAP, true), top: l.top ? inst(l.top, mat, 40, true) : null, n: 0, k: 0 })); // top = přikoupený kulomet na věži
      const far = m.lods.map((l) => [l.hull.clone(), l.turret.clone()]); m.draw.forEach((d, i) => { const c = far[Math.min(3, i + 1)]; coarseShadow(d.hull, c[0]); coarseShadow(d.turret, c[1]); });
      m.lods[2].hull.computeBoundingBox(); m.belly = Math.max(0.1, -m.lods[0].hull.boundingBox?.min.y || -m.lods[2].hull.boundingBox.min.y);
      m.wreck = { hull: inst(far[2][0], burnt, 160, true), turret: inst(far[2][1], burnt, 160, true) };
      return (this.models[t] = m);
    };
    this.idle = new THREE.Color('#8b8880'); this.grey = new THREE.Color(); this.sand = new THREE.Color(); this.sandy = new THREE.Color('#8d7a4c'); this.colors = {}; this.sc = new THREE.Vector3(); this.up = new THREE.Vector3(); this.f = new THREE.Vector3(); this.r = new THREE.Vector3(); this.p = new THREE.Vector3(); this.M = new THREE.Matrix4(); this.T = new THREE.Matrix4();
    this.frustum = new THREE.Frustum(); this.sph = new THREE.Sphere(new THREE.Vector3(), 6); this.pm = new THREE.Matrix4();

    this.ring = inst(new THREE.RingGeometry(0.88, 1, 36).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.95, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6 }), CAP, false);
    this.ring.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(CAP * 3), 3); this.ring.renderOrder = 2;

    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, 0, 0, 0.5, 0, 0, 0.5, 1, 0, -0.5, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    this.barA = new THREE.InstancedBufferAttribute(new Float32Array(CAP * 4), 4); this.barC = new THREE.InstancedBufferAttribute(new Float32Array(CAP * 3), 3); this.barL = new THREE.InstancedBufferAttribute(new Float32Array(CAP), 1); g.setAttribute('aLvl', this.barL); g.setAttribute('aBar', this.barA); g.setAttribute('aCol', this.barC); g.instanceCount = 0;
    this.bars = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, uniforms: { uPx: { value: new THREE.Vector2() } },
      vertexShader: `attribute float aLvl; varying float vL; attribute vec4 aBar; attribute vec3 aCol; varying vec2 vP; varying float vH; varying vec3 vC; uniform vec2 uPx;
        void main(){ vP=vec2(position.x+.5,position.y); vH=aBar.w; vC=aCol; vL=aLvl; vec4 c=projectionMatrix*viewMatrix*vec4(aBar.xyz,1.); c.xy+=position.xy*uPx*c.w; gl_Position=c; }`,
      fragmentShader: `varying vec2 vP; varying float vH; varying vec3 vC; varying float vL;
        // Číslice skupiny jako obrázek 3×5 bodů
        float dig(float n){ return n<1.5?11415.:n<2.5?29671.:n<3.5?29647.:n<4.5?23497.:n<5.5?31183.:n<6.5?31215.:n<7.5?29257.:n<8.5?31727.:31695.; }
        void main(){ float lv=mod(vL,10.), nu=floor(vL/100.+.001);
          if(nu>.5&&vP.y>.5&&vP.x<.2){ vec2 g=vec2(vP.x*84./3.2-1.,(vP.y*36.-18.)/3.2-.3); vec2 c=floor(g); float on=0.; if(c.x>=0.&&c.x<3.&&c.y>=0.&&c.y<5.) on=mod(floor(dig(nu)/exp2((2.-c.x)+c.y*3.)),2.); gl_FragColor=vec4(on>.5?vec3(1.):vec3(.05,.06,.07),1.); return; }
          if(vP.y>.5){ float cx=(vP.x-.5)*5.6+lv*.5, i=floor(cx); if(i<0.||i>=lv) discard; float u=abs(fract(cx)-.5)*2., y=(vP.y-.56)/.44, e=1.-u*.62; if(u>.82||y<e-.52||y>e) discard; gl_FragColor=vec4(y<e-.44||y>e-.08||u>.72?vec3(.12,.09,.02):vec3(1.,.8,.28),1.); return; } // hvězdy hodnosti
          if(mod(vL,100.)<9.5) discard; vec2 vP=vec2(vP.x,vP.y*2.); vec3 hp=vH>.6?vec3(.36,.85,.36):vH>.3?vec3(.96,.75,.2):vec3(.93,.27,.2); vec3 c; if(vP.y<.26) c=vC; else { c=vP.x<=vH?hp:vec3(.1); if(vP.y<.36||vP.y>.92||vP.x<.02||vP.x>.98) c=vec3(.04); } gl_FragColor=vec4(c,.95); }` }));
    this.bars.frustumCulled = false; this.bars.renderOrder = 10; over.add(this.bars);
  }

  // Krystaly v korbě sběrače: plynule stoupají ode dna podle toho, kolik veze; v prázdné korbě nejsou.
  load(u, v, M, T, dt) {
    const want = [0, 0.5, 0.78, 1][(u.fl >> 11) & 3], k = (v.load = v.load === undefined ? want : v.load + Math.max(-dt * 0.7, Math.min(dt * 0.5, want - v.load))); if (k < 0.04) { T.makeScale(0, 0, 0); T.setPosition(this.p.x, this.p.y, this.p.z); return; }
    const e = T.elements, s = -(1 - k) * 1.15; T.setPosition(this.p.x + e[4] * s, this.p.y + e[5] * s, this.p.z + e[6] * s);
  }

  // Odpalovač raket: kolébka se zvedá kolem čepu na zádi, raketa po výstřelu zmizí, dokud se nenaloží další.
  raise(u, v, d, T, col, dt) {
    const up = (u.fl & 131072) > 0; v.rise = Math.max(0, Math.min(1, (v.rise || 0) + (up ? dt / u.def.erect : -dt / 1.5))); v.gone = Math.max(0, (v.gone || 0) - dt); const k = v.rise * v.rise * (3 - 2 * v.rise);
    T.multiply((this.R ||= new THREE.Matrix4()).makeRotationX(-0.76 * k)); if (d.top && !v.gone && d.k < 40) { d.top.setMatrixAt(d.k, T); if (col) d.top.setColorAt(d.k, col); d.k++; }
  }

  // Kulomet Overloadu: sedí na věži a otáčí se sám za svým cílem, chvíli po výstřelu se vrací k dělům.
  gunner(u, v, d, model, T, col, dt) {
    const A = v.mgA, want = A && (A.t -= dt) > 0 ? A.a : u.th, k = v.mgH ?? want; v.mgH = k + Math.atan2(Math.sin(want - k), Math.cos(want - k)) * Math.min(1, dt * 14);
    const p = (this.mp ||= new THREE.Vector3()).fromArray(model.topAt).applyMatrix4(T), M = this.basis(v.mgH, v.up); M.setPosition(p.x, p.y, p.z); d.top.setMatrixAt(d.k, M); if (col) d.top.setColorAt(d.k, col); d.k++; (v.mg ||= new THREE.Vector3()).set(0, 0.34, 1.7).applyMatrix4(M);
  }

  // Pruh života nad budovou; volá se po update()
  addBar(x, y, z, k, col) {
    const i = this.barN; if (i >= CAP) return; this.barA.array.set([x, y, z, k], i * 4); this.barL.array[i] = 10; if (col) this.barC.array.set([col.r, col.g, col.b], i * 3); this.barN++;
    this.bars.geometry.instanceCount = this.barN; this.bars.visible = true; for (const a of [this.barA, this.barC, this.barL]) sendOnly(a, this.barN);
  }

  // Výška letu plynule sleduje terén, aby vrtulník neposkakoval přes skály.
  flightY(u, ground = this.map.heightAt(u.x, u.z)) { const v = u.view, want = Math.max(0, ground) * 0.75 + ALTITUDE + (u.def.high || 0); if (!v) return want; v.fy = v.fy === undefined ? want : v.fy + (want - v.fy) * 0.05; return v.fy + Math.sin(this.time * 1.7 + u.id) * 0.25; }
  setPlayers(players) { this.sinking = []; this.colors = {}; for (const p of players) this.colors[p.slot] = new THREE.Color(p.color); warmModels([...new Set(players.map((p) => p.faction))].filter(Boolean).flatMap((f) => rolesOf(f).map((r) => typeOf(f, r))).filter((t) => !this.models[t])); }
  // Jak hluboko pluje ponorka: skrytá celá pod hladinou (kouká jen periskop), po výstřelu se zvedne tak, že vyčnívá vršek věže. U břehu výš, ať nedře o dno.
  dive(u, hid) { return Math.min(1.5 + hid * 1.4, Math.max(0.9, WATER_Y - this.map.groundAt(u.x, u.z) - 1.05)); }
  // Loď se houpe na vlnách a v zatáčce se naklání, ponorka se noří.
  float(u, dt) {
    const v = u.view, t = this.time, a = u.id * 1.7, big = u.def.radius > 3 ? 0.5 : 1, turn = dt > 0 && v.lh !== undefined ? Math.atan2(Math.sin(u.h - v.lh), Math.cos(u.h - v.lh)) / dt : 0; v.lh = u.h; v.lean = (v.lean || 0) + (Math.max(-1, Math.min(1, turn)) * 0.1 * big - (v.lean || 0)) * Math.min(1, dt * 2);
    const roll = Math.sin(t * 1.05 + a) * 0.028 * big + v.lean, nose = Math.sin(t * 0.8 + a * 2) * 0.014 * big - Math.min(0.05, u.speed * 0.004), s = Math.sin(u.h), c = Math.cos(u.h);
    this.up.set(c * roll + s * nose, 1, -s * roll + c * nose).normalize(); return WATER_Y + Math.sin(t * 1.3 + a) * 0.07 * big;
  }
  // Letadlo se v zatáčce naklání.
  bank(u, v, k, dt) {
    const turn = dt > 0 && v.lh !== undefined ? Math.atan2(Math.sin(u.h - v.lh), Math.cos(u.h - v.lh)) / dt : 0; v.lh = u.h; v.lean = (v.lean || 0) + (Math.max(-1, Math.min(1, turn)) * 0.5 - (v.lean || 0)) * Math.min(1, dt * 2.5);
    const s = Math.sin(u.h), c = Math.cos(u.h); this.up.set(s * k + c * v.lean, 1, c * k - s * v.lean).normalize();
  }
  basis(h, up) {
    this.f.set(Math.sin(h), 0, Math.cos(h)); this.f.addScaledVector(up, -this.f.dot(up)).normalize(); this.r.crossVectors(up, this.f);
    return this.M.makeBasis(this.r, up, this.f);
  }
  normal(x, z, h, out) {
    const s = Math.sin(h) * 1.6, c = Math.cos(h) * 1.6, H = this.map.heightAt;
    const df = H(x + s, z + c) - H(x - s, z - c), dr = H(x + c, z - s) - H(x - c, z + s);
    // normála = kolmice na sklon vpřed a do strany
    return out.set(-(df * s + dr * c) / 5.12, 1, -(df * c - dr * s) / 5.12).normalize();
  }

  // selected: Set id, hover: id, own: Set vlastníků
  update(units, camera, dt, { selected, hover = 0, own, groups }, size) {
    this.time += dt; this.frustum.setFromProjectionMatrix(this.pm.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    for (const t in this.models) for (const d of this.models[t].draw) d.n = d.k = 0;
    let rings = 0, bars = 0, subs = 0; const cp = camera.position;
    for (const u of units) {
      const air = u.def.air, sea = u.def.sea, g = sea ? WATER_Y : this.map.topAt(u.x, u.z), v = u.view || (u.view = { up: air || sea ? new THREE.Vector3(0, 1, 0) : this.normal(u.x, u.z, u.h, new THREE.Vector3()), kick: 0, m: new THREE.Vector3(), dust: 0, step: 0 });
      // Vrtulník se vznáší a při letu se naklání, pěšák při chůzi poskakuje.
      let y = g; if (air) { y = this.flightY(u, g); const L = (v.land = Math.max(0, Math.min(1, (v.land ?? u.land) + (u.land ? dt : -dt) * 1.1))); if (L > 0) { const e = L * L * (3 - 2 * L), d = this.deck?.(u.x, u.z) ?? g; y += (d + this.model(u.type).belly * 0.8 - y) * e; v.fly = 1 - e; } else v.fly = 1; const k = u.def.glide ? -0.02 : Math.min(0.3, u.speed * 0.016); if (v.fly < 0.5) this.up.set(0, 1, 0); else if (u.def.glide) this.bank(u, v, k, dt); else this.up.set(Math.sin(u.h) * k, 1, Math.cos(u.h) * k).normalize(); } else if (sea) y = this.float(u, dt); else this.normal(u.x, u.z, u.h, this.up);
      if (u.def.walk) { v.step += dt * Math.min(12, u.speed * 2.4); if (u.speed > 0.6) { y += Math.abs(Math.sin(v.step)) * 0.22; const s = Math.sin(v.step) * 0.09; this.up.x = Math.cos(u.h) * s; this.up.z = -Math.sin(u.h) * s; this.up.y = 1; this.up.normalize(); } else this.up.set(0, 1, 0); }
      const lvl = u.fl & 3, hid = (u.fl & 4) > 0; v.hid = (v.hid || 0) + ((hid ? 1 : 0) - (v.hid || 0)) * Math.min(1, dt * 3); if (v.hid > 0.02) y -= v.hid * (sea || u.def.cloak ? 0 : u.def.walk ? 0.9 : 0.75); // zamaskovaná jednotka se zahrabe
      if (u.def.sub) { const w = this.dive(u, v.hid); v.dive = v.dive === undefined ? w : v.dive + (w - v.dive) * Math.min(1, dt * 2.5); y -= v.dive; }
      v.up.lerp(this.up, Math.min(1, dt * 9)).normalize(); v.kick = Math.max(0, v.kick - dt * 3.2);
      const model = this.model(u.type); this.sph.center.set(u.x, y + 1, u.z); v.y = y;
      const vis = (v.vis = this.frustum.intersectsSphere(this.sph));
      if (!vis && v.kick === 0) continue;
      const dist = cp.distanceTo(this.sph.center), lod = dist < 52 ? 0 : dist < 92 ? 1 : dist < 130 ? 2 : 3, d = model.draw[lod], n = d.n, base = this.colors[u.owner], col = base && u.empty ? this.grey.copy(base).lerp(this.idle, 0.8) : base && v.hid > 0.02 && !sea ? this.sand.copy(base).lerp(this.sandy, v.hid * 0.65) : base;
      // korba
      const s0 = u.type === 'vrtulnik_unie' ? 0.7 : 0.8, M = this.basis(u.h, v.up), size = air ? s0 + (1 - s0) * v.fly : 1; if (size < 1) M.scale(this.sc.setScalar(size)); M.setPosition(u.x, y, u.z); // na zemi se letadla zmenší, aby se na stání vešla
      if (sea && d.top && u.mg) (this.MH ||= new THREE.Matrix4()).copy(M); this.p.fromArray(model.at).applyMatrix4(M); if (n < CAP) { d.hull.setMatrixAt(n, M); v.roll = (v.roll || 0) + (air ? v.fly : u.speed) * dt; d.anim.array[n] = u.def.walk ? (u.speed > 0.6 ? v.step : 0) : v.roll; }
      // věž se zákluzem
      if (model.spin) v.m.fromArray(model.muzzle).applyMatrix4(M);
      const T = this.basis(model.spin ? (v.spin = (v.spin ?? u.id) + dt * 26 * v.fly ** 2) : u.def.cargo || u.def.glide || u.def.erect ? u.h : u.th, v.up); if (!model.spin && !u.def.glide) this.p.addScaledVector(this.f, -v.kick * (u.def.walk ? 0.12 : 0.35)); if (size < 1) T.scale(this.sc.setScalar(size)); T.setPosition(this.p.x, this.p.y, this.p.z); if (u.def.cargo) this.load(u, v, M, T, dt); if (u.def.erect) this.raise(u, v, d, T, col, dt);
      if (n < CAP) { d.turret.setMatrixAt(n, T); if (col) { d.hull.setColorAt(n, col); d.turret.setColorAt(n, col); } d.n++; }
      if (!model.spin) v.m.fromArray(model.muzzle).applyMatrix4(T);
      if (d.top && u.mg && d.k < 40) this.gunner(u, v, d, model, sea ? this.MH : T, col, dt); // na lodi stojí kulomet na palubě, ne na věži
      if (!vis) continue;
      if (u.def.sub && subs < SUBS) { const L = model.half, i = subs++; shared.uSub.value[i].set(u.x, u.z, Math.sin(u.h), Math.cos(u.h)); shared.uSubL.value[i].set(L[0], L[1], WATER_Y - y); }
      const sel = selected?.has(u.id), hov = u.id === hover, mine = own?.has(u.owner);
      if ((sel || hov) && rings < CAP) {
        const s = u.def.radius * 1.5; T.makeBasis(this.r.set(s, 0, 0), this.f.copy(v.up).multiplyScalar(1), this.p.set(0, 0, s)); T.setPosition(u.x, (air ? Math.max(y - 1.3, u.land ? (this.deck?.(u.x, u.z) ?? g) + 0.12 : -9) : g + (sea ? 0.3 : 0.18)), u.z); this.ring.setMatrixAt(rings, T);
        const a = this.ring.instanceColor.array; a.set(sel ? [0.55, 1, 0.45] : mine ? [1, 1, 1] : [1, 0.2, 0.12], rings * 3); rings++;
      }
      const full = sel || hov || u.hp < u.maxHp, num = groups?.get(u.id) || 0; if ((full || lvl || num) && bars < CAP) { this.barL.array[bars] = lvl + (full ? 10 : 0) + num * 100; this.barA.array.set([u.x, (u.def.sub ? g + 3.2 : y + (air ? 2.4 : u.def.walk ? 3 : sea ? 2.6 + u.def.radius : 3.6)), u.z, u.hp / u.maxHp], bars * 4); if (col) this.barC.array.set([col.r, col.g, col.b], bars * 3); bars++; }
    }
    for (let i = subs; i < SUBS; i++) shared.uSubL.value[i].z = 0; // voda pozná, kde je pod ní ponorka
    // Potápějící se lodě: nakloní se a pomalu zmizí pod hladinou.
    this.sinking = this.sinking.filter((s) => (s.t += dt) < 5);
    for (const s of this.sinking) {
      const model = this.model(s.type), d = model.draw[1], n = d.n; if (n >= CAP) continue; const k = s.t / 5, a = (s.id % 2 ? 1 : -1) * k * 0.7, e = k * 0.45; this.up.set(Math.cos(s.h) * a - Math.sin(s.h) * e, 1, -Math.sin(s.h) * a - Math.cos(s.h) * e).normalize();
      const M = this.basis(s.h, this.up); M.setPosition(s.x, WATER_Y - (UNITS[s.type].sub ? 1.5 : 0) - k * k * 5, s.z); d.hull.setMatrixAt(n, M); this.p.fromArray(model.at).applyMatrix4(M); const T = this.basis(s.th, this.up); T.setPosition(this.p.x, this.p.y, this.p.z); d.turret.setMatrixAt(n, T); d.anim.array[n] = 0;
      const col = this.colors[s.owner]; if (col) { d.hull.setColorAt(n, col); d.turret.setColorAt(n, col); } d.n++;
    }
    for (const t in this.models) for (const d of this.models[t].draw) for (const i of [d.hull, d.turret]) { i.count = d.n; i.visible = d.n > 0; if (d.n) { sendOnly(d.anim, d.n); sendOnly(i.instanceMatrix, d.n); sendOnly(i.instanceColor, d.n); } }
    for (const t in this.models) for (const d of this.models[t].draw) if (d.top) { d.top.count = d.k; d.top.visible = d.k > 0; if (d.k) { sendOnly(d.top.instanceMatrix, d.k); sendOnly(d.top.instanceColor, d.k); } }
    this.ring.count = rings; this.ring.visible = rings > 0; if (rings) { sendOnly(this.ring.instanceMatrix, rings); sendOnly(this.ring.instanceColor, rings); }
    this.barN = bars; this.bars.geometry.instanceCount = bars; this.bars.visible = bars > 0; if (bars) for (const a of [this.barA, this.barC, this.barL]) sendOnly(a, bars);
    this.bars.material.uniforms.uPx.value.set(84 / size.w, 36 / size.h);
  }

  setWrecks(list) {
    const n = {}; for (const t in this.models) n[t] = 0;
    for (const w of list) {
      const m = this.model(w.type); if ((n[w.type] || 0) >= 160) continue;
      const i = n[w.type] = (n[w.type] || 0), y = this.map.heightAt(w.x, w.z), lean = ((w.id * 37) % 10) / 10 - 0.5;
      this.normal(w.x, w.z, w.h, this.up); this.up.x += lean * 0.25; this.up.normalize();
      const M = this.basis(w.h, this.up); M.setPosition(w.x, y - 0.22, w.z); m.wreck.hull.setMatrixAt(i, M); n[w.type]++;
      // Věž odhozená výbuchem kousek stranou
      const a = w.id * 2.4; this.up.set(Math.cos(a) * 0.5, 1, Math.sin(a) * 0.5).normalize(); const T = this.basis(w.th + lean, this.up);
      const near = w.id % 3 !== 0, dx = near ? Math.cos(a) * 0.4 : Math.cos(a) * 3, dz = near ? Math.sin(a) * 0.4 : Math.sin(a) * 3;
      T.setPosition(w.x + dx, near ? y + m.at[1] - 0.35 : this.map.heightAt(w.x + dx, w.z + dz) - 0.1, w.z + dz); m.wreck.turret.setMatrixAt(i, T);
    }
    for (const t in this.models) for (const i of [this.models[t].wreck.hull, this.models[t].wreck.turret]) { i.count = n[t] || 0; i.instanceMatrix.needsUpdate = true; }
  }
}
