/* 상국포털 Service Worker · V124 (2026-12-21 · 당겨서 새로고침 차단 overscroll-behavior + 콘텐츠 달력 3채널 필터·뒤로가기·수익 탭 인라인 달력 · 캐시 v82)
   - 화면(HTML) 요청은 네트워크 우선(최대 5초) + 실패·지연이면 캐시로 대체.
     → 새로 배포한 본문이 '다음에 열 때'가 아니라 '지금' 뜬다.
   - **데이터 파일(daily_data.enc · latest_revenue.json · widget_data.json · posters.json · *.enc/.json)은
     무조건 네트워크 우선**이다. 예전에는 cache-first 라서 매일 05:45 에 새로 올라간
     daily_data.enc 대신 '며칠 전 스냅샷(11월·지난 12월 날짜)'이 계속 표시됐다(2026-12-07 상국 님 지적).
     네트워크가 죽었을 때만 캐시본을 쓴다. 오프라인 대체용으로는 쿼리 없는 원래 주소 하나만 저장한다.
   - `?t=123…` 처럼 캐시를 피하려고 붙인 쿼리 요청은 **캐시에 저장하지 않는다**(매번 56KB 씩 쌓이던 문제).
   - activate 때 이전 버전 캐시는 전부 지운다(옛 디자인·옛 데이터 부활 방지).
*/
const SW_VERSION = 'sangguk-portal-v82-2026-12-21';
const OFFLINE_HTML = new URL('index.html', self.registration.scope).href;

/* 데이터 파일 판별 — 이 목록은 절대 캐시 우선으로 돌려주지 않는다 */
const DATA_RE = /(^|\/)(daily_data\.enc|latest_revenue\.json|rev_live\.json|widget_data\.json|posters\.json|index\.json|market_snapshot\.json)$|\.(enc|json)$/i;
const NAV_TIMEOUT_MS = 5000;

self.addEventListener('install', (e) => {
  self.skipWaiting();
});

self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    try {
      const keys = await caches.keys();
      await Promise.all(keys.filter((k) => k !== SW_VERSION).map((k) => caches.delete(k)));
    } catch (err) {}
    try { await self.clients.claim(); } catch (err) {}
  })());
});

/* 페이지에서 옛 캐시 정리를 직접 요청할 때 */
self.addEventListener('message', (e) => {
  if (!e.data || e.data.type !== 'SG_CLEAR_OLD_CACHES') return;
  e.waitUntil((async () => {
    try {
      const keys = await caches.keys();
      await Promise.all(keys.filter((k) => k !== SW_VERSION).map((k) => caches.delete(k)));
    } catch (err) {}
  })());
});

function offlinePage() {
  return new Response(
    '<!DOCTYPE html><html lang="ko"><head><meta charset="utf-8">' +
    '<meta name="color-scheme" content="dark"><meta name="viewport" content="width=device-width,initial-scale=1">' +
    '<title>상국포털</title><style>html,body{background:#0A0B0E;color:#F3F4F6;margin:0;' +
    'font-family:-apple-system,BlinkMacSystemFont,"Pretendard","Noto Sans KR",sans-serif}' +
    '.b{min-height:100vh;display:flex;align-items:center;justify-content:center;padding:24px;text-align:center}' +
    '.c{max-width:340px;border:1px solid rgba(212,175,55,.28);border-radius:20px;padding:26px 22px;' +
    'background:linear-gradient(165deg,#1B1F27,#0A0B0E)}h1{font-size:17px;margin:0 0 8px;color:#E8C96A}' +
    'p{font-size:13px;line-height:1.6;color:#D1D5DB;margin:0 0 16px}' +
    'button{width:100%;padding:13px;border:0;border-radius:12px;font-weight:800;font-size:14px;' +
    'color:#141007;background:linear-gradient(135deg,#F0DA9B,#D4AF37 46%,#B08F2A)}</style></head><body>' +
    '<div class="b"><div class="c"><h1>상국포털</h1>' +
    '<p>지금은 연결이 되지 않습니다.<br>전파가 닿는 곳에서 다시 열어 주세요.</p>' +
    '<button onclick="location.reload()">다시 시도</button></div></div></body></html>',
    { status: 200, headers: { 'Content-Type': 'text/html; charset=utf-8' } }
  );
}

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;

  let url;
  try { url = new URL(req.url); } catch (err) { return; }
  if (url.origin !== self.location.origin) return;

  /* 2026-12-20 · V122 — 콘텐츠 캘린더(/content/)는 자체 정적 페이지라 SW 캐시에서 제외한다
     (내비게이션을 OFFLINE_HTML 자리에 덮어쓰는 사고를 막는다) */
  if (url.pathname.indexOf('/content/') === 0) return;

  const isNavigation = req.mode === 'navigate' ||
    (req.headers.get('accept') || '').includes('text/html');

  /* ── ① 화면: 네트워크 우선(5초) → 늦거나 실패하면 캐시 ───────────────── */
  if (isNavigation) {
    e.respondWith((async () => {
      const c = await caches.open(SW_VERSION);
      const netPromise = fetch(req, { cache: 'no-store' }).then(async (res) => {
        if (res && res.ok) { try { await c.put(OFFLINE_HTML, res.clone()); } catch (err) {} }
        return res;
      });
      let hit = null;
      try { hit = await c.match(OFFLINE_HTML) || await c.match(req); } catch (err) {}
      /* 캐시가 있으면 네트워크 우선(최대 5초) → 실패·지연이면 즉시 캐시.
         캐시가 없으면(첫 방문) 네트워크 응답을 끝까지 기다린다(빈 화면을 보여 주지 않는다). */
      if (!hit) {
        try { return await netPromise; } catch (err) { return offlinePage(); }
      }
      try {
        return await Promise.race([
          netPromise,
          new Promise((_, rej) => setTimeout(() => rej(new Error('slow-net')), NAV_TIMEOUT_MS))
        ]);
      } catch (err) {
        e.waitUntil(netPromise.catch(() => {}));   /* 늦은 응답은 계속 받아 캐시에 넣어 둔다 */
        return hit;
      }
    })());
    return;
  }

  /* ── ② 데이터 파일: 무조건 네트워크 우선. 실패할 때만 캐시 ──────────── */
  if (DATA_RE.test(url.pathname)) {
    e.respondWith((async () => {
      try {
        const res = await fetch(req, { cache: 'no-store' });
        if (res && res.ok) {
          /* 오프라인 대체용으로 '쿼리 없는 원래 주소' 하나만 저장한다.
             ?t= 캐시 회피 요청은 저장하지 않는다(쌓이면 56KB×n). */
          if (!url.search) {
            try { const c = await caches.open(SW_VERSION); await c.put(new Request(url.origin + url.pathname), res.clone()); } catch (err) {}
          }
        }
        return res;
      } catch (err) {
        try {
          const c = await caches.open(SW_VERSION);
          const hit = await c.match(new Request(url.origin + url.pathname)) || await c.match(req, { ignoreSearch: true });
          if (hit) return hit;
        } catch (err2) {}
        return new Response('', { status: 504, statusText: 'offline' });
      }
    })());
    return;
  }

  /* ── ③ 캐시 회피용 쿼리(?t=…) 요청: 네트워크로만, 캐시에 저장하지 않음 ── */
  if (url.search) {
    e.respondWith(fetch(req, { cache: 'no-store' }).catch(() => new Response('', { status: 504, statusText: 'offline' })));
    return;
  }

  /* ── ④ 그 밖의 정적 파일: 네트워크 우선 → 실패 시 캐시 ─────────────── */
  e.respondWith((async () => {
    try {
      const res = await fetch(req, { cache: 'no-store' });
      if (res && res.ok) {
        try { const c = await caches.open(SW_VERSION); await c.put(req, res.clone()); } catch (err) {}
      }
      return res;
    } catch (err) {
      try {
        const c = await caches.open(SW_VERSION);
        const hit = await c.match(req);
        if (hit) return hit;
      } catch (err2) {}
      return new Response('', { status: 504, statusText: 'offline' });
    }
  })());
});
