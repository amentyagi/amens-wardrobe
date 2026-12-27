// Draws the sewing onto the cloth: seams, stitches, pocket, buttonholes. Red = height, green = how dark.
const K = 25;                                     // pixels per cm
const F = { y: 8, u: -3, v: -1, w: 35, h: 73 }, SL = { x: 3400, y: 8, u: -23, v: -1, w: 46, h: 38 }, RL = { x: 3400, y: 1690, u: -18, v: 34, w: 36, h: 16 }, LS = { x: 3400, y: 974, u: -17, v: 34, w: 34, h: 28 }, CF = { x: 2560, y: 1980, u: -15, v: 51, w: 30, h: 8.5 };
const P1 = { y: 8, u: -3, v: -1, w: 36, h: 65 }, P3 = { x: 3520, y: 8, u: -24, v: -1, w: 48, h: 59 };
const B1 = { y: 8, u: -3, v: -1, w: 36, h: 75 }, B3 = { x: 3520, y: 8, u: -24, v: -1, w: 48, h: 60 };
export const SHEET = {                             // where each pattern piece sits on the sheet (px), smallest u and v (cm)
  shirt: { size: [4560, 2350], p: [{ x: 8, ...F }, { x: 891, ...F }, { x: 1774, y: 8, u: -32, v: -1, w: 64, h: 75 }, SL, SL, RL, RL,
    { x: 8, y: 1980, u: -24, v: -5, w: 48, h: 6 }, { x: 1230, y: 1980, u: -26, v: -1, w: 52, h: 14 }, LS, LS, CF, CF] },
  polo: { size: [4730, 2010], p: [{ x: 8, ...P1 }, { x: 916, ...P1 }, { x: 1824, y: 8, u: -33, v: -1, w: 66, h: 65 }, P3, P3, 0, 0, { x: 8, y: 1700, u: -26, v: -5, w: 52, h: 6 }, { x: 1330, y: 1700, u: -32, v: -1, w: 64, h: 11.5 }] },
  brown: { size: [4730, 2260], p: [{ x: 8, ...B1 }, { x: 916, ...B1 }, { x: 1824, y: 8, u: -33, v: -1, w: 66, h: 75 }, B3, B3, 0, 0, { x: 8, y: 1950, u: -26, v: -5, w: 52, h: 6 }, { x: 1330, y: 1950, u: -32, v: -1, w: 64, h: 11.5 }] } };
export const place = (kind, p, u, v) => { const { p: L, size } = SHEET[kind], a = L[p]; return [(a.x + (u - a.u) * K) / size[0], 1 - (a.y + (v - a.v) * K) / size[1]]; };
export function drawDetail(kind, L, V, scale) {
  const { p: PANELS, size: SIZE } = SHEET[kind];
  const c = document.createElement('canvas'); c.width = Math.round(SIZE[0] * scale); c.height = Math.round(SIZE[1] * scale);
  const g = c.getContext('2d', { willReadFrequently: false }); g.scale(scale, scale); g.fillStyle = 'rgb(128,0,0)'; g.fillRect(0, 0, ...SIZE);
  g.lineJoin = 'round'; let P;
  const X = u => P.x + (u - P.u) * K, Y = v => P.y + (v - P.v) * K;
  const path = (pts, close) => { g.beginPath(); pts.forEach((q, i) => i ? g.lineTo(X(q[0]), Y(q[1])) : g.moveTo(X(q[0]), Y(q[1]))); if (close) g.closePath(); };
  const inset = (pts, d) => pts.map((q, i) => { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)]; const x = b[0] - a[0], y = b[1] - a[1], l = Math.hypot(x, y) || 1; return [q[0] - y / l * d, q[1] + x / l * d]; });
  const line = (pts, w, col, dash) => { path(pts); g.lineWidth = w; g.strokeStyle = col; g.setLineDash(dash || []); g.stroke(); g.setLineDash([]); };
  const stitch = pts => { line(pts, 9, 'rgba(96,26,0,.45)'); line(pts, 4.5, 'rgba(84,60,0,.75)'); line(pts, 3.2, 'rgba(205,0,0,1)', [5, 2.6]); };
  const seam = pts => { line(pts, 12, 'rgba(110,30,0,.5)'); line(pts, 4, 'rgba(45,150,0,1)'); };
  const ridge = (pts, w) => { line(pts, w, 'rgba(158,0,0,.55)'); };
  const m = pts => pts.map(q => [-q[0], q[1]]);
  const vline = (u, a, b) => Array.from({ length: 30 }, (_, i) => [u, a + (b - a) * i / 29]);
  if (kind !== 'shirt') {                          // knit: soft joins, no topstitching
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
    ridge(inset(L.hf, .4), 16); stitch(inset(L.hf, .75));
    if (!s) { g.fillStyle = 'rgba(150,0,0,.5)'; g.fillRect(X(-1.7), Y(8), 3.35 * K, 64 * K); stitch(vline(-1.45, 8.6, 69.6)); }
    stitch(vline(1.6, 8.7, 69.2));
    line(vline(1.72, 8.7, 69.2), 3, 'rgba(70,55,0,.7)');
    if (!s) {                                      // chest pocket, buttonholes
      const q = [[6.6, 20.3], [18.2, 20.0], [18.2, 32.0], [12.4, 33.9], [6.6, 32.2]];
      path(q, true); g.fillStyle = 'rgba(156,0,0,.55)'; g.fill(); g.lineWidth = 7; g.strokeStyle = 'rgba(78,120,0,.75)'; g.stroke();
      line([[6.6, 20.3], [18.2, 20.0]], 6, 'rgba(40,190,0,.85)');
      stitch([[6.85, 20.4], [6.85, 32.0], [12.4, 33.6], [17.95, 31.8], [17.95, 20.2]]); stitch([[6.7, 22.7], [18.1, 22.4]]);
      for (const v of V.slice(1)) { line([[0, v - .72], [0, v + .72]], 11, 'rgba(176,30,0,1)', [2.6, 1.6]); line([[0, v - .62], [0, v + .62]], 3.6, 'rgba(20,255,0,1)'); }
    }
  }
  P = PANELS[2]; const yoke = Array.from({ length: 60 }, (_, i) => { const u = -22.3 + 44.6 * i / 59; return [u, 10.6 + .35 * Math.cos(u / 21 * 1.5)]; });
  seam(yoke); stitch(yoke.map(q => [q[0], q[1] - .55]));
  for (const f of [x => x, m]) { const k = f === m ? -1 : 1; seam(f(L.sh)); stitch(inset(f(L.sh), .55 * k)); seam(f(L.ab)); ridge(inset(f(L.ab), .4 * k), 14); stitch(inset(f(L.ab), .75 * k)); seam(f(L.side)); stitch(inset(f(L.side), .6 * k)); ridge(inset(f(L.hb), .4 * k), 16); stitch(inset(f(L.hb), .75 * k)); }
  P = PANELS[3]; seam(L.capF); seam(m(L.capB)); seam([[19, 11.5], [L.WB, L.SL]]); seam([[-19, 11.5], [-L.WB, L.SL]]);
  const wd = t => t < L.CS ? L.WB + (L.WC - L.WB) * (t - L.SL) / (L.CS - L.SL) : L.WC + (11 - L.WC) * (t - L.CS) / (L.CE - L.CS), hz = (a, b, t) => Array.from({ length: 12 }, (_, i) => [a + (b - a) * i / 11, t]);
  P = PANELS[9]; { const e = t => wd(t) * L.qs, l = [L.CS - 12.4, L.CS]; seam([[L.WB, L.SL], [L.WC, L.CS]]); seam([[-L.WB, L.SL], [-L.WC, L.CS]]);
    const g = d => [[e(l[1]) + d, l[1]], [e(l[0] + 1.4) + d, l[0] + 1.4]]; stitch([...g(.25), [e(l[0]) + 1.15, l[0]], ...g(2.1).reverse()]); line([...g(2.3)], 4, 'rgba(60,110,0,.8)'); seam(hz(-14, 14, L.CS)); }
  P = PANELS[11]; { const e = 11.4 * L.qs; seam(hz(-13, 13, L.CS)); stitch(hz(-13, 13, L.CS + .5)); stitch(hz(-13, 13, L.CE - .5)); stitch([[e + .45, L.CS + .5], [e + .45, L.CE - .5]]); const m = (L.CS + L.CE) / 2, u = e + 11.4 * 2 / 27; line([[u - .75, m], [u + .75, m]], 11, 'rgba(176,30,0,1)', [2.6, 1.6]); line([[u - .65, m], [u + .65, m]], 3.6, 'rgba(20,255,0,1)'); }
  P = PANELS[5]; { const a = L.SL + 8.1, u = L.WB * L.qs; stitch(hz(-21, 21, a)); seam(hz(-21, 21, a - 4.1)); stitch(hz(-21, 21, a - 3.7)); stitch([[u + .8, a - 3.2], [u + .8, a]]); stitch([[u - .8, a - 3.2], [u - .8, a]]); line([[u + 1.0, a - 2.2], [u + 2.4, a - 2.2]], 11, 'rgba(176,30,0,1)', [2.6, 1.6]); line([[u + 1.1, a - 2.2], [u + 2.3, a - 2.2]], 3.6, 'rgba(20,255,0,1)'); }
  P = PANELS[7]; stitch([[-22, -.35], [22, -.35]]); stitch([[-20, -2.7], [20, -2.7]]);
  line([[L.mid - 1.7 - .75, -2.05], [L.mid - 1.7 + .75, -2.05]].map(q => [-q[0], q[1]]), 4, 'rgba(20,255,0,1)');
  P = PANELS[8]; { const e = L.leaf, a = e[0], b = e[e.length - 1], r = [[a[0] * .955, 0], ...e.map((q, i) => [q[0] * .975, q[1] - .5]), [b[0] * .955, 0]]; ridge(r, 18); stitch(r); }
  return c;
}
