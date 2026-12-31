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
    float m=fbm(u,5.,3.); vec3 c=mix(vec3(.050,.062,.026),vec3(.205,.232,.098),h); c=mix(c,vec3(.33,.285,.155)*(.35+h*.8),smoothstep(.72,.95,t)*.7+smoothstep(.55,.75,m)*.12); return vec4(c*(.93+.14*m),h*.8+m*.2); }`,
  hlina: `vec4 surf(vec2 u){ float m=fbm(u,4.,11.),f=fbm(u,28.,5.); vec3 a=wor(u,34.,2.),b=wor(u,15.,8.); float s=smoothstep(.3,.1,a.x)*step(.8,a.z),l=smoothstep(.34,.1,b.x)*step(.86,b.z), p=max(s*.7,l);
    vec3 c=mix(vec3(.20,.135,.075),vec3(.40,.30,.18),m*.6+f*.4); c=mix(c,vec3(.42,.38,.32)*(.7+.5*a.z),p*.5); c*=.82+.36*f; return vec4(c,m*.35+f*.3+p*.5); }`,
  skala: `vec4 surf(vec2 u){ vec2 wp=vec2(fbm(u,4.,40.),fbm(u,4.,50.))-.5, q=u+wp*.14; float g=0.,a=.5,n=5.; for(int i=0;i<5;i++){ float r=1.-abs(vn(q*n,n,23.+float(i)*7.)*2.-1.); g+=a*r*r; a*=.52; n*=2.; }
    vec3 w=wor(u+wp*.10,7.,4.),v=wor(u+wp*.05,19.,14.); float f=fbm(u,48.,9.),big=fbm(u,3.,21.); float cr=smoothstep(.05,.0,w.y-w.x)*smoothstep(.5,.62,fbm(u,5.,33.))*.7+smoothstep(.10,.02,abs(vn(q*9.,9.,51.)-.5))*smoothstep(.42,.6,big)*.6; float lay=fract(q.y*6.+big*2.4+w.z*.35); lay=smoothstep(0.,.8,lay)*(1.-smoothstep(.88,1.,lay));
    float h=clamp(w.z*.16+v.z*.10+g*.52+lay*.20+(f-.5)*.34-cr*.30,0.,1.); vec3 c=mix(vec3(.075,.068,.062),vec3(.40,.37,.33),h*1.1); c=mix(c,c*vec3(1.18,.98,.74),smoothstep(.45,.7,fbm(u,6.,71.))*.8); c*=1.-cr*.42; c*=.78+.5*f; return vec4(c,h); }`,
  pisek: `vec4 surf(vec2 u){ float m=fbm(u,5.,61.),f=vn(u*230.,230.,3.),f2=vn(u*110.,110.,5.); float r=.5+.5*sin((u.y*13.+fbm(u,3.,8.)*5.)*6.283); r*=smoothstep(.42,.68,fbm(u,3.,12.)); vec3 a=wor(u,34.,6.),b=wor(u,13.,26.); float p=smoothstep(.24,.10,a.x)*step(.72,a.z),P=smoothstep(.17,.09,b.x)*step(.80,b.z);
    vec3 c=mix(vec3(.40,.325,.215),vec3(.64,.54,.385),clamp(m*.7+r*.10+(f-.5)*.45+(f2-.5)*.25+.12,0.,1.)); c=mix(c,mix(vec3(.24,.21,.175),vec3(.56,.52,.46),h1(vec2(a.z,3.))),p*.8); c=mix(c,mix(vec3(.22,.195,.165),vec3(.50,.46,.41),b.z*b.z),P); return vec4(c,r*.22+m*.35+f*.12+p*.3+P*.45); }`,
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
// Rostliny, 2 × 2 políčka: větev s jehličím, trs listí, kůra, suché větvičky (a = krytí)
const PLANTS = `${NOISE}
  float seg(vec2 p,vec2 a,vec2 b,float r0,float r1){ vec2 d=b-a; float t=clamp(dot(p-a,d)/dot(d,d),0.,1.); return length(p-a-d*t)-mix(r0,r1,t); }
  vec4 needle(vec2 u){ float x=abs(u.x-.5),y=u.y,s=u.x<.5?0.:7.; float env=.47*pow(max(0.,1.-y),.7)*smoothstep(-.02,.2,y)+.015; float k=(y-x*.62)*11.+s*.07; float id=floor(k),f=abs(fract(k)-.5); float len=env*(.72+.45*h1(vec2(id,s+2.)));
    float nd=.5+.5*sin((y*1.9+x*1.2)*190.+h1(vec2(id,s))*9.); float w=(.2+.27*nd)*smoothstep(len,len*.55,x)+.02; float a=max(smoothstep(w,w-.09,f)*step(x,len),smoothstep(.013,.006,x)); float sh=.45+.55*nd*(1.-f*1.3)+.25*h1(vec2(id,s+5.));
    return vec4(mix(vec3(.045,.075,.028),vec3(.135,.19,.07),clamp(sh,0.,1.)),a); }
  vec4 leaves(vec2 u){ vec4 r=vec4(.05,.08,.02,0.); float top=0.; for(int k=0;k<3;k++){ vec2 p=u*(8.+float(k)*2.)+float(k)*3.7,i=floor(p),f=fract(p); for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){ vec2 g=vec2(x,y),c=i+g,o=h2(c+float(k)*11.); vec2 cu=(c+o-float(k)*3.7)/(8.+float(k)*2.)-.5; if(length(cu)>.40+.07*h1(c+2.)) continue;
      float a=h1(c+4.)*6.283; vec2 d=f-g-o,e=vec2(cos(a),sin(a)); float l=dot(d,e)/.62,w=dot(d,vec2(-e.y,e.x))/.33; float in_=1.-(l*l+w*w*(1.+l*.5)); float z=h1(c+6.); if(in_>0.&&z>=top){ top=z; vec3 col=mix(vec3(.075,.115,.03),vec3(.21,.27,.085),z*.75+.25*in_); col*=.8+.3*smoothstep(.0,.12,abs(w)); r=vec4(col,1.); } } } return r; }
  vec4 bark(vec2 u){ float a=fbm(u*vec2(1.,.35)+.1,14.,3.),b=fbm(u,24.,8.); float r=smoothstep(.35,.7,a); return vec4(mix(vec3(.12,.095,.07),vec3(.37,.32,.26),r*.75+b*.3),1.); }
  vec4 twigs(vec2 u){ float a=1.,c=0.; for(int i=0;i<15;i++){ float k=float(i),x=.5+(k/14.-.5)*.2,t=(k/14.-.5)*1.7+(h1(vec2(k,3.))-.5)*.5,l=.55+.4*h1(vec2(k,1.)); vec2 p0=vec2(x,-.02),p1=p0+vec2(sin(t)*.75,cos(t))*l*.55,p2=p1+vec2(sin(t+h1(vec2(k,5.))-.5),cos(t))*l*.4,p3=p1+vec2(sin(t+(h1(vec2(k,8.))-.5)*2.6),cos(t)*.8)*l*.35; vec2 m=mix(p0,p1,.6),p4=m+vec2(sin(t-1.1+2.2*step(.5,h1(vec2(k,9.)))),.7)*l*.3;
      float d=min(min(seg(u,p0,p1,.011,.007),seg(u,p1,p2,.007,.003)),min(seg(u,p1,p3,.006,.003),seg(u,m,p4,.006,.003))); if(d<a){ a=d; c=h1(vec2(k,7.)); } } return vec4(mix(vec3(.20,.155,.10),vec3(.40,.33,.23),c),smoothstep(.006,-.002,a)); }
  void main(){ vec2 c=floor(vUv*2.),u=fract(vUv*2.); gl_FragColor=c.y<.5?(c.x<.5?needle(u):leaves(u)):(c.x<.5?bark(u):twigs(u)); }`;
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
  run('obl', 512, PUFF, {}, THREE.ClampToEdgeWrapping); run('rostliny', 1024, PLANTS, {}, THREE.ClampToEdgeWrapping);
  renderer.setRenderTarget(old); renderer.shadowMap.autoUpdate = shadow;
}
