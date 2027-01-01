// Terén, voda a tráva. Stromy, keře a balvany jsou v plants.js.
import * as THREE from 'three';
import { fogged, shared, SUBS } from './warfog.js';
import { tex } from './textures.js';
import { Plants } from './plants.js';
import { EXT, CELL, HALF, WATER_Y, noise, onBridge } from '../sim/map.js';

const cut = (v) => Math.min(1, Math.max(0, v));
// Udusaná zem kolem budov: malá mapa, kterou čte terén i tráva.
const WN = 300, wornData = new Uint8Array(WN * WN);
export const ground = { uDry: { value: 1 }, uH: { value: null }, uW: { value: null }, uWorn: { value: null } };
let plants = null;
export function setWorn(list) {
  plants?.clear(list);
  wornData.fill(0);
  for (const b of list) {
    const r = b.def.radius + 3.2, k = WN / (HALF * 2), i0 = Math.max(0, Math.floor((b.x - r + HALF) * k)), i1 = Math.min(WN - 1, Math.ceil((b.x + r + HALF) * k)), j0 = Math.max(0, Math.floor((b.z - r + HALF) * k)), j1 = Math.min(WN - 1, Math.ceil((b.z + r + HALF) * k));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const x = Math.abs((i + 0.5) / k - HALF - b.x), z = Math.abs((j + 0.5) / k - HALF - b.z), d = Math.hypot(Math.max(0, x - b.def.radius + 1), Math.max(0, z - b.def.radius + 1)), v = 255 * cut(1.15 - d / 4); if (v > wornData[j * WN + i]) wornData[j * WN + i] = v; }
  }
  if (ground.uWorn.value) ground.uWorn.value.needsUpdate = true;
}
const dataTex = (data, n, format, type) => { const t = new THREE.DataTexture(data, n, n, format, type); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; return t; };

// Vzdálenost bodů terénu od osy cesty se znaménkem (vlevo / vpravo), daleko od cest 20. Strana se počítá vždy ke stejnému směru, aby na sebe zrcadlové cesty navazovaly.
function roadField(roads, VN, starts) {
  const f = new Float32Array(VN * VN).fill(20);
  // V základně se cesta postupně ztratí
  const lost = (x, z) => 6 * Math.max(...starts.map((q) => cut((34 - Math.hypot(x - q.x, z - q.z)) / 14)));
  for (const l of roads) for (let s = 1; s < l.length; s++) {
    const [ax, az] = l[s - 1], turn = Math.sign(l.at(-1)[1] - l[0][1]) || 1, dx = l[s][0] - ax, dz = l[s][1] - az, L = dx * dx + dz * dz || 1, at = (v) => Math.round((v + EXT) / CELL), i0 = at(Math.min(ax, ax + dx) - 10), i1 = at(Math.max(ax, ax + dx) + 10), j0 = at(Math.min(az, az + dz) - 10), j1 = at(Math.max(az, az + dz) + 10);
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const x = i * CELL - EXT - ax, z = j * CELL - EXT - az, t = cut((x * dx + z * dz) / L), d = Math.hypot(x - dx * t, z - dz * t) + lost(x + ax, z + az), k = j * VN + i; if (d < Math.abs(f[k])) f[k] = (x * dz - z * dx) * turn < 0 ? -d : d; }
  }
  return f;
}

export function buildTerrain(map) {
  const group = new THREE.Group(), { VN, heights, grass, tops, shore } = map, NN = VN * VN;
  const pos = new Float32Array(NN * 3), w = new Float32Array(NN * 4), hTex = new Uint16Array(NN), wTex = new Uint8Array(NN * 4), TL = 60, tiles = {};
  const lane = roadField(map.roads, VN, map.starts);
  for (let j = 0; j < VN; j++) for (let i = 0; i < VN; i++) {
    const k = j * VN + i, x = i * CELL - EXT, z = j * CELL - EXT, h = heights[k]; pos.set([x, h, z], k * 3); hTex[k] = THREE.DataUtils.toHalfFloat(h);
    const hx = heights[k + (i < VN - 1 ? 1 : 0)] - heights[k - (i > 0 ? 1 : 0)], hz = heights[Math.min(VN - 1, j + 1) * VN + i] - heights[Math.max(0, j - 1) * VN + i];
    const slope = Math.hypot(hx, hz) / 4, a = noise(x * 0.05, z * 0.05, 31), b = noise(x * 0.17, z * 0.17, 32);
    let dirt = cut((a - 0.5) * 2.6) * 0.75 + cut((b - 0.66) * 2.2), beach = shore(x, z), sand = Math.max(cut((WATER_Y + 0.8 - h) / 0.5), cut((beach + 6.5 + b * 4) / 2.2)), rock = cut((slope - 0.3) * 3.4 + (h > 7 ? (h - 7) / 12 : 0));
    if (map.lush) dirt *= 0.4; // zelená mapa: holé hlíny je málo
    for (const s of map.starts) { const d = Math.hypot(x - s.x, z - s.z); if (d < 27) dirt = Math.max(dirt, 0.62 * cut((27 - d) / 8)); }
    for (const s of [...map.deposits, ...map.wells]) { const d = Math.hypot(x - s.x, z - s.z); if (d < 11) dirt = Math.max(dirt, cut(((grass ? 8 : 11) - d) / 4)); }
    if (grass) { // mapa OG: základny a okraje jsou písek, tráva jen kolem řeky a na ostrůvku
      const G = grass[k]; dirt *= 0.15 + 0.45 * G; sand = Math.max(sand, 1 - G); rock = Math.max(rock, cut((h - 1.5 - tops[k] * 4.5) / 1.1));
    }
    for (const m of map.decks) { const [p, o] = onBridge(m, x, z), q = Math.max(Math.abs(p) - m.w / 2 - 1, Math.abs(o) - m.l / 2 - 0.5); if (q < 3.5) { const v = cut(1 - q / 3.5 + (b - 0.5) * 0.9); dirt = Math.max(dirt, v); sand *= 1 - v; } }
    const way = cut((5 - Math.abs(lane[k]) + (b - 0.5) * 3) / 2.4) * 0.9; dirt = Math.max(dirt, way); sand *= 1 - way * 0.75;
    dirt = cut(dirt) * (1 - rock) * (1 - sand); sand *= 1 - rock * 0.8; const v = [Math.max(0, 1 - dirt - rock - sand), dirt, rock, sand]; w.set(v, k * 4); wTex.set(v.map((q) => Math.min(255, q * 255)), k * 4);
    if (i < VN - 1 && j < VN - 1) (tiles[((j / TL) | 0) * 99 + ((i / TL) | 0)] ||= []).push(k, k + VN, k + 1, k + 1, k + VN, k + VN + 1);
  }
  ground.uDry.value = map.lush ? 0.38 : 1; ground.uH.value?.dispose(); ground.uW.value?.dispose(); ground.uH.value = dataTex(hTex, VN, THREE.RedFormat, THREE.HalfFloatType); ground.uW.value = dataTex(wTex, VN, THREE.RGBAFormat, THREE.UnsignedByteType); ground.uWorn.value ||= dataTex(wornData, WN, THREE.RedFormat, THREE.UnsignedByteType);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('aW', new THREE.BufferAttribute(w, 4)); g.setAttribute('aR', new THREE.BufferAttribute(lane, 1)); g.setIndex(Object.values(tiles).flat()); g.computeVertexNormals();
  const m = new THREE.MeshLambertMaterial();
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, ground, shared); for (const [u, t] of [['tG', 'trava'], ['tH', 'hlina'], ['tS', 'skala'], ['tP', 'pisek'], ['tN1', 'nTH'], ['tN2', 'nSP']]) s.uniforms[u] = { value: tex[t] };
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aW; attribute float aR; varying vec4 vW; varying float vR; varying vec3 vP, vG;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvW=aW; vR=aR; vP=position; vG=normal;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec4 vW; varying float vR; varying vec3 vP, vG; uniform sampler2D tG,tH,tS,tP,tN1,tN2,uWorn; uniform float uDry; vec3 gN;`)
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
        // Trávník: tmavě zelený, místy zaschlý; hlína s vyjetými kolejemi; písek s tmavšími štěrkovými plochami; skála s mechem na plochých místech
        float dry=uDry*smoothstep(.36,.70,mac.r+(mic.r-.5)*.45), fine=(mic.g-.5);
        vec3 gr=a.rgb*(.62+a2*.9)*mix(vec3(.66,.84,.60),vec3(1.38,1.12,.78),dry)*(1.+fine*.5);
        float rut=max(smoothstep(.95,.25,abs(abs(vR)-1.65)+(mic.b-.5)*.5),0.), mid=smoothstep(3.,.5,abs(vR));
        vec3 dr=b.rgb*mix(vec3(.72,.70,.68),vec3(1.22,1.12,.98),mac.g)*(1.-worn*.25)*(1.+fine*.45)*(1.+mid*.16-rut*.38);
        vec3 sa=d.rgb*mix(vec3(.50,.47,.43),vec3(.66,.60,.52),smoothstep(.32,.62,mac.g+(mic.r-.5)*.5))*(1.+fine*.35);
        float moss=smoothstep(.55,.9,vG.y)*smoothstep(.45,.62,mic.r+(mac.r-.5)*.4); vec3 ro=c.rgb*mix(vec3(.72,.71,.70),vec3(1.12,1.05,.96),mac.r)*(1.+fine*.5); ro=mix(ro,ro*vec3(.62,.72,.42),moss*.55);
        vec3 col=gr*hh.x+dr*hh.y+ro*hh.z+sa*hh.w; float wet=smoothstep(${(WATER_Y + 0.75).toFixed(2)},${(WATER_Y + 0.1).toFixed(2)},vP.y+fine*.5); col*=1.-wet*.5; col*=mix(vec3(1.),vec3(.35,.55,.52),smoothstep(${WATER_Y.toFixed(2)},${(WATER_Y - 2).toFixed(2)},vP.y));
        diffuseColor.rgb=col*1.05;
        gN=normalize(vG+vec3(nA.x,0.,nA.y)*.75*hh.x+vec3(nB.z,0.,nB.w)*1.05*hh.y+rn*1.35*hh.z+vec3(nD.z,0.,nD.w)*.8*hh.w);`)
      .replace('#include <normal_fragment_maps>', 'normal=normalize((viewMatrix*vec4(gN,0.)).xyz);');
  };
  // Po dlaždicích: kreslí se jen to, co je v záběru
  fogged(m); for (const ix of Object.values(tiles)) {
    const t = new THREE.BufferGeometry(); for (const a in g.attributes) t.setAttribute(a, g.attributes[a]); t.setIndex(ix); const box = new THREE.Box3(), v = new THREE.Vector3(); for (const q of ix) box.expandByPoint(v.fromBufferAttribute(g.attributes.position, q)); t.boundingBox = box; t.boundingSphere = box.getBoundingSphere(new THREE.Sphere());
    const land = new THREE.Mesh(t, m); land.receiveShadow = true; land.renderOrder = 0.5; group.add(land);
  }
  addWater(group); group.plants = plants = new Plants(group, map); group.grass = addGrass(group, map); return group;
}

const HUV = `vec2 huv(vec2 p){ return ((p+uMap.y)/${CELL.toFixed(1)}+.5)/uMap.z; }`;
function addWater(group) {
  const m = new THREE.MeshStandardMaterial({ color: '#17616f', roughness: 0.08, metalness: 0, transparent: true, envMapIntensity: 0.95 });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { uH: ground.uH, tV: { value: tex.nVlny }, ...shared });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvP=position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vP; uniform sampler2D uH,tV; uniform vec4 uSub[${SUBS}]; uniform vec3 uSubL[${SUBS}]; ${HUV}`)
      .replace('#include <map_fragment>', `vec2 q=vP.xz; vec3 n1=texture2D(tV,q*.075+uTime*vec2(.012,.008)).xyz*2.-1., n2=texture2D(tV,q*.17+uTime*vec2(-.017,.013)).xyz*2.-1.; vec3 n3=texture2D(tV,q*.021+uTime*vec2(.006,-.004)).xyz*2.-1.; vec2 wn=(n1.xy+n2.xy)*.32+n3.xy*.22;
        float dep=${WATER_Y.toFixed(2)}-texture2D(uH,huv(q)).r; float k=smoothstep(0.,2.4,dep); diffuseColor.rgb=mix(vec3(.115,.20,.165),vec3(.014,.045,.054),k); diffuseColor.a=mix(.35,.93,smoothstep(0.,1.4,dep)); diffuseColor.a=mix(diffuseColor.a,1.,smoothstep(1.8,3.,dep)); float big=smoothstep(2.6,4.,dep); diffuseColor.rgb*=1.-big*.25*texture2D(uCl,q*.013+uTime*.002).r;
        float ff=texture2D(uCl,q*.09+uTime*.006).g; float surf=dep>1.7?0.:smoothstep(.86,1.,sin(dep*4.6+uTime*.9+ff*2.6))*smoothstep(1.7,.5,dep)*smoothstep(.35,.6,ff); float foam=surf*.55+smoothstep(.72,.98,ff*.55+(1.-smoothstep(0.,.16,dep+sin(uTime*.9+q.x*.3+q.y*.25)*.03))*.6); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.8,.86,.84),foam*.85); diffuseColor.a=max(diffuseColor.a,foam*.8)*smoothstep(0.,.1,dep);
        // Nad ponorkou voda zprůhlední, aby trup prosvítal; tvar se vlní s hladinou
        float sub=0.; vec2 ray=(q-cameraPosition.xz)/max(1.,cameraPosition.y-(${WATER_Y.toFixed(2)})); for(int i=0;i<${SUBS};i++){ vec3 l=uSubL[i]; if(l.z<=0.) break; vec4 s=uSub[i]; vec2 d=q+ray*l.z+wn*.5-s.xy; if(dot(d,d)>64.) continue; sub=max(sub,mix(.64,.5,smoothstep(1.6,2.8,l.z))*(1.-smoothstep(.8,1.3,length(vec2(d.x*s.w-d.y*s.z,d.x*s.z+d.y*s.w)/(l.xy+.35))))); } diffuseColor.a*=1.-sub;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=mix(.13,.8,foam);').replace('#include <normal_fragment_maps>', 'normal=normalize((viewMatrix*vec4(wn.x,1.,wn.y,0.)).xyz);');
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
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nattribute vec4 aO; varying vec3 vT; uniform vec3 uC; uniform sampler2D uH,uW,uWorn,uCl; uniform float uTime,uDry; uniform vec3 uMap; ${HUV}`)
      .replace('#include <begin_vertex>', `vec2 b=uC.xy+mod(aO.xy-uC.xy+${S / 2}.,${S}.)-${S / 2}.; vec2 hu=huv(b); float ww=texture2D(uW,hu).r, wo=texture2D(uWorn,b/uMap.x+.5).r; vec4 mac=texture2D(uCl,b*.011);
        float sc=smoothstep(.35,.8,ww+(aO.z-.5)*.5-(mac.g-.5)*.6)*step(wo,.12)*(.65+aO.w*.75)*uC.z*smoothstep(${S / 2}.,${S / 2 - 12}.,max(abs(b.x-uC.x),abs(b.y-uC.y))); float an=aO.z*6.283; vec3 q=position*sc; q.xz=mat2(cos(an),sin(an),-sin(an),cos(an))*q.xz;
        float wi=sin(uTime*1.7+b.x*.35+b.y*.22)*.5+sin(uTime*3.1+b.x*.9)*.25; q.xz+=vec2(.75,.35)*wi*q.y*q.y*.7; vec3 transformed=vec3(b.x,texture2D(uH,hu).r-.03,b.y)+q; float tip=step(.05,position.y);
        vec3 gc=mix(vec3(.062,.088,.03),vec3(.185,.158,.07),uDry*smoothstep(.36,.70,mac.r+(aO.z-.5)*.2)); vT=gc*mix(.7,1.75,tip)*(.8+.4*aO.w); if(aO.w>.985) vT=mix(vT,aO.z>.5?vec3(.55,.42,.08):vec3(.42,.42,.36),tip);`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vT;').replace('#include <color_fragment>', 'diffuseColor.rgb=vT;').replace('#include <normal_fragment_begin>', 'vec3 normal=normalize((viewMatrix*vec4(0.,1.,0.,0.)).xyz); vec3 nonPerturbedNormal=normal;');
  };
  const mesh = new THREE.Mesh(g, fogged(m)); mesh.frustumCulled = false; mesh.receiveShadow = true; group.add(mesh);
  return { mesh, on: true, update(x, z, d) { const k = cut((112 - d) / 35); mesh.visible = this.on && k > 0; g.instanceCount = N * Math.min(1, 0.45 + k * 0.7) | 0; uC.value.set(x, z, k); } };
}
