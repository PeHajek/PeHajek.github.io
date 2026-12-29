// Mlha války v obraze: textura jasu, kterou se ztmaví terén, stromy, budovy i vraky.
import * as THREE from 'three';
import { HALF, WATER_Y } from '../sim/map.js';
import { FOG_N } from '../sim/fog.js';

const DARK = 26, DIM = 118, LIT = 255; // neprozkoumané, prozkoumané, právě viděné
const data = new Uint8Array(FOG_N * FOG_N).fill(LIT), tex = new THREE.DataTexture(data, FOG_N, FOG_N, THREE.RedFormat);
tex.minFilter = tex.magFilter = THREE.LinearFilter; tex.needsUpdate = true;
// Společné pro všechny materiály: čas a šum (stíny mraků, vítr)
// uLp, uLc = světla výbuchů (poloha a síla, barva): levnější než plnohodnotná světla
// uSub, uSubL = ponorky pod hladinou: poloha a směr; poloviční šířka, délka a hloubka
export const SUBS = 14;
export const shared = { uSub: { value: Array.from({ length: SUBS }, () => new THREE.Vector4()) }, uSubL: { value: Array.from({ length: SUBS }, () => new THREE.Vector3()) }, uTime: { value: 0 }, uCl: { value: null }, uLp: { value: [0, 1, 2].map(() => new THREE.Vector4()) }, uLc: { value: [0, 1, 2].map(() => new THREE.Color()) } };
const uniforms = { uWar: { value: tex }, ...shared }, want = new Float32Array(FOG_N * FOG_N).fill(LIT), cur = new Float32Array(FOG_N * FOG_N).fill(LIT);
let version = -1, owner = null, moving = 0;

// Přidá do materiálu ztmavení podle polohy ve světě.
export function fogged(mat) {
  const prev = mat.onBeforeCompile, key = 'mlha:' + prev.toString();
  mat.onBeforeCompile = (s, r) => {
    prev.call(mat, s, r); Object.assign(s.uniforms, uniforms);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vWar; varying float vWy;').replace('#include <project_vertex>', `#include <project_vertex>
      vec4 warPos = vec4(transformed, 1.0);
      #ifdef USE_INSTANCING
        warPos = instanceMatrix * warPos;
      #endif
      warPos = modelMatrix * warPos; vWar = warPos.xz; vWy = warPos.y;`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vWar; varying float vWy; uniform vec4 uLp[3]; uniform vec3 uLc[3];\nuniform sampler2D uWar, uCl; uniform float uTime;')
      .replace('#include <tonemapping_fragment>', `float wd = ${WATER_Y.toFixed(2)} - vWy; if (wd > 0.1) gl_FragColor.rgb = mix(gl_FragColor.rgb, vec3(0.010, 0.135, 0.225), 1.0 - exp(-wd * wd * 0.15)); // pod vodou se barvy s hloubkou ztrácejí do modra
        float warK = texture2D(uWar, vWar / ${(HALF * 2).toFixed(1)} + 0.5).r; gl_FragColor.rgb = mix(vec3(dot(gl_FragColor.rgb, vec3(0.3, 0.6, 0.1))) * vec3(0.8, 0.95, 1.15), gl_FragColor.rgb, 0.72 + 0.28 * smoothstep(0.4, 1.0, warK)) * warK;
        for (int i = 0; i < 3; i++) if (uLp[i].w > 0.0) { vec3 ld = uLp[i].xyz - vec3(vWar.x, vWy, vWar.y); float d2 = dot(ld, ld); gl_FragColor.rgb += diffuseColor.rgb * uLc[i] * uLp[i].w * 9.0 / (3.0 + d2 * 0.16) * smoothstep(900.0, 100.0, d2) * (0.35 + 0.65 * max(0.0, dot(normal, normalize((viewMatrix * vec4(ld, 0.0)).xyz)))); }
        gl_FragColor.rgb *= 1.0 - 0.3 * texture2D(uCl, vWar * 0.0045 + uTime * vec2(0.0016, 0.0009)).a;\n#include <tonemapping_fragment>`);
  };
  mat.customProgramCacheKey = () => key; return mat;
}
// fog = mlha z obrazu bitvy, nebo null (vše je vidět)
export function updateFog(fog, dt) {
  if (fog !== owner) { owner = fog; version = -1; moving = 0; if (!fog) { data.fill(LIT); cur.fill(LIT); tex.needsUpdate = true; } }
  if (!fog) return;
  if (fog.version !== version) {
    const first = version < 0; version = fog.version; moving = 1.2;
    // Rozmazání přes sousední políčka změkčí okraje.
    for (let j = 0; j < FOG_N; j++) for (let i = 0; i < FOG_N; i++) {
      let s = 0, n = 0; for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { const x = i + a, y = j + b; if (x < 0 || y < 0 || x >= FOG_N || y >= FOG_N) continue; const k = y * FOG_N + x, w = a || b ? 1 : 3; s += w * (fog.now[k] ? LIT : fog.seen[k] ? DIM : DARK); n += w; }
      want[j * FOG_N + i] = s / n;
    }
    if (first) cur.set(want);
  }
  if (moving <= 0) return; moving -= dt; const k = Math.min(1, dt * 5);
  for (let i = 0; i < cur.length; i++) { cur[i] += (want[i] - cur[i]) * k; data[i] = cur[i]; }
  tex.needsUpdate = true;
}
