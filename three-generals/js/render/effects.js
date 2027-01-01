// Efekty: střely, záblesky, výbuchy, kouř, trosky a spálená zem.
import * as THREE from 'three';
import { tex } from './textures.js';
import { fogged, shared } from './warfog.js';
import { noise, WATER_Y } from '../sim/map.js';

const MAX = 2600;
const WHITE = new THREE.Color(1, 1, 1), BLUE = new THREE.Color(0.2, 1.1, 6);
export class Effects {
  // heightAt = výška povrchu (nad mořem hladina), wet = je tu voda?
  constructor(scene, heightAt, wet = () => false) {
    this.h = heightAt; this.wet = wet; this.n = 0; this.shake = 0; this.shells = []; this.debris = []; this.fires = [];
    this.p = new Float32Array(MAX * 3); this.c = new Float32Array(MAX * 4); this.s = new Float32Array(MAX * 4);
    this.d = Array.from({ length: MAX }, () => ({}));
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.p, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aColor', new THREE.BufferAttribute(this.c, 4).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aSize', new THREE.BufferAttribute(this.s, 4).setUsage(THREE.DynamicDrawUsage));
    this.mat = new THREE.ShaderMaterial({
      uniforms: { uScale: { value: 800 }, tO: { value: tex.obl } }, transparent: true, depthWrite: false,
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      // aSize: velikost, svit, náhoda, stáří
      vertexShader: `attribute vec4 aColor, aSize; varying vec4 vC; varying vec3 vG; varying mat2 vR; varying vec2 vQ; uniform float uScale;
        void main(){ vC=vec4(pow(aColor.rgb,vec3(2.2)),aColor.a); vG=vec3(aSize.y,aSize.z,aSize.w); float a=aSize.z*6.283+aSize.w*(aSize.z-.5)*2.4; vR=mat2(cos(a),sin(a),-sin(a),cos(a)); float k=floor(fract(aSize.z*7.3)*4.); vQ=vec2(mod(k,2.),floor(k/2.));
          vec4 m=modelViewMatrix*vec4(position,1.); m.z+=min(aSize.x*.35,2.); gl_Position=projectionMatrix*m; gl_PointSize=min(aSize.x*uScale/-m.z, 500.); }`,
      fragmentShader: `varying vec4 vC; varying vec3 vG; varying mat2 vR; varying vec2 vQ; uniform sampler2D tO;
        void main(){ vec2 p=gl_PointCoord-.5; if(vG.x>.95){ float f=max(0.,1.-length(p)*2.); float a=f*f*vC.a; if(a<.01) discard; gl_FragColor=vec4(vC.rgb*a*(3.+9.*f*f),0.); return; } // jiskra a záblesk
          vec2 q=vR*p; if(max(abs(q.x),abs(q.y))>.5) discard; vec4 t=texture2D(tO,(vec2(q.x,-q.y)+.5+vQ)*.5);
          if(vG.x>.5){ float h=t.a*(.35+.9*t.b)*(1.-vG.z*.75)+(t.g-.5)*.5; float a=t.a*vC.a*smoothstep(.02,.22,h); if(a<.01) discard; vec3 c=mix(vec3(.10,.03,.015),vec3(3.2,.62,.07),smoothstep(.12,.42,h)); c=mix(c,vec3(7.,3.6,1.1),smoothstep(.45,.85,h)); gl_FragColor=vec4(c*a,a*(1.-smoothstep(.2,.8,h)*.7)); return; } // oheň
          float a=t.a*vC.a; if(a<.008) discard; vec2 w=vec2(p.x,-p.y); float l=t.r*.75+.25+dot(w,vec2(-.35,.55)); vec3 c=vC.rgb*mix(vec3(.42,.46,.56),vec3(1.75,1.55,1.3),clamp(l,0.,1.)); gl_FragColor=vec4(c*a,a); }`,
    });
    this.points = new THREE.Points(g, this.mat); this.points.frustumCulled = false; this.points.renderOrder = 5; scene.add(this.points);

    const dummy = (geo, mat, n) => { const m = new THREE.InstancedMesh(geo, mat, n); m.frustumCulled = false; m.count = 0; scene.add(m); return m; };
    this.tracer = dummy(new THREE.CylinderGeometry(0.02, 0.075, 2.3, 6).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: new THREE.Color(9, 4.6, 1.3) }), 200);
    this.rockets = dummy(new THREE.LatheGeometry([[0, -3.6], [0.34, -3.6], [0.4, -3.2], [0.4, 1.9], [0.34, 2.5], [0.2, 3.2], [0.02, 3.9]].map(([r, y]) => new THREE.Vector2(r, y)), 14).rotateX(Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#c9ccc6', roughness: 0.5, metalness: 0.35 }), 6); // letící raketa odpalovače
    this.bits = dummy(new THREE.TetrahedronGeometry(0.34).scale(1, 0.45, 1.3), new THREE.MeshStandardMaterial({ color: '#2b2724', roughness: 0.7, metalness: 0.5, flatShading: true }), 220);
    // Spálená zem s paprsky a otisky pásů
    const paint = (w, h, fn) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const g2 = c.getContext('2d'), im = g2.createImageData(w, h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) im.data.set(fn(x / w, y / h), (y * w + x) * 4); g2.putImageData(im, 0, 0); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; };
    const burnt = paint(128, 128, (u, v) => { const x = u - 0.5, y = v - 0.5, d = Math.hypot(x, y) * 2, a = Math.atan2(y, x), ray = noise(Math.cos(a) * 5 + 9, Math.sin(a) * 5 + 9, 4) * 0.5 + noise(u * 14, v * 14, 2) * 0.35, k = Math.max(0, Math.min(1, (1.02 - d - ray * d * 0.95) * 2.1)), c = 14 + 26 * noise(u * 22, v * 22, 7) + (d < 0.25 ? 14 : 0); return [c * 1.15, c, c * 0.85, k * 215]; });
    const treads = paint(64, 64, (u, v) => { const e = Math.min(Math.abs(u - 0.16), Math.abs(u - 0.84)), on = e < 0.13, bar = (v * 6) % 1 < 0.55 ? 1 : 0.45; return [58, 43, 27, on ? 200 * bar * Math.min(1, (0.13 - e) * 22) * (0.55 + 0.6 * noise(u * 16, v * 16, 3)) : 0]; });
    this.scorch = dummy(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), fogged(new THREE.MeshLambertMaterial({ map: burnt, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 })), 220); this.scorch.receiveShadow = true;
    const TR = (this.trackMax = 1600), tg = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), born = (this.born = new THREE.InstancedBufferAttribute(new Float32Array(TR).fill(-999), 1)); tg.setAttribute('aBorn', born); const tm = new THREE.MeshLambertMaterial({ map: treads, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
    tm.onBeforeCompile = (q) => { Object.assign(q.uniforms, shared); q.vertexShader = q.vertexShader.replace('#include <common>', '#include <common>\nattribute float aBorn; varying float vA; uniform float uTime;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvA=1.-smoothstep(12.,45.,uTime-aBorn);'); q.fragmentShader = q.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vA;').replace('#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.a*=vA*.75;'); };
    this.tracks = dummy(tg, fogged(tm), TR); this.tracks.receiveShadow = true; this.trackI = 0;
    // Brázda za lodí: pěna, která se rozšiřuje a mizí
    const foam = paint(64, 64, (u, v) => { const e = Math.min(Math.abs(u - 0.1), Math.abs(u - 0.9)), k = Math.max(0, 1 - e / 0.12) * 0.9 + Math.max(0, 1 - Math.abs(u - 0.5) / 0.26) * 0.75, q = noise(u * 11, v * 6, 5) * 0.7 + noise(u * 24, v * 13, 6) * 0.6; return [225, 238, 236, 255 * Math.sin(Math.PI * v) ** 0.8 * Math.max(0, Math.min(1, (k * q - 0.2) * 1.7))]; });
    const WK = (this.wakeMax = 700), wg = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), wb = (this.wakeBorn = new THREE.InstancedBufferAttribute(new Float32Array(WK * 2).fill(-999), 2)); wg.setAttribute('aBorn', wb); const wm = new THREE.MeshBasicMaterial({ map: foam, transparent: true, depthWrite: false });
    wm.onBeforeCompile = (q) => { Object.assign(q.uniforms, shared); q.vertexShader = q.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aBorn; varying float vA; uniform float uTime;').replace('#include <begin_vertex>', '#include <begin_vertex>\nfloat ag=uTime-aBorn.x; vA=aBorn.y*(1.-smoothstep(.6,6.,ag))*.5; transformed.x*=1.+ag*.32;'); q.fragmentShader = q.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vA;').replace('#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.a*=vA; if(diffuseColor.a<.01) discard;'); };
    this.wakes = dummy(wg, wm, WK); this.wakes.renderOrder = 1.5; this.wakeI = 0;
    // Tlaková vlna a světla výbuchů
    this.waves = Array.from({ length: 5 }, () => { const m = new THREE.Mesh(new THREE.RingGeometry(0.93, 1, 64).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: new THREE.Color(2.2, 1.7, 1.1), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); m.visible = false; m.t = 9; scene.add(m); return m; }); this.waveI = 0;
    this.lights = Array.from({ length: 3 }, () => { return { position: new THREE.Vector3(), color: new THREE.Color(), intensity: 0, power0: 0, t: 0, T: 1 }; });
    this.ray = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 20, 1, true), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.8, 3.2, 7), transparent: true, opacity: 0.6, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })); this.ray.visible = false; this.ray.frustumCulled = false; scene.add(this.ray);
    this.scorchI = 0; this.m = new THREE.Matrix4(); this.q = new THREE.Quaternion(); this.v = new THREE.Vector3(); this.w = new THREE.Vector3(); this.one = new THREE.Vector3(1, 1, 1); this.fwd = new THREE.Vector3(0, 0, 1);
  }

  // glow 1 = svítí (oheň), 0 = kryje (kouř)
  add(x, y, z, vx, vy, vz, life, s0, s1, r, g, b, a, glow = 0, drag = 1.5, grav = 0) {
    if (this.n >= MAX) return;
    Object.assign(this.d[this.n++], { x, y, z, vx, vy, vz, life, t: 0, s0, s1, r, g, b, a, glow, drag, grav, seed: Math.random() });
  }
  // Krátké světlo výbuchu; nejslabší ze tří světel ustoupí
  light(x, y, z, power, T = 0.5, color = '#ff9a45') { let l = this.lights[0]; for (const q of this.lights) if (q.intensity < l.intensity) l = q; if (l.intensity > power) return; l.position.set(x, y, z); l.color.set(color); l.intensity = l.power0 = power; l.T = T; l.t = 0; }
  wave(x, z, r) { const m = this.waves[this.waveI++ % 5]; m.position.set(x, this.h(x, z) + 0.5, z); m.t = 0; m.r = r; m.visible = true; }
  // Otisk pásů nebo kol za vozidlem
  track(x, z, h, w, l) {
    const y = this.h(x, z) + 0.06, nx = this.h(x - 1, z) - this.h(x + 1, z), nz = this.h(x, z - 1) - this.h(x, z + 1); if (y < -1.1) return; const up = this.v.set(nx, 2, nz).normalize(), f = this.w.set(Math.sin(h), 0, Math.cos(h)); f.addScaledVector(up, -f.dot(up)).normalize(); const rt = new THREE.Vector3().crossVectors(up, f), i = this.trackI++ % this.trackMax;
    this.tracks.setMatrixAt(i, this.m.makeBasis(rt.multiplyScalar(w), up, f.multiplyScalar(l)).setPosition(x, y, z)); this.tracks.instanceMatrix.needsUpdate = true; this.born.array[i] = shared.uTime.value; this.born.needsUpdate = true; this.tracks.count = Math.min(this.trackMax, this.trackI);
  }
  wake(x, z, h, w, l, k = 1) {
    const i = this.wakeI++ % this.wakeMax, s = Math.sin(h), c = Math.cos(h); this.wakes.setMatrixAt(i, this.m.makeBasis(this.v.set(c * w, 0, -s * w), this.one.set(0, 1, 0), this.w.set(s * l, 0, c * l)).setPosition(x, WATER_Y + 0.05 + (i % 7) * 0.004, z));
    this.wakes.instanceMatrix.needsUpdate = true; this.wakeBorn.array.set([shared.uTime.value, k], i * 2); this.wakeBorn.needsUpdate = true; this.wakes.count = Math.min(this.wakeMax, this.wakeI);
  }
  // Pěna u přídě a sloup vody po dopadu střely
  spray(x, z, vx, vz, s) { this.add(x, WATER_Y + 0.2, z, vx, 0.7, vz, 0.75, s * 0.7, s * 1.9, 0.86, 0.93, 0.92, 0.32, 0, 1.2, 1.2); }
  splash(x, z, k = 1) {
    const y = WATER_Y; this.burst(Math.round(9 + k * 9), (a, r, q) => this.add(x + Math.cos(a) * r * 0.6 * k, y + 0.2, z + Math.sin(a) * r * 0.6 * k, Math.cos(a) * r * 2.6 * k, (4 + q * 7) * Math.sqrt(k), Math.sin(a) * r * 2.6 * k, 0.7 + r * 0.5, 0.6 * k, 1.9 * k, 0.8, 0.9, 0.92, 0.5, 0, 0.9, 13));
    this.burst(Math.round(6 + k * 4), (a, r) => this.add(x, y + 0.15, z, Math.cos(a) * (3 + r * 3) * k, 0.3, Math.sin(a) * (3 + r * 3) * k, 0.9 + r * 0.4, 0.8 * k, 2.4 * k, 0.85, 0.93, 0.93, 0.3, 0, 2.4));
  }
  burst(n, fn) { for (let i = 0; i < n; i++) fn(Math.random() * 6.283, Math.random(), Math.random()); }

  // Zásah plazmou: modrobílý záblesk, výtrysk jisker a krátce rozžhavená zem
  plasma(x, y, z) { this.light(x, y + 1.5, z, 420, 0.45, '#6fc8ff'); this.add(x, y, z, 0, 0, 0, 0.16, 3, 6, 0.55, 0.85, 1, 0.9, 1); this.burst(16, (a, q, w) => this.add(x, y, z, Math.cos(a) * (4 + q * 9), 2 + w * 7, Math.sin(a) * (4 + q * 9), 0.3 + q * 0.4, 0.55, 0.08, 0.4, 0.78, 1, 1, 1, 1, 8)); this.burst(4, (a, q) => this.add(x, y, z, Math.cos(a) * 2, 1.5 + q * 2, Math.sin(a) * 2, 0.9, 1.1, 3.2, 0.3, 0.33, 0.4, 0.4)); }
  muzzle(p, dx, dz, big, plasma) {
    if (plasma) { this.light(p.x, p.y + 0.5, p.z, 260, 0.2, '#6fc8ff'); this.add(p.x, p.y, p.z, dx * 2, 0, dz * 2, 0.12, 1.6, 3, 0.5, 0.82, 1, 0.95, 1); this.burst(6, (a, q) => this.add(p.x, p.y, p.z, dx * 9 + Math.cos(a) * 3, q * 3, dz * 9 + Math.sin(a) * 3, 0.22, 0.4, 0.06, 0.5, 0.82, 1, 1, 1)); return; }
    const k = big > 0 ? 1.4 : big < 0 ? 0.45 : 1; // -1 = ruční zbraň a kulomet
    this.add(p.x, p.y, p.z, dx * 3, 0.2, dz * 3, 0.08, 1.5 * k, 2.3 * k, 1, 0.75, 0.35, 0.9, 1); if (big >= 0) { this.add(p.x + dx * 0.6, p.y, p.z + dz * 0.6, dx * 7, 0.2, dz * 7, 0.13, 1.2 * k, 2.6 * k, 1, 0.6, 0.2, 1, 0.8, 4); if (Math.random() < 0.5) this.light(p.x + dx, p.y + 0.8, p.z + dz, 45 * k, 0.12); }
    this.burst(big < 0 ? 1 : 4, (a, r) => this.add(p.x, p.y, p.z, dx * (4 + r * 9) + Math.cos(a), 0.5 + r, dz * (4 + r * 9) + Math.sin(a), 0.5 + r * 0.4, 0.5 * k, 2 * k, 0.66, 0.63, 0.58, 0.22, 0, 3.5));
  }
  // o.y = výška cíle ve vzduchu, o.kind = druh zbraně, o.to = jednotka, za kterou střela letí
  shell(from, x, z, sec, o = {}) {
    const kind = o.kind || 'granat', gun = kind === 'kulky' || kind === 'kulomet' || kind === 'vezak' || kind === 'protiletadlo' || kind === 'obranaletadel' || kind === 'clunove', torp = kind === 'torpedo', far = Math.hypot(x - from.x, z - from.z), n = !gun ? 1 : kind === 'kulky' ? 2 : 3;
    for (let i = 0; i < n; i++) this.shells.push({ x0: from.x, y0: torp ? WATER_Y - 0.2 : from.y, z0: from.z, x: x + (gun ? Math.random() - 0.5 : 0), y: torp ? WATER_Y - 0.2 : o.y ?? this.h(x, z) + 0.9, z: z + (gun ? Math.random() - 0.5 : 0), t: -i * 0.07, T: Math.max(0.05, sec), glow: kind === 'plazma', s: torp ? 0.01 : kind === 'plazma' ? 2 : kind === 'odstrelovac' ? 0.9 : gun ? 0.6 : kind === 'pumy' ? 1.7 : kind === 'balistika' ? 4 : kind === 'baraz' ? 0.8 : 1, torp, big: kind === 'balistika', trail: kind === 'raketa' || kind === 'salva' || kind === 'strela' || kind === 'letecka' || kind === 'lodniraketa' || kind === 'baraz' || kind === 'balistika' || torp ? 0.01 : 0, to: o.to, team: o.team, drop: kind === 'pumy' ? 1 : 0, arc: gun || kind === 'pumy' || kind === 'plazma' || kind === 'odstrelovac' ? 0 : torp ? 0 : kind === 'houfnice' ? 16 : kind === 'minomet' ? 13 + far * 0.18 : kind === 'lodnidelo' ? 3 + far * 0.2 : kind === 'lodniraketa' ? 2 + far * 0.14 : kind === 'balistika' ? 5 + far * 0.42 : 0.7 });
  }
  // Start velké rakety: oblak prachu a kouře kolem vozu
  liftoff(x, y, z) { this.light(x, y, z, 420, 0.7); this.shake = Math.min(0.5, this.shake + 0.15); this.burst(26, (a, q, w) => this.add(x, y - 1, z, Math.cos(a) * (3 + q * 9), 0.6 + w * 2, Math.sin(a) * (3 + q * 9), 1.3 + q * 1.3, 1.6, 5.5, 0.72, 0.68, 0.6, 0.5, 0, 1.7)); this.burst(8, (a, q) => this.add(x, y, z, Math.cos(a) * 3, 1, Math.sin(a) * 3, 0.35, 2.2, 1, 1, 0.55, 0.2, 1, 0.8)); }
  // Dopad rakety z baráže: malý výbuch s obláčkem hlíny
  pop(x, z) { const y = this.h(x, z) + 0.4; this.light(x, y + 2, z, 150, 0.25); this.add(x, y + 0.5, z, 0, 1, 0, 0.18, 2.2, 4.6, 1, 0.62, 0.22, 0.95, 1); this.burst(7, (a, q, w) => this.add(x, y, z, Math.cos(a) * (2 + q * 5), 3 + w * 6, Math.sin(a) * (2 + q * 5), 0.6 + q * 0.5, 0.5, 1.7, 0.42, 0.36, 0.29, 0.6, 0, 1.4, 9)); this.burst(3, (a, q) => this.add(x, y + 0.5, z, Math.cos(a) * 1.5, 2 + q * 2, Math.sin(a) * 1.5, 1.1, 1.2, 3.6, 0.27, 0.25, 0.23, 0.45)); this.scar(x, z, 2.4); }
  // Drobný zásah: jiskry od kulek, obláčky protiletadlové palby
  ping(x, y, z, flak) {
    this.burst(3, (a, r, q) => this.add(x, y, z, Math.cos(a) * (2 + r * 5), 1 + q * 4, Math.sin(a) * (2 + r * 5), 0.18 + r * 0.15, 0.22, 0.05, 1, 0.8, 0.4, 1, 1, 1, 14));
    if (flak) { this.add(x + Math.random() * 2 - 1, y + Math.random() * 1.6 - 0.8, z + Math.random() * 2 - 1, 0, 0.4, 0, 0.9, 0.8, 2.8, 0.2, 0.19, 0.18, 0.6); this.add(x, y, z, 0, 0, 0, 0.09, 1.2, 1.8, 1, 0.8, 0.4, 0.9, 1); } else this.add(x, y, z, 0, 0.8, 0, 0.4, 0.4, 1.3, 0.6, 0.52, 0.4, 0.35);
  }
  // Padlý pěšák: jen obláček prachu
  fall(x, z) { const y = this.h(x, z) + 0.6; this.burst(7, (a, r) => this.add(x, y, z, Math.cos(a) * r * 3, 0.5 + r, Math.sin(a) * r * 3, 0.6 + r * 0.5, 0.7, 2.1, 0.55, 0.47, 0.36, 0.45)); }

  hit(x, z, armor, up, big) {
    if (up === undefined && this.wet(x, z)) { this.splash(x, z, big ? 1.7 : armor ? 0.8 : 1.1); if (!armor) return; }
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
  smoke(x, y, z, dark) { const c = dark ? 0.24 : 0.8; this.add(x, y, z, 0.7, 1.9, 0.25, 3.2, 0.9, 4.2, c, c, c, dark ? 0.5 : 0.26, 0, 0.3); }
  fire(x, y, z) { this.add(x, y, z, 0.2, 2.4, 0, 0.6, 1.8, 1.1, 1, 0.45, 0.12, 0.95, 0.8); }

  explode(x, z, up) {
    const y = up ?? this.h(x, z) + 1; this.shake = Math.min(1, this.shake + 0.55);
    this.add(x, y + 0.6, z, 0, 0, 0, 0.12, 7, 11, 1, 0.8, 0.45, 0.9, 1); this.light(x, y + 2.5, z, 420, 0.55); if (up === undefined) this.wave(x, z, 8.5);
    this.burst(18, (a, r, q) => this.add(x + Math.cos(a) * r * 0.8, y + q * 0.6, z + Math.sin(a) * r * 0.8, Math.cos(a) * r * 9, 1.5 + q * 8, Math.sin(a) * r * 9, 0.5 + r * 0.65, 1.8, 4.6 + q * 1.4, 1, 0.5, 0.1, 0.95, 0.8, 3));
    this.burst(15, (a, r, q) => this.add(x, y + 0.8, z, Math.cos(a) * r * 5, 2.5 + q * 5.5, Math.sin(a) * r * 5, 1.8 + r * 2, 2, 7.2, 0.27, 0.25, 0.235, 0.62, 0, 1.5));
    this.burst(26, (a, r) => this.add(x, y + 0.3, z, Math.cos(a) * (5 + r * 15), 5 + r * 11, Math.sin(a) * (5 + r * 15), 0.7 + r * 0.8, 0.3, 0.08, 1, 0.65, 0.2, 1, 1, 0.7, 17));
    this.burst(14, (a, r) => this.add(x + Math.cos(a), y - 0.7, z + Math.sin(a), Math.cos(a) * 12, 0.5, Math.sin(a) * 12, 0.8 + r * 0.4, 1.2, 4, 0.62, 0.53, 0.42, 0.34, 0, 3.2));
    for (let i = 0; i < 9; i++) { const a = Math.random() * 6.283, r = 3 + Math.random() * 8; this.debris.push({ x, y, z, vx: Math.cos(a) * r, vy: 6 + Math.random() * 9, vz: Math.sin(a) * r, a: Math.random() * 6, w: 4 + Math.random() * 10, t: 0, s: 0.6 + Math.random(), smoke: i < 4 ? 0.05 : 0 }); }
    const wet = this.wet(x, z); this.scar(x, z, 7.5); this.fires.push({ x, y: this.h(x, z) + (wet ? 0.3 : 1), z, t: 0, T: wet ? 6 : 16, next: 0 });
  }
  // Výbuch schopnosti nebo ničivé zbraně. kind viz BLASTS
  blast(x, z, r, kind, big) {
    const y = this.h(x, z);
    if (kind === 'paprsek') { this.beam = { x, z, t: 0.55 }; this.light(x, y + 5, z, 900, 0.6, '#7fc8ff'); this.shake = Math.min(0.7, this.shake + 0.3); this.burst(16, (a, q, w) => this.add(x + Math.cos(a) * r * 0.5 * q, y + 0.5, z + Math.sin(a) * r * 0.5 * q, Math.cos(a) * 9 * w, 3 + q * 9, Math.sin(a) * 9 * w, 0.4 + q * 0.4, 0.8, 0.2, 0.35, 0.7, 1, 1, 1, 1.5)); this.burst(6, (a, q) => this.add(x + Math.cos(a) * r * q, y + 0.6, z + Math.sin(a) * r * q, Math.cos(a) * 4, 2.5, Math.sin(a) * 4, 1.6, 2, 6.5, 0.2, 0.19, 0.18, 0.5)); this.burn(x, z, r * 0.55, 2); return; }
    if (kind === 'otres') { this.shake = 1; this.burst(60, (a, q, w) => this.add(x + Math.cos(a) * r * q, y + 0.4, z + Math.sin(a) * r * q, Math.cos(a) * 7 * w, 2 + w * 9, Math.sin(a) * 7 * w, 1.2 + q * 1.4, 1.8, 6.5, 0.6, 0.5, 0.36, 0.5, 0, 1.6, 5)); this.burst(30, (a) => this.add(x + Math.cos(a) * 3, y + 0.5, z + Math.sin(a) * 3, Math.cos(a) * 34, 0.6, Math.sin(a) * 34, 1.1, 2.5, 6, 0.66, 0.56, 0.4, 0.55, 0, 1.3)); return; }
    if (kind === 'granat') { this.hit(x, z, 0); this.burst(9, (a, q, w) => this.add(x, y + 0.5, z, Math.cos(a) * q * 7, 2 + w * 6, Math.sin(a) * q * 7, 0.5 + q * 0.6, 1.4, 4, 1, 0.45, 0.15, 0.9, 0.8, 2.5)); this.light(x, y + 2, z, 160, 0.3); this.scar(x, z, 4.5); this.shake = Math.min(0.6, this.shake + 0.2); return; }
    if (kind === 'hlavice') return this.nuke(x, y, z, r);
    if (kind === 'smrst') { const n = this.fires.length; for (let i = 0; i < 4; i++) { const a = Math.random() * 6.283, q = Math.sqrt(Math.random()) * r * 0.95, px = x + Math.cos(a) * q, pz = z + Math.sin(a) * q, h = this.h(px, pz); for (let j = 0; j < 7; j++) this.add(px + j * 0.5, h + 1 + j * 2.6, pz - j * 0.5, 0, 0, 0, 0.16 + j * 0.02, 1.5, 0.5, 1, 0.7, 0.3, 0.9, 1); this.explode(px, pz); } for (const f of this.fires.slice(n)) f.T = 4; this.light(x, y + 6, z, 1200, 0.5); return; }
    this.explode(x, z); if (big || kind === 'naloz') { this.light(x, y + 7, z, 2600, 1.1); this.wave(x, z, r * 1.7); this.burst(26, (a, q, w) => this.add(x + Math.cos(a) * r * 0.4 * q, y + 1 + w * 3, z + Math.sin(a) * r * 0.4 * q, Math.cos(a) * 6 * q, 5 + w * 12, Math.sin(a) * 6 * q, 1 + q * 0.9, 4, 10, 1, 0.5, 0.1, 1, 0.8, 1.6)); for (let i = 0; i < 3; i++) { const a = Math.random() * 6.283; this.explode(x + Math.cos(a) * r * 0.5, z + Math.sin(a) * r * 0.5); } this.add(x, y + 3, z, 0, 0, 0, 0.22, 18, 26, 1, 0.75, 0.4, 0.5, 1); this.burst(14, (a, q) => this.add(x + Math.cos(a) * 2, y + 2, z + Math.sin(a) * 2, Math.cos(a) * q * 3, 6 + q * 9, Math.sin(a) * q * 3, 3 + q * 2, 4, 13, 0.16, 0.14, 0.13, 0.55, 0, 0.7)); this.burn(x, z, r * 0.8, 4); }
  }
  // Jaderná hlavice: oslnivý záblesk, tlaková vlna po zemi, sloup kouře a nahoře hřib
  nuke(x, y, z, r) {
    this.shake = 1.6; this.light(x, y + 14, z, 9000, 2.6, '#ffd9a0'); this.wave(x, z, r); this.wave(x, z, r * 1.5);
    this.add(x, y + 6, z, 0, 0, 0, 0.55, 40, 70, 1, 0.92, 0.75, 1, 1); this.add(x, y + 10, z, 0, 5, 0, 1.6, 22, 34, 1, 0.6, 0.25, 0.8, 1);
    this.burst(110, (a, q, w) => this.add(x + Math.cos(a) * 3, y + 0.8 + w, z + Math.sin(a) * 3, Math.cos(a) * (26 + q * 22), 0.8 + w * 2, Math.sin(a) * (26 + q * 22), 2 + q * 1.6, 4, 12, 0.62, 0.53, 0.42, 0.55, 0, 1.15)); // prach hnaný po zemi
    this.burst(60, (a, q, w) => this.add(x + Math.cos(a) * r * 0.25 * q, y + 1 + w * 4, z + Math.sin(a) * r * 0.25 * q, Math.cos(a) * 8 * q, 4 + w * 15, Math.sin(a) * 8 * q, 1.2 + q * 1.4, 6, 14, 1, 0.5, 0.1, 1, 0.8, 1.1)); // ohnivá koule
    this.burst(60, (a, q, w) => this.add(x + Math.cos(a) * 3.4 * q, y + 1, z + Math.sin(a) * 3.4 * q, Math.cos(a) * 0.5, 3 + w * 13, Math.sin(a) * 0.5, 5 + q * 2.5, 6, 11, 0.34, 0.29, 0.25, 0.75, 0, 0.42)); // noha hřibu
    this.burst(60, (a, q, w) => this.add(x, y + 4, z, Math.cos(a) * (4 + q * 4), 13.5 + w * 3, Math.sin(a) * (4 + q * 4), 5.5 + q * 2.5, 6, 19, 0.4, 0.33, 0.28, 0.8, 0, 0.42)); // klobouk
    this.burst(26, (a, q, w) => this.add(x, y + 4, z, Math.cos(a) * (3 + q * 3), 13 + w * 2, Math.sin(a) * (3 + q * 3), 2.4 + q, 6, 13, 1, 0.45, 0.1, 0.9, 0.8, 0.42)); // žhavý střed klobouku
    for (let i = 0; i < 7; i++) { const a = i * 0.9, d = r * (0.15 + 0.4 * Math.random()); this.explode(x + Math.cos(a) * d, z + Math.sin(a) * d); } this.shake = 1.6; this.burn(x, z, r * 0.6, 26);
  }
  storm(x, z, r, dt) {
    for (let n = dt * 260 + Math.random(); n >= 1; n--) { const a = Math.random() * 6.283, d = Math.sqrt(Math.random()) * r, px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d, k = Math.random() * 0.14; this.add(px, this.h(px, pz) + 0.8 + Math.random() * 5, pz, -Math.sin(a) * 17, 0.5, Math.cos(a) * 17, 1.5, 4, 11, 0.72 + k, 0.5 + k, 0.24 + k, 0.17, 0, 0.5); }
  }
  // Rozsáhlé spáleniště z menších skvrn, aby kopírovalo terén
  burn(x, z, r, n) { for (let i = 0; i < n; i++) { const a = Math.random() * 6.283, d = Math.sqrt(Math.random()) * r; this.scar(x + Math.cos(a) * d, z + Math.sin(a) * d, 4 + Math.random() * 3); } }
  sparkle(x, y, z, c, n = 12) { this.burst(n, (a, q, w) => this.add(x + Math.cos(a) * 1.4, y + w, z + Math.sin(a) * 1.4, Math.cos(a), 2 + q * 3, Math.sin(a), 0.7 + q * 0.5, 0.6, 0.1, c[0], c[1], c[2], 1, 1, 1)); }
  dust(x, z) { if (this.wet(x, z)) return; this.add(x + Math.random() - 0.5, this.h(x, z) + 0.3, z + Math.random() - 0.5, 0.3, 0.6, 0.1, 1.1, 0.7, 2.4, 0.6, 0.51, 0.39, 0.15, 0, 1); }

  scar(x, z, s) {
    if (this.wet(x, z)) return;
    this.scorch.count = Math.min(220, this.scorch.count + 1); const y = this.h(x, z) + 0.12;
    const nx = this.h(x - 1, z) - this.h(x + 1, z), nz = this.h(x, z - 1) - this.h(x, z + 1);
    this.q.setFromUnitVectors(this.v.set(0, 1, 0), this.w.set(nx, 2, nz).normalize());
    this.scorch.setMatrixAt(this.scorchI, this.m.compose(this.v.set(x, y, z), this.q, this.w.set(s, 1, s))); this.scorchI = (this.scorchI + 1) % 220; this.scorch.instanceMatrix.needsUpdate = true;
  }

  update(dt, scale) {
    this.mat.uniforms.uScale.value = scale; this.shake = Math.max(0, this.shake - dt * 1.9);
    const bm = this.beam; this.ray.visible = !!bm; if (bm) { bm.t -= dt; const w = 1.6 + Math.random() * 0.9; this.ray.position.set(bm.x, this.h(bm.x, bm.z) + 60, bm.z); this.ray.scale.set(w, 120, w); this.ray.material.opacity = Math.min(0.55, bm.t * 2.5); if (bm.t <= 0) this.beam = null; }
    for (const l of this.lights) if (l.intensity > 0) { l.t += dt; const k = Math.max(0, 1 - l.t / l.T); l.intensity = l.power0 * k * k; }
    this.lights.forEach((l, i) => { shared.uLp.value[i].set(l.position.x, l.position.y, l.position.z, l.intensity / 110); shared.uLc.value[i].copy(l.color); });
    for (const m of this.waves) if (m.visible) { m.t += dt; const k = m.t / 0.45; if (k >= 1) m.visible = false; else { const q = 1 + m.r * Math.sqrt(k); m.scale.set(q, 1, q); m.material.opacity = 0.16 * (1 - k) ** 2; } }
    for (const f of this.fires) {
      f.t += dt; f.next -= dt;
      if (f.next <= 0) {
        const k = 1 - f.t / f.T; f.next = 0.13 + (1 - k) * 0.2;
        this.add(f.x + Math.random() - 0.5, f.y + 0.6, f.z + Math.random() - 0.5, 0.7, 2.6, 0.2, 3.2, 1.1, 4.8, 0.24, 0.225, 0.21, 0.5 * k, 0, 0.4);
        if (k > 0.3) this.add(f.x + Math.random() - 0.5, f.y + 0.4, f.z + Math.random() - 0.5, 0.2, 2.4, 0, 0.55, 1.7, 1.0, 1, 0.45, 0.12, 0.9, 0.8);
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
      this.c[n * 4] = o.r; this.c[n * 4 + 1] = o.g; this.c[n * 4 + 2] = o.b; this.c[n * 4 + 3] = o.a * (1 - f * f); this.s[n * 4] = o.s0 + (o.s1 - o.s0) * Math.sqrt(f); this.s[n * 4 + 1] = o.glow; this.s[n * 4 + 2] = o.seed; this.s[n * 4 + 3] = f; n++;
    }
    this.n = n; const g = this.points.geometry; g.setDrawRange(0, n);
    for (const k of ['position', 'aColor', 'aSize']) { const a = g.attributes[k]; a.clearUpdateRanges(); a.addUpdateRange(0, n * a.itemSize); a.needsUpdate = true; }

    this.shells = this.shells.filter((s) => (s.t += dt) < s.T); const live = this.shells.filter((s) => s.t >= 0).slice(0, 200); this.tracer.count = live.length; let big = 0;
    live.forEach((s, i) => {
      // Cizí kopule střelu zastaví na svém okraji (oblouk jen když míří dovnitř).
      if (this.domes?.length && s.team !== undefined && !s.torp) { const k = s.t / s.T, x = s.x0 + (s.x - s.x0) * k, z = s.z0 + (s.z - s.z0) * k, I = (d, a, b) => Math.hypot(a - d.x, b - d.z) < d.r; if (this.domes.some((d) => d.team !== s.team && I(d, x, z) && (s.drop || !I(d, s.x0, s.z0)) && (s.arc < 3 || I(d, s.x, s.z)))) s.t = s.T; }
      if (s.to && !s.to.gone) { s.x = s.to.x; s.z = s.to.z; if (s.to.def.air) s.y = (s.to.view?.fly < 0.6 ? s.to.view.y : s.to.view?.fy) ?? s.y; }
      const k = s.t / s.T; this.v.set(s.x0 + (s.x - s.x0) * k, s.y0 + (s.y - s.y0) * (s.drop ? k * k : k) + Math.sin(k * Math.PI) * s.arc, s.z0 + (s.z - s.z0) * k);
      this.q.setFromUnitVectors(this.fwd, this.w.set(s.x - s.x0, s.y - s.y0, s.z - s.z0).normalize()); if (s.big && big < 6) { this.q.setFromUnitVectors(this.fwd, this.w.set(s.x - s.x0, s.y - s.y0 + Math.cos(k * Math.PI) * Math.PI * s.arc, s.z - s.z0).normalize()); this.rockets.setMatrixAt(big++, this.m.compose(this.v, this.q, this.one.set(1, 1, 1))); this.w.multiplyScalar(-4); this.add(this.v.x + this.w.x, this.v.y + this.w.y, this.v.z + this.w.z, 0, 0, 0, 0.1, 2.6, 1.2, 1, 0.66, 0.28, 0.95, 1); this.add(this.v.x + this.w.x, this.v.y + this.w.y, this.v.z + this.w.z, Math.random() - 0.5, 0.4, Math.random() - 0.5, 1.8, 1.1, 3.6, 0.8, 0.78, 0.74, 0.5, 0, 0.5); this.one.set(0.001, 0.001, 0.001); } else this.one.set(s.s, s.s, s.s); this.tracer.setMatrixAt(i, this.m.compose(this.v, this.q, this.one)); this.tracer.setColorAt(i, s.glow ? BLUE : WHITE); if (s.glow) this.add(this.v.x, this.v.y, this.v.z, 0, 0, 0, 0.14, 1.1, 0.2, 0.4, 0.76, 1, 0.8, 1);
      if (s.trail && (s.trail -= dt) <= 0) { if (s.torp) { s.trail = 0.05; this.add(this.v.x, WATER_Y + 0.12, this.v.z, 0, 0.1, 0, 1.5, 0.5, 1.3, 0.88, 0.95, 0.95, 0.42, 0, 1); return; } s.trail = 0.03; this.add(this.v.x, this.v.y, this.v.z, 0, 0.5, 0, 0.7, 0.45, 1.5, 0.75, 0.72, 0.68, 0.45, 0, 0.5); this.add(this.v.x, this.v.y, this.v.z, 0, 0, 0, 0.08, 1, 0.5, 1, 0.7, 0.3, 0.9, 1); }
    });
    this.rockets.count = big; if (big) this.rockets.instanceMatrix.needsUpdate = true;
    this.tracer.instanceMatrix.needsUpdate = true; if (this.tracer.instanceColor) this.tracer.instanceColor.needsUpdate = true;
    this.debris = this.debris.filter((o) => (o.t += dt) < 6); if (this.debris.length > 220) this.debris.splice(0, this.debris.length - 220);
    this.bits.count = this.debris.length;
    this.debris.forEach((o, i) => {
      o.vy -= 20 * dt; o.x += o.vx * dt; o.y += o.vy * dt; o.z += o.vz * dt; const g0 = this.h(o.x, o.z) + 0.1;
      if (o.y < g0) { o.y = g0; o.vy = Math.abs(o.vy) > 3 ? -o.vy * 0.3 : 0; o.vx *= 0.5; o.vz *= 0.5; o.w *= 0.5; }
      if (o.smoke && o.t < 1.6 && (o.smoke -= dt) <= 0) { o.smoke = 0.07; this.add(o.x, o.y, o.z, 0, 0.6, 0, 0.9, 0.35, 1.3, 0.3, 0.28, 0.26, 0.4, 0, 0.5); }
      o.a += o.w * dt; const s = o.s * Math.min(1, (6 - o.t) * 1.5);
      this.bits.setMatrixAt(i, this.m.compose(this.v.set(o.x, o.y, o.z), this.q.setFromAxisAngle(this.w.set(0.6, 0.5, 0.62), o.a), this.w.set(s, s, s)));
    });
    this.bits.instanceMatrix.needsUpdate = true;
  }
  clear() { this.beam = null; this.n = 0; this.shells = []; this.debris = []; this.fires = []; this.scorch.count = 0; this.scorchI = 0; this.tracks.count = 0; this.trackI = 0; this.wakes.count = 0; this.wakeI = 0; for (const l of this.lights) l.intensity = 0; for (const m of this.waves) m.visible = false; this.shake = 0; }
}
