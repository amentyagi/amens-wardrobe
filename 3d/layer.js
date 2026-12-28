// Puts worn clothes into the distance field, so the next piece out drapes over their real folds.
// d: distances (5 µm steps), m: its grid, body: the untouched body field, u: { p, n, skip } of a piece underneath
export function wrap(d, m, body, u) {
  const [nx, ny, nz] = m.n, [ox, oy, oz] = m.o, h = m.h, ih = 1 / h, { p, n, skip } = u, g = body.g, R = .0125;
  for (let i = 0; i < p.length / 3; i++) {
    if (skip[i]) continue; const a = 3 * i, x = p[a], y = p[a + 1], z = p[a + 2]; let u0 = n[a], u1 = n[a + 1], u2 = n[a + 2]; if (!u0 && !u1 && !u2) continue;
    if (body.at(x, y, z) >= .99) continue; const t = u0 * g[0] + u1 * g[1] + u2 * g[2]; if (t < 0) { u0 = -u0; u1 = -u1; u2 = -u2; }
    if (Math.abs(t) < .35) { u0 += g[0]; u1 += g[1]; u2 += g[2]; const l = Math.hypot(u0, u1, u2) || 1; u0 /= l; u1 /= l; u2 /= l; }
    let last = 9;
    for (let s = .02; s > -.05; s -= h * .75) {
      const cx = x + u0 * s, cy = y + u1 * s, cz = z + u2 * s; if (s < 0) { const b = body.at(cx, cy, cz); if (b < -.004 || b > last + .0005) break; last = b; }
      const I = Math.floor((cx - ox) * ih), J = Math.floor((cy - oy) * ih), K = Math.floor((cz - oz) * ih); if (I < 0 || J < 0 || K < 0 || I > nx - 2 || J > ny - 2 || K > nz - 2) continue;
      for (let c = 0; c < 8; c++) { const i1 = I + (c >> 2), j1 = J + (c >> 1 & 1), k1 = K + (c & 1), rx = ox + i1 * h - x, ry = oy + j1 * h - y, rz = oz + k1 * h - z, sd = rx * u0 + ry * u1 + rz * u2, lat = Math.sqrt(Math.max(0, rx * rx + ry * ry + rz * rz - sd * sd)); if (lat > R) continue;
        const q = (sd + lat * .22) * 2e5, o = (i1 * ny + j1) * nz + k1; if (q < d[o]) d[o] = q; }
    }
  }
}

// How far every point of a worn piece is from its nearest open edge (hem, cuff, open front, collar fold), up to about 7 cm
export function depth(X, p, gone) {
  const n = p.length / 3, { tri, sv, pan, si, sl, zip } = X, E = new Map, out = new Float32Array(n).fill(.09), seed = new Uint8Array(n), has = new Uint8Array(n);
  for (let t = 0; t < tri.length; t += 3) { if (gone(pan[tri[t]])) continue; for (let e = 0; e < 3; e++) { const a = sv[tri[t + e]], b = sv[tri[t + (e + 1) % 3]]; if (a === b) continue; const k = a < b ? a * 65536 + b : b * 65536 + a; E.set(k, (E.get(k) || 0) + 1); } }
  const seen = new Uint8Array(n); for (const k of E.keys()) seen[Math.floor(k / 65536)] = seen[k % 65536] = 1;
  for (const [k, c] of E) if (c === 1) { seed[Math.floor(k / 65536)] = 1; seed[k % 65536] = 1; }
  for (let i = 0; i < sv.length; i++) if (pan[i] === 7 || pan[i] === 8) has[sv[i]] |= pan[i] - 6; else if (pan[i] > 2 && pan[i] < 7 && !gone(pan[i])) has[sv[i]] |= pan[i] < 5 ? 1 : 2;   // collar fold, and the fold of a rolled cuff
  for (const [a, b] of zip) if (Math.hypot(p[3 * a] - p[3 * b], p[3 * a + 1] - p[3 * b + 1], p[3 * a + 2] - p[3 * b + 2]) < .012) seed[a] = seed[b] = 0;
  for (let i = 0; i < n; i++) if (seed[i] || has[i] === 3) out[i] = 0;
  for (let q = 0; q < 7; q++) { const m = sl.length; for (let c = 0; c < m; c++) { const e = q % 2 ? m - 1 - c : c, a = si[2 * e], b = si[2 * e + 1], l = sl[e]; if (out[a] > out[b] + l) out[a] = out[b] + l; else if (out[b] > out[a] + l) out[b] = out[a] + l; } }
  for (let i = 0; i < n; i++) if (!seen[i]) out[i] = -1;       // rolled away: not there at all
  return out;
}
// sleeves are only compared with sleeves, the body with the body (3 = collar, fits any)
const apart = (a, b) => a !== b && a < 3 && b < 3;
// Marks the points of an inner piece that lie well under an outer one
export function covered(p, q, deep, mark, need = .05, reach = .05, n = null, only = null, A = null, B = null) {
  const H = new Map, c = reach / 2, K = (x, y, z) => (x + 64) * 65536 + (y + 64) * 256 + z + 64;
  for (let j = 0; j < q.length; j += 3) { if (deep[j / 3] < 0) continue; const k = K(Math.floor(q[j] / c), Math.floor(q[j + 1] / c), Math.floor(q[j + 2] / c)), l = H.get(k); l ? l.push(j) : H.set(k, [j]); }
  for (let i = 0; i < p.length; i += 3) { if (mark[i / 3] || only && !only[i / 3]) continue; const x = Math.floor(p[i] / c), y = Math.floor(p[i + 1] / c), z = Math.floor(p[i + 2] / c); let b = reach * reach, w = -1;
    for (let r = 0; r < 3 && w < 0; r++) for (let a = -r; a <= r; a++) for (let d = -r; d <= r; d++) for (let e = -r; e <= r; e++) { if (r && Math.max(Math.abs(a), Math.abs(d), Math.abs(e)) < r) continue; const l = H.get(K(x + a, y + d, z + e)); if (l) for (const j of l) { const m = (q[j] - p[i]) ** 2 + (q[j + 1] - p[i + 1]) ** 2 + (q[j + 2] - p[i + 2]) ** 2; if (m < b) { b = m; w = j; } } }
    if (w < 0 || deep[w / 3] <= need + Math.max(0, Math.sqrt(b) - .012) * 1.4) continue;      // the further the outer cloth stands off, the more of what is under it can be seen
    if (n) { const e = p[i] - q[w], f = p[i + 1] - q[w + 1], g = p[i + 2] - q[w + 2], s = e * n[w] + f * n[w + 1] + g * n[w + 2]; if (A && apart(A[i / 3], B[w / 3]) || s > .03 || Math.sqrt(Math.max(0, b - s * s)) > .012 + Math.abs(s) * .5) continue; }
    mark[i / 3] = 1; }
  return mark;
}

// Moves the points of an inner piece that would stick out through the outer one back inside it
export function tuckIn(p, move, q, n, deep, body, A, B, gap = .0035) {
  const H = new Map, c = .012, K = (x, y, z) => (x + 512) * 4194304 + (y + 512) * 2048 + z + 512, g = body.g;
  for (let j = 0; j < q.length; j += 3) { if (deep[j / 3] < 0 || !n[j] && !n[j + 1] && !n[j + 2]) continue; const k = K(Math.floor(q[j] / c), Math.floor(q[j + 1] / c), Math.floor(q[j + 2] / c)), l = H.get(k); l ? l.push(j) : H.set(k, [j]); }
  for (let i = 0; i < p.length; i += 3) {
    let x = p[i] + move[i], y = p[i + 1] + move[i + 1], z = p[i + 2] + move[i + 2]; const a = Math.floor(x / c), b = Math.floor(y / c), d = Math.floor(z / c); let m = 9, w = -1;
    for (let e = 0; e < 125; e++) { const l = H.get(K(a + (e / 25 | 0) - 2, b + (e / 5 | 0) % 5 - 2, d + e % 5 - 2)); if (l) for (const j of l) { const t = (q[j] - x) ** 2 + (q[j + 1] - y) ** 2 + (q[j + 2] - z) ** 2; if (t < m) { m = t; w = j; } } }
    if (w < 0 || m > .000576) continue;
    body.at(q[w], q[w + 1], q[w + 2]); const f = g[0] * n[w] + g[1] * n[w + 1] + g[2] * n[w + 2] < 0 ? -1 : 1, u = n[w] * f, v = n[w + 1] * f, o = n[w + 2] * f, sd = (x - q[w]) * u + (y - q[w + 1]) * v + (z - q[w + 2]) * o; if (sd <= -gap || apart(A[i / 3], B[w / 3])) continue;
    const lat = Math.sqrt(Math.max(0, m - sd * sd)); let t = (sd + gap) * Math.min(1, Math.max(0, (.014 - lat) / .006)); if (t <= 0) continue;
    const room = body.at(x, y, z) - .0008, into = u * g[0] + v * g[1] + o * g[2]; if (into > .2) t = Math.min(t, Math.max(0, room / into));
    move[i] -= u * t; move[i + 1] -= v * t; move[i + 2] -= o * t;
  }
}

// Makes a piece's normals point away from the body: the cloth faces one way all over, only the folded collar is looked at point by point
export function outward(p, n, body, cls, neck) {
  const g = body.g, sum = [0, 0, 0, 0], d = new Float32Array(cls.length); for (let i = 0; i < cls.length; i++) { const a = 3 * i; body.at(p[a], p[a + 1], p[a + 2]); d[i] = g[0] * n[a] + g[1] * n[a + 1] + g[2] * n[a + 2]; if (!neck[i]) sum[cls[i]] += d[i]; }
  for (let i = 0; i < cls.length; i++) if ((neck[i] ? d[i] : sum[cls[i]]) < 0) { n[3 * i] *= -1; n[3 * i + 1] *= -1; n[3 * i + 2] *= -1; } return n;
}
