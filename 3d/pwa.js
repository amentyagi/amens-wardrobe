// phone app: keeps the wardrobe on the device, brings in new versions when it is opened, recovers the picture after a long rest
const again = () => { const t = +sessionStorage.getItem('again') || 0; if (Date.now() - t > 15000) { sessionStorage.setItem('again', Date.now()); location.reload(); } };
let lost = false;
document.querySelector('canvas').addEventListener('webglcontextlost', e => { e.preventDefault(); lost = true; if (!document.hidden) again(); });
document.addEventListener('visibilitychange', () => { if (!document.hidden && lost) again(); });
if ('serviceWorker' in navigator) (async () => {
  try {
    // the offline copy waits until the first picture is there, so it never slows the opening
    if (!navigator.serviceWorker.controller && !document.documentElement.dataset.ready) await Promise.race([new Promise(ok => addEventListener('ready', ok, { once: true })), new Promise(ok => setTimeout(ok, 20000))]);
    const reg = await navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' });
    if (reg.waiting && navigator.serviceWorker.controller) { navigator.serviceWorker.addEventListener('controllerchange', again, { once: true }); window.prep?.stop(); reg.waiting.postMessage('use'); return; }      // helper threads would hold the new version back
    document.addEventListener('visibilitychange', () => { if (!document.hidden) reg.update().catch(() => {}); });
  } catch { /* the page works without it */ }
})();
