const CACHE_PREFIX = 'dnd-campaign-static:' + self.registration.scope + ':';
const CACHE_NAME = CACHE_PREFIX + 'v63';
const appUrl = path => new URL(path, self.registration.scope).href;
const home = appUrl('./');
const index = appUrl('index.html');
const appFiles = [
  'index.html', 'map.html', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png',
  'css/style.css?v=63', 'css/map.css?v=60',
  'vendor/firebase/10.12.2/firebase-app-compat.js',
  'vendor/firebase/10.12.2/firebase-auth-compat.js',
  'vendor/firebase/10.12.2/firebase-firestore-compat.js',
  'js/articles.js?v=25', 'js/battle.js?v=62', 'js/calendar.js?v=25', 'js/gm-workspace.js?v=59', 'js/combat-sync.js?v=36',
  'js/data.js?v=61', 'js/encounters.js?v=46', 'js/login.js', 'js/lore.js', 'js/map-view.js?v=60', 'js/map-data.js?v=25', 'js/map.js?v=60', 'js/map-store.js?v=60', 'js/mindmap.js?v=25',
  'js/navigation.js?v=62', 'js/player-queue.js?v=36', 'js/pwa.js', 'js/settings.js?v=59',
  'js/sheets.js?v=61', 'js/search.js?v=60', 'js/startup.js?v=26', 'js/statistics.js?v=11', 'js/tokens.js'
].map(appUrl);
const mapImages = ['Daltash-preview.webp?v=22', 'Daltash.jpg?v=22', 'Saltash-preview.webp', 'Saltash.jpg'].map(appUrl);
const cachedUrls = new Set([home, ...appFiles, ...mapImages]);

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    await cache.addAll(appFiles.map(url => new Request(url, {cache:'reload'})));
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
