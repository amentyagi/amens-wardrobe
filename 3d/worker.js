// Runs the cloth away from the page so turning stays smooth.
import { SDF, Cloth } from './sim.js';
let cloth, left = 0, gen = 0, busy = false, done = 0, calm = 0;
const ch = new MessageChannel; ch.port1.onmessage = () => tick();   // no idle time between steps
function tick() {
  if (left <= 0) { busy = false; postMessage({ rest: true, gen }); return; }
  const was = done % 4 ? null : cloth.p.slice();
  cloth.frame(); left--; done++;
  if (was && done > 100 && left > 46) {                          // already still: go straight to the last easing
    let m = 0; for (let i = 0; i < was.length; i += 3) m += Math.hypot(cloth.p[i] - was[i], cloth.p[i + 1] - was[i + 1], cloth.p[i + 2] - was[i + 2]);
    calm = m / (was.length / 3) < .00012 ? calm + 1 : 0; if (calm > 2) left = 46;
  }
  if (left < 45) cloth.drag = 4 + (45 - left) * .35;           // ease to rest
  const p = Float32Array.from(cloth.p);
  postMessage({ p, gen, left }, [p.buffer]);
  ch.port2.postMessage(0);
}
onmessage = e => {
  const m = e.data;
  if (m.init) {
    cloth = new Cloth(m.D, { body: new SDF(m.B.d.buffer, m.B), outer: new SDF(m.O.d.buffer, m.O) });
    cloth.ck = .2; cloth.fric = .12; cloth.grip = .9; cloth.anchor(); cloth.setButtons(m.open, m.V); cloth.setTuck(...m.tuck); return;
  }
  cloth.setButtons(m.open, m.V); cloth.setTuck(...m.tuck); cloth.pu ? cloth.setPush(m.down.map(d => !d)) : cloth.setSleeves(m.down.map(d => d ? 'down' : 'up'), m.cuff); cloth.drag = 4; gen = m.gen; left = m.frames; done = calm = 0;
  postMessage({ tuck: Float32Array.from(cloth.tuck), gen });
  if (!busy) { busy = true; tick(); }
};
