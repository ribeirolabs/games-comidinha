// Guarda o jogo no aparelho para abrir na hora e sem internet. A lista e a versão são preenchidas ao montar (vite.config.ts).
// Abre a cópia guardada; a versão nova é baixada inteira por trás e vale na próxima vez que o jogo é aberto.
const VERSION = 'dev', FILES = ['./'];
const NAME = 'comidinha-' + VERSION, lite = new URL(self.location).searchParams.has('leve'); // celular: guarda só as texturas pequenas
const small = new Set(FILES.filter(f => f.includes('leve-')).map(f => f.replace('leve-', '').replace(/-[^-]{8}\.webp$/, '')));
const mine = FILES.filter(f => !f.endsWith('.webp') || (lite ? f.includes('leve-') || !small.has(f.replace(/-[^-]{8}\.webp$/, '')) : !f.includes('leve-')));
self.addEventListener('install', e => {
  self.skipWaiting();
  e.waitUntil(caches.open(NAME).then(async c => { // poucos por vez, para não disputar a rede com quem está jogando
    const l = [...mine], lane = async () => { for (let f; (f = l.shift());) if (!(await c.match(f))) await c.add(f === './' ? new Request(f, { cache: 'reload' }) : f); }; await Promise.all([lane(), lane(), lane(), lane()]);
  }));
});
self.addEventListener('activate', e => e.waitUntil((async () => { // fica a versão anterior também: um jogo ainda aberto pode pedir uma textura dela
  const l = (await caches.keys()).filter(k => k.startsWith('comidinha') && k !== NAME); await Promise.all(l.slice(0, -1).map(k => caches.delete(k))); await self.clients.claim();
})()));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  e.respondWith((async () => {
    const c = await caches.open(NAME); return await c.match(e.request, { ignoreSearch: true }) ?? await caches.match(e.request, { ignoreSearch: true }) ?? fetch(e.request);
  })());
});
