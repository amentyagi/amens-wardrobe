// Runs the cloth away from the page so turning stays smooth.
import { SDF, Cloth } from './sim.js';
import { wrap } from './layer.js';
let slimmed = false, across = null, V, slow = false, zip = 0, goal = 0, cloth, pure, left = 0, gen = 0, busy = false, done = 0, calm = 0, late = null, below = 0;
const ch = new MessageChannel; ch.port1.onmessage = () => tick();   // no idle time between steps
function tick() {
  if (left <= 0) { busy = false; postMessage({ rest: true, gen }); return; }
  if (zip !== goal && done % 3 === 0) { zip += Math.sign(goal - zip); cloth.setButtons(cloth.D.V.map((_, i) => i < zip), cloth.D.V); }     // the zip runs stop by stop
  if (late && done >= 90) { cloth.setButtons(late, cloth.D.V || V); late = null; calm = 0; }
  const was = done % 4 ? null : cloth.p.slice();
  cloth.frame(); left--; done++;
  if (was && done > (slow ? 190 : 100) && left > 46) {                          // already still: go straight to the last easing
    let m = 0; for (let i = 0; i < was.length; i += 3) m += Math.hypot(cloth.p[i] - was[i], cloth.p[i + 1] - was[i + 1], cloth.p[i + 2] - was[i + 2]);
    calm = m / (was.length / 3) < .00012 ? calm + 1 : 0; if (calm > 2) left = 46;
  }
  if (left < 45) cloth.drag = 4 + (45 - left) * .35;           // ease to rest
  const p = Float32Array.from(cloth.p);
  postMessage({ p, gen, left, zip }, [p.buffer]);
  ch.port2.postMessage(0);
}
const figure = (B, O) => { pure = [new SDF(B.d.buffer, B), new SDF(O.d.buffer, O)]; return pure.map((s, i) => new SDF(s.d.slice().buffer, i ? O : B)); };
onmessage = e => {
  const m = e.data;
  if (m.init) {
    const pairs = ([a, l, k]) => Array.from(l, (x, i) => k ? [a[2 * i], a[2 * i + 1], x, k[i]] : [a[2 * i], a[2 * i + 1], x]); m.D.S = pairs(m.D.S); m.D.B = pairs(m.D.B);
    const [body, outer] = figure(m.B, m.O); cloth = new Cloth(m.D, { body, outer }); cloth.metas = [m.B, m.O];
    cloth.ck = .2; cloth.fric = .12; cloth.grip = .9; if (m.hold) { cloth.p.set(m.hold); cloth.anchor(); cloth.still = .0015; cloth.hold_ = .25; cloth.p.set(m.D.p); } else cloth.anchor(); cloth.setButtons(m.open, m.V); if (m.D.zo) { zip = goal = m.start; cloth.setButtons(m.V.map((_, i) => i < zip), m.V); } cloth.setTuck(...m.tuck); return;
  }
  if (m.set) {                                                  // start from a drape worked out earlier: bring the sleeves to that state first
    const a = m.set; [cloth.body, cloth.outer] = figure(a.B, a.O); cloth.metas = [a.B, a.O]; cloth.setPose(a.Wr); if (cloth.D.zo) { zip = Math.max(1, a.open.filter(Boolean).length); cloth.setButtons(cloth.D.V.map((_, i) => i < zip), cloth.D.V); } else cloth.setButtons(a.open, a.V); cloth.setTuck(...a.tuck);
    if (cloth.pu) { cloth.setPush(a.down.map(d => !d)); for (let i = 0; i < 60 && cloth.pu.some(A => A.at !== A.goal); i++) cloth.slide(); } else if (cloth.arm) { cloth.setSleeves(a.down.map(d => d ? 'down' : 'up'), a.cuff); for (let i = 0; i < 260 && cloth.arm.some(A => A.mode === 'move'); i++) cloth.frame(); }
    cloth.p.set(a.p); cloth.q.set(a.p); cloth.v.fill(0);
  }
  if (m.B) { [cloth.body, cloth.outer] = figure(m.B, m.O); cloth.metas = [m.B, m.O]; cloth.setPose(m.Wr); }     // the arms moved
  if (m.under) { [cloth.body, cloth.outer].forEach((s, i) => { s.d.set(pure[i].d); for (const u of m.under) wrap(s.d, cloth.metas[i], pure[0], u); }); cloth.over = m.under.length * .0022; }
  if (m.slim !== undefined && m.slim !== slimmed) { slimmed = m.slim; if (m.across) across = m.across; cloth.slim(...(slimmed ? across : [])); }
  if (m.press) cloth.press = m.press.some(Boolean) ? m.press : null;
  if (cloth.D.zo) goal = Math.max(1, m.open.filter(Boolean).length); else cloth.setButtons(m.open, m.V);
  cloth.setTuck(...m.tuck); cloth.pu ? cloth.setPush(m.down.map(d => !d)) : cloth.arm && cloth.setSleeves(m.down.map(d => d ? 'down' : 'up'), m.cuff); cloth.drag = 4; gen = m.gen; left = m.frames;
  V = m.V; late = null; slow = !!(!m.set && cloth.arm && m.under?.length > below && m.open.every(Boolean)); if (m.under) below = m.under.length; if (slow) { late = m.open; left += 90; cloth.setButtons(m.open.map((_, i) => i < 1), m.V); }     // over another layer: let it settle buttoned, then open it
  done = calm = 0;
  postMessage({ tuck: Float32Array.from(cloth.tuck), gen });
  if (!busy) { busy = true; tick(); }
};
