// Obloha s mraky a odraz okolí pro lesklé povrchy.
import * as THREE from 'three';
import { tex } from './textures.js';

export const SUN = new THREE.Vector3(-0.66, 0.68, 0.32).normalize();
const FRAG = (hot) => `varying vec3 vD; uniform sampler2D uN; uniform float uT; uniform vec3 uS;
  void main(){ vec3 d=normalize(vD); float h=max(d.y,0.); vec3 c=mix(vec3(.78,.80,.78),vec3(.20,.40,.72),pow(h,.55)); c=mix(vec3(.30,.27,.20),c,smoothstep(-.12,.02,d.y));
    float s=max(0.,dot(d,uS)); c+=vec3(1.,.82,.55)*(pow(s,8.)*.22+pow(s,${hot ? '900.)*60.' : '1500.)*18.'});
    if(d.y>.02){ vec2 p=d.xz/(d.y+.16)*.13+uT*.0012; float a=texture2D(uN,p).a*.75+texture2D(uN,p*2.7).r*.3; a=smoothstep(.45,.95,a)*smoothstep(.02,.2,d.y); c=mix(c,vec3(1.05,1.02,.98)*(.72+.4*a),a*.75); }
    gl_FragColor=vec4(c*1.15,1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;
export function buildSky(hot = false) {
  const m = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: { uN: { value: tex.sum }, uT: { value: 0 }, uS: { value: SUN } }, fragmentShader: FRAG(hot),
    vertexShader: 'varying vec3 vD; void main(){ vD=position; vec4 p=projectionMatrix*vec4(mat3(modelViewMatrix)*position,1.); gl_Position=p.xyww; }' });
  const s = new THREE.Mesh(new THREE.SphereGeometry(10, 32, 24), m); s.frustumCulled = false; s.renderOrder = -10; return s;
}
export function bakeEnvironment(renderer) {
  const s = new THREE.Scene(), sky = buildSky(true); s.add(sky); const g = new THREE.PMREMGenerator(renderer), t = g.fromScene(s, 0.02, 0.1, 50).texture; g.dispose(); sky.material.dispose(); sky.geometry.dispose(); return t;
}
