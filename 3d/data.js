// Reading the clothes: files are unpacked and their surfaces prepared here, away from the page.
// every file is one zipped block: a list of arrays, each stored as steps from its neighbours, low bytes before high bytes
const KIND = { float32: Float32Array, int16: Int16Array, uint16: Uint16Array, uint8: Uint8Array, int8: Int8Array, uint32: Uint32Array, int32: Int32Array };
// one small loop per size keeps this quick on a phone
const one = (a, r, p, n) => { for (let i = 0; i < n; i++) { const u = r[p + i]; a[i] = u >>> 1 ^ -(u & 1); } };
const two = (a, r, p, n) => { for (let i = 0, h = p + n; i < n; i++) { const u = r[p + i] | r[h + i] << 8; a[i] = u >>> 1 ^ -(u & 1); } };
const four = (a, r, p, n) => { for (let i = 0, h = p + n, k = h + n, l = k + n; i < n; i++) { const u = r[p + i] | r[h + i] << 8 | r[k + i] << 16 | r[l + i] << 24; a[i] = u >>> 1 ^ -(u & 1); } };
const add1 = (a, q, n) => { for (let i = q; i < n; i++) a[i] += a[i - q]; }, add2 = (a, q, n) => { for (let i = q; i < n; i++) a[i] += a[i - q]; }, add4 = (a, q, n) => { for (let i = q; i < n; i++) a[i] += a[i - q]; };
export const scaled = (a, f, O) => { const n = a.length, o = new O(n); for (let i = 0; i < n; i++) o[i] = a[i] * f; return o; };
// the text of a file is {"z":"<base64>"}: straight from bytes to bytes
const C64 = new Uint8Array(256); for (let i = 0; i < 64; i++) C64['ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'.charCodeAt(i)] = i;
function plainBytes(t) {
  let a = t.indexOf(58) + 1; while (t[a] !== 34) a++; a++; let b = t.lastIndexOf(34); while (t[b - 1] === 61) b--;
  const n = b - a, o = new Uint8Array(n * 3 >> 2); let j = 0; for (let i = a; i < b; i += 4) { const v = C64[t[i]] << 18 | C64[t[i + 1]] << 12 | (i + 2 < b ? C64[t[i + 2]] << 6 : 0) | (i + 3 < b ? C64[t[i + 3]] : 0); o[j++] = v >> 16; if (j < o.length) o[j++] = v >> 8; if (j < o.length) o[j++] = v; }
  return o;
}
export async function unpack(text) {
  const raw = new Uint8Array(await new Response(new Blob([plainBytes(text)]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()), n = new DataView(raw.buffer).getUint32(0, true), J = JSON.parse(new TextDecoder().decode(raw.subarray(4, 4 + n))), A = {}; let at = 4 + n;
  for (const [k, [kind, len, steps]] of Object.entries(J.arr)) {
    const a = new KIND[kind](len), w = a.BYTES_PER_ELEMENT; [, one, two, , four][w](a, raw, at, len); at += w * len; for (const q of steps.slice().reverse()) [, add1, add2, , add4][w](a, q, len);
    const f = J.scale?.[k]; A[k] = f ? scaled(a, 1 / f, Float32Array) : k.startsWith('sdf') ? scaled(a, 10, Int16Array) : a;
  }
  const X = A; return { ...J, A, ...(X.sv && X.pan && X.uv && X.tri ? { M: refine(X.sv, X.uv, X.pan, X.tri) } : {}) };
}

// ---------- smooth surface: one round of Loop subdivision, precomputed as weights
const group = p => p < 5 || p === 9 || p === 10 ? 0 : p < 7 ? 1 : p < 9 ? p - 5 : 4;
function refine(sv, uv, pan, tri) {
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
  // the pattern is smoothed with the same weights as the surface, so prints and stitching run straight
  { const o = Float64Array.from(ruv); for (let r = 0; r < rnode.length; r++) { let x = 0, y = 0, ok = true; for (const [j, w] of W[rnode[r]]) { let q = -1, d = 12; for (const k of at0[j]) if (pan[k] === rpan[r]) { const e = (uv[2 * k] - o[2 * r]) ** 2 + (uv[2 * k + 1] - o[2 * r + 1]) ** 2; if (e < d) { d = e; q = k; } } if (q < 0) { ok = false; break; } x += w * uv[2 * q]; y += w * uv[2 * q + 1]; } if (ok) { ruv[2 * r] = x; ruv[2 * r + 1] = y; } } }
  // open edges get the thickness of a folded hem
  const own = new Map; for (let i = 0; i < nr; i++) { let o = own.get(sv[i]); if (!o) own.set(sv[i], o = new Set); o.add(node[i]); }
  const joined = new Uint8Array(N); for (let i = 0; i < nn; i++) joined[i] = own.get(src[i]).size > 1 ? 1 : 0; for (const q of E.values()) joined[q.id] = joined[q.a] && joined[q.b] ? 1 : 0;
  const ec = new Map; for (let t = 0; t < idx.length; t += 3) for (let e = 0; e < 3; e++) { const a = idx[t + e], b = idx[t + (e + 1) % 3], x = rnode[a], y = rnode[b], k = x < y ? x * 131072 + y : y * 131072 + x; const q = ec.get(k); q ? q[2]++ : ec.set(k, [a, b, 1]); }
  const rim = [], R0 = rnode.length; for (const [a, b, c] of ec.values()) if (c === 1 && !(joined[rnode[a]] && joined[rnode[b]])) { const o = rnode.length; rim.push(a, b); for (const i of [a, b, a, b]) { rnode.push(rnode[i]); ruv.push(ruv[2 * i], ruv[2 * i + 1]); rpan.push(rpan[i]); } idx.push(o, o + 2, o + 1, o + 1, o + 2, o + 3); }
  const R = rnode.length, top = new Int32Array(sv.reduce((a, b) => Math.max(a, b), 0) + 1).fill(-1); for (let i = 0; i < nr; i++) if (top[sv[i]] < 0) top[sv[i]] = i;
  return { N, R, R0, st, cI: Uint32Array.from(ci), cW: Float32Array.from(cw), ni: Uint32Array.from(nidx), rn: Uint32Array.from(rnode), uv: Float32Array.from(ruv), ruv: Float64Array.from(ruv), rpan: Uint8Array.from(rpan), rim: Uint32Array.from(rim), idx: R < 65536 ? Uint16Array.from(idx) : Uint32Array.from(idx), top };
}

// everything in it that can be handed over without copying
export const loads = D => [...new Set([...Object.values(D.A), ...Object.values(D.M || {})].filter(a => a?.buffer).map(a => a.buffer))];
