// Terén, voda, tráva, stromy a skály.
import * as THREE from 'three';
import { fogged, shared, SUBS } from './warfog.js';
import { tex } from './textures.js';
import { EXT, LAND, CELL, HALF, WATER_Y, noise } from '../sim/map.js';

const cut = (v) => Math.min(1, Math.max(0, v));
// Udusaná zem kolem budov: malá mapa, kterou čte terén i tráva.
const WN = 300, wornData = new Uint8Array(WN * WN);
export const ground = { uH: { value: null }, uW: { value: null }, uWorn: { value: null } };
export function setWorn(list) {
  wornData.fill(0);
  for (const b of list) {
    const r = b.def.radius + 3.2, k = WN / (HALF * 2), i0 = Math.max(0, Math.floor((b.x - r + HALF) * k)), i1 = Math.min(WN - 1, Math.ceil((b.x + r + HALF) * k)), j0 = Math.max(0, Math.floor((b.z - r + HALF) * k)), j1 = Math.min(WN - 1, Math.ceil((b.z + r + HALF) * k));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const x = Math.abs((i + 0.5) / k - HALF - b.x), z = Math.abs((j + 0.5) / k - HALF - b.z), d = Math.hypot(Math.max(0, x - b.def.radius + 1), Math.max(0, z - b.def.radius + 1)), v = 255 * cut(1.15 - d / 4); if (v > wornData[j * WN + i]) wornData[j * WN + i] = v; }
  }
  if (ground.uWorn.value) ground.uWorn.value.needsUpdate = true;
}
const dataTex = (data, n, format, type) => { const t = new THREE.DataTexture(data, n, n, format, type); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; return t; };

export function buildTerrain(map) {
  const group = new THREE.Group(), { VN, heights, grass, tops, shore } = map, NN = VN * VN;
  const pos = new Float32Array(NN * 3), w = new Float32Array(NN * 4), hTex = new Uint16Array(NN), wTex = new Uint8Array(NN * 4), TL = 60, tiles = {};
  for (let j = 0; j < VN; j++) for (let i = 0; i < VN; i++) {
    const k = j * VN + i, x = i * CELL - EXT, z = j * CELL - EXT, h = heights[k]; pos.set([x, h, z], k * 3); hTex[k] = THREE.DataUtils.toHalfFloat(h);
    const hx = heights[k + (i < VN - 1 ? 1 : 0)] - heights[k - (i > 0 ? 1 : 0)], hz = heights[Math.min(VN - 1, j + 1) * VN + i] - heights[Math.max(0, j - 1) * VN + i];
    const slope = Math.hypot(hx, hz) / 4, a = noise(x * 0.05, z * 0.05, 31), b = noise(x * 0.17, z * 0.17, 32);
    let dirt = cut((a - 0.5) * 2.6) * 0.75 + cut((b - 0.66) * 2.2), beach = shore(x, z), sand = Math.max(cut((WATER_Y + 0.8 - h) / 0.5), cut((beach + 6.5 + b * 4) / 2.2)), rock = cut((slope - 0.3) * 3.4 + (h > 7 ? (h - 7) / 12 : 0));
    for (const s of map.starts) { const d = Math.hypot(x - s.x, z - s.z); if (d < 27) dirt = Math.max(dirt, 0.62 * cut((27 - d) / 8)); }
    for (const s of [...map.deposits, ...map.wells]) { const d = Math.hypot(x - s.x, z - s.z); if (d < 11) dirt = Math.max(dirt, cut(((grass ? 8 : 11) - d) / 4)); }
    if (grass) { // mapa OG: základny a okraje jsou písek, tráva jen kolem řeky a na ostrůvku
      const G = grass[k]; dirt *= 0.25 + 0.75 * G; sand = Math.max(sand, 1 - G); rock = Math.max(rock, cut((h - 1.5 - tops[k] * 4.5) / 1.1));
      for (const m of map.decks) { const q = Math.max(Math.abs(x - m.x) - m.w / 2 - 1, Math.abs(z - m.z) - m.l / 2 - 2); if (q < 3.5) { const v = cut(1 - q / 3.5 + (b - 0.5) * 0.9); dirt = Math.max(dirt, v); sand *= 1 - v; } }
    }
    dirt = cut(dirt) * (1 - rock) * (1 - sand); sand *= 1 - rock * 0.8; const v = [Math.max(0, 1 - dirt - rock - sand), dirt, rock, sand]; w.set(v, k * 4); wTex.set(v.map((q) => Math.min(255, q * 255)), k * 4);
    if (i < VN - 1 && j < VN - 1) (tiles[((j / TL) | 0) * 99 + ((i / TL) | 0)] ||= []).push(k, k + VN, k + 1, k + 1, k + VN, k + VN + 1);
  }
  ground.uH.value?.dispose(); ground.uW.value?.dispose(); ground.uH.value = dataTex(hTex, VN, THREE.RedFormat, THREE.HalfFloatType); ground.uW.value = dataTex(wTex, VN, THREE.RGBAFormat, THREE.UnsignedByteType); ground.uWorn.value ||= dataTex(wornData, WN, THREE.RedFormat, THREE.UnsignedByteType);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('aW', new THREE.BufferAttribute(w, 4)); g.setIndex(Object.values(tiles).flat()); g.computeVertexNormals();
  const m = new THREE.MeshLambertMaterial();
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, ground, shared); for (const [u, t] of [['tG', 'trava'], ['tH', 'hlina'], ['tS', 'skala'], ['tP', 'pisek'], ['tN1', 'nTH'], ['tN2', 'nSP']]) s.uniforms[u] = { value: tex[t] };
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aW; varying vec4 vW; varying vec3 vP, vG;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvW=aW; vP=position; vG=normal;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec4 vW; varying vec3 vP, vG; uniform sampler2D tG,tH,tS,tP,tN1,tN2,uWorn; vec3 gN;`)
      .replace('#include <map_fragment>', `
        vec2 q=vP.xz; vec4 mac=texture2D(uCl,q*.011), mic=texture2D(uCl,q*.055+.37); vec4 w=vW; float worn=texture2D(uWorn,q/uMap.x+.5).r; worn=smoothstep(.25,.75,worn+(mic.b-.5)*.5+(mic.g-.5)*.4)*(1.-w.z);
        w=mix(w,vec4(0.,1.,0.,0.),worn); w+=vec4(0.,(mac.g-.5)*1.1*w.x,0.,0.); w.xy=max(w.xy,0.);
        vec3 an=pow(abs(vG),vec3(3.)); an/=an.x+an.y+an.z;
        // Povrchy, které tu nejsou, se vůbec nečtou (šetří grafickou kartu).
        vec2 gx=dFdx(q),gy=dFdy(q); vec4 a=vec4(0.),b=a,c=a,d=a,nA=a,nB=a,nD=a; float a2=0.; vec3 rn=vec3(0.);
        if(w.x>.01){ a=textureGrad(tG,q*.16,gx*.16,gy*.16); a2=textureGrad(tG,vec2(q.y,-q.x)*.047,vec2(gx.y,-gx.x)*.047,vec2(gy.y,-gy.x)*.047).a; nA=textureGrad(tN1,q*.16,gx*.16,gy*.16)*2.-1.; }
        if(w.y>.01){ b=textureGrad(tH,q*.12,gx*.12,gy*.12); nB=textureGrad(tN1,q*.12,gx*.12,gy*.12)*2.-1.; }
        if(w.w>.01){ d=textureGrad(tP,q*.13,gx*.13,gy*.13); nD=textureGrad(tN2,q*.13,gx*.13,gy*.13)*2.-1.; }
        if(w.z>.01){ vec3 ex=dFdx(vP)*.075,ey=dFdy(vP)*.075,u=vP*.075; vec4 n0=textureGrad(tN2,u.xz,ex.xz,ey.xz)*2.-1.,n1=textureGrad(tN2,u.zy,ex.zy,ey.zy)*2.-1.,n2=textureGrad(tN2,u.xy,ex.xy,ey.xy)*2.-1.;
          c=textureGrad(tS,u.xz,ex.xz,ey.xz)*an.y+textureGrad(tS,u.zy,ex.zy,ey.zy)*an.x+textureGrad(tS,u.xy,ex.xy,ey.xy)*an.z; rn=vec3(n0.x,0.,n0.y)*an.y+vec3(0.,n1.y,n1.x)*an.x+vec3(n2.x,n2.y,0.)*an.z; }
        vec4 hh=w+vec4(a.a,b.a,c.a,d.a)*.7*step(.01,w); float mx=max(max(hh.x,hh.y),max(hh.z,hh.w))-.22; hh=max(hh-mx,0.); hh/=hh.x+hh.y+hh.z+hh.w;
        vec3 gr=a.rgb*(.55+a2*.95)*mix(vec3(.80,.98,.74),vec3(1.42,1.16,.72),smoothstep(.3,.72,mac.r+(mic.r-.5)*.3)); vec3 dr=b.rgb*mix(vec3(.85,.82,.8),vec3(1.2,1.1,.95),mac.g)*(1.-worn*.22);
        vec3 col=gr*hh.x+dr*hh.y+c.rgb*mix(.75,1.15,mac.r)*hh.z+d.rgb*.55*hh.w; float wet=smoothstep(${(WATER_Y + 0.55).toFixed(2)},${(WATER_Y + 0.1).toFixed(2)},vP.y); col*=1.-wet*.45; col*=mix(vec3(1.),vec3(.35,.62,.62),smoothstep(${WATER_Y.toFixed(2)},${(WATER_Y - 2).toFixed(2)},vP.y));
        diffuseColor.rgb=col*1.05;
        gN=normalize(vG+vec3(nA.x,0.,nA.y)*.55*hh.x+vec3(nB.z,0.,nB.w)*.8*hh.y+rn*1.1*hh.z+vec3(nD.z,0.,nD.w)*.6*hh.w);`)
      .replace('#include <normal_fragment_maps>', 'normal=normalize((viewMatrix*vec4(gN,0.)).xyz);');
  };
  // Po dlaždicích: kreslí se jen to, co je v záběru
  fogged(m); for (const ix of Object.values(tiles)) {
    const t = new THREE.BufferGeometry(); for (const a in g.attributes) t.setAttribute(a, g.attributes[a]); t.setIndex(ix); const box = new THREE.Box3(), v = new THREE.Vector3(); for (const q of ix) box.expandByPoint(v.fromBufferAttribute(g.attributes.position, q)); t.boundingBox = box; t.boundingSphere = box.getBoundingSphere(new THREE.Sphere());
    const land = new THREE.Mesh(t, m); land.receiveShadow = true; land.renderOrder = 0.5; group.add(land);
  }
  addWater(group); addDecor(group, map); group.grass = addGrass(group, map); return group;
}

const HUV = `vec2 huv(vec2 p){ return ((p+uMap.y)/${CELL.toFixed(1)}+.5)/uMap.z; }`;
function addWater(group) {
  const m = new THREE.MeshStandardMaterial({ color: '#17616f', roughness: 0.08, metalness: 0, transparent: true, envMapIntensity: 1.2 });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { uH: ground.uH, tV: { value: tex.nVlny }, ...shared });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvP=position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vP; uniform sampler2D uH,tV; uniform vec4 uSub[${SUBS}]; uniform vec3 uSubL[${SUBS}]; ${HUV}`)
      .replace('#include <map_fragment>', `vec2 q=vP.xz; vec3 n1=texture2D(tV,q*.075+uTime*vec2(.012,.008)).xyz*2.-1., n2=texture2D(tV,q*.17+uTime*vec2(-.017,.013)).xyz*2.-1.; vec3 n3=texture2D(tV,q*.021+uTime*vec2(.006,-.004)).xyz*2.-1.; vec2 wn=(n1.xy+n2.xy)*.32+n3.xy*.22;
        float dep=${WATER_Y.toFixed(2)}-texture2D(uH,huv(q)).r; float k=smoothstep(0.,2.4,dep); diffuseColor.rgb=mix(vec3(.10,.42,.40),vec3(.02,.13,.19),k); diffuseColor.a=mix(.35,.93,smoothstep(0.,1.4,dep)); diffuseColor.a=mix(diffuseColor.a,1.,smoothstep(1.8,3.,dep)); float big=smoothstep(2.6,4.,dep); diffuseColor.rgb*=1.-big*.25*texture2D(uCl,q*.013+uTime*.002).r;
        float ff=texture2D(uCl,q*.09+uTime*.006).g; float surf=dep>1.7?0.:smoothstep(.86,1.,sin(dep*4.6+uTime*.9+ff*2.6))*smoothstep(1.7,.5,dep)*smoothstep(.35,.6,ff); float foam=surf*.55+smoothstep(.72,.98,ff*.55+(1.-smoothstep(0.,.16,dep+sin(uTime*.9+q.x*.3+q.y*.25)*.03))*.6); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.8,.86,.84),foam*.85); diffuseColor.a=max(diffuseColor.a,foam*.8)*smoothstep(0.,.1,dep);
        // Nad ponorkou voda zprůhlední, aby trup prosvítal; tvar se vlní s hladinou
        float sub=0.; vec2 ray=(q-cameraPosition.xz)/max(1.,cameraPosition.y-(${WATER_Y.toFixed(2)})); for(int i=0;i<${SUBS};i++){ vec3 l=uSubL[i]; if(l.z<=0.) break; vec4 s=uSub[i]; vec2 d=q+ray*l.z+wn*.5-s.xy; if(dot(d,d)>64.) continue; sub=max(sub,mix(.64,.5,smoothstep(1.6,2.8,l.z))*(1.-smoothstep(.8,1.3,length(vec2(d.x*s.w-d.y*s.z,d.x*s.z+d.y*s.w)/(l.xy+.35))))); } diffuseColor.a*=1.-sub;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=mix(.1,.8,foam);').replace('#include <normal_fragment_maps>', 'normal=normalize((viewMatrix*vec4(wn.x,1.,wn.y,0.)).xyz);');
  };
  const water = new THREE.Mesh(new THREE.PlaneGeometry(1500, 1500, 24, 24).rotateX(-Math.PI / 2), fogged(m)); water.position.y = WATER_Y; water.receiveShadow = true; water.renderOrder = 1; group.add(water);
}

// ---- Tráva: pevný počet trsů, které se „přelévají“ kolem středu pohledu ----
function addGrass(group) {
  const S = 128, N = 34000, g = new THREE.InstancedBufferGeometry(), p = [], n = [];
  for (let i = 0; i < 5; i++) { const a = i * 1.257 + 0.3, x = Math.cos(a), z = Math.sin(a), l = 0.3 + (i % 3) * 0.07; p.push(x * 0.07 - z * 0.05, 0, z * 0.07 + x * 0.05, x * 0.07 + z * 0.05, 0, z * 0.07 - x * 0.05, x * (0.14 + l * 0.4), l * 1.35, z * (0.14 + l * 0.4)); n.push(0, 1, 0, 0, 1, 0, 0, 1, 0); }
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); const o = new Float32Array(N * 4); for (let i = 0; i < N; i++) o.set([Math.random() * S, Math.random() * S, Math.random(), Math.random()], i * 4);
  g.setAttribute('aO', new THREE.InstancedBufferAttribute(o, 4)); g.instanceCount = N; const uC = { value: new THREE.Vector3() };
  const m = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, ground, shared, { uC });
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nattribute vec4 aO; varying vec3 vT; uniform vec3 uC; uniform sampler2D uH,uW,uWorn,uCl; uniform float uTime; uniform vec3 uMap; ${HUV}`)
      .replace('#include <begin_vertex>', `vec2 b=uC.xy+mod(aO.xy-uC.xy+${S / 2}.,${S}.)-${S / 2}.; vec2 hu=huv(b); float ww=texture2D(uW,hu).r, wo=texture2D(uWorn,b/uMap.x+.5).r; vec4 mac=texture2D(uCl,b*.011);
        float sc=smoothstep(.35,.8,ww+(aO.z-.5)*.5-(mac.g-.5)*.6)*step(wo,.12)*(.65+aO.w*.75)*uC.z*smoothstep(${S / 2}.,${S / 2 - 12}.,max(abs(b.x-uC.x),abs(b.y-uC.y))); float an=aO.z*6.283; vec3 q=position*sc; q.xz=mat2(cos(an),sin(an),-sin(an),cos(an))*q.xz;
        float wi=sin(uTime*1.7+b.x*.35+b.y*.22)*.5+sin(uTime*3.1+b.x*.9)*.25; q.xz+=vec2(.75,.35)*wi*q.y*q.y*.7; vec3 transformed=vec3(b.x,texture2D(uH,hu).r-.03,b.y)+q; float tip=step(.05,position.y);
        vec3 gc=mix(vec3(.105,.15,.045),vec3(.27,.25,.09),smoothstep(.3,.72,mac.r)); vT=gc*mix(.75,1.75,tip); if(aO.w>.985) vT=mix(vT,aO.z>.5?vec3(.55,.42,.08):vec3(.42,.42,.36),tip);`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vT;').replace('#include <color_fragment>', 'diffuseColor.rgb=vT;').replace('#include <normal_fragment_begin>', 'vec3 normal=normalize((viewMatrix*vec4(0.,1.,0.,0.)).xyz); vec3 nonPerturbedNormal=normal;');
  };
  const mesh = new THREE.Mesh(g, fogged(m)); mesh.frustumCulled = false; mesh.receiveShadow = true; group.add(mesh);
  return { mesh, on: true, update(x, z, d) { const k = cut((112 - d) / 35); mesh.visible = this.on && k > 0; g.instanceCount = N * Math.min(1, 0.45 + k * 0.7) | 0; uC.value.set(x, z, k); } };
}

// ---- Stromy, keře a balvany ----
class Bush { // trojúhelníky s vlastní barvou a normálou
  constructor() { this.p = []; this.n = []; this.c = []; this.u = []; }
  v(x, y, z, nx, ny, nz, c) { const l = Math.hypot(nx, ny, nz) || 1; this.p.push(x, y, z); this.n.push(nx / l, ny / l, nz / l); this.c.push(...c); this.u.push((x + z * 0.6) * 0.55, (y + z * 0.3) * 0.55); }
  build() { const g = new THREE.BufferGeometry(); for (const [k, a, s] of [['position', this.p, 3], ['normal', this.n, 3], ['color', this.c, 3], ['uv', this.u, 2]]) g.setAttribute(k, new THREE.Float32BufferAttribute(a, s)); return g; }
  trunk(h, r, c, seg = 6) { for (let i = 0; i < seg; i++) { const a = (i / seg) * 6.283, b = ((i + 1) / seg) * 6.283, A = [Math.cos(a), Math.sin(a)], B = [Math.cos(b), Math.sin(b)], q = r * 0.55; for (const [d, y, s] of [[A, 0, r], [A, h, q], [B, 0, r], [B, 0, r], [A, h, q], [B, h, q]]) this.v(d[0] * s, y, d[1] * s, d[0], 0.1, d[1], c); } }
  // Shluk listí: pomačkaná koule s měkkým stínováním
  blob(x, y, z, r, seed, dark, light) { const g = new THREE.IcosahedronGeometry(1, 1), a = g.attributes.position; for (let i = 0; i < a.count; i++) { const X = a.getX(i), Y = a.getY(i), Z = a.getZ(i), k = r * (0.72 + 0.55 * noise(X * 2.3 + seed, Z * 2.3 + Y * 1.9 + seed, 5)), t = cut(0.45 + Y * 0.45 + (k / r - 1) * 0.9); this.v(x + X * k, y + Y * k * 0.85, z + Z * k, X, Y + 0.35, Z, dark.map((d, q) => d + (light[q] - d) * t)); } }
}
function pineGeo(seed, tone) {
  const b = new Bush(), dk = [0.32 * tone, 0.5 * tone, 0.36 * tone], lt = [1.35 * tone, 1.75 * tone, 1.05 * tone]; b.trunk(1.6, 0.2, [0.9, 0.55, 0.32]); const T = 8;
  for (let t = 0; t < T; t++) {
    const f = t / (T - 1), y = 0.8 + f * 3.5, R = 1.55 * (1 - f) ** 0.85 + 0.16, n = 11 - Math.round(f * 4), top = y + 0.62;
    for (let i = 0; i < n; i++) { const a = ((i + (t % 2) * 0.5 + noise(i * 3.1, t * 2.7, seed) * 0.5) / n) * 6.283, r = R * (0.8 + 0.4 * noise(i * 1.7, t * 5.3, seed + 3)), w = (2.5 / n) * 1.25, x = Math.cos(a), z = Math.sin(a), yy = y - r * 0.24; for (const s of [-1, 1]) { const c = a + s * w * 0.55, m = r * 0.62; b.v(0, top, 0, x, 1, z, dk); const P = [[x * r, yy, z * r, lt], [Math.cos(c) * m, y - 0.02, Math.sin(c) * m, dk.map((d, q) => (d + lt[q]) * 0.42)]]; if (s < 0) P.reverse(); for (const q of P) b.v(q[0], q[1], q[2], x, 0.9, z, q[3]); } }
  }
  return b.build();
}
function leafGeo(seed, dark, light) { const b = new Bush(); b.trunk(1.9, 0.2, [0.8, 0.55, 0.36]); b.blob(0, 2.9, 0, 1.25, seed, dark, light); for (let i = 0; i < 4; i++) { const a = i * 1.57 + seed; b.blob(Math.cos(a) * 0.95, 2.2 + (i % 2) * 0.5, Math.sin(a) * 0.95, 0.85, seed + i * 3, dark, light); } return b.build(); }
// Keř: trs širokých listů, tmavý uvnitř a světlý na špičkách
function bushGeo(seed) {
  const b = new Bush(), dk = [0.3, 0.42, 0.2], lt = [1.25, 1.55, 0.65];
  for (let i = 0; i < 38; i++) { const a = i * 2.4 + seed, e = 0.25 + noise(i * 1.9, seed, 3) * 1.05, l = 0.55 + noise(i * 3.7, seed, 4) * 0.5, x = Math.cos(a), z = Math.sin(a), R = Math.cos(e) * l, H = Math.sin(e) * l, w = 0.14, ox = x * 0.12, oz = z * 0.12, mx = ox + x * R * 0.55, mz = oz + z * R * 0.55, my = 0.05 + H * 0.72, md = dk.map((d, q) => (d + lt[q]) * 0.45), T = [ox + x * R, 0.05 + H * 0.92, oz + z * R]; for (const s of [-1, 1]) { b.v(ox, 0.02, oz, x, 1, z, dk); b.v(mx - z * w * s, my, mz + x * w * s, x, 1, z, md); b.v(...T, x, 1.2, z, lt); } }
  return b.build();
}
export function stoneGeo(seed, detail = 2) {
  const g = new THREE.IcosahedronGeometry(1, detail), a = g.attributes.position, uv = new Float32Array(a.count * 2); const pl = Array.from({ length: 9 }, (_, i) => new THREE.Vector3(noise(i * 5.1, seed, 1) - 0.5, noise(i * 3.3, seed, 2) - 0.4, noise(i * 7.7, seed, 3) - 0.5).normalize()), v = new THREE.Vector3();
  for (let i = 0; i < a.count; i++) { v.fromBufferAttribute(a, i).normalize(); let k = 1.05; for (const n of pl) { const d = v.dot(n); if (d > 0.1) k = Math.min(k, 0.72 / d); } k *= 0.95 + 0.12 * noise(v.x * 4 + seed, v.z * 4 + v.y * 3, 8); a.setXYZ(i, v.x * k * 1.25, v.y * k * 0.85, v.z * k); }
  g.computeVertexNormals(); const n = g.attributes.normal; for (let i = 0; i < a.count; i++) { const x = Math.abs(n.getX(i)), y = Math.abs(n.getY(i)), z = Math.abs(n.getZ(i)), P = [a.getX(i), a.getY(i), a.getZ(i)]; uv.set(y > x && y > z ? [P[0], P[2]] : x > z ? [P[2], P[1]] : [P[0], P[1]], i * 2); }
  for (let i = 0; i < uv.length; i++) uv[i] *= 0.28; g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); return g;
}

function addDecor(group, map) {
  const kinds = {
    pine: { geo: [pineGeo(1, 1), pineGeo(9, 0.82)], base: 0.95 }, leaf: { geo: [leafGeo(2, [0.45, 0.6, 0.25], [1.7, 2.0, 0.85]), leafGeo(7, [0.6, 0.55, 0.2], [2.3, 1.9, 0.7])], base: 0.85 },
    bush: { geo: [bushGeo(1), bushGeo(6)], base: 1 },
    stone: { geo: [stoneGeo(1), stoneGeo(5), stoneGeo(12)], base: 0.85, rock: true }, pebble: { geo: [stoneGeo(4, 1)], base: 0.85, rock: true },
  };
  const spots = { pine: [], leaf: [], bush: [], stone: [], pebble: [] }; let n = 1; const rnd = () => noise(n++ * 7.31 + 0.5, n * 3.17 + 0.5, 77);
  const { shore, grass, deck, VN } = map, lx = LAND.x + 4, lz = LAND.z + 4, count = Math.round(4 * lx * lz * 0.06878);
  for (let i = 0; i < count; i++) {
    const x = (rnd() * 2 - 1) * lx, z = (rnd() * 2 - 1) * lz, h = map.heightAt(x, z); if (h < WATER_Y + 0.7 || map.wells.some((o) => Math.hypot(x - o.x, z - o.z) < 5)) continue;
    const out = shore(x, z) > -9, cell = map.cellOf(x, z), solid = cell >= 0 && map.blocked[cell], wood = noise(x * 0.06, z * 0.06, 41), free = map.starts.every((s) => Math.hypot(x - s.x, z - s.z) > 28);
    if (deck?.[cell]) continue;
    if (grass && grass[Math.round((z + EXT) / CELL) * VN + Math.round((x + EXT) / CELL)] < 0.5) { // písek: kameny na skalách, občas suchý keř
      if (solid && h > 1.5) { if (rnd() > 0.35) spots.stone.push([x, h, z, 1.3]); } else if (!solid && free && rnd() > 0.93) spots.bush.push([x, h, z, 0.75]); else if (!solid && rnd() > 0.9) spots.pebble.push([x, h, z, 0.24]); continue;
    }
    if (out) { if (solid && rnd() > 0.6) spots.stone.push([x, h, z, 0.8]); else if (rnd() > 0.7) spots[rnd() > 0.5 ? 'bush' : 'pebble'].push([x, h, z, rnd() > 0.5 ? 0.7 : 0.25]); }
    else if (solid && h > 3.5 && rnd() > 0.45) spots.pine.push([x, h, z, 0.9]);
    else if (solid && rnd() > 0.45) spots.stone.push([x, h, z, 1.5]);
    else if (!solid && wood > 0.54 && rnd() > 0.66 && free) spots.bush.push([x, h, z, 1]);
    else if (!solid && rnd() > 0.88) spots.pebble.push([x, h, z, 0.22]);
  }
  const leafMat = new THREE.MeshLambertMaterial({ vertexColors: true, map: tex.trava, side: THREE.DoubleSide });
  leafMat.onBeforeCompile = (s) => { Object.assign(s.uniforms, shared); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime;').replace('#include <begin_vertex>', `#include <begin_vertex>\nfloat wp=instanceMatrix[3].x*.3+instanceMatrix[3].z*.21; transformed.xz+=vec2(sin(uTime*1.3+wp),cos(uTime*1.1+wp)*.6)*position.y*position.y*.0065;`); s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', 'vec3 normal=normalize(vNormal); vec3 nonPerturbedNormal=normal;'); };
  const rockMat = new THREE.MeshStandardMaterial({ map: tex.skala, normalMap: tex.nSkala, roughness: 0.95, envMapIntensity: 0.5, color: '#fff6e6' }), M = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(); fogged(leafMat); fogged(rockMat);
  // Rozdělení na dlaždice, aby se kreslilo jen to, co je v záběru
  const TILE = 80;
  for (const k in kinds) {
    const K = kinds[k], tiles = {}; spots[k].forEach((s, i) => { const key = `${Math.floor(s[0] / TILE)},${Math.floor(s[2] / TILE)},${i % K.geo.length}`; (tiles[key] ||= []).push(s); });
    for (const key in tiles) {
      const L = tiles[key], im = new THREE.InstancedMesh(K.geo[+key.split(',')[2]], K.rock ? rockMat : leafMat, L.length);
      L.forEach(([x, y, z, z0], i) => { const s = K.base * z0 * (0.65 + rnd() * 0.85); im.setMatrixAt(i, M.compose(new THREE.Vector3(x, y - 0.1 * s, z), q.setFromEuler(e.set(K.rock ? rnd() * 0.6 : 0, rnd() * 6.3, K.rock ? rnd() * 0.5 : 0)), new THREE.Vector3(s, s * (0.85 + rnd() * 0.35), s))); });
      im.castShadow = k !== 'bush' && k !== 'pebble'; im.receiveShadow = true; im.computeBoundingSphere(); group.add(im);
    }
  }
}
