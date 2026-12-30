/* ==========================================================================
   오늘의 밥집 — 서비스워커 (sw.js)
   --------------------------------------------------------------------------
   · 캐시하는 것: 앱 껍데기(정적 파일)만 —
     index.html · style.css · app.js · config.js · manifest.webmanifest · 아이콘 PNG
   · 캐시하지 않는 것: 카카오맵/로컬 API(dapi.kakao.com, map.kakao.com 등)를 포함한
     모든 외부(교차 출처) 요청과 위 목록에 없는 요청.
     → fetch 이벤트에서 아예 가로채지 않으므로(respondWith 호출 없음) 브라우저가
       평소처럼 실시간 네트워크로 보낸다. Cache Storage 에 절대 넣지 않는다.
       (카카오 로컬 API 약관: 실시간 호출만 허용, 저장·캐싱 금지)
   · 껍데기 전략: network-first — 온라인이면 항상 최신 파일을 받고,
     네트워크가 안 될 때만 캐시된 껍데기로 대신 연다.
   ========================================================================== */

const CACHE_NAME = 'babjip-shell-v4';

// 서비스워커(sw.js) 위치 기준 상대 경로 — scope 루트가 곧 sw.js 가 있는 폴더
const SHELL_FILES = [
  './index.html',
  './style.css',
  './app.js',
  './config.js',
  './manifest.webmanifest',
  './icon-192.png',
  './icon-512.png',
  './apple-touch-icon.png'
];

const INDEX_FILE = './index.html';
const INDEX_URL = new URL(INDEX_FILE, self.location.href).href;
const INDEX_PATH = new URL(INDEX_FILE, self.location.href).pathname;
const SCOPE_PATH = new URL(self.registration.scope).pathname;
const SHELL_PATHS = new Set(SHELL_FILES.map((f) => new URL(f, self.location.href).pathname));

// 설치: 껍데기 파일만 미리 받아 둔다.
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(SHELL_FILES))
      .then(() => self.skipWaiting())
  );
});

// 활성화: 예전 버전의 'babjip-' 캐시만 정리하고 바로 제어권을 가져온다.
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key.indexOf('babjip-') === 0 && key !== CACHE_NAME)
            .map((key) => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
  );
});

// network-first: 성공하면 껍데기 캐시를 갱신하고 최신 응답을, 실패하면 캐시로 대체.
async function networkFirst(request, cacheKey) {
  const cache = await caches.open(CACHE_NAME);
  try {
    const response = await fetch(request);
    if (response && response.ok && response.type === 'basic') {
      await cache.put(cacheKey, response.clone());
    }
    return response;
  } catch (err) {
    const cached = await cache.match(cacheKey, { ignoreSearch: true });
    if (cached) return cached;
    return new Response('오프라인이에요. 인터넷에 연결되면 다시 열어 주세요.', {
      status: 503,
      statusText: 'Offline',
      headers: { 'Content-Type': 'text/plain; charset=utf-8' }
    });
  }
}

self.addEventListener('fetch', (event) => {
  const request = event.request;

  // 1) GET 이 아니면 손대지 않는다.
  if (request.method !== 'GET') return;

  let url;
  try {
    url = new URL(request.url);
  } catch (e) {
    return;
  }

  // 2) 외부(교차 출처) 요청 — 카카오 API·SDK, CDN, 폰트 등 — 절대 가로채지도 캐시하지도 않는다.
  if (url.origin !== self.location.origin) return;

  // 3) 페이지 이동(navigation)은 scope 안의 index.html(또는 scope 루트)일 때만 껍데기로 대응.
  if (request.mode === 'navigate') {
    if (url.pathname === SCOPE_PATH || url.pathname === INDEX_PATH) {
      event.respondWith(networkFirst(request, INDEX_URL));
    }
    return;
  }

  // 4) 동일 출처라도 껍데기 목록에 있는 정적 파일만 캐시 전략을 적용한다.
  if (SHELL_PATHS.has(url.pathname)) {
    event.respondWith(networkFirst(request, url.origin + url.pathname));
  }
});
