// Silová pole a schopnosti: kopule štítové věže, vlny výpadku a povelu, výboje, hackování a montáž.
import * as THREE from 'three';
import { SKILLS } from '../sim/data.js';
import { SKILL_KEYS } from '../net/snapshot.js';

const HITS = 6, POOL = 6, COL = { stit: new THREE.Color('#4fb8ff'), vypadek: new THREE.Color('#6fd0ff'), povel: new THREE.Color('#ffc64a') };
const geo = new THREE.SphereGeometry(1, 72, 28, 0, Math.PI * 2, 0, Math.PI * 0.56);
const material = () => new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
  uniforms: { uT: { value: 0 }, uC: { value: new THREE.Color() }, uK: { value: 0 }, uWave: { value: 0 }, uH: { value: Array.from({ length: HITS }, () => new THREE.Vector4(0, 1, 0, 9)) } },
  vertexShader: `varying vec3 vN, vV, vP; void main(){ vP=position; vec4 w=modelMatrix*vec4(position,1.); vN=normalize(mat3(modelMatrix)*position); vV=normalize(cameraPosition-w.xyz); gl_Position=projectionMatrix*viewMatrix*w; }`,
  // Síla podle úhlu pohledu, šestiúhelníková mřížka a kruhy od zásahů
  fragmentShader: `varying vec3 vN, vV, vP; uniform float uT, uK, uWave; uniform vec3 uC; uniform vec4 uH[${HITS}];
    float hex(vec2 p){ p.x*=1.1547; p.y+=mod(floor(p.x),2.)*.5; p=abs(mod(p,1.)-.5); return abs(max(p.x*1.5+p.y,p.y*2.)-1.); }
    void main(){ float f=pow(1.-abs(dot(normalize(vN),normalize(vV))),3.), a=atan(vP.x,vP.z), y=asin(clamp(vP.y,-1.,1.)), base=smoothstep(.16,.0,abs(vP.y+.01));
      float g=smoothstep(.09,.0,hex(vec2(a*9.55,y*11.)))*smoothstep(1.35,.9,y), h=0.;
      for(int i=0;i<${HITS};i++){ float d=distance(vP,uH[i].xyz), t=uH[i].w; h+=smoothstep(.14,.0,abs(d-t*1.1))*max(0.,1.-t*1.4)+smoothstep(.3,.0,d)*max(0.,1.-t*3.)*1.2; }
      float s=uWave>.5? f*.75+g*.16+base*.6 : f*.42+base*.42+g*(.055+h*.9)+h*.5+.022+.03*g*sin(uT*2.+y*9.);
      s*=uK; if(s<.003) discard; gl_FragColor=vec4(uC*s*1.7,s*.32); }`,
});

export class Fields {
  constructor(scene, fx, topAt) {
    this.fx = fx; this.h = topAt; this.t = 0; this.state = new Map(); this.list = [];
    this.mesh = Array.from({ length: POOL }, () => { const m = new THREE.Mesh(geo, material()); m.material.uniforms.uC.value.copy(COL.stit); m.frustumCulled = false; m.renderOrder = 4; m.position.y = -500; m.scale.setScalar(0.01); scene.add(m); return m; });
    this.wave = Array.from({ length: 3 }, () => { const m = new THREE.Mesh(geo, material()); m.material.uniforms.uWave.value = 1; m.visible = false; m.frustumCulled = false; m.renderOrder = 4; m.t = 9; scene.add(m); return m; }); this.waveI = 0;
  }
  pulse(x, z, r, c, T = 0.7) { const m = this.wave[this.waveI++ % 3]; m.position.set(x, this.h(x, z) - 0.2, z); m.r = r; m.t = 0; m.T = T; m.material.uniforms.uC.value.copy(c); }
  // Zásah kopule: kruh se rozběhne od místa, kam střela dopadla
  hit(id, x, z, off) {
    const s = this.state.get(id); if (!s) return; const b = s.b, r = b.def.dome.r, y = 1.5 + Math.random() * 5, d = Math.hypot(x - b.x, z - b.z) || 1, w = Math.sqrt(Math.max(0, r * r - y * y)), px = b.x + ((x - b.x) / d) * w, pz = b.z + ((z - b.z) / d) * w, py = (b.y ?? this.h(b.x, b.z)) + y;
    s.h[s.i++ % HITS].set((px - b.x) / r, y / r, (pz - b.z) / r, 0); this.fx.burst(5, (a, q, v) => this.fx.add(px, py, pz, Math.cos(a) * (2 + q * 4), v * 4, Math.sin(a) * (2 + q * 4), 0.3, 0.35, 0.05, 0.45, 0.8, 1, 1, 1, 1, 6)); this.fx.add(px, py, pz, 0, 0, 0, 0.14, 1.6, 2.8, 0.5, 0.8, 1, 0.8, 1);
    if (off) { this.pulse(b.x, b.z, r * 1.25, COL.stit, 0.9); this.fx.light(b.x, py + 4, b.z, 700, 0.7, '#7fc8ff'); this.fx.burst(40, (a, q, v) => this.fx.add(b.x + Math.cos(a) * r * 0.95, this.h(b.x, b.z) + v * 9, b.z + Math.sin(a) * r * 0.95, Math.cos(a) * 3, 1, Math.sin(a) * 3, 0.5 + q * 0.7, 0.5, 0.1, 0.45, 0.8, 1, 1, 1, 1, 7)); }
  }
  // Použitá schopnost
  skill(i, x, z) {
    const k = SKILL_KEYS[i], y = this.h(x, z), F = this.fx;
    if (k === 'vypadek') { this.pulse(x, z, SKILLS.vypadek.r, COL.vypadek, 0.8); F.light(x, y + 4, z, 900, 0.6, '#7fd0ff'); F.wave(x, z, SKILLS.vypadek.r); F.burst(26, (a, q, v) => F.add(x, y + 2, z, Math.cos(a) * (8 + q * 22), v * 6, Math.sin(a) * (8 + q * 22), 0.5 + q * 0.3, 0.5, 0.08, 0.45, 0.8, 1, 1, 1, 1.5, 5)); }
    else if (k === 'baraz') return; // rakety je vidět samy
    else if (k === 'povel') { this.pulse(x, z, SKILLS.povel.r, COL.povel, 1.1); F.light(x, y + 5, z, 420, 0.9, '#ffc860'); F.sparkle(x, y + 3, z, [1, 0.8, 0.3], 26); }
    else { F.light(x, y + 3, z, 260, 0.8, '#ff7a3a'); F.sparkle(x, y + 3, z, [1, 0.5, 0.15], 24); }
  }
  // Ovládnutá budova: zelené výboje kolem dokola
  hack(b) { const F = this.fx, y = b.y ?? this.h(b.x, b.z), r = b.def.radius; F.light(b.x, y + 4, b.z, 500, 0.9, '#4dff86'); F.wave(b.x, b.z, r * 2); F.burst(60, (a, q, v) => F.add(b.x + Math.cos(a) * r, y + v * 5, b.z + Math.sin(a) * r, Math.cos(a) * 2, 2 + q * 5, Math.sin(a) * 2, 0.7 + q * 0.8, 0.5, 0.1, 0.3, 1, 0.5, 1, 1, 1)); }
  forge(x, z) { const F = this.fx, y = this.h(x, z); F.light(x, y + 3, z, 600, 0.9, '#ff8a3a'); F.wave(x, z, 6); F.burst(46, (a, q, v) => F.add(x + Math.cos(a) * 1.5, y + 0.8 + v, z + Math.sin(a) * 1.5, Math.cos(a) * (2 + q * 8), 4 + v * 9, Math.sin(a) * (2 + q * 8), 0.6 + q * 0.9, 0.35, 0.06, 1, 0.55, 0.15, 1, 1, 0.8, 14)); F.burst(8, (a, q) => F.add(x, y + 1, z, Math.cos(a) * 3, 2 + q * 2, Math.sin(a) * 3, 1.6, 2, 6, 0.3, 0.28, 0.26, 0.45)); }

  // blds a units z obrazu bitvy, teams = místo → tým
  update(blds, units, dt, teams, paused) {
    this.t += dt; const L = (this.list.length = 0, this.list), on = new Set();
    for (const b of blds) {
      if (!b.def.dome || b.gone || b.prog < 1) continue; on.add(b.id); let s = this.state.get(b.id); if (!s) this.state.set(b.id, (s = { h: Array.from({ length: HITS }, () => new THREE.Vector4(0, 1, 0, 9)), i: 0, k: 0 })); s.b = b;
      const want = b.st ? 0.45 + b.st / 180 : 0; s.k += (want - s.k) * Math.min(1, dt * 5); for (const q of s.h) q.w = Math.min(9, q.w + dt * 1.6); if (b.st) L.push({ x: b.x, z: b.z, r: b.def.dome.r, team: teams[b.owner] });
    }
    for (const id of this.state.keys()) if (!on.has(id)) this.state.delete(id); const S = [...this.state.values()].filter((s) => s.k > 0.01);
    this.mesh.forEach((m, i) => { const s = S[i], u = m.material.uniforms; m.visible = !!s || this.t < 1.5; if (!s) return; const b = s.b, r = b.def.dome.r; m.position.set(b.x, b.y ?? this.h(b.x, b.z), b.z); m.scale.setScalar(r * (0.4 + 0.6 * Math.min(1, s.k * 2.2))); u.uT.value = this.t; u.uK.value = s.k; s.h.forEach((q, j) => u.uH.value[j].copy(q)); });
    for (const m of this.wave) { m.visible = m.t < m.T; if (!m.visible) continue; m.t += dt; const k = Math.min(1, m.t / m.T), e = 1 - (1 - k) ** 2.4; m.scale.setScalar(Math.max(0.01, m.r * e)); m.material.uniforms.uK.value = (1 - k) ** 1.2 * 1.3; m.material.uniforms.uT.value = this.t; }
    if (paused) return; const F = this.fx, P = (n) => Math.random() < dt * n, R = () => Math.random() - 0.5;
    const spark = (x, y, z, r) => { const px = x + R() * r * 2, py = y + Math.random() * 2.2, pz = z + R() * r * 2; for (let i = 0; i < 4; i++) F.add(px + R() * 0.8, py + R() * 0.8, pz + R() * 0.8, R() * 4, R() * 4, R() * 4, 0.12 + Math.random() * 0.1, 0.42, 0.1, 0.45, 0.82, 1, 1, 1); };
    for (const b of blds) if (b.stun && b.vis && P(9)) spark(b.x, (b.y ?? 0) + 1.5, b.z, b.def.radius); // vyřazená věž jiskří
    for (const u of units) {
      if (!(u.fl & 1984) || !u.view?.vis) continue; const y = u.view.y ?? 0, r = u.def.radius;
      if (u.fl & 64 && P(8)) spark(u.x, y + 0.7, u.z, r);
      if (u.fl & 256 && P(7)) F.add(u.x + R() * r * 2, y + 0.4, u.z + R() * r * 2, 0, 2.6, 0, 0.8, 0.5, 0.12, 1, 0.76, 0.28, 0.9, 1);
      if (u.fl & 1024 && P(26)) F.add(u.x + Math.sin(u.h) * 1.6 + R(), y + 2.4, u.z + Math.cos(u.h) * 1.6 + R(), R() * 9, 3 + Math.random() * 6, R() * 9, 0.7, 0.32, 0.06, 1, 0.55, 0.15, 1, 1, 0.8, 14);
      if (u.fl & 512 && P(9)) F.ping(u.x + R() * r, y + 2.6, u.z + R() * r); // montuje se kulomet
      if (u.fl & 32 && u.def.hack && P(20)) { const d = 6 + Math.random() * 8, s = Math.sin(u.h), c = Math.cos(u.h); F.add(u.x + s + R() * 0.4, y + 1.5, u.z + c + R() * 0.4, s * d * 1.4, 0.8 + Math.random(), c * d * 1.4, 1, 0.42, 0.3, 0.25, 1, 0.45, 1, 1, 0.3); } // proud dat do budovy
      if (u.fl & 128 && P(12)) { let m = null, bd = 1e9; for (const b of blds) if (b.def.pull && b.st) { const d = Math.hypot(b.x - u.x, b.z - u.z); if (d < bd) { bd = d; m = b; } } if (m) { const v = 1.6; F.add(u.x + R() * 2, y + 1.4, u.z + R() * 2, (m.x - u.x) * v, (6 - y) * v * 0.6, (m.z - u.z) * v, 0.55, 0.55, 0.15, 1, 0.32, 0.22, 0.9, 1, 0.4); } }
    }
  }
  clear() { this.state.clear(); this.list.length = 0; for (const m of this.wave) m.t = 9; }
}
