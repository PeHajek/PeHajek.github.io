// Textury vyrobené v kódu přímo na grafické kartě: žádné cizí obrázky, nic se nestahuje.
import * as THREE from 'three';

const NOISE = `
precision highp float; varying vec2 vUv;
float h1(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
vec2 h2(vec2 p){ vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973)); q+=dot(q,q.yzx+33.33); return fract((q.xx+q.yz)*q.zy); }
float vn(vec2 p,float n,float s){ vec2 i=floor(p),f=fract(p); f=f*f*f*(f*(f*6.-15.)+10.); vec2 a=mod(i,n)+s,b=mod(i+1.,n)+s; return mix(mix(h1(a),h1(vec2(b.x,a.y)),f.x),mix(h1(vec2(a.x,b.y)),h1(b),f.x),f.y); }
float fbm(vec2 u,float n,float s){ float a=.5,r=0.; for(int i=0;i<5;i++){ r+=a*vn(u*n,n,s); n*=2.; a*=.5; s+=17.3; } return r/.97; }
vec3 wor(vec2 u,float n,float s){ vec2 p=u*n,i=floor(p),f=fract(p); float a=9.,b=9.,id=0.; for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){ vec2 g=vec2(x,y),c=mod(i+g,n)+s,o=h2(c); float d=length(g+o-f); if(d<a){ b=a; a=d; id=h1(c+7.7); } else if(d<b) b=d; } return vec3(a,b,id); }
`;
// Každá funkce vrací barvu (rgb) a výšku (a). Všechny jsou bezešvé.
const SURF = {
  trava: `vec4 surf(vec2 u){ float h=0.,t=0.; for(int k=0;k<5;k++){ float n=20.+float(k)*7.; vec2 p=u*n,i=floor(p),f=fract(p);
      for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){ vec2 g=vec2(x,y),c=mod(i+g,n)+float(k)*31.; vec2 o=h2(c); float a=h1(c+3.)*6.283; vec2 d=f-g-o,e=vec2(cos(a),sin(a)); float l=dot(d,e),w=abs(dot(d,vec2(-e.y,e.x))+l*l*.5);
        float v=smoothstep(.13*(1.-abs(l)*1.1),0.,w)*step(abs(l),.85)*(.5+.5*h1(c+9.))*(.65+l*.35); if(v>h){ h=v; t=h1(c+5.); } } }
    float m=fbm(u,5.,3.); vec3 c=mix(vec3(.085,.115,.035),vec3(.30,.36,.12),h); c=mix(c,vec3(.42,.37,.16)*(.35+h*.8),smoothstep(.72,.95,t)*.7+smoothstep(.55,.75,m)*.35); return vec4(c*(.75+.5*m),h*.8+m*.2); }`,
  hlina: `vec4 surf(vec2 u){ float m=fbm(u,4.,11.),f=fbm(u,28.,5.); vec3 a=wor(u,34.,2.),b=wor(u,15.,8.); float s=smoothstep(.3,.1,a.x)*step(.8,a.z),l=smoothstep(.34,.1,b.x)*step(.86,b.z), p=max(s*.7,l);
    vec3 c=mix(vec3(.20,.135,.075),vec3(.40,.30,.18),m*.6+f*.4); c=mix(c,vec3(.42,.38,.32)*(.7+.5*a.z),p*.5); c*=.82+.36*f; return vec4(c,m*.35+f*.3+p*.5); }`,
  skala: `vec4 surf(vec2 u){ vec2 q=u+vec2(fbm(u,5.,40.),fbm(u,5.,50.))*.09; float m=fbm(u,4.,21.),f=fbm(u,22.,9.),r=1.-abs(fbm(q,6.,23.)*2.-1.),r2=1.-abs(fbm(q,15.,27.)*2.-1.); vec3 w=wor(q*vec2(1.,1.),9.,4.),v=wor(q,23.,14.);
    float st=fract(q.y*7.+m*1.3); st=smoothstep(0.,.75,st)*(1.-smoothstep(.86,1.,st)); float cr=smoothstep(.93,.995,r)*smoothstep(.4,.6,m)+smoothstep(.95,1.,r2)*.4; float h=clamp(w.z*.26+v.z*.13+st*.24+r2*.16+f*.26-cr*.35,0.,1.);
    vec3 c=mix(vec3(.17,.155,.135),vec3(.47,.435,.38),h*1.15); c=mix(c,vec3(.34,.27,.17),smoothstep(.5,.72,fbm(u,7.,71.))*.5); c=mix(c,vec3(.17,.20,.09),smoothstep(.6,.74,fbm(u,11.,81.))*.4); return vec4(c*(.75+.5*f)*(1.-cr*.3),h); }`,
  pisek: `vec4 surf(vec2 u){ float m=fbm(u,4.,61.),f=vn(u*180.,180.,3.); float r=.5+.5*sin((u.y*16.+fbm(u,3.,8.)*4.)*6.283); vec3 a=wor(u,26.,6.); float p=smoothstep(.2,.08,a.x)*step(.88,a.z); vec3 c=mix(vec3(.46,.37,.23),vec3(.68,.57,.39),m*.5+r*.22+f*.3); c=mix(c,vec3(.5,.47,.42),p); return vec4(c,r*.4+m*.3+f*.15+p*.5); }`,
  // Pancíř: r = jas, g = drsnost, b = otlučení, a = výška
  kov: `vec4 surf(vec2 u){ vec2 q=u*vec2(2.,3.); float j=floor(q.y); q.x+=h1(vec2(mod(j,3.),3.)); float n=1.+floor(h1(vec2(mod(j,3.),9.))*2.); vec2 c=vec2(q.x*n,q.y),i=floor(c),f=fract(c); i.x=mod(i.x,2.*n);
      vec2 sz=vec2(1./(2.*n),1./3.),d=min(f,1.-f)*sz; float e=min(d.x,d.y),line=smoothstep(.0042,.0018,e),id=h1(i+4.); vec2 rv=vec2(mod(f.x*sz.x,.03)-.015,d.y-.013); float riv=smoothstep(.0052,.0035,length(rv))*step(.5,id);
      float g=fbm(u,6.,70.),s=fbm(u*vec2(1.,1.),24.,4.); float sc=smoothstep(.80,.9,vn(u*vec2(22.,160.),2000.,2.))*smoothstep(.45,.65,g); float ch=smoothstep(.014,.004,e)*smoothstep(.52,.62,s);
      return vec4(clamp((.86+.10*id)*(1.-line*.42)*(.82+.32*g)+sc*.14+riv*.05,0.,1.),clamp(.45+.5*g-sc*.2+line*.3,0.,1.),max(ch,sc*.6),clamp(.6+id*.03-line*.3+riv*.22+s*.04,0.,1.)); }`,
  // Zeď: panely, svislé zatekliny, drobná zrnitost
  zed: `vec4 surf(vec2 u){ vec2 q=u*vec2(3.,4.); q.x+=.5*mod(floor(q.y),2.); vec2 i=floor(q),f=fract(q); i.x=mod(i.x,3.); vec2 d=min(f,1.-f)/vec2(3.,4.); float e=min(d.x,d.y),line=smoothstep(.0065,.003,e),id=h1(i+14.);
      float g=fbm(u,5.,33.),s=fbm(u,40.,6.),dr=fbm(vec2(u.x*6.,u.y),6.,18.)*smoothstep(.0,.9,f.y); vec2 b=min(f,1.-f)/vec2(3.,4.)-.022; float bolt=smoothstep(.007,.0045,length(b)); float vent=step(.84,id)*step(.22,f.x)*step(f.x,.78)*step(.3,f.y)*step(f.y,.7), sl=vent*step(.5,fract(f.y*18.));
      return vec4(clamp((.84+.12*id)*(1.-line*.38)*(.78+.36*g)*(1.-dr*.22)*(1.-sl*.45)-bolt*.12+.05*s,0.,1.),clamp(.6+.35*g,0.,1.),smoothstep(.02,.004,e)*smoothstep(.55,.65,s)*.6,clamp(.6-line*.35+bolt*.15-sl*.35+s*.06,0.,1.)); }`,
  // Pomocný šum: r = velké skvrny, g = střední, b = jemné, a = mraky
  sum: `vec4 surf(vec2 u){ return vec4(fbm(u,4.,1.),fbm(u,9.,2.),fbm(u,32.,3.),smoothstep(.42,.68,fbm(u,3.,90.))); }`,
  vlny: `vec4 surf(vec2 u){ float a=fbm(u+vec2(fbm(u,4.,5.))*.1,6.,7.),b=1.-abs(fbm(u,11.,17.)*2.-1.); return vec4(vec3(b),a*.6+b*.4); }`,
};
// Kouř a oheň: 4 tvary obláčků, rg = světlost shora, a = krytí
const PUFF = `${NOISE} void main(){ vec2 c=floor(vUv*2.),u=fract(vUv*2.),p=u*2.-1.; float s=c.x+c.y*2.; vec2 q=u*.5+c*.5; float w=fbm(q,8.,s*9.),w2=fbm(q+.3,16.,s*5.+3.); float d=length(p)*(1.+(w-.5)*1.25+(w2-.5)*.5); float a=smoothstep(.92,.25,d); a*=smoothstep(1.,.86,length(p));
  float hL=fbm(q+vec2(-.02,.02),8.,s*9.); float l=clamp(.55+(w-hL)*5.+p.y*.32-p.x*.18,0.,1.); gl_FragColor=vec4(l,w2,1.-smoothstep(0.,.55,d),a); }`;
const NORMAL = `precision highp float; varying vec2 vUv; uniform sampler2D a,b; uniform vec2 k; uniform float px;
  vec2 g(sampler2D t,float s){ return vec2(texture2D(t,vUv-vec2(px,0.)).a-texture2D(t,vUv+vec2(px,0.)).a,texture2D(t,vUv-vec2(0.,px)).a-texture2D(t,vUv+vec2(0.,px)).a)*s; }
  void main(){ gl_FragColor=vec4(normalize(vec3(g(a,k.x),1.)).xy*.5+.5,normalize(vec3(g(b,k.y),1.)).xy*.5+.5); }`;
// Obyčejná normálová mapa pro standardní materiál
const NORMAL3 = NORMAL.replace(/gl_FragColor=.*?; }/, 'gl_FragColor=vec4(normalize(vec3(g(a,k.x),1.))*.5+.5,1.); }');

export const tex = {};
let quad, cam, scene;
export function fullscreen(renderer, material, target) {
  if (!quad) { scene = new THREE.Scene(); cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 2, 0, 0, 2], 2)); quad = new THREE.Mesh(g); quad.frustumCulled = false; scene.add(quad); }
  quad.material = material; renderer.setRenderTarget(target); renderer.render(scene, cam);
}
export const VERT = 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }';

export function bakeTextures(renderer) {
  const old = renderer.getRenderTarget(), shadow = renderer.shadowMap.autoUpdate; renderer.shadowMap.autoUpdate = false;
  const run = (name, S, frag, uniforms = {}, mode = THREE.RepeatWrapping) => {
    const t = tex[name] ||= (() => { const r = new THREE.WebGLRenderTarget(S, S, { depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, wrapS: mode, wrapT: mode, anisotropy: 2 }); r.texture.rt = r; return r.texture; })();
    const m = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: frag, uniforms, depthTest: false, depthWrite: false, blending: THREE.NoBlending }); fullscreen(renderer, m, t.rt); m.dispose();
  };
  for (const k in SURF) run(k, k === 'sum' || k === 'vlny' ? 512 : 1024, `${NOISE}${SURF[k]} void main(){ gl_FragColor=surf(vUv); }`);
  const nor = (name, a, b, ka, kb, f = NORMAL) => run(name, 1024, f, { a: { value: tex[a] }, b: { value: tex[b] }, k: { value: new THREE.Vector2(ka, kb) }, px: { value: 1 / 1024 } });
  nor('nTH', 'trava', 'hlina', 2.2, 3.2); nor('nSP', 'skala', 'pisek', 5, 2.4); nor('nKov', 'kov', 'kov', 3.2, 1, NORMAL3); nor('nZed', 'zed', 'zed', 3, 1, NORMAL3); nor('nVlny', 'vlny', 'vlny', 7, 1, NORMAL3); nor('nSkala', 'skala', 'skala', 5, 1, NORMAL3);
  run('obl', 512, PUFF, {}, THREE.ClampToEdgeWrapping);
  renderer.setRenderTarget(old); renderer.shadowMap.autoUpdate = shadow;
}
