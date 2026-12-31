import { useEffect, useRef } from 'react';
import { renderToStaticMarkup } from 'react-dom/server.browser';
import onest from '@fontsource-variable/onest/files/onest-latin-wght-normal.woff2?url';
import { Art } from './art.jsx';

// CD en 3D. Un solo motor WebGL para toda la app; cada CD copia de ahí su cuadro.
const FS = `precision highp float;uniform vec2 R;uniform mat3 M;uniform float S,Z,B;const float W=.30;uniform sampler2D T;
const float RO=1.,RI=.125,H=.011;
vec3 bump(vec3 x){return max(1.-x*x,0.);}
vec3 spec(float w){float x=clamp((w-400.)/300.,-.2,1.2);vec3 c=bump(vec3(3.545*(x-.696),2.932*(x-.492),2.417*(x-.277)))+bump(vec3(3.903*(x-.118),3.211*(x-.0),3.964*(x-.86)))*vec3(.32,.0,.0);return c*step(-.02,x)*step(x,1.02);}
float box(vec3 d,vec3 n,vec2 s,float k){vec3 u=normalize(cross(n,vec3(0.,1.,.01))),v=cross(u,n);float z=dot(d,n);if(z<=0.)return 0.;vec2 q=abs(vec2(dot(d,u),dot(d,v))/z)-s;return 1.-smoothstep(-k,k,max(q.x,q.y));}
vec3 env(vec3 d){vec3 c=mix(vec3(.05,.055,.07),vec3(.34,.36,.41),smoothstep(-.6,1.,d.y));c+=vec3(1.5)*box(d,normalize(vec3(-.6,.75,.55)),vec2(.42,.2),.12);c+=vec3(.7,.78,.95)*box(d,normalize(vec3(.9,.15,.5)),vec2(.12,.7),.12);c+=vec3(.35)*box(d,normalize(vec3(0.,-.5,1.)),vec2(.6,.1),.15);return c;}
vec3 rainbow(vec3 p,vec3 n,vec3 V,vec3 L,float pw){vec3 r=normalize(vec3(p.xy,0.)),t=vec3(-r.y,r.x,0.);vec3 h=L+V;float u=abs(dot(h,r)),w=dot(h,t),e=exp(-pow(w/W,2.));vec3 c=vec3(0.);for(int i=1;i<6;i++)c+=spec(1600.*u/float(i))*(1.25-.17*float(i));c=max(c-.85*min(c.r,min(c.g,c.b)),0.)*1.75;float hz=exp(-pow(w/1.1,2.));return c*(e+.34*hz)*pw+vec3(1.)*e*exp(-pow(u/.09,2.))*pw*.8;}
vec4 shade(vec2 f){
 vec2 q=(f-.5*R)/(R.y*Z);vec3 ro=vec3(0.,0.,5.2),rd=normalize(vec3(q,-2.6));
 vec3 o=ro*M,d=rd*M;float best=1e9;vec3 p,n;int k=0;
 for(int s=0;s<2;s++){float z=s==0?H:-H;float t=(z-o.z)/d.z;vec3 h=o+d*t;float r=length(h.xy);if(t>0.&&t<best&&r<RO&&r>RI){best=t;p=h;n=vec3(0.,0.,sign(z));k=s+1;}}
 for(int s=0;s<2;s++){float rr=s==0?RO:RI;float a=dot(d.xy,d.xy),b=dot(o.xy,d.xy),c=dot(o.xy,o.xy)-rr*rr,D=b*b-a*c;if(D>0.){float t=(-b+(s==0?-1.:1.)*sqrt(D))/a;vec3 h=o+d*t;if(t>0.&&t<best&&abs(h.z)<H){best=t;p=h;n=vec3(h.xy/rr,0.)*(s==0?1.:-1.);k=3;}}}
 if(k==0)return vec4(0.);
 vec3 V=-d,rf=M*reflect(d,n);float r=length(p.xy),fr=.04+.96*pow(1.-max(dot(V,n),0.),5.);vec3 c;
 vec3 L1=normalize(vec3(-.6,.75,.55))*M,L2=normalize(vec3(.9,.15,.5))*M,L3=normalize(vec3(.1,-.6,.8))*M;
 if(k==3){c=env(rf)*.8+vec3(.16,.2,.22);return vec4(c,.95);}
 bool clr=r<.36;float ring=smoothstep(.006,.0,abs(r-.36))+smoothstep(.005,.0,abs(r-.21))*.6+smoothstep(.008,.0,abs(r-.985));
 if(k==1&&!clr&&r<.975){float a=S;vec2 u=mat2(cos(a),-sin(a),sin(a),cos(a))*p.xy;c=texture2D(T,u*.5+.5).rgb;c=pow(c,vec3(2.2));vec3 wn=M*n;float df=.42+.75*max(dot(wn,normalize(vec3(-.4,.6,.8))),0.);c=c*df+env(rf)*(fr+.035)*1.1;}
 else if(clr){float al=.42+fr*.5;c=env(rf)*(.3+fr)+vec3(.1,.11,.13)+rainbow(p,n,V,L1,.10)+ring*.22;if(r<.19)al*=.8;return vec4(pow(c,vec3(.4545))*al,al);}
 else{c=env(rf)*vec3(1.05,1.07,1.12)*(.78+.22*step(.4,r))+vec3(.10,.104,.115);c+=rainbow(p,n,V,L1,1.25)+rainbow(p,n,V,L2,.85)+rainbow(p,n,V,L3,.6);c*=1.-.10*smoothstep(.004,.0,abs(r-.93));}
 if(k==2&&B>=0.&&!clr){float e=mix(.36,.99,B);c*=mix(1.,.62,smoothstep(e+.004,e-.004,r));float a=S,gl=exp(-pow((r-e)/.018,2.));vec2 lz=vec2(cos(a),sin(a));c+=vec3(1.6,.22,.12)*gl*(.35+2.2*pow(max(dot(normalize(p.xy),lz),0.),60.));}
 c+=ring*.12;c=c/(1.+c*.32);return vec4(pow(c,vec3(.4545)),1.);}
void main(){vec4 s=vec4(0.);for(int x=0;x<2;x++)for(int y=0;y<2;y++)s+=shade(gl_FragCoord.xy+(vec2(float(x),float(y))-.5)/2.);gl_FragColor=s/4.;}`;
let E; // undefined = sin probar, null = esta computadora no puede
function engine() {
  if (E !== undefined) return E; E = null;
  try {
    const C = document.createElement('canvas'), g = C.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: false }); if (!g) return E;
    const sh = (t, s) => { const o = g.createShader(t); g.shaderSource(o, s); g.compileShader(o); if (!g.getShaderParameter(o, g.COMPILE_STATUS)) throw new Error(g.getShaderInfoLog(o)); return o; }, P = g.createProgram();
    g.attachShader(P, sh(g.VERTEX_SHADER, 'attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}')); g.attachShader(P, sh(g.FRAGMENT_SHADER, FS)); g.linkProgram(P); if (!g.getProgramParameter(P, g.LINK_STATUS)) throw new Error('link'); g.useProgram(P);
    g.bindBuffer(g.ARRAY_BUFFER, g.createBuffer()); g.bufferData(g.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), g.STATIC_DRAW); const l = g.getAttribLocation(P, 'p'); g.enableVertexAttribArray(l); g.vertexAttribPointer(l, 2, g.FLOAT, false, 0, 0);
    const u = Object.fromEntries(['R', 'M', 'S', 'Z', 'B'].map(n => [n, g.getUniformLocation(P, n)])), tex = new Map();
    C.addEventListener('webglcontextlost', () => { E = undefined; });
    const bind = src => { if (tex.has(src)) { const t = tex.get(src); tex.delete(src); tex.set(src, t); g.bindTexture(g.TEXTURE_2D, t); return; } const t = g.createTexture(); g.bindTexture(g.TEXTURE_2D, t); g.pixelStorei(g.UNPACK_FLIP_Y_WEBGL, true); g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, g.RGBA, g.UNSIGNED_BYTE, src); g.generateMipmap(g.TEXTURE_2D); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, g.LINEAR_MIPMAP_LINEAR); tex.set(src, t); if (tex.size > 14) { const [k, o] = tex.entries().next().value; g.deleteTexture(o); tex.delete(k); } };
    E = { draw(cv, src, { ry, rx, sp, z = .7, burn = -1 }) {
      const w = cv.width, h = cv.height; if (C.width < w || C.height < h) { C.width = Math.max(C.width, w); C.height = Math.max(C.height, h); }
      const cy = Math.cos(ry), sy = Math.sin(ry), cx = Math.cos(rx), sx = Math.sin(rx);
      g.viewport(0, 0, w, h); g.clearColor(0, 0, 0, 0); g.clear(g.COLOR_BUFFER_BIT); bind(src); g.uniform2f(u.R, w, h); g.uniform1f(u.S, sp % 6.28318531); g.uniform1f(u.Z, z); g.uniform1f(u.B, burn);
      g.uniformMatrix3fv(u.M, false, [cy, sx * sy, -cx * sy, 0, cx, sx, sy, -sx * cy, cx * cy]); g.drawArrays(g.TRIANGLES, 0, 3);
      const c = cv.getContext('2d'); c.clearRect(0, 0, w, h); c.drawImage(C, 0, C.height - h, w, h, 0, 0, w, h);
    } };
  } catch (e) { console.warn('CD 3D no disponible:', e.message); E = null; } return E;
}

// lo impreso en el CD: la portada de la carpeta
const PRINT = new Map(); let font;
const pic = src => new Promise((ok, no) => { const i = new Image(); i.crossOrigin = 'anonymous'; i.onload = () => ok(i); i.onerror = no; i.src = src; });
const plain = color => { const k = 'c' + color; if (!PRINT.has(k)) { const v = document.createElement('canvas'); v.width = v.height = 64; const x = v.getContext('2d'); x.fillStyle = color; x.fillRect(0, 0, 64, 64); PRINT.set(k, v); } return PRINT.get(k); };
export function print(c) {
  const key = c.img || c.name + '|' + c.k + '|' + c.seed;
  if (!PRINT.has(key)) PRINT.set(key, (async () => {
    let i; try { if (c.img) i = await pic(c.img); } catch {}
    if (!i) {
      font ||= fetch(onest).then(r => r.blob()).then(b => new Promise(ok => { const f = new FileReader(); f.onload = () => ok(f.result); f.readAsDataURL(b); })).catch(() => '');
      const f = await font, svg = renderToStaticMarkup(<Art name={c.name} k={c.k} seed={c.seed} />).replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" ').replace('<rect', `<style>@font-face{font-family:'Onest Variable';font-weight:100 900;src:url(${f})}</style><rect`);
      i = await pic('data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg));
    }
    const v = document.createElement('canvas'); v.width = v.height = 1024; const w = i.naturalWidth || 1024, h = i.naturalHeight || 1024, m = Math.min(w, h); v.getContext('2d').drawImage(i, (w - m) / 2, (h - m) / 2, m, m, 0, 0, 1024, 1024); return v;
  })().catch(() => { PRINT.delete(key); return null; }));
  return PRINT.get(key);
}
export const warm = () => { const e = engine(); if (e) { const v = document.createElement('canvas'); v.width = v.height = 8; e.draw(v, plain('#888'), { ry: 0, rx: 0, sp: 0 }); } };
export const has3d = () => !!engine();

const cl = x => x < 0 ? 0 : x > 1 ? 1 : x, out3 = x => 1 - (1 - cl(x)) ** 3, io = x => { x = cl(x); return x * x * (3 - 2 * x); }, TAU = Math.PI * 2;
/* modos — launch: gira y toma velocidad · folder: sale dando una vuelta y descansa · burn: se quema · dice: ruleta */
export function Cd({ art, color = '#ff3b30', mode, big, grab, on, burn = 0, done, still }) {
  const ref = useRef(), live = useRef({}); Object.assign(live.current, { big, grab, on, burn, done, still }); const wake = useRef();
  useEffect(() => { let ok = true; const L = live.current; L.wait = art ? print(art) : null; L.next = null; if (art) L.wait.then(v => { if (ok && v) { L.next = v; wake.current?.(); } }); else { L.next = plain(color); wake.current?.(); } return () => { ok = false; }; }, [art && (art.img || art.name + art.k + art.seed), color]);
  useEffect(() => { wake.current?.(); }, [on, done, still, burn, grab?.held]);
  useEffect(() => {
    const cv = ref.current, e = engine(), L = live.current; if (!e) return; let last = Math.PI, raf = 0, t0 = 0, T = 0, sp = 0, sv = 0, b = 0, ry = Math.PI, vy = 0, cur = plain(color), flip = null, over = false, H = null, ax = .3;
    const size = () => { const n = Math.min(900, Math.round(cv.clientWidth * Math.max(1.6, Math.min(devicePixelRatio || 1, 2) * 1.35) * (L.big && (T < 2.5 || H) ? 2.1 : 1))); if (n && cv.width !== n) cv.width = cv.height = n; };
    const frame = now => {
      raf = 0; const real = t0 ? (now - t0) / 1000 : 0, dt = Math.min(.05, real); t0 = now; T += Math.min(.3, real); size(); let rx = .3, rest = false, z = .7, bu = -1;
      if (L.still) { ry = mode === 'burn' || mode === 'folder' ? Math.PI + .34 : -.3; bu = mode === 'burn' && !L.done ? L.burn : -1; if (mode === 'burn' && L.done) ry = -.3; rest = true; }
      else if (mode === 'launch') { ry = Math.PI + .6 - TAU * 2 * (1 - out3(T / 1.1)) - 1.05 * io((T - .5) / 1.6) + (Math.PI + .13) * io((T - 1.95) / .75); rx = .42 - .16 * io((T - 1.8) / .8); sv = 1 + 17 * io((T - 2) / 1); }
      else if (mode === 'folder') { const sw = Math.min(1, sv / 2); rx = .30 + .14 * (1 - io(T / 2)) + .16 * sw * Math.sin(sp * .45); ry = Math.PI + .34 - TAU * 2 * (1 - out3(T / 1)) - .95 * (1 - io((T - .55) / 1.35)) + .26 * sw * Math.sin(sp * .33); const to = L.on ? 4.5 : over ? 1.6 : 0; sv += (to + (T < 1.2 ? 2.5 : 0) - sv) * (1 - Math.exp(-dt * 2.4)); rest = T > 2.6 && !L.on && !over && sv < .03;
        const G = L.grab; // en la mano: gira con el mouse y sigue con el impulso
        if (G?.held) {
          if (!H || H.home) H = { ry: H?.y ?? last, rx: H?.x ?? ax, vy: 5.5, vx: 0 };
          if (G.down) { const a = G.dx * .0105, c = G.dy * .0105; G.dx = G.dy = 0; H.ry += a; H.rx += c; const k = Math.min(1, dt * 18); H.vy += ((dt ? a / dt : 0) - H.vy) * k; H.vx += ((dt ? c / dt : 0) - H.vx) * k; }
          else { const k = Math.exp(-dt * 1.3); H.vy = .75 * (H.vy < 0 ? -1 : 1) * (1 - k) + H.vy * k; H.vx *= Math.exp(-dt * 2.2); H.ry += H.vy * dt; H.rx += H.vx * dt; const turn = Math.round(H.rx / TAU) * TAU + .3; if (Math.abs(H.vx) < .6) H.rx += (turn - H.rx) * (1 - Math.exp(-dt * 1.4)); }
          H.y = H.ry; H.x = H.rx; ry = H.ry; rx = H.rx; rest = false;
        } else if (H) { // de vuelta a su lugar, por el camino corto
          if (!H.home) H.home = { t: T, ry: H.y, rx: H.x, to: Math.round((H.y - ry) / TAU) * TAU, tx: Math.round((H.x - rx) / TAU) * TAU };
          const k = io((T - H.home.t) / .6); H.y = H.home.ry + (ry + H.home.to - H.home.ry) * k; H.x = H.home.rx + (rx + H.home.tx - H.home.rx) * k; if (k >= 1) H = null; else { ry = H.y; rx = H.x; } rest = false;
        }
        last = ry; ax = rx; }
      else if (mode === 'burn') { b += (L.burn - b) * (1 - Math.exp(-dt * 5)); if (L.done) { flip ??= T; b = 1; } const f = flip == null ? 0 : out3((T - flip) / .9); ry = Math.PI + .34 * Math.sin(T * 1.1) * (1 - f) + f * (Math.PI - .28); rx = .42 - .2 * f; sv = 9 * (1 - f) + 1.2 * f; bu = b; }
      else { // ruleta: cada vez que da la espalda cambia de disco, y frena de frente con el elegido
        if (!L.done) { vy = Math.max(7, 24 - T * 6); ry += vy * dt; flip = null; }
        else { if (flip == null) { const a = ry; let to = Math.ceil(a / TAU) * TAU - .3; if (to - a < Math.PI * 1.4) to += TAU; flip = { a, to, t: T }; } const k = (T - flip.t) / 1.15; ry = flip.a + (flip.to - flip.a) * out3(k); if (k >= 1) sv += (1.4 - sv) * (1 - Math.exp(-dt * 2)); }
      }
      const back = Math.cos(ry) < 0; if (L.next && L.next !== cur && (back || mode === 'folder' || L.still || (L.done && mode === 'dice' && T - (flip?.t || 0) > .8))) cur = L.next;
      sp += sv * dt; if (cv.width) e.draw(cv, cur, { ry, rx, sp: -sp, z, burn: bu });
      if (!rest) raf = requestAnimationFrame(frame);
    };
    wake.current = () => { if (!raf) { t0 = 0; raf = requestAnimationFrame(frame); } }; wake.current();
    const box = cv.parentElement, en = () => { over = true; wake.current?.(); }, le = () => { over = false; }, ro = new ResizeObserver(() => wake.current?.()); ro.observe(cv); box.addEventListener('pointerenter', en); box.addEventListener('pointerleave', le);
    return () => { cancelAnimationFrame(raf); wake.current = null; ro.disconnect(); box.removeEventListener('pointerenter', en); box.removeEventListener('pointerleave', le); };
  }, [mode]);
  return <div className="cd"><canvas ref={ref} width="1" height="1" data-cd={mode} /></div>;
}
