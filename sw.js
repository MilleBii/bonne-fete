// Réseau d'abord, copie locale si l'appareil est hors ligne.
const N = 'bonne-fete-1', F = ['./', 'index.html', 'style.css', 'app.js', 'coeur.js', 'icone.svg', 'polices/atkinson-400.woff2', 'polices/atkinson-700.woff2', 'manifest.webmanifest', 'data/prenoms.json', 'data/evangiles.json'];
self.addEventListener('install', e => e.waitUntil(caches.open(N).then(c => c.addAll(F))));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(fetch(e.request).then(r => { if (r.ok) { const k = r.clone(); e.waitUntil(caches.open(N).then(c => c.put(e.request, k))); } return r; }).catch(() => caches.match(e.request)));
});
