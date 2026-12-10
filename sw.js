const CACHE_PREFIX = 'dnd-campaign-static:' + self.registration.scope + ':';
const CACHE_NAME = CACHE_PREFIX + 'v15';
const appUrl = path => new URL(path, self.registration.scope).href;
const home = appUrl('./');
const index = appUrl('index.html');
const firebaseBase = 'https://www.gstatic.com/firebasejs/10.12.2/';
const firebaseScripts = ['app', 'auth', 'firestore'].map(name => firebaseBase + 'firebase-' + name + '-compat.js');
const appFiles = [
  'index.html', 'map.html', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png',
  'css/style.css?v=15', 'css/map.css',
  'js/articles.js', 'js/battle.js?v=14', 'js/calendar.js', 'js/combat-sync.js?v=10',
  'js/data.js?v=10', 'js/login.js', 'js/lore.js', 'js/map-view.js', 'js/map.js', 'js/mindmap.js',
  'js/music.js', 'js/navigation.js?v=15', 'js/player-queue.js', 'js/pwa.js', 'js/settings.js?v=14',
  'js/sheets.js?v=12', 'js/startup.js?v=10', 'js/statistics.js?v=11', 'js/tokens.js'
].map(appUrl);
const cachedUrls = new Set([home, ...appFiles, ...firebaseScripts, appUrl('Daltash-preview.webp'), appUrl('Daltash.jpg')]);

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    await cache.addAll(appFiles.map(url => new Request(url, {cache:'reload'})));
    await cache.addAll(firebaseScripts.map(url => new Request(url, {mode:'cors', cache:'reload'})))
      .catch(() => {});
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names.filter(name => name.startsWith(CACHE_PREFIX) && name !== CACHE_NAME)
      .map(name => caches.delete(name)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  url.hash = '';
  if (!cachedUrls.has(url.href)) return;
  event.respondWith(serveFile(request, url.href === home ? index : url.href));
});

async function serveFile(request, key) {
  const cache = await caches.open(CACHE_NAME);
  let response;
  try {
    response = await fetch(request);
  } catch {
    return (await cache.match(key)) || Response.error();
  }
  if (!response.ok) return (await cache.match(key)) || response;
  try {
    await cache.put(key, response.clone());
  } catch {
    // The network response is still usable if the browser cannot store it.
  }
  return response;
}
