/* COMMAND TALK · Service Worker (범위: /command-talk/)
   - 화면은 네트워크 우선, 실패할 때만 캐시(오프라인에서도 잠금 화면은 열린다).
   - 대화·키는 이 SW와 무관하다(모두 기기 안 암호문). 캐시에는 HTML·아이콘만 둔다.
*/
const CACHE = 'command-talk-v62';   /* v1.4.52 웹 — 가독성 대개편: 위계 정상화·본문 15.5px·결론 카드·문장 청킹·키-값 행·긴 URL 짧은 칩·SHA-256 축약 */
const ASSETS = ['./', './index.html', './manifest.json', './icon-192.png', './icon-512.png',
  './icon-maskable-512.png', './apple-touch-icon.png', './favicon-64.png'];

self.addEventListener('install', (e) => {
  e.waitUntil((async () => {
    try {
      const c = await caches.open(CACHE);
      await c.addAll(ASSETS);
    } catch (err) { }
    try { await self.skipWaiting(); } catch (err) { }
  })());
});

self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    try {
      const keys = await caches.keys();
      await Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)));
    } catch (err) { }
    try { await self.clients.claim(); } catch (err) { }
  })());
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  let url;
  try { url = new URL(req.url); } catch (err) { return; }
  if (url.origin !== self.location.origin) return;
  if (url.pathname.indexOf('/command-talk/') !== 0 && url.pathname !== '/command-talk') return;

  e.respondWith((async () => {
    const c = await caches.open(CACHE);
    try {
      const res = await fetch(req, { cache: 'no-store' });
      if (res && res.ok) { try { await c.put(req, res.clone()); } catch (err) { } }
      return res;
    } catch (err) {
      const hit = await c.match(req, { ignoreSearch: true }) || await c.match('./index.html');
      if (hit) return hit;
      return new Response('오프라인 상태입니다. 연결 후 다시 열어 주세요.', {
        status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' }
      });
    }
  })());
});

/* v1.4.39 — 🚨 긴급보고알림: 브라우저(안드로이드 크롬 포함) 알림 클릭 → 앱의 긴급보고 시트 열기 */
self.addEventListener('notificationclick', (e) => {
  try { e.notification.close(); } catch (err) { }
  e.waitUntil((async () => {
    try {
      const all = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      for (let i = 0; i < all.length; i++) {
        const c = all[i];
        if (c.url && c.url.indexOf('/command-talk') >= 0) {
          try { await c.focus(); } catch (err) { }
          try { c.postMessage({ type: 'ct-urgent-open' }); } catch (err) { }
          return;
        }
      }
      try { await self.clients.openWindow('./?urgent=1'); } catch (err) { }
    } catch (err) { }
  })());
});
