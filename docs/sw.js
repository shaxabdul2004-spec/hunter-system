/* Hunter System offline support.
   Network first: when online you always get the newest version; the copy in the cache is only
   used when there is no connection, so the app still opens on a plane or in the metro.
   Progress is not stored here: it lives in the browser's localStorage. */
const CACHE = 'hunter-v26';
const CORE = [
  './', 'index.html', 'manifest.webmanifest',
  'core/shell.css', 'core/shell.js', 'core/i18n.js', 'core/auth.js', 'core/plan.js', 'core/hunter.js', 'core/theme.js', 'core/social.js', 'core/firebase-config.js',
  'core/lang/en.js', 'core/lang/es.js', 'core/lang/zh.js', 'core/lang/hi.js', 'core/lang/uz.js', 'core/logo.webp',
  'core/gates/steel.webp', 'core/gates/green.webp', 'core/gates/blue.webp', 'core/gates/purple.webp', 'core/gates/orange.webp', 'core/gates/yellow.webp', 'core/gates/red.webp',
  'core/heroes/deer-s.webp', 'core/heroes/deer.webp', 'core/heroes/dragon-s.webp', 'core/heroes/dragon.webp', 'core/heroes/golem-s.webp', 'core/heroes/golem.webp', 'core/heroes/owl-s.webp', 'core/heroes/owl.webp', 'core/heroes/phoenix-s.webp', 'core/heroes/phoenix.webp', 'core/heroes/shadow-s.webp', 'core/heroes/tiger-s.webp', 'core/heroes/tiger.webp', 'core/heroes/whale-s.webp', 'core/heroes/whale.webp',
  'core/avatars/a0.webp', 'core/avatars/a1.webp', 'core/avatars/a2.webp', 'core/avatars/a3.webp', 'core/avatars/a4.webp', 'core/avatars/a5.webp', 'core/avatars/a6.webp', 'core/avatars/a7.webp', 'core/avatars/a8.webp', 'core/avatars/a9.webp', 'core/avatars/a10.webp', 'core/avatars/a11.webp', 'core/avatars/x0.webp', 'core/avatars/x1.webp', 'core/avatars/x2.webp', 'core/avatars/x3.webp', 'core/avatars/x4.webp', 'core/avatars/x5.webp', 'core/avatars/x6.webp', 'core/avatars/x7.webp', 'core/avatars/g0.webp', 'core/avatars/g1.webp', 'core/avatars/g2.webp', 'core/avatars/g3.webp', 'core/avatars/g4.webp', 'core/avatars/g5.webp', 'core/avatars/g6.webp', 'core/avatars/g7.webp',
  'core/ranks/r0.webp', 'core/ranks/r1.webp', 'core/ranks/r2.webp', 'core/ranks/r3.webp', 'core/ranks/r4.webp', 'core/ranks/r5.webp', 'core/ranks/r6.webp',
  'study/index.html', 'workout/index.html', 'privacy.html', 'terms.html',
  'core/hunter/p0.webp', 'core/hunter/p1.webp', 'core/hunter/p2.webp', 'core/hunter/p3.webp', 'core/hunter/p4.webp', 'core/hunter/p5.webp', 'core/hunter/w0.webp', 'core/hunter/w1.webp', 'core/hunter/w2.webp', 'core/hunter/w3.webp', 'core/hunter/w4.webp', 'core/hunter/w5.webp',
  'icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-touch-icon.png', 'icons/favicon-32.png'
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(CORE)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin){
    /* the sign-in and sync code (Firebase) comes from Google with its version in the address, so a saved
       copy never goes stale: keep it, so a signed-in player still gets in with no connection */
    if (url.hostname === 'www.gstatic.com' && url.pathname.indexOf('/firebasejs/') === 0){
      e.respondWith(caches.open(CACHE).then(c => c.match(req).then(hit => hit || fetch(req).then(res => {
        if (res.ok) c.put(req, res.clone());
        return res;
      }))));
    }
    return;                                            /* fonts etc.: the browser handles them */
  }
  e.respondWith(
    fetch(req)
      .then(res => {
        if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)); }
        return res;
      })
      .catch(() => caches.match(req, {ignoreSearch: true})
        .then(hit => hit || (req.mode === 'navigate' ? caches.match('index.html') : Response.error())))
  );
});
