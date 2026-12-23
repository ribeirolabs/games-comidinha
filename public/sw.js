// Guarda o jogo no tablet para abrir na hora e sem internet. Abre a cópia guardada e busca a versão nova por trás, que vale na próxima vez.
const CACHE = 'comidinha';
self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil(caches.open(CACHE).then(c => c.addAll(['./', 'manifest.webmanifest', 'icone-192.png', 'icone-512.png', 'icone-180.png']))); });
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  e.respondWith(caches.open(CACHE).then(async c => {
    const old = await c.match(e.request, { ignoreSearch: true });
    const fresh = fetch(e.request, { cache: 'no-cache' }).then(r => { if (r.ok) c.put(u.origin + u.pathname, r.clone()); return r; });
    if (old) { e.waitUntil(fresh.catch(() => {})); return old; } return fresh;
  }));
});
