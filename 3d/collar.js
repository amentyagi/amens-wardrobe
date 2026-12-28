// An ironed collar: it keeps its cut, and follows the neckline of the shirt wherever the cloth goes.
// F: points in rows from the seam up, the shirt they were cut for (dn), neck: the shirt's points along the neckline
export function collar(F, neck, place) {
  const X = { ...F.A, ct: F.A.ct.slice().reverse(), cb: F.A.cb.slice().reverse() }, n = X.cc.length, K = neck.length, cols = F.cols, e = X.cb, R = n + 2 * e.length, P = new Float32Array(3 * R), Q = new Float32Array(3 * R), uv = new Float32Array(2 * R), duv = new Float32Array(2 * R), idx = new Uint16Array(X.ct.length + 3 * e.length), sn = new Float32Array(3 * n);
  const pts = new Float64Array(3 * K), tan = new Float64Array(3 * K), tmp = new Float64Array(3 * K), at = new Uint8Array(cols), mix = new Float64Array(cols), fr = new Float64Array(12 * cols), loc = new Float32Array(3 * n), pair = new Uint16Array(R), raw = new Float64Array(3 * K), end = new Float32Array(cols); let shut = 0, side = 0;
  const soft = (a, n) => { for (let r = 0; r < n; r++) { for (let k = 0; k < K; k++) { const x = 3 * Math.max(0, k - 1), y = 3 * Math.min(K - 1, k + 1); for (let c = 0; c < 3; c++) tmp[3 * k + c] = (a[x + c] + 2 * a[3 * k + c] + a[y + c]) / 4; } a.set(tmp); } };
  const line = p => {                               // the neckline and which way it runs: its shape as cut, plus a calm version of how it has moved
    for (let k = 0; k < K; k++) for (let c = 0; c < 3; c++) pts[3 * k + c] = p[3 * neck[k] + c] - X.dn[3 * neck[k] + c];
    raw.set(pts); soft(pts, 5); for (let k = 0; k < 3 * K; k++) raw[k] -= pts[k]; for (let k = 0; k < K; k++) for (let c = 0; c < 3; c++) pts[3 * k + c] += X.dn[3 * neck[k] + c];
    for (let k = 0; k < K; k++) { const a = 3 * Math.max(0, k - 1), b = 3 * Math.min(K - 1, k + 1); for (let c = 0; c < 3; c++) tan[3 * k + c] = pts[b + c] - pts[a + c]; }
    soft(tan, 3); };
  const frames = () => { for (let i = 0; i < cols; i++) { const a = 3 * at[i], b = a + 3, m = mix[i], o = 12 * i; let x = 0, y = 0, z = 0, l;
    for (let c = 0; c < 3; c++) fr[o + c] = pts[a + c] + (pts[b + c] - pts[a + c]) * m; x = tan[a] + (tan[b] - tan[a]) * m; y = tan[a + 1] + (tan[b + 1] - tan[a + 1]) * m; z = tan[a + 2] + (tan[b + 2] - tan[a + 2]) * m; l = Math.hypot(x, y, z) || 1; x /= l; y /= l; z /= l;
    l = Math.hypot(x, z) || 1; const u = -z / l, w = x / l; fr[o + 3] = x; fr[o + 4] = y; fr[o + 5] = z; fr[o + 6] = u; fr[o + 7] = 0; fr[o + 8] = w; fr[o + 9] = -y * w; fr[o + 10] = z * u * -1 + x * w; fr[o + 11] = y * u; } };
  line(X.dn);
  for (let i = 0, j = 0; j < n; j++) if (!X.cr[j]) { i = X.cc[j]; let b = 9; for (let k = 0; k < K - 1; k++) { let d = 0, l = 0; for (let c = 0; c < 3; c++) { const s = pts[3 * k + 3 + c] - pts[3 * k + c]; d += (X.cp[3 * j + c] - pts[3 * k + c]) * s; l += s * s; } const t = Math.min(1, Math.max(0, d / l)); d = 0; for (let c = 0; c < 3; c++) d += (X.cp[3 * j + c] - pts[3 * k + c] - t * (pts[3 * k + 3 + c] - pts[3 * k + c])) ** 2; if (d < b) { b = d; at[i] = k; mix[i] = t; } } }
  frames(); for (let j = 0; j < n; j++) { const o = 12 * X.cc[j]; for (let q = 0; q < 3; q++) { let s = 0; for (let c = 0; c < 3; c++) s += (X.cp[3 * j + c] - fr[o + c]) * fr[o + 3 + 3 * q + c]; loc[3 * j + q] = s; } pair[j] = j; }
  idx.set(X.ct); for (let q = 0; q < e.length; q += 2) { const o = n + 2 * q, i = X.ct.length + 3 * q; pair[o] = pair[o + 2] = e[q]; pair[o + 1] = pair[o + 3] = e[q + 1]; idx.set([o, o + 2, o + 1, o + 1, o + 2, o + 3], i); }
  for (let j = 0; j < R; j++) { const k = pair[j], u = X.cuv[2 * k], v = X.cuv[2 * k + 1]; uv[2 * j] = u; uv[2 * j + 1] = v; duv.set(place(u, v), 2 * j); }
  // fastened at the neck, the two ends stand up instead of leaning open
  for (let j = 0; j < n; j++) if (X.cr[j] > 20) side += loc[3 * j + 1]; side = Math.sign(side);
  { const d = new Float32Array(cols); for (let i = 1; i < cols; i++) d[i] = d[i - 1] + Math.hypot(fr[12 * i] - fr[12 * i - 12], fr[12 * i + 1] - fr[12 * i - 11], fr[12 * i + 2] - fr[12 * i - 10]); for (let i = 0; i < cols; i++) { const t = Math.max(0, 1 - Math.min(d[i], d[cols - 1] - d[i]) / .13); end[i] = t * t * (3 - 2 * t); } }
  const update = (p, open = true, now = false) => {
    shut += ((open ? 0 : 1) - shut) * (now ? 1 : .15); line(p); frames(); sn.fill(0);
    for (let j = 0; j < n; j++) { const o = 12 * X.cc[j], a = loc[3 * j], d = loc[3 * j + 2], b = loc[3 * j + 1] - side * shut * end[X.cc[j]] * .5 * Math.min(.034, Math.max(0, d)), k = 3 * at[X.cc[j]], m = mix[X.cc[j]], w = Math.max(0, 1 - X.cr[j] / 5); for (let c = 0; c < 3; c++) P[3 * j + c] = (raw[k + c] + (raw[k + 3 + c] - raw[k + c]) * m) * w + fr[o + c] + a * fr[o + 3 + c] + b * fr[o + 6 + c] + d * fr[o + 9 + c]; }
    for (let t = 0; t < X.ct.length; t += 3) { const a = 3 * X.ct[t], b = 3 * X.ct[t + 1], c = 3 * X.ct[t + 2], ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2], x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx; for (const o of [a, b, c]) { sn[o] += x; sn[o + 1] += y; sn[o + 2] += z; } }
    for (let j = 0; j < 3 * n; j += 3) { const l = Math.hypot(sn[j], sn[j + 1], sn[j + 2]) || 1; Q[j] = sn[j] / l; Q[j + 1] = sn[j + 1] / l; Q[j + 2] = sn[j + 2] / l; }
    for (let q = 0; q < e.length; q += 2) { const a = 3 * e[q], b = 3 * e[q + 1], o = 3 * (n + 2 * q), ex = P[b] - P[a], ey = P[b + 1] - P[a + 1], ez = P[b + 2] - P[a + 2]; let x = ey * Q[a + 2] - ez * Q[a + 1], y = ez * Q[a] - ex * Q[a + 2], z = ex * Q[a + 1] - ey * Q[a]; const l = Math.hypot(x, y, z) || 1; x /= l; y /= l; z /= l;      // the folded edge has some thickness
      for (let k = 0; k < 4; k++) { const f = k % 2 ? b : a, m = o + 3 * k, d = k > 1 ? .0015 : 0, s = k > 1 ? -.5 : .7; for (let c = 0; c < 3; c++) P[m + c] = P[f + c] - Q[f + c] * d; Q[m] = x + s * Q[f]; Q[m + 1] = y + s * Q[f + 1]; Q[m + 2] = z + s * Q[f + 2]; } }
  };
  const near = (u, v) => { let b = 1e9, w = 0; for (let j = 0; j < n; j++) { const d = (X.cuv[2 * j] - u) ** 2 + (X.cuv[2 * j + 1] - v) ** 2; if (d < b) { b = d; w = j; } } return w; };
  return { P, Q, uv, duv, idx, R, n, pair, cuv: X.cuv, update, near };
}
