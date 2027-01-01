// Mosty na mapách OG a Fjord: betonová mostovka se třemi pruhy, ocelové oblouky pod ní, zábradlí a pilíře mimo plavební dráhu.
import * as THREE from 'three';
import { Builder, teamMaterial, setDetail, F } from './models.js';
import { fogged } from './warfog.js';
import { HAZ, CON } from './parts.js';
import { arch as arc } from '../sim/map.js';

const ROAD = '#44484c', KERB = '#9a968c', STEEL = '#55585e', DARK = '#2c3034', WHITE = '#d9d6cc', RAIL = '#8d9196';

function model(m) {
  setDetail(1, 1); const b = new Builder(1 / 6), W = m.w / 2, L = m.l / 2, n = Math.round(m.l / 2.5), V = (x, y, z) => new THREE.Vector3(x, y, z);
  const quad = (p, c) => { const N = V(0, 0, 0).crossVectors(V(0, 0, 0).subVectors(p[1], p[0]), V(0, 0, 0).subVectors(p[2], p[0])).normalize(); b.tri([p[0], p[1], p[2]], [N, N, N], c); b.tri([p[0], p[2], p[3]], [N, N, N], c); };
  // Pás od x0 do x1 podél oblouku: horní plocha o up nad vozovkou, spodní o lo pod ní
  const strip = (x0, x1, up, lo, c, z0 = -L, z1 = L, k = n) => { for (let i = 0; i < k; i++) {
    const a = z0 + ((z1 - z0) * i) / k, e = z0 + ((z1 - z0) * (i + 1)) / k, A = arc(m, a), E = arc(m, e);
    quad([V(x0, A + up, a), V(x0, E + up, e), V(x1, E + up, e), V(x1, A + up, a)], c); if (lo == null) continue;
    quad([V(x0, A - lo, a), V(x1, A - lo, a), V(x1, E - lo, e), V(x0, E - lo, e)], DARK);
    quad([V(x1, A + up, a), V(x1, E + up, e), V(x1, E - lo, e), V(x1, A - lo, a)], c); quad([V(x0, A + up, a), V(x0, A - lo, a), V(x0, E - lo, e), V(x0, E + up, e)], c);
  } };
  strip(-W, W, 0, 0.9, ROAD);
  for (const s of [-1, 1]) {
    const S = (a, c, ...r) => strip(...(s > 0 ? [a, c] : [-c, -a]), ...r);
    S(W, W + 1.7, 0.32, 1.25, KERB); S(W - 0.75, W - 0.45, 0.03, null, HAZ); // chodník a žlutá krajnice
    S(W + 1.15, W + 1.45, 1.35, -1.12, RAIL); S(W + 1.2, W + 1.4, 0.86, -0.72, RAIL); // dvě trubky zábradlí
    for (let i = 0, k = Math.round(m.l / 4); i <= k; i++) { const z = -L + (i / k) * m.l, y = arc(m, z); b.box(0.24, 1.15, 0.24, s * (W + 1.3), y + 0.8, z, STEEL, F); }
    // Dělicí čáry: tři pruhy
    for (let i = 0, k = Math.floor((m.l - 1) / 6.3); i < k; i++) { const z = -L + 2.4 + i * 6.3; S(W / 3 - 0.13, W / 3 + 0.13, 0.03, null, WHITE, z, z + 3, 2); }
    // Vjezdové sloupky s výstražnými pruhy a světla
    for (const e of [-1, 1]) { const z = e * (L - 1.6), y = arc(m, z); b.box(1.5, 2.6, 1.9, s * (W + 1.3), y + 0.7, z, KERB); for (let i = 0; i < 3; i++) b.box(1.56, 0.28, 1.96, s * (W + 1.3), y + 0.5 + i * 0.62, z, i % 2 ? DARK : HAZ, F); b.box(0.7, 0.3, 0.7, s * (W + 1.3), y + 2.15, z, '#fff3c4', F); }
    for (const z of [-L + 18, L - 18]) { const y = arc(m, z), x = s * (W + 1.3); b.cyl(0.1, 0.15, 5.2, 7, x, y + 3.2, z, STEEL); b.box(2.4, 0.12, 0.16, x - s * 1.1, y + 5.75, z, STEEL, F); b.box(0.9, 0.12, 0.34, x - s * 2.1, y + 5.66, z, '#fff3c4', F); }
  }
  // Ocelové nosníky pod mostovkou: oblouk mezi pilíři, uprostřed nejtenčí, aby lodě projely
  const P = L - 15.5, seg = Math.round(P / 1.4) * 2, low = (z) => arc(m, z) - 1.0 - 2.1 * (Math.abs(z) / P) ** 2;
  for (const x of [-12, -6, 0, 6, 12]) for (let i = 0; i < seg; i++) { const a = -P + (2 * i * P) / seg, e = a + (2 * P) / seg, w = 0.32, p = [V(x - w, low(a), a), V(x + w, low(a), a), V(x + w, low(e), e), V(x - w, low(e), e)], t = [V(x - w, arc(m, a) - 0.8, a), V(x + w, arc(m, a) - 0.8, a), V(x + w, arc(m, e) - 0.8, e), V(x - w, arc(m, e) - 0.8, e)]; quad(p, DARK); quad([p[1], t[1], t[2], p[2]], STEEL); quad([p[0], p[3], t[3], t[0]], STEEL); }
  // Pilíře stojí na dně u břehů, kudy lodě neplují
  for (const z of [-P, P]) { const y = arc(m, z) - 0.9; b.box(m.w - 1, 1.1, 2.2, 0, y - 0.55, z, CON); for (const x of [-10.5, 0, 10.5]) b.box(3.4, y + 6.5, 1.7, x, (y - 1.1 - 6.5) / 2 + 0.2, z, CON, { tx: 0.86, tz: 0.9 }); }
  // Opěry na březích
  for (const s of [-1, 1]) { const z = s * (L - 7.5), y = arc(m, z); b.box(m.w + 3, 4, 2.4, 0, y - 2.9, z, CON); }
  return b.build(0);
}

export function buildBridges(scene, map) {
  const mat = map.decks.length ? fogged(teamMaterial('zed')) : null, M = new THREE.Matrix4();
  for (const l of new Set(map.decks.map((d) => d.l))) { // stejně dlouhé mosty mají společný model
    const list = map.decks.filter((d) => d.l === l), g = model(list[0]), im = new THREE.InstancedMesh(g, mat, list.length); g.setAttribute('aAnim', new THREE.InstancedBufferAttribute(new Float32Array(list.length), 1));
    list.forEach((d, i) => im.setMatrixAt(i, M.makeRotationY(d.a ? Math.PI / 2 : 0).setPosition(d.x, 0.02, d.z))); im.castShadow = im.receiveShadow = true; im.computeBoundingSphere(); scene.add(im);
  }
}
