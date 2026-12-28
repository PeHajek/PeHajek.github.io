// Mlha války v obraze: textura jasu, kterou se ztmaví terén, stromy, budovy i vraky.
import * as THREE from 'three';
import { HALF } from '../sim/map.js';
import { FOG_N } from '../sim/fog.js';

const DARK = 26, DIM = 118, LIT = 255; // neprozkoumané, prozkoumané, právě viděné
const data = new Uint8Array(FOG_N * FOG_N).fill(LIT), tex = new THREE.DataTexture(data, FOG_N, FOG_N, THREE.RedFormat);
tex.minFilter = tex.magFilter = THREE.LinearFilter; tex.needsUpdate = true;
const uniforms = { uWar: { value: tex } }, want = new Float32Array(FOG_N * FOG_N).fill(LIT), cur = new Float32Array(FOG_N * FOG_N).fill(LIT);
let version = -1, owner = null, moving = 0;

// Přidá do materiálu ztmavení podle polohy ve světě.
export function fogged(mat) {
  const prev = mat.onBeforeCompile, key = 'mlha:' + prev.toString();
  mat.onBeforeCompile = (s, r) => {
    prev.call(mat, s, r); Object.assign(s.uniforms, uniforms);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vWar;').replace('#include <project_vertex>', `#include <project_vertex>
      vec4 warPos = vec4(transformed, 1.0);
      #ifdef USE_INSTANCING
        warPos = instanceMatrix * warPos;
      #endif
      vWar = (modelMatrix * warPos).xz;`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vWar;\nuniform sampler2D uWar;')
      .replace('#include <tonemapping_fragment>', `gl_FragColor.rgb *= texture2D(uWar, vWar / ${(HALF * 2).toFixed(1)} + 0.5).r;\n#include <tonemapping_fragment>`);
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
