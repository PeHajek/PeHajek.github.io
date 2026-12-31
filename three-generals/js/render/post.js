// Dokončení obrazu: jemné zastínění koutů, záře jasných míst, barvy a okraje.
import * as THREE from 'three';
import { fullscreen, VERT } from './textures.js';

const mat = (frag, uniforms, extra = {}) => { const m = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: `varying vec2 vUv;\n${frag}`, uniforms: Object.fromEntries(Object.entries(uniforms).map(([k, v]) => [k, { value: v }])), depthTest: false, depthWrite: false, blending: THREE.NoBlending, ...extra }); return m; };
const DEPTH = `uniform sampler2D tD; uniform vec4 uP; // x, y = tangenty poloviny zorného pole, z = blízko, w = daleko
  float vz(vec2 u){ float d=texture2D(tD,u).r; return uP.z*uP.w/(uP.w-d*(uP.w-uP.z)); }
  vec3 vp(vec2 u){ float z=vz(u); return vec3((u*2.-1.)*uP.xy*z,-z); }`;

export class Post {
  constructor(renderer) {
    this.r = renderer; this.ao = true; this.bloom = true; this.msaa = 4; // úsporný formát s velkým rozsahem jasu; bez podpory obyčejné barvy
    this.hdr = renderer.extensions.has('EXT_color_buffer_float') ? { format: THREE.RGBFormat, type: THREE.UnsignedInt101111Type } : { type: THREE.UnsignedByteType }; const V = () => new THREE.Vector2();
    this.mAO = mat(`${DEPTH} uniform vec2 uPx;
      vec2 mid(vec2 u){ vec2 t=uPx*.5; return (floor(u/t+.25)+.5)*t; } // střed bodu v hloubce, jinak by na rovné hladině vznikly pruhy
      void main(){ vec2 U=mid(vUv); vec3 p=vp(U); if(-p.z>uP.w*.6){ gl_FragColor=vec4(1.); return; }
        vec3 r=vp(U+vec2(uPx.x,0.)),l=vp(U-vec2(uPx.x,0.)),t=vp(U+vec2(0.,uPx.y)),b=vp(U-vec2(0.,uPx.y));
        vec3 dx=abs(r.z-p.z)<abs(p.z-l.z)?r-p:p-l, dy=abs(t.z-p.z)<abs(p.z-b.z)?t-p:p-b, n=normalize(cross(dx,dy));
        float a=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))*6.283, o=0.; const float R=2.2;
        for(int i=0;i<7;i++){ float k=(float(i)+.5)/7.; a+=2.39996; vec2 s=vec2(cos(a),sin(a))*sqrt(k)*R/(-p.z)/uP.xy*.5; vec3 v=vp(mid(U+s))-p; float d=dot(v,v); o+=max(0.,dot(v,n)-.04-.002*-p.z)/(d+.12)*max(0.,1.-d/(R*R*1.6)); }
        gl_FragColor=vec4(clamp(1.-o*.8,0.,1.)); }`, { tD: null, uP: new THREE.Vector4(), uPx: V() });
    this.mBlur = mat(`${DEPTH} uniform sampler2D tA; uniform vec2 uPx;
      void main(){ float z=vz(vUv),s=0.,w=0.; for(int y=-2;y<2;y++) for(int x=-2;x<2;x++){ vec2 u=vUv+(vec2(x,y)+.5)*uPx; float k=exp(-abs(vz(u)-z)*1.6)+.001; s+=texture2D(tA,u).r*k; w+=k; } gl_FragColor=vec4(s/w); }`, { tD: null, tA: null, uP: new THREE.Vector4(), uPx: V() });
    this.mDown = mat(`uniform sampler2D tA; uniform vec2 uPx; uniform float uCut;
      vec3 f(vec2 o){ vec3 c=min(texture2D(tA,vUv+o*uPx).rgb,vec3(24.)); if(uCut>0.){ float b=max(c.r,max(c.g,c.b)); c*=max(0.,b-uCut)/max(b,.001); c/=1.+b*.06; } return c; }
      void main(){ gl_FragColor=vec4((f(vec2(-1.,-1.))+f(vec2(1.,-1.))+f(vec2(-1.,1.))+f(vec2(1.,1.)))*.25,1.); }`, { tA: null, uPx: V(), uCut: 0 });
    this.mUp = mat(`uniform sampler2D tA; uniform vec2 uPx; uniform float uK;
      void main(){ vec3 c=vec3(0.); for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++) c+=texture2D(tA,vUv+vec2(x,y)*uPx).rgb*(x==0?2.:1.)*(y==0?2.:1.); gl_FragColor=vec4(c/16.*uK,1.); }`, { tA: null, uPx: V(), uK: 1 }, { blending: THREE.AdditiveBlending, transparent: true });
    this.mOut = mat(`uniform sampler2D tC,tB,tO; uniform float uB,uO; uniform vec2 uPx;
      float hsh(vec2 p){ return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715)))); }
      // Doostření jen v rozsahu okolních bodů, aby kolem hran nevznikly světlé lemy
      vec3 crisp(){ vec3 c=texture2D(tC,vUv).rgb,n=texture2D(tC,vUv+vec2(0.,uPx.y)).rgb,s=texture2D(tC,vUv-vec2(0.,uPx.y)).rgb,e=texture2D(tC,vUv+vec2(uPx.x,0.)).rgb,w=texture2D(tC,vUv-vec2(uPx.x,0.)).rgb; vec3 lo=min(c,min(min(n,s),min(e,w))),hi=max(c,max(max(n,s),max(e,w))); return clamp(c+(c*4.-n-s-e-w)*.22,lo,hi); }
      void main(){ vec3 c=crisp(); if(uO>0.) c*=mix(vec3(1.),mix(vec3(.10,.09,.13),vec3(1.),texture2D(tO,vUv).r),uO); if(uB>0.) c+=texture2D(tB,vUv).rgb*uB;
        gl_FragColor=vec4(c,1.);
        #include <tonemapping_fragment>
        vec3 g=gl_FragColor.rgb; float l=dot(g,vec3(.2126,.7152,.0722)); g=mix(vec3(l),g,.96); g=mix(g,g*g*(3.-2.*g),.34); g*=mix(vec3(.96,.99,1.05),vec3(1.03,1.,.96),smoothstep(.05,.7,l));
        vec2 v=vUv-.5; g*=1.-dot(v,v)*.42; gl_FragColor=vec4(clamp(g,0.,1.),1.);
        #include <colorspace_fragment>
        gl_FragColor.rgb+=(hsh(gl_FragCoord.xy)-.5)/255.; }`, { tC: null, tB: null, tO: null, uB: 0.1, uO: 0.85, uPx: V() });
    this.mOut.toneMapped = true;
  }
  setSize(w, h) {
    if (this.w === w && this.h === h && this.key === `${this.msaa}${this.ao}${this.bloom}`) return; this.dispose(); this.w = w; this.h = h; this.key = `${this.msaa}${this.ao}${this.bloom}`;
    const rt = (a, b, o) => new THREE.WebGLRenderTarget(Math.max(2, a | 0), Math.max(2, b | 0), { depthBuffer: false, ...this.hdr, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, ...o });
    this.main = rt(w, h, { depthBuffer: true, samples: this.msaa }); if (this.ao) { this.main.depthTexture = new THREE.DepthTexture(w, h, THREE.UnsignedIntType); this.main.depthTexture.minFilter = this.main.depthTexture.magFilter = THREE.NearestFilter; }
    else this.main.resolveDepthBuffer = false;
    if (this.ao) { const o = { type: THREE.UnsignedByteType, format: THREE.RedFormat }; this.aoA = rt(w / 2, h / 2, o); this.aoB = rt(w / 2, h / 2, o); }
    this.mips = []; if (this.bloom) for (let i = 1; i <= 6; i++) this.mips.push(rt(w >> i, h >> i));
  }
  dispose() { this.main?.depthTexture?.dispose(); for (const t of [this.main, this.aoA, this.aoB, ...(this.mips || [])]) t?.dispose(); this.main = this.aoA = this.aoB = null; this.mips = []; }
  render(scene, camera, overlay) {
    const r = this.r, u = (m, o) => { for (const k in o) { const t = m.uniforms[k]; if (Array.isArray(o[k])) t.value.set(...o[k]); else t.value = o[k]; } return m; };
    r.setRenderTarget(this.main); r.clear(); r.render(scene, camera); const info = { calls: r.info.render.calls, triangles: r.info.render.triangles };
    if (this.ao) {
      const e = camera.projectionMatrix.elements, uP = [1 / e[0], 1 / e[5], camera.near, camera.far], px = [2 / this.w, 2 / this.h], tD = this.main.depthTexture;
      fullscreen(r, u(this.mAO, { tD, uP, uPx: px }), this.aoA); fullscreen(r, u(this.mBlur, { tD, tA: this.aoA.texture, uP, uPx: px }), this.aoB);
    }
    if (this.bloom) {
      let src = this.main, cut = 1.15; for (const m of this.mips) { fullscreen(r, u(this.mDown, { tA: src.texture, uPx: [1 / src.width, 1 / src.height], uCut: cut }), m); src = m; cut = 0; }
      const auto = r.autoClear; r.autoClear = false; for (let i = this.mips.length - 1; i > 0; i--) { const a = this.mips[i]; fullscreen(r, u(this.mUp, { tA: a.texture, uPx: [1 / a.width, 1 / a.height], uK: 0.9 }), this.mips[i - 1]); } r.autoClear = auto;
    }
    fullscreen(r, u(this.mOut, { tC: this.main.texture, tB: this.bloom ? this.mips[0].texture : null, tO: this.ao ? this.aoB.texture : null, uB: this.bloom ? 0.2 : 0, uO: this.ao ? 0.9 : 0, uPx: [1 / this.w, 1 / this.h] }), null);
    if (overlay) { const auto = r.autoClear; r.autoClear = false; r.render(overlay, camera); r.autoClear = auto; }
    this.info = info;
  }
}
