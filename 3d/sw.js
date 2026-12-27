// keeps one full, matching set of files on the device; a new version fetches only what changed and takes over the next time the app is opened
const FILES = {"app.js": "e423722c68002f6e", "brown.json": "db87745f7de74b7e", "crumple.webp": "77e206557b1c8d25", "denim_a.webp": "ee74eca741efd386", "denim_n.webp": "07a6d27f0a77bc50", "detail.js": "a76e1a3bf6b59308", "glen_a.webp": "b3042ac51ea5abf2", "glen_n.webp": "054066b9afe10d52", "icon-180.png": "34d2bff27f18c708", "icon-192.png": "64a39bbfe10a9025", "icon-512.png": "23538e3a30ab8ec5", "icon-mask.png": "9f52a0c5e875513d", "index.html": "6f1800eff45d6e7e", "knit_a.webp": "dc3cba923ee3de95", "knit_n.webp": "2787ed5a87c029ca", "layer.js": "1cadeed2ea04bcc1", "legs-graphite.json": "e56a7b5c1dfb69b7", "legs-jeans.json": "4b0d8ffeee81694a", "legs-olive.json": "084e33e1dc578747", "loafer.json": "a6daf4d3fc7942c9", "look-0.json": "44fe88e25417fd8c", "look-1.json": "7879bdc318e70c7e", "look-2.json": "82e3d13f63d7683e", "look-3.json": "5c6c1b7eae40516d", "look-4.json": "da1974dd69755888", "look-5.json": "9fe4c61f41a02b6b", "look-6.json": "11e6615580e9b6e0", "macro.webp": "d2b92d8c7fd36e80", "manifest.webmanifest": "7c7da344812dc47f", "mannequin.json": "9ef7a3a640789f37", "mel_a.webp": "57b72b7ab84122dd", "mel_n.webp": "8873bf4a61935d16", "move-rest.json": "af94e19a361cbbd1", "ox_a.webp": "4135e636c920829a", "ox_n.webp": "f275915bc5870b82", "polo.json": "522fc8bfd3892caf", "puff_n.webp": "5e1631f32ee06697", "puffer.json": "41116c7834cc2c5e", "pwa.js": "d39b683ea1f3215f", "room-tall.webp": "0ad82d8e53c0d841", "room.webp": "c2cb45102f1cf08f", "shirt.json": "a7591943f96679d1", "sim.js": "d3b3bdf15d661e37", "stripes.png": "f439e45f74166491", "suede.webp": "f625653e0ac077a3", "th_brown.webp": "9cfe09b6aa82aee3", "th_graphite.webp": "3818182d3ff93ea3", "th_jeans.webp": "65398475c0d21c70", "th_linen.webp": "ff1ef9aafb729e00", "th_loafer.webp": "14a08c443f49b3cd", "th_navy.webp": "54edbda8fbbf5a33", "th_olive.webp": "65258811cfb0ff1f", "th_polo.webp": "6ddbbbf4d1d5b441", "th_puffer.webp": "586f46d2a9e27bbe", "vendor/three.js": "8d66fdacc37e931f", "weave_a.webp": "212cdb230b66f168", "weave_n.webp": "34b8c1d5638029b9", "worker.js": "1285bd55140886b0"}, STORE = 'wardrobe-3d', base = new URL('./', self.location).href;
const key = p => `${base}${p}?h=${FILES[p]}`;
const sum = async b => [...new Uint8Array(await crypto.subtle.digest('SHA-256', b))].slice(0, 8).map(x => x.toString(16).padStart(2, '0')).join('');
async function get(p) {
  for (const [url, o] of [[base + p, {}], [key(p), { cache: 'reload' }]]) {
    const r = await fetch(url, o); if (!r.ok) continue;
    const b = await r.arrayBuffer(); if (await sum(b) === FILES[p]) return new Response(b, { headers: { 'Content-Type': r.headers.get('Content-Type') || 'application/octet-stream' } });
  }
  throw new Error('could not fetch ' + p);
}
self.addEventListener('install', e => e.waitUntil((async () => {
  const c = await caches.open(STORE), todo = Object.keys(FILES);
  await Promise.all([0, 1, 2, 3].map(async () => { for (let p; (p = todo.shift());) if (!await c.match(key(p))) await c.put(key(p), await get(p)); }));
})()));
self.addEventListener('activate', e => e.waitUntil((async () => {
  const c = await caches.open(STORE), keep = new Set(Object.keys(FILES).map(key));
  for (const r of await c.keys()) if (!keep.has(r.url)) await c.delete(r);
  await self.clients.claim();
})()));
self.addEventListener('message', e => { if (e.data === 'use') self.skipWaiting(); });
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || !e.request.url.startsWith(base)) return;
  const p = new URL(e.request.url).pathname.slice(new URL(base).pathname.length) || 'index.html'; if (!FILES[p]) return;
  e.respondWith((async () => (await (await caches.open(STORE)).match(key(p))) || fetch(e.request))());
});
