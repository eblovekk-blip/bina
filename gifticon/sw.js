/* 우리 가족 기프티콘 - service worker (scope: /bina/gifticon/)
   목적: 안드로이드 크롬에서 홈 화면에 단독 PWA 앱(WebAPK)으로 설치되기 위한 최소 구성.
   전략: 네트워크 우선 → 실패할 때만 캐시. 항상 최신 페이지가 뜬다.
   보관함 데이터(Apps Script API 응답)는 캐시하지 않는다 — 사용 체크가 어긋나지 않도록.
   가계부(/bina/)의 서비스워커와는 캐시를 공유하지 않는다(경로가 다르면 서로 관여하지 않음). */
var CACHE = 'gifticon-app-v11';
var SHELL = [
  './',
  './index.html',
  './manifest.json',
  './icon-192.png',
  './icon-512.png',
  './icon-maskable-512.png',
  './apple-touch-icon.png'
];

self.addEventListener('install', function (event) {
  event.waitUntil(
    caches.open(CACHE).then(function (cache) {
      // 일부 파일이 없어도 설치가 막히지 않도록 하나씩 넣는다
      return Promise.all(SHELL.map(function (url) {
        return cache.add(url).catch(function () {});
      }));
    }).then(function () {
      return self.skipWaiting();
    })
  );
});

self.addEventListener('activate', function (event) {
  event.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.map(function (key) {
        if (key !== CACHE && key.indexOf('gifticon-app-') === 0) return caches.delete(key);
      }));
    }).then(function () {
      return self.clients.claim();
    })
  );
});

self.addEventListener('fetch', function (event) {
  var req = event.request;
  if (req.method !== 'GET') return;

  var url;
  try { url = new URL(req.url); } catch (e) { return; }
  if (url.origin !== self.location.origin) return;              // Apps Script API·구글 폰트 등 외부 요청은 그대로 통과
  if (url.pathname.indexOf('/bina/gifticon/') !== 0) return;    // 이 앱의 파일만 다룬다

  // 설정/공유 링크의 쿼리(?api=..., ?pin=...)는 캐시 키에서 분리해 index.html 하나로 처리
  var isPage = req.mode === 'navigate' ||
    url.pathname === '/bina/gifticon/' || url.pathname === '/bina/gifticon/index.html';
  var key = isPage ? new Request(url.origin + '/bina/gifticon/index.html') : req;

  event.respondWith(
    fetch(req).then(function (res) {
      if (res && res.status === 200 && (res.type === 'basic' || res.type === 'default') && !isPage) {
        var copy = res.clone();
        caches.open(CACHE).then(function (cache) { cache.put(key, copy); }).catch(function () {});
      }
      return res;
    }).catch(function () {
      // 오프라인일 때만 캐시
      return caches.match(key).then(function (hit) {
        if (hit) return hit;
        if (isPage) return caches.match('./index.html');
        return Response.error();
      });
    })
  );
});
