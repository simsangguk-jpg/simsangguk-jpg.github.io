/* 우리가족포털 Service Worker · V31 (2026-12-24 · ☀️ 맑은 하늘 가족 테마 — 하늘·구름·날아다니는 네 식구)
   - V31: ☀️ 맑은 하늘 가족 테마(기본) + 설정에서 🌌 우주 다크 전환 · sky-bg.webp
   - V30: 아빠 근무표 직링크 / V29: 아빠 근무표(상국포털과 동일 28일 주기)·공유 버튼
   - V28b: 상벌점 카드 전환 버그 수정 + 다크·골드 통일
   - V24: 상벌점 단일 장부(v23sb)·부모 전용 이중 잠금·용돈 계산식·기기 자동 백업
   - V23: 우주·스페이스X 테마 / V22: 주변 맛집·놀거리 + 고급 UI (누적)
   - /family/ 범위만 담당한다(상국포털 본체 캐시와 섞이지 않게 별도 캐시 이름 사용)
   - install 단계에서 확장 모듈 + v10.css/v10.js 까지 모두 프리캐시한다
   - 화면(HTML)은 네트워크 우선: 새로 배포한 내용이 앱에서도 바로 뜨도록
   - 그 밖의 정적 파일은 네트워크 우선, 실패 시 캐시
*/
const SW_VERSION = 'family-portal-v31-2026-12-24';
const OFFLINE_HTML = new URL('index.html', self.registration.scope).href;
const PRECACHE = [
  './',
  './index.html',
  './extra4.js',
  './cal7.js',
  './extra7.js',
  './extra8.js',
  './home8.js',
  './life9.js',
  './home9.js',
  './hist11.js',
  './v10.js',
  './v17.js',
  './admin12.js',
  './v20_profile.js',
  './v21_locmap.js',
  './v22_around.js',
  './v23_sb.js',
  './v25_home.js',
  './shift28.js',
  './v10.css',
  './v22_pro.css',
  './v23_space.css',
  './v25_home.css',
  './v26c_fix.css',
  './v28_sangguk.css',
  './v31_sky.css',
  './sky-bg.webp',
  './space-bg.jpg',
  './family_feed.json',
  './manifest.webmanifest',
  './mippeul-avatar.png',
  './icon-192.png',
  './icon-512.png',
  './apple-touch-icon.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(SW_VERSION)
      .then((c) => Promise.all(PRECACHE.map((u) => c.add(new Request(u, { cache: 'reload' })).catch(() => {}))))
      .catch(() => {})
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(
      keys.filter((k) => k.indexOf('family-portal-') === 0 && k !== SW_VERSION).map((k) => caches.delete(k))
    )).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  let url;
  try { url = new URL(req.url); } catch (err) { return; }
  if (url.origin !== self.location.origin) return;
  if (url.pathname.indexOf('/family/') !== 0) return;

  const isNavigation = req.mode === 'navigate' ||
    (req.headers.get('accept') || '').includes('text/html');

  if (isNavigation) {
    event.respondWith(
      fetch(req, { cache: 'no-store' })
        .then((res) => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(SW_VERSION).then((c) => c.put(req, copy)).catch(() => {});
          }
          return res;
        })
        .catch(() => caches.match(req)
          .then((r) => r || caches.match(OFFLINE_HTML))
          .then((r) => r || fetch(req, { cache: 'reload' })))
    );
    return;
  }

  // 정적 파일(JS·CSS·이미지): 캐시 즉시 응답 후 백그라운드 최신화 (Stale-While-Revalidate)
  // — 매 실행마다 1.8MB를 no-store로 다시 받아 느리던 문제 해결
  const isFeed = url.pathname.endsWith('/family_feed.json');
  if (isFeed) {
    event.respondWith(
      fetch(req, { cache: 'no-store' })
        .then((res) => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(SW_VERSION).then((c) => c.put(req, copy)).catch(() => {});
          }
          return res;
        })
        .catch(() => caches.match(req))
    );
    return;
  }

  event.respondWith(
    caches.open(SW_VERSION).then((cache) =>
      cache.match(req).then((cached) => {
        const net = fetch(req).then((res) => {
          if (res && res.ok) cache.put(req, res.clone()).catch(() => {});
          return res;
        }).catch(() => cached);
        return cached || net;
      })
    )
  );
});
