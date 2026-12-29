// Ropné vrty: kývající čerpadlo, nádrž, vlajka v barvě majitele a kruh, ve kterém ho pěšáci obsazují.
import * as THREE from 'three';
import { Builder, teamMaterial, setDetail, level, F } from './models.js';
import { fogged } from './warfog.js';
import { TEAM, tube, turn, prism, mat } from './shape.js';
import { HAZ, CON, barrel, hoop } from './parts.js';
import { WELL } from '../sim/wells.js';

const DARK = '#2c3034', STEEL = '#8d9196', RUST = '#7a5426', PY = 3.5, CY = 1.45, CZ = -2.15;
function pump(b) {
  const lod = level(), near = lod === 0, both = (fn) => { fn(-1); fn(1); };
  // Podstavec: betonová deska, kaluže nafty a ocelové lyžiny
  b.box(4.6, 1.5, 7.2, 0, -0.62, 0.2, CON, { tx: 0.96, tz: 0.97 }); if (near) { for (const [x, z, r] of [[0.5, 2.5, 0.8], [-1.2, -1.6, 0.6]]) b.cyl(r, r, 0.02, 14, x, 0.14, z, '#23201d'); both((s) => { for (let i = 0; i < 6; i++) b.box(0.3, 0.03, 0.55, s * 2.0, 0.145, -2.7 + i * 1.15, i % 2 ? DARK : HAZ, F); }); }
  both((s) => b.box(0.24, 0.34, 5.0, s * 0.62, 0.3, -0.7, DARK)); if (lod < 2) for (const z of [-2.8, -1.2, 0.4, 1.6]) b.box(1.5, 0.2, 0.22, 0, 0.28, z, DARK);
  // Stojan ze čtyř nohou
  both((s) => { for (const z of [-0.9, 0.95]) tube(b, [[s * 0.95, 0.35, z], [s * 0.2, PY - 0.1, z * 0.12]], near ? 0.1 : 0.12, STEEL, { seg: 8, step: 1 }); if (lod < 2) { tube(b, [[s * 0.66, 1.5, -0.6], [s * 0.66, 1.5, 0.64]], 0.055, STEEL, { step: 1 }); tube(b, [[s * 0.42, 2.5, -0.36], [s * 0.42, 2.5, 0.4]], 0.05, STEEL, { step: 1 }); } });
  if (near) { for (let i = 0; i < 7; i++) { const t = 0.12 + i * 0.12; b.box(0.5, 0.045, 0.05, 0, 0.35 + (PY - 0.5) * t, -0.98 * (1 - t) - 0.1, STEEL, F); } for (const z of [-0.86, 0.9]) tube(b, [[-0.85, 0.7, z], [0.6, 1.9, z * 0.62]], 0.04, STEEL, { step: 1 }); }
  b.cyl(0.2, 0.2, 0.9, 12, 0, PY, 0, DARK, { axis: 'x' });
  // Vahadlo s hlavou; kývá se kolem čepu na stojanu
  b.moving([1, PY, 0, 0.27], () => {
    b.box(0.34, 0.52, 5.0, 0, PY + 0.28, 0.12, TEAM); b.box(0.5, 0.08, 4.9, 0, PY + 0.56, 0.12, DARK); b.box(0.5, 0.08, 4.9, 0, PY, 0.12, DARK);
    const n = [12, 6, 3][lod] ?? 3, arc = []; for (let i = 0; i <= n; i++) { const a = 0.36 - (i / n) * 0.98; arc.push([Math.cos(a) * 3.15, Math.sin(a) * 3.15]); } // čelo hlavy je oblouk se středem v čepu
    const P = [[2.2, 0.75], ...arc, [2.3, -1.0]].map(([z, y]) => [y, z]); prism(b, P, [[-0.2, 0.04], [-0.16, 0], [0.16, 0], [0.2, 0.04]], TEAM, { M: mat(0, PY, 0, 0, 0, Math.PI / 2), bottom: true, crease: 40 });
    if (near) both((s) => { b.cyl(0.32, 0.32, 0.05, 16, s * 0.23, PY - 0.1, 2.62, DARK, { axis: 'x' }); b.cyl(0.2, 0.2, 0.07, 14, s * 0.24, PY - 0.1, 2.62, HAZ, { axis: 'x' }); });
    if (lod < 2) both((s) => tube(b, [[s * 0.16, PY - 0.75, 3.12], [s * 0.05, 1.75, 3.05]], 0.028, STEEL, { step: 1, seg: 5 })); b.box(0.5, 0.12, 0.22, 0, 1.78, 3.05, DARK); b.cyl(0.05, 0.05, 1.3, 8, 0, 1.2, 3.05, '#aab6c4');
    b.box(1.5, 0.2, 0.26, 0, PY + 0.12, -2.25, DARK); both((s) => tube(b, [[s * 0.68, PY + 0.1, -2.25], [s * 0.68, CY + 0.1, CZ - 0.2]], 0.075, STEEL, { step: 1, seg: 8 })); // táhla ke klice
  });
  // Klika se závažím
  b.moving([2, CY, CZ, 1], () => { b.cyl(0.12, 0.12, 1.6, 10, 0, CY, CZ, STEEL, { axis: 'x' }); both((s) => { b.box(0.12, 0.34, 2.1, s * 0.56, CY, CZ + 0.32, DARK); b.box(0.24, 0.95, 0.75, s * 0.56, CY, CZ + 0.95, HAZ); b.cyl(0.475, 0.475, 0.24, 18, s * 0.56, CY, CZ + 1.3, HAZ, { axis: 'x' }); b.cyl(0.14, 0.14, 0.3, 10, s * 0.64, CY, CZ - 0.62, STEEL, { axis: 'x' }); }); });
  // Převodovka a motor
  b.box(0.7, 1.25, 0.95, 0, 1.0, CZ, DARK, { tx: 0.8, tz: 0.8 }); b.cyl(0.36, 0.36, 0.95, 16, 0, 0.82, -3.05, TEAM, { axis: 'x' }); if (near) { for (let i = 0; i < 5; i++) b.cyl(0.39, 0.39, 0.04, 16, -0.3 + i * 0.15, 0.82, -3.05, DARK, { axis: 'x' }); b.box(0.1, 0.62, 1.5, 0.52, 1.0, -2.65, HAZ, { rx: -0.35 }); }
  // Ústí vrtu s ventily a potrubí do nádrže
  b.cyl(0.42, 0.36, 0.35, 14, 0, 0.32, 3.05, DARK); b.cyl(0.17, 0.17, 0.75, 12, 0, 0.75, 3.05, RUST); if (lod < 2) { b.box(0.34, 0.26, 0.34, 0, 0.82, 3.05, STEEL); turn(b, [[0.17, -0.03], [0.22, 0], [0.17, 0.03], [0.12, 0], [0.17, -0.03]], 0.42, 0.82, 3.05, '#ff5a3c', { axis: 'x', seg: 16 }); tube(b, [[0, 0.82, 3.05], [0.32, 0.82, 3.05]], 0.05, STEEL, { step: 1 }); }
  tube(b, [[0, 0.75, 3.05], [-0.7, 0.75, 3.05], [-1.5, 0.7, 2.7], [-1.55, 0.6, 1.9]], 0.09, STEEL, { seg: 8 });
  turn(b, near ? [[0.02, 1.95], [0.5, 1.88], [0.72, 1.72], [0.74, 1.2], [0.78, 1.17], [0.78, 1.1], [0.74, 1.07], [0.74, 0.12]].reverse() : [[0.74, 0.12], [0.74, 1.7], [0.02, 1.95]], -1.55, 0.02, 1.15, '#b7c0c8', { seg: 24 }); hoop(b, 0.76, 0.05, 0.34, -1.55, 1.3, 1.15, TEAM, { seg: 24 });
  if (near) { for (let i = 0; i < 6; i++) b.box(0.3, 0.035, 0.035, -1.55, 0.4 + i * 0.26, 1.93, DARK, F); both((s) => tube(b, [[-1.55 + s * 0.16, 0.15, 1.93], [-1.55 + s * 0.16, 1.95, 1.93]], 0.022, DARK, { step: 1 })); barrel(b, 1.6, 1.3, RUST, 0.13); barrel(b, 1.85, 0.75, '#39434f', 0.13); barrel(b, 1.35, 0.8, '#8f3324', 0.13); }
  // Stožár s vlajkou a světlem
  tube(b, [[1.75, 0.1, -2.6], [1.75, 5.1, -2.6]], 0.055, '#aab6c4', { step: 1, seg: 7 }); b.ball(0.11, 1.75, 5.16, -2.6, HAZ); const k = [10, 6, 3][lod] ?? 3; b.moving([8, 0, -2.6, 0.16], () => { for (let i = 0; i < k; i++) b.box(0.03, 0.95, 1.7 / k + 0.01, 1.75, 4.5, -2.6 - ((i + 0.5) * 1.7) / k, TEAM, F); });
}

const NOBODY = new THREE.Color('#9aa0a2'), GOLD = new THREE.Color('#ffe7a0');
export class WellsView {
  constructor(scene, map, units) {
    this.map = map; this.units = units; const n = map.wells.length, m = fogged(teamMaterial('zed')); this.turnA = new Float32Array(n); this.speed = new Float32Array(n); this.fr = new THREE.Frustum(); this.pm = new THREE.Matrix4(); this.M = new THREE.Matrix4(); this.sph = new THREE.Sphere(new THREE.Vector3(), 6);
    this.lods = [0, 1, 2].map((l) => { setDetail(l, l); const b = new Builder(1 / 6); pump(b); const g = b.build(0); g.setAttribute('aAnim', new THREE.InstancedBufferAttribute(new Float32Array(n), 1)); const i = new THREE.InstancedMesh(g, m, n); i.count = 0; i.frustumCulled = false; i.castShadow = i.receiveShadow = true; i.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3); scene.add(i); return i; });
    // Pootočení, ať nestojí všechny stejně; pravidelně, aby byly rohy mapy rovnocenné
    this.at = map.wells.map((o) => { const y = map.heightAt(o.x, o.z), a = Math.atan2(o.x, o.z) + 0.9; return { y, m: new THREE.Matrix4().compose(new THREE.Vector3(o.x, y, o.z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), a), new THREE.Vector3(1, 1, 1)) }; });
    this.rings = map.wells.map((o) => { const N = 72, p = [], ix = []; for (let i = 0; i <= N; i++) for (const r of [WELL.r - 0.28, WELL.r]) { const a = (i / N) * 6.2832, x = o.x + Math.cos(a) * r, z = o.z + Math.sin(a) * r; p.push(x, map.heightAt(x, z) + 0.16, z); } for (let i = 0; i < N; i++) if (i % 3 < 2) { const a = i * 2; ix.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(ix); g.computeBoundingSphere(); const q = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.5, depthWrite: false, side: THREE.DoubleSide })); q.renderOrder = 2; scene.add(q); return q; });
  }
  update(state, camera, dt, paused) {
    this.fr.setFromProjectionMatrix(this.pm.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)); for (const l of this.lods) l.count = 0;
    this.map.wells.forEach((o, i) => {
      const s = state?.get(o.id), own = s && s.owner >= 0, col = (own && this.units.colors?.[s.owner]) || NOBODY, A = this.at[i];
      this.speed[i] += ((own ? 1.7 : 0) - this.speed[i]) * Math.min(1, dt * 1.2); if (!paused) this.turnA[i] = (this.turnA[i] + dt * this.speed[i]) % 6.28319; // rozjíždí se i dobíhá pozvolna
      this.rings[i].material.color.copy(col); if (s && s.k > 0 && s.k < 1) this.rings[i].material.color.lerp(GOLD, 0.35 + 0.35 * Math.sin(performance.now() / 160));
      this.sph.center.set(o.x, A.y + 2.5, o.z); if (!this.fr.intersectsSphere(this.sph)) return;
      const d = camera.position.distanceTo(this.sph.center), l = this.lods[d < 90 ? 0 : d < 150 ? 1 : 2], n = l.count++; l.setMatrixAt(n, A.m); l.setColorAt(n, col); l.geometry.attributes.aAnim.array[n] = this.turnA[i];
      if (s && s.k > 0 && s.k < 1) this.units.addBar(o.x, A.y + 6.1, o.z, s.k, this.units.colors?.[own ? s.owner : s.by] || NOBODY);
    });
    for (const l of this.lods) { l.visible = l.count > 0; if (l.count) { l.instanceMatrix.needsUpdate = l.instanceColor.needsUpdate = l.geometry.attributes.aAnim.needsUpdate = true; } }
  }
}
