// Draws the sewing onto the cloth: seams, stitches, pocket, buttonholes. Red = height, green = how dark.
const K = 25;                                     // pixels per cm
const F = { y: 8, u: -3, v: -1, w: 35, h: 73 }, SL = { x: 3400, y: 8, u: -23, v: -1, w: 46, h: 38 }, RL = { x: 3400, y: 1690, u: -18, v: 34, w: 36, h: 16 }, LS = { x: 3400, y: 974, u: -17, v: 34, w: 34, h: 28 }, CF = { x: 2560, y: 1980, u: -15, v: 51, w: 30, h: 8.5 };
const P1 = { y: 8, u: -3, v: -1, w: 36, h: 65 }, P3 = { x: 3520, y: 8, u: -24, v: -1, w: 48, h: 59 };
const B1 = { y: 8, u: -3, v: -1, w: 36, h: 75 }, B3 = { x: 3520, y: 8, u: -24, v: -1, w: 48, h: 60 };
const T1 = { y: 8, u: -3, v: -1, w: 36, h: 73 }, T3 = { x: 3520, y: 8, u: -24, v: -1, w: 48, h: 27 };
export const SHEET = {                             // where each pattern piece sits on the sheet (px), smallest u and v (cm)
  shirt: { size: [4560, 2350], p: [{ x: 8, ...F }, { x: 891, ...F }, { x: 1774, y: 8, u: -32, v: -1, w: 64, h: 75 }, SL, SL, RL, RL,
    { x: 8, y: 1980, u: -24, v: -5, w: 48, h: 6 }, { x: 1230, y: 1980, u: -26, v: -1, w: 52, h: 14 }, LS, LS, CF, CF] },
  polo: { size: [4730, 2010], p: [{ x: 8, ...P1 }, { x: 916, ...P1 }, { x: 1824, y: 8, u: -33, v: -1, w: 66, h: 65 }, P3, P3, 0, 0, { x: 8, y: 1700, u: -26, v: -5, w: 52, h: 6 }, { x: 1330, y: 1700, u: -32, v: -1, w: 64, h: 11.5 }] },
  brown: { size: [4730, 2260], p: [{ x: 8, ...B1 }, { x: 916, ...B1 }, { x: 1824, y: 8, u: -33, v: -1, w: 66, h: 75 }, B3, B3, 0, 0, { x: 8, y: 1950, u: -26, v: -5, w: 52, h: 6 }, { x: 1330, y: 1950, u: -32, v: -1, w: 64, h: 11.5 }] },
  tee: { size: [4730, 2010], p: [{ x: 8, ...T1 }, { x: 916, ...T1 }, { x: 1824, y: 8, u: -33, v: -1, w: 66, h: 73 }, T3, T3, 0, 0, { x: 8, y: 1848, u: -29, v: -4, w: 58, h: 6 }, 0] } };
SHEET.linen = { size: SHEET.shirt.size, p: SHEET.shirt.p.map((q, i) => i === 8 ? { ...q, v: -4 } : q) };      // the green shirt: stand and collar in one piece
SHEET.jacket = SHEET.shirt;      // the denim shirt is wider and longer
SHEET.denim = { size: [5160, 2480], p: [{ x: 8, ...F, w: 38, h: 75 }, { x: 966, ...F, w: 38, h: 75 }, { x: 1924, y: 8, u: -36, v: -1, w: 72, h: 77 }, ...[[3750, 8, -27.5, -1, 56, 38], [3750, 1690, -19, 34, 38, 16], [3750, 974, -19, 34, 38, 28]].flatMap(([x, y, u, v, w, h], i) => Array(2).fill({ x, y, u, v, w, h, i })), 0, 0, 0, 0] };
{ const p = SHEET.denim.p, [a, , b, , c] = p.slice(3, 8); p.splice(3, 10, a, a, b, b, { x: 8, y: 2110, u: -24, v: -5, w: 48, h: 6 }, { x: 1230, y: 2110, u: -26, v: -1, w: 52, h: 14 }, c, c, { x: 2560, y: 2110, u: -15, v: 51, w: 30, h: 8.5 }, { x: 2560, y: 2110, u: -15, v: 51, w: 30, h: 8.5 }); }
export const place = (kind, p, u, v) => { const { p: L, size } = SHEET[kind], a = L[p]; return [(a.x + (u - a.u) * K) / size[0], 1 - (a.y + (v - a.v) * K) / size[1]]; };
export const PATCH = [4.7, 17.8, 11.2, 12.4];     // the embroidered pocket: left, top, width, height in cm
export function drawDetail(kind, L, V, scale, patch, cord, wash, loop, own) {
  const { p: PANELS, size: SIZE } = SHEET[kind];
  const c = document.createElement('canvas'); c.width = Math.round(SIZE[0] * scale); c.height = Math.round(SIZE[1] * scale);
  const g = c.getContext('2d', { willReadFrequently: false }); g.scale(scale, scale); g.fillStyle = 'rgb(128,0,0)'; g.fillRect(0, 0, ...SIZE);
  g.lineJoin = 'round'; let P;
  const X = u => P.x + (u - P.u) * K, Y = v => P.y + (v - P.v) * K;
  const path = (pts, close) => { g.beginPath(); pts.forEach((q, i) => i ? g.lineTo(X(q[0]), Y(q[1])) : g.moveTo(X(q[0]), Y(q[1]))); if (close) g.closePath(); };
  const inset = (pts, d) => pts.map((q, i) => { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)]; const x = b[0] - a[0], y = b[1] - a[1], l = Math.hypot(x, y) || 1; return [q[0] - y / l * d, q[1] + x / l * d]; });
  const line = (pts, w, col, dash) => { path(pts); g.lineWidth = w; g.strokeStyle = col; g.setLineDash(dash || []); g.stroke(); g.setLineDash([]); };
  const stitch = wash ? pts => { for (const q of pts.length === 30 ? [pts] : [pts, inset(pts, .58)]) { line(q, 9, 'rgba(100,20,0,.4)'); line(q, 3.6, 'rgba(196,0,255,1)', [5.2, 2.4]); } } : pts => { line(pts, 9, 'rgba(96,26,0,.45)'); line(pts, 4.5, 'rgba(84,60,0,.75)'); line(pts, 3.2, 'rgba(205,0,0,1)', [5, 2.6]); };
  const white = pts => { line(pts, 7, 'rgba(100,36,0,.5)'); line(pts, 3.1, 'rgba(190,0,255,1)', [5.6, 2.2]); };          // blue = contrast thread
  const seam = pts => { line(pts, 12, 'rgba(110,30,0,.5)'); line(pts, 4, 'rgba(45,150,0,1)'); };
  const ridge = (pts, w) => { line(pts, w, 'rgba(158,0,0,.55)'); };
  const m = pts => pts.map(q => [-q[0], q[1]]);
  const vline = (u, a, b) => Array.from({ length: 30 }, (_, i) => [u, a + (b - a) * i / 29]);
  if (kind === 'tee') {                             // jersey: soft joins, twin stitching at the hems, a ribbed neckband
    const soft = (pts, d) => { line(pts, 20, 'rgba(104,34,0,.35)'); line(pts, 5, 'rgba(70,150,0,.8)'); line(inset(pts, d), 12, 'rgba(158,0,0,.4)'); };
    const twin = (a, b, v) => { g.fillStyle = 'rgba(146,0,0,.5)'; g.fillRect(X(a), Y(v), (b - a) * K, 60 * K); for (const y of [v - .02, v + .42]) { const q = Array.from({ length: 40 }, (_, i) => [a + (b - a) * i / 39, y]); line(q, 9, 'rgba(100,46,0,.5)'); line(q, 3, 'rgba(185,20,0,.9)', [4.4, 2.6]); } };
    for (const s of [0, 1]) { P = PANELS[s]; g.save(); g.beginPath(); g.rect(P.x, P.y, P.w * K, P.h * K); g.clip(); twin(-3, 33, 68.1); soft(L.sh, .5); stitch(inset(L.sh, .5)); soft(L.af, .5); soft(L.side, .5); line(L.neck, 7, 'rgba(60,140,0,.7)'); for (const d of [-.32, .32]) line(inset(L.neck, d), 3, 'rgba(182,30,0,.85)', [4.4, 2.6]); g.restore(); }
    P = PANELS[2]; g.save(); g.beginPath(); g.rect(P.x, P.y, P.w * K, P.h * K); g.clip(); twin(-33, 33, 68.1); for (const f of [x => x, m]) { const k = f === m ? -1 : 1; soft(f(L.sh), .5 * k); soft(f(L.ab), .5 * k); soft(f(L.side), .5 * k); line(f(L.bn), 7, 'rgba(60,140,0,.7)'); for (const d of [-.32, .32]) line(inset(f(L.bn), d), 3, 'rgba(182,30,0,.85)', [4.4, 2.6]); } g.restore();
    P = PANELS[3]; g.save(); g.beginPath(); g.rect(P.x, P.y, P.w * K, P.h * K); g.clip(); twin(-24, 24, L.CE - 2.3); soft(L.capF, .5); soft(m(L.capB), -.5); g.restore();
    P = PANELS[7]; for (let u = -28.5; u < 28.5; u += .24) line([[u, -2.4], [u, .1]], 2.6, 'rgba(98,38,0,.75)'); line([[-29, 0], [29, 0]], 8, 'rgba(60,150,0,.75)');
    return c;
  }
  const lin = kind === 'linen', jac = kind === 'jacket', B = L.hf ? L.hf[L.hf.length - 1][1] : 0;      // the jacket: same pieces, shorter, a deep straight hem, no pocket or yoke
  if (kind !== 'shirt' && kind !== 'denim' && !jac && !lin) {                          // knit: soft joins, no topstitching
    const join = (pts, d) => { line(pts, 26, 'rgba(100,40,0,.35)'); line(pts, 9, 'rgba(70,150,0,.75)'); line(inset(pts, d), 13, 'rgba(165,0,0,.45)'); }, row = (a, b, v) => { line([[a, v], [b, v]], 16, 'rgba(100,60,0,.45)'); };
    for (const s of [0, 1]) { P = PANELS[s]; join(L.sh, .5); join(L.af, .6); join(L.side, .5); row(-1, 34, L.RIB);
      g.fillStyle = 'rgba(158,0,0,.6)'; g.fillRect(X(-2), Y(7), 3.7 * K, (L.V0 - 7) * K); line([[1.72, 7], [1.72, L.V0 + .1], [-2, L.V0 + .1]], 7, 'rgba(60,170,0,.8)'); line([[1.45, 7], [1.45, L.V0 - .25], [-2, L.V0 - .25]], 3, 'rgba(105,60,0,.7)');
      if (!s) if (kind === 'brown') for (const v of V.slice(0, -1)) { line([[-.62, v], [.62, v]], 10, 'rgba(165,30,0,1)', [2.2, 1.4]); line([[-.52, v], [.52, v]], 3.4, 'rgba(20,255,0,1)'); } else for (const v of V.slice(0, 3)) { line([[0, v - .62], [0, v + .62]], 11, 'rgba(172,30,0,1)', [2.6, 1.6]); line([[0, v - .52], [0, v + .52]], 3.6, 'rgba(20,255,0,1)'); } }
    P = PANELS[2]; for (const f of [x => x, m]) { const k = f === m ? -1 : 1; join(f(L.sh), .5 * k); join(f(L.ab), .6 * k); join(f(L.side), .5 * k); } row(-33, 33, L.RIB);
    P = PANELS[3]; join(L.capF, .5); join(m(L.capB), -.5); row(-23, 23, L.CS + .5);
    P = PANELS[8]; { const e = L.leaf, r = [[e[0][0] * .86, 0], ...e.map(q => [q[0] * .985, q[1] - .3]), [e[e.length - 1][0] * .86, 0]]; ridge(r, 16); }
    return c;
  }
  for (const s of [0, 1]) {                       // the two fronts
    P = PANELS[s];
    seam(L.sh); stitch(inset(L.sh, .55)); seam(L.af); ridge(inset(L.af, .4), 14); stitch(inset(L.af, .75)); seam(L.side); stitch(inset(L.side, .6));
    ridge(inset(L.hf, .4), 16); stitch(inset(L.hf, jac ? 2.6 : .75));
    if (!s) { g.fillStyle = 'rgba(150,0,0,.5)'; g.fillRect(X(-1.7), Y(8), 3.35 * K, (B - 6) * K); stitch(vline(-1.45, 8.6, B - .4)); }
    stitch(vline(1.6, 8.7, B - .8));
    line(vline(1.72, 8.7, B - .8), 3, 'rgba(70,55,0,.7)');
    if (!s) {                                      // chest pocket, buttonholes
      if (lin && !patch) {                                   // the pocket hangs plumb: straight sides, a pointed bottom, its hem stitched twice
        const q = own.pocket.flat(), o = [0, 1].map(k => q.reduce((a, b) => a + b[k], 0) / q.length), inn = e => q.map(p => [o[0] + (p[0] - o[0]) * (1 - e / 6.4), o[1] + (p[1] - o[1]) * (1 - e / 6.4)]);
        path(q, true); g.fillStyle = 'rgba(150,0,0,.55)'; g.fill(); g.lineWidth = 16; g.strokeStyle = 'rgba(112,46,0,.35)'; g.stroke(); g.lineWidth = 5; g.strokeStyle = 'rgba(78,120,0,.8)'; g.stroke();
        line(own.pocket[0], 6, 'rgba(40,190,0,.8)'); const n = own.pocket[0].length; stitch([...inn(.16).slice(n), inn(.16)[0]]); stitch(own.hem); line(own.hem, 14, 'rgba(110,40,0,.25)');
      } else if (jac || wash) ; else if (patch) { const [x, y, w, h] = PATCH, q = [[x, y], [x + w, y], [x + w, y + h], [x, y + h]]; path(q, true); g.fillStyle = 'rgba(160,0,0,.6)'; g.fill(); g.lineWidth = 6; g.strokeStyle = 'rgba(84,90,0,.7)'; g.stroke(); const e = .16; stitch([[x + e, y + e], [x + e, y + h - e], [x + w - e, y + h - e], [x + w - e, y + e]]); }
      else {
      const q = [[6.6, 20.3], [18.2, 20.0], [18.2, 32.0], [12.4, 33.9], [6.6, 32.2]];
      path(q, true); g.fillStyle = 'rgba(156,0,0,.55)'; g.fill(); g.lineWidth = 7; g.strokeStyle = 'rgba(78,120,0,.75)'; g.stroke();
      line([[6.6, 20.3], [18.2, 20.0]], 6, 'rgba(40,190,0,.85)');
      stitch([[6.85, 20.4], [6.85, 32.0], [12.4, 33.6], [17.95, 31.8], [17.95, 20.2]]); stitch([[6.7, 22.7], [18.1, 22.4]]); }
      for (const v of V.slice(1)) { line([[0, v - .72], [0, v + .72]], 11, 'rgba(176,30,0,1)', [2.6, 1.6]); line([[0, v - .62], [0, v + .62]], 3.6, 'rgba(20,255,0,1)'); }
    }
  }
  P = PANELS[2]; const yoke = Array.from({ length: 60 }, (_, i) => { const u = -22.3 + 44.6 * i / 59; return [u, 10.6 + .35 * Math.cos(u / 21 * 1.5)]; });
  if (cord) { const t = [[-8, 2], [-5.9, 8.9], [5.9, 8.9], [8, 2]]; line(t, 9, 'rgba(100,26,0,.45)'); line(t, 3.4, 'rgba(70,150,0,.9)'); }      // a small stitched panel under the collar, no yoke
  else if (!jac) { seam(yoke); stitch(yoke.map(q => [q[0], q[1] - .55])); }
  if (loop) {                                      // a box pleat under the yoke, held by a small loop
    for (const u of [-1.5, 1.5]) for (const [w, a] of [[16, .22], [5, .8]]) for (let i = 0; i < 26; i++) line([[u * (1 + i * .012), 11 + i * .55], [u * (1 + i * .012 + .012), 11.6 + i * .55]], w, `rgba(${w > 9 ? 96 : 40},${w > 9 ? 40 : 170},0,${(a * (1 - i / 26)).toFixed(3)})`);
    const q = [[-1.9, 10.7], [1.9, 10.7], [1.9, 11.7], [-1.9, 11.7]]; path(q, true); g.fillStyle = 'rgba(190,0,0,1)'; g.fill(); g.lineWidth = 6; g.strokeStyle = 'rgba(60,170,0,.9)'; g.stroke(); }
  for (const f of [x => x, m]) { const k = f === m ? -1 : 1; seam(f(L.sh)); stitch(inset(f(L.sh), .55 * k)); seam(f(L.ab)); ridge(inset(f(L.ab), .4 * k), 14); stitch(inset(f(L.ab), .75 * k)); seam(f(L.side)); stitch(inset(f(L.side), .6 * k)); ridge(inset(f(L.hb), .4 * k), 16); stitch(inset(f(L.hb), (jac ? 2.6 : .75) * k)); }
  P = PANELS[3]; seam(L.capF); seam(m(L.capB)); seam([[19, 11.5], [L.WB, L.SL]]); seam([[-19, 11.5], [-L.WB, L.SL]]);
  const wd = t => t < L.CS ? L.WB + (L.WC - L.WB) * (t - L.SL) / (L.CS - L.SL) : L.WC + (11 - L.WC) * (t - L.CS) / (L.CE - L.CS), hz = (a, b, t) => Array.from({ length: 12 }, (_, i) => [a + (b - a) * i / 11, t]);
  P = PANELS[9]; { const e = t => wd(t) * L.qs, l = [L.CS - 12.4, L.CS]; seam([[L.WB, L.SL], [L.WC, L.CS]]); seam([[-L.WB, L.SL], [-L.WC, L.CS]]);
    const g = d => [[e(l[1]) + d, l[1]], [e(l[0] + 1.4) + d, l[0] + 1.4]]; stitch([...g(.25), [e(l[0]) + 1.15, l[0]], ...g(2.1).reverse()]); line([...g(2.3)], 4, 'rgba(60,110,0,.8)'); seam(hz(-14, 14, L.CS)); }
  P = PANELS[11]; { const e = 11.4 * L.qs; seam(hz(-13, 13, L.CS)); stitch(hz(-13, 13, L.CS + .5)); stitch(hz(-13, 13, L.CE - .5)); if (cord) for (const k of [.30, .50]) white(hz(-13, 13, L.CS + (L.CE - L.CS) * k)); stitch([[e + .45, L.CS + .5], [e + .45, L.CE - .5]]); const m = (L.CS + L.CE) / 2, u = e + 11.4 * 2 / 27; line([[u - .75, m], [u + .75, m]], 11, 'rgba(176,30,0,1)', [2.6, 1.6]); line([[u - .65, m], [u + .65, m]], 3.6, 'rgba(20,255,0,1)'); }
  P = PANELS[5]; { const a = L.SL + 8.1, u = L.WB * L.qs; stitch(hz(-21, 21, a)); seam(hz(-21, 21, a - 4.1)); stitch(hz(-21, 21, a - 3.7)); stitch([[u + .8, a - 3.2], [u + .8, a]]); stitch([[u - .8, a - 3.2], [u - .8, a]]); line([[u + 1.0, a - 2.2], [u + 2.4, a - 2.2]], 11, 'rgba(176,30,0,1)', [2.6, 1.6]); line([[u + 1.1, a - 2.2], [u + 2.3, a - 2.2]], 3.6, 'rgba(20,255,0,1)'); }
  if (lin) { P = PANELS[8]; ridge(own.edge, 26); stitch(own.edge.map((q, i) => { const a = own.edge[Math.max(0, i - 3)], b = own.edge[Math.min(own.edge.length - 1, i + 3)], x = b[0] - a[0], y = b[1] - a[1], l = Math.hypot(x, y) || 1; return [q[0] + y / l * .5, q[1] - x / l * .5]; }).filter(q => q[1] > -3.1)); if (cord) for (const k of [1.7, 2.9]) white(own.edge.map((q, i) => { const a = own.edge[Math.max(0, i - 3)], b = own.edge[Math.min(own.edge.length - 1, i + 3)], x = b[0] - a[0], y = b[1] - a[1], l = Math.hypot(x, y) || 1; return [q[0] + y / l * k, q[1] - x / l * k]; }).filter(q => q[1] > .6 && Math.abs(q[0]) < 17)); line([[-19.75, -1.7], [-21.0, -1.7]], 11, 'rgba(176,30,0,1)', [2.6, 1.6]); line([[-19.85, -1.7], [-20.9, -1.7]], 3.6, 'rgba(20,255,0,1)'); return c; }
  P = PANELS[7]; stitch([[-22, -.35], [22, -.35]]); stitch([[-20, -2.7], [20, -2.7]]);
  line([[L.mid - 1.7 - .75, -2.05], [L.mid - 1.7 + .75, -2.05]].map(q => [-q[0], q[1]]), 4, 'rgba(20,255,0,1)');
  P = PANELS[8]; { const e = L.leaf, a = e[0], b = e[e.length - 1], r = [[a[0] * .955, 0], ...e.map((q, i) => [q[0] * .975, q[1] - .5]), [b[0] * .955, 0]]; ridge(r, 18); stitch(r);
    if (cord) for (const k of [.36, .60]) { const f = q => 4.8 * k * (1 + .25 * (Math.abs(q) / 22) ** 3), a = Array.from({ length: 60 }, (_, i) => { const u = -21.5 + 34.5 * i / 59; return [u, f(u)]; }); white(a); } }
  return c;
}
// where each piece lies on the picture of the fine folds: left and right sleeve have their own
const FOLD = { 0: [0, 0, -3, -1], 1: [36, 0, -3, -1], 2: [72, 0, -32, -1], 3: [137, 0, -23, -1], 4: [137, 39, -23, -1], 9: [184, 0, -17, 34], 10: [184, 29, -17, 34], 11: [184, 58, -15, 51], 12: [184, 67, -15, 51] };
export const folded = (p, u, v) => { const f = FOLD[p]; return f ? [(f[0] + u - f[2]) / 219, 1 - (f[1] + v - f[3]) / 78] : [.995, .005]; };
