// Fetches and unpacks the clothes on its own thread, so the page never stands still for it.
import { unpack, loads } from './data.js';
onmessage = async ({ data: file }) => {
  try {
    const r = await fetch(file + '.json'); if (!r.ok) throw Error('data ' + r.status); const rd = r.body.getReader(), parts = []; let n = 0, told = 0;
    for (;;) { const { done, value } = await rd.read(); if (done) break; parts.push(value); n += value.length; if (n - told > 3e4) postMessage({ file, n: told = n }); }
    const t = new Uint8Array(n); let at = 0; for (const p of parts) { t.set(p, at); at += p.length; }
    const D = await unpack(t); postMessage({ file, D }, loads(D));
  } catch (e) { postMessage({ file, error: String(e?.message || e) }); }
};
