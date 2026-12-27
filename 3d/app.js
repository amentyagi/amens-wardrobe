import * as THREE from './vendor/three.module.js';
import { drawDetail, place, SHEET } from './detail.js';
const TALL = 1.0167;                                 // figure scale
const $ = i => document.getElementById(i), WAIST = 1.0485, phone = matchMedia('(pointer:coarse)').matches;
const still = matchMedia('(prefers-reduced-motion:reduce)').matches;

// ---------- load
async function load(file, size) {
  const r = await fetch(file + '-data.json'); if (!r.ok) throw Error('data ' + r.status);
  const rd = r.body.getReader(), parts = []; let got = 0;
  for (;;) { const { done, value } = await rd.read(); if (done) break; parts.push(value); got += value.length; $('bar').value = Math.min(.9, got / size); }
  const J = JSON.parse(await new Blob(parts).text()), T = { float32: Float32Array, int16: Int16Array, uint16: Uint16Array, uint8: Uint8Array, int8: Int8Array, uint32: Uint32Array }, A = {};
  await Promise.all(Object.entries(J.arr).map(async ([k, a]) => {
    const b = Uint8Array.from(atob(a.d), c => c.charCodeAt(0));
    A[k] = new T[a.t](await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
  }));
  for (const k of ['sdfB', 'sdfO']) if (A[k]) { const d = A[k], nz = J.meta[k].n[2]; for (let i = 0; i < d.length; i++) if (i % nz) d[i] += d[i - 1]; for (let i = 0; i < d.length; i++) d[i] = Math.max(-32767, Math.min(32767, d[i] * 10)); }
  return { ...J, A };
}
const tex = (url, srgb) => new Promise((ok, no) => new THREE.TextureLoader().load(url, t => { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; if (srgb) t.colorSpace = THREE.SRGBColorSpace; ok(t); }, undefined, no));

// ---------- smooth surface: one round of Loop subdivision, precomputed as weights
function subdivide(sv, group, uv, pan, tri, extra, thin = .0013, thick = .0021) {
  const nr = sv.length, key = new Map, node = new Uint32Array(nr), src = [];
  for (let i = 0; i < nr; i++) { const k = sv[i] * 8 + group(pan[i]); let n = key.get(k); if (n === undefined) { n = src.length; key.set(k, n); src.push(sv[i]); } node[i] = n; }
  const nn = src.length, E = new Map, ek = (a, b) => a < b ? a * 65536 + b : b * 65536 + a, nt = tri.length / 3;
  for (let t = 0; t < nt; t++) for (let e = 0; e < 3; e++) { const a = node[tri[3 * t + e]], b = node[tri[3 * t + (e + 1) % 3]], c = node[tri[3 * t + (e + 2) % 3]], k = ek(a, b); let q = E.get(k); if (!q) E.set(k, q = { a, b, o: [], id: nn + E.size }); q.o.push(c); }
  const N = nn + E.size, W = Array.from({ length: N }, () => []), nb = Array.from({ length: nn }, () => []), bd = Array.from({ length: nn }, () => []);
  for (const q of E.values()) { nb[q.a].push(q.b); nb[q.b].push(q.a); if (q.o.length === 1) { bd[q.a].push(q.b); bd[q.b].push(q.a); W[q.id].push([q.a, .5], [q.b, .5]); } else W[q.id].push([q.a, .375], [q.b, .375], [q.o[0], .125], [q.o[1], .125]); }
  const at0 = Array.from({ length: nn }, () => []); for (let i = 0; i < nr; i++) at0[node[i]].push(i);
  const square = i => { if (at0[i].length !== 1) return false; const a = at0[i][0], [b, c] = bd[i].map(j => at0[j].find(k => pan[k] === pan[a])); if (b === undefined || c === undefined || pan[a] !== 8) return false; const x = uv[2 * b] - uv[2 * a], y = uv[2 * b + 1] - uv[2 * a + 1], z = uv[2 * c] - uv[2 * a], w = uv[2 * c + 1] - uv[2 * a + 1]; return (x * z + y * w) / Math.hypot(x, y) / Math.hypot(z, w) > -.72; };
  for (let i = 0; i < nn; i++) { if (bd[i].length === 2 && square(i)) W[i].push([i, 1]); else if (bd[i].length === 2) W[i].push([i, .75], [bd[i][0], .125], [bd[i][1], .125]); else if (bd[i].length) W[i].push([i, 1]); else { const n = nb[i].length, b = n === 3 ? 3 / 16 : 3 / (8 * n); W[i].push([i, 1 - n * b]); for (const j of nb[i]) W[i].push([j, b]); } }
  const st = new Uint32Array(N + 1), ci = [], cw = []; for (let i = 0; i < N; i++) { for (const [j, w] of W[i]) { ci.push(src[j]); cw.push(w); } st[i + 1] = ci.length; }
  // corners with their own pattern position
  const rnode = [...node], ruv = [...uv], rpan = [...pan], M = new Map, idx = [], nidx = [];
  const mid = (a, b) => { const k = ek(a, b); let m = M.get(k); if (m === undefined) { m = rnode.length; M.set(k, m); rnode.push(E.get(ek(node[a], node[b])).id); ruv.push((uv[2 * a] + uv[2 * b]) / 2, (uv[2 * a + 1] + uv[2 * b + 1]) / 2); rpan.push(pan[a]); } return m; };
  for (let t = 0; t < nt; t++) { const a = tri[3 * t], b = tri[3 * t + 1], c = tri[3 * t + 2], x = mid(a, b), y = mid(b, c), z = mid(c, a); idx.push(a, x, z, x, b, y, z, y, c, x, y, z); }
  for (const i of idx) nidx.push(rnode[i]);
  // open edges get the thickness of a folded hem
  const own = new Map; for (let i = 0; i < nr; i++) { let o = own.get(sv[i]); if (!o) own.set(sv[i], o = new Set); o.add(node[i]); }
  const joined = new Uint8Array(N); for (let i = 0; i < nn; i++) joined[i] = own.get(src[i]).size > 1 ? 1 : 0; for (const q of E.values()) joined[q.id] = joined[q.a] && joined[q.b] ? 1 : 0;
  const ec = new Map; for (let t = 0; t < idx.length; t += 3) for (let e = 0; e < 3; e++) { const a = idx[t + e], b = idx[t + (e + 1) % 3], x = rnode[a], y = rnode[b], k = x < y ? x * 131072 + y : y * 131072 + x; const q = ec.get(k); q ? q[2]++ : ec.set(k, [a, b, 1]); }
  const rim = [], R0 = rnode.length; for (const [a, b, c] of ec.values()) if (c === 1 && !(joined[rnode[a]] && joined[rnode[b]])) { const o = rnode.length; rim.push(a, b); for (const i of [a, b, a, b]) { rnode.push(rnode[i]); ruv.push(ruv[2 * i], ruv[2 * i + 1]); rpan.push(rpan[i]); } idx.push(o, o + 2, o + 1, o + 1, o + 2, o + 3); }
  const g = new THREE.BufferGeometry, R = rnode.length, P = new Float32Array(3 * R), Q = new Float32Array(3 * R), sp = new Float32Array(3 * N), sn = new Float32Array(3 * N), ni = Uint32Array.from(nidx), rn = Uint32Array.from(rnode), cI = Uint32Array.from(ci), cW = Float32Array.from(cw);
  g.setAttribute('position', new THREE.BufferAttribute(P, 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('normal', new THREE.BufferAttribute(Q, 3).setUsage(THREE.DynamicDrawUsage));
  g.setAttribute('uv', new THREE.BufferAttribute(Float32Array.from(ruv), 2)); g.setIndex(new THREE.BufferAttribute(Uint32Array.from(idx), 1));
  const update = (p, hidden = () => false) => {
    for (let i = 0; i < N; i++) { let x = 0, y = 0, z = 0; for (let k = st[i]; k < st[i + 1]; k++) { const j = 3 * cI[k], w = cW[k]; x += p[j] * w; y += p[j + 1] * w; z += p[j + 2] * w; } sp[3 * i] = x; sp[3 * i + 1] = y; sp[3 * i + 2] = z; }
    sn.fill(0);
    for (let t = 0; t < ni.length; t += 3) { const a = 3 * ni[t], b = 3 * ni[t + 1], c = 3 * ni[t + 2], ux = sp[b] - sp[a], uy = sp[b + 1] - sp[a + 1], uz = sp[b + 2] - sp[a + 2], vx = sp[c] - sp[a], vy = sp[c + 1] - sp[a + 1], vz = sp[c + 2] - sp[a + 2], x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx; for (const o of [a, b, c]) { sn[o] += x; sn[o + 1] += y; sn[o + 2] += z; } }
    for (let i = 0; i < R; i++) { const n = 3 * rn[i], l = Math.hypot(sn[n], sn[n + 1], sn[n + 2]) || 1; for (let c = 0; c < 3; c++) { P[3 * i + c] = sp[n + c]; Q[3 * i + c] = sn[n + c] / l; } }
    for (let i = 0; i < R; i++) if (hidden(rpan[i])) { P[3 * i] = P[3 * i + 2] = 0; P[3 * i + 1] = 1.2; }
    for (let q = 0; q < rim.length; q += 2) { const a = 3 * rim[q], b = 3 * rim[q + 1], o = 3 * (R0 + 2 * q), pn = rpan[rim[q]], th = hidden(pn) ? 0 : pn > 4 && pn < 9 || pn > 10 ? thick : thin; let ex = P[b] - P[a], ey = P[b + 1] - P[a + 1], ez = P[b + 2] - P[a + 2]; const nx = Q[a], ny = Q[a + 1], nz = Q[a + 2]; let x = ey * nz - ez * ny, y = ez * nx - ex * nz, z = ex * ny - ey * nx; const l = Math.hypot(x, y, z) || 1; x /= l; y /= l; z /= l;
      for (let k = 0; k < 4; k++) { const f = k % 2 ? b : a, d = k > 1 ? th : 0, m = o + 3 * k, s = k > 1 ? -.5 : .7; for (let c = 0; c < 3; c++) P[m + c] = P[f + c] - Q[f + c] * d; Q[m] = x + s * Q[f]; Q[m + 1] = y + s * Q[f + 1]; Q[m + 2] = z + s * Q[f + 2]; } }
    g.attributes.position.needsUpdate = g.attributes.normal.needsUpdate = true;
  };
  const scalar = s => { const o = new Float32Array(R); for (let i = 0; i < R; i++) { const n = rn[i]; let x = 0; for (let k = st[n]; k < st[n + 1]; k++) x += s[cI[k]] * cW[k]; o[i] = x; } return o; };
  return { g, update, scalar, rpan, ruv, R, P, Q, first: sv => { for (let i = 0; i < nr; i++) if (extra(i, sv)) return i; return 0; } };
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
const UM = { value: 0 };                              // 1 when the mannequin has its hands in the pockets
const UH = { value: .3 };                             // how far out this frame's layer of loose fibres sits
function fabric(o, T) {
  const [SW, SH] = SHEET[o.sheet || 'shirt'].size;
  const m = new THREE.MeshPhysicalMaterial({ color: o.color, roughness: o.rough, sheen: o.sheen, sheenRoughness: .55, sheenColor: new THREE.Color(o.sheenColor), side: THREE.DoubleSide, specularIntensity: .35 });
  if (o.shirt) m.defines.SHIRT = 1; if (o.pants) m.defines.PANTS = 1; if (o.pleat) m.defines.PLEAT = 1; if (o.knit) m.defines.KNIT = 1; if (o.mel) m.defines.MEL = 1; if (o.shell) m.defines.SHELL = 1; m.customProgramCacheKey = () => o.color + o.weave + (o.sheet || '') + (o.shell || '');
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, { tA: { value: T.a }, tN: { value: T.n }, tM: { value: T.m }, tC: { value: T.c }, tD: { value: T.d || T.m }, tS: { value: T.s || T.m }, uH: UH, uM: UM });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vCm;varying float vY;\n#ifdef SHIRT\nattribute vec2 duv;attribute float tk;varying vec2 vD;varying float vT;\n#endif\n#ifdef KNIT\nattribute vec3 kn;varying vec3 vK;\n#endif\nuniform float uH;\n#ifdef PANTS\nattribute vec3 pl;attribute float pk;attribute vec3 pm;varying float vP;uniform float uM;varying vec3 vF;varying vec2 vL;\n#endif')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvCm=uv;vY=position.y;\n#ifdef SHIRT\nvD=duv;vT=tk;\n#endif\n#ifdef KNIT\nvK=kn;\n#endif\n#ifdef SHELL\n\n#ifdef MEL\ntransformed+=normal*(.0002+.0012*uH);\n#else\ntransformed+=normal*(.0003+.0027*uH);\n#endif\n#endif\n#ifdef PANTS\nvF=vec3(pl.z,uv.y,position.z);vL=pl.xy;vP=pk*uM;transformed+=normal*pk*.07*uM;\n#endif');
    if (o.pants) s.vertexShader = s.vertexShader.replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nobjectNormal=mix(objectNormal,pm,uM);');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
varying vec2 vCm;varying float vY;uniform sampler2D tA,tN,tM,tC,tD,tS;uniform float uH;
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
varying vec2 vD;varying float vT;
#endif
#ifdef PANTS
varying vec3 vF;varying vec2 vL;varying float vP;
float ln(float d,float w){return 1.-smoothstep(w*.4,w,abs(d));}
float sew(float d,float s){return ln(d,.09)*step(.35,fract(s*4.));}
float strap(float c,float t,float a){return smoothstep(.62,.45,abs(c-a))*step(.15,t)*step(t,5.9);}
#ifdef PLEAT
float fold(float d,float w){return d<0.?smoothstep(-.10,0.,d):1.-smoothstep(0.,w,d);}   // sharp on one side, soft on the other
vec2 tailor(vec3 f){float h=0.,k=0.;float c=f.x,t=f.y;
 k+=ln(t-3.9,.10);h+=.5*smoothstep(4.05,3.75,t);h-=.35*sew(t-3.6,c);h-=.35*sew(t-1.95,c)*step(f.z,0.);
 if(f.z>0.){
  k+=step(3.9,t)*(.8*ln(vL.x+.10,.17)*(1.-smoothstep(6.,17.,t))+.8*ln(vL.y+.10,.17)*(1.-smoothstep(5.,13.,t)));
  if(t>3.9&&t<19.)k+=.8*ln(c,.09);float fx=t<13.?3.3:3.3*sqrt(max(0.,1.-pow((t-13.)/4.,2.)));if(t>3.9&&t<17.)h-=.45*step(0.,vCm.x)*sew(c-fx,t);
  float p=c-(15.2+(t-3.9)*.50);if(t>3.9&&t<20.){if(vP>.06&&p>.02&&p<1.)discard;k+=ln(p,.12);h+=.45*smoothstep(.5,-.1,p)*step(-1.4,p);h-=.4*sew(p+.7,t);}
  if(t<3.9){float w=c-10.6,b=smoothstep(1.05,.95,abs(t-2.1))*step(0.,w)*step(w,7.)*step(abs(t-2.1),w*1.1);h+=.7*b;k+=.6*ln(abs(t-2.1)-1.0,.08)*step(1.,w)*step(w,7.);float q=length(vec2(c-12.4,t-2.1));h+=.9*smoothstep(.62,.5,q);k+=1.*smoothstep(.62,.56,q);}
  float cc=c-.45*max(0.,t-3.9),s=max(strap(cc,t,8.0),strap(cc,t,18.6));h+=1.1*s;float se=min(abs(cc-8.),abs(cc-18.6));k=mix(k,.7*ln(se-.56,.10),step(se,.62)*step(t,5.9));}
 else{k+=.8*ln(c,.09)*step(3.9,t)*step(t,24.);if(t<3.9){h+=.55*sin(c*6.3+sin(t*1.7+c))*smoothstep(3.,5.,c);}
  if(abs(t-11.)<.6&&c>5.&&c<17.5)k+=.9*(ln(t-10.5,.09)+ln(t-11.5,.09)+ln(t-11.0,.08));float s=max(strap(c,t,3.4),strap(c,t,16.5));h+=1.1*s;}
 k+=.5*ln(t-98.3,.10);h-=.3*sew(t-98.3,c);return vec2(h,min(k,1.));}
#else
vec2 tailor(vec3 f){float h=0.,k=0.;float c=f.x,t=f.y;                     // height, dark
 k+=ln(t-3.9,.10);h+=.5*smoothstep(4.05,3.75,t);h-=.5*sew(t-3.55,c);h-=.5*sew(t-.45,c);
 float s=f.z>0.?max(strap(c,t,8.4),strap(c,t,19.)):max(strap(c,t,3.4),strap(c,t,16.5));h+=1.1*s;float se=f.z>0.?min(abs(c-8.4),abs(c-19.)):min(abs(c-3.4),abs(c-16.5));k=mix(k,.7*ln(se-.56,.10),step(se,.62)*step(t,5.9));k+=.5*ln(t-98.3,.10);h-=.3*sew(t-98.3,c);
 if(f.z>0.){if(t<3.9){k+=.7*ln(c,.08);float q=length(vec2(c-.9,t-2.))+9.*step(0.,vCm.x);h+=1.2*smoothstep(.85,.72,q);k=mix(k,.75-.25*step(.6,q),step(q,.84));k=mix(k,1.,step(min(length(vec2(c-.72,t-1.82)),length(vec2(c-1.08,t-2.18))),.1)*step(vCm.x,0.));}
  if(t>3.9&&t<19.)k+=.8*ln(c,.09);float fx=t<13.?3.3:3.3*sqrt(max(0.,1.-pow((t-13.)/4.,2.)));if(t>3.9&&t<17.)h-=.6*step(0.,vCm.x)*sew(c-fx,t);
  float p=c-(15.2+(t-3.9)*.50);if(t>3.9&&t<20.){if(vP>.06&&p>.02&&p<1.)discard;k+=ln(p,.12);h+=.45*smoothstep(.5,-.1,p)*step(-1.4,p);h-=.5*sew(p+.7,t);}}
 else{k+=.8*ln(c,.09)*step(3.9,t)*step(t,22.);if(abs(t-10.5)<.6&&c>5.&&c<17.5)k+=.9*(ln(t-10.0,.09)+ln(t-11.0,.09)+ln(t-10.5,.08));}
 return vec2(h,min(k,1.));}
#endif
#endif`).replace('#include <map_fragment>', `
#ifdef SHIRT
if(vT>.5&&vY<${WAIST})discard;
vec4 dd=texture2D(tD,vD);
#else
vec4 dd=vec4(.5,0.,0.,1.);
#endif
#ifdef PANTS
dd.g=tailor(vF).y*.75;
#endif
float wv=texture2D(tA,vCm/${o.weave}).r*2.,mc=texture2D(tM,vCm/28.).r-.5;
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
diffuseColor.rgb*=mix(1.,wv,${o.tone})*(1.+mc*${o.slub})*(1.-.72*dd.g);
if(!gl_FrontFacing)diffuseColor.rgb*=.8;`).replace('#include <normal_fragment_maps>', `
{vec3 q0=dFdx(-vViewPosition),q1=dFdy(-vViewPosition);vec2 s0=dFdx(vCm),s1=dFdy(vCm);
vec3 N=normal,a=cross(q1,N),b=cross(N,q0);vec3 Tt=a*s0.x+b*s1.x,Bt=a*s0.y+b*s1.y;float dt=max(dot(Tt,Tt),dot(Bt,Bt)),k=dt==0.?0.:inversesqrt(dt);Tt*=k;Bt*=k;
vec2 g=(texture2D(tN,vCm/${o.weave}).xy*2.-1.)*${o.bump};
#ifdef KNIT
#ifdef MEL
g+=ribs().xy;
#else
g=mix(g,(texture2D(tN,vCm/vec2(3.6,2.6)).xy*2.-1.)*.28,flatKnit());
#endif
#endif
float e=.12;vec2 c0=vCm/${o.crease};float h=texture2D(tC,c0).r;g-=vec2(texture2D(tC,c0+vec2(e,0.)/${o.crease}).r-h,texture2D(tC,c0+vec2(0.,e)/${o.crease}).r-h)*${o.crumple};
#ifdef SHIRT
{vec2 px=vec2(1.6/${SW}.,1.6/${SH}.);float r=texture2D(tD,vD).r;vec2 gd=vec2(texture2D(tD,vD+vec2(px.x,0.)).r-texture2D(tD,vD-vec2(px.x,0.)).r,-(texture2D(tD,vD+vec2(0.,px.y)).r-texture2D(tD,vD-vec2(0.,px.y)).r));g-=gd*${o.relief || '1.5'};}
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
  linen: { name: 'Green linen shirt', short: 'Green linen', file: 'shirt', disc: '#303a27', thread: '#5a6b48', cloth: { color: '#3a4430', rough: .86, sheen: .35, sheenColor: '#6f7a5e', weave: '3.5', tone: '.55', slub: '.62', bump: '.42', crease: '34.', crumple: '1.5', shirt: 1 }, tex: ['weave_a', 'weave_n'] },
  navy: { name: 'Navy oxford shirt', short: 'Navy oxford', file: 'shirt', disc: '#10141f', thread: '#27314a', cloth: { color: '#1b2231', rough: .8, sheen: .3, sheenColor: '#46526e', weave: '3.2', tone: '.5', slub: '.16', bump: '.34', crease: '40.', crumple: '.75', shirt: 1 }, tex: ['ox_a', 'ox_n'] },
  polo: { name: 'Striped knit polo', short: 'Striped polo', file: 'polo', disc: '#cfc3a2', thread: '#b5a883', cloth: { color: '#ffffff', rough: .95, sheen: .5, sheenColor: '#b8ab93', weave: '12.', tone: '.9', slub: '.12', bump: '.95', crease: '60.', crumple: '.35', shirt: 1, knit: 1, sheet: 'polo', relief: '2.4' }, tex: ['knit_a', 'knit_n'] },
  brown: { name: 'Brown knit polo sweater', short: 'Brown sweater', file: 'brown', long: 1, disc: '#3b281e', thread: '#2a1d17', wear: { open: [1, 0], down: [true, true] }, cloth: { color: '#ffffff', rough: .9, sheen: .38, sheenColor: '#7d6350', weave: '6.4', tone: '.85', slub: '.10', bump: '.55', crease: '64.', crumple: '.32', shirt: 1, knit: 1, mel: 1, sheet: 'brown', relief: '1.7' }, tex: ['mel_a', 'mel_n'] } };
const ART = { linen: 'Linen', navy: 'Oxford', polo: 'Stripes', brown: 'Cocoa' };      // the big quiet word on the wall
const TROUSERS = {
  olive: { name: 'Olive-brown trousers', short: 'Olive-brown', k: 't0', hem: [45.4, 45.8, 50.5, 53.5, 63, 57, 52, 48], cloth: { color: '#7a5f3d', rough: .85, sheen: .2, sheenColor: '#a58a63', weave: '2.2', tone: '.35', slub: '.18', bump: '.25', crease: '46.', crumple: '.42', pants: 1 }, tex: ['weave_a', 'weave_n'] },
  graphite: { name: 'Graphite pleated pants', short: 'Graphite', k: 't1', hem: [45.4, 45.8, 53.5, 58, 69, 63, 57.5, 51], cloth: { color: '#434546', rough: .88, sheen: .22, sheenColor: '#6a6c6e', weave: '11.2', tone: '1.', slub: '.14', bump: '.22', crease: '52.', crumple: '.4', pants: 1, pleat: 1 }, tex: ['glen_a', 'glen_n'] } };
// how each top is worn: open buttons; tuck front, back, left, right; sleeves down left, right; cuffs buttoned left, right
const fresh = k => ({ open: (TOPS[k].wear?.open || (TOPS[k].file === 'polo' ? [1, 1, 0] : [1, 1, 0, 0, 0, 0, 0])).map(Boolean), tuck: [0, 0, 0, 0], down: [...(TOPS[k].wear?.down || [false, false])], cuff: [true, true] });
const outfit = { look: 'ghost', top: 'linen', bottom: 'olive', worn: Object.fromEntries(Object.keys(TOPS).map(k => [k, fresh(k)])) };
const fits = (s, k) => s?.open?.length === outfit.worn[k].open.length && s?.tuck?.length === 4;
try {
  const s = JSON.parse(localStorage.getItem('wardrobe3d')), o = JSON.parse(localStorage.getItem('shirt3d'));
  if (s) { if (s.look === 'form') outfit.look = 'form'; if (TOPS[s.top]) outfit.top = s.top; if (TROUSERS[s.bottom]) outfit.bottom = s.bottom; for (const k in TOPS) if (fits(s.worn?.[k], k)) Object.assign(outfit.worn[k], s.worn[k]); } else if (fits(o, 'linen')) Object.assign(outfit.worn.linen, o);
} catch {}
const keep = () => { try { localStorage.setItem('wardrobe3d', JSON.stringify(outfit)); } catch {} };
let state = outfit.worn[outfit.top];
async function main() {
  const files = {}, texs = {}, file = (f, size) => files[f] ||= load(f, size).catch(e => { delete files[f]; throw e; }), T1 = n => texs[n] ||= tex(n + '.webp');
  const [base, , mc, cr, room, tall] = await Promise.all([file('base', 3.4e6), file(TOPS[outfit.top].file, 3.4e6), tex('macro.webp'), tex('crumple.png'), tex('room.webp', 1), tex('room-tall.webp', 1)]);
  const A = base.A;
  const R = new THREE.WebGLRenderer({ canvas, antialias: false, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
  R.shadowMap.enabled = true; R.shadowMap.type = compares() ? THREE.PCFShadowMap : THREE.BasicShadowMap; canvas.dataset.shadows = R.shadowMap.type === THREE.PCFShadowMap ? 'soft' : 'plain'; R.toneMapping = THREE.NoToneMapping; R.outputColorSpace = THREE.LinearSRGBColorSpace; R.autoClear = false;
  const scene = new THREE.Scene, fig = new THREE.Group; scene.add(fig); fig.scale.setScalar(TALL);
  const sheets = {};
  const solid = (n, col, rough) => { const g = new THREE.BufferGeometry, v = new Float32Array(A[n + '_v'].length); for (let i = 0; i < v.length; i++) v[i] = A[n + '_v'][i] / 16000; g.setAttribute('position', new THREE.BufferAttribute(v, 3)); g.setAttribute('normal', new THREE.BufferAttribute(A[n + '_n'], 3, true)); g.setIndex(new THREE.BufferAttribute(A[n + '_t'], 1)); return new THREE.Mesh(g, new THREE.MeshPhysicalMaterial({ color: col, roughness: rough, sheen: .2, sheenRoughness: .6, sheenColor: new THREE.Color('#ffe3cc') })); };
  const body = solid('body', '#dacfbc', .8), shoe = solid('shoe', '#e6e1d7', .6), sole = solid('sole', '#efece4', .65);
  body.material.sheenColor.set('#fff4e4');
  const armP = solid('arm_pocket', '#dacfbc', .8), armR = solid('arm_rest', '#dacfbc', .8), hands = {}; for (const m of [armP, armR]) m.material.sheenColor.set('#fff4e4');
  const wearable = m => { m.castShadow = m.receiveShadow = true; m.frustumCulled = false; m.material.shadowSide = THREE.DoubleSide; fig.add(m); return m; };
  [body, shoe, sole].forEach(wearable); for (const [k, m] of [['pocket', armP], ['rest', armR]]) { hands[k] = [wearable(m), wearable(new THREE.Mesh(m.geometry, m.material.clone()))]; hands[k][1].scale.x = -1; }
  for (const m of hands.pocket) { const u = m.userData.u = { uA: { value: new THREE.Vector4(9, 0, 0, .9) } }; m.material.onBeforeCompile = q => { Object.assign(q.uniforms, u); q.vertexShader = q.vertexShader.replace('#include <common>', '#include <common>\nuniform vec4 uA;varying float vAy;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvAy=position.y;{float g=smoothstep(uA.w-.05,uA.w,position.y);transformed.x+=uA.y*g;transformed.z+=uA.z*g;}'); q.fragmentShader = q.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec4 uA;varying float vAy;').replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\nif(vAy>uA.x)discard;'); }; }
  const pose = () => { const f = outfit.look === 'form', p = !TOPS[outfit.top].long; for (const m of hands.pocket) m.visible = f && p; for (const m of hands.rest) m.visible = f && !p; UM.value = f && p ? 1 : 0; const knit = TOPS[outfit.top].file === 'polo'; hands.pocket.forEach((m, i) => m.userData.u.uA.value.set(...(state.down[i] ? [.945, .016, .009, .925] : knit ? [1.035, .010, 0, 1.0] : [9, 0, 0, .9]))); };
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
    form.add(cap, foot); for (const x of [cap, foot]) { x.castShadow = x.receiveShadow = true; x.frustumCulled = false; }
  }
  const sew2 = (() => { const c = document.createElement('canvas'); c.width = 256; c.height = 96; const g = c.getContext('2d'); g.fillStyle = '#ece6da'; g.fillRect(0, 0, 256, 96); g.fillStyle = 'rgba(120,105,85,.16)'; for (let i = 0; i < 96; i += 3) g.fillRect(0, i, 256, 1); g.strokeStyle = '#c9bda8'; g.setLineDash([7, 5]); g.lineWidth = 2; g.strokeRect(6, 6, 244, 84); g.fillStyle = '#4a3f33'; g.font = '600 38px Georgia, serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.letterSpacing = '9px'; g.fillText('AMEN', 132, 50); const t = new THREE.CanvasTexture(c); t.anisotropy = 8; return t; })();

  const legs = {}, pair = async id => { const o = TROUSERS[id], [a, n] = await Promise.all(o.tex.map(T1)), k = o.k; if (legs[id]) return legs[id];
    const fine = k => { const g = new THREE.BufferGeometry, n = A[k + 'f_v'].length, P = Float32Array.from(A[k + 'f_v'], x => x / 16000), uv = Float32Array.from(A[k + 'f_uv'], x => x / 100); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(A[k + 'f_n'], 3, true)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setAttribute('pl', new THREE.BufferAttribute(Float32Array.from(A[k + 'f_l'], x => x / 100), 3)); g.setAttribute('pk', new THREE.BufferAttribute(A[k + 'f_k'], 1, true)); g.setAttribute('pm', new THREE.BufferAttribute(A[k + 'f_m'], 3, true)); g.setIndex(new THREE.BufferAttribute(A[k + 'f_t'], 1)); return { g, R: n / 3, ruv: uv, update() {} }; };
    const Q = fine(k);
    return legs[id] = wearable(new THREE.Mesh(Q.g, fabric(o.cloth, { a, n, m: mc, c: cr }))); };

  // ---------- a top: cloth, buttons and its own cloth worker
  const disc = (() => { const s = new THREE.Shape; s.absarc(0, 0, 5.2, 0, Math.PI * 2); for (const [x, y] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) { const h = new THREE.Path; h.absarc(x * 1.25, y * 1.25, .62, 0, Math.PI * 2, true); s.holes.push(h); } const g = new THREE.ExtrudeGeometry(s, { depth: .9, bevelEnabled: true, bevelSize: .5, bevelThickness: .5, bevelSegments: 2, curveSegments: 24 }); g.scale(.001, .001, .001); return g; })();
  const bar = new THREE.BoxGeometry(.0033, .0005, .0004); bar.rotateZ(Math.PI / 4); bar.translate(0, 0, .0015);
  const dist = (p, i, j) => Math.hypot(p[3 * i] - p[3 * j], p[3 * i + 1] - p[3 * j + 1], p[3 * i + 2] - p[3 * j + 2]);
  const tops = {}, sew = async id => {
    const o = TOPS[id], [D, a, n, st] = await Promise.all([file(o.file, 1.7e6), ...o.tex.map(T1), o.cloth.knit && !o.cloth.mel ? texs.stripes ||= tex('stripes.png', 1) : null]); if (tops[id]) return tops[id];
    const X = D.A, V = D.V || D.btn.map(b => b[2]), nb = D.btn.length, knit = !!o.cloth.knit, me = outfit.worn[id], kind = o.file;
    const sheet = sheets[kind] ||= (() => { const t = new THREE.CanvasTexture(drawDetail(kind, D.lines, V, phone ? .6 : .95)); t.anisotropy = 8; return t; })();
    const S = subdivide(X.sv, p => p < 5 || p === 9 || p === 10 ? 0 : p < 7 ? 1 : p < 9 ? p - 5 : 4, X.uv, X.pan, X.tri, (i, v) => X.sv[i] === v, o.cloth.mel ? .0024 : knit ? .0034 : .0013, o.cloth.mel ? .0030 : knit ? .0040 : .0021);
    const duv = new Float32Array(2 * S.R); for (let i = 0; i < S.R; i++) duv.set(place(kind, S.rpan[i], S.ruv[2 * i], S.ruv[2 * i + 1]), 2 * i);
    S.g.setAttribute('duv', new THREE.BufferAttribute(duv, 2)); S.g.setAttribute('tk', new THREE.BufferAttribute(new Float32Array(S.R), 1));
    if (knit) { const kn = new Float32Array(3 * S.R), um = D.lines.mid; for (let i = 0; i < S.R; i++) { const p = S.rpan[i], u = Math.abs(S.ruv[2 * i]), v = S.ruv[2 * i + 1]; let c = v, row = p < 2 ? 0 : 1; if (p === 3 || p === 4) { c = v + 7.0; row = 2; } if (p === 8) { const q = Math.min(1, Math.max(0, (u / um - .5) / .35)), w = q * q * (3 - 2 * q); c = 12 + (v * 1.15 - 6.4) * (1 - w) + ((um * 1.17 - u) * 1.0 + 2) * w; row = 3; } kn.set([o.cloth.mel ? p * .37 : c, row, p < 2 ? 1 : p === 7 ? 2 : 0], 3 * i); } S.g.setAttribute('kn', new THREE.BufferAttribute(kn, 3)); }
    const T = { a, n, m: mc, c: cr, d: sheet, s: st }, mesh = wearable(new THREE.Mesh(S.g, fabric(o.cloth, T))), parts = [mesh];
    const dm = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide }); dm.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float tk;varying float vT,vY;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvT=tk;vY=position.y;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vT,vY;').replace('#include <map_fragment>', `if(vT>.5&&vY<${WAIST})discard;`); }; mesh.customDepthMaterial = dm;
    if (knit) { const f = new THREE.Mesh(S.g, fabric({ ...o.cloth, shell: 1 }, T)); f.material.side = THREE.FrontSide; f.frustumCulled = false; f.receiveShadow = true; fig.add(f); parts.push(f); }
    const mk = (g, c, r) => { const m = new THREE.InstancedMesh(g, new THREE.MeshPhysicalMaterial({ color: c, roughness: r, clearcoat: r < .5 ? .3 : 0, clearcoatRoughness: .35 }), nb + (D.arms ? 2 : 0)); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; fig.add(m); parts.push(m); return m; };
    const discs = mk(disc, o.disc, o.cloth.mel ? .6 : .42), threads = mk(bar, o.thread, .9), lift = o.cloth.mel ? .0021 : knit ? .0032 : .0013;
    const at = D.btn.map((b, i) => ({ hole: S.first(b[0]), sew: S.first(b[1]), below: S.first(i < nb - 1 ? D.btn[i + 1][1] : D.hang ?? D.btn[i - 1][1]), sign: i === nb - 1 && D.hang === undefined ? 1 : -1 })), cuffs = (D.arms || []).map(a => Object.fromEntries(Object.entries(a.btn).map(([k, v]) => [k, S.first(v)])));
    const spots = Array.from({ length: nb + cuffs.length }, () => new THREE.Vector3);
    const gone = p => { const f = (D.arms || []).map(a => [dist(p, a.btn.hole, a.btn.holeD) < .002, dist(p, a.btn.rsew, a.btn.rsewD) < .002]); return f.length ? n => n === 9 || n === 11 ? f[0][0] : n === 10 || n === 12 ? f[1][0] : n === 5 ? f[0][1] : n === 6 ? f[1][1] : false : () => false; };
    const tag = new THREE.Mesh(new THREE.PlaneGeometry(.034, .0128, 6, 1), new THREE.MeshLambertMaterial({ map: sew2, side: THREE.DoubleSide })); tag.receiveShadow = true; tag.frustumCulled = false; fig.add(tag); parts.push(tag); tag.isTag = true;
    const mid = D.collar.map((c, i) => [Math.abs(X.pos[3 * c.s[0]]) - (X.pos[3 * c.s[0] + 2] < 0 ? 9 : 0), i]).sort((a, b) => a[0] - b[0])[0][1], tagA = S.first(D.collar[mid].s[0]), tagB = S.first(D.collar[mid].s[D.collar[mid].s.length - 1]);
    const setTag = () => { const a = new THREE.Vector3().fromArray(S.P, 3 * tagA), b = new THREE.Vector3().fromArray(S.P, 3 * tagB), up = b.clone().sub(a).normalize(), x = new THREE.Vector3(1, 0, 0), z = x.clone().cross(up).normalize(); x.crossVectors(up, z); tag.matrixAutoUpdate = false; tag.matrix.makeBasis(x, up, z).setPosition(a.lerp(b, .5).addScaledVector(z, .0042)); };
    let tk = null;
    const setButtons = () => { const n = new THREE.Vector3, d = new THREE.Vector3, x = new THREE.Vector3, M = new THREE.Matrix4, p = new THREE.Vector3;
      const put = (i, v, o, sign, hide) => { n.fromArray(S.Q, 3 * v); p.fromArray(S.P, 3 * v); d.fromArray(S.P, 3 * o).sub(p).multiplyScalar(sign); d.addScaledVector(n, -d.dot(n)).normalize(); x.crossVectors(d, n); M.makeBasis(x, d, n); p.addScaledVector(n, lift); M.setPosition(p); if (hide) M.scale(new THREE.Vector3(0, 0, 0)); discs.setMatrixAt(i, M); threads.setMatrixAt(i, M); spots[i].copy(p); spots[i].n = n.clone(); if (hide) spots[i].y = -9; };
      at.forEach((b, i) => { const v = me.open[i] ? b.sew : b.hole; put(i, v, b.below, b.sign, tk && tk[D.btn[i][1]] > .5 && S.P[3 * v + 1] < WAIST); });
      cuffs.forEach((c, k) => { const folded = dist(S.P, c.hole, c.holeD) < .002, rolled = dist(S.P, c.rsew, c.rsewD) > .004; if (rolled || folded) put(nb + k, c.rsew, c.rsewD, 1, !rolled); else me.cuff[k] ? put(nb + k, c.hole, c.holeD, 1) : put(nb + k, c.sew, c.sewD, 1); });
      discs.instanceMatrix.needsUpdate = threads.instanceMatrix.needsUpdate = true; };
    const soften = t => { let a = Float32Array.from(t); if (t.every(x => !x)) return a; const c = new Float32Array(a.length); for (let i = 0; i < X.si.length; i++) c[X.si[i]]++; for (let k = 0; k < 5; k++) { const b = new Float32Array(a.length); for (let i = 0; i < X.si.length; i += 2) { const x = X.si[i], y = X.si[i + 1]; b[x] += a[y]; b[y] += a[x]; } for (let i = 0; i < a.length; i++) if (c[i]) a[i] = .4 * a[i] + .6 * b[i] / c[i]; } return a; };
    const G = { id, D, S, spots, parts, knit, nb, resting: true, next: null }; let gen = 0, wore = 'false,false';
    const w = new Worker('worker.js', { type: 'module' });
    w.onerror = e => { $('load').classList.remove('gone'); $('msg').textContent = 'The cloth could not start in this browser'; console.error(e.message); };
    w.onmessage = e => { const m = e.data; if (m.gen !== gen) return; if (m.tuck) { tk = m.tuck; const a = S.g.attributes.tk; a.array.set(S.scalar(soften(tk))); a.needsUpdate = true; } else if (m.p) G.next = m.p; else G.resting = true; };
    const pairs = (a, l, k) => Array.from(l, (x, i) => k ? [a[2 * i], a[2 * i + 1], x, k[i]] : [a[2 * i], a[2 * i + 1], x]);
    const how = () => ({ open: V.map((_, i) => !!me.open[i]), tuck: me.tuck, down: me.down, cuff: me.cuff, V });
    w.postMessage({ init: 1, D: { p: X.pos, S: pairs(X.si, X.sl), B: pairs(X.bi, X.bl, X.bk), zip: D.zip, collar: D.collar, arms: D.arms, cut: D.cut, qw: D.qw, info: Array.from(X.info), btn: D.btn, push: D.push, off: D.off, bend: D.bend, cr: D.cr, lf: D.lf, rw: D.rw }, B: { ...(X.sdfB ? D : base).meta.sdfB, d: (X.sdfB ? X : A).sdfB }, O: { ...(X.sdfB ? D : base).meta.sdfO, d: (X.sdfB ? X : A).sdfO }, ...how() });
    G.wear = (frames = me.down.join() !== wore ? 250 : 190) => { gen++; G.resting = false; wore = me.down.join(); w.postMessage({ ...how(), gen, frames }); };
    G.step = () => { if (!G.next) return false; S.update(G.next, gone(G.next)); setButtons(); setTag(); G.next = null; return true; };
    S.update(X.pos, gone(X.pos)); setButtons(); setTag();
    if (me.tuck.some(Boolean) || me.down.some(Boolean) || me.open.join() !== fresh(id).open.join()) G.wear();
    return tops[id] = G; };

  // light: a window sun, plus sky samples that move a little every frame and are averaged
  const NS = phone ? 3 : 4, lights = []; const light = size => { const l = new THREE.DirectionalLight(0xffffff, 1); l.castShadow = true; l.shadow.mapSize.set(size, size); Object.assign(l.shadow.camera, { left: -1.05, right: 1.05, top: 1.05, bottom: -1.05, near: .5, far: 9 }); l.shadow.normalBias = .0009; l.shadow.bias = -.00012; l.target.position.set(0, .9, 0); scene.add(l, l.target); lights.push(l); return l; };
  const sun = light(phone ? 1536 : 2048); for (let i = 0; i < NS; i++) light(phone ? 768 : 1024);
  scene.add(new THREE.HemisphereLight('#fff6e9', '#c9a67c', .5));
  const SUN = new THREE.Vector3(-.62, .62, .62).normalize(), WIN = new THREE.Vector3(-.86, .32, .40).normalize();
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(9, 9), new THREE.MeshLambertMaterial({ color: '#fff', blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.ZeroFactor, blendDst: THREE.SrcColorFactor, depthWrite: false, transparent: true })); floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; floor.renderOrder = -1; scene.add(floor);
  const halton = (i, b) => { let f = 1, r = 0; while (i > 0) { f /= b; r += f * (i % b); i = Math.floor(i / b); } return r; };
  const dir = new THREE.Vector3;
  let reach = 0; const focus = new THREE.Vector3;
  function near() { const h = Math.min(1.05, Math.max(.24, Math.max(v.h, Math.min(v.w, 1.1)) * .62)); focus.set(h > 1 ? 0 : v.cx, h > 1 ? .9 : v.cy, 0); for (const l of lights) { l.target.position.copy(focus); if (h !== reach) { Object.assign(l.shadow.camera, { left: -h, right: h, top: h, bottom: -h }); l.shadow.camera.updateProjectionMatrix(); } l.shadow.normalBias = .0004 + .0006 * h; } reach = h; }
  function aim(k) {                                   // k = 0: steady set, k > 0: jittered
    const E = [.5, .485, .46];
    const j = k ? [halton(k, 2) - .5, halton(k, 3) - .5] : [0, 0];
    dir.copy(SUN).add(new THREE.Vector3(j[0] * .22, j[1] * .22, -j[0] * .16)).normalize(); sun.position.copy(dir).multiplyScalar(4).add(sun.target.position); sun.color.setRGB(1, .925, .80); sun.intensity = 2.75;
    E[0] += sun.intensity * dir.y; E[1] += sun.intensity * dir.y * .925; E[2] += sun.intensity * dir.y * .80;
    for (let i = 0; i < NS; i++) {
      const q = k ? k * NS + i : i, a = k ? halton(q, 5) : (i + .5) / NS, b = k ? halton(q, 7) : (i * .618 + .15) % 1, y = .04 + .94 * a, r = Math.sqrt(1 - y * y), t = b * Math.PI * 2, l = lights[i + 1];
      dir.set(Math.cos(t) * r, y, Math.sin(t) * r); const w = Math.max(0, dir.dot(WIN)), L = (.34 + 2.3 * w ** 3) * 4.6 / NS; l.position.copy(dir).multiplyScalar(4).add(l.target.position); const warm = 1 - .5 * w; l.color.setRGB(1, .97 - .03 * warm, .95 - .12 * warm); l.intensity = L;
      E[0] += L * y; E[1] += L * y * l.color.g; E[2] += L * y * l.color.b;
    }
    floor.material.color.setRGB(Math.PI / E[0], Math.PI / E[1], Math.PI / E[2]).multiplyScalar(1 / 1);
  }

  // backdrop and averaging
  const tri = new THREE.BufferGeometry; tri.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
  const quad = (f, u, x) => { const s = new THREE.Scene, m = new THREE.Mesh(tri, new THREE.ShaderMaterial({ uniforms: u, vertexShader: 'varying vec2 v;void main(){v=position.xy*.5+.5;gl_Position=vec4(position.xy,1.,1.);}', fragmentShader: f, depthTest: false, depthWrite: false, ...x })); m.frustumCulled = false; s.add(m); return { s, u }; };
  const cam0 = new THREE.Camera;
  const back = quad('varying vec2 v;uniform sampler2D t;uniform sampler2D w;uniform vec4 r,q;uniform float a;void main(){vec3 c=texture2D(t,clamp(r.xy+v*r.zw,.001,.999)).rgb;vec2 p=q.xy+v*q.zw;float k=p.x>0.&&p.x<1.&&p.y>0.&&p.y<1.?texture2D(w,p).r:0.;gl_FragColor=vec4(mix(c,vec3(.105,.050,.016),k*a),1.);}', { t: { value: room }, r: { value: new THREE.Vector4 }, w: { value: null }, q: { value: new THREE.Vector4 }, a: { value: .15 } });
  const words = {}, word = t => words[t] ||= (() => { const c = document.createElement('canvas'), g = c.getContext('2d'), f = '700 300px -apple-system,BlinkMacSystemFont,"SF Pro Display",Inter,"Helvetica Neue",system-ui,sans-serif'; g.font = f; g.letterSpacing = '-16px'; c.width = Math.ceil(g.measureText(t).width) + 24; c.height = 330; g.font = f; g.letterSpacing = '-16px'; g.fillStyle = '#000'; g.fillRect(0, 0, c.width, 330); g.fillStyle = '#fff'; g.textBaseline = 'alphabetic'; g.fillText(t, 12, 258); const x = new THREE.CanvasTexture(c); x.generateMipmaps = false; x.minFilter = THREE.LinearFilter; x.asp = c.width / 330; return x; })(), shot = { bg: null };
  const copy = quad('varying vec2 v;uniform sampler2D t;uniform float a;void main(){gl_FragColor=vec4(texture2D(t,v).rgb,a);}', { t: { value: null }, a: { value: 1 } }, { transparent: true });
  const show = quad('varying vec2 v;uniform sampler2D t;void main(){vec3 c=max(texture2D(t,v).rgb,0.);c=mix(c*12.92,1.055*pow(c,vec3(1./2.4))-.055,step(.0031308,c));float n=fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453);gl_FragColor=vec4(c+(n-.5)/255.,1.);}', { t: { value: null } });
  let rt, acc, W = 0, H = 0; const cam = new THREE.PerspectiveCamera(25.2, 1, 1, 12); cam.position.set(0, 1.02, 5.6); cam.lookAt(0, .92, 0);
  const VH = 2 * 5.6 * Math.tan(25.2 * Math.PI / 360);
  const v = { yaw: 0, yawT: 0, zoom: 1, zoomT: 1, px: 0, py: 0, pxT: 0, pyT: 0 };
  function size() {
    const pr = Math.min(devicePixelRatio || 1, phone ? 2 : 1.75); const w = Math.round(innerWidth * pr), h = Math.round(innerHeight * pr); if (w === W && h === H) return; W = w; H = h; R.setSize(w, h, false); rt?.dispose(); acc?.dispose();
    rt = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples: 4 }); acc = new THREE.WebGLRenderTarget(w, h, { type: THREE.FloatType, depthBuffer: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }); if (!R.extensions.has('EXT_float_blend') || !R.extensions.has('EXT_color_buffer_float')) acc.texture.type = THREE.HalfFloatType; dirty();
  }
  function frameView(jx, jy) {                        // which part of the room we look at, in metres at the figure
    const asp = W / H, small = innerWidth <= 1000 || asp < 1, img = asp < .95 ? tall : room, IH = img === tall ? VH / (.6 / .483) ** -1 : VH, IW = IH * (img === tall ? .75 : 1.8), top = img === tall ? .655 * IH : .8665 * IH;
    const p = (innerHeight - $('tabs').getBoundingClientRect().top + 6) / innerHeight; let h = Math.min(small ? Math.min(IH, 1.86 / (1 - p - .1)) : Math.min(VH, 1.84 / (1 - p - .07)), IW / asp);
    let cx = 0, cy = h * (.5 - p) - .07;
    h /= v.zoom; const k = 1 - 1 / v.zoom; cx = cx / v.zoom + v.px * k; cy = cy * (1 - k) + (small ? 1.24 - .5 * p * h / v.zoom : 1.24) * k + v.py * k; const w = h * asp;
    const lim = (c, half, lo, hi) => hi - lo < 2 * half ? (lo + hi) / 2 : Math.min(hi - half, Math.max(lo + half, c)); cx = lim(cx, w / 2, -IW / 2, IW / 2); cy = lim(cy, h / 2, top - IH, top);
    back.u.t.value = shot.bg || img; { const W0 = word(ART[outfit.top]), full = Math.min(h * v.zoom, VH) * asp, ww = Math.min(1.75, full * .84), wh = ww / W0.asp, y0 = (small ? 1.50 : 1.36) + fig.position.y - wh * .5; back.u.w.value = W0; back.u.q.value.set((cx - w / 2 + ww / 2) / ww, (cy - h / 2 - y0) / wh, w / ww, h / wh); } back.u.r.value.set((cx - w / 2 + IW / 2) / IW, (cy - h / 2 - (top - IH)) / IH, w / IW, h / IH);
    const F = H / h; cam.aspect = 1; cam.setViewOffset(VH * F, VH * F, (cx - w / 2 + VH / 2) * F + jx, (.92 + VH / 2 - cy - h / 2) * F + jy, W, H); v.mpp = h / innerHeight; v.cx = cx; v.cy = cy; v.w = w; v.h = h;
  }
  let n = 0, moving = 0; const MAX = phone ? 48 : 96; const dirty = () => { n = 0; };
  function draw() {
    const k = moving > 0 ? 0 : n; const j = k ? [halton(k, 2) - .5, halton(k, 3) - .5] : [0, 0];
    UH.value = k ? halton(k, 11) : .22; frameView(...j); near(); fig.rotation.y = v.yaw; aim(k);
    R.setRenderTarget(rt); R.clear(); R.render(back.s, cam0); R.render(scene, cam);
    R.setRenderTarget(acc); copy.u.t.value = rt.texture; copy.u.a.value = k ? 1 / (k + 1) : 1; R.render(copy.s, cam0);
    R.setRenderTarget(null); show.u.t.value = acc.texture; R.render(show.s, cam0); n = k + 1;
  }
  // ---------- controls
  let G = null; const sides = ['Front', 'Back', 'Left', 'Right'], wear = f => { G.wear(f); paint(); keep(); };
  $('sides').innerHTML = sides.map((x, i) => `<button data-i="${i}">${x}</button>`).join('');
  $('arms').innerHTML = ['Left', 'Right'].map((x, i) => `<button data-i="${i}" aria-label="${x} sleeve">${x}<b></b></button>`).join('') + ['Left', 'Right'].map((x, i) => `<button data-c="${i}" aria-label="${x} cuff">${x[0]} cuff</button>`).join('');
  for (const [id, L] of [['tops', TOPS], ['legs', TROUSERS]]) $(id).innerHTML = Object.entries(L).map(([k, o]) => `<button data-k="${k}" aria-label="${o.name}" ><span class="pic"><img src="th_${k}.webp" alt=""></span><b>${o.short}</b></button>`).join('');
  function paint() {
    const up = G.knit ? 'Pushed' : 'Rolled';
    [...$('arms').children].forEach((b, i) => { const k = i % 2, t = b.querySelector('b'); if (i < 2) { b.setAttribute('aria-pressed', state.down[k]); t.textContent = state.down[k] ? '↓' : '↑'; b.setAttribute('aria-label', `${k ? 'Right' : 'Left'} sleeve ${state.down[k] ? 'down' : up.toLowerCase() + ' up'}`); } else { b.hidden = G.knit || !state.down[k]; b.setAttribute('aria-pressed', state.down[k] && state.cuff[k]); b.setAttribute('aria-label', `${k ? 'Right' : 'Left'} cuff ${state.cuff[k] ? 'buttoned' : 'undone'}`); } });
    for (const b of $('roll').children) { b.setAttribute('aria-pressed', state.down.every(d => +d === +b.dataset.d)); b.setAttribute('aria-label', +b.dataset.d ? 'Both sleeves down' : `Both sleeves ${up.toLowerCase()} up`); }
    [...$('btns').children].forEach((b, i) => b.setAttribute('aria-pressed', !state.open[i])); $('all').textContent = state.open.every(Boolean) ? 'Fasten all' : 'Undo all';
    [...$('sides').children].forEach((b, i) => { b.setAttribute('aria-pressed', !!state.tuck[i]); b.setAttribute('aria-label', `${sides[i]} ${state.tuck[i] ? 'tucked in' : 'out'}`); });
    for (const b of $('tuck').children) b.setAttribute('aria-pressed', b.dataset.t === state.tuck.join(''));
    const T = state.tuck, t = T.every(Boolean) ? 'tucked in all round' : T.join('') === '1000' ? 'front tucked in' : T.some(Boolean) ? 'partly tucked in' : 'worn loose', d = state.down;
    $('how').textContent = (d[0] !== d[1] ? 'One sleeve ' + up.toLowerCase() + ' up' : d[0] ? 'Sleeves down' : 'Sleeves ' + up.toLowerCase() + ' up') + ', ' + t; pose(); dirty();
    for (const [slot, L, k] of [['tops', TOPS, outfit.top], ['legs', TROUSERS, outfit.bottom]]) { const q = document.querySelector(`#pieces [data-slot=${slot}]`); q.querySelector('img').src = `th_${k}.webp`; q.querySelector('b').textContent = L[k].name; const w = document.querySelector(`#mini [data-slot=${slot}]`); w.querySelector('img').src = `th_${k}.webp`; w.setAttribute('aria-label', `Change ${slot === 'tops' ? 'top' : 'trousers'}, now ${L[k].name}`); }
    for (const [id, k] of [['tops', outfit.top], ['legs', outfit.bottom]]) for (const b of $(id).children) b.setAttribute('aria-pressed', b.dataset.k === k);
  }
  function look(k) {                                  // mannequin or invisible
    const f = k === 'form'; outfit.look = f ? 'form' : 'ghost'; body.visible = form.visible = f; pose(); fig.position.y = f ? FOOT * TALL : 0; if (G) for (const t of Object.values(tops)) for (const m of t.parts) if (m.isTag) m.visible = t === G && !f;
    for (const b of $('look').children) b.setAttribute('aria-pressed', b.dataset.k === outfit.look); keep(); dirty();
  }
  const slot = k => { $('outfit').dataset.slot = k; for (const b of document.querySelectorAll('#pieces [data-slot],#mini [data-slot]')) b.setAttribute('aria-expanded', b.dataset.slot === k); if (k) { $('slotname').textContent = k === 'tops' ? 'Tops' : 'Trousers'; tab(''); $(k).querySelector('[aria-pressed=true]')?.scrollIntoView({ block: 'nearest', inline: 'center' }); } };
  const tab = t => { $('panel').dataset.tab = t; for (const x of $('tabs').children) if (x.dataset.p) x.setAttribute('aria-expanded', x.dataset.p === t); };
  $('pieces').onclick = $('mini').onclick = e => { const b = e.target.closest('button'); if (b) { const k = b.dataset.slot; slot($('outfit').dataset.slot === k ? '' : k); if ($('outfit').dataset.slot && b.closest('#pieces')) $('done').focus({ preventScroll: true }); } };
  $('done').onclick = () => { const k = $('outfit').dataset.slot; slot(''); document.querySelector(`#pieces [data-slot=${k}]`)?.focus({ preventScroll: true }); };
  addEventListener('keydown', e => { if (e.key === 'Escape') { if ($('outfit').dataset.slot) $('done').click(); else tab(''); } });
  $('look').onclick = e => { const b = e.target.closest('button'); if (b) look(b.dataset.k); };
  let asked = 0;
  async function dress(top, bottom) {                 // change what the figure wears
    const mine = ++asked, slow = setTimeout(() => { $('msg').textContent = 'Fetching it from the wardrobe'; $('bar').value = 0; $('load').classList.remove('gone'); }, 250);
    try {
      const [g, l] = await Promise.all([sew(top), pair(bottom)]); if (mine !== asked) return;
      for (const t of Object.values(tops)) for (const m of t.parts) m.visible = t === g; for (const q of Object.values(legs)) q.visible = q === l;
      outfit.top = top; outfit.bottom = bottom; state = outfit.worn[top]; const names = g.nb === 2 ? ['Top', 'Bottom'] : g.knit ? ['Top', 'Middle', 'Bottom'] : ['Collar', '1', '2', '3', '4', '5', '6'];
      if (G !== g) { G = g; $('btns').style.setProperty('--n', names.length); $('btns').innerHTML = names.map((x, i) => `<button data-i="${i}" aria-label="${+x ? 'Button ' + x : x + ' button'}"><i>${g.knit ? i + 1 : x === 'Collar' ? 'C' : x}</i></button>`).join(''); }
      $('name').textContent = TOPS[top].name; $('with').textContent = 'with ' + TROUSERS[bottom].name.toLowerCase(); canvas.setAttribute('aria-label', `${TOPS[top].name} with ${TROUSERS[bottom].name.toLowerCase()} in 3D. Drag to turn it, or use the arrow keys.`);
      paint(); look(outfit.look);
    } catch (e) { if (mine === asked && G) { $('with').textContent = 'That one could not load. Please try again.'; paint(); } if (!G) throw e; console.warn(e); }
    finally { clearTimeout(slow); if (mine === asked && G) $('load').classList.add('gone'); }
  }
  $('tops').onclick = e => { const b = e.target.closest('button'); if (b) dress(b.dataset.k, outfit.bottom); };
  $('legs').onclick = e => { const b = e.target.closest('button'); if (b) dress(outfit.top, b.dataset.k); };
  $('roll').onclick = e => { const b = e.target.closest('button'); if (b) { state.down = [!!+b.dataset.d, !!+b.dataset.d]; wear(); } };
  $('arms').onclick = e => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.i) state.down[+b.dataset.i] = !state.down[+b.dataset.i]; else state.cuff[+b.dataset.c] = !state.cuff[+b.dataset.c]; wear(); };
  $('tabs').onclick = e => { const b = e.target.closest('button'); if (!b) return; if (!b.dataset.p) { const a = [0, -90, 180, 90], d = Math.round(v.yawT * 2 / Math.PI) & 3; go(a[({ 0: 0, 3: 1, 2: 2, 1: 3 })[d] + 1 & 3]); return; } tab($('panel').dataset.tab === b.dataset.p ? '' : b.dataset.p); if (innerWidth <= 1000 || innerWidth < innerHeight) slot(''); };
  const toggle = i => { if (i >= G.nb) { const c = i - G.nb; if (state.down[c]) { state.cuff[c] = !state.cuff[c]; wear(); } return; } state.open[i] = !state.open[i]; wear(); };
  $('btns').onclick = e => { const b = e.target.closest('button'); if (b) toggle(+b.dataset.i); };
  $('all').onclick = () => { const o = !state.open.every(Boolean); state.open.fill(o); wear(); };
  $('sides').onclick = e => { const b = e.target.closest('button'); if (b) { state.tuck[+b.dataset.i] ^= 1; wear(); } };
  $('tuck').onclick = e => { const b = e.target.closest('button'); if (b) { state.tuck = [...b.dataset.t].map(Number); wear(); } };
  const go = (a, z = 1, y = 0) => { const d = a * Math.PI / 180; v.yawT = d + Math.round((v.yaw - d) / (2 * Math.PI)) * 2 * Math.PI; v.zoomT = z; v.pxT = 0; v.pyT = y; if (still) Object.assign(v, { yaw: v.yawT, zoom: z, px: 0, py: y }); };

  const pts = new Map; let down = null, pinch = 0;
  const hit = e => { let best = -1, bd = 18; const q = new THREE.Vector3; G.spots.forEach((s, i) => { q.copy(s).applyAxisAngle(new THREE.Vector3(0, 1, 0), v.yaw); if (s.y < 0 || (s.n ? s.n.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), v.yaw).z : q.z) < .1) return; q.multiplyScalar(TALL); q.y += fig.position.y; q.project(cam); const d = Math.hypot((q.x + 1) / 2 * innerWidth - e.clientX, (1 - q.y) / 2 * innerHeight - e.clientY); if (d < bd) { bd = d; best = i; } }); return best; };
  canvas.onpointerdown = e => { canvas.setPointerCapture(e.pointerId); pts.set(e.pointerId, [e.clientX, e.clientY]); down = [e.clientX, e.clientY, 0]; pinch = 0; };
  canvas.onpointermove = e => {
    const p = pts.get(e.pointerId); if (!p) { canvas.classList.toggle('hit', hit(e) >= 0); return; } const dx = e.clientX - p[0], dy = e.clientY - p[1]; p[0] = e.clientX; p[1] = e.clientY; if (down) down[2] += Math.abs(dx) + Math.abs(dy);
    if (pts.size === 2) { const [a, b] = [...pts.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pinch) v.zoom = v.zoomT = Math.min(7, Math.max(1, v.zoomT * d / pinch)); pinch = d; return; }
    v.yaw = v.yawT = v.yaw + dx * .009; if (v.zoom > 1.05) v.py = v.pyT = Math.max(-1.2, Math.min(.5, v.py + dy * v.mpp / (1 - 1 / v.zoom)));
  };
  canvas.onpointerup = canvas.onpointercancel = e => { pts.delete(e.pointerId); if (e.type === 'pointerup' && down && down[2] < 6) { const i = hit(e); if (i >= 0) toggle(i); } down = null; pinch = 0; };
  canvas.addEventListener('wheel', e => { e.preventDefault(); v.zoomT = Math.min(7, Math.max(1, v.zoomT * Math.exp(-e.deltaY * .0022))); }, { passive: false });
  canvas.ondblclick = () => v.zoomT > 1.05 ? go(0) : go(v.yawT * 180 / Math.PI, innerWidth <= 1000 ? 2.3 : 2.6, .12);
  canvas.onkeydown = e => { const k = { ArrowLeft: -.26, ArrowRight: .26 }[e.key]; if (k) v.yawT += k; else if (e.key === '+' || e.key === '=') v.zoomT = Math.min(7, v.zoomT * 1.25); else if (e.key === '-') v.zoomT = Math.max(1, v.zoomT / 1.25); else return; e.preventDefault(); };
  await dress(outfit.top, outfit.bottom); addEventListener('resize', size); size();
  let last = '';
  (function loop() {
    requestAnimationFrame(loop);
    for (const k of ['yaw', 'zoom', 'px', 'py']) { const d = v[k + 'T'] - v[k]; v[k] = Math.abs(d) < 5e-4 ? v[k + 'T'] : v[k] + d * .16; }
    document.querySelector('header').classList.toggle('away', v.zoom > 1.25);
    const now = [v.yaw, v.zoom, v.px, v.py].join(); let mv = now !== last; last = now;
    if (G.step()) mv = true;
    if (mv || pts.size) { moving = 4; if (mv) n = 0; } else if (moving > 0) { moving--; if (!moving) n = 0; }
    if (moving > 0 ? (mv || n === 0) : n < MAX) draw();
  })();
  window.shirt3d = { outfit, dress, look, fig, shot, back, floor, form, body, shoe, sole, hands, tops, legs, dirty, THREE, slot, get state() { return state; }, get spots() { return G.spots; }, get G() { return G; }, cam, v, wear, go, get n() { return n; }, get resting() { return G.resting && !G.next; }, MAX };
}
main().catch(e => { console.error(e); $('msg').textContent = 'This could not load. Please reopen the page.'; });
