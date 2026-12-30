'use strict';

// Offline-Start: App-Dateien liegen im Cache und werden im Hintergrund aktualisiert.
// Bei jeder neuen Version die Nummer erhöhen. Es liegen nur App-Dateien im Cache, nie deine Daten.
const CACHE = 'kassensturz-17';
const FILES = ['./', 'style.css', 'config.js', 'js/look.js', 'js/hilfe.js', 'hilfe.html', 'js/neutral.js', 'js/geschaeft.js', 'js/basis.js', 'js/personen.js', 'js/tresor.js', 'js/excel.js', 'js/bank.js', 'js/demo.js', 'js/austausch.js', 'js/dropbox.js', 'js/mail.js', 'js/app.js', 'manifest.webmanifest', 'fonts/jetbrains-mono.woff2', 'icons/logo.svg', 'icons/app-180.png', 'icons/app-192.png', 'icons/app-512.png', 'icons/app-512-maskable.png'];
self.addEventListener('install', (e) => e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())));
// Nur eigene Caches aufräumen: Unter derselben Adresse laufen noch andere Apps.
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((n) => Promise.all(n.filter((x) => x.startsWith('kassensturz-') && x !== CACHE).map((x) => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('fetch', (e) => {
  const { request } = e;
  if (request.method !== 'GET' || new URL(request.url).origin !== location.origin) return;
  const { pathname } = new URL(request.url), about = /\/(about|hilfe)(\.html|\.css|\/)/.test(pathname);
  // About und Hilfe sind eigene Seiten: aus dem Netz, offline aus dem Cache, wenn sie schon einmal offen war
  if (about) {
    e.respondWith(fetch(request).then(async (r) => { if (r.ok) await (await caches.open(CACHE)).put(request, r.clone()); return r; }).catch(async () => (await caches.match(request)) || Response.error()));
    return;
  }
  const page = request.mode === 'navigate', key = page ? './' : request;
  const update = fetch(page ? './' : request, { cache: 'no-cache' }).then(async (r) => { if (r.ok) await (await caches.open(CACHE)).put(key, r.clone()); return r; });
  e.waitUntil(update.catch(() => {}));
  e.respondWith(caches.open(CACHE).then((c) => c.match(key)).then((hit) => hit || update));
});
