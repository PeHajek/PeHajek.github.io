// Efekty: střely, záblesky, výbuchy, kouř, trosky a spálená zem.
import * as THREE from 'three';

const MAX = 2600;
export class Effects {
  constructor(scene, heightAt) {
    this.h = heightAt; this.n = 0; this.shake = 0; this.shells = []; this.debris = []; this.fires = [];
    this.p = new Float32Array(MAX * 3); this.c = new Float32Array(MAX * 4); this.s = new Float32Array(MAX * 2);
    this.d = Array.from({ length: MAX }, () => ({}));
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.p, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aColor', new THREE.BufferAttribute(this.c, 4).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aSize', new THREE.BufferAttribute(this.s, 2).setUsage(THREE.DynamicDrawUsage));
    this.mat = new THREE.ShaderMaterial({
      uniforms: { uScale: { value: 800 } }, transparent: true, depthWrite: false,
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      vertexShader: `attribute vec4 aColor; attribute vec2 aSize; varying vec4 vC; varying float vG; uniform float uScale;
        void main(){ vC=aColor; vG=aSize.y; vec4 m=modelViewMatrix*vec4(position,1.); gl_Position=projectionMatrix*m; gl_PointSize=min(aSize.x*uScale/-m.z, 420.); }`,
      fragmentShader: `varying vec4 vC; varying float vG;
        void main(){ float d=length(gl_PointCoord-.5)*2.; float f=max(0.,1.-d); float a=f*f*(3.-2.*f)*vC.a; if(a<.01) discard;
          gl_FragColor=vec4(vC.rgb*a, a*(1.-vG));
        }`,
    });
    this.points = new THREE.Points(g, this.mat); this.points.frustumCulled = false; this.points.renderOrder = 5; scene.add(this.points);

    const dummy = (geo, mat, n) => { const m = new THREE.InstancedMesh(geo, mat, n); m.frustumCulled = false; m.count = 0; scene.add(m); return m; };
    this.tracer = dummy(new THREE.BoxGeometry(0.14, 0.14, 1.9), new THREE.MeshBasicMaterial({ color: '#ffd98a' }), 200);
    this.bits = dummy(new THREE.BoxGeometry(0.4, 0.16, 0.5), new THREE.MeshLambertMaterial({ color: '#33302c' }), 220);
    const cv = document.createElement('canvas'); cv.width = cv.height = 64; const x = cv.getContext('2d'), gr = x.createRadialGradient(32, 32, 4, 32, 32, 31);
    gr.addColorStop(0, 'rgba(20,16,12,.85)'); gr.addColorStop(0.6, 'rgba(28,22,16,.5)'); gr.addColorStop(1, 'rgba(30,24,18,0)'); x.fillStyle = gr; x.fillRect(0, 0, 64, 64);
    this.scorch = dummy(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(cv), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }), 220);
    this.ray = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 20, 1, true), new THREE.MeshBasicMaterial({ color: '#4aa8e8', transparent: true, opacity: 0.6, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })); this.ray.visible = false; this.ray.frustumCulled = false; scene.add(this.ray);
    this.scorchI = 0; this.m = new THREE.Matrix4(); this.q = new THREE.Quaternion(); this.v = new THREE.Vector3(); this.w = new THREE.Vector3(); this.one = new THREE.Vector3(1, 1, 1); this.fwd = new THREE.Vector3(0, 0, 1);
  }

  // glow 1 = svítí (oheň), 0 = kryje (kouř)
  add(x, y, z, vx, vy, vz, life, s0, s1, r, g, b, a, glow = 0, drag = 1.5, grav = 0) {
    if (this.n >= MAX) return;
    Object.assign(this.d[this.n++], { x, y, z, vx, vy, vz, life, t: 0, s0, s1, r, g, b, a, glow, drag, grav });
  }
  burst(n, fn) { for (let i = 0; i < n; i++) fn(Math.random() * 6.283, Math.random(), Math.random()); }

  muzzle(p, dx, dz, big) {
    const k = big > 0 ? 1.4 : big < 0 ? 0.45 : 1; // -1 = ruční zbraň a kulomet
    this.add(p.x, p.y, p.z, dx * 3, 0.2, dz * 3, 0.09, 1.8 * k, 2.8 * k, 1, 0.8, 0.4, 1, 1);
    this.burst(big < 0 ? 1 : 4, (a, r) => this.add(p.x, p.y, p.z, dx * (4 + r * 9) + Math.cos(a), 0.5 + r, dz * (4 + r * 9) + Math.sin(a), 0.5 + r * 0.4, 0.5 * k, 2 * k, 0.62, 0.58, 0.52, 0.4, 0, 3.5));
  }
  // o.y = výška cíle ve vzduchu, o.kind = druh zbraně, o.to = jednotka, za kterou střela letí
  shell(from, x, z, sec, o = {}) {
    const kind = o.kind || 'granat', gun = kind === 'kulky' || kind === 'kulomet' || kind === 'protiletadlo' || kind === 'obranaletadel', n = !gun ? 1 : kind === 'kulky' ? 2 : 3;
    for (let i = 0; i < n; i++) this.shells.push({ x0: from.x, y0: from.y, z0: from.z, x: x + (gun ? Math.random() - 0.5 : 0), y: o.y ?? this.h(x, z) + 0.9, z: z + (gun ? Math.random() - 0.5 : 0), t: -i * 0.07, T: Math.max(0.05, sec), s: gun ? 0.6 : 1, trail: kind === 'raketa' || kind === 'strela' ? 0.01 : 0, to: o.to, arc: gun ? 0 : kind === 'houfnice' ? 16 : 0.7 });
  }
  // Drobný zásah: jiskry od kulek, obláčky protiletadlové palby
  ping(x, y, z, flak) {
    this.burst(3, (a, r, q) => this.add(x, y, z, Math.cos(a) * (2 + r * 5), 1 + q * 4, Math.sin(a) * (2 + r * 5), 0.18 + r * 0.15, 0.22, 0.05, 1, 0.8, 0.4, 1, 1, 1, 14));
    if (flak) { this.add(x + Math.random() * 2 - 1, y + Math.random() * 1.6 - 0.8, z + Math.random() * 2 - 1, 0, 0.4, 0, 0.9, 0.8, 2.8, 0.2, 0.19, 0.18, 0.6); this.add(x, y, z, 0, 0, 0, 0.09, 1.2, 1.8, 1, 0.8, 0.4, 0.9, 1); } else this.add(x, y, z, 0, 0.8, 0, 0.4, 0.4, 1.3, 0.6, 0.52, 0.4, 0.35);
  }
  // Padlý pěšák: jen obláček prachu
  fall(x, z) { const y = this.h(x, z) + 0.6; this.burst(7, (a, r) => this.add(x, y, z, Math.cos(a) * r * 3, 0.5 + r, Math.sin(a) * r * 3, 0.6 + r * 0.5, 0.7, 2.1, 0.55, 0.47, 0.36, 0.45)); }

  hit(x, z, armor, up) {
    const y = up ?? this.h(x, z) + (armor ? 1.2 : 0.2);
    this.add(x, y, z, 0, 0, 0, 0.13, 2.2, 3.6, 1, 0.75, 0.35, 1, 1);
    this.burst(armor ? 9 : 4, (a, r, q) => this.add(x, y, z, Math.cos(a) * (3 + r * 9), 2 + q * 7, Math.sin(a) * (3 + r * 9), 0.25 + r * 0.3, 0.3, 0.05, 1, 0.75, 0.3, 1, 1, 1, 16));
    this.burst(5, (a, r) => this.add(x, y, z, Math.cos(a) * r * 3, 1 + r * 2.5, Math.sin(a) * r * 3, 0.7 + r * 0.6, 0.8, 3, armor ? 0.25 : 0.55, armor ? 0.24 : 0.47, armor ? 0.23 : 0.35, 0.5));
    if (!armor) this.scar(x, z, 2.4);
  }

  // Zřícení budovy: několik výbuchů po ploše a oblak prachu
  collapse(x, z, r) {
    for (let i = 0; i < 4; i++) this.explode(x + (Math.random() - 0.5) * r * 1.4, z + (Math.random() - 0.5) * r * 1.4);
    const y = this.h(x, z); this.burst(34, (a, q, w) => this.add(x + Math.cos(a) * r * q, y + 0.6, z + Math.sin(a) * r * q, Math.cos(a) * (4 + w * 9), 0.6 + q * 2.4, Math.sin(a) * (4 + w * 9), 1.8 + q * 1.8, 3, 9, 0.55, 0.49, 0.4, 0.5, 0, 1.9)); this.shake = 1;
  }
  smoke(x, y, z, dark) { const c = dark ? 0.13 : 0.62; this.add(x, y, z, 0.6, 1.9, 0.2, 2.8, 0.9, 3.8, c, c, c, dark ? 0.42 : 0.24, 0, 0.3); }
  fire(x, y, z) { this.add(x, y, z, 0, 2, 0, 0.45, 1.7, 0.5, 1, 0.45, 0.12, 0.75, 0.9); }

  explode(x, z, up) {
    const y = up ?? this.h(x, z) + 1; this.shake = Math.min(1, this.shake + 0.55);
    this.add(x, y + 0.6, z, 0, 0, 0, 0.14, 8, 11, 1, 0.82, 0.5, 0.8, 1);
    this.burst(20, (a, r, q) => this.add(x, y, z, Math.cos(a) * r * 8, 1 + q * 7, Math.sin(a) * r * 8, 0.4 + r * 0.55, 2, 4.8, 1, 0.38 + q * 0.3, 0.1, 0.85, 0.85, 2.8));
    this.burst(16, (a, r, q) => this.add(x, y + 0.5, z, Math.cos(a) * r * 5, 2 + q * 5, Math.sin(a) * r * 5, 1.5 + r * 1.8, 2.2, 7.5, 0.13, 0.12, 0.11, 0.6, 0, 1.6));
    this.burst(20, (a, r) => this.add(x, y + 0.3, z, Math.cos(a) * (5 + r * 13), 5 + r * 10, Math.sin(a) * (5 + r * 13), 0.6 + r * 0.6, 0.35, 0.08, 1, 0.7, 0.25, 1, 1, 0.8, 17));
    this.burst(18, (a) => this.add(x + Math.cos(a), y - 0.7, z + Math.sin(a), Math.cos(a) * 13, 0.5, Math.sin(a) * 13, 0.75, 1.2, 4, 0.6, 0.52, 0.4, 0.42, 0, 3.4));
    for (let i = 0; i < 9; i++) { const a = Math.random() * 6.283, r = 3 + Math.random() * 8; this.debris.push({ x, y, z, vx: Math.cos(a) * r, vy: 6 + Math.random() * 9, vz: Math.sin(a) * r, a: Math.random() * 6, w: 4 + Math.random() * 10, t: 0, s: 0.6 + Math.random() }); }
    this.scar(x, z, 7.5); this.fires.push({ x, y: this.h(x, z) + 1, z, t: 0, T: 16, next: 0 });
  }
  // Výbuch schopnosti nebo ničivé zbraně. kind viz BLASTS
  blast(x, z, r, kind, big) {
    const y = this.h(x, z);
    if (kind === 'paprsek') { this.beam = { x, z, t: 0.55 }; this.shake = Math.min(0.7, this.shake + 0.3); this.burst(16, (a, q, w) => this.add(x + Math.cos(a) * r * 0.5 * q, y + 0.5, z + Math.sin(a) * r * 0.5 * q, Math.cos(a) * 9 * w, 3 + q * 9, Math.sin(a) * 9 * w, 0.4 + q * 0.4, 1.6, 0.4, 0.55, 0.85, 1, 1, 1, 1.5)); this.burst(6, (a, q) => this.add(x + Math.cos(a) * r * q, y + 0.6, z + Math.sin(a) * r * q, Math.cos(a) * 4, 2.5, Math.sin(a) * 4, 1.6, 2, 6.5, 0.2, 0.19, 0.18, 0.5)); this.burn(x, z, r * 0.55, 2); return; }
    if (kind === 'otres') { this.shake = 1; this.burst(60, (a, q, w) => this.add(x + Math.cos(a) * r * q, y + 0.4, z + Math.sin(a) * r * q, Math.cos(a) * 7 * w, 2 + w * 9, Math.sin(a) * 7 * w, 1.2 + q * 1.4, 1.8, 6.5, 0.6, 0.5, 0.36, 0.5, 0, 1.6, 5)); this.burst(30, (a) => this.add(x + Math.cos(a) * 3, y + 0.5, z + Math.sin(a) * 3, Math.cos(a) * 34, 0.6, Math.sin(a) * 34, 1.1, 2.5, 6, 0.66, 0.56, 0.4, 0.55, 0, 1.3)); return; }
    if (kind === 'granat') { this.hit(x, z, 0); this.burst(9, (a, q, w) => this.add(x, y + 0.5, z, Math.cos(a) * q * 7, 2 + w * 6, Math.sin(a) * q * 7, 0.5 + q * 0.6, 1.4, 4, 1, 0.45, 0.15, 0.8, 0.7, 2.5)); this.scar(x, z, 4.5); this.shake = Math.min(0.6, this.shake + 0.2); return; }
    this.explode(x, z); if (big) { for (let i = 0; i < 3; i++) { const a = Math.random() * 6.283; this.explode(x + Math.cos(a) * r * 0.5, z + Math.sin(a) * r * 0.5); } this.add(x, y + 3, z, 0, 0, 0, 0.3, 26, 34, 1, 0.8, 0.5, 0.9, 1); this.burst(14, (a, q) => this.add(x + Math.cos(a) * 2, y + 2, z + Math.sin(a) * 2, Math.cos(a) * q * 3, 6 + q * 9, Math.sin(a) * q * 3, 3 + q * 2, 4, 13, 0.16, 0.14, 0.13, 0.55, 0, 0.7)); this.burn(x, z, r * 0.8, 4); }
  }
  storm(x, z, r, dt) {
    for (let n = dt * 260 + Math.random(); n >= 1; n--) { const a = Math.random() * 6.283, d = Math.sqrt(Math.random()) * r, px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d, k = Math.random() * 0.14; this.add(px, this.h(px, pz) + 0.8 + Math.random() * 5, pz, -Math.sin(a) * 17, 0.5, Math.cos(a) * 17, 1.5, 4, 11, 0.72 + k, 0.5 + k, 0.24 + k, 0.36, 0, 0.5); }
  }
  // Rozsáhlé spáleniště z menších skvrn, aby kopírovalo terén
  burn(x, z, r, n) { for (let i = 0; i < n; i++) { const a = Math.random() * 6.283, d = Math.sqrt(Math.random()) * r; this.scar(x + Math.cos(a) * d, z + Math.sin(a) * d, 4 + Math.random() * 3); } }
  sparkle(x, y, z, c, n = 12) { this.burst(n, (a, q, w) => this.add(x + Math.cos(a) * 1.4, y + w, z + Math.sin(a) * 1.4, Math.cos(a), 2 + q * 3, Math.sin(a), 0.7 + q * 0.5, 0.6, 0.1, c[0], c[1], c[2], 1, 1, 1)); }
  dust(x, z) { this.add(x + Math.random() - 0.5, this.h(x, z) + 0.25, z + Math.random() - 0.5, 0, 0.7, 0, 0.9, 0.7, 2.5, 0.66, 0.57, 0.42, 0.2, 0, 1); }

  scar(x, z, s) {
    this.scorch.count = Math.min(220, this.scorch.count + 1); const y = this.h(x, z) + 0.12;
    const nx = this.h(x - 1, z) - this.h(x + 1, z), nz = this.h(x, z - 1) - this.h(x, z + 1);
    this.q.setFromUnitVectors(this.v.set(0, 1, 0), this.w.set(nx, 2, nz).normalize());
    this.scorch.setMatrixAt(this.scorchI, this.m.compose(this.v.set(x, y, z), this.q, this.w.set(s, 1, s))); this.scorchI = (this.scorchI + 1) % 220; this.scorch.instanceMatrix.needsUpdate = true;
  }

  update(dt, scale) {
    this.mat.uniforms.uScale.value = scale; this.shake = Math.max(0, this.shake - dt * 1.9);
    const bm = this.beam; this.ray.visible = !!bm; if (bm) { bm.t -= dt; const w = 1.6 + Math.random() * 0.9; this.ray.position.set(bm.x, this.h(bm.x, bm.z) + 60, bm.z); this.ray.scale.set(w, 120, w); this.ray.material.opacity = Math.min(0.55, bm.t * 2.5); if (bm.t <= 0) this.beam = null; }
    for (const f of this.fires) {
      f.t += dt; f.next -= dt;
      if (f.next <= 0) {
        const k = 1 - f.t / f.T; f.next = 0.13 + (1 - k) * 0.2;
        this.add(f.x + Math.random() - 0.5, f.y + 0.6, f.z + Math.random() - 0.5, 0.7, 2.6, 0.2, 2.6, 1.1, 4.6, 0.14, 0.13, 0.12, 0.42 * k, 0, 0.4);
        if (k > 0.3) this.add(f.x + Math.random() - 0.5, f.y + 0.4, f.z + Math.random() - 0.5, 0, 2, 0, 0.4, 1.5, 0.5, 1, 0.45, 0.12, 0.7, 0.9);
      }
    }
    this.fires = this.fires.filter((f) => f.t < f.T);
    let n = 0;
    for (let i = 0; i < this.n; i++) {
      const o = this.d[i]; o.t += dt;
      if (o.t >= o.life) continue;
      const k = Math.exp(-o.drag * dt); o.vx *= k; o.vz *= k; o.vy = o.vy * k - o.grav * dt; o.x += o.vx * dt; o.y += o.vy * dt; o.z += o.vz * dt;
      if (n !== i) { const t = this.d[n]; this.d[n] = o; this.d[i] = t; }
      const f = o.t / o.life; this.p[n * 3] = o.x; this.p[n * 3 + 1] = o.y; this.p[n * 3 + 2] = o.z;
      this.c[n * 4] = o.r; this.c[n * 4 + 1] = o.g; this.c[n * 4 + 2] = o.b; this.c[n * 4 + 3] = o.a * (1 - f * f); this.s[n * 2] = o.s0 + (o.s1 - o.s0) * Math.sqrt(f); this.s[n * 2 + 1] = o.glow; n++;
    }
    this.n = n; const g = this.points.geometry; g.setDrawRange(0, n);
    for (const k of ['position', 'aColor', 'aSize']) { const a = g.attributes[k]; a.clearUpdateRanges(); a.addUpdateRange(0, n * a.itemSize); a.needsUpdate = true; }

    this.shells = this.shells.filter((s) => (s.t += dt) < s.T); const live = this.shells.filter((s) => s.t >= 0).slice(0, 200); this.tracer.count = live.length;
    live.forEach((s, i) => {
      if (s.to && !s.to.gone) { s.x = s.to.x; s.z = s.to.z; if (s.to.def.air) s.y = s.to.view?.fy ?? s.y; }
      const k = s.t / s.T; this.v.set(s.x0 + (s.x - s.x0) * k, s.y0 + (s.y - s.y0) * k + Math.sin(k * Math.PI) * s.arc, s.z0 + (s.z - s.z0) * k);
      this.q.setFromUnitVectors(this.fwd, this.w.set(s.x - s.x0, s.y - s.y0, s.z - s.z0).normalize()); this.tracer.setMatrixAt(i, this.m.compose(this.v, this.q, this.one.set(s.s, s.s, s.s)));
      if (s.trail && (s.trail -= dt) <= 0) { s.trail = 0.03; this.add(this.v.x, this.v.y, this.v.z, 0, 0.5, 0, 0.7, 0.45, 1.5, 0.75, 0.72, 0.68, 0.45, 0, 0.5); this.add(this.v.x, this.v.y, this.v.z, 0, 0, 0, 0.08, 1, 0.5, 1, 0.7, 0.3, 0.9, 1); }
    });
    this.tracer.instanceMatrix.needsUpdate = true;
    this.debris = this.debris.filter((o) => (o.t += dt) < 6); if (this.debris.length > 220) this.debris.splice(0, this.debris.length - 220);
    this.bits.count = this.debris.length;
    this.debris.forEach((o, i) => {
      o.vy -= 20 * dt; o.x += o.vx * dt; o.y += o.vy * dt; o.z += o.vz * dt; const g0 = this.h(o.x, o.z) + 0.1;
      if (o.y < g0) { o.y = g0; o.vy = Math.abs(o.vy) > 3 ? -o.vy * 0.3 : 0; o.vx *= 0.5; o.vz *= 0.5; o.w *= 0.5; }
      o.a += o.w * dt; const s = o.s * Math.min(1, (6 - o.t) * 1.5);
      this.bits.setMatrixAt(i, this.m.compose(this.v.set(o.x, o.y, o.z), this.q.setFromAxisAngle(this.w.set(0.6, 0.5, 0.62), o.a), this.w.set(s, s, s)));
    });
    this.bits.instanceMatrix.needsUpdate = true;
  }
  clear() { this.beam = null; this.n = 0; this.shells = []; this.debris = []; this.fires = []; this.scorch.count = 0; this.scorchI = 0; this.shake = 0; }
}
