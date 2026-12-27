// keeps one full, matching set of files on the device; a new version fetches only what changed and takes over the next time the app is opened
const FILES = {"app.js": "1621edc309349ef4", "base-data.json": "4936451fb0b99530", "brown-data.json": "89939af259037755", "crumple.png": "0d7487c0780c085b", "detail.js": "a76e1a3bf6b59308", "glen_a.webp": "b3042ac51ea5abf2", "glen_n.webp": "054066b9afe10d52", "icon-180.png": "b759b6e646cdac34", "icon-192.png": "20f4dbbe8e547894", "icon-512.png": "d70a9d46ef62c68a", "icon-mask.png": "45621512e9a0cce6", "index.html": "dc554cfc5dd5023c", "knit_a.webp": "dc3cba923ee3de95", "knit_n.webp": "2787ed5a87c029ca", "macro.webp": "d2b92d8c7fd36e80", "manifest.webmanifest": "7c7da344812dc47f", "mel_a.webp": "57b72b7ab84122dd", "mel_n.webp": "8873bf4a61935d16", "ox_a.webp": "4135e636c920829a", "ox_n.webp": "f275915bc5870b82", "polo-data.json": "74946643d4692bd0", "pwa.js": "b5c6ef6ea93ecc33", "room-tall.webp": "194aba0344433001", "room.webp": "581d2160594128a0", "shirt-data.json": "e67b93ffcd1fbece", "sim.js": "7957c66a1655a5d6", "stripes.png": "f439e45f74166491", "th_brown.webp": "821d4397a6fc61c6", "th_graphite.webp": "3818182d3ff93ea3", "th_linen.webp": "12bbf3ccd2e0d831", "th_navy.webp": "0f327721690a93dd", "th_olive.webp": "65258811cfb0ff1f", "th_polo.webp": "a7fe50d41b521208", "vendor/three.core.js": "d1b3990884238677", "vendor/three.module.js": "39285d39d35cc220", "weave_a.webp": "212cdb230b66f168", "weave_n.webp": "34b8c1d5638029b9", "worker.js": "a23e1cc5e095c917"}, STORE = 'wardrobe-3d', base = new URL('./', self.location).href;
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
