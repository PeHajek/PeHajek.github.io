// Modely jednotek skládané v kódu. Každý má 3 úrovně detailů (0 = nejvíc).
// Barevné plochy hráče jsou označené atributem aTeam a obarví se až při kreslení.
import * as THREE from 'three';

const TEAM = 'team';
export class Builder {
  constructor() { this.pos = []; this.col = []; this.team = []; }
  add(geo, color, m) {
    let g = geo.index ? geo.toNonIndexed() : geo;
    if (m) g.applyMatrix4(m);
    const p = g.attributes.position, c = new THREE.Color(color === TEAM ? '#ffffff' : color);
    for (let i = 0; i < p.count; i++) {
      this.pos.push(p.getX(i), p.getY(i), p.getZ(i)); this.col.push(c.r, c.g, c.b); this.team.push(color === TEAM ? 1 : 0);
    }
    return this;
  }
  // Kvádr; o.tx/o.tz = zúžení horní stěny, o.sz = posun horní stěny dopředu
  box(w, h, d, x, y, z, color, o = {}) {
    const g = new THREE.BoxGeometry(w, h, d), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) if (p.getY(i) > 0) {
      p.setX(i, p.getX(i) * (o.tx ?? 1)); p.setZ(i, p.getZ(i) * (o.tz ?? 1) + (o.sz ?? 0));
    }
    return this.add(g, color, this.mat(x, y, z, o));
  }
  // Válec; osa podle o.axis ('x', 'y', 'z')
  cyl(r0, r1, len, seg, x, y, z, color, o = {}) {
    const g = new THREE.CylinderGeometry(r1, r0, len, seg);
    if (o.axis === 'x') g.rotateZ(Math.PI / 2);
    if (o.axis === 'z') g.rotateX(Math.PI / 2);
    return this.add(g, color, this.mat(x, y, z, o));
  }
  mat(x, y, z, o) {
    return new THREE.Matrix4().compose(new THREE.Vector3(x, y, z),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(o.rx || 0, o.ry || 0, o.rz || 0)), new THREE.Vector3(1, 1, 1));
  }
  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.setAttribute('aTeam', new THREE.Float32BufferAttribute(this.team, 1));
    g.computeVertexNormals(); g.computeBoundingSphere();
    return g;
  }
}
const both = (fn) => { fn(-1); fn(1); };

function tracks(b, lod, { x, w, h, len, y = 0, color = '#23262a', wheel = '#4a4f55', wheels = 5 }) {
  both((s) => {
    b.box(w, h, len, s * x, y + h / 2, 0, color, { tz: 0.84 });
    if (lod === 0) for (let i = 0; i < wheels; i++) {
      const z = ((i + 0.5) / wheels - 0.5) * len * 0.82;
      b.cyl(h * 0.32, h * 0.32, 0.08, 10, s * (x + w / 2), y + h * 0.4, z, wheel, { axis: 'x' });
    }
  });
}

const MODELS = {
  // Unie: nízký klín s dvojicí ocasních křídel a dlouhou tenkou hlavní
  tank_unie(lod) {
    const h = new Builder(), t = new Builder(), W = '#e9eef4', G = '#aab6c4', D = '#39434f';
    if (lod < 2) tracks(h, lod, { x: 1.08, w: 0.5, h: 0.72, len: 4.1 });
    h.box(2.5, 0.62, 4.3, 0, 0.78, 0, W, { tx: 0.78, tz: 0.8, sz: -0.25 });
    h.box(1.7, 0.1, 1.2, 0, 1.12, -1.15, TEAM);
    both((s) => {
      h.box(0.12, 0.5, 3.7, s * 1.36, 0.72, -0.1, TEAM, { tz: 0.86 });
      h.box(0.1, 0.95, 0.95, s * 0.98, 1.5, -1.85, TEAM, { tz: 0.45, sz: -0.35, rz: -s * 0.32 });
      if (lod === 0) { h.box(0.34, 0.1, 0.12, s * 0.75, 0.86, 1.98, '#fff3c4'); h.box(0.5, 0.05, 0.8, s * 0.45, 1.13, -0.3, G); }
    });
    if (lod === 0) h.box(1.3, 0.16, 0.12, 0, 0.98, -2.05, D);
    t.box(1.62, 0.46, 2.0, 0, 0.24, -0.1, W, { tx: 0.66, tz: 0.7, sz: -0.16 });
    t.box(1.0, 0.08, 0.9, 0, 0.5, -0.35, TEAM);
    t.cyl(0.085, 0.075, 2.9, lod ? 5 : 8, 0, 0.27, 2.2, D, { axis: 'z' });
    if (lod === 0) {
      t.cyl(0.14, 0.14, 0.42, 8, 0, 0.27, 3.5, G, { axis: 'z' }); t.box(0.42, 0.36, 0.5, 0, 0.27, 0.9, G);
      t.cyl(0.035, 0.035, 0.75, 5, 0.5, 0.85, -0.65, D); t.cyl(0.02, 0.2, 0.14, 8, 0.5, 1.25, -0.65, '#5fd0ff');
    }
    return { hull: h, turret: t, at: [0, 1.08, 0.1], muzzle: [0, 0.27, 3.75] };
  },

  // Dynastie: široká masa, kulatá věž, zlaté rohy a krátká tlustá hlaveň
  tank_dynastie(lod) {
    const h = new Builder(), t = new Builder(), G = '#3f6b43', K = '#1d211f', A = '#d9a934';
    tracks(h, lod, { x: 1.55, w: 0.95, h: 1.12, len: 4.9, color: K, wheels: 6, wheel: '#5c5340' });
    h.box(2.5, 0.95, 4.5, 0, 0.98, 0, G, { tx: 0.9, tz: 0.88 });
    both((s) => {
      h.box(1.12, 0.14, 4.7, s * 1.55, 1.24, -0.05, TEAM);
      if (lod === 0) { h.box(0.1, 0.42, 3.9, s * 2.08, 0.98, 0, G); for (const z of [-1.4, 0, 1.4]) h.box(0.14, 0.2, 0.2, s * 2.1, 1.0, z, A); h.cyl(0.13, 0.16, 0.8, 7, s * 0.8, 1.5, -2.15, K, { rx: -0.5 }); }
    });
    h.box(2.2, 0.5, 0.35, 0, 0.95, 2.3, K, { rx: -0.35 });
    t.cyl(1.32, 0.92, 0.82, lod === 0 ? 14 : 8, 0, 0.42, -0.1, G); t.cyl(1.36, 1.36, 0.16, lod === 0 ? 14 : 8, 0, 0.08, -0.1, TEAM);
    t.cyl(0.26, 0.24, 1.75, lod ? 6 : 10, 0, 0.42, 1.75, K, { axis: 'z' }); t.cyl(0.36, 0.36, 0.42, lod ? 6 : 10, 0, 0.42, 2.6, A, { axis: 'z' });
    both((s) => {
      t.cyl(0.17, 0.12, 0.85, 6, s * 1.2, 0.62, 0.62, A, { rz: -s * 1.0, rx: 0.2 });
      t.cyl(0.12, 0.015, 0.85, 6, s * 1.62, 1.12, 0.78, A, { rz: -s * 0.12, rx: 0.25 });
    });
    if (lod === 0) { t.cyl(0.3, 0.3, 0.16, 10, -0.35, 0.9, -0.35, K); t.box(1.3, 0.4, 0.5, 0, 0.42, -1.3, K); }
    return { hull: h, turret: t, at: [0, 1.45, -0.15], muzzle: [0, 0.42, 2.9] };
  },

  // Duna: kolový podvozek s klepety, dělo na rameni zahnutém jako ocas štíra
  tank_duna(lod) {
    const h = new Builder(), t = new Builder(), O = '#d39a4c', B = '#7a5426', K = '#2a2521';
    const wheels = lod === 2 ? [-1.1, 1.1] : [-1.45, 0, 1.45];
    both((s) => {
      for (const z of wheels) { h.cyl(0.56, 0.56, 0.42, lod === 0 ? 12 : 7, s * 1.22, 0.56, z, K, { axis: 'x' }); if (lod === 0) h.cyl(0.26, 0.26, 0.45, 8, s * 1.23, 0.56, z, TEAM, { axis: 'x' }); }
      h.box(0.34, 0.26, 1.1, s * 0.86, 0.72, 2.35, TEAM, { ry: -s * 0.35 }); h.box(0.24, 0.2, 0.6, s * 0.86, 0.72, 3.0, B, { ry: s * 0.5 });
    });
    h.box(1.75, 0.55, 3.7, 0, 0.92, 0, O, { tx: 0.72, tz: 0.8 });
    h.box(1.1, 0.42, 1.0, 0, 1.3, 1.0, B, { tx: 0.7, tz: 0.6, sz: -0.1 });
    if (lod === 0) { h.box(0.85, 0.16, 0.1, 0, 1.33, 1.42, '#58d8cf', { rx: -0.5 }); h.box(1.3, 0.3, 0.7, 0, 1.25, -0.2, '#a5723a'); }
    t.cyl(0.55, 0.45, 0.24, lod === 0 ? 10 : 6, 0, 0.12, 0, K);
    t.box(0.42, 0.42, 1.15, 0, 0.55, -0.55, O, { rx: 0.95 }); t.box(0.38, 0.38, 1.05, 0, 1.35, -0.88, TEAM, { rx: 1.75 });
    t.box(0.42, 0.4, 1.15, 0, 1.92, -0.25, O, { rx: 0.05 });
    t.cyl(0.12, 0.1, 1.9, lod ? 5 : 8, 0, 1.9, 1.15, K, { axis: 'z' });
    if (lod === 0) { t.cyl(0.18, 0.18, 0.3, 8, 0, 1.9, 1.95, B, { axis: 'z' }); both((s) => t.cyl(0.06, 0.06, 0.95, 6, s * 0.3, 1.75, 0.25, B, { axis: 'z' })); }
    return { hull: h, turret: t, at: [0, 1.15, -0.75], muzzle: [0, 1.9, 2.15] };
  },

  // Impérium: vysoký hranatý kolos s radlicí, komíny a rudým průzorem
  tank_imperium(lod) {
    const h = new Builder(), t = new Builder(), S = '#4b4e54', D = '#303237', K = '#1b1c1f';
    tracks(h, lod, { x: 1.4, w: 0.8, h: 1.0, len: 4.4, color: K, wheels: 4, wheel: '#55585e' });
    h.box(2.3, 1.35, 4.0, 0, 1.15, -0.1, S, { tx: 0.92, tz: 0.9 });
    h.box(4.3, 1.15, 0.28, 0, 0.72, 2.6, D, { rx: -0.22 }); h.box(4.3, 0.16, 0.34, 0, 0.22, 2.75, TEAM);
    both((s) => {
      h.box(0.2, 0.2, 0.9, s * 1.2, 0.8, 2.1, K); h.cyl(0.22, 0.2, 1.3, lod ? 6 : 9, s * 0.72, 2.35, -1.75, K);
      if (lod === 0) { h.cyl(0.25, 0.25, 0.14, 9, s * 0.72, 2.95, -1.75, TEAM); h.box(0.1, 0.7, 2.6, s * 1.16, 1.35, 0, D); }
    });
    t.box(1.85, 1.1, 2.0, 0, 0.55, -0.1, S, { tx: 0.86, tz: 0.86 }); t.box(1.3, 0.16, 0.1, 0, 0.72, 0.86, '#ff3b30');
    t.box(1.5, 0.14, 1.5, 0, 1.16, -0.1, TEAM);
    t.box(0.42, 0.42, 1.9, 0, 0.35, 1.6, D); t.box(0.56, 0.56, 0.4, 0, 0.35, 2.55, K);
    return { hull: h, turret: t, at: [0, 1.82, 0], muzzle: [0, 0.35, 2.85] };
  },
};

// Sběrač: kabina, korba na krystaly a vpředu nakládací buben; vzhled podle frakce
function harvester(st) {
  return (lod) => {
    const h = new Builder(), t = new Builder();
    if (st.wheels) both((s) => { for (const z of [-1.7, 0, 1.7]) h.cyl(0.62, 0.62, 0.5, lod ? 7 : 12, s * 1.35, 0.62, z, st.dark, { axis: 'x' }); });
    else tracks(h, lod, { x: 1.35, w: 0.62, h: 0.95, len: 4.9, color: st.dark });
    h.box(2.3, 0.5, 4.8, 0, 0.98, 0, st.body); h.box(2.5, 1.25, 2.9, 0, 1.75, -0.85, st.body, { tx: st.flare, tz: 1.06 });
    h.box(2.1, 0.3, 2.4, 0, 2.38, -0.85, '#5fd6e8', { tx: 0.6, tz: 0.6 });
    h.box(1.7, 1.15, 1.1, 0, 1.75, 1.25, TEAM, { tx: 0.82, tz: 0.7, sz: -0.12 }); h.box(1.3, 0.42, 0.1, 0, 1.95, 1.74, '#1d2a30', { rx: -0.25 });
    h.cyl(0.52, 0.52, 2.5, lod ? 6 : 10, 0, 0.75, 2.75, st.metal, { axis: 'x' });
    if (lod === 0) { for (let i = 0; i < 6; i++) { const a = (i / 6) * 6.283; h.box(2.5, 0.12, 0.3, 0, 0.75 + Math.sin(a) * 0.55, 2.75 + Math.cos(a) * 0.55, st.dark, { rx: -a }); } both((s) => { h.box(0.14, 0.2, 1.3, s * 1.1, 0.9, 2.2, st.metal); h.box(0.12, 0.9, 2.5, s * 1.32, 1.7, -0.85, TEAM); }); }
    t.box(0.5, 0.18, 0.5, 0, 0, 0, st.metal);
    return { hull: h, turret: t, at: [0, 2.4, 1.1], muzzle: [0, 0, 0] };
  };
}
MODELS.sberac_unie = harvester({ body: '#e4eaf1', dark: '#39434f', metal: '#9fb0c2', flare: 1.12 });
MODELS.sberac_dynastie = harvester({ body: '#3f6b43', dark: '#1d211f', metal: '#d9a934', flare: 1.0 });
MODELS.sberac_duna = harvester({ body: '#d39a4c', dark: '#2a2521', metal: '#7a5426', flare: 1.2, wheels: true });
MODELS.sberac_imperium = harvester({ body: '#4b4e54', dark: '#1b1c1f', metal: '#7b7f86', flare: 0.94 });

// ---- Pěchota, džípy, protiletadlové vozy a vrtulníky ----
// Základ je společný, barvy a doplňky dávají každé frakci vlastní siluetu.
const LOOK = {
  unie: { body: '#e4eaf1', dark: '#39434f', metal: '#9fb0c2', glow: '#7fdcff', skin: '#aab6c4' },
  dynastie: { body: '#3f6b43', dark: '#1d211f', metal: '#d9a934', glow: '#ffcf5a', skin: '#d9b48a' },
  duna: { body: '#d39a4c', dark: '#2a2521', metal: '#7a5426', glow: '#58e0d6', skin: '#b98a5c' },
  imperium: { body: '#4b4e54', dark: '#1b1c1f', metal: '#7b7f86', glow: '#ff3b30', skin: '#303237' },
};
// Pěšák: trup = nohy, věž = tělo se zbraní. Je schválně větší než ve skutečnosti, aby byl vidět.
function soldier(f, rocket) {
  const st = LOOK[f];
  return (lod) => {
    const h = new Builder(), t = new Builder(), n = lod === 0 ? 8 : 5;
    both((s) => { h.box(0.32, 1.0, 0.36, s * 0.24, 0.5, s * 0.14, st.dark, { tx: 1.15, tz: 1.15 }); if (lod === 0) h.box(0.36, 0.18, 0.56, s * 0.24, 0.09, s * 0.14 + 0.08, st.dark); });
    t.box(0.86, 0.95, 0.52, 0, 0.45, 0, f === 'imperium' ? st.dark : st.body, { tx: 1.12 }); t.box(0.92, 0.3, 0.58, 0, 0.72, 0, TEAM);
    if (f === 'unie') { t.cyl(0.32, 0.26, 0.5, n, 0, 1.24, 0, st.body); t.box(0.46, 0.16, 0.12, 0, 1.24, 0.27, st.glow); }
    if (f === 'dynastie') { t.cyl(0.24, 0.24, 0.36, n, 0, 1.12, 0, st.skin); t.cyl(0.58, 0.08, 0.34, n, 0, 1.42, 0, st.metal); }
    if (f === 'duna') { t.cyl(0.25, 0.25, 0.4, n, 0, 1.14, 0, st.skin); t.cyl(0.36, 0.26, 0.28, n, 0, 1.4, 0, TEAM); t.box(0.7, 1.25, 0.1, 0, 0.2, -0.36, TEAM, { tx: 0.75, rx: 0.16 }); }
    if (f === 'imperium') { t.box(0.62, 0.52, 0.6, 0, 1.2, 0, st.metal, { tx: 0.8, tz: 0.8 }); t.box(0.5, 0.1, 0.1, 0, 1.24, 0.29, st.glow); both((s) => t.box(0.4, 0.4, 0.6, s * 0.62, 0.8, 0, st.metal)); }
    if (rocket) { t.cyl(0.19, 0.19, 1.9, lod ? 5 : 9, 0.46, 1.08, 0.15, st.dark, { axis: 'z' }); t.cyl(0.25, 0.2, 0.32, lod ? 5 : 9, 0.46, 1.08, 1.1, TEAM, { axis: 'z' }); } else { t.box(0.15, 0.22, 1.35, 0.3, 0.55, 0.62, st.dark); if (lod === 0) t.box(0.1, 0.3, 0.14, 0.3, 0.38, 0.6, st.metal); }
    if (lod < 2) both((s) => t.box(0.22, 0.22, 0.75, s * 0.44, 0.55, 0.32, st.body, { rx: 0.2 }));
    return { hull: h, turret: t, at: [0, 1.0, 0], muzzle: rocket ? [0.46, 1.08, 1.3] : [0.3, 0.55, 1.35] };
  };
}
const wheels = (h, lod, st, list, x, r) => both((s) => { for (const z of list) { h.cyl(r, r, 0.4, lod ? 7 : 12, s * x, r, z, '#23262a', { axis: 'x' }); if (lod === 0) h.cyl(r * 0.45, r * 0.45, 0.44, 8, s * x, r, z, st.metal, { axis: 'x' }); } });
function jeep(f) {
  const st = LOOK[f];
  return (lod) => {
    const h = new Builder(), t = new Builder(); wheels(h, lod, st, [-1.15, 1.2], 0.98, 0.52);
    h.box(1.7, 0.5, 3.5, 0, 0.86, 0, st.body, { tx: 0.92, tz: 0.94 }); h.box(1.5, 0.28, 1.1, 0, 1.18, 1.05, TEAM, { tx: 0.9, tz: 0.85, sz: -0.08 }); h.box(1.45, 0.5, 0.1, 0, 1.42, 0.42, st.glow, { rx: -0.35 });
    if (f === 'unie') both((s) => h.box(0.1, 0.6, 0.6, s * 0.75, 1.4, -1.45, TEAM, { tz: 0.5, sz: -0.2, rz: -s * 0.3 }));
    if (f === 'dynastie') h.box(1.9, 0.35, 0.25, 0, 0.75, 1.85, st.metal);
    if (f === 'duna') both((s) => { h.box(0.12, 0.12, 2.2, s * 0.78, 1.75, -0.6, st.metal); h.box(0.12, 0.7, 0.12, s * 0.78, 1.42, -1.65, st.metal); });
    if (f === 'imperium') h.box(1.9, 0.75, 0.2, 0, 0.75, 1.95, st.metal, { rx: -0.3 });
    t.cyl(0.4, 0.34, 0.3, lod ? 6 : 10, 0, 0.15, 0, st.dark); t.box(0.34, 0.36, 0.7, 0, 0.45, 0.05, st.metal); t.box(0.9, 0.55, 0.08, 0, 0.5, 0.35, TEAM); both((s) => t.cyl(0.06, 0.05, 1.2, lod ? 4 : 7, s * 0.12, 0.5, 0.95, st.dark, { axis: 'z' }));
    return { hull: h, turret: t, at: [0, 1.25, -0.75], muzzle: [0, 0.5, 1.6] };
  };
}
function flak(f) {
  const st = LOOK[f];
  return (lod) => {
    const h = new Builder(), t = new Builder();
    if (f === 'duna' || f === 'unie') wheels(h, lod, st, [-1.5, 0, 1.5], 1.12, 0.55); else tracks(h, lod, { x: 1.15, w: 0.5, h: 0.8, len: 4.1, color: st.dark });
    h.box(2.0, 0.65, 4.1, 0, 0.98, 0, st.body, { tx: 0.9, tz: 0.9 }); h.box(1.6, 0.4, 0.9, 0, 1.45, 1.3, TEAM, { tx: 0.85, tz: 0.7, sz: -0.1 });
    t.cyl(0.8, 0.7, 0.4, lod ? 7 : 12, 0, 0.2, 0, st.dark); t.box(1.0, 0.6, 1.1, 0, 0.6, -0.1, st.body, { tx: 0.8 }); t.box(0.8, 0.12, 0.8, 0, 0.95, -0.1, TEAM);
    both((s) => { t.box(0.4, 0.55, 0.95, s * 0.78, 0.62, 0.05, st.metal); for (const y of lod < 2 ? [0.48, 0.76] : [0.62]) t.cyl(0.075, 0.065, 1.7, lod ? 4 : 7, s * 0.78, y + 0.42, 1.15, st.dark, { axis: 'z', rx: -0.38 }); });
    if (lod === 0) { t.cyl(0.05, 0.05, 0.6, 5, 0, 1.25, -0.5, st.dark); t.box(1.0, 0.4, 0.08, 0, 1.6, -0.5, st.metal, { rx: 0.25 }); }
    return { hull: h, turret: t, at: [0, 1.25, -0.5], muzzle: [0, 1.4, 1.9] };
  };
}
// Vrtulník: trup míří dopředu, "věž" je točící se rotor.
function heli(f) {
  const st = LOOK[f];
  return (lod) => {
    const h = new Builder(), t = new Builder(), n = lod === 0 ? 10 : 6;
    h.box(1.25, 1.15, 3.1, 0, 0, 0.4, st.body, { tx: 0.75, tz: 0.82 }); h.box(0.95, 0.7, 1.0, 0, 0.12, 1.75, '#1d2a30', { tx: 0.7, tz: 0.5, sz: -0.2 }); h.box(1.32, 0.26, 2.4, 0, -0.12, 0.2, TEAM);
    h.box(0.4, 0.45, 2.7, 0, 0.22, -2.4, st.body, { tz: 1 }); h.box(0.12, 1.15, 0.7, 0, 0.75, -3.6, TEAM, { tz: 0.6, sz: -0.2 }); h.cyl(0.55, 0.55, 0.06, n, 0.2, 0.62, -3.55, st.dark, { axis: 'x' });
    const wing = f === 'imperium' ? 1.5 : f === 'unie' ? 1.7 : 1.35;
    both((s) => { h.box(wing, 0.14, 0.75, s * (0.5 + wing / 2), -0.1, 0.05, f === 'unie' ? TEAM : st.metal, { rz: s * (f === 'unie' ? 0.18 : -0.08) }); h.cyl(0.24, 0.24, 1.1, n, s * (0.35 + wing), -0.3, 0.1, st.dark, { axis: 'z' }); if (lod === 0) h.box(0.1, 0.1, 2.2, s * 0.6, -0.95, 0.2, st.dark); });
    h.cyl(0.16, 0.16, 0.5, 6, 0, 0.75, 0.1, st.dark);
    for (let i = 0; i < 2; i++) t.box(0.3, 0.05, 6.4, 0, 0, 0, '#2c3034', { ry: (i * Math.PI) / 2 }); t.cyl(0.24, 0.24, 0.2, 7, 0, 0, 0, st.metal);
    return { hull: h, turret: t, at: [0, 1.05, 0.1], muzzle: [0, -0.3, 1.2], spin: true };
  };
}
for (const f of Object.keys(LOOK)) { MODELS['strelec_' + f] = soldier(f, false); MODELS['raketak_' + f] = soldier(f, true); MODELS['dzip_' + f] = jeep(f); MODELS['protiletadlo_' + f] = flak(f); MODELS['vrtulnik_' + f] = heli(f); }

// ---- Zvláštní jednotky frakcí ----
// Dron Unie: ploché křídlo se dvěma rotory
MODELS.zvlastni_unie = (lod) => {
  const st = LOOK.unie, h = new Builder(), t = new Builder(), n = lod === 0 ? 14 : 7;
  h.box(0.7, 0.4, 1.9, 0, 0, 0.1, st.body, { tx: 0.6, tz: 0.7 }); h.box(0.4, 0.2, 0.3, 0, 0.02, 0.95, st.glow); both((s) => { h.box(1.0, 0.1, 0.7, s * 0.75, 0.05, 0, TEAM, { tz: 0.6 }); h.cyl(0.62, 0.62, 0.16, n, s * 1.45, 0.08, 0, st.dark); h.cyl(0.52, 0.52, 0.18, n, s * 1.45, 0.08, 0, st.metal); });
  h.box(0.08, 0.45, 0.4, 0, 0.3, -0.75, TEAM, { tz: 0.5, sz: -0.12 }); h.cyl(0.06, 0.05, 0.8, 6, 0, -0.24, 0.7, st.dark, { axis: 'z' }); t.box(0.1, 0.05, 0.9, 0, 0, 0, '#2c3034');
  return { hull: h, turret: t, at: [0, 0.32, 0], muzzle: [0, -0.24, 1.2], spin: true };
};
// Samohybné dělo Dynastie: dlouhá hlaveň zvednutá k nebi
MODELS.zvlastni_dynastie = (lod) => {
  const st = LOOK.dynastie, h = new Builder(), t = new Builder(); tracks(h, lod, { x: 1.35, w: 0.7, h: 0.95, len: 5.2, color: st.dark, wheels: 6, wheel: '#5c5340' });
  h.box(2.3, 0.7, 5.0, 0, 1.05, 0, st.body, { tx: 0.92, tz: 0.94 }); h.box(2.0, 0.6, 1.1, 0, 1.6, 1.8, TEAM, { tx: 0.9, tz: 0.8 }); both((s) => h.box(0.3, 0.9, 0.3, s * 0.95, 0.5, -2.7, st.metal, { rx: 0.5 }));
  t.cyl(0.95, 0.8, 0.5, lod ? 7 : 12, 0, 0.2, 0, st.dark); t.box(1.6, 0.9, 1.5, 0, 0.75, -0.3, st.body, { tx: 0.85 }); t.box(1.3, 0.12, 1.2, 0, 1.25, -0.3, TEAM); t.cyl(0.24, 0.17, 5.4, lod ? 6 : 10, 0, 1.9, 2.4, st.dark, { axis: 'z', rx: -0.42 }); t.cyl(0.3, 0.3, 0.5, lod ? 6 : 10, 0, 2.95, 4.75, st.metal, { axis: 'z', rx: -0.42 });
  return { hull: h, turret: t, at: [0, 1.35, -1.1], muzzle: [0, 3.05, 5.0] };
};
// Raketová bugina Duny: trubkový rám a dvojice raketnic
MODELS.zvlastni_duna = (lod) => {
  const st = LOOK.duna, h = new Builder(), t = new Builder(); wheels(h, lod, st, [-1.3, 1.45], 1.05, 0.58); h.box(1.1, 0.4, 3.3, 0, 0.8, 0, st.body, { tx: 0.8, tz: 0.85 }); h.box(0.95, 0.3, 0.9, 0, 1.1, 1.0, TEAM, { tz: 0.6 });
  both((s) => { h.box(0.1, 0.1, 1.5, s * 0.55, 1.75, -0.1, st.metal); h.box(0.1, 0.8, 0.1, s * 0.55, 1.38, 0.6, st.metal, { rx: -0.3 }); h.box(0.1, 0.8, 0.1, s * 0.55, 1.38, -0.8, st.metal); }); h.box(0.7, 0.4, 0.1, 0, 1.3, 0.75, st.glow, { rx: -0.5 });
  t.cyl(0.35, 0.3, 0.3, 7, 0, 0.1, 0, st.dark); both((s) => { t.box(0.5, 0.5, 1.5, s * 0.5, 0.5, 0.1, TEAM, { rx: -0.15 }); if (lod < 2) for (const y of [0.4, 0.68]) t.cyl(0.1, 0.1, 0.2, 6, s * 0.5, y + 0.08, 0.9, st.dark, { axis: 'z' }); });
  return { hull: h, turret: t, at: [0, 1.55, -1.1], muzzle: [0.5, 0.65, 1.1] };
};
// Obří tank Impéria: čtyři pásy a dvě hlavně
MODELS.zvlastni_imperium = (lod) => {
  const st = LOOK.imperium, h = new Builder(), t = new Builder(); tracks(h, lod, { x: 2.1, w: 1.1, h: 1.35, len: 6.4, color: st.dark, wheels: 6, wheel: '#55585e' });
  h.box(3.4, 1.5, 6.0, 0, 1.55, 0, st.body, { tx: 0.92, tz: 0.9 }); h.box(5.6, 1.3, 0.35, 0, 0.85, 3.6, '#303237', { rx: -0.25 }); h.box(5.6, 0.2, 0.4, 0, 0.3, 3.8, TEAM); both((s) => { h.box(1.2, 0.2, 5.4, s * 2.1, 1.5, 0, TEAM); h.cyl(0.32, 0.28, 1.8, lod ? 6 : 9, s * 1.1, 3.0, -2.5, st.dark); });
  t.box(3.0, 1.4, 3.2, 0, 0.7, -0.2, st.body, { tx: 0.82, tz: 0.82 }); t.box(2.2, 0.2, 0.12, 0, 0.95, 1.3, st.glow); t.box(2.2, 0.16, 2.2, 0, 1.46, -0.2, TEAM); both((s) => { t.cyl(0.27, 0.25, 3.4, lod ? 6 : 10, s * 0.55, 0.5, 2.8, st.dark, { axis: 'z' }); t.cyl(0.36, 0.36, 0.5, lod ? 6 : 10, s * 0.55, 0.5, 4.3, st.metal, { axis: 'z' }); });
  if (lod === 0) { t.cyl(0.4, 0.4, 0.3, 10, -0.7, 1.65, -0.6, st.dark); t.cyl(0.05, 0.05, 1.6, 5, 1.0, 2.2, -1.0, st.dark); }
  return { hull: h, turret: t, at: [0, 2.3, -0.3], muzzle: [0.55, 0.5, 4.7] };
};

export function buildModel(type) {
  const lods = [0, 1, 2].map((lod) => { const m = MODELS[type](lod); return { hull: m.hull.build(), turret: m.turret.build(), at: m.at, muzzle: m.muzzle, spin: !!m.spin }; });
  return { lods, at: lods[0].at, muzzle: lods[0].muzzle, spin: lods[0].spin };
}

// Materiál, který míchá pevné barvy modelu s barvou hráče.
export function teamMaterial() {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, metalness: 0.18, flatShading: true });
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aTeam;')
      .replace('#include <color_vertex>', `#include <color_vertex>
        #ifdef USE_INSTANCING_COLOR
          vColor.rgb = mix(color.rgb, instanceColor.rgb, aTeam);
        #endif`);
  };
  return m;
}
