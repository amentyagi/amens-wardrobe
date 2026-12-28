import * as THREE from './vendor/three.js';
import { drawDetail, place, folded, SHEET, PATCH } from './detail.js';
import { depth, covered, tuckIn, outward } from './layer.js';
import { SDF } from './sim.js';
import { collar } from './collar.js';
import { unpack, scaled } from './data.js';
const TALL = 1.0167;                                 // figure scale
const $ = i => document.getElementById(i), WAIST = 1.0485, phone = matchMedia('(pointer:coarse)').matches;
const still = matchMedia('(prefers-reduced-motion:reduce)').matches;

// ---------- load
let want = 0, got = 0;
async function load(file, size = 4e5) {
  want += size; let mine = 0; const seen = n => { const d = Math.min(n, size); got += d - mine; mine = d; $('bar').value = Math.min(.96, got / want); };
  try { return await prep.ask(file, seen); }
  catch (e) { if (!prep.dead) throw e; const r = await fetch(file + '.json'); if (!r.ok) throw Error('data ' + r.status); return await unpack(new Uint8Array(await r.arrayBuffer())); }      // no helper thread here: do it on the page
  finally { seen(size); }
}
const own = t => { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return t; };
// pictures are decoded away from the page; where that is not possible, the ordinary way
const tex = async (url, srgb) => {
  const b = await prep.pic(url); let t; if (b) { t = own(new THREE.CanvasTexture(b)); t.flipY = false; t.onUpdate = () => { b.close(); t.onUpdate = null; }; } else t = own(await new Promise((ok, no) => new THREE.TextureLoader().load(url, ok, undefined, no)));
  if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t;
};

// ---------- smooth surface: one round of Loop subdivision, its weights worked out in data.js
function subdivide(M, thin = .0013, thick = .0021) {
  const { N, R, R0, st, cI, cW, ni, rn, ruv, rpan, rim } = M;
  const g = new THREE.BufferGeometry, P = new Float32Array(3 * R), Q = new Float32Array(3 * R), sp = new Float32Array(3 * N), sn = new Float32Array(3 * N);
  g.setAttribute('position', new THREE.BufferAttribute(P, 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('normal', new THREE.BufferAttribute(Q, 3).setUsage(THREE.DynamicDrawUsage));
  g.setAttribute('uv', new THREE.BufferAttribute(M.uv, 2)); g.setIndex(new THREE.BufferAttribute(M.idx, 1));
  const facing = () => {
    sn.fill(0);
    for (let t = 0, m = ni.length; t < m; t += 3) { const a = 3 * ni[t], b = 3 * ni[t + 1], c = 3 * ni[t + 2], px = sp[a], py = sp[a + 1], pz = sp[a + 2], ux = sp[b] - px, uy = sp[b + 1] - py, uz = sp[b + 2] - pz, vx = sp[c] - px, vy = sp[c + 1] - py, vz = sp[c + 2] - pz, x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx; sn[a] += x; sn[a + 1] += y; sn[a + 2] += z; sn[b] += x; sn[b + 1] += y; sn[b + 2] += z; sn[c] += x; sn[c + 1] += y; sn[c + 2] += z; }
    for (let n = 0; n < 3 * N; n += 3) { const x = sn[n], y = sn[n + 1], z = sn[n + 2], l = 1 / (Math.sqrt(x * x + y * y + z * z) || 1); sn[n] = x * l; sn[n + 1] = y * l; sn[n + 2] = z * l; }
  };
  const off = new Uint8Array(32), update = (p, hidden) => {
    for (let q = 0; q < 32; q++) off[q] = hidden?.(q) ? 1 : 0;
    for (let i = 0, k = 0; i < N; i++) { let x = 0, y = 0, z = 0; for (const e = st[i + 1]; k < e; k++) { const j = 3 * cI[k], w = cW[k]; x += p[j] * w; y += p[j + 1] * w; z += p[j + 2] * w; } sp[3 * i] = x; sp[3 * i + 1] = y; sp[3 * i + 2] = z; }
    const rise = me.rise; if (rise) { facing(); for (let i = 0, n = 0; i < N; i++, n += 3) { const h = rise[i]; sp[n] += sn[n] * h; sp[n + 1] += sn[n + 1] * h; sp[n + 2] += sn[n + 2] * h; } }
    facing();
    for (let i = 0, o = 0; i < R0; i++, o += 3) { const n = 3 * rn[i]; Q[o] = sn[n]; Q[o + 1] = sn[n + 1]; Q[o + 2] = sn[n + 2]; if (off[rpan[i]]) { P[o] = P[o + 2] = 0; P[o + 1] = 1.2; } else { P[o] = sp[n]; P[o + 1] = sp[n + 1]; P[o + 2] = sp[n + 2]; } }
    for (let q = 0, o = 3 * R0; q < rim.length; q += 2, o += 12) { const a = 3 * rim[q], b = 3 * rim[q + 1], pn = rpan[rim[q]], th = off[pn] ? 0 : rise ? (pn < 2 && Math.abs(ruv[2 * rim[q]]) < .4 || pn === 7 ? .0012 : thick) : pn > 4 && pn < 9 || pn > 10 ? thick : thin; const ex = P[b] - P[a], ey = P[b + 1] - P[a + 1], ez = P[b + 2] - P[a + 2], nx = Q[a], ny = Q[a + 1], nz = Q[a + 2]; let x = ey * nz - ez * ny, y = ez * nx - ex * nz, z = ex * ny - ey * nx; const l = Math.sqrt(x * x + y * y + z * z) || 1; x /= l; y /= l; z /= l;
      for (let k = 0; k < 4; k++) { const f = k % 2 ? b : a, d = k > 1 ? th : 0, m = o + 3 * k, s = k > 1 ? -.5 : .7; P[m] = P[f] - Q[f] * d; P[m + 1] = P[f + 1] - Q[f + 1] * d; P[m + 2] = P[f + 2] - Q[f + 2] * d; Q[m] = x + s * Q[f]; Q[m + 1] = y + s * Q[f + 1]; Q[m + 2] = z + s * Q[f + 2]; } }
    g.attributes.position.needsUpdate = g.attributes.normal.needsUpdate = true;
  };
  const scalar = s => { const o = new Float32Array(R); for (let i = 0; i < R; i++) { const n = rn[i]; let x = 0; for (let k = st[n]; k < st[n + 1]; k++) x += s[cI[k]] * cW[k]; o[i] = x; } return o; };
  const lift = f => { const h = new Float32Array(N).fill(1); for (let i = 0; i < R; i++) h[rn[i]] = Math.min(h[rn[i]], f(rpan[i], ruv[2 * i], ruv[2 * i + 1])); me.rise = h; };
  const me = { g, update, scalar, lift, rpan, ruv, R, P, Q, first: sv => Math.max(0, M.top[sv] ?? 0) };
  return me;
}

// ---------- fabric
function compares() {
  try {
    const g = document.createElement('canvas').getContext('webgl2'), sh = (t, s) => { const o = g.createShader(t); g.shaderSource(o, '#version 300 es\nprecision highp float;precision highp sampler2DShadow;' + s); g.compileShader(o); g.attachShader(p, o); }, p = g.createProgram(), px = new Uint8Array(4), got = [];
    sh(g.VERTEX_SHADER, 'void main(){gl_Position=vec4(0,0,0,1);gl_PointSize=4.;}'); sh(g.FRAGMENT_SHADER, 'uniform sampler2DShadow t;out vec4 o;void main(){o=vec4(texture(t,vec3(.5,.5,.5)));}'); g.linkProgram(p); g.useProgram(p);
    const t = g.createTexture(), f = g.createFramebuffer(); g.bindTexture(g.TEXTURE_2D, t); g.texStorage2D(g.TEXTURE_2D, 1, g.DEPTH_COMPONENT24, 4, 4);
    for (const [k, v] of [[g.TEXTURE_MIN_FILTER, g.LINEAR], [g.TEXTURE_MAG_FILTER, g.LINEAR], [g.TEXTURE_COMPARE_MODE, g.COMPARE_REF_TO_TEXTURE], [g.TEXTURE_COMPARE_FUNC, g.LEQUAL], [g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE], [g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE]]) g.texParameteri(g.TEXTURE_2D, k, v);
    for (const d of [1, 0]) { g.bindFramebuffer(g.FRAMEBUFFER, f); g.framebufferTexture2D(g.FRAMEBUFFER, g.DEPTH_ATTACHMENT, g.TEXTURE_2D, t, 0); g.drawBuffers([g.NONE]); g.readBuffer(g.NONE); g.clearDepth(d); g.clear(g.DEPTH_BUFFER_BIT); g.bindFramebuffer(g.FRAMEBUFFER, null); g.viewport(0, 0, 4, 4); g.drawArrays(g.POINTS, 0, 1); g.readPixels(2, 2, 1, 1, g.RGBA, g.UNSIGNED_BYTE, px); got.push(px[0]); }
    g.getExtension('WEBGL_lose_context')?.loseContext(); return got[0] > 200 && got[1] < 50;
  } catch { return true; }
}
const UH = { value: .3 };                             // how far out this frame's layer of loose fibres sits
function fabric(o, T) {
  const [SW, SH] = o.puff ? [64, 64] : SHEET[o.sheet || 'shirt'].size;
  const m = new THREE.MeshPhysicalMaterial({ color: o.color, roughness: o.rough, sheen: o.sheen, sheenRoughness: .55, sheenColor: new THREE.Color(o.sheenColor), side: THREE.DoubleSide, specularIntensity: o.puff ? .9 : .35 });
  if (o.puff) m.defines.PUFF = 1; if (o.shirt) m.defines.SHIRT = 1; if (o.patch) m.defines.PATCH = 1; if (o.print) m.defines.PRINT = 1; if (o.motif) m.defines.MOTIF = 1; if (o.wash) m.defines.WASH = 1; if (o.folds) m.defines.FOLDS = 1; if (o.pants) m.defines.PANTS = 1; if (o.pleat) m.defines.PLEAT = 1; if (o.jean) m.defines.JEAN = 1; for (const k of ['panel', 'gurkha', 'cord', 'flare', 'turn', 'plainband', 'sand']) if (o[k]) m.defines[k.toUpperCase()] = 1; if (o.knit) m.defines.KNIT = 1; if (o.mel) m.defines.MEL = 1; if (o.shell) m.defines.SHELL = 1; m.customProgramCacheKey = () => o.color + o.weave + (o.sheet || '') + (o.shell || '') + (o.patch || '') + (o.panel || '') + (o.folds || '');
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, { tA: { value: T.a }, tN: { value: T.n }, tM: { value: T.m }, tC: { value: T.c }, tD: { value: T.d || T.m }, tS: { value: T.s || T.m }, tF: { value: T.f || T.m }, uH: UH, uF: T.fine || UH });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vCm;varying float vY;\n#ifdef SHIRT\nattribute vec2 duv;attribute float tk,hd;varying vec2 vD;varying float vT,vH;\n#ifdef FOLDS\nattribute vec2 fuv;varying vec2 vW;\n#endif\n#endif\n#ifdef KNIT\nattribute vec3 kn;varying vec3 vK;\n#endif\n#ifdef PUFF\nattribute vec4 qt;varying vec4 vQ;\n#endif\nuniform float uH;\n#ifdef PANTS\nattribute vec3 pl;varying vec3 vF;varying vec2 vL;varying float vX;\n#endif')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvCm=uv;vY=position.y;\n#ifdef SHIRT\nvD=duv;vT=tk;vH=hd;\n#ifdef FOLDS\nvW=fuv;\n#endif\n#endif\n#ifdef KNIT\nvK=kn;\n#endif\n#ifdef PUFF\nvQ=qt;\n#endif\n#ifdef SHELL\n\n#ifdef MEL\ntransformed+=normal*(.0002+.0012*uH);\n#else\ntransformed+=normal*(.0003+.0027*uH);\n#endif\n#endif\n#ifdef PANTS\nvF=vec3(pl.z,uv.y,position.z);vL=pl.xy;vX=position.x*100.;\n#endif');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
varying vec2 vCm;varying float vY;uniform sampler2D tA,tN,tM,tC,tD,tS;uniform float uH,uF;
#ifdef PUFF
varying vec4 vQ;
// stitch lines and zip. x = dark, y = stitch, z = zip tape, w = teeth
float at(float d,float w,float f){return 1.-smoothstep(w,w+max(f,.02),abs(d));}
vec4 quilting(){float row=(fract(vQ.y+.5)-.5)*6.,k=max(at(row,.045,fwidth(vQ.y)*6.),at(vQ.z,.05,fwidth(vQ.z))),z=1.-smoothstep(.70,.72+fwidth(vQ.w),vQ.w);
 float near=max(1.-smoothstep(.0,.55,abs(row)),1.-smoothstep(.0,.5,abs(vQ.z)));float th=smoothstep(.30,.22,vQ.w)*mix(.55,step(.42,fract(vCm.y*4.2)),1.-smoothstep(.15,.5,fwidth(vCm.y*4.2)));
 return vec4(max(k*.75,near*.34),k,z,th*z);}
#endif
#ifdef KNIT
varying vec3 vK;
float flatKnit(){return max(vK.z>1.5?1.:0.,step(.5,vK.z)*step(vCm.x,1.72)*step(vCm.y,20.75));}
#ifdef MEL
// fine ribs: x across the hem, cuffs and collar, y across the placket. xy = slope, z = light on the ridge
vec3 ribs(){float hem=vK.y<1.5&&vK.z<1.5?step(64.5,vCm.y):vK.y<2.5?step(52.,vCm.y):0.,col=max(step(2.5,vK.y),vK.z>1.5?1.:0.),plk=vK.z>1.5?0.:flatKnit(),P=hem>.5?.385:.215;
 float a=(plk>.5?vCm.y:vCm.x)/P,on=max(hem,max(col,plk)),w=on*(1.-smoothstep(.28,.75,fwidth(a))),c=cos(6.28318*a),s=sin(6.28318*a)*w*(hem>.5?.95:.42);
 float d=smoothstep(-1.,.1,c),l=1.+w*(mix(hem>.5?.50:.78,1.07,d)-1.)-(on-w)*.10;return vec3(plk>.5?vec2(0.,s):vec2(s,0.),l);}
#endif
#endif
#ifdef SHIRT
varying vec2 vD;varying float vT,vH;
#ifdef FOLDS
varying vec2 vW;uniform sampler2D tF;
#endif
#ifdef PRINT
// woven pattern: big diamonds sit on the chest, in the middle of the back and down each arm
vec2 pr(vec2 c){
#ifdef MOTIF
c-=vec2(vD.x<.389&&vD.y>.17?15.2:0.,19.6);
#endif
return vec2(c.x,-c.y)/vec2(${(o.print || [1, 1]).map(x => x.toFixed(2)).join(',')});}
#endif
#ifdef PATCH
// embroidered pocket: thread colours in the top half of the picture, thread and height in the bottom half
vec2 pq(){return vec2((vD.x*${(SW / 25).toFixed(3)}-3.32-${PATCH[0].toFixed(3)})/${PATCH[2].toFixed(3)},((1.-vD.y)*${(SH / 25).toFixed(3)}-1.32-${PATCH[1].toFixed(3)})/${PATCH[3].toFixed(3)});}
float on(vec2 q){return step(0.,q.x)*step(q.x,1.)*step(0.,q.y)*step(q.y,1.);}
vec3 thr(vec2 q){return texture2D(tS,vec2(q.x,.5-clamp(q.y,.003,.997)*.5)).rgb*on(q);}
#endif
#endif
#ifdef PANTS
varying vec3 vF;varying vec2 vL;varying float vX;
float ln(float d,float w){return 1.-smoothstep(w*.4,w,abs(d));}
float sew(float d,float s){return ln(d,.09)*step(.35,fract(s*4.));}
float strap(float c,float t,float a){return smoothstep(.62,.45,abs(c-a))*step(.15,t)*step(t,5.9);}
#ifdef JEAN
// five-pocket jeans. c = cm from the centre seam or inseam, t = cm below the waist, a = cm from the side seam
vec4 jS;                                                              // x thread, y leather, z metal, w worn edge
float th(float d,float w){float f=fwidth(d)+1e-4;return clamp(.5+(w-abs(d))/f,0.,1.)*min(1.,2.4*w/f);}
float dash(float s){float f=fwidth(s*3.1);return mix(smoothstep(.16,.26,abs(fract(s*3.1)-.5)*-1.+.5),.74,smoothstep(.25,.7,f));}
void st(float d,float s,float on){jS.x=max(jS.x,th(d,.046)*dash(s)*on);jS.w=max(jS.w,exp(-d*d*9.)*on);}
void two(float d,float s,float on){st(d-.16,s,on);st(d-.78,s+.13,on);}
void tack(vec2 q,float w,float h){q=abs(q);jS.x=max(jS.x,smoothstep(w+.03,w-.03,q.x)*smoothstep(h+.03,h-.03,q.y));}
vec2 tailor(vec3 f){jS=vec4(0.);float h=0.,k=0.,c=f.x,t=f.y,x=vCm.x,a=abs(x),F=step(0.,f.z);bool fr=f.z>0.,wl=fr?x<0.:x>0.;
 // waistband
 k+=.9*ln(t-3.9,.11);h+=.7*smoothstep(4.05,3.8,t);st(t-.38,c,step(t,3.9));st(t-3.55,c,step(t,3.9));st(t-4.15,c,step(3.9,t)*(fr?step(4.2,c)*step(12.6,a):1.));
 // side seam, inseam
 k+=.8*ln(a,.10)*step(3.9,t);h+=.35*smoothstep(.55,.0,a)*step(3.9,t);jS.w=max(jS.w,.8*exp(-a*a*4.)*step(3.9,t));
 #ifdef PANEL
 if(fr)st(a-.24,t,step(3.9,t));
 #else
 if(!fr)st(a-.22,t,step(3.9,t)*step(t,17.));tack(vec2(a-.3,t-17.),.34,.07);
 #endif
 float in_=step(31.,t);k+=.85*ln(c,.12)*in_;h+=.4*smoothstep(1.,.75,c)*in_*F;if(fr)two(c,t,in_);jS.w=max(jS.w,exp(-(c-.5)*(c-.5)*1.6)*in_);
 // hem
 st(t-100.15,c,1.);k+=.6*ln(t-99.95,.10);h+=.45*smoothstep(99.9,100.1,t);jS.w=max(jS.w,(.6+.6*sin(c*4.1+sin(c*1.3)*2.))*smoothstep(99.6,101.3,t));
 float loops=9.;
 if(fr){
  // fly
  float seam=step(3.9,t)*step(t,31.);k+=.9*ln(c,.11)*seam;if(wl){float e=t<11.6?3.35:3.35*sqrt(max(0.,1.-pow((t-11.6)/5.2,2.)));float on=step(3.9,t)*step(t,16.9);st(c-e,t,on);st(c-max(e-.62,0.),t+.1,on*step(t,16.2));h+=.35*smoothstep(e+.08,e-.08,c)*on;}
  else{st(c-.20,t,step(3.9,t)*step(t,16.));}
  if(wl)two(c,t,step(17.4,t)*step(t,31.));tack(vec2(wl?c-.5:9.,t-14.1),.55,.075);tack(vec2(c,t-17.1),.45,.075);
  // front pockets: a scoop from the waistband to the side seam
  float g=pow(pow(max(a,0.)/11.6,2.3)+pow(max(t-3.9,0.)/7.4,2.3),1./2.3),d=(g-1.)*8.4,on=step(3.9,t);
  k+=.95*ln(d,.12)*on;h+=.75*smoothstep(-.06,.10,d)*on;two(d,a+t*.6,on*step(.2,a)*step(-.5,d));k+=.30*smoothstep(-1.6,0.,d)*step(d,0.)*on;
  if(!wl){float p=on*step(d,-.05);float q=t-6.4;k+=.8*ln(q,.10)*p*step(2.4,a)*step(a,9.6);h+=.35*step(0.,q)*p*step(2.4,a)*step(a,9.6);two(q,a,p*step(2.5,a)*step(a,9.5));k+=.7*ln(a-2.4,.09)*p*step(6.4,t);st(a-2.62,t,p*step(6.4,t));st(a-9.35,t,p*step(6.4,t));k+=.7*ln(a-9.6,.09)*p*step(6.4,t);}
  vec2 r1=vec2(a-12.25,t-4.95),r2=vec2(a-1.05,t-11.85);float q=min(length(r1),length(r2));jS.z=max(jS.z,smoothstep(.40,.34,q));h+=1.*smoothstep(.42,.26,q)-.7*smoothstep(.17,.10,q);
  // shank button in a gold keyhole
  if(t<3.9){float e=c+1.7;if(!wl)k+=.8*ln(c-1.7,.10);if(!wl)st(c-1.45,t,1.);vec2 z=vec2(vX,t-2.02);float l=length(z);float kh=max(abs(z.y)-mix(.34,.10,clamp((z.x-.6)/1.9,0.,1.)),max(z.x-2.5,-z.x));jS.x=max(jS.x,smoothstep(.05,-.03,kh));k=max(k,.8*th(z.y,.03)*step(.6,z.x)*step(z.x,2.3));
   float m=smoothstep(.92,.88,l);jS.x*=1.-m;jS.z=max(jS.z,m);k=mix(k,.0,m);h=mix(h,1.9-.55*smoothstep(.62,.70,l)*smoothstep(.86,.78,l)-.5*l*l,m);}
  loops=min(abs(c-8.6),abs(c-20.2));}
 else{
  // yoke, seat seam, patch pockets
  float yk=t-(8.9-.115*c),on=step(3.9,t);k+=.85*ln(yk,.11)*on;h+=.35*smoothstep(-.05,.1,yk)*on;two(yk,c,on);
  float seat=step(8.9,t)*step(t,31.);k+=.9*ln(c,.12)*seat;if(!wl)two(c,t,seat*step(9.6,t));jS.w=max(jS.w,exp(-(c-.4)*(c-.4)*2.)*seat);
  float cx=abs(c-11.1),w=7.15-.045*(t-11.6),lo=26.2-.36*cx-(cx>5.8?0.:0.),d=max(max(cx-w,11.6-t),(t-lo)*.94);
  k+=.95*ln(d,.13);h+=.85*smoothstep(.06,-.10,d);k+=.22*smoothstep(1.0,0.,d)*step(0.,d);if(d<0.){float top=step(-d,1.7)*step(11.6-t,0.)*step(abs((11.6-t)-d),.001);st(d+.22,c+t,1.);st(d+.84,c+t+.1,step(11.6+.5,t));st(t-13.1,c,step(cx,w-.1));}
  tack(vec2(cx-w+.5,t-11.85),.34,.075);loops=min(abs(c),abs(c-15.8));}
 #ifdef PANEL
 {float pw=fr?6.2-1.5*smoothstep(78.,99.,t):5.4,e=a-pw,on=step(fr?11.3:6.6,t)*step(t,99.9);k+=.85*ln(e,.12)*on;h+=.30*smoothstep(-.05,.25,e)*smoothstep(1.4,.8,e)*on;jS.w=max(jS.w,(.35+.55*texture2D(tM,vec2(.3,t*.09)).r)*exp(-(abs(e)-.20)*(abs(e)-.20)*22.)*on);
  float row=floor((t-11.3)/6.15+.12),d=t-11.3-row*6.15,in2=step(-.2,row)*step(row,13.5)*step(e,0.);k+=.95*ln(d,.13)*in2;h+=.55*smoothstep(-.05,.10,d)*smoothstep(1.35,1.0,d)*in2;
  float tk=texture2D(tM,vec2(x*.115+row*.37,row*.19+.1)).r;jS.w=max(jS.w,(.55+.95*smoothstep(.35,.75,tk))*smoothstep(0.,.12,d)*smoothstep(1.25,.75,d)*in2*.95);
  if(!fr){float s1=(c-11.1)/6.6,yw=18.6+1.05*cos(6.2832*s1)*(1.-.6*s1*s1);float ip=step(abs(s1),1.02);st(t-yw,c*1.1,ip);st(t-yw-.92,c*1.1+.2,ip);h+=.2*smoothstep(.5,.0,abs(t-yw-.46))*ip;}}
 #endif
 // belt loops
 {float l=smoothstep(.64,.52,loops)*step(.12,t)*step(t,5.35);h=mix(h,h+1.1,l);k=mix(k,.75*ln(loops-.60,.10),step(loops,.68)*step(t,5.4)*step(.1,t));if(loops<.6&&t<5.35){jS.x=0.;jS.z*=1.;jS.w=.45;st(loops-.36,t,1.);tack(vec2(loops,t-.32),.5,.085);tack(vec2(loops,t-5.05),.5,.085);}}
 // plain leather patch, wearer's right
 if(!fr&&!wl){vec2 q=abs(vec2(c-10.4,t-2.65))-vec2(3.7,2.25);float d=max(q.x,q.y),m=smoothstep(.04,-.04,d);jS.y=m;jS.x*=1.-m;jS.w*=1.-m;h=mix(h,1.3,m);k=mix(k+.6*smoothstep(.35,0.,d)*step(0.,d),0.,m);k+=.45*ln(d+.32,.05)*m*dash(c+t);}
 return vec2(h,min(k,1.));}
// where the dye has worn away: 0 dark .. 1 pale
float worn(vec3 f){float c=f.x,t=f.y,a=abs(vCm.x),W=c+a,u=a/max(W,1.),n=texture2D(tM,vCm/vec2(19.,27.)).r-.5,n2=texture2D(tM,vCm.yx/vec2(41.,33.)+.37).r-.5,v=.17;
 if(f.z>0.){float m=smoothstep(.02,.48,u)*smoothstep(1.02,.52,u);v+=m*(.25*smoothstep(6.,38.,t)*smoothstep(80.,50.,t)+.13*exp(-pow((t-54.)/10.,2.))+.10*exp(-pow((t-33.)/9.,2.)));
  float wk=0.;for(int i=0;i<4;i++){float j=float(i),y=t-(12.2+j*3.1)-(c-9.)*(-.16-.05*j)-.5*sin(c*.45+j*2.);wk+=exp(-y*y*2.1)*(.9-.14*j);}
 #ifdef PANEL
 wk*=.35;
 #endif
 v+=.10*wk*1.25*smoothstep(1.5,5.,c)*smoothstep(1.5,7.5,a);v+=.07*exp(-pow((t-80.)/11.,2.))*m;}
 else{float m=smoothstep(.10,.40,u)*smoothstep(1.,.66,u);v+=m*(.36*exp(-pow((t-32.)/10.,2.))+.18*exp(-pow((t-18.)/7.,2.))+.17*exp(-pow((t-58.)/9.,2.))+.13*exp(-pow((t-76.)/10.,2.)));
  for(int i=0;i<3;i++){float j=float(i),y=t-(51.+j*4.4)-1.4*sin(c*.32+j*1.7);v+=.09*exp(-y*y*1.3)*m;}}
 v+=n*.07+n2*.07;v*=smoothstep(102.5,96.,t)*.12+.88;
 #ifdef PANEL
 v=.06+max(v-.19,-.03)*1.15*smoothstep(4.6,9.,a);
 #endif
 return v;}
#elif defined(GURKHA)
vec2 tailor(vec3 f){float h=0.,k=0.;float c=f.x,t=f.y,x=vCm.x,a=abs(x);bool fr=abs(vX)>3.?x*vX<0.:f.z>0.,wl=fr?x<0.:x>0.;
 float e=fr?(wl?6.15:6.4)-1.0*pow(min(c/21.,1.),1.6):5.2,un=step(e,t);
 k+=.95*ln(t-e,.11);h+=.8*smoothstep(e+.10,e-.12,t);k+=.28*smoothstep(e+.7,e,t)*un;h-=.32*sew(t-e+.30,c);k+=.6*ln(a,.10)*un;
 // the front wraps over and narrows into a strap that runs through the buckle
 {float up=fr?1.9*smoothstep(7.5,.5,a):1.9,lo=fr?mix(e+.4,4.3,smoothstep(7.,.5,a)):4.3,d=max(up-t,t-lo);if(!fr)d=max(d,a-9.8+.35*abs(t-3.1));float on=fr?smoothstep(7.5,6.,a)*step(t,e):1.;
  h+=1.3*smoothstep(.07,-.12,d)*on;k=max(k,.85*ln(d,.12)*on);k+=.38*smoothstep(.55,0.,d)*step(0.,d)*on;h-=.32*sew(d+.24,a)*on;if(!fr)k+=.35*smoothstep(1.3,.0,abs(a-3.6)-1.2)*step(abs(a-3.6),2.)*step(d,0.);}
 if(fr){
  float fd=1.;
  if(!wl){float q=abs(c-9.9);fd=max(max(q-(3.95-.13*(t-6.)),t-9.9),(q+(t-9.9)*1.15-2.5)*.66);}
  float out_=un*step(0.,fd);
  k+=out_*(1.*ln(vL.x+.12,.22)*(1.-smoothstep(9.,24.,t))+1.*ln(vL.y+.12,.22)*(1.-smoothstep(8.,20.,t))+.45*exp(-max(vL.x+.1,0.)*1.6)*step(-.1,vL.x)*(1.-smoothstep(7.,18.,t))+.4*exp(-max(vL.y+.1,0.)*1.6)*step(-.1,vL.y)*(1.-smoothstep(7.,16.,t)));
  k+=.9*ln(c,.10)*un*step(t,26.);h+=.4*smoothstep(.0,.10,c)*smoothstep(3.6,3.3,c)*un*step(t,20.)*(wl?1.:0.);
  if(!wl){h+=1.3*smoothstep(.06,-.12,fd)*un;k=max(k,.85*ln(fd,.11)*un);k+=.45*smoothstep(.6,0.,fd)*step(0.,fd)*un;h-=.32*sew(fd+.26,c+t)*un;
   vec2 q=vec2(c-9.9,t-8.05);float l=length(q),m=smoothstep(.80,.74,l);h+=m*(1.3-.7*smoothstep(.50,.42,l));k=mix(k,.38+.5*ln(l-.46,.09),m);k+=.45*smoothstep(1.0,.78,l)*step(.78,l);q=abs(q);k=max(k,smoothstep(.11,.07,length(q-.15)));}
  float p=c-(18.4+(t-5.4)*.40);if(t<22.){k+=.95*ln(p,.12)*un;h+=.5*smoothstep(.5,-.1,p)*step(-1.4,p)*un;h-=.32*sew(p+.6,t)*un;}}
 else{k+=.85*ln(c,.10)*un*step(t,30.);k+=.65*ln(c-11.2,.09)*un*step(t,10.3);
  vec2 q=abs(vec2(c-11.2,t-10.95))-vec2(6.3,.62);float d=max(q.x,q.y);h+=.8*smoothstep(.06,-.10,d);k+=.95*ln(d,.11);k+=.35*smoothstep(.5,0.,t-11.57)*step(11.57,t)*step(q.x,0.);k+=.5*ln(t-10.38,.10)*step(q.x,0.);}
 k+=.5*ln(t-98.3,.10);h-=.3*sew(t-98.3,c);return vec2(h,min(k,1.));}
#elif defined(SAND)
float fB=0.;
float btn(vec2 q,float R){float l=length(q);fB=max(fB,smoothstep(R,R-.05,l));q=abs(q);return smoothstep(R,R-.05,l)*(1.4-.6*smoothstep(R*.62,R*.5,l))-1.2*smoothstep(.10,.06,length(q-.13*R/.7));}
vec2 tailor(vec3 f){fB=0.;float h=0.,k=0.;float c=f.x,t=f.y,x=vCm.x,a=abs(x),un=step(3.9,t);bool fr=abs(vX)>3.?x*vX<0.:f.z>0.,wl=fr?x<0.:x>0.;
 k+=.9*ln(t-3.9,.10);h+=.6*smoothstep(4.05,3.75,t);k+=.20*smoothstep(4.6,3.9,t)*un;k+=.85*ln(a,.10)*un;h+=.35*smoothstep(.5,0.,a)*un;k+=.5*ln(c,.10)*step(31.,t);
 float el=fr?smoothstep(3.1,2.7,a):1.,L=fr?min(abs(c-10.),abs(c-17.)):min(abs(c-8.2),abs(a-1.2));
 h-=.30*sew(t-3.3,c)*step(t,3.9);h-=.30*sew(t-.55,c);h-=.25*sew(t-4.25,c)*(1.-el);
 {float w=c*5.4+1.3*sin(c*1.7)+.7*sin(t*1.9+c*2.3),g=el*(step(t,3.9)+.55*un*exp(-(t-3.9)*.42));h+=.75*sin(w)*g;k+=.20*smoothstep(-.2,-1.,sin(w))*g;}   // elastic
 if(fr){
  k+=un*(.95*ln(vL.x+.10,.18)*(1.-smoothstep(8.,24.,t))+.95*ln(vL.y+.10,.18)*(1.-smoothstep(7.,20.,t))+.40*exp(-max(vL.x+.1,0.)*1.7)*step(-.1,vL.x)*(1.-smoothstep(6.,17.,t))+.36*exp(-max(vL.y+.1,0.)*1.7)*step(-.1,vL.y)*(1.-smoothstep(6.,15.,t)));
  float fly=step(t,19.5);k+=.95*ln(c,.10)*un*step(t,31.);k+=.35*smoothstep(.55,0.,c)*(wl?0.:1.)*fly;float e=t<14.5?3.6:3.6*sqrt(max(0.,1.-pow((t-14.5)/4.6,2.)));if(wl){e+=.12*(t-4.)*smoothstep(18.8,14.,t);h-=.32*sew(c-e,t)*un*step(t,19.1);k+=.5*ln(t-18.4,.10)*step(c,1.);}
  float p=a-6.*(20.4-t)/16.5,on=un*step(t,20.4);k+=.95*ln(p,.12)*on;k+=.45*smoothstep(-1.1,0.,p)*step(p,0.)*on;h+=.9*smoothstep(-.06,.10,p)*on*smoothstep(20.6,18.,t);h-=.32*(sew(p-.35,t)+sew(p-.95,t))*on;
  if(t<3.9){k+=.85*ln(c-.1,.09);h+=.5*step(c,.1);}
  if(!wl&&t<4.05){float d=max(abs(t-2.05)-1.0,(c-15.4)+max(0.,abs(t-2.05)-.05)*1.0);h+=1.2*smoothstep(.06,-.10,d)*step(.1,c);k=max(k*step(0.,d),.95*ln(d,.11));k+=.38*smoothstep(.45,0.,d)*step(0.,d);
   if(d<0.)h-=.30*(sew(d+.24,c)+sew(abs(t-2.05)-.36,c)*step(c,13.));
   h+=btn(vec2(c-13.7,t-2.05),.62);k+=.5*ln(length(vec2(c-13.7,t-2.05))-.66,.08);if(c>16.5){h+=btn(vec2(c-18.4,t-2.05),.62);k+=.5*ln(length(vec2(c-18.4,t-2.05))-.66,.08);}
   float kp=abs(c-12.1),q=smoothstep(.42,.32,kp)*smoothstep(1.75,1.65,abs(t-2.05));h=mix(h,1.9,q);k=mix(k,.7*max(ln(kp-.38,.09),ln(abs(t-2.05)-1.7,.09)),step(kp,.46)*step(abs(t-2.05),1.8));}
 }else{
  k+=.8*ln(c,.10)*un*step(t,31.);h+=.3*smoothstep(.5,0.,c)*un;
  float y=t-11.2-.10*(c-14.);vec2 q=abs(vec2(c-14.,y))-vec2(6.1,.62);float d=max(q.x,q.y);h+=.8*smoothstep(.06,-.10,d);k+=.75*ln(d,.10);k+=(.95*ln(y+.02,.13)+.35*smoothstep(.45,0.,y)*step(0.,y))*step(q.x,-.1);k+=.3*smoothstep(.45,0.,d)*step(0.,y)*step(0.,d);h-=.25*sew(d-.22,c+t)*step(0.,d);}
 float l=smoothstep(.62,.50,L)*step(.10,t)*step(t,5.7);h=mix(h,h+1.4,l);if(L<.85&&t<5.85&&t>.05){k=mix(k,.8*max(ln(L-.58,.10),ln(t-5.75,.10)),step(L,.66));fB*=step(.62,L);h-=.25*sew(L-.36,t);h-=.5*step(L,.5)*max(ln(t-.42,.08),ln(t-5.4,.08));}
 k+=.45*ln(t-98.,.10);h-=.3*sew(t-98.,c);return vec2(h,min(k,1.));}
#elif defined(PLEAT)
float fold(float d,float w){return d<0.?smoothstep(-.10,0.,d):1.-smoothstep(0.,w,d);}   // sharp on one side, soft on the other
vec2 tailor(vec3 f){float h=0.,k=0.;float c=f.x,t=f.y;
 k+=ln(t-3.9,.10);h+=.5*smoothstep(4.05,3.75,t);h-=.35*sew(t-3.6,c);h-=.35*sew(t-1.95,c)*step(f.z,0.);
 if(f.z>0.){
  k+=step(3.9,t)*(.8*ln(vL.x+.10,.17)*(1.-smoothstep(6.,17.,t))+.8*ln(vL.y+.10,.17)*(1.-smoothstep(5.,13.,t)));
  if(t>3.9&&t<19.)k+=.8*ln(c,.09);float fx=t<13.?3.3:3.3*sqrt(max(0.,1.-pow((t-13.)/4.,2.)));if(t>3.9&&t<17.)h-=.45*step(0.,vCm.x)*sew(c-fx,t);
  float p=c-(15.2+(t-3.9)*.50);if(t>3.9&&t<20.){k+=ln(p,.12);h+=.45*smoothstep(.5,-.1,p)*step(-1.4,p);h-=.4*sew(p+.7,t);}
  if(t<3.9){float w=c-10.6,b=smoothstep(1.05,.95,abs(t-2.1))*step(0.,w)*step(w,7.)*step(abs(t-2.1),w*1.1);h+=.7*b;k+=.6*ln(abs(t-2.1)-1.0,.08)*step(1.,w)*step(w,7.);float q=length(vec2(c-12.4,t-2.1));h+=.9*smoothstep(.62,.5,q);k+=1.*smoothstep(.62,.56,q);}
  float cc=c-.45*max(0.,t-3.9),s=max(strap(cc,t,8.0),strap(cc,t,18.6));h+=1.1*s;float se=min(abs(cc-8.),abs(cc-18.6));k=mix(k,.7*ln(se-.56,.10),step(se,.62)*step(t,5.9));}
 else{k+=.8*ln(c,.09)*step(3.9,t)*step(t,24.);if(t<3.9){h+=.55*sin(c*6.3+sin(t*1.7+c))*smoothstep(3.,5.,c);}
  if(abs(t-11.)<.6&&c>5.&&c<17.5)k+=.9*(ln(t-10.5,.09)+ln(t-11.5,.09)+ln(t-11.0,.08));float s=max(strap(c,t,3.4),strap(c,t,16.5));h+=1.1*s;}
 k+=.5*ln(t-98.3,.10);h-=.3*sew(t-98.3,c);return vec2(h,min(k,1.));}
#elif defined(FLARE)
float fB=0.;                                                          // horn button
float btn(vec2 q,float R){float l=length(q);fB=max(fB,smoothstep(R,R-.05,l));q=abs(q);return smoothstep(R,R-.05,l)*(1.4-.6*smoothstep(R*.62,R*.5,l))-1.2*smoothstep(.10,.06,length(q-.13*R/.7));}
vec2 tailor(vec3 f){fB=0.;float h=0.,k=0.;float c=f.x,t=f.y,x=vCm.x,a=abs(x),un=step(3.9,t);bool fr=abs(vX)>3.?x*vX<0.:f.z>0.,wl=fr?x<0.:x>0.;
 k+=ln(t-3.9,.11);h+=.7*smoothstep(4.05,3.75,t);k+=.24*smoothstep(4.6,3.9,t)*un;h-=.25*sew(t-4.02,c)*un;
 k+=.8*ln(a,.10)*un;h+=.35*smoothstep(.5,0.,a)*un;k+=.5*ln(c,.10)*step(31.,t);
 float u=a/max(a+c,1.),cr=(u-(fr?.5:.5))*(a+c);h+=.55*exp(-abs(cr)*2.6)*smoothstep(fr?14.:30.,fr?26.:44.,t)*(1.-smoothstep(96.,101.,t));k-=.05*exp(-cr*cr*30.)*smoothstep(26.,44.,t);
 float L=fr?min(abs(c-9.6),abs(a-1.6)):min(abs(c-3.3),abs(a-3.5));
 if(fr){
  float fly=step(t,19.5);k+=.95*ln(c,.10)*un*step(t,31.);k+=.35*smoothstep(.55,0.,c)*(wl?0.:1.)*un*fly;float e=t<14.5?3.4:3.4*sqrt(max(0.,1.-pow((t-14.5)/4.6,2.)));if(wl)h-=.32*sew(c-e,t)*un*step(t,19.1);
  float p=a-5.4*(19.6-t)/15.7,on=un*step(t,19.6);k+=.95*ln(p,.12)*on;k+=.5*smoothstep(-1.1,0.,p)*step(p,0.)*on;h+=.9*smoothstep(-.06,.10,p)*on*smoothstep(19.8,17.,t);h+=.4*smoothstep(.40,.34,abs(p))*smoothstep(.13,.07,min(abs(t-4.9),abs(t-19.4)))*sin(p*22.);
  #ifdef PLAINBAND
  if(t<3.9){k+=.8*ln(c-.12,.09);h+=.5*step(wl?-1.:.12,wl?1.:-c);}
  #else
  if(!wl){float d=max(c-7.3+.9*max(0.,abs(t-2.)-.55),t-3.95);if(t<4.05){h+=1.1*smoothstep(.06,-.10,d);k=max(k*step(0.,d),.95*ln(d,.11));k+=.4*smoothstep(.45,0.,d)*step(0.,d);h+=.5*smoothstep(.11,.05,abs(t-2.))*step(c,4.9)*step(3.0,c);h+=btn(vec2(c-6.0,t-2.),.72);k+=.5*ln(length(vec2(c-6.0,t-2.))-.74,.08);}}
  #endif
 }else{
  k+=.9*ln(c,.10)*un*step(t,31.);k+=.7*ln(c-11.,.085)*un*step(t,10.6);
  float ar=.022*(c-11.)*(c-11.)*.6,y=t-11.1-ar;vec2 q=abs(vec2(c-11.,y))-vec2(6.4,.66);float d=max(q.x,q.y);h+=.8*smoothstep(.06,-.10,d);k+=.9*ln(d,.10);k+=(.95*ln(y+.02,.13)+.35*smoothstep(.45,0.,y)*step(0.,y))*step(q.x,-.1);k+=.3*smoothstep(.45,0.,d)*step(0.,y)*step(0.,d);
  if(d>0.){h+=btn(vec2(c-11.,t-12.75),.78);k+=.55*ln(length(vec2(c-11.,t-12.75))-.82,.10);k+=.6*ln(c-11.,.10)*step(13.5,t)*step(t,14.5);}}
 float l=smoothstep(.60,.48,L)*step(.10,t)*step(t,5.0);h=mix(h,h+1.2,l);if(L<.8&&t<5.15&&t>.05){k=mix(k,.8*max(ln(L-.56,.10),ln(t-5.05,.10)),step(L,.64));fB*=step(.6,L);h-=.25*sew(L-.34,t);h-=.5*step(L,.5)*max(ln(t-.42,.08),ln(t-4.7,.08));}
 k+=.38*ln(t-98.0,.10);h-=.3*sew(t-98.0,c);return vec2(h,min(k,1.));}
#else
vec2 tailor(vec3 f){float h=0.,k=0.;float c=f.x,t=f.y;                     // height, dark
 k+=ln(t-3.9,.10);h+=.5*smoothstep(4.05,3.75,t);h-=.5*sew(t-3.55,c);h-=.5*sew(t-.45,c);
 float s=f.z>0.?max(strap(c,t,8.4),strap(c,t,19.)):max(strap(c,t,3.4),strap(c,t,16.5));h+=1.1*s;float se=f.z>0.?min(abs(c-8.4),abs(c-19.)):min(abs(c-3.4),abs(c-16.5));k=mix(k,.7*ln(se-.56,.10),step(se,.62)*step(t,5.9));k+=.5*ln(t-98.3,.10);h-=.3*sew(t-98.3,c);
 if(f.z>0.){if(t<3.9){k+=.7*ln(c,.08);float q=length(vec2(c-.9,t-2.))+9.*step(0.,vCm.x);h+=1.2*smoothstep(.85,.72,q);k=mix(k,.75-.25*step(.6,q),step(q,.84));k=mix(k,1.,step(min(length(vec2(c-.72,t-1.82)),length(vec2(c-1.08,t-2.18))),.1)*step(vCm.x,0.));}
  if(t>3.9&&t<19.)k+=.8*ln(c,.09);float fx=t<13.?3.3:3.3*sqrt(max(0.,1.-pow((t-13.)/4.,2.)));if(t>3.9&&t<17.)h-=.6*step(0.,vCm.x)*sew(c-fx,t);
  float p=c-(15.2+(t-3.9)*.50);if(t>3.9&&t<20.){k+=ln(p,.12);h+=.45*smoothstep(.5,-.1,p)*step(-1.4,p);h-=.5*sew(p+.7,t);}}
 else{k+=.8*ln(c,.09)*step(3.9,t)*step(t,22.);if(abs(t-10.5)<.6&&c>5.&&c<17.5)k+=.9*(ln(t-10.0,.09)+ln(t-11.0,.09)+ln(t-10.5,.08));}
 return vec2(h,min(k,1.));}
#endif
#endif`).replace('#include <map_fragment>', `
#ifdef SHIRT
if(vH>.5||vT>.5&&vY<${WAIST})discard;
vec4 dd=texture2D(tD,vD);
#else
vec4 dd=vec4(.5,0.,0.,1.);
#endif
#ifdef PANTS
dd.g=tailor(vF).y*.75;
#ifdef JEAN
dd.g=dd.g*.95;
#endif
#endif
#ifdef CORD
float cu=step(vD.y,.1600),rv=step(.7440,vD.x)*step(vD.y,.2835)*(1.-cu);vec2 cq=mix(vCm,vCm.yx,cu);
float wv=mix(texture2D(tA,cq/${o.weave}).r*2.,1.04,rv*.85),mc=
#elif defined(TURN)
vec2 cq=vF.y<3.9?vCm.yx:vCm;float wv=texture2D(tA,cq/${o.weave}).r*2.,mc=
#else
float wv=texture2D(tA,vCm/${o.weave}).r*2.,mc=
#endif
texture2D(tM,vCm/28.).r-.5;
#ifdef KNIT
float fk=flatKnit();
#ifdef MEL
{vec2 q=vCm/6.4+vec2(vK.x,vK.x*1.7);float y1=texture2D(tA,q).b,y2=texture2D(tA,q*vec2(.83,.79)+vec2(.31,.57)).b,big=texture2D(tM,vCm/vec2(33.,21.)).r-.5;
 float b=clamp(mix(y1,y2,.38)*1.12-.06+big*.10,0.,1.);wv=texture2D(tA,q).r*2.;diffuseColor.rgb*=mix(${lin('#282123')},${lin('#644a39')},b)*ribs().z;}
#else
{float row=.3158,v0=vK.x,v1=(floor(v0/row)+.5)*row;v1=mix(v0,v1,.55)+mc*1.1+(wv-1.)*.16;vec3 st=texture2D(tS,vec2(v1/72.,1.-(vK.y+.5)/4.)).rgb;
 st*=1.+.10*(texture2D(tM,vCm/vec2(9.,31.)).r-.5);diffuseColor.rgb*=mix(st,vec3(.62,.54,.385),fk);wv=mix(wv,mix(1.,texture2D(tA,vCm/vec2(3.6,2.6)).r*2.,.45),fk);}
#endif
#endif
#ifdef SHELL
if(fk>.5||texture2D(tA,vCm/9.7+vec2(.37,.11)*floor(uH*7.)).g<.30+.62*uH)discard;wv=1.12;
#endif
diffuseColor.rgb*=mix(1.,wv,${o.tone})*(1.+mc*${o.slub})*(1.-${o.seam || '.72'}*dd.g);
#if defined(FLARE)||defined(SAND)
diffuseColor.rgb=mix(diffuseColor.rgb,${lin(o.button || '#888888')}*(1.-.5*dd.g),fB);
#endif
#ifdef JEAN
{vec4 w=jS;float y=texture2D(tA,vCm/5.12).r,g=texture2D(tA,vCm/vec2(17.3,23.9)+.31).g-.5,f=clamp(worn(vF)+w.w*(1.-.8*w.x)*(.12+.42*(texture2D(tA,vCm/vec2(2.9,3.7)).g-.5)),0.,1.);float v=clamp(f+(y-.5)*.62+g*.02,0.,1.);
 #ifdef PANEL
 vec3 dk=${lin('#0c111b')},md=${lin('#232c3b')},pl_=${lin('#a3a6a9')},th_=${lin('#a08d62')},le=${lin('#735334')},me=vec3(.30,.30,.31);
 #else
 vec3 dk=${lin('#0b1a38')},md=${lin('#22497a')},pl_=${lin('#9ab6cf')},th_=${lin('#cf8d25')},le=${lin('#7c3d20')},me=vec3(.012);
 #endif
 vec3 j=mix(mix(dk,md,smoothstep(0.,.40,v)),pl_,.92*pow(smoothstep(.16,1.06,v),1.55));
 j=mix(j,th_*(.72+.5*texture2D(tA,vCm/1.3).r),w.x);j=mix(j,le*(.82+.5*texture2D(tM,vCm/9.).r),w.y);j=mix(j,me,w.z);diffuseColor.rgb=j*(1.-.72*dd.g*(1.-w.x));}
#endif
#ifdef WASH
{float y=texture2D(tA,vCm/5.12).r-.5,a=texture2D(tA,vCm/vec2(9.3,41.9)+.31).r-.5,c=texture2D(tA,vCm/vec2(2.3,2.9)).g-.5,e=smoothstep(.03,.14,abs(dd.r-.5)),v=clamp(.37+y*.95+a*.34+mc*.30+e*(.24+.9*c)-.16*dd.g,0.,1.);
 vec3 j=mix(mix(${lin('#0f203c')},${lin('#2c5079')},smoothstep(0.,.42,v)),${lin('#a5bccd')},.95*pow(smoothstep(.22,1.06,v),1.5));diffuseColor.rgb=mix(j*(1.-.55*dd.g),${lin('#a8743f')},smoothstep(.25,.7,dd.b));}
#endif
#ifdef PRINT
diffuseColor.rgb*=texture2D(tS,pr(vCm)).rgb;
#endif
#ifdef PATCH
{vec2 fl=vCm/vec2(9.5,3.1);float f1=smoothstep(.70,.86,texture2D(tM,fl).r)+.8*smoothstep(.72,.88,texture2D(tM,fl.yx*1.31+.37).r);diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(.70,.56,.40),clamp(f1,0.,1.)*.75);
 vec2 q=pq();vec3 t=thr(q);diffuseColor.rgb=mix(diffuseColor.rgb,texture2D(tS,vec2(q.x,1.-clamp(q.y,.003,.997)*.5)).rgb,t.r);}
#endif
#ifdef CORD
diffuseColor.rgb*=1.+.16*rv;diffuseColor.rgb=mix(diffuseColor.rgb,${lin('#efe7df')},smoothstep(.25,.7,dd.b));
#endif
#ifdef PUFF
vec4 ql=quilting();diffuseColor.rgb*=(1.-ql.x)*(1.+(texture2D(tN,vec2(vQ.x/36.,vQ.y/4.)).b-.5)*.9);diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.0075)*(1.+2.4*ql.w),ql.z);
#endif
if(!gl_FrontFacing)diffuseColor.rgb*=.8;`).replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
#ifdef JEAN
roughnessFactor=mix(mix(roughnessFactor,.55,jS.y),.30,jS.z);
#endif
#ifdef PUFF
{vec4 q=quilting();roughnessFactor=mix(roughnessFactor+.35*q.x,.85-.4*q.w,q.z);}
#endif`).replace('#include <normal_fragment_maps>', `
{vec3 q0=dFdx(-vViewPosition),q1=dFdy(-vViewPosition);vec2 s0=dFdx(vCm),s1=dFdy(vCm);
vec3 N=normal,a=cross(q1,N),b=cross(N,q0);vec3 Tt=a*s0.x+b*s1.x,Bt=a*s0.y+b*s1.y;float dt=max(dot(Tt,Tt),dot(Bt,Bt)),k=dt==0.?0.:inversesqrt(dt);Tt*=k;Bt*=k;
#ifdef CORD
vec2 g=(texture2D(tN,cq/${o.weave}).xy*2.-1.)*${o.bump}*(1.-.88*rv);g=mix(g,g.yx,cu);
#elif defined(TURN)
vec2 g=(texture2D(tN,cq/${o.weave}).xy*2.-1.)*${o.bump};if(vF.y<3.9)g=g.yx;
#else
vec2 g=(texture2D(tN,vCm/${o.weave}).xy*2.-1.)*${o.bump};
#endif
#ifdef JEAN
g*=1.-max(jS.y*.8,jS.z);
#endif
#ifdef KNIT
#ifdef MEL
g+=ribs().xy;
#else
g=mix(g,(texture2D(tN,vCm/vec2(3.6,2.6)).xy*2.-1.)*.28,flatKnit());
#endif
#endif
float e=.12;vec2 c0=vCm/${o.crease};float h=texture2D(tC,c0).r;g-=vec2(texture2D(tC,c0+vec2(e,0.)/${o.crease}).r-h,texture2D(tC,c0+vec2(0.,e)/${o.crease}).r-h)*${o.crumple};
#ifdef PUFF
{float in_=1.-quilting().z;g=(texture2D(tN,vec2(vQ.x/36.,vQ.y/4.)).rg*2.-1.)*vec2(3.1,2.2)*in_;}
#endif
#if defined(SHIRT)&&!defined(PUFF)
{vec2 px=vec2(1.6/${SW}.,1.6/${SH}.);float r=texture2D(tD,vD).r;vec2 gd=vec2(texture2D(tD,vD+vec2(px.x,0.)).r-texture2D(tD,vD-vec2(px.x,0.)).r,-(texture2D(tD,vD+vec2(0.,px.y)).r-texture2D(tD,vD-vec2(0.,px.y)).r));g-=gd*${o.relief || '1.5'};}
#endif
#ifdef FOLDS
g+=(texture2D(tF,vW).xy*255.-128.)/127.*uF*${(+o.folds || 1).toFixed(2)};
#endif
#ifdef MOTIF
{vec2 e=vec2(.07,0.);vec3 w=vec3(-.5,.9,-.4);g-=vec2(dot(texture2D(tS,pr(vCm+e)).rgb-texture2D(tS,pr(vCm-e)).rgb,w),dot(texture2D(tS,pr(vCm+e.yx)).rgb-texture2D(tS,pr(vCm-e.yx)).rgb,w))*-.7;}
#endif
#ifdef PATCH
{vec2 q=pq(),e=vec2(1./900.,1./1000.);float m=thr(q).r;g*=1.-.8*m;g-=vec2(thr(q+vec2(e.x,0.)).g-thr(q-vec2(e.x,0.)).g,thr(q+vec2(0.,e.y)).g-thr(q-vec2(0.,e.y)).g)*vec2(1.,-1.)*3.6;}
#endif
#ifdef PANTS
{float h0=tailor(vF).x*.05;vec3 dx=dFdx(-vViewPosition),dy=dFdy(-vViewPosition);vec3 r1=cross(dy,N),r2=cross(N,dx);float det=dot(dx,r1);vec3 gg=sign(det)*(dFdx(h0)*r1+dFdy(h0)*r2)*${o.pleat ? '.020' : '.012'};N=normalize(abs(det)*N-gg);}
#endif
normal=normalize(N+(Tt*g.x+Bt*g.y)*faceDirection);}`);
  };
  return m;
}

// ---------- start
const canvas = $('c');
const lin = h => { const c = new THREE.Color(h); return `vec3(${c.r.toFixed(5)},${c.g.toFixed(5)},${c.b.toFixed(5)})`; };
const TOPS = {
  linen: { name: 'Green linen shirt', note: 'Breathable, chest pocket', short: 'Green linen', file: 'shirt', disc: '#303a27', thread: '#5a6b48', cloth: { color: '#354027', rough: .92, sheen: .22, sheenColor: '#6f7a5e', weave: '12.', tone: '1.3', slub: '.22', bump: '.42', crease: '34.', crumple: '1.1', shirt: 1, sheet: 'linen', folds: 1 }, tex: ['linen_a', 'linen_n'], own: 'linen' },
  navy: { name: 'Navy oxford shirt', note: 'Button-down, chest pocket', short: 'Navy oxford', file: 'shirt', disc: '#10141f', thread: '#27314a', cloth: { color: '#1b2231', rough: .8, sheen: .3, sheenColor: '#46526e', weave: '3.2', tone: '.5', slub: '.16', bump: '.34', crease: '40.', crumple: '.75', shirt: 1, sheet: 'linen', folds: .8 }, tex: ['ox_a', 'ox_n'], own: 'linen' },
  cream: { name: 'Cream safar shirt', note: 'Linen blend, embroidered pocket', short: 'Cream safar', file: 'shirt', disc: '#e4dccb', thread: '#d3c9b4', cloth: { color: '#d9d0bc', seam: '.36', relief: '1.0', rough: .88, sheen: .22, sheenColor: '#f1ebdf', weave: '3.5', tone: '.42', slub: '.20', bump: '.40', crease: '36.', crumple: '1.2', shirt: 1, sheet: 'linen', folds: 1, patch: 1 }, tex: ['weave_a', 'weave_n'], own: 'linen', extra: 'safar' },
  camel: { name: 'Camel corduroy shirt', note: 'Fine cord, white stitching', short: 'Camel cord', file: 'shirt', disc: '#a27555', thread: '#7f5a40', cloth: { color: '#917059', seam: '.55', relief: '1.2', rough: .93, sheen: .4, sheenColor: '#cfa483', weave: '4.11', tone: '.9', slub: '.16', bump: '.62', crease: '40.', crumple: '.8', shirt: 1, sheet: 'linen', folds: .7, cord: 1 }, tex: ['cord_a', 'cord_n'], own: 'linen' },
  check: { name: 'Green check shirt', note: 'Soft flannel, mustard and black', short: 'Green check', file: 'shirt', disc: '#4c3b30', thread: '#a08258', cloth: { color: '#d3d1c6', seam: '.6', relief: '1.1', rough: .93, sheen: .3, sheenColor: '#8a8250', weave: '4.', tone: '.25', slub: '.10', bump: '.34', crease: '38.', crumple: '.85', shirt: 1, sheet: 'linen', folds: .8, print: [7, 7] }, tex: ['twill_a', 'twill_n'], own: 'linen', extra: 'check' },
  sky: { name: 'Light blue oxford shirt', note: 'Button-down collar, chest pocket', short: 'Blue oxford', file: 'shirt', points: 1, disc: '#eceff2', thread: '#f4f6f8', cloth: { color: '#b1c5e6', seam: '.34', relief: '1.2', rough: .86, sheen: .25, sheenColor: '#e6eefb', weave: '3.2', tone: '.6', slub: '.08', bump: '.34', crease: '40.', crumple: '.8', shirt: 1, sheet: 'linen', folds: .8 }, tex: ['ox_a', 'ox_n'], own: 'linen' },
  denim: { name: 'Blue denim shirt', note: 'Oversized, faded, orange stitching', short: 'Denim shirt', file: 'denim', big: 1, points: 1, disc: '#e9e8e2', thread: '#f2f0ea', cloth: { color: '#fffffd', seam: '.5', relief: '1.5', rough: .88, sheen: .14, sheenColor: '#7f9dbd', weave: '5.12', tone: '0.', slub: '0.', bump: '.42', crease: '40.', crumple: '.85', shirt: 1, sheet: 'denim', wash: 1 }, tex: ['denim_a', 'denim_n'] },
  polo: { name: 'Striped knit polo', note: 'Cream and brown, three buttons', short: 'Striped polo', file: 'polo', disc: '#cfc3a2', thread: '#b5a883', cloth: { color: '#ffffff', rough: .95, sheen: .5, sheenColor: '#b8ab93', weave: '12.', tone: '.9', slub: '.12', bump: '.95', crease: '60.', crumple: '.35', shirt: 1, knit: 1, sheet: 'polo', relief: '2.4' }, tex: ['knit_a', 'knit_n'] },
  brown: { name: 'Brown knit polo sweater', note: 'Fine knit, long sleeves', short: 'Brown sweater', file: 'brown', long: 1, disc: '#3b281e', thread: '#2a1d17', wear: { open: [1, 0], down: [true, true] }, cloth: { color: '#ffffff', rough: .9, sheen: .38, sheenColor: '#7d6350', weave: '6.4', tone: '.85', slub: '.10', bump: '.55', crease: '64.', crumple: '.32', shirt: 1, knit: 1, mel: 1, sheet: 'brown', relief: '1.7' }, tex: ['mel_a', 'mel_n'] },
  tee: { name: 'White t-shirt', note: 'Plain cotton, crew neck', short: 'White tee', file: 'tee', plain: 1, disc: '#eee', thread: '#eee', wear: { open: [], down: [true, true] }, cloth: { color: '#dcdfe4', seam: '.34', relief: '1.3', rough: .92, sheen: .3, sheenColor: '#ffffff', weave: '3.', tone: '.6', slub: '.03', bump: '.32', crease: '46.', crumple: '.55', shirt: 1, sheet: 'tee' }, tex: ['jersey_a', 'jersey_n'] },
  puffer: { name: 'Black puffer jacket', note: 'Light quilted, hood, full zip', short: 'Puffer jacket', file: 'puffer', long: 1, last: 1, zip: 1, disc: '#111', thread: '#111', wear: { open: Array(12).fill(1), down: [true, true] }, cloth: { color: '#141314', rough: .52, sheen: .3, sheenColor: '#6a6668', weave: '3.', tone: '0.', slub: '.05', bump: '0.', crease: '50.', crumple: '0.', shirt: 1, puff: 1 }, tex: ['puff_n', 'puff_n'] },
  jacket: { name: 'Patterned woven jacket', note: 'Cropped, red and blue diamonds', short: 'Woven jacket', file: 'jacket', last: 1, disc: '#e6d9bd', thread: '#cdbb98', wear: { open: Array(6).fill(1), down: [true, true] }, cloth: { color: '#e9eef0', seam: '.55', relief: '1.9', rough: .92, sheen: .28, sheenColor: '#efe2c8', weave: '7.4', tone: '1.', slub: '.10', bump: '.62', crease: '56.', crumple: '.4', shirt: 1, sheet: 'jacket', print: [37.1, 44.3], motif: 1 }, tex: ['basket_a', 'basket_n'], extra: 'kilim' } };
const ART = { tee: 'Cotton', check: 'Flannel', sky: 'Morning', denim: 'Indigo', jacket: 'Kilim', cream: 'Safar', camel: 'Camel', linen: 'Linen', navy: 'Oxford', polo: 'Stripes', brown: 'Cocoa', puffer: 'Winter' };      // the big quiet word on the wall
// quilting: for a point of a pattern piece, where it is in its down channel (whole numbers are stitch lines), how far from a panel seam and from the zip
function quilt(p, u, v, L) {
  const a = Math.abs(u), C = 6.05, side = 1e3;
  if (p < 3) { const row = (v - 66) / C + 40; if (p === 2) return [u, row, 30.4 - a, side]; const c = 15.2 - 8.2 * Math.min(1, a / 11.5) ** 1.6; return v < c && a < 11.5 ? [u, 20.5 + (v - 9) / 40, c - v, a] : [u, row - .42 * Math.max(0, 1 - a / 18) ** 1.5 * Math.max(0, 1 - (v - 14) / 34), a < 13 ? v - c : 30.2 - a, a]; }
  if (p < 5) return v > 60 ? [u + 9, 40.03 + (v - 60) / 60, v - 60, side] : [u + 9, (v - 60) / 5.5 + 40, side, side];
  if (p === 7) return [u + 5, 20.5 + (v + 3) / 40, Math.min(-v, v + 5.6) + .02, L.mid - a];
  const top = 4.4; if (v < top) return [u, 20.5 + (v - 2) / 40, top - v, L.mid - a];
  return a < 7 ? [u, 10 + (v - top) / 4.6, Math.min(v - top, 7 - a), side] : [v, 10.5 + (a - 7) / 4.4, Math.min(v - top, a - 7), side];
}
const loft = ([, row, seam, zip]) => { const f = Math.abs(row - Math.round(row)) * 6, e = (d, w) => { const t = Math.min(1, Math.max(0, d) / w); return 1 - (1 - t) ** 2.4; }; return e(f, 3) * e(seam, 3) * e(zip - .75, 1.6); };
const TROUSERS = {
  graphite: { name: 'Graphite pleated pants', note: 'Wide leg, fine check', short: 'Graphite', cloth: { color: '#434546', rough: .88, sheen: .22, sheenColor: '#6a6c6e', weave: '11.2', tone: '1.', slub: '.14', bump: '.22', crease: '52.', crumple: '.4', pants: 1, pleat: 1 }, tex: ['glen_a', 'glen_n'] },
  jeans: { name: 'Blue bootcut jeans', note: 'Mid-blue denim, faded, gold stitching', short: 'Blue jeans', cloth: { color: '#ffffff', rough: .84, sheen: .12, sheenColor: '#6d8fb5', weave: '5.12', tone: '0.', slub: '0.', bump: '.55', crease: '38.', crumple: '.55', pants: 1, jean: 1 }, tex: ['denim_a', 'denim_n'] },
  gurkha: { name: 'Navy Gurkha trousers', note: 'High wide waistband, side buckles, pleats', short: 'Navy Gurkha', buckles: 1, cloth: { color: '#232c43', rough: .88, sheen: .2, sheenColor: '#5c667c', weave: '9.6', tone: '1.', slub: '.16', bump: '.30', crease: '46.', crumple: '.7', seam: '.95', pants: 1, pleat: 1, gurkha: 1 }, tex: ['slub_a', 'slub_n'] },
  baggy: { name: 'Dark baggy jeans', note: 'Deep indigo, stitched side panels', short: 'Baggy jeans', cloth: { color: '#fffffe', rough: .86, sheen: .10, sheenColor: '#6b7482', weave: '5.12', tone: '0.', slub: '0.', bump: '.55', crease: '38.', crumple: '.5', pants: 1, jean: 1, panel: 1 }, tex: ['denim_a', 'denim_n'] },
  flare: { name: 'Brown flared trousers', note: 'Seersucker, fine stripe, bootcut flare', short: 'Brown flares', cloth: { color: '#4d3e33', rough: .86, sheen: .22, sheenColor: '#8d7c6d', weave: '8.4', tone: '1.', slub: '.08', bump: '.75', crease: '48.', crumple: '.35', seam: '.95', pants: 1, flare: 1, turn: 1, button: '#8b7c6a' }, tex: ['seer_a', 'seer_n'] },
  ivory: { name: 'Ivory flared trousers', note: 'Smooth twill, pressed crease, flare', short: 'Ivory flares', shape: 'flare', cloth: { color: '#dbd4c9', rough: .8, sheen: .25, sheenColor: '#fff6ea', weave: '4.', tone: '.8', slub: '.04', bump: '.30', crease: '52.', crumple: '.35', seam: '.46', pants: 1, flare: 1, plainband: 1, button: '#e6dccd' }, tex: ['twill_a', 'twill_n'] },
  sand: { name: 'Beige pleated trousers', note: 'Straight wide leg, double pleats, side tab', short: 'Beige pleated', cloth: { color: '#c5b9a3', rough: .86, sheen: .2, sheenColor: '#efe6d0', weave: '6.', tone: '1.', slub: '.03', bump: '.32', crease: '50.', crumple: '.35', seam: '.52', pants: 1, pleat: 1, sand: 1, button: '#d6cab4' }, tex: ['basket_a', 'basket_n'] } };
const SHOES = {
  loafer: { name: 'Taupe suede loafers', note: 'Hand-stitched, off-white sole', short: 'Suede loafers', file: 'loafer', suede: '#ab998b', sole: '#e2dccf', lining: '#b9a898', thread: '#d6cabd', fine: '#93816f' },
  trainer: { name: 'White running shoes', note: 'White mesh, sculpted sole, black heel', short: 'White runners', file: 'trainer' },
  clog: { name: 'Brown suede clogs', note: 'Slip-on, cork footbed, black sole', short: 'Suede clogs', file: 'clog' } };
const BELTS = { braid: { name: 'Black braided belt', note: 'Stretch braid, brown leather ends', short: 'Braided belt', file: 'belt' } };
// where each cut has its belt loops: cm from the middle front (f) or back (b), or from the side seam (fs, bs), and how far down they reach. The Gurkha pair closes with its own buckles and has none
const LOOPS = { jeans: { f: [8.6, 20.2], b: [0, 15.8], end: 5.25 }, baggy: { f: [8.6, 20.2], b: [0, 15.8], end: 5.25 }, graphite: { f: [8, 18.6], b: [3.4, 16.5], end: 5.8, lean: .45 }, flare: { f: [9.6], fs: [1.6], b: [3.3], bs: [3.5], end: 4.95 }, sand: { f: [10, 17], b: [8.2], bs: [1.2], end: 5.65 } }, loopsOf = k => LOOPS[TROUSERS[k].shape || k];
// how each top is worn: open buttons; tuck front, back, left, right; sleeves down left, right; cuffs buttoned left, right. Everything starts untucked with its sleeves down
const fresh = k => ({ open: (TOPS[k].wear?.open || (TOPS[k].file === 'polo' ? [1, 1, 0] : [1, 1, 0, 0, 0, 0, 0])).map(Boolean), tuck: [0, 0, 0, 0], down: [true, true], cuff: [true, true] });
const outfit = { look: 'ghost', tops: ['linen'], pick: 'linen', bottom: 'jeans', shoes: 'loafer', belt: '', off: [], worn: Object.fromEntries(Object.keys(TOPS).map(k => [k, fresh(k)])) };
const MOST = 3, order = t => [...t.filter(k => !TOPS[k].last), ...t.filter(k => TOPS[k].last)];      // a jacket always goes on last
// put together for a Deep Autumn colouring: warm, deep and earthy near the face, black and navy further away or warmed up
const LOOKS = [
  { for: 'work', name: 'Riviera', why: 'Deep green on ivory: rich at your face, clean below', tops: ['linen'], bottom: 'ivory' },
  { for: 'work', name: 'Old library', why: 'Cocoa knit over green, your two richest colours', tops: ['linen', 'brown'], bottom: 'graphite' },
  { for: 'work', name: 'Harvest', why: 'Warm camel against navy, a contrast made for you', tops: ['camel'], bottom: 'gurkha' },
  { for: 'work', name: 'Blue hour', why: 'Navy and graphite, warmed up by taupe suede', tops: ['navy'], bottom: 'graphite' },
  { for: 'work', name: 'Clear morning', why: 'Pale blue runs cool on you, so deep brown warms it', tops: ['sky'], bottom: 'flare' },
  { for: 'work', name: 'Corner office', why: 'The classic: light blue shirt, navy trousers, soft suede', tops: ['sky'], bottom: 'gurkha' },
  { for: 'work', name: 'Soft focus', why: 'Cream lights up your face, graphite keeps it serious', tops: ['cream'], bottom: 'graphite' },
  { for: 'work', name: 'Studio day', why: 'Cocoa over beige, one warm colour in two depths', tops: ['brown'], bottom: 'sand' },
  { for: 'work', name: 'Harbour', why: 'Navy over beige, the smart pairing that never fails', tops: ['navy'], bottom: 'sand', shoes: 'clog' },
  { for: 'weekend', name: 'Forest walk', why: 'Deep green on faded blue, soft suede below', tops: ['linen'], bottom: 'jeans' },
  { for: 'weekend', name: 'Open road', why: 'Warm cream at your face, denim keeps it easy', tops: ['cream'], bottom: 'jeans' },
  { for: 'weekend', name: 'Corner café', why: 'Cream stripes over faded blue, neat and relaxed', tops: ['polo'], bottom: 'jeans' },
  { for: 'weekend', name: 'Record shop', why: 'Camel cord open over white, dark denim below', tops: ['tee', 'camel'], bottom: 'baggy', shoes: 'trainer', worn: { camel: { open: [1, 1, 1, 1, 1, 1, 1] } } },
  { for: 'weekend', name: 'Log cabin', why: 'Mustard check, straight from your palette, on deep indigo', tops: ['check'], bottom: 'baggy', shoes: 'clog' },
  { for: 'weekend', name: 'Weekend market', why: 'Denim worn open, easy and light over beige', tops: ['tee', 'denim'], bottom: 'sand', shoes: 'clog', worn: { denim: { open: [1, 1, 1, 1, 1, 1, 1] } } },
  { for: 'weekend', name: 'Farm table', why: 'Olive green and beige, grounded by brown suede', tops: ['linen'], bottom: 'sand', shoes: 'clog' },
  { for: 'weekend', name: 'Flea market', why: 'Faded denim and brown flares, a seventies pairing', tops: ['denim'], bottom: 'flare', shoes: 'clog' },
  { for: 'weekend', name: 'Day off', why: 'White, beige and clean runners, nothing to think about', tops: ['tee'], bottom: 'sand', shoes: 'trainer' },
  { for: 'evening', name: 'Golden hour', why: 'Cream and deep brown, made for your colouring', tops: ['cream'], bottom: 'flare' },
  { for: 'evening', name: 'Late table', why: 'Cocoa on ivory, your strongest warm contrast', tops: ['brown'], bottom: 'ivory' },
  { for: 'evening', name: 'Candlelight', why: 'Green and dark brown, deep, quiet and rich', tops: ['linen'], bottom: 'flare' },
  { for: 'evening', name: 'Desert road', why: 'The patterned jacket talks, white and denim stay quiet', tops: ['tee', 'jacket'], bottom: 'jeans' },
  { for: 'evening', name: 'Gallery day', why: 'Crisp white over deep navy, all clean lines', tops: ['tee'], bottom: 'gurkha' },
  { for: 'evening', name: 'Vinyl bar', why: 'Warm stripes against deep navy, relaxed but dressed', tops: ['polo'], bottom: 'gurkha' },
  { for: 'evening', name: 'Rooftop', why: 'Ivory picks up the jacket’s pale ground, so the pattern glows', tops: ['tee', 'jacket'], bottom: 'ivory' },
  { for: 'evening', name: 'After dark', why: 'Navy on ivory, crisp and simple for summer nights', tops: ['navy'], bottom: 'ivory' },
  { for: 'evening', name: 'First night', why: 'Camel melting into brown, warm from collar to shoe', tops: ['camel'], bottom: 'flare', shoes: 'clog' },
  { for: 'winter', name: 'First frost', why: 'Cocoa at the neck softens the black jacket', tops: ['brown', 'puffer'], bottom: 'jeans' },
  { for: 'winter', name: 'Night train', why: 'Mustard check keeps black and graphite warm', tops: ['check', 'puffer'], bottom: 'graphite', shoes: 'clog' },
  { for: 'winter', name: 'Hill station', why: 'Cream worn open over cocoa, soft and warm', tops: ['brown', 'cream'], bottom: 'graphite', worn: { cream: { open: [1, 1, 1, 1, 1, 1, 1] } } },
  { for: 'winter', name: 'Campfire', why: 'Mustard check peeking out from cocoa knit, on dark denim', tops: ['check', 'brown'], bottom: 'baggy', shoes: 'clog' },
  { for: 'winter', name: 'Tea break', why: 'Pale blue at the edges, warmed by the cocoa over it', tops: ['sky', 'brown'], bottom: 'gurkha' },
  { for: 'winter', name: 'Winter market', why: 'Camel cord between white and black, runners to finish', tops: ['tee', 'camel', 'puffer'], bottom: 'baggy', shoes: 'trainer', worn: { camel: { open: [1, 1, 1, 1, 1, 1, 1] } } },
  { for: 'winter', name: 'Fireside', why: 'Cream edges, cocoa knit, brown below: tone on tone', tops: ['cream', 'brown'], bottom: 'flare', shoes: 'clog' },
  { for: 'winter', name: 'Harbour wall', why: 'Navy under cocoa, lifted by beige trousers', tops: ['navy', 'brown'], bottom: 'sand' },
  { for: 'winter', name: 'Snow day', why: 'Faded denim under black, beige to lighten it all', tops: ['denim', 'puffer'], bottom: 'sand', shoes: 'clog' }];
const fits = (s, k) => s?.open?.length === outfit.worn[k].open.length && s?.tuck?.length === 4;
try {
  const s = JSON.parse(localStorage.getItem('wardrobe3d')), o = JSON.parse(localStorage.getItem('shirt3d'));
  if (s) { if (s.look === 'form') outfit.look = 'form'; const t = [...new Set(s.tops || [s.top])].filter(k => TOPS[k]).slice(0, MOST); if (t.length) { outfit.tops = order(t); outfit.pick = t.includes(s.pick) ? s.pick : t[t.length - 1]; } if (TROUSERS[s.bottom]) outfit.bottom = s.bottom; if (SHOES[s.shoes]) outfit.shoes = s.shoes; if (BELTS[s.belt]) outfit.belt = s.belt; if (Array.isArray(s.off)) outfit.off = s.off.filter(k => ['top', 'legs', 'feet'].includes(k) && (k !== 'top' || outfit.tops.length === 1)); for (const k in TOPS) if (fits(s.worn?.[k], k)) Object.assign(outfit.worn[k], s.worn[k], s.v === 2 ? {} : { tuck: [0, 0, 0, 0], down: [true, true] }); }      // before v 2 shirts started rolled up
} catch {}
const OFF = ['top', 'legs', 'feet'], bared = o => OFF.filter(k => Array.isArray(o?.off) && o.off.includes(k) && (k !== 'top' || o.tops.length === 1)), gone = k => outfit.off.includes(k);      // pieces taken off: the last ones worn there are remembered
const keep = () => { try { localStorage.setItem('wardrobe3d', JSON.stringify({ ...(waiting() || outfit), v: 2 })); } catch {} };
let waiting = () => null;                            // while looks are browsed, the outfit in Try on is what is remembered
let state = outfit.worn[outfit.pick];
const outer = () => outfit.tops[outfit.tops.length - 1], posed = () => 'rest', ARM = { rest: [.2630, .8950, .030] };      // one relaxed stance
async function main() {
  const files = {}, texs = {}, file = (f, size) => files[f] ||= load(f, size).catch(e => { delete files[f]; throw e; }), T1 = n => texs[n] ||= tex(n + '.webp');
  const upright = innerWidth / innerHeight < .95, first = [file(TOPS[outfit.tops[0]].file, 2.7e5), file('legs-' + outfit.bottom, 2.5e5), file(SHOES[outfit.shoes].file, 4.2e5)]; for (const p of first) p.catch(() => {});
  const [mc, cr, wall] = await Promise.all([T1('macro'), T1('crumple'), tex(upright ? 'room-tall.webp' : 'room.webp', 1)]);
  let room = upright ? null : wall, tall = upright ? wall : null;             // the other picture only if the window changes shape
  const moves = {}, move = async q => moves[q] ||= await file('move-' + q, 5.2e5);      // what cloth needs to move: fetched after the first picture
  const R = new THREE.WebGLRenderer({ canvas, antialias: false, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
  R.debug.checkShaderErrors = false; canvas.addEventListener('webglcontextrestored', () => location.reload()); R.shadowMap.enabled = true; R.shadowMap.type = compares() ? THREE.PCFShadowMap : THREE.BasicShadowMap; canvas.dataset.shadows = R.shadowMap.type === THREE.PCFShadowMap ? 'soft' : 'plain'; R.toneMapping = THREE.NoToneMapping; R.outputColorSpace = THREE.LinearSRGBColorSpace; R.autoClear = false;
  const scene = new THREE.Scene, fig = new THREE.Group; scene.add(fig); fig.scale.setScalar(TALL);
  const sheets = {};
  const solid = (A, n) => { const g = new THREE.BufferGeometry; g.setAttribute('position', new THREE.BufferAttribute(scaled(A[n + '_v'], 1 / 16000, Float32Array), 3)); g.setAttribute('normal', new THREE.BufferAttribute(A[n + '_n'], 3, true)); g.setIndex(new THREE.BufferAttribute(A[n + '_t'], 1)); return new THREE.Mesh(g, new THREE.MeshPhysicalMaterial({ color: '#dacfbc', roughness: .8, sheen: .2, sheenRoughness: .6, sheenColor: new THREE.Color('#fff4e4') })); };
  const wearable = m => { m.castShadow = m.receiveShadow = true; m.frustumCulled = false; m.material.shadowSide = THREE.DoubleSide; fig.add(m); return m; };
  // ---------- shoes: suede upper, lining, rubber sole and every thread, one pair from one shape
  const feet = {}, lace = async id => {
    const o = SHOES[id], [D, nap] = await Promise.all([file(o.file, 4.2e5), T1('suede')]); if (feet[id]) return feet[id];
    const X = D.A, geo = k => { const g = new THREE.BufferGeometry; g.setAttribute('position', new THREE.BufferAttribute(scaled(X[k + '_v'], 1e-5, Float32Array), 3)); g.setAttribute('normal', new THREE.BufferAttribute(X[k + '_n'], 3, true)); g.setAttribute('uv', new THREE.BufferAttribute(scaled(X[k + '_uv'], .01, Float32Array), 2)); g.setIndex(new THREE.BufferAttribute(X[k + '_t'], 1)); return g; };
    const cloth = (c, amt, bump, size, nub) => { const m = new THREE.MeshPhysicalMaterial({ color: c, roughness: .96, sheen: nub ? .55 : .15, sheenRoughness: .5, sheenColor: new THREE.Color('#dccdbf'), specularIntensity: .2, side: THREE.DoubleSide });
      m.customProgramCacheKey = () => 'suede' + amt + bump + size + nub; m.onBeforeCompile = q => { Object.assign(q.uniforms, { tN: { value: nap }, tM: { value: mc } });
        q.vertexShader = q.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vCm;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvCm=uv;');
        q.fragmentShader = q.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vCm;uniform sampler2D tN,tM;').replace('#include <map_fragment>', `
{float f=texture2D(tN,vCm/${size}).r-.5,c=texture2D(tM,vCm/7.3).r-.5,b=texture2D(tM,vCm/vec2(19.,23.)+.3).r-.5;diffuseColor.rgb*=1.+f*${amt}+c*${nub ? '.34' : '.05'}+b*${nub ? '.30' : '.05'};}
if(!gl_FrontFacing)diffuseColor.rgb*=.8;`).replace('#include <normal_fragment_maps>', `
{vec3 q0=dFdx(-vViewPosition),q1=dFdy(-vViewPosition);vec2 s0=dFdx(vCm),s1=dFdy(vCm);vec3 N=normal,a=cross(q1,N),b=cross(N,q0);vec3 Tt=a*s0.x+b*s1.x,Bt=a*s0.y+b*s1.y;float dt=max(dot(Tt,Tt),dot(Bt,Bt)),k=dt==0.?0.:inversesqrt(dt);
vec2 g=(texture2D(tN,vCm/${size}).gb*2.-1.)*${bump};normal=normalize(N+(Tt*g.x+Bt*g.y)*k*faceDirection);}`); }; return m; };
    const marked = () => { const m = new THREE.MeshPhysicalMaterial({ color: '#fff', roughness: .72, sheen: .35, sheenRoughness: .55, sheenColor: new THREE.Color('#ffffff'), specularIntensity: .35, side: THREE.DoubleSide });      // colour and cloth (mesh, suede, cork) are stored at every point
      m.customProgramCacheKey = () => 'marked'; m.onBeforeCompile = q => { Object.assign(q.uniforms, { tN: { value: nap }, tM: { value: mc } });
        q.vertexShader = q.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vCm;varying vec3 vTint,vK;attribute vec3 tint,kd;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvCm=uv;vTint=tint;vK=kd;');
        q.fragmentShader = q.fragmentShader.replace('#include <common>', `#include <common>
varying vec2 vCm;varying vec3 vTint,vK;uniform sampler2D tN,tM;
float far_(float s){return 1.-smoothstep(.25,.7,max(fwidth(vCm.x),fwidth(vCm.y))*s);}
vec3 knit_(){vec2 p=vCm*vec2(6.2,5.0);p.x+=.5*mod(floor(p.y),2.);vec2 f=fract(p)-.5;float d=length(f*vec2(1.,1.15)),h=smoothstep(.16,.42,d)*far_(6.2);return vec3(f*h*(1.-smoothstep(.40,.52,d))*2.2,smoothstep(.10,.34,d));}
vec3 cork_(){vec2 p=vCm*4.6,i=floor(p),f=fract(p);float a=9.,id=0.;for(int y=-1;y<2;y++)for(int x=-1;x<2;x++){vec2 g=vec2(x,y),s=fract(sin(vec2(dot(i+g,vec2(127.1,311.7)),dot(i+g,vec2(269.5,183.3))))*43758.5);vec2 r=g+s-f;float d=dot(r,r);if(d<a){a=d;id=fract(s.x*7.3+s.y*3.1);}}return vec3(sqrt(a),id,far_(4.6));}`).replace('#include <map_fragment>', `
{vec3 c=vTint*vTint;float f=texture2D(tN,vCm/4.).r-.5,l=texture2D(tM,vCm/7.3).r-.5,b=texture2D(tM,vCm/vec2(19.,23.)+.3).r-.5;
c*=mix(1.,mix(.86,.80+.24*knit_().z,far_(6.2)),vK.x);c*=1.+vK.y*(f*1.9+(texture2D(tN,vCm/9.+.17).r-.5)*1.5+l*.6+b*.55);c+=vK.y*vec3(.030,.020,.013)*smoothstep(.10,.32,f);
if(vK.z>.01){vec3 q=cork_();vec3 k=mix(c*(.62+.3*l),mix(vec3(.42,.21,.085),vec3(.16,.095,.05),q.y),(1.-smoothstep(.30,.52,q.x))*step(.42,q.y)*.85);c=mix(c,mix(c*1.05,k,.35+.65*q.z),vK.z);}
diffuseColor.rgb=c;}`).replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor=mix(roughnessFactor,.96,max(vK.x,max(vK.y,vK.z)));').replace('#include <normal_fragment_maps>', `
{vec3 q0=dFdx(-vViewPosition),q1=dFdy(-vViewPosition);vec2 s0=dFdx(vCm),s1=dFdy(vCm);vec3 N=normal,a=cross(q1,N),b=cross(N,q0);vec3 Tt=a*s0.x+b*s1.x,Bt=a*s0.y+b*s1.y;float dt=max(dot(Tt,Tt),dot(Bt,Bt)),k=dt==0.?0.:inversesqrt(dt);
vec2 g=(texture2D(tN,vCm/4.).gb*2.-1.)*(.05+.55*vK.y+.35*vK.z)-knit_().xy*vK.x*.8;normal=normalize(N+(Tt*g.x+Bt*g.y)*k*faceDirection);}`).replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nmaterial.sheenColor*=mix(.25,1.,vK.y)*(.15+.85*sqrt(max(vTint.g,.02)));'); }; return m; };
    const skin = X.up_c && marked(), mats = skin ? [skin, skin, skin] : [cloth(o.suede, '1.15', '.55', '4.', 1), cloth(o.lining, '.5', '.25', '2.6', 0), new THREE.MeshPhysicalMaterial({ color: o.sole, roughness: .62, sheen: .1, sheenRoughness: .6, side: THREE.DoubleSide })];
    const parts = ['up', 'in', 'so'].map((k, i) => { const g = geo(k); if (skin) { g.setAttribute('tint', new THREE.BufferAttribute(X[k + '_c'], 3, true)); g.setAttribute('kd', new THREE.BufferAttribute(X[k + '_k'], 3, true)); } return new THREE.Mesh(g, mats[i]); });
    // threads: a slightly bent, twisted strand for the hand stitches, a plain one for machine stitches
    const strand = (() => { const g = new THREE.CapsuleGeometry(1, 1, 5, 12, 6), p = g.attributes.position; for (let i = 0; i < p.count; i++) { let x = p.getX(i), y = p.getY(i), z = p.getZ(i); const e = Math.sign(y) * Math.max(0, Math.abs(y) - .5), t = Math.max(-.5, Math.min(.5, y)); const a = Math.atan2(z, x), q = Math.hypot(x, z) * (1 + .10 * Math.cos(3 * a + t * 13)); p.setXYZ(i, q * Math.cos(a), t, q * Math.sin(a) * .8 - 1.1 * t * t * 4 * .55); g.attributes.uv.setXY(i, e, 0); g.attributes.normal.setY(i, g.attributes.normal.getY(i) * 6); } return g; })();
    if (!skin) for (const kind of [0, 1]) { const ix = []; for (let i = 0; i < X.st_s.length / 3; i++) if (X.st_s[3 * i + 2] === kind) ix.push(i);
      const m = new THREE.InstancedMesh(strand, new THREE.MeshPhysicalMaterial({ color: kind ? o.fine : o.thread, roughness: .75, sheen: .3, sheenColor: new THREE.Color('#fff'), sheenRoughness: .4 }), ix.length), M = new THREE.Matrix4, d = new THREE.Vector3, n = new THREE.Vector3, x = new THREE.Vector3, p = new THREE.Vector3;
      m.material.onBeforeCompile = q => { q.vertexShader = q.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed.y+=uv.x*length(instanceMatrix[0].xyz)/length(instanceMatrix[1].xyz);').replace('#include <common>', '#include <common>\n#define USE_UV_LOCAL'); };
      ix.forEach((i, j) => { d.fromArray(X.st_d, 3 * i).normalize(); n.fromArray(X.st_n, 3 * i); n.addScaledVector(d, -n.dot(d)).normalize(); x.crossVectors(d, n); const L = (X.st_s[3 * i] - 1.2 * X.st_s[3 * i + 1]) / 1000, r = X.st_s[3 * i + 1] / 1000; p.fromArray(X.st_p, 3 * i); M.makeBasis(x.multiplyScalar(r), d.multiplyScalar(L), n.multiplyScalar(r)).setPosition(p); m.setMatrixAt(j, M); }); parts.push(m); }
    const g = new THREE.Group; for (const side of [1, -1]) { const s = new THREE.Group; for (const p of parts) { const m = p.isInstancedMesh ? new THREE.InstancedMesh(p.geometry, p.material, p.count) : new THREE.Mesh(p.geometry, p.material); if (p.isInstancedMesh) m.instanceMatrix = p.instanceMatrix; m.castShadow = m.receiveShadow = true; m.frustumCulled = false; m.material.shadowSide = THREE.DoubleSide; s.add(m); }
      s.position.set(side * .106, .0004, -.094); s.rotation.y = side * .10; s.scale.x = side; g.add(s); }
    fig.add(g); return feet[id] = g; };
  // ---------- the belt: braided strap, leather ends, stitches and a brushed buckle
  const straps = {}, strap = async (id, name = BELTS[id].file) => {
    const [D, braid, nap] = await Promise.all([file(name, 9e4), T1('braid'), T1('suede')]); if (straps[id]) return straps[id]; const X = D.A, g = new THREE.Group;
    const mat = (o, code, bump, lit = '') => { const m = new THREE.MeshPhysicalMaterial({ side: THREE.DoubleSide, ...o }); m.shadowSide = THREE.DoubleSide; m.customProgramCacheKey = () => 'strap' + code + bump; m.onBeforeCompile = q => { Object.assign(q.uniforms, { tB: { value: braid }, tN: { value: nap }, tM: { value: mc } });
      q.vertexShader = q.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vCm;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvCm=uv;');
      q.fragmentShader = q.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vCm;uniform sampler2D tB,tN,tM;').replace('#include <map_fragment>', '{' + code + '}').replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n' + lit).replace('#include <normal_fragment_maps>', bump && `
{vec3 q0=dFdx(-vViewPosition),q1=dFdy(-vViewPosition);vec2 s0=dFdx(vCm),s1=dFdy(vCm);vec3 N=normal,a=cross(q1,N),b=cross(N,q0);vec3 Tt=a*s0.x+b*s1.x,Bt=a*s0.y+b*s1.y;float dt=max(dot(Tt,Tt),dot(Bt,Bt)),k=dt==0.?0.:inversesqrt(dt);
vec2 g=${bump};normal=normalize(N+(Tt*g.x+Bt*g.y)*k*faceDirection);}`); }; return m; };
    const kinds = {
      br: mat({ color: '#fff', roughness: .58, sheen: .16, sheenRoughness: .4, sheenColor: new THREE.Color('#8a8d94'), specularIntensity: .6 }, 'float f=texture2D(tB,vCm/vec2(28.,35.)).r;diffuseColor.rgb=vec3(.0125,.0125,.0135)*(.12+2.4*f*f);', '(texture2D(tB,vCm/vec2(28.,35.)).gb*2.-1.)*1.25', 'roughnessFactor=mix(1.,roughnessFactor,smoothstep(.05,.4,texture2D(tB,vCm/vec2(28.,35.)).r));'),
      le: mat({ color: '#fff', roughness: .56, sheen: .12, sheenRoughness: .5, sheenColor: new THREE.Color('#c9a88f'), specularIntensity: .42 }, 'float f=texture2D(tN,vCm/9.).r-.5,l=texture2D(tM,vCm/31.).r-.5,b=texture2D(tM,vCm/vec2(74.,53.)+.4).r-.5;diffuseColor.rgb=vec3(.078,.046,.033)*(1.+f*.30+l*.42+b*.40);', '(texture2D(tN,vCm/6.5).gb*2.-1.)*.16'),
      me: mat({ color: '#cbcac7', roughness: .30, metalness: .68, clearcoat: .22, clearcoatRoughness: .3 }, 'float s=texture2D(tM,vec2(vCm.x*.004,vCm.y*.21)).r-.5,u=texture2D(tM,vec2(vCm.x*.011,vCm.y*.63)+.3).r-.5;diffuseColor.rgb*=1.+s*.34+u*.26;', ''),
      th: mat({ color: '#2a1c14', roughness: .8, sheen: .25, sheenRoughness: .5, sheenColor: new THREE.Color('#a58a76') }, '', '') };
    g.userData.parts = Object.keys(kinds).map(k => { const b = new THREE.BufferGeometry, p = scaled(X[k + '_v'], 1e-5, Float32Array); b.setAttribute('position', new THREE.BufferAttribute(p, 3)); b.setAttribute('normal', new THREE.BufferAttribute(X[k + '_n'], 3, true)); b.setAttribute('uv', new THREE.BufferAttribute(scaled(X[k + '_uv'], .02, Float32Array), 2)); b.setIndex(new THREE.BufferAttribute(X[k + '_t'], 1)); const m = new THREE.Mesh(b, kinds[k]); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; m.userData.raw = p.slice(); m.userData.kind = k; g.add(m); return m; });
    g.visible = false; fig.add(g); return straps[id] = g; };
  // the trousers' own belt loops, lifted off the waistband so that they pass over the belt
  const lifted = id => { const leg = legs[id], L = loopsOf(id); if (!L || leg.userData.loops) return leg.userData.loops; const { position: P, uv: U, pl: Q } = leg.geometry.attributes, NR = leg.geometry.attributes.normal, half = P.count / 2, C = 190, pos = [], uv = [], pl = [], ix = [];
    const at = (s, X, t) => { const o = new Float64Array(9); let last = null; for (let j = 2; j < 34; j++) { const b = s * half + j * C; let i = 0; const up = U.getX(b + C - 1) > U.getX(b); while (i < C - 2 && (up ? U.getX(b + i + 1) < X : U.getX(b + i + 1) > X)) i++; const u0 = U.getX(b + i), u1 = U.getX(b + i + 1), f = Math.min(1, Math.max(0, (X - u0) / (u1 - u0 || 1))), g = (A, k) => A.getComponent(b + i, k) * (1 - f) + A.getComponent(b + i + 1, k) * f, row = [g(P, 0), g(P, 1), g(P, 2), g(NR, 0), g(NR, 1), g(NR, 2), g(Q, 0), g(Q, 1), g(Q, 2), g(U, 1)];
      if (last && row[9] >= t || j === 33) { const w = last ? Math.min(1, Math.max(0, (t - last[9]) / (row[9] - last[9] || 1))) : 1; for (let k = 0; k < 9; k++) o[k] = (last || row)[k] * (1 - w) + row[k] * w; return o; } last = row; } return o; };
    const T = [.13, .2, .3, .4, .55, .9, 1.6, 2.3, 3, 3.7, 4.05, 4.25, 4.5, 4.8, 5.1, 5.4, 5.7].filter(t => t < L.end - .1).concat(L.end), W = [-.59, -.58, -.5, -.3, 0, .3, .5, .58, .59], E = [1.5, .5, .1, 0, 0, 0, .1, .5, 1.5], sm = x => { x = Math.min(1, Math.max(0, x)); return x * x * (3 - 2 * x); };
    for (const s of [0, 1]) for (const [kind, list] of Object.entries(L)) if (Array.isArray(list)) for (const c of list) {
      const front = kind[0] === 'f', side = kind[1] === 's', edge = s * half + 8 * C + (front ? 0 : C - 1), full = Math.abs(U.getX(edge)), sg = Math.sign(U.getX(edge)), over = front && P.getX(s * half + 8 * C + 60) > 0 && !side && c < 17.8, cols = W.map((w, i) => [w, E[i]]).filter(([w]) => c > .7 || side || w >= 0), b0 = pos.length / 3;
      for (const t of T) for (const [w, e] of cols) { const cc = c + w + (front ? (L.lean || 0) * Math.max(0, t - 3.9) : 0), X = side ? sg * (c + w) : sg * (full - cc), o = at(s, X, t), h = Math.max(.15, (over ? 8.1 : 4.6) * sm((t - .02) / .40) * (1 - sm((t - 4.12) / (L.end - 4.12))) + .25 - e) / 1000, l = Math.hypot(o[3], o[5]) || 1; pos.push(o[0] + o[3] / l * h, o[1], o[2] + o[5] / l * h); uv.push(X, t); pl.push(o[6], o[7], o[8]); }
      const n = cols.length; for (let j = 0; j < T.length - 1; j++) for (let i = 0; i < n - 1; i++) { const a = b0 + j * n + i; ix.push(a, a + n, a + 1, a + 1, a + n, a + n + 1); } }
    const g = new THREE.BufferGeometry; g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3)); g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(uv), 2)); g.setAttribute('pl', new THREE.BufferAttribute(new Float32Array(pl), 3)); for (let q = 0; q < ix.length; q += 3) { const [i, j, k] = [ix[q], ix[q + 1], ix[q + 2]].map(x => 3 * x), ax = pos[j] - pos[i], ay = pos[j + 1] - pos[i + 1], az = pos[j + 2] - pos[i + 2], bx = pos[k] - pos[i], by = pos[k + 1] - pos[i + 1], bz = pos[k + 2] - pos[i + 2]; if ((ay * bz - az * by) * pos[i] + (ax * by - ay * bx) * pos[i + 2] < 0) [ix[q + 1], ix[q + 2]] = [ix[q + 2], ix[q + 1]]; } g.setIndex(ix); g.computeVertexNormals(); { const n = g.attributes.normal, p = g.attributes.position; for (let i = 0; i < n.count; i++) if (n.getX(i) * p.getX(i) + n.getZ(i) * p.getZ(i) < 0) n.setXYZ(i, -n.getX(i), -n.getY(i), -n.getZ(i)); }
    const m = new THREE.Mesh(g, leg.material); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; m.userData.raw = g.attributes.position.array.slice(); leg.add(m); return leg.userData.loops = m; };
  // under a top that hangs loose the belt is pressed flat, so that it never shows through the cloth
  let seen = 1; const girdle = () => {
    const g = straps[outfit.belt], leg = legs[outfit.bottom]; if (!g || !g.visible) return; const A = 240, H = 9, y0 = .996, dy = .0075, far = new Float32Array(A * H).fill(9), bin = (x, z) => Math.floor((Math.atan2(x, z) / Math.PI + 1) * A / 2) % A;
    if (!gone('top')) for (const t of stack()) { const G_ = t.parts[0].geometry.attributes, P = G_.position.array, tk = G_.tk.array, hd = G_.hd.array; for (let i = 0, k = 0; i < P.length; i += 3, k++) { const y = P[i + 1], h = Math.floor((y - y0) / dy); if (h < 0 || h >= H || hd[k] > .4 || tk[k] > .5) continue; const r = Math.hypot(P[i], P[i + 2]), a = bin(P[i], P[i + 2]) * H + h; if (r < far[a] && r > .09) far[a] = r; } }
    const lim = far.slice(); for (let a = 0; a < A; a++) for (let h = 0; h < H; h++) { let m = 9; for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) if (h + j >= 0 && h + j < H) m = Math.min(m, far[(a + i + A) % A * H + h + j]); lim[a * H + h] = m - .0022; }
    let on = 0, all = 0; for (const m of [...g.userData.parts, leg.userData.loops]) { if (!m) continue; const o = m.userData.raw, a = m.geometry.attributes.position; for (let i = 0; i < o.length; i += 3) { const h = Math.min(H - 1, Math.max(0, Math.floor((o[i + 1] - y0) / dy))), r = Math.hypot(o[i], o[i + 2]), l = lim[bin(o[i], o[i + 2]) * H + h], f = l < r ? l / r : 1; a.array[i] = o[i] * f; a.array[i + 2] = o[i + 2] * f; if (m.userData.kind === 'me') { all++; if (l > 8) on++; } } a.needsUpdate = true; }
    const was = seen; seen = on / all; if (at === 'belt' && was > .5 !== seen > .5) hint(); };
  // the legs rest on whichever shoes are on: each pairing was draped on its own, down from the knee
  const NC = 190, cuff = (bottom, shoes) => shoes === 'loafer' ? null : file('hem-' + (TROUSERS[bottom].shape || bottom) + '-' + shoes, 9e4), hem = (leg, D, shoes) => {
    const { position: P, normal: N } = leg.geometry.attributes, U = leg.userData; if ((U.hem || 'loafer') === shoes) return; U.hem = shoes; U.raw ||= [P.array.slice(), N.array.slice()]; const [o, n0] = U.raw; P.array.set(o); N.array.set(n0);
    if (D) { const d = D.A.d, half = o.length / 6, rows = half / NC, r0 = rows - d.length / 6 / NC, M = NC - 1, p = P.array;
      for (const s of [0, 1]) { const at = (j, i) => 3 * (s * half + j * NC + (i + M) % M), a0 = 3 * (s * half + r0 * NC), e0 = s * d.length / 2; for (let k = 0; k < d.length / 2; k++) p[a0 + k] += d[e0 + k] / 16000;
        for (let j = r0; j < rows; j++) { const inner = j >= rows - 2, a = inner ? rows - 3 : Math.min(rows - 4, j - 1), b = inner || j === rows - 3 ? rows - 3 : j + 1, a_ = inner || j === rows - 3 ? rows - 4 : a; for (let i = 0; i < NC; i++) { const u = at(a_, i), v = at(b, i), l = at(Math.min(j, rows - 3), i - 1), r = at(Math.min(j, rows - 3), i + 1), ax = p[r] - p[l], ay = p[r + 1] - p[l + 1], az = p[r + 2] - p[l + 2], bx = p[v] - p[u], by = p[v + 1] - p[u + 1], bz = p[v + 2] - p[u + 2]; let x = ay * bz - az * by, y = az * bx - ax * bz, z = ax * by - ay * bx; const w = 3 * (s * half + j * NC + i), c = (x * n0[w] + y * n0[w + 1] + z * n0[w + 2] < 0 ? -1 : 1) / (Math.hypot(x, y, z) || 1) * (N.normalized && N.array instanceof Int8Array ? 127 : 1); N.array[w] = x * c; N.array[w + 1] = y * c; N.array[w + 2] = z * c; } } } }
    P.needsUpdate = N.needsUpdate = true; };
  let body = null, making = null; const hands = [];     // the mannequin, made the first time it is shown
  const mannequin = () => making ||= file('mannequin', 8.6e5).then(({ A }) => {
    body = wearable(solid(A, 'body')); const m = solid(A, 'arm'); hands.push(wearable(m), wearable(new THREE.Mesh(m.geometry, m.material.clone()))); hands[1].scale.x = -1; }).catch(e => { making = null; throw e; });
  const pose = () => { for (const m of hands) m.visible = outfit.look === 'form'; };
  const form = new THREE.Group, FOOT = .038; fig.add(form); {            // tailor's mannequin: turned wooden cap and a round wooden stand
    const m = new THREE.MeshPhysicalMaterial({ color: '#8d5c31', roughness: .42, clearcoat: .55, clearcoatRoughness: .28 });
    m.onBeforeCompile = q => { q.vertexShader = q.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvW=position;');
      q.fragmentShader = q.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vW;float hs(vec2 p){return fract(sin(dot(p,vec2(41.3,289.1)))*43758.5);}
float ns(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hs(i),hs(i+vec2(1.,0.)),f.x),mix(hs(i+vec2(0.,1.)),hs(i+1.),f.x),f.y);}`).replace('#include <map_fragment>', `
float wx=vW.z*95.+vW.y*60.+2.6*ns(vec2(vW.x*5.,vW.z*16.))+3.*ns(vec2(vW.x*2.,3.));float gr=.5+.5*sin(wx*1.7);float fi=ns(vec2(vW.x*34.,vW.z*900.+vW.y*500.));
diffuseColor.rgb*=mix(.66,1.16,gr*.55+.45*ns(vec2(vW.x*3.,wx*.6)))*(.86+.28*fi);`); };
    const turn = p => new THREE.LatheGeometry(p.map(([x, y]) => new THREE.Vector2(x / 1000, y / 1000)), 96), arc = (cx, cy, rad, a, b, k = 10) => Array.from({ length: k + 1 }, (_, i) => { const t = (a + (b - a) * i / k) * Math.PI / 180; return [cx + rad * Math.cos(t), cy + rad * Math.sin(t)]; });
    const cap = new THREE.Mesh(turn([[0, 0], ...arc(57.5, 5, 5, -90, 0), ...arc(58, 14, 4.5, 0, 90), [50, 19], ...arc(46, 20.5, 3, 0, 90, 5), [24, 27], [13, 30], [9.5, 34], [8.6, 40], [11, 44], [12, 46], [9, 48.5], ...arc(0, 67, 20.5, -64, 90, 24)]), m); cap.position.y = 1.549;
    const foot = new THREE.Mesh(turn([[0, -38], [262, -38], ...arc(264, -31, 7, -90, 20), [262, -25], ...arc(268, -12, 11, -60, 70), [262, -1.5], [250, 0], [0, 0]]), m);
    // a turned pole and a padded hip end, for when the trousers are off
    const pole = new THREE.Mesh(turn([[0, 0], [46, 0], ...arc(40, 6, 6, -90, 80, 8), [30, 15], [19, 24], [16, 36], ...arc(12, 52, 11, -60, 60, 8), [14, 68], [13, 110], [14.5, 400], [13, 700], ...arc(12, 716, 9, -60, 60, 8), [24, 736], [34, 744], [34, 756], [0, 756]]), m), hip = new THREE.Mesh(turn([[0, -9], [1000, -9], [1012, -4], [1012, 5], [1000, 9], [0, 9]]), m); hip.scale.set(.172, 1, .117); hip.position.set(0, .800, -.010); pole.position.z = -.010; pole.scale.y = .792 / .756;
    // the padded hips, from where the body ends down to the wooden plate
    const R_ = 26, A_ = 97, p = [], ix = [], mix = (a, b, t) => a + (b - a) * t * t * (3 - 2 * t); for (let j = 0; j < R_; j++) { const f = j / (R_ - 1), y = 1.012 - f * .204, u = Math.min(1, f / .62), w = Math.max(0, (f - .62) / .38), a = mix(mix(.1645, .1765, u), .1735, w), b = mix(mix(.1126, .1240, u), .1180, w), c = mix(-.0008, -.010, f); for (let i = 0; i < A_; i++) { const t = i / (A_ - 1) * Math.PI * 2, q = Math.cos(t), r = Math.sin(t), g = k => Math.sign(k) * Math.abs(k) ** (2 / 2.2); p.push(a * g(r), y, c + b * g(q)); } }
    for (let j = 0; j < R_ - 1; j++) for (let i = 0; i < A_ - 1; i++) { const k = j * A_ + i; ix.push(k, k + A_, k + 1, k + 1, k + A_, k + A_ + 1); } const pad_ = new THREE.BufferGeometry; pad_.setAttribute('position', new THREE.BufferAttribute(new Float32Array(p), 3)); pad_.setIndex(ix); pad_.computeVertexNormals(); { const N = pad_.attributes.normal; for (let j = 0; j < R_; j++) { const a = j * A_, b = a + A_ - 1, x = N.getX(a) + N.getX(b), y = N.getY(a) + N.getY(b), z = N.getZ(a) + N.getZ(b), l = Math.hypot(x, y, z); N.setXYZ(a, x / l, y / l, z / l); N.setXYZ(b, x / l, y / l, z / l); } }
    const pad = new THREE.Mesh(pad_, new THREE.MeshPhysicalMaterial({ color: '#dacfbc', roughness: .8, sheen: .2, sheenRoughness: .6, sheenColor: new THREE.Color('#fff4e4') }));
    form.userData.low = [pole, hip, pad]; form.add(pole, hip, pad); for (const x of [pole, hip, pad]) { x.castShadow = x.receiveShadow = true; x.frustumCulled = false; x.visible = false; }
    form.add(cap, foot); for (const x of [cap, foot]) { x.castShadow = x.receiveShadow = true; x.frustumCulled = false; }
  }
  const sew2 = (() => { const c = document.createElement('canvas'); c.width = 256; c.height = 96; const g = c.getContext('2d'); g.fillStyle = '#ece6da'; g.fillRect(0, 0, 256, 96); g.fillStyle = 'rgba(120,105,85,.16)'; for (let i = 0; i < 96; i += 3) g.fillRect(0, i, 256, 1); g.strokeStyle = '#c9bda8'; g.setLineDash([7, 5]); g.lineWidth = 2; g.strokeRect(6, 6, 244, 84); g.fillStyle = '#4a3f33'; g.font = '600 38px Georgia, serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.letterSpacing = '9px'; g.fillText('AMEN', 132, 50); const t = new THREE.CanvasTexture(c); t.anisotropy = 8; return t; })();

  // two flat metal buckles, laid on the straps at the hips
  const buckles = ({ g }) => { const s = new THREE.Shape, R = (o, x0, y0, x1, y1, r) => { o.moveTo(x0 + r, y0); o.lineTo(x1 - r, y0); o.quadraticCurveTo(x1, y0, x1, y0 + r); o.lineTo(x1, y1 - r); o.quadraticCurveTo(x1, y1, x1 - r, y1); o.lineTo(x0 + r, y1); o.quadraticCurveTo(x0, y1, x0, y1 - r); o.lineTo(x0, y0 + r); o.quadraticCurveTo(x0, y0, x0 + r, y0); return o; };
    for (const [x, y] of [[-1.45, -.9], [-1.25, -1.2], [-.72, -1.3], [-.72, -1.55], [-.5, -1.62], [-.4, -1.45], [.92, -1.45], [.92, -1.78], [1.28, -1.78], [1.28, 1.78], [.92, 1.78], [.92, 1.45], [-.4, 1.45], [-.5, 1.62], [-.72, 1.55], [-.72, 1.3], [-1.25, 1.2], [-1.45, .9]]) s.currentPoint.x || s.curves.length ? s.lineTo(x, y) : s.moveTo(x, y);
    s.closePath(); s.holes.push(R(new THREE.Path, -.62, -1.2, .88, 1.2, .08)); const e = new THREE.ExtrudeGeometry(s, { depth: .07, bevelEnabled: true, bevelSize: .045, bevelThickness: .045, bevelSegments: 2 }); e.scale(.01, .01, .01);
    const m = new THREE.MeshPhysicalMaterial({ color: '#cfcac0', roughness: .30, metalness: .6, clearcoat: .35 }), P = g.attributes.position, U = g.attributes.uv, N = g.attributes.normal, near = (sx, u, v) => { let b = 1e9, w = 0; for (let i = 0; i < P.count; i++) if (P.getX(i) * sx > .03 && P.getY(i) > .9) { const d = Math.hypot(U.getX(i) - u, U.getY(i) - v) + (U.getY(i) < .2 ? 9 : 0); if (d < b) b = d, w = i; } return w; }, V = (a, i) => new THREE.Vector3().fromBufferAttribute(a, i);
    return [1, -1].map(sx => { const i = near(sx, 3.6 * sx, 3.1), x = V(P, near(sx, 2.4 * sx, 3.1)).sub(V(P, near(sx, 4.8 * sx, 3.1))).normalize(), n = V(N, i), y = new THREE.Vector3().crossVectors(n, x).normalize(); x.crossVectors(y, n); const b = new THREE.Mesh(e, m); b.applyMatrix4(new THREE.Matrix4().makeBasis(x, y, n).setPosition(V(P, i).addScaledVector(n, .0009))); b.castShadow = b.receiveShadow = true; b.frustumCulled = false; return b; }); };
  const legs = {}, pair = async id => { const o = TROUSERS[id], [{ A }, a, n] = await Promise.all([file('legs-' + (o.shape || id), 2.5e5), ...o.tex.map(T1)]); if (legs[id]) return legs[id];
    const fine = () => { const g = new THREE.BufferGeometry, n = A.v.length, P = scaled(A.v, 1 / 16000, Float32Array), uv = scaled(A.uv, .01, Float32Array); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(A.n.slice(), 3, true)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setAttribute('pl', new THREE.BufferAttribute(scaled(A.l, .01, Float32Array), 3)); g.setIndex(new THREE.BufferAttribute(A.t, 1)); return { g, R: n / 3, ruv: uv, update() {} }; };
    const Q = fine();
    const q = wearable(new THREE.Mesh(Q.g, fabric(o.cloth, { a, n, m: mc, c: cr }))); q.visible = false; if (o.buckles) for (const b of buckles(Q)) q.add(b); return legs[id] = q; };

  // ---------- a top: cloth, buttons and its own cloth worker
  const disc = (() => { const s = new THREE.Shape; s.absarc(0, 0, 5.2, 0, Math.PI * 2); for (const [x, y] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) { const h = new THREE.Path; h.absarc(x * 1.25, y * 1.25, .62, 0, Math.PI * 2, true); s.holes.push(h); } const g = new THREE.ExtrudeGeometry(s, { depth: .9, bevelEnabled: true, bevelSize: .5, bevelThickness: .5, bevelSegments: 2, curveSegments: 24 }); g.scale(.001, .001, .001); return g; })();
  const metal = new THREE.MeshPhysicalMaterial({ color: '#2b2a2c', roughness: .32, metalness: .55, clearcoat: .5 }), tugger = (() => { // slider body and a wire loop
    const s = new THREE.Shape; s.moveTo(-.0042, .0045); s.lineTo(.0042, .0045); s.lineTo(.0034, -.0050); s.lineTo(-.0034, -.0050); s.closePath(); const h = new THREE.ExtrudeGeometry(s, { depth: .0022, bevelEnabled: true, bevelSize: .0007, bevelThickness: .0007, bevelSegments: 2 }), pts = []; for (let i = 0; i < 40; i++) { const a = i / 40 * Math.PI * 2, y = Math.cos(a); pts.push(new THREE.Vector3(Math.sin(a) * (.0036 + .0012 * -y), .0085 * y - .0085, .0040 + .0006 * y)); }
    const t = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true), 60, .0007, 7, true), g = new THREE.BufferGeometry; const cat = (k, n) => { const a = (h.index ? h.toNonIndexed() : h).attributes[k].array, b = t.toNonIndexed().attributes[k].array, o = new Float32Array(a.length + b.length); o.set(a); o.set(b, a.length); g.setAttribute(k, new THREE.BufferAttribute(o, n)); }; cat('position', 3); cat('normal', 3); return g; })();
  const bar = new THREE.BoxGeometry(.0033, .0005, .0004); bar.rotateZ(Math.PI / 4); bar.translate(0, 0, .0015);
  const dist = (p, i, j) => Math.hypot(p[3 * i] - p[3 * j], p[3 * i + 1] - p[3 * j + 1], p[3 * i + 2] - p[3 * j + 2]);
  const plain = new THREE.DataTexture(new Uint8Array([128, 0, 0, 255]), 1, 1); plain.needsUpdate = true;
  const tops = {}, sew = async id => {
    const o = TOPS[id], [D, own, a, n, st, fo] = await Promise.all([file(o.file, 2.7e5), o.own && file(o.own, 7e4), ...o.tex.map(T1), o.extra ? texs[o.extra] ||= tex(o.extra + '.webp', true) : o.cloth.knit && !o.cloth.mel ? texs.stripes ||= tex('stripes.png', 1) : null, o.cloth.folds && (texs.folds ||= tex('folds.webp', false))]); if (tops[id]) return tops[id];
    const X = D.A, V = D.V || D.btn.map(b => b[2]), nb = o.zip ? 0 : D.btn.length, knit = !!o.cloth.knit, me = outfit.worn[id], kind = o.own || o.file, dn = own ? own.A.dn : X.dn;
    const sheet = sheets[kind + (o.extra || '') + (o.cloth.cord ? 'cord' : '') + (o.cloth.wash ? 'wash' : '') + (o.points ? 'loop' : '')] ||= o.zip ? plain : (() => { const t = new THREE.CanvasTexture(drawDetail(kind, D.lines, V, phone ? .6 : .95, o.cloth.patch, o.cloth.cord, o.cloth.wash, o.points, own)); t.anisotropy = 8; return t; })();
    const S = subdivide(D.M, o.zip ? .005 : o.cloth.mel ? .0024 : knit ? .0034 : .0013, o.zip ? .005 : o.cloth.mel ? .0030 : knit ? .0040 : .0021);
    const duv = new Float32Array(2 * S.R); if (o.zip) { const qt = new Float32Array(4 * S.R); for (let i = 0; i < S.R; i++) qt.set(quilt(S.rpan[i], S.ruv[2 * i], S.ruv[2 * i + 1], D.lines), 4 * i); S.g.setAttribute('qt', new THREE.BufferAttribute(qt, 4)); S.lift((p, u, v) => (p === 7 ? .0032 : p === 8 ? .0070 : .0040) * loft(quilt(p, u, v, D.lines))); } else for (let i = 0; i < S.R; i++) duv.set(place(kind, S.rpan[i], S.ruv[2 * i], S.ruv[2 * i + 1]), 2 * i);
    S.g.setAttribute('duv', new THREE.BufferAttribute(duv, 2)); S.g.setAttribute('tk', new THREE.BufferAttribute(new Float32Array(S.R), 1)); S.g.setAttribute('hd', new THREE.BufferAttribute(new Float32Array(S.R), 1)); const hd = S.g.attributes.hd.array;
    if (o.cloth.folds) { const w = new Float32Array(2 * S.R); for (let i = 0; i < S.R; i++) w.set(folded(S.rpan[i], S.ruv[2 * i], S.ruv[2 * i + 1]), 2 * i); S.g.setAttribute('fuv', new THREE.BufferAttribute(w, 2)); }
    if (knit) { const kn = new Float32Array(3 * S.R), um = D.lines.mid; for (let i = 0; i < S.R; i++) { const p = S.rpan[i], u = Math.abs(S.ruv[2 * i]), v = S.ruv[2 * i + 1]; let c = v, row = p < 2 ? 0 : 1; if (p === 3 || p === 4) { c = v + 7.0; row = 2; } if (p === 8) { const q = Math.min(1, Math.max(0, (u / um - .5) / .35)), w = q * q * (3 - 2 * q); c = 12 + (v * 1.15 - 6.4) * (1 - w) + ((um * 1.17 - u) * 1.0 + 2) * w; row = 3; } kn.set([o.cloth.mel ? p * .37 : c, row, p < 2 ? 1 : p === 7 ? 2 : 0], 3 * i); } S.g.setAttribute('kn', new THREE.BufferAttribute(kn, 3)); }
    const fine = { value: .8 }, T = { a, n, m: mc, c: cr, d: sheet, s: st, f: fo, fine }, mesh = wearable(new THREE.Mesh(S.g, fabric(o.cloth, T))), parts = [mesh];
    const dm = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide }); dm.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float tk,hd;varying float vT,vY,vH;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvT=tk;vH=hd;vY=position.y;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vT,vY,vH;').replace('#include <map_fragment>', `if(vH>.5||vT>.5&&vY<${WAIST})discard;`); }; mesh.customDepthMaterial = dm;
    // a collar of its own, in place of the one that is part of the cloth
    const C = own && collar(own, D.collar.map(c => c.s[0]), (u, v) => place(kind, 8, u, v)); if (C) {
      const g = C.g = new THREE.BufferGeometry, A = (k, a, w) => g.setAttribute(k, new THREE.BufferAttribute(a, w)); A('position', C.P, 3).attributes.position.setUsage(THREE.DynamicDrawUsage); A('normal', C.Q, 3).attributes.normal.setUsage(THREE.DynamicDrawUsage); A('uv', C.uv, 2); A('duv', C.duv, 2); A('fuv', new Float32Array(2 * C.R).map((_, i) => i % 2 ? .005 : .995), 2); A('tk', new Float32Array(C.R), 1); A('hd', new Float32Array(C.R), 1); g.setIndex(new THREE.BufferAttribute(C.idx, 1));
      const m = wearable(new THREE.Mesh(g, mesh.material)); m.customDepthMaterial = dm; parts.push(m);
    }
    // under another top with a collar the shirt keeps the soft one that belongs to the cloth
    const neat = () => { if (!C) return false; const T = outfit.tops, i = T.indexOf(id); return i < 0 || T.slice(i + 1).every(k => TOPS[k].last); };
    // a sleeve rolled up bunches softly above the roll: slanting folds that meet and part, deepest at the inside of the elbow
    const bunch = (() => { if (!X.info || !D.arms || o.zip || o.plain) return null; const F = X.info, N = X.pos.length / 3, L = [[], []], q = new Float32Array(3 * N), nn = new Float32Array(3 * N), T = [[], []], arm = i => F[4 * i + 3] === 3 ? 0 : F[4 * i + 3] === 4 ? 1 : -1; const SL = D.cut?.[0]?.SL || D.cut?.SL || 35.4;
      const wv = (s, a, k) => { const f = 1.5 + .35 * k, w1 = Math.sin(s * f + 1.1 * Math.sin(a + .7 * k) + .9 * k), w2 = Math.sin(s * f * 1.37 - 1.5 * Math.cos(a * 1 - .4) + 2.1 + k), w = .62 * w1 + .5 * w2; return w > 0 ? w ** 1.3 : -.55 * (-w) ** .8; };
      for (let i = 0; i < N; i++) { const k = arm(i); if (k < 0) continue; const s = F[4 * i + 2], up = SL - s; if (up < 5 || up > 29) continue;      // the roll itself is 8 cm deep
         const a = F[4 * i + 1] / 13 * Math.PI, w = Math.min(1, Math.max(0, (up - 5.5) / 3)) * Math.exp(-(((up - 10) / 9) ** 2)) * (.68 + .32 * Math.cos(a - 1.2)); L[k].push(i, w * .0052 * wv(s, a, k)); }
      for (let t = 0; t < X.tri.length; t += 3) { const k = arm(X.sv[X.tri[t]]); if (k >= 0) T[k].push(X.sv[X.tri[t]], X.sv[X.tri[t + 1]], X.sv[X.tri[t + 2]]); }
      return p => { const on = [0, 1].filter(k => !me.down[k] && dist(p, D.arms[k].btn.rsew, D.arms[k].btn.rsewD) > .004); if (!on.length) return p; q.set(p); for (const k of on) { nn.fill(0); const t = T[k]; for (let e = 0; e < t.length; e += 3) { const a = 3 * t[e], b = 3 * t[e + 1], c = 3 * t[e + 2], ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], uz = p[b + 2] - p[a + 2], vx = p[c] - p[a], vy = p[c + 1] - p[a + 1], vz = p[c + 2] - p[a + 2], x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx; for (const g of [a, b, c]) { nn[g] += x; nn[g + 1] += y; nn[g + 2] += z; } }
        const l = L[k]; for (let e = 0; e < l.length; e += 2) { const i = 3 * l[e], h = l[e + 1] / (Math.hypot(nn[i], nn[i + 1], nn[i + 2]) || 1); q[i] += nn[i] * h; q[i + 1] += nn[i + 1] * h; q[i + 2] += nn[i + 2] * h; } } return q; }; })();
    const drawn = p0 => { const p = bunch ? bunch(p0) : p0, f = gone(p0), own_ = neat(); S.update(p, own_ ? q => q === 7 || q === 8 || f(q) : f); if (C) C.g.setDrawRange(0, own_ ? Infinity : 0); if (own_) { C.update(p, me.open[0], !!placed || !G.next); C.g.attributes.position.needsUpdate = C.g.attributes.normal.needsUpdate = true; } };
    if (knit) { const f = new THREE.Mesh(S.g, fabric({ ...o.cloth, shell: 1 }, T)); f.material.side = THREE.FrontSide; f.frustumCulled = false; f.receiveShadow = true; fig.add(f); parts.push(f); }
    const mk = (g, c, r) => { const m = new THREE.InstancedMesh(g, new THREE.MeshPhysicalMaterial({ color: c, roughness: r, clearcoat: r < .5 ? .3 : 0, clearcoatRoughness: .35 }), nb + (D.arms ? 2 : 0) + (o.points ? 2 : 0)); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; fig.add(m); parts.push(m); return m; };
    const discs = mk(disc, o.disc, o.cloth.mel ? .6 : .42), threads = mk(bar, o.thread, .9), lift = o.cloth.mel ? .0021 : knit ? .0032 : .0013;
    const at = (o.zip ? [] : D.btn).map((b, i) => ({ hole: S.first(b[0]), sew: S.first(b[1]), below: S.first(i < nb - 1 ? D.btn[i + 1][1] : D.hang ?? D.btn[i - 1][1]), sign: i === nb - 1 && D.hang === undefined ? 1 : -1 })), cuffs = (D.arms || []).map(a => Object.fromEntries(Object.entries(a.btn).map(([k, v]) => [k, S.first(v)])));
    if (C) { C.hole = C.near(-20.4, -1.7); C.sew = C.near(20.4, -1.7); } const spots = Array.from({ length: nb + cuffs.length + (o.zip ? 1 : 0) }, () => new THREE.Vector3);
    const gone = p => { const f = (D.arms || []).map(a => [dist(p, a.btn.hole, a.btn.holeD) < .002, dist(p, a.btn.rsew, a.btn.rsewD) < .002]); return f.length ? n => n === 9 || n === 11 ? f[0][0] : n === 10 || n === 12 ? f[1][0] : n === 5 ? f[0][1] : n === 6 ? f[1][1] : false : () => false; };
    const tag = new THREE.Mesh(new THREE.PlaneGeometry(.034, .0128, 6, 1), new THREE.MeshLambertMaterial({ map: sew2, side: THREE.DoubleSide })); tag.receiveShadow = true; tag.frustumCulled = false; fig.add(tag); parts.push(tag); tag.isTag = true;
    const mid = D.collar.map((c, i) => [Math.abs(X.pos[3 * c.s[0]]) - (X.pos[3 * c.s[0] + 2] < 0 ? 9 : 0), i]).sort((a, b) => a[0] - b[0])[0][1], tagA = S.first(D.collar[mid].s[0]), tagB = S.first(D.collar[mid].s[D.collar[mid].s.length - 1]), T_ = () => neat() ? [C.P, C.near(0, -3.3), C.near(0, -.2)] : [S.P, tagA, tagB];
    const setTag = () => { const t = T_(), a = new THREE.Vector3().fromArray(t[0], 3 * t[1]), b = new THREE.Vector3().fromArray(t[0], 3 * t[2]), up = b.clone().sub(a).normalize(), x = new THREE.Vector3(1, 0, 0), z = x.clone().cross(up).normalize(); x.crossVectors(up, z); tag.matrixAutoUpdate = false; tag.matrix.makeBasis(x, up, z).setPosition(a.lerp(b, .5).addScaledVector(z, .0042)); };
    // a button-down collar: a small button at each point
    const tips = o.points ? (c => [c[2], c[c.length - 3]].map(q => [S.first(q.l[3]), S.first(q.l[4])]))(D.collar.filter(c => c.l.length)) : [], tipsC = C && o.points ? [[-19.91, 7.49], [19.91, 7.49]].map(([u, v]) => [C.near(u, v - .9), C.near(u * .985, v - 2.6)]) : [];
    let tk = null, placed = null;
    // the zip's slider sits where the teeth part; undone all the way it hangs at the bottom of one side
    const stops = me => Math.max(1, me.open.filter(Boolean).length), pull = o.zip && new THREE.Mesh(tugger, metal); if (pull) { pull.castShadow = pull.receiveShadow = true; pull.frustumCulled = false; pull.matrixAutoUpdate = false; fig.add(pull); parts.push(pull); }
    const edge = o.zip && D.edge.map(l => l.map(v => S.first(v)));
    const setZip = () => { const k = Math.round(G.zipAt ?? stops(me)), all = k >= V.length, v = all ? 64.6 : V[k > 1 ? k : 0]; let i = D.ev.findIndex(x => x >= v); if (i < 0) i = D.ev.length - 1; i = Math.min(D.ev.length - 3, Math.max(1, i)); const g = (q, j, A) => new THREE.Vector3().fromArray(A, 3 * edge[q][j]);
      const p = all ? g(0, i, S.P) : g(0, i, S.P).add(g(1, i, S.P)).multiplyScalar(.5), n = all ? g(0, i, S.Q) : g(0, i, S.Q).add(g(1, i, S.Q)), d = (all ? g(0, i + 2, S.P).sub(g(0, i - 1, S.P)) : g(0, i + 2, S.P).add(g(1, i + 2, S.P)).sub(g(0, i - 1, S.P)).sub(g(1, i - 1, S.P))).normalize(); n.addScaledVector(d, -n.dot(d)).normalize(); const x = d.clone().cross(n).negate(); pull.matrix.makeBasis(x, d.negate(), n).setPosition(p.addScaledVector(n, .0012)); spots[0].copy(p); spots[0].n = n; };
    const setButtons = () => { if (o.zip) return setZip(); const n = new THREE.Vector3, d = new THREE.Vector3, x = new THREE.Vector3, M = new THREE.Matrix4, p = new THREE.Vector3;
      const put = (i, v, o, sign, hide, E = S) => { n.fromArray(E.Q, 3 * v); p.fromArray(E.P, 3 * v); d.fromArray(S.P, 3 * o).sub(p).multiplyScalar(sign); d.addScaledVector(n, -d.dot(n)).normalize(); x.crossVectors(d, n); M.makeBasis(x, d, n); p.addScaledVector(n, lift); M.setPosition(p); if (hide ||= E === S && hd[v] > .5) M.scale(new THREE.Vector3(0, 0, 0)); discs.setMatrixAt(i, M); threads.setMatrixAt(i, M); spots[i].copy(p); spots[i].n = n.clone(); if (hide) spots[i].y = -9; };
      at.forEach((b, i) => { if (!i && neat()) return put(0, me.open[0] ? C.sew : C.hole, b.below, b.sign, false, C); const v = me.open[i] ? b.sew : b.hole; put(i, v, b.below, b.sign, tk && tk[D.btn[i][1]] > .5 && S.P[3 * v + 1] < WAIST); });
      cuffs.forEach((c, k) => { const folded = dist(S.P, c.hole, c.holeD) < .002, rolled = dist(S.P, c.rsew, c.rsewD) > .004; if (rolled || folded) put(nb + k, c.rsew, c.rsewD, 1, !rolled); else me.cuff[k] ? put(nb + k, c.hole, c.holeD, 1) : put(nb + k, c.sew, c.sewD, 1); });
      const own2 = tipsC.length && neat(), E2 = own2 ? C : S; (own2 ? tipsC : tips).forEach(([v, b], k) => { n.fromArray(E2.Q, 3 * v); p.fromArray(E2.P, 3 * v); d.fromArray(E2.P, 3 * b).sub(p).multiplyScalar(-1); d.addScaledVector(n, -d.dot(n)).normalize(); x.crossVectors(d, n); M.makeBasis(x, d, n).scale(new THREE.Vector3(.82, .82, .82)); M.setPosition(p.addScaledVector(n, lift)); discs.setMatrixAt(nb + 2 + k, M); threads.setMatrixAt(nb + 2 + k, M); });
      discs.instanceMatrix.needsUpdate = threads.instanceMatrix.needsUpdate = true; };
    const soften = t => { let a = Float32Array.from(t); if (t.every(x => !x)) return a; const c = new Float32Array(a.length); for (let i = 0; i < X.si.length; i++) c[X.si[i]]++; for (let k = 0; k < 5; k++) { const b = new Float32Array(a.length); for (let i = 0; i < X.si.length; i += 2) { const x = X.si[i], y = X.si[i + 1]; b[x] += a[y]; b[y] += a[x]; } for (let i = 0; i < a.length; i++) if (c[i]) a[i] = .4 * a[i] + .6 * b[i] / c[i]; } return a; };
    const zipped = Array.from(D.zip || [], z => [z[0], z[1]]), cloth = { tri: X.tri, sv: X.sv, pan: X.pan, si: X.si, sl: X.sl, zip: zipped }, neck = new Uint8Array(X.pos.length / 3), inert = new Uint8Array(neck.length); for (let i = 0; i < X.sv.length; i++) if (X.pan[i] === 7 || X.pan[i] === 8) neck[X.sv[i]] = 1;
    const G = { id, D, S, spots, parts, knit, nb, zip: o.zip, plain: o.plain, neck, resting: true, next: null, p: Float32Array.from(X.pos), ver: 0 }; let gen = 0, wore = me.down.join(), pose0 = 'rest', done = null;
    G.depth = () => depth(cloth, G.p, gone(G.p));
    G.sheet = (press, p = G.p, bare) => {                              // what an outer layer has to lie on: my visible cloth
      const n = new Float32Array(p.length), g = gone(p), skip = Uint8Array.from(neck); for (let i = 0; i < skip.length; i++) if (press?.[i] === 1 || (bare || o.plain) && G.cls[i] % 3) skip[i] = 1;
      if (o.plain) { const f = field(posed()); for (let i = 0; i < skip.length; i++) if (Math.abs(p[3 * i]) > .12 && p[3 * i + 1] < 1.34 && f.at(p[3 * i], p[3 * i + 1], p[3 * i + 2]) > .012) skip[i] = 1; }      // loose folds at the sides are pressed flat
      for (let t = 0; t < X.tri.length; t += 3) { if (g(X.pan[X.tri[t]])) continue; const a = 3 * X.sv[X.tri[t]], b = 3 * X.sv[X.tri[t + 1]], c = 3 * X.sv[X.tri[t + 2]], ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], uz = p[b + 2] - p[a + 2], vx = p[c] - p[a], vy = p[c + 1] - p[a + 1], vz = p[c + 2] - p[a + 2], x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx; for (const q of [a, b, c]) { n[q] += x; n[q + 1] += y; n[q + 2] += z; } }
      for (let i = 0; i < n.length; i += 3) { const l = Math.hypot(n[i], n[i + 1], n[i + 2]); if (l > 1e-9) { n[i] /= l; n[i + 1] /= l; n[i + 2] /= l; } } return { p, n, skip }; };
    G.cover = mark => { const a = S.g.attributes.hd; a.array.set(S.scalar(mark)); a.needsUpdate = true; if (C) { const h = C.g.attributes.hd; for (let j = 0; j < C.R; j++) h.array[j] = 0; h.needsUpdate = true; } setButtons(); };
    let w = null; const start = () => { w = new Worker('worker.js', { type: 'module' });
    w.onerror = e => { $('load').classList.remove('gone'); $('msg').textContent = 'The cloth could not start in this browser'; console.error(e.message); };
    w.onmessage = e => { const m = e.data; if (m.gen !== gen) return; if (m.tuck) { tk = m.tuck; const a = S.g.attributes.tk; a.array.set(S.scalar(soften(tk))); a.needsUpdate = true; } else if (m.p) { G.next = m.p; if (m.zip) G.zipAt = m.zip; } else { G.resting = true; done?.(true); done = null; } };
    w.postMessage({ init: 1, hold: own && G.own.p, D: { p: X.pos, S: [X.si, X.sl], B: [X.bi, X.bl, X.bk], zip: D.zip, collar: D.collar, arms: D.arms, cut: D.cut, qw: D.qw, info: Array.from(X.info), btn: D.btn, push: D.push, off: D.off, bend: D.bend, cr: D.cr, lf: D.lf, rw: D.rw, zo: D.zo, hoodOff: D.hoodOff, V }, start: 12, ...figure(pose0), ...how() }); };
    const how = () => ({ open: V.map((_, i) => !!me.open[i]), tuck: G.tuck || me.tuck, down: me.down, cuff: me.cuff, V });
    const figure = q => { const F = moves[q]; return { B: { ...F.meta.sdfB, d: F.A.sdfB }, O: { ...F.meta.sdfO, d: F.A.sdfO } }; };
    // drape me over the layers beneath; settles only if something about me, them or the arms has changed
    // how far each thread runs across the body, for an oversized piece
    let across = null; const crosswise = () => { if (across) return across; const at = new Int32Array(neck.length).fill(-1); for (let i = 0; i < X.sv.length; i++) if (X.pan[i] < 5) at[X.sv[i]] = i; const f = (a, n) => Float32Array.from({ length: n }, (_, e) => { const i = at[a[2 * e]], j = at[a[2 * e + 1]]; if (i < 0 || j < 0 || X.pan[i] !== X.pan[j]) return 1; const x = X.uv[2 * i] - X.uv[2 * j], y = X.uv[2 * i + 1] - X.uv[2 * j + 1]; return 1 - .15 * x * x / (x * x + y * y || 1); }); return across = [f(X.si, X.sl.length), f(X.bi, X.bl.length)]; };
    const key = (under, press, pose) => JSON.stringify([me, G.slim ? 1 : 0, G.tuck || 0, under.map(u => u.id + u.ver), press ? Array.from(press).reduce((a, b, i) => (a * 31 + b * (i + 1)) % 1e9, 7) : 0, pose]);
    G.key = JSON.stringify([fresh(id), 0, 0, [], 0, pose0]);
    G.warm = () => { if (!w) start(); };
    G.settle = async (under, press, pose, frames) => {
      const k = key(under, press, pose); if (k === G.key && G.resting && !frames) return true; const was = G.press; G.press = press || inert; if (k !== G.key) G.ver++; G.key = k; const my = ++gen; G.resting = false; done?.(false); done = null;
      await Promise.all([move(pose0), move(pose)]); if (my !== gen) return false; if (!w) start();
      const msg = { ...how(), gen, frames: frames || (me.down.join() !== wore ? 250 : G.beneath && G.was === JSON.stringify(me) ? 110 : 190), press: G.press, ...(o.big ? { slim: !!G.slim, across: G.slim ? crosswise() : null } : {}), under: under.map(u => u.sheet(u.press, u.p, o.zip)) }; G.under = msg.under.map(u => ({ p: u.p, skip: u.skip })); wore = me.down.join(); G.was = JSON.stringify(me); if (pose !== pose0) { pose0 = pose; Object.assign(msg, figure(pose), { Wr: ARM[pose] }); } if (placed) { await move(placed.pose); if (my !== gen) return false; msg.set = { ...placed, ...figure(placed.pose), Wr: ARM[placed.pose] }; if (!msg.B) Object.assign(msg, figure(pose), { Wr: ARM[pose] }); placed = null; } w.postMessage(msg);
      return new Promise(ok => { done = ok; }); };
    // wear a drape worked out earlier; the cloth itself catches up when something changes
    G.tk = () => tk; G.own = own && { p: Float32Array.from(dn), fine };
    G.place = (p, t, pose) => { ++gen; done?.(false); done = null; G.next = null; G.p = p; tk = t; G.ver++; G.was = JSON.stringify(me); G.zipAt = o.zip ? stops(me) : 0; const a = S.g.attributes.tk; a.array.set(S.scalar(soften(tk))); a.needsUpdate = true; G.move = null; if (own) { fine.value = .3; let d = 0; for (let i = 0; i < p.length; i += 30) d = Math.max(d, Math.abs(p[i] - dn[i])); if (d < 1e-4) fine.value = .8; } placed = { p, pose, ...how() }; wore = me.down.join(); G.step(true); };
    G.adopt = (under, press, pose) => { G.press = press || inert; G.key = key(under, press, pose); G.under = under.map(u => ({ p: u.p, skip: u.sheet(u.press, u.p, o.zip).skip })); G.resting = true; };
    G.press = inert; G.under = []; G.cls = new Uint8Array(neck.length); for (let i = 0; i < X.sv.length; i++) { const q = X.pan[i]; if (neck[X.sv[i]]) G.cls[X.sv[i]] = 3; else if (q > 2) G.cls[X.sv[i]] = 2 - q % 2; }
    { const d = new Float32Array(neck.length).fill(1); for (let i = 0; i < X.sv.length; i++) if (X.pan[i] < 3 && G.cls[X.sv[i]] % 3) d[X.sv[i]] = 0; for (let q = 0; q < 6; q++) for (let e = 0; e < X.sl.length; e++) { const a = X.si[2 * e], b = X.si[2 * e + 1], l = X.sl[e]; if (d[a] > d[b] + l) d[a] = d[b] + l; else if (d[b] > d[a] + l) d[b] = d[a] + l; } G.cls.forEach((c, i) => { if (d[i] < .055) G.cls[i] = 3; }); }      // around the armhole anything goes
    G.rim = depth({ ...cloth, zip: [], pan: X.pan.map(q => q === 7 ? 8 : q) }, G.p, q => q !== 8);      // on the collar: distance from its outer edge
    G.shown = () => { const p = G.p, m = G.move; if (!m) return p; const o = new Float32Array(p.length); for (let i = 0; i < o.length; i++) o[i] = p[i] + m[i]; return o; };
    G.step = again => { if (!G.next && !again) return false; if (G.next) G.p = G.next; if (G.next && own) fine.value += (.3 - fine.value) * .12; const p = G.shown(); drawn(p); setButtons(); setTag(); G.next = null; return true; };
    drawn(X.pos); setButtons(); setTag();
    if (dn) { const f = fresh(id); G.place(Float32Array.from(dn), new Float32Array(neck.length), pose0); placed = { p: G.p, pose: pose0, open: V.map((_, i) => !!f.open[i]), tuck: f.tuck, down: f.down, cuff: f.cuff, V }; wore = f.down.join(); }      // sleeves down, worked out earlier
    for (const m of G.parts) m.visible = false;      // shown by dress(): it may arrive after the outfit has changed again
    return tops[id] = G; };

  // light: a window sun, plus sky samples that move a little every frame and are averaged
  const NS = phone ? 3 : 4, lights = []; const light = size => { const l = new THREE.DirectionalLight(0xffffff, 1); l.castShadow = true; l.shadow.mapSize.set(size, size); Object.assign(l.shadow.camera, { left: -1.05, right: 1.05, top: 1.05, bottom: -1.05, near: .5, far: 9 }); l.shadow.normalBias = .0009; l.shadow.bias = -.00012; l.target.position.set(0, .9, 0); scene.add(l, l.target); lights.push(l); return l; };
  const sun = light(phone ? 1536 : 2048); for (let i = 0; i < NS; i++) light(phone ? 768 : 1024);
  scene.add(new THREE.HemisphereLight('#fffaf2', '#cdb498', .62));
  const SUN = new THREE.Vector3(-.62, .62, .62).normalize(), WIN = new THREE.Vector3(-.86, .32, .40).normalize();
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(9, 9), new THREE.MeshLambertMaterial({ color: '#fff', blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.ZeroFactor, blendDst: THREE.SrcColorFactor, depthWrite: false, transparent: true })); floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; floor.renderOrder = -1; scene.add(floor);
  const halton = (i, b) => { let f = 1, r = 0; while (i > 0) { f /= b; r += f * (i % b); i = Math.floor(i / b); } return r; };
  const dir = new THREE.Vector3;
  let reach = 0; const focus = new THREE.Vector3;
  function near() { const h = Math.min(1.05, Math.max(.24, Math.max(v.h, Math.min(v.w, 1.1)) * .62)); focus.set(h > 1 ? 0 : v.cx, h > 1 ? .9 : v.cy, 0); for (const l of lights) { l.target.position.copy(focus); if (h !== reach) { Object.assign(l.shadow.camera, { left: -h, right: h, top: h, bottom: -h }); l.shadow.camera.updateProjectionMatrix(); } l.shadow.normalBias = .0004 + .0006 * h; } reach = h; }
  function aim(k) {                                   // k = 0: steady set, k > 0: jittered
    const E = [.62, .607, .588];
    const j = k ? [halton(k, 2) - .5, halton(k, 3) - .5] : [0, 0];
    dir.copy(SUN).add(new THREE.Vector3(j[0] * .42, j[1] * .42, -j[0] * .30)).normalize(); sun.position.copy(dir).multiplyScalar(4).add(sun.target.position); sun.color.setRGB(1, .945, .865); sun.intensity = 2.55;
    E[0] += sun.intensity * dir.y; E[1] += sun.intensity * dir.y * .945; E[2] += sun.intensity * dir.y * .865;
    for (let i = 0; i < NS; i++) {
      const q = k ? k * NS + i : i, a = k ? halton(q, 5) : (i + .5) / NS, b = k ? halton(q, 7) : (i * .618 + .15) % 1, y = .04 + .94 * a, r = Math.sqrt(1 - y * y), t = b * Math.PI * 2, l = lights[i + 1];
      dir.set(Math.cos(t) * r, y, Math.sin(t) * r); const w = Math.max(0, dir.dot(WIN)), L = (.40 + 2.5 * w ** 3) * 4.6 / NS; l.position.copy(dir).multiplyScalar(4).add(l.target.position); const warm = 1 - .5 * w; l.color.setRGB(1, .975 - .02 * warm, .965 - .07 * warm); l.intensity = L;
      E[0] += L * y; E[1] += L * y * l.color.g; E[2] += L * y * l.color.b;
    }
    floor.material.color.setRGB(Math.PI / E[0], Math.PI / E[1], Math.PI / E[2]).multiplyScalar(1 / 1);
  }

  // backdrop and averaging
  const tri = new THREE.BufferGeometry; tri.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
  const quad = (f, u, x) => { const s = new THREE.Scene, m = new THREE.Mesh(tri, new THREE.ShaderMaterial({ uniforms: u, vertexShader: 'varying vec2 v;void main(){v=position.xy*.5+.5;gl_Position=vec4(position.xy,1.,1.);}', fragmentShader: f, depthTest: false, depthWrite: false, ...x })); m.frustumCulled = false; s.add(m); return { s, u }; };
  const cam0 = new THREE.Camera;
  const back = quad('varying vec2 v;uniform sampler2D t;uniform sampler2D w;uniform vec4 r,q;uniform float a;void main(){vec2 R=r.xy+v*r.zw;R.y=abs(R.y);vec3 c=texture2D(t,clamp(R,.001,.999)).rgb;vec2 p=q.xy+v*q.zw;float k=p.x>0.&&p.x<1.&&p.y>0.&&p.y<1.?texture2D(w,p).r:0.;gl_FragColor=vec4(mix(c,vec3(.105,.050,.016),k*a),1.);}', { t: { value: room }, r: { value: new THREE.Vector4 }, w: { value: null }, q: { value: new THREE.Vector4 }, a: { value: 0 } });
  const words = {}, word = t => words[t] ||= (() => { const c = document.createElement('canvas'), g = c.getContext('2d'), f = '700 300px -apple-system,BlinkMacSystemFont,"SF Pro Display",Inter,"Helvetica Neue",system-ui,sans-serif'; g.font = f; g.letterSpacing = '-16px'; c.width = Math.ceil(g.measureText(t).width) + 24; c.height = 330; g.font = f; g.letterSpacing = '-16px'; g.fillStyle = '#000'; g.fillRect(0, 0, c.width, 330); g.fillStyle = '#fff'; g.textBaseline = 'alphabetic'; g.fillText(t, 12, 258); const x = new THREE.CanvasTexture(c); x.generateMipmaps = false; x.minFilter = THREE.LinearFilter; x.asp = c.width / 330; return x; })(), shot = { bg: null };
  const copy = quad('varying vec2 v;uniform sampler2D t;uniform float a;void main(){vec3 c=texture2D(t,v).rgb;bool ok=c.r>=0.&&c.r<1e3&&c.g>=0.&&c.g<1e3&&c.b>=0.&&c.b<1e3;gl_FragColor=vec4(ok?c:vec3(.4),a);}', { t: { value: null }, a: { value: 1 } }, { transparent: true });
  const show = quad('varying vec2 v;uniform sampler2D t;void main(){vec3 c=max(texture2D(t,v).rgb,0.);c=mix(c*12.92,1.055*pow(c,vec3(1./2.4))-.055,step(.0031308,c));float n=fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453);gl_FragColor=vec4(c+(n-.5)/255.,1.);}', { t: { value: null } });
  let rt, acc, lite, W = 0, H = 0, share = phone ? .8 : 1, pace = 0, late_ = 0; const cam = new THREE.PerspectiveCamera(25.2, 1, 1, 12); cam.position.set(0, 1.02, 5.6); cam.lookAt(0, .92, 0);
  const VH = 2 * 5.6 * Math.tan(25.2 * Math.PI / 360);
  const v = { yaw: 0, yawT: 0, zoom: 1, zoomT: 1, px: 0, py: 0, pxT: 0, pyT: 0 };
  function size() {
    const pr = Math.min(devicePixelRatio || 1, phone ? 2 : 1.75); const w = Math.round(innerWidth * pr), h = Math.round(innerHeight * pr); if (w === W && h === H) return; W = w; H = h; R.setSize(w, h, false); rt?.dispose(); acc?.dispose(); lite?.dispose(); lite = null;
    rt = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples: 4 }); acc = new THREE.WebGLRenderTarget(w, h, { type: THREE.FloatType, depthBuffer: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }); if (!R.extensions.has('EXT_float_blend') || !R.extensions.has('EXT_color_buffer_float')) acc.texture.type = THREE.HalfFloatType; dirty();
  }
  let line = 0; const floorLine = () => { const t = (innerWidth <= 1000 || innerWidth < innerHeight ? ['slots', 'prog', 'panel'] : ['dock', 'lookbar']).map(i => $(i).getBoundingClientRect()).filter(b => b.height && b.top > innerHeight * .4).map(b => b.top); return line = t.length ? Math.min(...t) : line || innerHeight * .8; };
  function frameView(jx, jy) {                        // which part of the room we look at, in metres at the figure
    const asp = W / H, small = innerWidth <= 1000 || asp < 1, img = asp < .95 ? tall || room : room || tall, IH = img === tall ? VH / (.6 / .483) ** -1 : VH, IW = IH * (img === tall ? .75 : 1.8), top = img === tall ? .655 * IH : .8665 * IH;
    const p = (innerHeight - floorLine() + 6) / innerHeight; let h = Math.min(small ? 1.86 / (1 - p - .1) : Math.min(VH, 1.84 / (1 - p - .07)), IW / asp);
    let cx = 0, cy = h * (.5 - p) - (small ? -.09 : .085);
    h /= v.zoom; const k = 1 - 1 / v.zoom; cx = cx / v.zoom + v.px * k; cy = cy * (1 - k) + (small ? 1.24 - .5 * p * h / v.zoom : 1.24) * k + v.py * k; const w = h * asp;
    const lim = (c, half, lo, hi) => hi - lo < 2 * half ? (lo + hi) / 2 : Math.min(hi - half, Math.max(lo + half, c)); cx = lim(cx, w / 2, -IW / 2, IW / 2); cy = lim(cy, h / 2, top - IH - (small ? .75 : .3), top);      // on a short screen the plain floor goes on below the picture
    back.u.t.value = shot.bg || img; { const W0 = word(view === 'looks' && look1()?.name || ART[outer()]), full = Math.min(h * v.zoom, VH) * asp, ww = Math.min(1.75, full * .84), wh = ww / W0.asp, y0 = (small ? 1.50 : 1.36) + fig.position.y - wh * .5; back.u.w.value = W0; back.u.q.value.set((cx - w / 2 + ww / 2) / ww, (cy - h / 2 - y0) / wh, w / ww, h / wh); } back.u.r.value.set((cx - w / 2 + IW / 2) / IW, (cy - h / 2 - (top - IH)) / IH, w / IW, h / IH);
    const F = H / h; cam.aspect = 1; cam.setViewOffset(VH * F, VH * F, (cx - w / 2 + VH / 2) * F + jx, (.92 + VH / 2 - cy - h / 2) * F + jy, W, H); v.mpp = h / innerHeight; v.cx = cx; v.cy = cy; v.w = w; v.h = h;
  }
  let n = 0, moving = 0; const MAX = phone ? 48 : 96; const dirty = () => { n = 0; };
  function draw() {
    const k = moving > 0 ? 0 : n; const j = k ? [halton(k, 2) - .5, halton(k, 3) - .5] : [0, 0];
    UH.value = k ? halton(k, 11) : .22; frameView(...j); near(); fig.rotation.y = v.yaw; aim(k);
    if (moving > 0) {                                 // turning: one lighter picture straight to the screen; the fine one follows when it stops
      lite ||= new THREE.WebGLRenderTarget(Math.round(W * share), Math.round(H * share), { type: THREE.HalfFloatType, samples: 4 });
      R.setRenderTarget(lite); R.clear(); R.render(back.s, cam0); R.render(scene, cam); R.setRenderTarget(null); show.u.t.value = lite.texture; R.render(show.s, cam0); n = 1; return;
    }
    R.setRenderTarget(rt); R.clear(); R.render(back.s, cam0); R.render(scene, cam);
    R.setRenderTarget(acc); copy.u.t.value = rt.texture; copy.u.a.value = k ? 1 / (k + 1) : 1; R.render(copy.s, cam0);
    R.setRenderTarget(null); show.u.t.value = acc.texture; R.render(show.s, cam0); n = k + 1;
  }
  // ---------- controls
  let G = null, run = 0, tidy = 0, moved = 0; const sides = ['Front', 'Back', 'Left', 'Right'], wear = () => { settle(); paint(); keep(); }, stack = () => outfit.tops.map(k => tops[k]).filter(Boolean);
  // each layer hides what lies well inside it, and keeps what is near its edges from poking through
  const field = q => field[q] ||= new SDF(moves[q].A.sdfB.buffer, moves[q].meta.sdfB);
  function hide() {
    const L = stack(), body = L.length > 1 && field(posed()), deep = L.map((g, i) => i ? g.depth() : null), out = [];
    for (let i = L.length - 1; i >= 0; i--) { const g = L[i], m = new Uint8Array(g.neck.length), mv = i < L.length - 1 ? new Float32Array(g.p.length) : null;
      for (const o of out) { if (o.zip) g.cls.forEach((c, k) => { if (c % 3) m[k] = 1; }); { const k = (w, only) => covered(g.p, o.p, o.d, m, w, .05, o.n, only, g.cls, o.k); if (o.zip) k(.05, null); else if (g.plain) { const c = Uint8Array.from(g.cls, (_, q) => +(Math.abs(g.p[3 * q]) < .11 && g.p[3 * q + 2] > 0)); k(.052, c); k(.03, c.map(q => 1 - q)); } else k(.03, null); } covered(g.p, o.p, o.c, m, .012, .025, null, g.neck); covered(g.p, o.p, o.e, m, .008, .03, o.n, g.neck); tuckIn(g.p, mv, o.p, o.n, o.d, body, g.cls, o.k); }
      const had = g.move; g.move = mv; if (mv || had) g.step(true); if (mv || g.was) g.cover(m); g.was = !!mv;
      if (i) { const p = g.shown(), d = deep[i], c = Float32Array.from(d, (x, k) => g.neck[k] ? g.rim[k] : -1); out.push({ zip: g.zip, p, d, c, k: g.cls, e: d.map((x, k) => g.neck[k] && g.rim[k] >= 0 ? -1 : x), n: outward(p, g.sheet(null, p).n, body, g.cls, g.neck) }); } }
    moved = 0; dirty();
  }
  // every layer drapes over the ones beneath at the same time; one that started from an old shape gets a short second go
  const shifted = (a, b, skip) => { let m = 0, n = 0; for (let i = 0; i < a.length; i += 3) if (!skip[i / 3]) { n++; if ((a[i] - b[i]) ** 2 + (a[i + 1] - b[i + 1]) ** 2 + (a[i + 2] - b[i + 2]) ** 2 > 9e-6) m++; } return m > n * .04; };
  const drapes = new Map, tag_ = () => sign({ ...outfit, belt: '', off: [] });      // outfits already draped
  async function settle(frames, ready) {
    const me = ++run, L = stack(), pose = posed(); tidy = 1;
    let tuck = [0, 0, 0, 0]; for (let i = L.length - 1; i >= 0; i--) { const t = outfit.worn[L[i].id].tuck, all = t.map((x, q) => +(x || tuck[q])); L[i].tuck = all.some((x, q) => +x !== +t[q]) ? all : null; tuck = all; }
    if (ready) { L.forEach((g, i) => g.place(ready[i].p, ready[i].t, pose)); }
    const deep = L.map((g, i) => i ? g.depth() : null), press = L.map((g, i) => { if (i === L.length - 1) return null; const m = new Uint8Array(g.neck.length); for (let j = i + 1; j < L.length; j++) covered(g.p, L[j].p, deep[j], m); g.neck.forEach((x, k) => { if (x) m[k] = 0; });
      for (let j = i + 1; j < L.length; j++) if (L[j].knit) { const o = L[j]; let low = 9; for (let k = 0; k < o.cls.length; k++) if (!o.cls[k] && o.p[3 * k + 1] < low) low = o.p[3 * k + 1]; for (let k = 0; k < m.length; k++) if (!m[k] && !g.cls[k] && g.p[3 * k + 1] > low - .005 && g.p[3 * k + 1] < low + .075) m[k] = 2; }      // a ribbed hem holds the cloth beneath it flat
      return m; });
    if (ready) { L.forEach((g, i) => g.adopt(L.slice(0, i), press[i], pose)); tidy = 2; return; }
    let ok = []; for (let i = 0; i < L.length && me === run; i++) { L[i].beneath = i < L.length - 1; L[i].slim = !!TOPS[L[i].id].big && L.slice(i + 1).some(g => !TOPS[g.id].last && !TOPS[g.id].big); ok[i] = await L[i].settle(L.slice(0, i), press[i], pose, frames); if (!ok[i]) break; if (L[i].next) L[i].p = L[i].next; }      // from the inside out: a layer goes over cloth that already lies flat
    if (me !== run) return;
    for (let pass = 0; pass < 2 && me === run && ok.every(Boolean); pass++) { const again = L.map((g, i) => g.under.some((u, k) => shifted(u.p, L[k].p, u.skip)) && g.settle(L.slice(0, i), press[i], pose, 80)); if (!again.some(Boolean)) break; ok = await Promise.all(again.map(x => x || true)); }
    const o = L.length === 1 && L[0].own; if (o && me === run && ok.every(Boolean) && tidy && JSON.stringify(outfit.worn[L[0].id]) === JSON.stringify(fresh(L[0].id))) {
      const g = L[0], a = Float32Array.from(g.next || g.p); for (let f = 1; f <= 18 && me === run; f++) { await new Promise(requestAnimationFrame); if (me !== run) return; const k = f / 18, m = k * k * (3 - 2 * k); g.next = a.map((x, i) => x + (o.p[i] - x) * m); o.fine.value = .3 + .5 * m; }
      if (me !== run) return; g.place(Float32Array.from(o.p), new Float32Array(g.neck.length), pose); g.adopt([], null, pose); }
    if (me === run) { tidy = 2; if (ok.every(Boolean)) { const k = tag_(); drapes.delete(k); drapes.set(k, L.map(g => ({ p: g.next || g.p, t: g.tk() || new Float32Array(g.neck.length) }))); if (drapes.size > 14) drapes.delete(drapes.keys().next().value); } }
  }
  $('sides').innerHTML = sides.map((x, i) => `<button data-i="${i}">${x}</button>`).join('');
  $('arms').innerHTML = ['Left', 'Right'].map((x, i) => `<button data-i="${i}" aria-label="${x} sleeve">${x}<b></b></button>`).join('') + ['Left', 'Right'].map((x, i) => `<button data-c="${i}" aria-label="${x} cuff">${x[0]} cuff</button>`).join('');
  const card = (k, o, on) => `<button data-k="${k}" aria-label="${o.name}" aria-pressed="${on}"><span class="pic"><img src="th_${k}.webp" alt=""></span><b>${o.short}</b></button>`, esc = (q, k) => document.querySelector(`${q}[data-slot="${k}"]`);
  let how = '';                                      // in words: how the picked top is worn
  function paint() {
    const up = G.knit ? 'Pushed' : 'Rolled';
    [...$('arms').children].forEach((b, i) => { const k = i % 2, t = b.querySelector('b'); if (i < 2) { b.setAttribute('aria-pressed', state.down[k]); t.textContent = state.down[k] ? 'down' : 'up'; b.setAttribute('aria-label', `${k ? 'Right' : 'Left'} sleeve ${state.down[k] ? 'down' : up.toLowerCase() + ' up'}`); } else { b.hidden = G.knit || !state.down[k]; b.setAttribute('aria-pressed', state.down[k] && state.cuff[k]); b.setAttribute('aria-label', `${k ? 'Right' : 'Left'} cuff ${state.cuff[k] ? 'buttoned' : 'undone'}`); } });
    for (const b of $('roll').children) { b.setAttribute('aria-pressed', state.down.every(d => +d === +b.dataset.d)); b.setAttribute('aria-label', +b.dataset.d ? 'Both sleeves down' : `Both sleeves ${up.toLowerCase()} up`); }
    const zip = G.zip, open = state.open.filter(Boolean).length; $('panel').classList.toggle('zip', !!zip); $('panel').classList.toggle('plain', !!G.plain); if (G.plain && /[bs]/.test($('panel').dataset.tab)) tab('t'); $('fast').textContent = $('tabs').firstElementChild.textContent = zip ? 'Zip' : 'Buttons'; $('whom').textContent = TOPS[outfit.pick].short; $('count').textContent = zip ? '' : open ? `${state.open.length - open} of ${state.open.length} fastened` : 'All fastened'; if (zip) { if (/[st]/.test($('panel').dataset.tab)) tab('b'); $('slide').value = 12 - Math.max(1, open); for (const b of $('zip').children) b.setAttribute('aria-pressed', +b.dataset.z === Math.max(1, open)); }
    [...$('btns').children].forEach((b, i) => b.setAttribute('aria-pressed', !state.open[i])); $('all').textContent = state.open.every(Boolean) ? 'Fasten all' : 'Undo all';
    [...$('sides').children].forEach((b, i) => { b.setAttribute('aria-pressed', !!state.tuck[i]); b.setAttribute('aria-label', `${sides[i]} ${state.tuck[i] ? 'tucked in' : 'out'}`); });
    for (const b of $('tuck').children) b.setAttribute('aria-pressed', b.dataset.t === state.tuck.join(''));
    const T = state.tuck, t = T.every(Boolean) ? 'tucked in all round' : T.join('') === '1000' ? 'front tucked in' : T.some(Boolean) ? 'partly tucked in' : 'worn loose', d = state.down;
    how = G.plain ? t[0].toUpperCase() + t.slice(1) : zip ? open >= 12 ? 'Worn open' : open < 2 ? 'Zipped up' : 'Partly zipped' : (d[0] !== d[1] ? 'One sleeve ' + up.toLowerCase() + ' up' : d[0] ? 'Sleeves down' : 'Sleeves ' + up.toLowerCase() + ' up') + ', ' + t; pose(); dirty();
    list();
  }
  // ---------- the three sections: Try on, Suggested, Wardrobe
  const svg = d => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`, CROSS = svg('M7 7l10 10M17 7L7 17'), LEFT = svg('M15 5l-7 7 7 7'), RIGHT = svg('M9 5l7 7-7 7'), PLUS = svg('M12 5v14M5 12h14'), STACK = svg('M12 4l8.500 4.300L12 12.600 3.500 8.300zM4 12.300l8 4.100 8-4.100M4 16.200l8 4.100 8-4.100'), NAMES = ['Top', 'Layer', 'Outer'];
  let view = 'try', at = 0, mode = 'cards', shelf = 'work', idea = 0, mine = null, kept = [];       // at: 0, 1, 2 (which top), legs, feet or order
  try { const s = JSON.parse(localStorage.getItem('wardrobe3d-looks')); if (Array.isArray(s)) kept = s.map(l => TROUSERS[l?.bottom] ? l : { ...l, bottom: 'jeans' }).filter(l => l?.tops?.length && l.tops.every(k => TOPS[k]) && TROUSERS[l.bottom] && SHOES[l.shoes]); } catch {}
  waiting = () => mine; const small = () => innerWidth <= 1000 || innerWidth < innerHeight, rack = () => shelf === 'saved' ? kept : LOOKS.filter(l => l.for === shelf), look1 = () => rack()[idea], nth = d => { const r = rack(); return LOOKS.indexOf(r[(idea + d) % r.length]); };      // Suggested: one rack per occasion, and what was saved
  const dup = o => JSON.parse(JSON.stringify(o)), sign = o => [...o.tops, o.bottom, o.shoes, ...o.tops.map(k => JSON.stringify(o.worn[k])), ...(o.belt ? [o.belt] : []), ...(o.off?.length ? ['off ' + bared(o)] : [])].join('|');
  const full = l => ({ tops: l.tops, bottom: l.bottom, shoes: l.shoes || 'loafer', belt: BELTS[l.belt] ? l.belt : '', off: bared(l), worn: Object.fromEntries(l.tops.map(k => { const f = fresh(k), w = l.worn?.[k] || {}; return [k, { ...f, ...w, open: (w.open || f.open).map(Boolean), tuck: [...(w.tuck || f.tuck)], down: (w.down || f.down).map(Boolean) }]; })) });
  const put = (o, bake) => { for (const k of o.tops) Object.assign(outfit.worn[k], dup(o.worn[k])); return dress(o.tops, o.bottom, o.shoes, bake, o.belt || '', o.off || []); };
  const found = o => kept.findIndex(l => sign(full(l)) === sign(o)), store = () => { try { localStorage.setItem('wardrobe3d-looks', JSON.stringify(kept)); } catch {} };
  function heart(o, name) {                          // keep a look, or let it go again
    const i = found(o); if (i >= 0) kept.splice(i, 1); else { let n = 1; while (kept.some(l => l.name === 'My look ' + n)) n++; kept.push({ name: name || 'My look ' + n, tops: [...o.tops], bottom: o.bottom, shoes: o.shoes, ...(o.belt ? { belt: o.belt } : {}), ...(o.off?.length ? { off: [...o.off] } : {}), worn: dup(Object.fromEntries(o.tops.map(k => [k, o.worn[k]]))) }); }
    store(); say(i >= 0 ? 'Removed from Saved' : 'Saved. Find it under Suggested'); return i < 0;
  }
  let hush = 0; const say = (t, ms = 2600) => { $('toast').textContent = t; $('toast').classList.add('on'); clearTimeout(hush); hush = setTimeout(() => $('toast').classList.remove('on'), ms); };
  const fill = (el, html) => { if (el.dataset.html === html) return; const f = el.contains(document.activeElement) && document.activeElement.dataset.f; el.innerHTML = html; el.dataset.html = html; if (f) (el.querySelector(`[data-f="${f}"]:not(:disabled)`) || el.querySelector('button:not(:disabled)'))?.focus({ preventScroll: true }); };
  const slotNow = () => typeof at === 'number' ? !gone('top') && outfit.tops[at] : at === 'legs' ? !gone('legs') && outfit.bottom : at === 'feet' ? !gone('feet') && outfit.shoes : at === 'belt' ? outfit.belt : '';
  const piece = k => TOPS[k] || TROUSERS[k] || SHOES[k] || BELTS[k];

  function list() {                                  // redraw whatever section is open
    const T = outfit.tops, n = T.length; document.body.dataset.view = view; document.body.dataset.mode = at === 'order' ? 'order' : mode; document.body.dataset.at = at;
    for (const b of $('views').children) b.setAttribute('aria-pressed', b.dataset.v === view);
    $('look').hidden = view === 'closet'; if (view === 'try') tryOn(T, n); else if (view === 'looks') suggested(T); else closet();
  }
  const title = (a, b) => { $('name').textContent = a; $('with').textContent = b; }, saved_ = on => { for (const b of [$('save'), $('save2')]) { b.setAttribute('aria-pressed', on); b.setAttribute('aria-label', on ? 'Remove this look from Saved' : 'Save this look'); b.querySelector('span').textContent = on ? 'Saved' : 'Save'; } };
  const rid = k => `<button class="rid" data-rid data-f="rid" aria-label="Take off the ${piece(k).name.toLowerCase()}" title="Take off">${CROSS}</button>`;      // one tap takes the chosen piece off
  function tryOn(T, n) {
    if (typeof at === 'number' && at > n) at = n; if (at === 1 && gone('top')) at = 0; if (at === 'belt' && gone('legs')) at = 'legs'; const sortable = T.filter(k => !TOPS[k].last).length > 1; if (at === 'order' && !sortable) { at = 0; document.body.dataset.mode = mode; document.body.dataset.at = at; }
    const top = typeof at === 'number', k = slotNow(), S = [...(gone('top') ? [[0, 'Add top']] : [...T.map((x, i) => [i, NAMES[i], x]), ...(n < MOST ? [[n, 'Add layer']] : [])]), gone('legs') ? ['legs', small() ? 'Trousers' : 'Add trousers'] : ['legs', 'Trousers', outfit.bottom], ...(gone('legs') ? [] : [['belt', outfit.belt ? 'Belt' : 'Add belt', outfit.belt]]), gone('feet') ? ['feet', 'Add shoes'] : ['feet', 'Shoes', outfit.shoes], ...(sortable ? [['order', 'Order']] : [])];
    fill($('slots'), S.map(([s, x, k]) => `<button data-s="${s}" data-f="${s}" aria-pressed="${s === at}" aria-label="${k ? x + ': ' + piece(k).name + '. Change it' : s === 'order' ? 'Order of the layers' : s === 'belt' ? 'Add a belt' : s === 'legs' ? 'Add trousers' : s === 'feet' ? 'Add shoes' : s === 0 ? 'Add a top' : 'Add a layer'}"${k ? '' : ` class="${s === 'order' ? 'seq' : 'add'}"`}><i>${k ? `<img src="th_${k}.webp" alt="" draggable="false">` : s === 'order' ? STACK : PLUS}</i><b>${x}</b></button>${k && s === at ? rid(k) : ''}`).join('')); if (small()) $('slots').querySelector('[aria-pressed=true]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    if (top && k && outfit.pick !== k && tops[k]) return choose(k);      // words and controls always belong to the slot that is open
    const wearing = top && k; $('panel').classList.toggle('bare', !wearing); if (!wearing && mode === 'wear') { mode = 'cards'; styling(false); document.body.dataset.mode = at === 'order' ? 'order' : mode; } $('adjust').setAttribute('aria-pressed', mode === 'wear');
    const o = k && piece(k); title(o ? o.name : at === 'order' ? 'Layer order' : at === 'belt' ? 'Add a belt' : at === 'legs' ? 'Add trousers' : at === 'feet' ? 'Add shoes' : at === 0 ? 'Add a top' : 'Add a layer', wearing ? how : o ? o.note : at === 'order' ? 'Left is underneath, right is on top' : at === 'belt' ? 'It goes through the loops of your trousers' : at === 'legs' || at === 'feet' ? 'Pick a pair' : at === 0 ? 'Pick one to start with' : 'Pick what goes over it'); hint();
    $('save').hidden = false; saved_(found(outfit) >= 0);
    if (at === 'order') order_(T, n); else cards();
  }
  // the belt: say why it cannot be seen, and offer the way out
  function hint() {
    const b = $('tip'), on = view === 'try' && at === 'belt' && outfit.belt, none = on && !loopsOf(outfit.bottom), loose = on && !none && seen < .5 && outfit.tops.some(k => !TOPS[k].last && outfit.worn[k].tuck.some(x => !x)); b.hidden = !(none || loose); b.disabled = !!none; b.textContent = none ? 'These trousers have no belt loops' : 'Tuck in to show the belt'; }
  $('tip').onclick = () => { for (const k of outfit.tops) if (!TOPS[k].last) outfit.worn[k].tuck = [1, 1, 1, 1]; wear(); };
  // ---------- cards to swipe: the piece being worn is in the middle
  let deck = [], pos = 0, goal = 0, spin = 0, swipe = null, late = 0, sig = '';
  const cards = () => {
    const top = typeof at === 'number', L = top ? TOPS : at === 'legs' ? TROUSERS : at === 'belt' ? BELTS : SHOES, now = slotNow() || 'none';
    const ids = [...(top && at > 0 || at === 'belt' || now === 'none' ? ['none'] : []), ...Object.keys(L).filter(k => !top || k === now || gone('top') || !outfit.tops.includes(k))], s = at + (now === 'none') + ids.join(); $('deck').setAttribute('aria-label', top ? NAMES[at] + ', choose a top' : at === 'legs' ? 'Trousers' : at === 'belt' ? 'Belt' : 'Shoes');
    if (s !== sig) { sig = s; deck = ids; $('deck').innerHTML = ids.map(k => k === 'none' ? `<button class="card glass none" data-k="none"><i>${svg('M5.600 5.600l12.800 12.800M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z')}</i><b>${now !== 'none' ? 'Take off' : at === 'belt' ? 'No belt' : at === 'legs' ? 'No trousers' : at === 'feet' ? 'No shoes' : at === 0 ? 'No top' : 'No layer'}</b></button>` : `<button class="card glass" data-k="${k}" aria-label="${L[k].name}"><img src="th_${k}.webp" alt="" draggable="false"><b>${L[k].short}</b></button>`).join('') + (now === 'none' ? '' : rid(now)); pos = goal = ids.indexOf(now); }
    else if (!swipe && !late) goal = close_(ids.indexOf(now));
    lay();
  };
  const loops = () => deck.length > 2, mod = i => (i % deck.length + deck.length) % deck.length, close_ = i => { if (!loops()) return i; const n = deck.length; return i + Math.round((goal - i) / n) * n; };
  function lay() {
    cancelAnimationFrame(spin); const n = deck.length, sm = small(), W = innerWidth, g1 = Math.min(W * .21, 330), g2 = Math.min(150, (W / 2 - g1 - 90)), cur = mod(Math.round(goal));
    if (!swipe) { const d = goal - pos; pos = Math.abs(d) < .004 || still ? goal : pos + d * .2; }
    [...$('deck').querySelectorAll('.card')].forEach((e, i) => { let d = i - pos; if (loops()) d -= Math.round(d / n) * n; const a = Math.abs(d), s = Math.sign(d) || 1, far = loops() ? Math.min(1, Math.max(0, (n / 2 - a) * 3)) : 1;
      const two = n === 2;                      // only two to choose from: one either side, the worn one marked
      const x = two ? (i - .5) * (sm ? 108 : 2 * g1) : sm ? d * 108 : s * (a < 1 ? g1 * (.55 + .45 * a) : g1 + (a - 1) * g2), k = sm || two ? 1 : a < 1 ? .8 + .2 * a : 1 - Math.min(2, a - 1) * .2, o = two ? 1 : far * (sm ? 1 : Math.min(1, Math.max(0, (a - .35) * 2)) * Math.min(1, Math.max(0, (g2 > 90 ? 2.7 : 1.7) - a) * 2)); e.style.transform = `translate(${x}px,0) scale(${k})`; e.style.opacity = o; e.style.zIndex = 9 - Math.round(a * 2);
      const seen = o > .3 && (sm ? Math.abs(x) < W / 2 : two || i !== cur); e.style.pointerEvents = seen ? '' : 'none'; e.tabIndex = seen ? 0 : -1; e.setAttribute('aria-hidden', !seen); e.style.visibility = o < .02 || sm && Math.abs(x) > W / 2 + 60 ? 'hidden' : ''; e.setAttribute('aria-pressed', i === cur); }); const rd = $('deck').querySelector('.rid'); if (rd) rd.hidden = !!swipe || Math.abs(goal - pos) > .01 || deck[cur] !== slotNow();
    for (const b of document.querySelectorAll('.nudge')) { b.hidden = sm || n <= (g2 > 90 ? 5 : 3); b.style.transform = `translateX(${b.dataset.step * (g1 + g2 + 100)}px)`; }
    if (pos !== goal && !swipe) spin = requestAnimationFrame(lay);
  }
  const turnTo = (i, wait = 420) => { goal = loops() ? i : Math.max(0, Math.min(deck.length - 1, i)); lay(); clearTimeout(late); late = setTimeout(() => { late = 0; const k = deck[mod(goal)]; if (k !== (slotNow() || 'none')) put_(k); }, wait); };      // several quick swipes only change the clothes once
  for (const b of document.querySelectorAll('.nudge')) b.onclick = () => turnTo(goal + +b.dataset.step);
  function put_(k) {
    const flag = (x, on) => [...outfit.off.filter(y => y !== x), ...(on ? [x] : [])], none = k === 'none';
    if (at === 'legs') return dress(outfit.tops, none ? outfit.bottom : k, outfit.shoes, null, outfit.belt, flag('legs', none)); if (at === 'feet') return dress(outfit.tops, outfit.bottom, none ? outfit.shoes : k, null, outfit.belt, flag('feet', none)); if (at === 'belt') return dress(outfit.tops, outfit.bottom, outfit.shoes, null, k === 'none' ? '' : k);
    const t = [...outfit.tops]; if (none && t.length === 1) return at ? 0 : dress(t, outfit.bottom, outfit.shoes, null, outfit.belt, flag('top', true)); if (none) t.splice(at, 1); else t[at] = k; return change(t, k, flag('top', false));
  }
  const change = async (t, k, off = outfit.off) => { t = order(t.filter(Boolean)); if (!t.length) return; if (k && t.includes(k)) outfit.pick = k; const top = typeof at === 'number'; if (top && k !== 'none') at = Math.max(0, t.indexOf(k)); await dress(t, outfit.bottom, outfit.shoes, null, outfit.belt, off); };
  const takeOff = () => { clearTimeout(late); late = 0; const k = slotNow(); if (!k) return; put_('none'); say(`${piece(k).short} off`); };
  $('deck').onpointerdown = e => { if (e.button || e.target.closest('.rid')) return; swipe = { x: e.clientX, p: pos, m: 0, t: performance.now(), v: 0, l: e.clientX, k: e.target.closest('.card')?.dataset.k }; };
  addEventListener('pointermove', e => { if (!swipe) return; const dx = e.clientX - swipe.x, t = performance.now(); swipe.m = Math.max(swipe.m, Math.abs(dx)); if (swipe.m < 5) return; swipe.v = .7 * swipe.v + .3 * (e.clientX - swipe.l) / Math.max(1, t - swipe.t); swipe.l = e.clientX; swipe.t = t; pos = swipe.p - dx / (small() ? 108 : 190); if (!loops()) pos = Math.max(-.35, Math.min(deck.length - .65, pos)); lay(); });
  const letGo = e => { if (!swipe) return; const s = swipe; swipe = null; if (s.m >= 5) { const v = performance.now() - s.t < 60 ? s.v : 0; let i = Math.round(pos - v * 55 / (small() ? 108 : 190)); if (i === Math.round(s.p) && Math.abs(pos - s.p) > .28) i += Math.sign(pos - s.p); turnTo(i); } else if (e.type === 'pointercancel') lay(); };
  let dragged = -1e9; addEventListener('pointerup', e => { if (swipe && swipe.m >= 5) dragged = performance.now(); letGo(e); }); addEventListener('pointercancel', letGo);
  $('deck').onclick = e => { if (e.target.closest('.rid')) return takeOff(); const b = e.target.closest('.card'); if (!b || performance.now() - dragged < 90) return; const i = deck.indexOf(b.dataset.k), n = deck.length; let d = i - goal; if (loops()) d -= Math.round(d / n) * n; turnTo(goal + d, 60); };
  // ---------- the order the tops go on
  function order_(T, n) {
    fill($('order'), (n > 1 ? '<ol>' + T.map((k, i) => { const o = TOPS[k], up = i < n - 1 && !TOPS[T[i + 1]].last, down = i > 0 && !o.last; return `<li data-k="${k}"><img src="th_${k}.webp" alt="" draggable="false"><span><small>${i === 0 ? 'Underneath' : i === n - 1 ? 'On top' : 'In between'}</small><b>${o.short}</b></span><div>${o.last ? '<em>Stays on top</em>' : `<button class="round" data-m="-1" data-f="${k}-" aria-label="Move the ${o.name.toLowerCase()} closer to the body" ${down ? '' : 'disabled'}>${LEFT}</button><button class="round" data-m="1" data-f="${k}+" aria-label="Move the ${o.name.toLowerCase()} further out" ${up ? '' : 'disabled'}>${RIGHT}</button>`}<button class="round x" data-x data-f="${k}x" aria-label="Take off the ${o.name.toLowerCase()}">${CROSS}</button></div></li>`; }).join('') + '</ol>' : '<p>Add a second top to choose which one goes over the other.</p>'));
  }
  const moveTo = (k, j) => { const t = outfit.tops.filter(x => x !== k); t.splice(Math.max(0, Math.min(t.length, j)), 0, k); const o = order(t); if (o.join() !== outfit.tops.join()) change(o, k); };
  $('order').onclick = e => { const b = e.target.closest('button'), k = e.target.closest('li')?.dataset.k; if (!b) return; if ('add' in b.dataset) return slot(outfit.tops.length); if ('x' in b.dataset) return change(outfit.tops.filter(x => x !== k)); moveTo(k, outfit.tops.indexOf(k) + +b.dataset.m); };
  let held = null;
  $('order').onpointerdown = e => { const li = e.target.closest('li'); if (!li || e.target.closest('button') || TOPS[li.dataset.k].last) return; const r = li.getBoundingClientRect(), v = getComputedStyle(li.parentNode).flexDirection === 'column'; held = { li, v, s: v ? e.clientY : e.clientX, size: (v ? r.height : r.width) + 8 }; li.setPointerCapture(e.pointerId); li.classList.add('held'); };
  $('order').onpointermove = e => { if (held) { held.d = (held.v ? e.clientY : e.clientX) - held.s; held.li.style.transform = held.v ? `translateY(${held.d}px)` : `translateX(${held.d}px)`; } };
  $('order').onpointerup = $('order').onpointercancel = e => { if (!held) return; const h = held, k = h.li.dataset.k; held = null; h.li.classList.remove('held'); h.li.style.transform = ''; if (e.type === 'pointerup' && h.d) moveTo(k, outfit.tops.indexOf(k) + Math.round(h.d / h.size)); };

  // ---------- suggested looks
  function suggested(T) {
    const L = rack(), l = L[idea], none = !l; for (const b of $('shelf').children) b.setAttribute('aria-pressed', b.dataset.h === shelf); $('saved').textContent = kept.length ? `Saved ${kept.length}` : 'Saved';
    fill($('segs'), L.map((x, i) => `<i${i === idea ? ' class="on"' : ''}></i>`).join('')); for (const b of $('prog').querySelectorAll('[data-go]')) b.disabled = L.length < 2; $('ideas').hidden = none; $('lookbar').classList.toggle('empty', none); $('save').hidden = none;
    if (none) { title('Nothing saved yet', 'Save a look here or in Try on and it will be kept.'); return; }
    const o = full(l), on = found(o) >= 0; title(l.name, l.why || 'Saved by you');
    fill($('tiles'), [...(o.off.includes('top') ? [] : [...o.tops]).reverse().map((k, i) => [k, o.tops.length < 2 ? 'Top' : i === 0 ? 'Outer layer' : i === o.tops.length - 1 ? 'Top' : 'Layer']), ...(o.off.includes('legs') ? [] : [[o.bottom, 'Trousers'], ...(o.belt ? [[o.belt, 'Belt']] : [])]), ...(o.off.includes('feet') ? [] : [[o.shoes, 'Shoes']])].map(([k, x]) => `<button class="tile" data-k="${k}" data-f="${k}" title="${piece(k).name}" aria-label="${x}: ${piece(k).name}. Change it in Try on"><img src="th_${k}.webp" alt=""><span><small>${x}</small><b>${piece(k).name}</b></span></button>`).join(''));
    $('hold').textContent = on ? 'Saved' : 'Save'; $('hold').setAttribute('aria-pressed', on); saved_(on);
  }
  const bare = i => LOOKS[i].tops.length < 2 && !LOOKS[i].worn, asis = k => file(TOPS[k].own || TOPS[k].file, 2.7e5).then(D => [{ p: Float32Array.from(D.A.dn || D.A.pos), t: new Float32Array((D.A.dn || D.A.pos).length / 3) }]);      // one top worn the usual way needs no drape of its own
  // the same cuts worn the same way in a suggestion: use its finished drape
  const twin = T => { if (T.length < 2) return JSON.stringify(outfit.worn[T[0]]) === JSON.stringify(fresh(T[0])) ? asis(T[0]).catch(() => null) : null; const i = LOOKS.findIndex(l => { if (l.tops.length !== T.length) return false; const f = full(l).worn; return T.every((k, j) => TOPS[k].file === TOPS[l.tops[j]].file && JSON.stringify(f[l.tops[j]]) === JSON.stringify(outfit.worn[k])); }); return i < 0 ? null : baked(i); };
  const stored = i => bare(i) ? asis(LOOKS[i].tops[0]) : files['look-' + i] ? file('look-' + i) : file('look-' + i, 9e4), baked = i => bare(i) ? stored(i).catch(() => null) : stored(i).then(F => F.sig === sign(full(LOOKS[i])) ? LOOKS[i].tops.map((k, j) => ({ p: Float32Array.from(F.A['p' + j]), t: Float32Array.from(F.A['t' + j]) })) : null).catch(() => null);
  const show_u = () => { const l = look1(); list(); if (l) { if (shelf !== 'saved') setTimeout(() => shelf !== 'saved' && stored(nth(1)).catch(() => {}), 1200); return put(full(l), shelf !== 'saved' ? baked(nth(0)) : null); } dirty(); };
  const step_ = d => { const n = rack().length; if (n) { idea = (idea + d + n) % n; show_u(); } };
  $('prog').onclick = e => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.go) step_(+b.dataset.go); else if (b.dataset.h !== shelf) { shelf = b.dataset.h; idea = 0; show_u(); } };
  const wearLook = k => { const o = full(look1()); mine = null; view = 'try'; at = k ? o.tops.includes(k) ? o.tops.indexOf(k) : TROUSERS[k] ? 'legs' : BELTS[k] ? 'belt' : 'feet' : o.tops.length - 1; mode = 'cards'; outfit.pick = o.tops[typeof at === 'number' ? at : o.tops.length - 1]; use(); put(o, shelf !== 'saved' ? baked(nth(0)) : null); size(); near_(); };
  $('tiles').onclick = e => { const b = e.target.closest('button'); if (b) wearLook(b.dataset.k); };
  $('take').onclick = () => wearLook();
  $('hold').onclick = () => { const l = look1(), on = heart(full(l), l.name); if (!on && shelf === 'saved') { idea = Math.max(0, Math.min(idea, kept.length - 1)); show_u(); } else list(); };

  // ---------- wardrobe: every piece that exists in 3D
  let kind = 'all';
  function closet() {
    const my = mine || outfit, no = k => bared(my).includes(k), on = k => my.tops.includes(k) && !no('top') || my.bottom === k && !no('legs') || my.shoes === k && !no('feet') || my.belt === k && !no('legs'); for (const b of $('kind').children) b.setAttribute('aria-pressed', b.dataset.q === kind);
    fill($('grid'), [['tops', TOPS], ['legs', TROUSERS], ['belt', BELTS], ['feet', SHOES]].filter(([q]) => kind === 'all' || kind === q).flatMap(([q, L]) => Object.entries(L).map(([k, o]) => `<article><div class="pic"><img src="th_${k}.webp" alt=""></div><h2>${o.name}</h2><p>${o.note}</p><div class="acts">${on(k) ? `<button data-w="${k}" data-f="${k}" aria-label="Wearing the ${o.name.toLowerCase()}. Show it" class="on">Wearing</button>` : (o.last ? '' : `<button data-w="${k}" data-f="${k}" aria-label="Wear the ${o.name.toLowerCase()}">Wear</button>`) + (q === 'tops' ? `<button data-l="${k}" data-f="${k}l" aria-label="Add the ${o.name.toLowerCase()} as a layer">Add layer</button>` : '')}</div></article>`)).join(''));
  }
  $('kind').onclick = e => { const b = e.target.closest('button'); if (b) { kind = b.dataset.q; closet(); } };
  $('grid').onclick = async e => { const b = e.target.closest('button'); if (!b) return; const k = b.dataset.w || b.dataset.l, my = mine || dup(outfit); view = 'try'; mode = 'cards'; mine = null; for (const x in my.worn) Object.assign(outfit.worn[x], dup(my.worn[x])); let t = [...my.tops];
    let bt = my.bottom, sh = my.shoes, be = my.belt || '', of = bared(my); const on_ = x => of = of.filter(y => y !== x); if (TROUSERS[k]) { at = 'legs'; bt = k; on_('legs'); } else if (SHOES[k]) { at = 'feet'; sh = k; on_('feet'); } else if (BELTS[k]) { at = 'belt'; be = k; on_('legs'); } else { if (of.includes('top')) { on_('top'); t = [k]; } if (!t.includes(k)) { if (b.dataset.l) { if (t.length >= MOST) t.pop(); t.push(k); } else t[0] = k; t = order(t); } at = t.indexOf(k); outfit.pick = k; } list(); size(); await dress(t, bt, sh, null, be, of); near_(); };

  let lent = false;                                  // the figure is wearing a suggested look
  const go_ = v2 => {                                // move between the sections; the outfit in Try on waits there
    if (v2 === view) return; const was = view; if (was === 'try') { mine = dup(outfit); lent = false; } if (v2 === 'looks') lent = true; view = v2; go(0); mode = 'cards'; styling(false);
    if (v2 === 'looks') show_u(); else if (v2 === 'try') { const o = mine; mine = null; if (o && lent) { outfit.pick = o.pick; for (const x in o.worn) Object.assign(outfit.worn[x], o.worn[x]); list(); dress(o.tops, o.bottom, o.shoes, null, o.belt || '', o.off || []); } else { list(); near_(); } } else if (was === 'looks') { list(); } else list();
    if (v2 === 'closet') $('closet').scrollTop = 0; size(); dirty();
  };
  $('views').onclick = e => { const b = e.target.closest('button'); if (b) go_(b.dataset.v); };
  const feetView = () => small() ? go(-38, 2.9, -1.3) : go(-38, 3, -1.34);
  const beltView = () => small() ? go(0, 3.1, -.30) : go(0, 2.8, -.14), near_ = () => at === 'feet' ? feetView() : at === 'belt' && beltView(), CLOSE = s => s === 'feet' || s === 'belt';
  const slot = s => { const was = at; at = s; mode = 'cards'; if (typeof s === 'number' && outfit.tops[s]) choose(outfit.tops[s]); styling(false); list(); if (CLOSE(s)) near_(); else if (CLOSE(was)) go(0); if (CLOSE(was) || s === 'order' || was === 'order') { size(); dirty(); } };
  $('slots').onclick = e => { const b = e.target.closest('button'); if (b && 'rid' in b.dataset) return takeOff(); if (b) { const s = b.dataset.s; slot(/\d/.test(s) ? +s : s); } };
  const restyle = on => { if (on && !(typeof at === 'number' && outfit.tops[at])) slot(outfit.tops.length - 1); mode = on ? 'wear' : 'cards'; styling(on); list(); };      // Styling always works: on the outermost top unless another one is picked
  $('adjust').onclick = $('styling').onclick = () => restyle(mode !== 'wear'); $('done').onclick = () => { restyle(false); $('styling').focus({ preventScroll: true }); };
  $('save').onclick = $('save2').onclick = () => { if (view === 'looks') return $('hold').onclick(); heart(outfit); list(); };
  function look(k) {                                  // mannequin or invisible
    const f = k === 'form'; outfit.look = f ? 'form' : 'ghost'; if (mine) mine.look = outfit.look; if (f && !body) mannequin().then(() => { look(outfit.look); dirty(); }).catch(() => {}); if (body) body.visible = f; form.visible = f; pose(); fig.position.y = f ? FOOT * TALL : 0; if (G) for (const t of Object.values(tops)) for (const m of t.parts) if (m.isTag) m.visible = t === stack()[0] && !f && !t.zip;
    for (const b of $('look').children) b.setAttribute('aria-pressed', b.dataset.k === outfit.look); keep(); dirty();
  }
  const choose = k => { if (outfit.pick === k) return; outfit.pick = k; use(); paint(); keep(); };
  const styling = on => { $('panel').classList.toggle('styling', on); $('styling').setAttribute('aria-expanded', on); $('adjust').setAttribute('aria-expanded', on); tab(on ? G?.plain ? 't' : 'b' : ''); };      // one button holds buttons, sleeves and tuck
  const tab = t => { $('panel').dataset.tab = t; for (const x of $('tabs').children) if (x.dataset.p) x.setAttribute('aria-expanded', x.dataset.p === t); };
  addEventListener('keydown', e => { if (e.key !== 'Escape') return; if (mode === 'wear') $('adjust').click(); });
  $('look').onclick = e => { const b = e.target.closest('button'); if (b) look(b.dataset.k); };
  let asked = 0;
  const zipTo = n => { state.open = state.open.map((_, i) => i < n); wear(); };
  function use() {                                   // the controls belong to the picked layer
    const g = tops[outfit.pick]; state = outfit.worn[outfit.pick]; if (G === g) return; G = g; const names = g.zip || g.plain ? [] : g.nb === 2 ? ['Top', 'Bottom'] : g.knit ? ['Top', 'Middle', 'Bottom'] : ['Collar', '1', '2', '3', '4', '5', '6'].slice(0, g.nb);
    $('btns').style.setProperty('--n', names.length); $('btns').innerHTML = names.map((x, i) => `<button data-i="${i}" aria-label="${+x ? 'Button ' + x : x + ' button'}"><i>${g.knit ? i + 1 : x === 'Collar' ? 'C' : x}</i></button>`).join('');
  }
  const sent = new WeakSet, ready_ = async () => {      // shaders and pictures go to the graphics chip a little at a time, before anything is shown
    aim(0); await Promise.race([R.compileAsync(scene, cam), new Promise(r => setTimeout(r, 4000))]).catch(() => {});
    let t0 = performance.now(); for (const p of Object.values(texs)) { const t = await Promise.race([p, null]).catch(() => null); if (!t || sent.has(t)) continue; sent.add(t); R.initTexture(t); if (performance.now() - t0 > 12) { await new Promise(r => setTimeout(r)); t0 = performance.now(); } }
  };
  const bare_ = () => { const layer = (m, k) => m?.traverse(x => x.layers.set(gone(k) ? 1 : 0)); for (const t of Object.values(tops)) for (const m of t.parts) layer(m, 'top'); for (const m of Object.values(legs)) layer(m, 'legs'); for (const m of Object.values(straps)) layer(m, 'legs'); for (const m of Object.values(feet)) layer(m, 'feet'); for (const m of form.userData.low) m.visible = gone('legs'); };
  async function dress(top, bottom, shoes = outfit.shoes, baked, belt = outfit.belt, off = outfit.off) {      // change what the figure wears: one top or a stack, inside first
    const T = order([].concat(top)), mine = ++asked, slow = setTimeout(() => { if (!G) return; $('msg').textContent = 'Fetching it from the wardrobe'; $('bar').value = 0; $('load').classList.remove('gone'); }, 250);
    try {
      const [g, l, f, fall] = await Promise.all([Promise.all(T.map(sew)), pair(bottom), lace(shoes), T.length > 1 && move('rest'), belt && strap(belt), cuff(bottom, shoes)]).then(([a, b, c, , , d]) => [a, b, c, d]), B = await baked; if (mine !== asked) return;
      if (!rt) size(); await ready_(); if (mine !== asked) return;
      for (const t of Object.values(tops)) for (const m of t.parts) m.visible = g.includes(t); for (const q of Object.values(legs)) q.visible = q === l; for (const q of Object.values(feet)) q.visible = q === f; const held = belt && loopsOf(bottom); for (const k in straps) straps[k].visible = !!held && k === belt; if (held) lifted(bottom); if (l.userData.loops) l.userData.loops.visible = !!held;
      outfit.tops = T; outfit.bottom = bottom; outfit.shoes = shoes; outfit.belt = belt; outfit.off = bared({ tops: T, off }); bare_(); hem(l, fall, shoes); if (!T.includes(outfit.pick)) outfit.pick = T[T.length - 1]; use();
      const top_ = gone('top') ? { name: 'Nothing' } : TOPS[outer()], rest = T.slice(0, -1).reverse().map(k => TOPS[k].short.toLowerCase()), text = (rest.length ? 'over ' + rest.join(' and ') + ', ' : '') + (gone('legs') ? 'and no trousers' : 'with ' + TROUSERS[bottom].name.toLowerCase()) + (held && !gone('legs') ? ' and ' + BELTS[belt].name.toLowerCase() : '');
      canvas.setAttribute('aria-label', `${top_.name} ${text} in 3D. Drag to turn it, or use the arrow keys.`);
      const ready = B || drapes.get(tag_()) || await twin(T); if (mine !== asked) return; paint(); look(outfit.look); if (!ready) hide(); settle(0, ready); girdle();
    } catch (e) { if (mine === asked && G) { $('with').textContent = 'That one could not load. Please try again.'; paint(); } if (!G) throw e; console.warn(e); }
    finally { clearTimeout(slow); if (mine === asked && G) $('load').classList.add('gone'); }
  }
  $('roll').onclick = e => { const b = e.target.closest('button'); if (b) { state.down = [!!+b.dataset.d, !!+b.dataset.d]; wear(); } };
  $('arms').onclick = e => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.i) state.down[+b.dataset.i] = !state.down[+b.dataset.i]; else state.cuff[+b.dataset.c] = !state.cuff[+b.dataset.c]; wear(); };
  $('tabs').onclick = e => { const b = e.target.closest('button'); if (!b) return; if (!b.dataset.p) return; tab($('panel').dataset.tab === b.dataset.p ? '' : b.dataset.p); };
  for (const b of document.querySelectorAll('.turn')) b.onclick = () => { const a = [0, -90, 180, 90], d = Math.round(v.yawT * 2 / Math.PI) & 3; go(a[({ 0: 0, 3: 1, 2: 2, 1: 3 })[d] + 1 & 3]); };
  const toggle = i => { if (view !== 'try' || G.plain) return; if (Array.isArray(i)) { at = outfit.tops.indexOf(i[0]); choose(i[0]); i = i[1]; } if (G.zip) { zipTo(state.open.every(Boolean) ? 1 : 12); return; } if (i >= G.nb) { const c = i - G.nb; if (state.down[c]) { state.cuff[c] = !state.cuff[c]; wear(); } return; } state.open[i] = !state.open[i]; wear(); };
  $('btns').onclick = e => { const b = e.target.closest('button'); if (b) toggle(+b.dataset.i); };
  $('zip').onclick = e => { const b = e.target.closest('button'); if (b) zipTo(+b.dataset.z); };
  $('slide').onchange = () => zipTo(12 - $('slide').value);
  $('all').onclick = () => { const o = !state.open.every(Boolean); state.open.fill(o); wear(); };
  $('sides').onclick = e => { const b = e.target.closest('button'); if (b) { state.tuck[+b.dataset.i] ^= 1; wear(); } };
  $('tuck').onclick = e => { const b = e.target.closest('button'); if (b) { state.tuck = [...b.dataset.t].map(Number); wear(); } };
  const go = (a, z = 1, y = 0) => { const d = a * Math.PI / 180; v.yawT = d + Math.round((v.yaw - d) / (2 * Math.PI)) * 2 * Math.PI; v.zoomT = z; v.pxT = 0; v.pyT = y; if (still) Object.assign(v, { yaw: v.yawT, zoom: z, px: 0, py: y }); };

  const ray = new THREE.Raycaster, touch = e => {      // tap a piece on the figure to change it
    if (view !== 'try') return; ray.setFromCamera(new THREE.Vector2(e.clientX / innerWidth * 2 - 1, 1 - e.clientY / innerHeight * 2), cam); const L = [...stack().map((g, i) => [!gone('top') && g.parts[0], i]), [!gone('legs') && legs[outfit.bottom], 'legs'], [!gone('feet') && feet[outfit.shoes], 'feet'], [straps[outfit.belt]?.visible && straps[outfit.belt], 'belt']]; let best = 9e9, w = null;
    for (const [m, s] of L) { if (!m) continue; m.traverse(x => { if (x.geometry && !x.isInstancedMesh) x.geometry.boundingSphere = null; }); for (const h of ray.intersectObject(m, true)) { const hd = h.object.geometry?.attributes.hd; if (h.object.isInstancedMesh || hd && h.face && hd.getX(h.face.a) > .4) continue; if (h.distance < best) { best = h.distance; w = s; } break; } }
    if (w !== null && w !== at) slot(w);
  };
  const pts = new Map; let down = null, pinch = 0;
  const hit = e => { let best = null, bd = 18; const q = new THREE.Vector3; for (const g of stack()) g.spots.forEach((s, i) => { q.copy(s).applyAxisAngle(new THREE.Vector3(0, 1, 0), v.yaw); if (s.y < 0 || (s.n ? s.n.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), v.yaw).z : q.z) < .1) return; q.multiplyScalar(TALL); q.y += fig.position.y; q.project(cam); const d = Math.hypot((q.x + 1) / 2 * innerWidth - e.clientX, (1 - q.y) / 2 * innerHeight - e.clientY); if (d < bd) { bd = d; best = [g.id, i]; } }); return best; };
  canvas.onpointerdown = e => { $('toast').classList.remove('on'); canvas.setPointerCapture(e.pointerId); pts.set(e.pointerId, [e.clientX, e.clientY]); down = [e.clientX, e.clientY, 0]; pinch = 0; };
  canvas.onpointermove = e => {
    const p = pts.get(e.pointerId); if (!p) { canvas.classList.toggle('hit', !!hit(e)); return; } const dx = e.clientX - p[0], dy = e.clientY - p[1]; p[0] = e.clientX; p[1] = e.clientY; if (down) down[2] += Math.abs(dx) + Math.abs(dy);
    if (pts.size === 2) { const [a, b] = [...pts.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pinch) v.zoom = v.zoomT = Math.min(7, Math.max(1, v.zoomT * d / pinch)); pinch = d; return; }
    v.yaw = v.yawT = v.yaw + dx * .009; if (v.zoom > 1.05) v.py = v.pyT = Math.max(-1.2, Math.min(.5, v.py + dy * v.mpp / (1 - 1 / v.zoom)));
  };
  canvas.onpointerup = canvas.onpointercancel = e => { pts.delete(e.pointerId); if (e.type === 'pointerup' && down && down[2] < 6) { const i = hit(e); if (i) toggle(i); else touch(e); } down = null; pinch = 0; };
  canvas.addEventListener('wheel', e => { e.preventDefault(); v.zoomT = Math.min(7, Math.max(1, v.zoomT * Math.exp(-e.deltaY * .0022))); }, { passive: false });
  canvas.ondblclick = () => v.zoomT > 1.05 ? go(0) : go(v.yawT * 180 / Math.PI, innerWidth <= 1000 ? 2.3 : 2.6, .12);
  canvas.onkeydown = e => { const k = { ArrowLeft: -.26, ArrowRight: .26 }[e.key]; if (k) v.yawT += k; else if (e.key === '+' || e.key === '=') v.zoomT = Math.min(7, v.zoomT * 1.25); else if (e.key === '-') v.zoomT = Math.max(1, v.zoomT / 1.25); else return; e.preventDefault(); };
  if (outfit.look === 'form') mannequin().catch(() => {});
  await dress(outfit.tops, outfit.bottom); size(); addEventListener('resize', () => { size(); const up = innerWidth / innerHeight < .95; if (up ? !tall : !room) tex(up ? 'room-tall.webp' : 'room.webp', 1).then(t => { up ? tall = t : room = t; size(); dirty(); }); });
  // once the first picture has settled, get ready for the first change
  setTimeout(async () => { try { await move(posed()); G.warm(); await mannequin(); look(outfit.look); } catch { /* fetched again when needed */ } finally { document.documentElement.dataset.ready = '1'; dispatchEvent(new Event('ready')); try { if (!localStorage.getItem('wardrobe3d-hello')) { localStorage.setItem('wardrobe3d-hello', '1'); say('Drag to turn. Tap any piece to change it.', 5200); } } catch {} } }, 900);
  // the picture of this outfit is kept for next time, so opening shows it straight away
  const lively = () => { const i = $('last'); if (i) { i.style.opacity = 0; i.id = ''; setTimeout(() => i.remove(), 400); } };
  let kept_ = ''; const photo = () => { const key = () => [innerWidth, innerHeight, localStorage.getItem('wardrobe3d')].join('|'), ok = () => view === 'try' && mode === 'cards' && at !== 'order' && !v.yaw && v.zoom === 1 && n === MAX && window.shirt3d?.resting; try { const k = key(); if (k === kept_ || !ok()) return; canvas.toBlob(b => { if (!b) return; const r = new FileReader; r.onload = () => { try { if (key() === k) { localStorage.setItem('wardrobe3d-last', JSON.stringify({ k, u: r.result })); kept_ = k; } } catch { try { localStorage.removeItem('wardrobe3d-last'); } catch {} } }; r.readAsDataURL(b); }, 'image/jpeg', .8); } catch {} };
  let last = '';
  (function loop(t) {
    requestAnimationFrame(loop);
    // a device that cannot keep up while turning gets a slightly softer picture until it stops
    { const d = t - pace; pace = t; if (moving > 0 && !tidy && d < 200) { late_ = late_ * .9 + (d > 24 ? .1 : 0); if (late_ > .6 && share > .5) { share = Math.max(.5, share * .82); lite?.dispose(); lite = null; late_ = 0; } } }
    for (const k of ['yaw', 'zoom', 'px', 'py']) { const d = v[k + 'T'] - v[k]; v[k] = Math.abs(d) < 5e-4 ? v[k + 'T'] : v[k] + d * .16; }
    document.querySelector('header').classList.toggle('away', (v.zoom > 1.25) && !(CLOSE(at) && !small() && view === 'try'));
    const now = [v.yaw, v.zoom, v.px, v.py].join(); let mv = now !== last; last = now;
    { const L = stack(); let s = 0; for (const g of L) if (g.step()) s++; if (s) mv = true; if (L.length > 1 || tidy) { moved += s; if (moved > 9 * L.length || tidy === 2 && !s && !L.some(g => g.next)) { hide(); if (tidy === 2) tidy = 0; mv = true; s = 1; } } if (s) girdle(); }
    if (mv || pts.size) { moving = 4; if (mv) n = 0; } else if (moving > 0) { moving--; if (!moving) n = 0; }
    if (moving > 0 ? (mv || n === 0) : n < MAX) { draw(); if (moving <= 0) { if (n === 3) lively(); if (n === MAX) photo(); } }
  })(performance.now());
  window.shirt3d = { sign, full, posed, drapes, get ui() { return { view, at, mode, idea, shelf, deck, goal, kept }; }, LOOKS, outfit, dress, look, fig, shot, back, floor, form, get body() { return body; }, feet, SHOES, BELTS, straps, strap, get seen() { return seen; }, hands, tops, legs, dirty, THREE, slot, get state() { return state; }, get spots() { return G.spots; }, get G() { return G; }, cam, v, wear, go, get n() { return n; }, hide, settle, stack, get resting() { return !tidy && stack().every(g => g.resting && !g.next); }, MAX };
}
main().catch(e => { console.error(e); $('msg').textContent = 'This could not load. Please reopen the page.'; });
