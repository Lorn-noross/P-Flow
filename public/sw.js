// Pofly : cache hors ligne de l'appli web (iPhone, PC).
// - Page de l'appli : réseau d'abord, copie de secours en cache.
// - Fichiers versionnés (assets/*) : cache d'abord. Patch 17 : tous gardés dès l'arrivée d'une version (écrans chargés à la demande
//   compris : ils marchent hors ligne, et dans une fenêtre restée ouverte pendant une mise à jour) ; ceux d'il y a deux versions partent.
// - Page de téléchargement, version.json et APK : jamais mis en cache (toujours la dernière version).
const CACHE = 'pflow-v6'; // même numéro que les icônes (?v=6), voir tests/icones.mjs (v5 : icône monochrome, 15/12/2026)
const CORE = ['./', './index.html', './manifest.webmanifest', './icon.svg?v=6', './icon-192.png?v=6', './apple-touch-icon.png?v=6'];
const FICHIERS = []; // rempli à la construction (vite.config.js)
const LISTE = './_fichiers'; // fichiers de la version en place, gardés dans le cache pour la prochaine
const NEVER = ['telecharger.html', 'version.json', 'licences.txt', '.apk'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => Promise.all([
    c.addAll(CORE).catch(() => {}),
    ...FICHIERS.map(f => c.match(f).then(la => la || c.add(f)).catch(() => {})),
  ])));
  self.skipWaiting();
});

self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k !== CACHE) await caches.delete(k);
    // La version d'avant peut être encore ouverte dans une fenêtre : ses fichiers restent, ceux des versions plus anciennes partent.
    const c = await caches.open(CACHE), l = await c.match(LISTE), avant = l ? await l.json() : null;
    if (avant) {
      const garde = new Set(avant.concat(FICHIERS).map(f => new URL(f, self.location).pathname));
      for (const r of await c.keys()) { const p = new URL(r.url).pathname; if (p.includes('/assets/') && !garde.has(p)) await c.delete(r); }
    }
    await c.put(LISTE, new Response(JSON.stringify(FICHIERS)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (NEVER.some(n => url.pathname.endsWith(n))) return;
  const isAppPage = req.mode === 'navigate' && (url.pathname.endsWith('/') || url.pathname.endsWith('/index.html'));
  if (isAppPage) {
    e.respondWith(fetch(req).then(r => {
      if (r.ok) { const copy = r.clone(); caches.open(CACHE).then(c => c.put('./index.html', copy)); }
      return r;
    }).catch(() => caches.match('./index.html')));
    return;
  }
  if (req.mode === 'navigate') return; // autres pages : comportement normal du navigateur
  e.respondWith(caches.match(req).then(hit => hit || fetch(req).then(r => {
    if (r.ok) { const copy = r.clone(); caches.open(CACHE).then(c => c.put(req, copy)); }
    return r;
  })));
});
