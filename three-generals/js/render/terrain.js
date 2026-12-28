// Terén, voda, stromy a skály.
import * as THREE from 'three';
import { fogged } from './warfog.js';
import { EXT, CELL, HALF, WATER_Y, noise } from '../sim/map.js';

function detailTexture() {
  const S = 256, c = document.createElement('canvas'); c.width = c.height = S;
  const g = c.getContext('2d'), im = g.createImageData(S, S);
  const n = (x, y, f, s) => { // bezešvý šum
    const a = x / S, b = y / S, p = noise(x * f, y * f, s), q = noise((x - S) * f, y * f, s), r = noise(x * f, (y - S) * f, s), t = noise((x - S) * f, (y - S) * f, s);
    return (p * (1 - a) + q * a) * (1 - b) + (r * (1 - a) + t * a) * b;
  };
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const v = 150 + 105 * (0.45 * n(x, y, 0.06, 1) + 0.35 * n(x, y, 0.21, 2) + 0.35 * n(x, y, 0.8, 3));
    const k = (y * S + x) * 4; im.data[k] = im.data[k + 1] = im.data[k + 2] = Math.min(255, v); im.data[k + 3] = 255;
  }
  g.putImageData(im, 0, 0);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(26, 26); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}

export function buildTerrain(map) {
  const group = new THREE.Group(), { VN, heights } = map;
  const pos = new Float32Array(VN * VN * 3), col = new Float32Array(VN * VN * 3), uv = new Float32Array(VN * VN * 2), idx = [];
  const C = (h) => new THREE.Color(h);
  const grass = C('#7f8f4c'), dry = C('#b39a5c'), dirt = C('#8f7347'), rock = C('#8a8378'), rock2 = C('#6d675f'), sand = C('#cdb98a'), bed = C('#4c5a4a'), snow = C('#a9a499');
  const c = new THREE.Color();
  for (let j = 0; j < VN; j++) for (let i = 0; i < VN; i++) {
    const k = j * VN + i, x = i * CELL - EXT, z = j * CELL - EXT, h = heights[k];
    pos.set([x, h, z], k * 3); uv.set([i / (VN - 1), j / (VN - 1)], k * 2);
    const hx = heights[k + (i < VN - 1 ? 1 : 0)] - heights[k - (i > 0 ? 1 : 0)], hz = heights[Math.min(VN - 1, j + 1) * VN + i] - heights[Math.max(0, j - 1) * VN + i];
    const slope = Math.hypot(hx, hz) / 4, a = noise(x * 0.05, z * 0.05, 31), b = noise(x * 0.17, z * 0.17, 32);
    c.copy(grass).lerp(dry, Math.min(1, Math.max(0, (a - 0.35) * 2.4))).lerp(dirt, Math.max(0, b - 0.62) * 1.6);
    for (const s of map.starts) { const d = Math.hypot(x - s.x, z - s.z); if (d < 27) c.lerp(dirt, 0.55 * Math.min(1, (27 - d) / 8)); }
    c.lerp(rock, Math.min(1, Math.max(0, (slope - 0.28) * 3.2))).lerp(rock2, Math.min(0.8, Math.max(0, (slope - 0.7) * 1.2)));
    if (h > 7) c.lerp(snow, Math.min(0.6, (h - 7) / 14));
    if (h < WATER_Y + 0.9) c.lerp(sand, Math.min(1, (WATER_Y + 0.9 - h) / 0.6));
    if (h < WATER_Y) c.lerp(bed, Math.min(1, (WATER_Y - h) / 1.6));
    col.set([c.r, c.g, c.b], k * 3);
    if (i < VN - 1 && j < VN - 1) idx.push(k, k + VN, k + 1, k + 1, k + VN, k + VN + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
  const ground = new THREE.Mesh(g, fogged(new THREE.MeshLambertMaterial({ vertexColors: true, map: detailTexture() })));
  ground.receiveShadow = true; group.add(ground);

  const water = new THREE.Mesh(new THREE.CircleGeometry(34, 40).rotateX(-Math.PI / 2),
    fogged(new THREE.MeshStandardMaterial({ color: '#2f7f92', roughness: 0.12, metalness: 0.25, transparent: true, opacity: 0.82 })));
  water.position.y = WATER_Y; water.receiveShadow = true; group.add(water);

  addDecor(group, map);
  return group;
}

function addDecor(group, map) {
  const merge = (parts) => {
    const p = [], col = [];
    for (const [geo, color] of parts) {
      const g = geo.index ? geo.toNonIndexed() : geo, a = g.attributes.position, c = new THREE.Color(color);
      for (let i = 0; i < a.count; i++) { p.push(a.getX(i), a.getY(i), a.getZ(i)); col.push(c.r, c.g, c.b); }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.computeVertexNormals(); return g;
  };
  const pine = merge([[new THREE.CylinderGeometry(0.12, 0.2, 1.2, 5).translate(0, 0.6, 0), '#5a4027'], [new THREE.ConeGeometry(1.35, 2.2, 7).translate(0, 2.0, 0), '#47683a'], [new THREE.ConeGeometry(1.0, 1.9, 7).translate(0, 3.2, 0), '#547a43']]);
  const bush = merge([[new THREE.IcosahedronGeometry(0.6, 0).scale(1.2, 0.8, 1).translate(0, 0.35, 0), '#7c8a45'], [new THREE.IcosahedronGeometry(0.4, 0).translate(0.6, 0.25, 0.25), '#8f9850']]);
  const stone = merge([[new THREE.DodecahedronGeometry(0.8, 0).scale(1.3, 0.8, 1), '#8d867a']]);
  const spots = { pine: [], bush: [], stone: [] };
  let n = 1; const rnd = () => noise(n++ * 7.31 + 0.5, n * 3.17 + 0.5, 77);
  for (let i = 0; i < 5200; i++) {
    const x = (rnd() * 2 - 1) * (EXT - 6), z = (rnd() * 2 - 1) * (EXT - 6), h = map.heightAt(x, z);
    if (h < WATER_Y + 0.7) continue;
    const out = Math.max(Math.abs(x), Math.abs(z)) > HALF - 3, cell = map.cellOf(x, z);
    const solid = out || (cell >= 0 && map.blocked[cell]), wood = noise(x * 0.06, z * 0.06, 41);
    if (out && wood > 0.38 && h < 15) spots.pine.push([x, h, z]);
    else if (solid && !out && h > 3.5 && rnd() > 0.45) spots.pine.push([x, h, z]);
    else if (solid && rnd() > 0.6) spots.stone.push([x, h, z]);
    else if (!solid && wood > 0.56 && rnd() > 0.72 && map.starts.every((s) => Math.hypot(x - s.x, z - s.z) > 28)) spots.bush.push([x, h, z]);
  }
  const mat = fogged(new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true })), m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
  for (const [k, geo, base] of [['pine', pine, 0.8], ['bush', bush, 0.8], ['stone', stone, 0.7]]) {
    const im = new THREE.InstancedMesh(geo, mat, spots[k].length);
    spots[k].forEach(([x, y, z], i) => { const s = base * (0.7 + rnd() * 0.8); im.setMatrixAt(i, m.compose(new THREE.Vector3(x, y - 0.1, z), q.setFromAxisAngle(up, rnd() * 6.3), new THREE.Vector3(s, s * (0.85 + rnd() * 0.3), s))); });
    im.castShadow = k !== 'bush'; im.receiveShadow = true; im.computeBoundingSphere(); group.add(im);
  }
}
