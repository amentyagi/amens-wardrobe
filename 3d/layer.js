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
// which points are near: a plain box of cells, each with its points in order
let heads = new Int32Array(0);
function cells(q, c, ok) {
  let x0 = 1e9, y0 = 1e9, z0 = 1e9, x1 = -1e9, y1 = -1e9, z1 = -1e9; const n = q.length / 3, cx = new Int32Array(n), cy = new Int32Array(n), cz = new Int32Array(n), next = new Int32Array(n);
  for (let i = 0; i < n; i++) if (ok(i)) { const x = cx[i] = Math.floor(q[3 * i] / c), y = cy[i] = Math.floor(q[3 * i + 1] / c), z = cz[i] = Math.floor(q[3 * i + 2] / c); if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; if (z < z0) z0 = z; if (z > z1) z1 = z; } else cx[i] = 1e9;
  const nx = Math.max(0, x1 - x0 + 1), ny = Math.max(0, y1 - y0 + 1), nz = Math.max(0, z1 - z0 + 1), N = nx * ny * nz; if (heads.length < N) heads = new Int32Array(N); const head = heads; head.fill(-1, 0, N);
  for (let i = n - 1; i >= 0; i--) if (cx[i] < 1e9) { const k = ((cx[i] - x0) * ny + cy[i] - y0) * nz + cz[i] - z0; next[i] = head[k]; head[k] = i; }
  return { head, next, x0, y0, z0, nx, ny, nz };
}
// sleeves are only compared with sleeves, the body with the body (3 = collar, fits any)
const apart = (a, b) => a !== b && a < 3 && b < 3;
// Marks the points of an inner piece that lie well under an outer one
export function covered(p, q, deep, mark, need = .05, reach = .05, n = null, only = null, A = null, B = null) {
  const c = reach / 2, { head, next, x0, y0, z0, nx, ny, nz } = cells(q, c, j => deep[j] >= 0), lim = reach * reach;
  for (let i = 0; i < p.length; i += 3) { if (mark[i / 3] || only && !only[i / 3]) continue; const px = p[i], py = p[i + 1], pz = p[i + 2], x = Math.floor(px / c) - x0, y = Math.floor(py / c) - y0, z = Math.floor(pz / c) - z0; let b = lim, w = -1;
    for (let r = 0; r < 3 && w < 0; r++) for (let a = -r; a <= r; a++) { const X = x + a; if (X < 0 || X >= nx) continue; for (let d = -r; d <= r; d++) { const Y = y + d; if (Y < 0 || Y >= ny) continue; const row = (X * ny + Y) * nz, shell = a === -r || a === r || d === -r || d === r; for (let e = -r; e <= r; e += shell || !r ? 1 : 2 * r) { const Z = z + e; if (Z < 0 || Z >= nz) continue; for (let k = head[row + Z]; k >= 0; k = next[k]) { const j = 3 * k, u = q[j] - px, v = q[j + 1] - py, t = q[j + 2] - pz, m = u * u + v * v + t * t; if (m < b) { b = m; w = j; } } } } }
    if (w < 0 || deep[w / 3] <= need + Math.max(0, Math.sqrt(b) - .012) * 1.4) continue;      // the further the outer cloth stands off, the more of what is under it can be seen
    if (n) { const e = p[i] - q[w], f = p[i + 1] - q[w + 1], g = p[i + 2] - q[w + 2], s = e * n[w] + f * n[w + 1] + g * n[w + 2]; if (A && apart(A[i / 3], B[w / 3]) || s > .03 || Math.sqrt(Math.max(0, b - s * s)) > .012 + Math.abs(s) * .5) continue; }
    mark[i / 3] = 1; }
  return mark;
}

// Moves the points of an inner piece that would stick out through the outer one back inside it
export function tuckIn(p, move, q, n, deep, body, A, B, gap = .0035) {
  const c = .012, g = body.g, { head, next, x0, y0, z0, nx, ny, nz } = cells(q, c, k => { const j = 3 * k; return !(deep[k] < 0 || !n[j] && !n[j + 1] && !n[j + 2]); });
  for (let i = 0; i < p.length; i += 3) {
    let x = p[i] + move[i], y = p[i + 1] + move[i + 1], z = p[i + 2] + move[i + 2]; const a = Math.floor(x / c) - x0, b = Math.floor(y / c) - y0, d = Math.floor(z / c) - z0, z2 = Math.min(nz - 1, d + 2); let m = 9, w = -1;
    for (let X = Math.max(0, a - 2), X2 = Math.min(nx - 1, a + 2); X <= X2; X++) for (let Y = Math.max(0, b - 2), Y2 = Math.min(ny - 1, b + 2); Y <= Y2; Y++) { const row = (X * ny + Y) * nz; for (let Z = Math.max(0, d - 2); Z <= z2; Z++) for (let k = head[row + Z]; k >= 0; k = next[k]) { const j = 3 * k, e = q[j] - x, f = q[j + 1] - y, h = q[j + 2] - z, t = e * e + f * f + h * h; if (t < m) { m = t; w = j; } } }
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
